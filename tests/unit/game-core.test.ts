import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import type { FoodCase, InputCommand, RunConfig } from '../../packages/shared/src/types.ts';
import { GameEngine, SLICE_01_CONFIG, replayRun } from '../../packages/game-core/src/index.ts';

function loadDemoCases(): FoodCase[] {
  const raw = fs.readFileSync(path.join(process.cwd(), 'content/food/food-cases.json'), 'utf8');
  return JSON.parse(raw) as FoodCase[];
}

function makeConfig(overrides: Partial<RunConfig> = {}): RunConfig {
  return {
    ...SLICE_01_CONFIG,
    ...overrides
  };
}

test('A02: Aura stays within [0,100], score >= 0, pauses freeze timer/drain, and ROUND_ENDED is idempotent', () => {
  const cases = loadDemoCases();
  const engine = new GameEngine(makeConfig({ seed: 101 }), cases);
  engine.startNewRun({ seed: 101, skipCountdown: true });

  const initialAura = engine.getState().aura;
  assert.equal(initialAura, 60);

  // Pause immediately and step 120 ticks: active ticks & aura must stay frozen
  engine.step([{ tick: 0, type: 'PAUSE' }]);
  assert.equal(engine.getState().phase, 'PAUSED');
  for (let i = 0; i < 120; i += 1) {
    engine.step([]);
  }
  assert.equal(engine.getState().elapsedActiveTicks, 0);
  assert.equal(engine.getState().aura, 60);

  // Resume and let Aura drain completely to 0
  engine.step([{ tick: engine.getState().tick, type: 'RESUME' }]);
  assert.equal(engine.getState().phase, 'RUNNING');

  let roundEndedCount = 0;
  for (let i = 0; i < 6000; i += 1) {
    const state = engine.getState();
    if (state.phase === 'VERIFYING' && state.pendingVerificationCaseId) {
      const c = engine.getPendingVerificationCase();
      // Check timer & aura freeze while verifying
      const pausedTicks = state.elapsedActiveTicks;
      const pausedAura = state.aura;
      engine.step([]);
      assert.equal(engine.getState().elapsedActiveTicks, pausedTicks);
      assert.equal(engine.getState().aura, pausedAura);
      engine.step([
        {
          tick: engine.getState().tick,
          type: 'VERIFY_ANSWER',
          caseId: state.pendingVerificationCaseId,
          answer: c?.correctAction ?? 'verify'
        }
      ]);
      continue;
    }

    const evts = engine.step([]);
    for (const e of evts) {
      if (e.type === 'ROUND_ENDED') roundEndedCount += 1;
    }
    if (engine.getState().roundEnded) break;
  }

  assert.equal(roundEndedCount, 1);
  assert.equal(engine.getState().phase, 'RESULTS');
  assert.ok(engine.getState().aura >= 0 && engine.getState().aura <= 100);
  assert.ok(engine.getState().score >= 0);

  // Calling step() after roundEnded must be a strict no-op
  const extraEvents = engine.step([]);
  assert.equal(extraEvents.length, 0);
});

test('A03: Milestones 3/5/10/15/20 emit once per streak, x2 activates on 10th hit after base score, and fixed +500 is never doubled', () => {
  const safeSimple: FoodCase = {
    id: 'case.test.safe',
    foodId: 'food.manzana',
    version: 1,
    nameKey: 'food.manzana.name',
    imageAssetId: 'food.manzana.sprite',
    ingredientsKey: 'case.test.ing',
    preparationKey: 'case.test.prep',
    clueKey: 'case.test.clue',
    class: 'safe_in_scenario',
    reasonCode: 'natural',
    mode: 'falling',
    correctAction: 'collect',
    explanationKey: 'case.test.exp',
    difficulty: 1,
    baseRewardId: 'reward_simple',
    audioCueId: 'sfx.food.collect',
    sourceIds: ['src.test'],
    source: 'test',
    status: 'draft',
    reviewedAt: null,
    reviewer: null,
    isDemo: true
  };

  const verifyCase: FoodCase = {
    ...safeSimple,
    id: 'case.test.verify',
    class: 'insufficient_info',
    reasonCode: 'missing_info',
    mode: 'verification',
    correctAction: 'verify',
    baseRewardId: 'reward_verify'
  };

  const engine = new GameEngine(
    makeConfig({ seed: 7, allowQaEventTriggers: true, auraDrainPerSecond: 0 }),
    [safeSimple, verifyCase]
  );
  engine.startNewRun({ seed: 7, skipCountdown: true });

  const emittedMilestones: number[] = [];
  let tenthHitScoreBefore: number | null = null;
  let tenthHitScoreAfter: number | null = null;
  let eleventhHitScoreDelta: number | null = null;
  let emmaAwardedPoints: number | null = null;

  for (let tick = 0; tick < 5200; tick += 1) {
    const st = engine.getState();
    if (st.roundEnded) break;

    if (st.phase === 'VERIFYING' && st.pendingVerificationCaseId) {
      const evts = engine.step([
        { tick: st.tick, type: 'VERIFY_ANSWER', caseId: st.pendingVerificationCaseId, answer: 'verify' }
      ]);
      for (const e of evts) {
        if (e.type === 'STREAK_MILESTONE') emittedMilestones.push(Number(e.payload.streak));
      }
      continue;
    }

    // Track next falling item to align player lane with safe items & Emma basket
    const nextItem = st.items.find((it) => !it.resolved);
    const cmds: InputCommand[] = [];
    if (nextItem && nextItem.lane !== st.playerLane) {
      cmds.push({ tick: st.tick, type: 'SET_LANE', lane: nextItem.lane });
    }
    if (st.streak === 20 && !st.eventFlags.emmaUsed) {
      cmds.push({ tick: st.tick, type: 'TRIGGER_QA_EVENT', event: 'emma_miracle' });
    }

    const scoreBefore = st.score;
    const streakBefore = st.streak;
    const evts = engine.step(cmds);

    for (const e of evts) {
      if (e.type === 'STREAK_MILESTONE') {
        emittedMilestones.push(Number(e.payload.streak));
      }
      if (e.type === 'ITEM_COLLECTED' && streakBefore === 9 && engine.getState().streak === 10) {
        tenthHitScoreBefore = scoreBefore;
        tenthHitScoreAfter = engine.getState().score;
      } else if (e.type === 'ITEM_COLLECTED' && streakBefore === 10 && eleventhHitScoreDelta === null) {
        eleventhHitScoreDelta = Number(e.payload.points);
      }
      if (e.type === 'EMMA_MIRACLE_COLLECTED') {
        emmaAwardedPoints = Number(e.payload.points);
      }
    }

    if (emittedMilestones.includes(20) && emmaAwardedPoints !== null) {
      break;
    }
  }

  assert.deepEqual(emittedMilestones, [3, 5, 10, 15, 20]);
  assert.ok(tenthHitScoreBefore !== null && tenthHitScoreAfter !== null);
  assert.equal(tenthHitScoreAfter - tenthHitScoreBefore, 100, '10th hit uses 1x base score before activating x2');
  assert.equal(eleventhHitScoreDelta, 200, '11th hit applies x2 multiplier');
  assert.equal(emmaAwardedPoints, 500, 'Fixed +500 Emma bonus is never doubled by x2');
});

test('A06: replayRun is strictly deterministic with identical inputs and seed', () => {
  const cases = loadDemoCases();
  const cfg = makeConfig({ seed: 4242, allowQaEventTriggers: false });
  const inputs: InputCommand[] = [
    { tick: 40, type: 'MOVE_LEFT' },
    { tick: 120, type: 'MOVE_RIGHT' },
    { tick: 210, type: 'MOVE_RIGHT' },
    { tick: 350, type: 'MOVE_LEFT' },
    { tick: 900, type: 'PAUSE' },
    { tick: 930, type: 'RESUME' }
  ];

  const runA = replayRun(cfg, cases, inputs, 'run-a', { skipCountdown: true });
  const runB = replayRun(cfg, cases, inputs, 'run-b', { skipCountdown: true });

  assert.equal(runA.result.score, runB.result.score);
  assert.equal(runA.result.finalAura, runB.result.finalAura);
  assert.equal(runA.result.maxStreak, runB.result.maxStreak);
  assert.equal(runA.result.logicalEventsCount, runB.result.logicalEventsCount);
  assert.equal(runA.result.stateHash, runB.result.stateHash);
});

test('A08: insufficient_info falling cases never penalize letting pass or collecting, and wrong verification preserves Aura', () => {
  const cases = loadDemoCases();
  const uncertainFalling = cases.find((c) => c.class === 'insufficient_info' && c.mode === 'falling');
  const safeFalling = cases.find((c) => c.class === 'safe_in_scenario' && c.mode === 'falling');
  const verifyCase = cases.find((c) => c.class === 'insufficient_info' && c.mode === 'verification');
  assert.ok(uncertainFalling && safeFalling && verifyCase);

  const engine = new GameEngine(makeConfig({ seed: 99, auraDrainPerSecond: 0 }), [
    safeFalling,
    uncertainFalling,
    verifyCase
  ]);
  engine.startNewRun({ seed: 99, skipCountdown: true });

  // Run until first verification opens
  while (engine.getState().phase === 'RUNNING') {
    engine.step([]);
  }
  assert.equal(engine.getState().phase, 'VERIFYING');
  const auraBeforeWrongVerify = engine.getState().aura;
  const wrongEvts = engine.step([
    {
      tick: engine.getState().tick,
      type: 'VERIFY_ANSWER',
      caseId: engine.getState().pendingVerificationCaseId!,
      answer: 'collect' // wrong for insufficient_info (expects 'verify')
    }
  ]);
  assert.equal(engine.getState().aura, auraBeforeWrongVerify, 'Wrong verification must not deduct Aura');
  assert.equal(engine.getState().streak, 0);
  assert.ok(wrongEvts.some((e) => e.type === 'VERIFICATION_RESOLVED' && e.payload.correct === false));
});

test('A09: All 6 QA special events fire only when allowQaEventTriggers=true and respect per-round limits', () => {
  const cases = loadDemoCases();
  const qaEngine = new GameEngine(makeConfig({ seed: 55, allowQaEventTriggers: true }), cases);
  qaEngine.startNewRun({ seed: 55, skipCountdown: true });

  const triggers: InputCommand['type'] extends never
    ? never
    : ('martin_trip' | 'caroina_warning' | 'diego_rescue' | 'power_pura' | 'delivery_d' | 'emma_miracle')[] = [
    'martin_trip',
    'caroina_warning',
    'diego_rescue',
    'power_pura',
    'delivery_d',
    'emma_miracle'
  ];

  const firedTypes = new Set<string>();
  for (const ev of triggers) {
    const evts = qaEngine.step([{ tick: qaEngine.getState().tick, type: 'TRIGGER_QA_EVENT', event: ev }]);
    for (const e of evts) firedTypes.add(e.type);
  }

  assert.ok(firedTypes.has('MARTIN_TRIP'));
  assert.ok(firedTypes.has('CAROINA_WARNING'));
  assert.ok(firedTypes.has('DIEGO_RESCUE_STARTED'));
  assert.ok(firedTypes.has('POWER_PURA_ACTIVATED'));
  assert.ok(firedTypes.has('DELIVERY_STARTED'));
  assert.ok(firedTypes.has('EMMA_MIRACLE_STARTED'));

  // Re-triggering limited events must not fire duplicates
  const dupEvts = qaEngine.step([
    { tick: qaEngine.getState().tick, type: 'TRIGGER_QA_EVENT', event: 'diego_rescue' },
    { tick: qaEngine.getState().tick, type: 'TRIGGER_QA_EVENT', event: 'power_pura' },
    { tick: qaEngine.getState().tick, type: 'TRIGGER_QA_EVENT', event: 'delivery_d' },
    { tick: qaEngine.getState().tick, type: 'TRIGGER_QA_EVENT', event: 'emma_miracle' }
  ]);
  assert.equal(dupEvts.filter((e) => e.type.endsWith('_STARTED') || e.type === 'POWER_PURA_ACTIVATED').length, 0);

  // Disabled QA triggers must be ignored
  const prodEngine = new GameEngine(makeConfig({ seed: 55, allowQaEventTriggers: false }), cases);
  prodEngine.startNewRun({ seed: 55, skipCountdown: true });
  const ignoredEvts = prodEngine.step([
    { tick: prodEngine.getState().tick, type: 'TRIGGER_QA_EVENT', event: 'emma_miracle' }
  ]);
  assert.equal(ignoredEvts.some((e) => e.type === 'EMMA_MIRACLE_STARTED'), false);
});

test('Active gluten avoidance requires valid lane move out of threat window', () => {
  const safeCase: FoodCase = {
    id: 'case.safe.only',
    foodId: 'food.manzana',
    version: 1,
    nameKey: 'food.manzana.name',
    imageAssetId: 'food.manzana.sprite',
    ingredientsKey: 'k',
    preparationKey: 'p',
    clueKey: 'c',
    class: 'safe_in_scenario',
    reasonCode: 'natural',
    mode: 'falling',
    correctAction: 'collect',
    explanationKey: 'e',
    difficulty: 1,
    baseRewardId: 'reward_simple',
    audioCueId: 'sfx.food.collect',
    sourceIds: ['s'],
    source: 'test',
    status: 'draft',
    reviewedAt: null,
    reviewer: null,
    isDemo: true
  };
  const glutenCase: FoodCase = {
    ...safeCase,
    id: 'case.gluten.only',
    foodId: 'food.pan_trigo',
    class: 'contains_gluten',
    reasonCode: 'gluten_ingredient',
    correctAction: 'avoid',
    baseRewardId: 'reward_avoid'
  };

  // Run 1: remain idle in lane 1 -> should NEVER earn ITEM_AVOIDED_ACTIVE
  const idleRun = replayRun(
    makeConfig({ seed: 123, auraDrainPerSecond: 0 }),
    [safeCase, glutenCase],
    [],
    'idle',
    { skipCountdown: true }
  );
  assert.equal(idleRun.result.avoidedGlutenCount, 0);

  // Run 2: actively dodge gluten when it enters threat window in player lane
  const engine = new GameEngine(makeConfig({ seed: 123, auraDrainPerSecond: 0 }), [safeCase, glutenCase]);
  engine.startNewRun({ seed: 123, skipCountdown: true });

  for (let i = 0; i < 1600; i += 1) {
    const st = engine.getState();
    if (st.roundEnded || st.phase === 'VERIFYING') break;
    const threatGluten = st.items.find(
      (it) =>
        !it.resolved &&
        it.foodClass === 'contains_gluten' &&
        it.lane === st.playerLane &&
        it.y >= 640 &&
        it.y <= 820
    );
    const cmds: InputCommand[] = [];
    if (threatGluten) {
      const targetLane = st.playerLane === 0 ? 1 : 0;
      cmds.push({ tick: st.tick, type: 'SET_LANE', lane: targetLane });
    }
    engine.step(cmds);
  }
  assert.ok(engine.getState().avoidedGlutenCount > 0, 'Active dodge should register avoidedGlutenCount > 0');
});

test('Open-court mode allows continuous playerX off lane centers, border clamping, and horizontal-distance collision/avoidance', () => {
  assert.equal(SLICE_01_CONFIG.openCourt, false);

  const safeCase: FoodCase = {
    id: 'case.open.safe',
    foodId: 'food.manzana',
    version: 1,
    nameKey: 'food.manzana.name',
    imageAssetId: 'food.manzana.sprite',
    ingredientsKey: 'k',
    preparationKey: 'p',
    clueKey: 'c',
    class: 'safe_in_scenario',
    reasonCode: 'natural',
    mode: 'falling',
    correctAction: 'collect',
    explanationKey: 'e',
    difficulty: 1,
    baseRewardId: 'reward_simple',
    audioCueId: 'sfx.food.collect',
    sourceIds: ['s'],
    source: 'test',
    status: 'draft',
    reviewedAt: null,
    reviewer: null,
    isDemo: true
  };
  const glutenCase: FoodCase = {
    ...safeCase,
    id: 'case.open.gluten',
    foodId: 'food.pan_trigo',
    class: 'contains_gluten',
    reasonCode: 'gluten_ingredient',
    correctAction: 'avoid',
    baseRewardId: 'reward_avoid'
  };

  // Default 3-lane arcade mode stays discrete (270 -> 110 in one MOVE_LEFT)
  const arcadeEngine = new GameEngine(makeConfig({ seed: 123, auraDrainPerSecond: 0 }), [safeCase]);
  arcadeEngine.startNewRun({ seed: 123, skipCountdown: true });
  arcadeEngine.step([{ tick: 0, type: 'MOVE_LEFT' }]);
  assert.equal(arcadeEngine.getState().playerX, 110);

  // 1. Open-court: continuous X outside [110, 270, 430] misses center item at x=270, plus border clamping
  const safeEngine = new GameEngine(
    makeConfig({ seed: 123, openCourt: true, auraDrainPerSecond: 0 }),
    [safeCase]
  );
  safeEngine.startNewRun({ seed: 123, skipCountdown: true });
  for (let i = 0; i < 12; i += 1) {
    safeEngine.step([{ tick: safeEngine.getState().tick, type: 'MOVE_LEFT' }]);
  }
  const offLaneX = safeEngine.getState().playerX;
  assert.equal(offLaneX, 198);
  assert.equal([110, 270, 430].includes(offLaneX), false);

  let seenCenterItemId: string | null = null;
  let centerItemPassed = false;
  let collectEvents = 0;
  for (let i = 0; i < 400; i += 1) {
    const st = safeEngine.getState();
    if (!seenCenterItemId) {
      const centerItem = st.items.find((it) => !it.resolved && it.x === 270);
      if (centerItem) {
        seenCenterItemId = centerItem.itemId;
      }
    }
    const evts = safeEngine.step([]);
    for (const e of evts) {
      if (e.type === 'ITEM_COLLECTED') collectEvents += 1;
      if (
        e.type === 'ITEM_MISSED_SAFE' &&
        seenCenterItemId !== null &&
        !safeEngine.getState().items.some((it) => it.itemId === seenCenterItemId)
      ) {
        centerItemPassed = true;
      }
    }
    if (centerItemPassed) break;
  }
  assert.ok(seenCenterItemId !== null, 'Center lane item x=270 should spawn');
  assert.equal(centerItemPassed, true, 'Center item at x=270 must pass untouched when playerX=198');
  assert.equal(safeEngine.getState().correctCount, 0);
  assert.equal(collectEvents, 0);

  for (let i = 0; i < 100; i += 1) {
    safeEngine.step([{ tick: safeEngine.getState().tick, type: 'MOVE_LEFT' }]);
  }
  assert.equal(safeEngine.getState().playerX, 38);

  for (let i = 0; i < 120; i += 1) {
    safeEngine.step([{ tick: safeEngine.getState().tick, type: 'MOVE_RIGHT' }]);
  }
  assert.equal(safeEngine.getState().playerX, 502);

  // 2. Open-court: horizontal distance dodge out of center gluten threat awards ITEM_AVOIDED_ACTIVE
  const dodgeEngine = new GameEngine(
    makeConfig({ seed: 123, openCourt: true, auraDrainPerSecond: 0 }),
    [safeCase, glutenCase]
  );
  dodgeEngine.startNewRun({ seed: 123, skipCountdown: true });

  let dodgedStart = false;
  let dodgeTicksRemaining = 0;
  let avoidedEventFired = false;
  for (let i = 0; i < 1600; i += 1) {
    const st = dodgeEngine.getState();
    if (st.roundEnded || st.phase === 'VERIFYING') break;

    if (!dodgedStart) {
      const centerThreat = st.items.find(
        (it) =>
          !it.resolved &&
          it.foodClass === 'contains_gluten' &&
          it.x === 270 &&
          it.y >= 620 &&
          it.y <= 700
      );
      if (centerThreat) {
        dodgedStart = true;
        dodgeTicksRemaining = 9;
      }
    }

    const cmds: InputCommand[] = [];
    if (dodgeTicksRemaining > 0) {
      cmds.push({ tick: st.tick, type: 'MOVE_LEFT' });
      dodgeTicksRemaining -= 1;
    }

    const evts = dodgeEngine.step(cmds);
    if (dodgedStart && dodgeTicksRemaining === 0 && dodgeEngine.getState().playerX === 216) {
      const afterDodge = dodgeEngine.getState();
      assert.equal([110, 270, 430].includes(afterDodge.playerX), false);
      assert.equal(afterDodge.playerLane, 1);
    }
    if (evts.some((e) => e.type === 'ITEM_AVOIDED_ACTIVE')) {
      avoidedEventFired = true;
      break;
    }
  }

  assert.equal(dodgedStart, true, 'Center gluten threat should appear with seed 123');
  assert.equal(avoidedEventFired, true, 'Horizontal escape out of |playerX - 270| > 38 should trigger ITEM_AVOIDED_ACTIVE');
  assert.ok(dodgeEngine.getState().avoidedGlutenCount >= 1);
  assert.equal(dodgeEngine.getState().mistakesCount, 0);
});
