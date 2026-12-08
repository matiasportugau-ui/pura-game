import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { FoodCase, LaneIndex } from '../../packages/shared/src/types.ts';
import { FairSpawner, SLICE_01_CONFIG, createPrng } from '../../packages/game-core/src/index.ts';

function loadDemoCases(): FoodCase[] {
  const raw = fs.readFileSync(path.join(process.cwd(), 'content/food/food-cases.json'), 'utf8');
  return JSON.parse(raw) as FoodCase[];
}

test('A07: FairSpawner guarantees >=1 safe reachable path and zero verification-mode leaks across 1,200 seeds', () => {
  const cases = loadDemoCases();
  const verificationIds = new Set(cases.filter((c) => c.mode === 'verification').map((c) => c.id));
  const totalSeeds = 1200;
  const maxActiveTicks = SLICE_01_CONFIG.durationActiveSeconds * SLICE_01_CONFIG.tickRateHz;

  let minSafePerRun = Number.POSITIVE_INFINITY;

  for (let seed = 1; seed <= totalSeeds; seed += 1) {
    const prng = createPrng(seed * 7919);
    const spawner = new FairSpawner(cases, SLICE_01_CONFIG, prng);
    let safeCount = 0;
    let prevSafeLane: LaneIndex = 1;

    for (let tick = 1; tick <= maxActiveTicks; tick += 1) {
      const stage: 1 | 2 | 3 = tick < 1800 ? 1 : tick < 3600 ? 2 : 3;
      const spawned = spawner.step({
        elapsedActiveTicks: tick,
        stage,
        aura: 50,
        activeItems: []
      });

      if (spawned.length === 0) continue;

      // Never spawn verification-mode items during falling waves
      for (const item of spawned) {
        assert.equal(
          verificationIds.has(item.caseId),
          false,
          `Seed ${seed} tick ${tick} leaked verification case ${item.caseId}`
        );
      }

      // Never block all 3 lanes with gluten simultaneously
      const glutenLanes = new Set(spawned.filter((i) => i.foodClass === 'contains_gluten').map((i) => i.lane));
      assert.ok(glutenLanes.size < 3, `Seed ${seed} tick ${tick} blocked all 3 lanes with gluten`);

      const safeItems = spawned.filter((i) => i.foodClass === 'safe_in_scenario');
      if (safeItems.length > 0) {
        safeCount += safeItems.length;
        const reachableFromPrev = safeItems.some((s) => Math.abs(s.lane - prevSafeLane) <= 1);
        assert.ok(
          reachableFromPrev,
          `Seed ${seed} tick ${tick}: safe lane unreachable from previous safe lane ${prevSafeLane}`
        );
        prevSafeLane = safeItems[0]!.lane;
      }
    }

    if (safeCount < minSafePerRun) minSafePerRun = safeCount;
    assert.ok(safeCount >= 20, `Seed ${seed} produced too few safe opportunities: ${safeCount}`);
  }

  assert.ok(minSafePerRun >= 20);
});
