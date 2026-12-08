import type {
  FallingItemState,
  FoodCase,
  LaneIndex,
  RunConfig
} from '../../shared/src/types.ts';
import type { Mulberry32Prng } from './prng.ts';

const LANES: readonly LaneIndex[] = [0, 1, 2];

interface StageProfile {
  spawnIntervalTicks: number;
  minSpeedPxPerSec: number;
  maxSpeedPxPerSec: number;
  maxDifficulty: number;
  twoItemChance: number;
  glutenChance: number;
  uncertainChance: number;
}

const STAGE_PROFILES: Record<1 | 2 | 3, StageProfile> = {
  1: {
    spawnIntervalTicks: 70,
    minSpeedPxPerSec: 180,
    maxSpeedPxPerSec: 215,
    maxDifficulty: 2,
    twoItemChance: 0.25,
    glutenChance: 0.34,
    uncertainChance: 0.1
  },
  2: {
    spawnIntervalTicks: 58,
    minSpeedPxPerSec: 220,
    maxSpeedPxPerSec: 265,
    maxDifficulty: 4,
    twoItemChance: 0.45,
    glutenChance: 0.42,
    uncertainChance: 0.12
  },
  3: {
    spawnIntervalTicks: 48,
    minSpeedPxPerSec: 260,
    maxSpeedPxPerSec: 315,
    maxDifficulty: 5,
    twoItemChance: 0.58,
    glutenChance: 0.48,
    uncertainChance: 0.12
  }
};

export interface SpawnerContext {
  elapsedActiveTicks: number;
  stage: 1 | 2 | 3;
  aura: number;
  activeItems: readonly FallingItemState[];
}

/**
 * Deterministic fair spawner for PURA GAME E1.
 * Guarantees:
 * - `verification` cases never spawn as falling items.
 * - Never blocks all 3 lanes with `contains_gluten`.
 * - Maintains a continuous reachable safe lane (`|nextSafeLane - lastSafeLane| <= 1`).
 * - Guarantees periodic reachable Aura recovery (`safe_in_scenario`) opportunities.
 */
export class FairSpawner {
  private readonly config: RunConfig;
  private readonly prng: Mulberry32Prng;
  private readonly fallingSafe: FoodCase[];
  private readonly fallingGluten: FoodCase[];
  private readonly fallingUncertain: FoodCase[];
  private readonly verificationPool: FoodCase[];

  private lastSafeLane: LaneIndex = 1;
  private nextSpawnTick = 20;
  private ticksSinceLastSafeFood = 0;
  private itemSeq = 0;
  private lastCaseId = '';
  private verificationCursor = 0;

  constructor(cases: readonly FoodCase[], config: RunConfig, prng: Mulberry32Prng) {
    this.config = config;
    this.prng = prng;

    const falling = cases.filter((c) => c.mode === 'falling' && c.status !== 'retired');
    this.fallingSafe = falling.filter((c) => c.class === 'safe_in_scenario');
    this.fallingGluten = falling.filter((c) => c.class === 'contains_gluten');
    this.fallingUncertain = falling.filter((c) => c.class === 'insufficient_info');
    this.verificationPool = cases.filter((c) => c.mode === 'verification' && c.status !== 'retired');

    if (this.fallingSafe.length === 0) {
      throw new Error('FairSpawner requires at least one falling safe_in_scenario case.');
    }
  }

  nextVerificationCase(): FoodCase | null {
    if (this.verificationPool.length === 0) {
      return null;
    }
    const idx = this.verificationCursor % this.verificationPool.length;
    this.verificationCursor += 1;
    return this.verificationPool[idx] ?? null;
  }

  step(ctx: SpawnerContext): FallingItemState[] {
    this.ticksSinceLastSafeFood += 1;
    if (ctx.elapsedActiveTicks < this.nextSpawnTick) {
      return [];
    }

    const profile = STAGE_PROFILES[ctx.stage];
    const jitter = this.prng.nextInt(-6, 7);
    this.nextSpawnTick = ctx.elapsedActiveTicks + Math.max(34, profile.spawnIntervalTicks + jitter);

    const spawned: FallingItemState[] = [];
    const glutenBlockedLanes = this.getNearTopGlutenLanes(ctx.activeItems);

    const prevSafeLane = this.lastSafeLane;
    const reachableSafeCandidates = LANES.filter(
      (lane) => Math.abs(lane - prevSafeLane) <= 1 && !glutenBlockedLanes.has(lane)
    );
    const fallbackSafeCandidates = LANES.filter((lane) => !glutenBlockedLanes.has(lane));
    const safeLane =
      reachableSafeCandidates.length > 0
        ? this.prng.pick(reachableSafeCandidates)
        : fallbackSafeCandidates.length > 0
          ? this.prng.pick(fallbackSafeCandidates)
          : prevSafeLane;

    const mustProvideAuraRecovery = this.ticksSinceLastSafeFood >= 170 || ctx.aura <= 35;
    const waveWantsTwo = this.prng.next() < profile.twoItemChance;
    let spawnedPrimarySafe = false;

    // On the guaranteed reachable safe lane, NEVER spawn contains_gluten.
    if (mustProvideAuraRecovery || this.prng.next() < 0.72) {
      const safeCase = this.pickFromPool(this.fallingSafe, profile.maxDifficulty);
      spawned.push(this.createItem(safeCase, safeLane, profile, 'none'));
      this.ticksSinceLastSafeFood = 0;
      this.lastSafeLane = safeLane;
      spawnedPrimarySafe = true;
    } else if (this.fallingUncertain.length > 0 && this.prng.next() < profile.uncertainChance) {
      const uncertainCase = this.pickFromPool(this.fallingUncertain, profile.maxDifficulty);
      spawned.push(this.createItem(uncertainCase, safeLane, profile, 'none'));
    }

    if (waveWantsTwo || spawned.length === 0) {
      const otherLanes = LANES.filter((lane) => lane !== safeLane && !this.hasVeryCloseItem(ctx.activeItems, lane));
      if (otherLanes.length > 0) {
        const secondLane = this.prng.pick(otherLanes);
        const roll = this.prng.next();
        if (this.fallingGluten.length > 0 && roll < profile.glutenChance) {
          const glutenCase = this.pickFromPool(this.fallingGluten, profile.maxDifficulty);
          spawned.push(this.createItem(glutenCase, secondLane, profile, 'none'));
        } else if (this.fallingUncertain.length > 0 && roll < profile.glutenChance + profile.uncertainChance) {
          const uncertainCase = this.pickFromPool(this.fallingUncertain, profile.maxDifficulty);
          spawned.push(this.createItem(uncertainCase, secondLane, profile, 'none'));
        } else if (spawnedPrimarySafe || Math.abs(secondLane - prevSafeLane) <= 1) {
          const safeCase = this.pickFromPool(this.fallingSafe, profile.maxDifficulty);
          spawned.push(this.createItem(safeCase, secondLane, profile, 'none'));
          this.ticksSinceLastSafeFood = 0;
          if (!spawnedPrimarySafe) {
            this.lastSafeLane = secondLane;
          }
        } else {
          const safeCase = this.pickFromPool(this.fallingSafe, profile.maxDifficulty);
          spawned.push(this.createItem(safeCase, safeLane, profile, 'none'));
          this.ticksSinceLastSafeFood = 0;
          this.lastSafeLane = safeLane;
        }
      } else if (spawned.length === 0) {
        const safeCase = this.pickFromPool(this.fallingSafe, profile.maxDifficulty);
        spawned.push(this.createItem(safeCase, safeLane, profile, 'none'));
        this.ticksSinceLastSafeFood = 0;
        this.lastSafeLane = safeLane;
      }
    }

    return spawned;
  }

  spawnSpecialItem(
    specialTag: 'diego_rescue_dish' | 'emma_gold_basket' | 'delivery_order',
    preferredLane?: LaneIndex
  ): FallingItemState {
    const safeCase = this.pickFromPool(this.fallingSafe, 5);
    const lane = preferredLane ?? this.lastSafeLane;
    this.lastSafeLane = lane;
    this.ticksSinceLastSafeFood = 0;
    const speed = specialTag === 'diego_rescue_dish' ? 210 : specialTag === 'emma_gold_basket' ? 195 : 225;
    return this.createItemWithSpeed(safeCase, lane, speed, specialTag);
  }

  getLastSafeLane(): LaneIndex {
    return this.lastSafeLane;
  }

  private getNearTopGlutenLanes(activeItems: readonly FallingItemState[]): Set<LaneIndex> {
    const blocked = new Set<LaneIndex>();
    for (const item of activeItems) {
      if (!item.resolved && item.foodClass === 'contains_gluten' && item.y < 230) {
        blocked.add(item.lane);
      }
    }
    return blocked;
  }

  private hasVeryCloseItem(activeItems: readonly FallingItemState[], lane: LaneIndex): boolean {
    for (const item of activeItems) {
      if (!item.resolved && item.lane === lane && item.y < 140) {
        return true;
      }
    }
    return false;
  }

  private pickFromPool(pool: readonly FoodCase[], maxDifficulty: number): FoodCase {
    const filtered = pool.filter((c) => c.difficulty <= maxDifficulty);
    const candidates = filtered.length > 0 ? filtered : pool;
    const withoutRepeat =
      candidates.length > 1 ? candidates.filter((c) => c.id !== this.lastCaseId) : candidates;
    const finalPool = withoutRepeat.length > 0 ? withoutRepeat : candidates;
    const chosen = this.prng.pick(finalPool);
    this.lastCaseId = chosen.id;
    return chosen;
  }

  private createItem(
    foodCase: FoodCase,
    lane: LaneIndex,
    profile: StageProfile,
    specialTag: FallingItemState['specialTag']
  ): FallingItemState {
    const speedSpan = profile.maxSpeedPxPerSec - profile.minSpeedPxPerSec;
    const speed = profile.minSpeedPxPerSec + this.prng.next() * speedSpan;
    return this.createItemWithSpeed(foodCase, lane, speed, specialTag);
  }

  private createItemWithSpeed(
    foodCase: FoodCase,
    lane: LaneIndex,
    speedPxPerSec: number,
    specialTag: FallingItemState['specialTag']
  ): FallingItemState {
    this.itemSeq += 1;
    const laneX = this.config.laneCentersX[lane] ?? 270;
    return {
      itemId: `item_${this.itemSeq}`,
      caseId: foodCase.id,
      foodId: foodCase.foodId,
      imageAssetId: foodCase.imageAssetId,
      foodClass: foodCase.class,
      correctAction: foodCase.correctAction,
      baseRewardId: foodCase.baseRewardId,
      difficulty: foodCase.difficulty,
      lane,
      x: laneX,
      y: -36,
      speedPxPerSec: Math.round(speedPxPerSec * 100) / 100,
      radius: 30,
      resolved: false,
      threatSeenInPlayerLane: false,
      specialTag
    };
  }
}
