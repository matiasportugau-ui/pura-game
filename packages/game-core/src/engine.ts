import type {
  ActiveEventFlags,
  CharacterId,
  DialogueGroupId,
  FallingItemState,
  FoodCase,
  GameEvent,
  GameState,
  InputCommand,
  LaneIndex,
  RunConfig,
  RunResult
} from '../../shared/src/types.ts';
import { SLICE_01_CONSTANTS, SLICE_01_REWARDS, validateRunConfig } from './config.ts';
import { createPrng, hashState, type Mulberry32Prng } from './prng.ts';
import { FairSpawner } from './spawner.ts';

export interface StartRunOptions {
  seed?: number;
  skipCountdown?: boolean;
}

export interface ReplayRunOutput {
  finalState: GameState;
  result: RunResult;
  events: GameEvent[];
}

const MAX_RECENT_EVENTS = 24;

function clampLane(lane: number): LaneIndex {
  if (lane <= 0) return 0;
  if (lane >= 2) return 2;
  return 1;
}

function createInitialEventFlags(): ActiveEventFlags {
  return {
    powerAvailable: false,
    powerUsed: false,
    powerRemainingTicks: 0,
    rescueUsed: false,
    deliveryUsed: false,
    deliveryRemainingTicks: 0,
    deliveryBonusAwarded: false,
    emmaUsed: false,
    caroinaCooldownTicks: 0,
    verificationsTriggered: 0
  };
}

/**
 * Pure deterministic 60 Hz simulation engine for PURA GAME E1.
 * Zero DOM, Phaser, or network dependencies.
 */
export class GameEngine {
  private readonly config: RunConfig;
  private readonly casesById: Map<string, FoodCase>;
  private readonly allCases: readonly FoodCase[];
  private prng: Mulberry32Prng;
  private spawner: FairSpawner;
  private state: GameState;
  private eventSeq = 0;
  private logicalEventsCount = 0;
  private recordedInputs: InputCommand[] = [];
  private activeSeed: number;
  private auraWasLow = false;
  private deliveryWaveCooldownTicks = 0;

  constructor(config: RunConfig, cases: readonly FoodCase[]) {
    const errors = validateRunConfig(config);
    if (errors.length > 0) {
      throw new Error(`Invalid RunConfig: ${errors.join('; ')}`);
    }
    this.config = config;
    this.allCases = cases;
    this.casesById = new Map(cases.map((c) => [c.id, c]));
    this.activeSeed = config.seed;
    this.prng = createPrng(this.activeSeed);
    this.spawner = new FairSpawner(this.allCases, this.config, this.prng);
    this.state = this.createBaseState('HOME', 0);
  }

  startHome(): void {
    this.state = this.createBaseState('HOME', 0);
  }

  startTutorial(): void {
    this.state = this.createBaseState('TUTORIAL', 0);
  }

  completeTutorial(): void {
    if (this.state.phase === 'TUTORIAL') {
      this.state.phase = 'HOME';
    }
  }

  startNewRun(options?: StartRunOptions): void {
    const seed = options?.seed ?? this.config.seed;
    this.activeSeed = seed;
    this.prng = createPrng(seed);
    this.spawner = new FairSpawner(this.allCases, this.config, this.prng);
    this.eventSeq = 0;
    this.logicalEventsCount = 0;
    this.recordedInputs = [];
    this.auraWasLow = false;
    this.deliveryWaveCooldownTicks = 0;

    const skipCountdown = options?.skipCountdown === true;
    const countdownTicks = skipCountdown ? 0 : SLICE_01_CONSTANTS.countdownSeconds * this.config.tickRateHz;
    this.state = this.createBaseState(skipCountdown ? 'RUNNING' : 'COUNTDOWN', countdownTicks);
  }

  getState(): Readonly<GameState> {
    return this.state;
  }

  getCaseById(caseId: string): FoodCase | null {
    return this.casesById.get(caseId) ?? null;
  }

  getPendingVerificationCase(): FoodCase | null {
    if (!this.state.pendingVerificationCaseId) return null;
    return this.casesById.get(this.state.pendingVerificationCaseId) ?? null;
  }

  /**
   * Advances simulation by exactly one fixed 60 Hz tick.
   * Execution order:
   *   input -> move/fall -> collision/active-avoid -> score/aura/streak -> special-events -> termination
   */
  step(commands: readonly InputCommand[] = []): GameEvent[] {
    if (this.state.roundEnded || this.state.phase === 'RESULTS') {
      return [];
    }

    const tickEvents: GameEvent[] = [];

    if (this.state.phase === 'COUNTDOWN') {
      this.state.tick += 1;
      if (this.state.countdownTicksRemaining > 0) {
        this.state.countdownTicksRemaining -= 1;
      }
      if (this.state.countdownTicksRemaining <= 0) {
        this.state.phase = 'RUNNING';
        this.pushEvent(tickEvents, 'COUNTDOWN_FINISHED', { seed: this.activeSeed }, undefined, undefined, 'sfx.ui.confirm');
      }
      return tickEvents;
    }

    if (this.state.phase === 'PAUSED') {
      this.state.tick += 1;
      for (const cmd of commands) {
        if (cmd.type === 'RESUME') {
          this.recordedInputs.push({ ...cmd, tick: this.state.tick - 1 });
          this.state.phase = this.state.pendingVerificationCaseId !== null ? 'VERIFYING' : 'RUNNING';
          break;
        }
      }
      return tickEvents;
    }

    if (this.state.phase === 'VERIFYING') {
      this.state.tick += 1;
      for (const cmd of commands) {
        if (cmd.type === 'PAUSE') {
          this.recordedInputs.push({ ...cmd, tick: this.state.tick - 1 });
          this.state.phase = 'PAUSED';
          return tickEvents;
        }
        if (cmd.type === 'VERIFY_ANSWER') {
          this.recordedInputs.push({ ...cmd, tick: this.state.tick - 1 });
          this.resolveVerification(cmd.caseId, cmd.answer, tickEvents);
          return tickEvents;
        }
      }
      return tickEvents;
    }

    if (this.state.phase !== 'RUNNING') {
      return tickEvents;
    }

    // 1. INPUT
    const openCourt = this.isOpenCourt();
    const openCourtStepPx = SLICE_01_CONSTANTS.openCourtSpeedPxPerSec / this.config.tickRateHz;
    let movedThisTickFromLane: LaneIndex | null = null;
    let movedThisTickFromX: number | null = null;
    for (const cmd of commands) {
      if (cmd.type === 'PAUSE') {
        this.recordedInputs.push({ ...cmd, tick: this.state.tick });
        this.state.tick += 1;
        this.state.phase = 'PAUSED';
        return tickEvents;
      }
      if (cmd.type === 'MOVE_LEFT') {
        this.recordedInputs.push({ ...cmd, tick: this.state.tick });
        if (openCourt) {
          const prevX = this.state.playerX;
          if (this.movePlayerX(-openCourtStepPx) && movedThisTickFromX === null) {
            movedThisTickFromX = prevX;
          }
        } else if (this.state.playerLane > 0) {
          movedThisTickFromLane = this.state.playerLane;
          this.setPlayerLane(clampLane(this.state.playerLane - 1));
        }
      } else if (cmd.type === 'MOVE_RIGHT') {
        this.recordedInputs.push({ ...cmd, tick: this.state.tick });
        if (openCourt) {
          const prevX = this.state.playerX;
          if (this.movePlayerX(openCourtStepPx) && movedThisTickFromX === null) {
            movedThisTickFromX = prevX;
          }
        } else if (this.state.playerLane < 2) {
          movedThisTickFromLane = this.state.playerLane;
          this.setPlayerLane(clampLane(this.state.playerLane + 1));
        }
      } else if (cmd.type === 'SET_LANE') {
        this.recordedInputs.push({ ...cmd, tick: this.state.tick });
        if (openCourt) {
          const prevX = this.state.playerX;
          const targetLane = clampLane(cmd.lane);
          const targetX = this.config.laneCentersX[targetLane] ?? 270;
          if (targetX !== prevX) {
            if (movedThisTickFromX === null) {
              movedThisTickFromX = prevX;
            }
            this.setPlayerLane(targetLane);
          }
        } else if (cmd.lane !== this.state.playerLane) {
          movedThisTickFromLane = this.state.playerLane;
          this.setPlayerLane(clampLane(cmd.lane));
        }
      } else if (cmd.type === 'ACTIVATE_POWER') {
        this.recordedInputs.push({ ...cmd, tick: this.state.tick });
        this.tryActivatePower(tickEvents);
      } else if (cmd.type === 'TRIGGER_QA_EVENT') {
        if (this.config.allowQaEventTriggers) {
          this.recordedInputs.push({ ...cmd, tick: this.state.tick });
          this.triggerQaEvent(cmd.event, tickEvents);
        }
      }
    }

    // Mark threatWindow immediately for any gluten item that was in range before the player moved out
    if (openCourt ? movedThisTickFromX !== null : movedThisTickFromLane !== null) {
      const topY = this.config.avatarY - SLICE_01_CONSTANTS.threatWindowTopOffsetPx;
      const bottomY = this.config.avatarY + SLICE_01_CONSTANTS.threatWindowBottomOffsetPx;
      for (const item of this.state.items) {
        const wasInThreat = openCourt
          ? movedThisTickFromX !== null && this.isWithinHorizontalHitRange(item.x, movedThisTickFromX)
          : item.lane === movedThisTickFromLane;
        if (
          !item.resolved &&
          item.foodClass === 'contains_gluten' &&
          wasInThreat &&
          item.y >= topY &&
          item.y <= bottomY
        ) {
          item.threatSeenInPlayerLane = true;
        }
      }
    }

    // 2. MOVE / FALL & ACTIVE TIMERS
    this.state.tick += 1;
    this.state.elapsedActiveTicks += 1;
    this.updateStage();
    this.updateTimers(tickEvents);
    this.applyAuraDrain(tickEvents);

    const speedFactor = this.state.eventFlags.powerRemainingTicks > 0 ? this.config.slowMoMultiplier : 1;
    const dtSeconds = 1 / this.config.tickRateHz;
    const threatTopY = this.config.avatarY - SLICE_01_CONSTANTS.threatWindowTopOffsetPx;
    const threatBottomY = this.config.avatarY + SLICE_01_CONSTANTS.threatWindowBottomOffsetPx;

    for (const item of this.state.items) {
      if (item.resolved) continue;
      item.y += item.speedPxPerSec * speedFactor * dtSeconds;
      const inThreatHorizontal = openCourt
        ? this.isWithinHorizontalHitRange(item.x, this.state.playerX)
        : item.lane === this.state.playerLane;
      if (
        item.foodClass === 'contains_gluten' &&
        inThreatHorizontal &&
        item.y >= threatTopY &&
        item.y <= threatBottomY
      ) {
        item.threatSeenInPlayerLane = true;
      }
    }

    // Spawner (Delivery wave overrides normal spawns briefly)
    if (this.state.eventFlags.deliveryRemainingTicks > 0) {
      if (this.deliveryWaveCooldownTicks <= 0) {
        const lane = clampLane(this.prng.nextInt(0, 3));
        const deliveryItem = this.spawner.spawnSpecialItem('delivery_order', lane);
        this.state.items.push(deliveryItem);
        this.deliveryWaveCooldownTicks = 34;
      } else {
        this.deliveryWaveCooldownTicks -= 1;
      }
    } else {
      const newlySpawned = this.spawner.step({
        elapsedActiveTicks: this.state.elapsedActiveTicks,
        stage: this.state.stage,
        aura: this.state.aura,
        activeItems: this.state.items
      });
      for (const item of newlySpawned) {
        this.state.items.push(item);
      }
    }

    // 3. COLLISION / ACTIVE-AVOID / PASS & 4. SCORE / AURA / STREAK
    const passBottomY = this.config.avatarY + SLICE_01_CONSTANTS.hitboxHalfHeightPx + 18;
    for (const item of this.state.items) {
      if (item.resolved) continue;

      const dx = Math.abs(item.x - this.state.playerX);
      const dy = Math.abs(item.y - this.config.avatarY);
      const collides =
        dx <= SLICE_01_CONSTANTS.hitboxHalfWidthPx && dy <= SLICE_01_CONSTANTS.hitboxHalfHeightPx;

      if (collides) {
        this.resolveCollision(item, tickEvents);
        continue;
      }

      if (item.y > passBottomY) {
        this.resolveItemPassed(item, tickEvents);
      }
    }

    // Prune resolved items that left screen
    this.state.items = this.state.items.filter((item) => !item.resolved && item.y <= this.config.worldHeight + 80);

    // 5. SPECIAL EVENTS & VERIFICATIONS
    this.evaluateSpecialEventsAndVerifications(tickEvents);

    // 6. TERMINATION (idempotent)
    this.checkTermination(tickEvents);

    return tickEvents;
  }

  getResult(runId: string): RunResult {
    const terminalReason = this.state.terminalReason ?? 'time_up';
    const snapshot = {
      rulesVersion: this.config.rulesVersion,
      contentVersion: this.config.contentVersion,
      seed: this.activeSeed,
      score: this.state.score,
      finalAura: Math.round(this.state.aura * 1000) / 1000,
      elapsedActiveTicks: this.state.elapsedActiveTicks,
      maxStreak: this.state.maxStreak,
      correctCount: this.state.correctCount,
      avoidedGlutenCount: this.state.avoidedGlutenCount,
      mistakesCount: this.state.mistakesCount,
      verificationsCorrect: this.state.verificationsCorrect,
      unlockedCaseIds: this.state.unlockedCaseIds,
      terminalReason,
      logicalEventsCount: this.logicalEventsCount
    };

    return {
      runId,
      rulesVersion: this.config.rulesVersion,
      contentVersion: this.config.contentVersion,
      seed: this.activeSeed,
      inputs: this.recordedInputs.slice(),
      score: this.state.score,
      finalAura: snapshot.finalAura,
      elapsedActiveTicks: this.state.elapsedActiveTicks,
      maxStreak: this.state.maxStreak,
      correctCount: this.state.correctCount,
      avoidedGlutenCount: this.state.avoidedGlutenCount,
      mistakesCount: this.state.mistakesCount,
      verificationsCorrect: this.state.verificationsCorrect,
      unlockedCaseIds: this.state.unlockedCaseIds.slice(),
      terminalReason,
      logicalEventsCount: this.logicalEventsCount,
      stateHash: hashState(snapshot)
    };
  }

  private createBaseState(phase: GameState['phase'], countdownTicksRemaining: number): GameState {
    const startLane: LaneIndex = 1;
    return {
      phase,
      tick: 0,
      countdownTicksRemaining,
      elapsedActiveTicks: 0,
      stage: 1,
      playerLane: startLane,
      playerX: this.config.laneCentersX[startLane] ?? 270,
      aura: this.config.initialAura,
      score: 0,
      streak: 0,
      maxStreak: 0,
      multiplier: 1,
      correctCount: 0,
      avoidedGlutenCount: 0,
      mistakesCount: 0,
      verificationsCorrect: 0,
      unlockedCaseIds: [],
      emittedMilestonesInStreak: [],
      items: [],
      pendingVerificationCaseId: null,
      eventFlags: createInitialEventFlags(),
      terminalReason: null,
      roundEnded: false,
      recentEvents: []
    };
  }

  private setPlayerLane(lane: LaneIndex): void {
    this.state.playerLane = lane;
    this.state.playerX = this.config.laneCentersX[lane] ?? 270;
  }

  private isOpenCourt(): boolean {
    return this.config.openCourt === true;
  }

  private isWithinHorizontalHitRange(itemX: number, playerX: number): boolean {
    return Math.abs(playerX - itemX) <= SLICE_01_CONSTANTS.hitboxHalfWidthPx;
  }

  private nearestLaneForX(x: number): LaneIndex {
    let bestLane: LaneIndex = 1;
    let bestDist = Number.POSITIVE_INFINITY;
    const lanes: readonly LaneIndex[] = [0, 1, 2];
    for (const lane of lanes) {
      const center = this.config.laneCentersX[lane];
      const dist = Math.abs(x - center);
      if (dist < bestDist) {
        bestDist = dist;
        bestLane = lane;
      }
    }
    return bestLane;
  }

  private movePlayerX(deltaPx: number): boolean {
    const minX = SLICE_01_CONSTANTS.openCourtEdgeMarginPx;
    const maxX = this.config.worldWidth - SLICE_01_CONSTANTS.openCourtEdgeMarginPx;
    const nextX = Math.max(minX, Math.min(maxX, this.state.playerX + deltaPx));
    if (nextX === this.state.playerX) {
      return false;
    }
    this.state.playerX = nextX;
    this.state.playerLane = this.nearestLaneForX(nextX);
    return true;
  }

  private updateStage(): void {
    const stageTicks = this.config.stageDurationSeconds * this.config.tickRateHz;
    if (this.state.elapsedActiveTicks < stageTicks) {
      this.state.stage = 1;
    } else if (this.state.elapsedActiveTicks < stageTicks * 2) {
      this.state.stage = 2;
    } else {
      this.state.stage = 3;
    }
  }

  private updateTimers(tickEvents: GameEvent[]): void {
    if (this.state.eventFlags.powerRemainingTicks > 0) {
      this.state.eventFlags.powerRemainingTicks -= 1;
    }
    if (this.state.eventFlags.caroinaCooldownTicks > 0) {
      this.state.eventFlags.caroinaCooldownTicks -= 1;
    }
    if (this.state.eventFlags.deliveryRemainingTicks > 0) {
      this.state.eventFlags.deliveryRemainingTicks -= 1;
      if (this.state.eventFlags.deliveryRemainingTicks === 0) {
        this.pushEvent(
          tickEvents,
          'DELIVERY_COMPLETED',
          { bonusAwarded: this.state.eventFlags.deliveryBonusAwarded },
          'delivery_d',
          'delivery.end',
          'sfx.ui.confirm'
        );
      }
    }
  }

  private applyAuraDrain(tickEvents: GameEvent[]): void {
    const drainPerTick = this.config.auraDrainPerSecond / this.config.tickRateHz;
    this.state.aura = Math.max(0, this.state.aura - drainPerTick);

    if (this.state.aura <= SLICE_01_CONSTANTS.auraLowThreshold && !this.auraWasLow) {
      this.auraWasLow = true;
      this.pushEvent(
        tickEvents,
        'AURA_LOW',
        { aura: Math.round(this.state.aura) },
        'caroina',
        'aura.low',
        'sfx.character.caroina.warn'
      );
    } else if (this.state.aura >= 28 && this.auraWasLow) {
      this.auraWasLow = false;
    }

    if (
      this.state.aura > 0 &&
      this.state.aura <= SLICE_01_CONSTANTS.auraRescueThreshold &&
      !this.state.eventFlags.rescueUsed &&
      this.state.eventFlags.deliveryRemainingTicks === 0
    ) {
      this.triggerDiegoRescue(tickEvents);
    }
  }

  private resolveCollision(item: FallingItemState, tickEvents: GameEvent[]): void {
    item.resolved = true;
    this.unlockCase(item.caseId);

    if (item.specialTag === 'diego_rescue_dish') {
      const prevAura = this.state.aura;
      this.state.aura = Math.min(this.config.maxAura, this.state.aura + SLICE_01_CONSTANTS.diegoRescueAura);
      const gained = SLICE_01_CONSTANTS.diegoRescuePoints * this.state.multiplier;
      this.state.score += gained;
      this.pushEvent(
        tickEvents,
        'DIEGO_RESCUE_COMPLETED',
        { auraDelta: SLICE_01_CONSTANTS.diegoRescueAura, points: gained },
        'diego',
        'diego.rescue',
        'sfx.food.pura'
      );
      if (prevAura <= 20 && this.state.aura > 20) {
        this.pushEvent(
          tickEvents,
          'AURA_RECOVERED',
          { aura: Math.round(this.state.aura) },
          'diego',
          'aura.recovered',
          'sfx.food.collect'
        );
      }
      return;
    }

    if (item.specialTag === 'emma_gold_basket') {
      // Fixed +500 bonus (never doubled by x2)
      const bonus = SLICE_01_REWARDS.reward_bonus.points;
      this.state.score += bonus;
      this.pushEvent(
        tickEvents,
        'EMMA_MIRACLE_COLLECTED',
        { points: bonus, fixedBonus: true },
        'emma',
        'emma.miracle',
        'sfx.food.pura'
      );
      return;
    }

    if (item.specialTag === 'delivery_order') {
      let pointsAwarded = 0;
      if (!this.state.eventFlags.deliveryBonusAwarded) {
        this.state.eventFlags.deliveryBonusAwarded = true;
        pointsAwarded = SLICE_01_REWARDS.reward_bonus.points;
      } else {
        pointsAwarded = SLICE_01_REWARDS.reward_simple.points * this.state.multiplier;
      }
      this.state.score += pointsAwarded;
      this.state.aura = Math.min(this.config.maxAura, this.state.aura + SLICE_01_REWARDS.reward_simple.aura);
      this.state.correctCount += 1;
      this.pushEvent(
        tickEvents,
        'ITEM_COLLECTED',
        { caseId: item.caseId, points: pointsAwarded, deliveryOrder: true },
        'delivery_d',
        'capture.correct',
        'sfx.food.collect'
      );
      return;
    }

    if (item.foodClass === 'safe_in_scenario') {
      const rule = SLICE_01_REWARDS[item.baseRewardId] ?? SLICE_01_REWARDS.reward_simple;
      // Compute reward with CURRENT multiplier BEFORE checking streak 10 activation
      const points = rule.points * this.state.multiplier;
      const prevAura = this.state.aura;
      this.state.score += points;
      this.state.aura = Math.min(this.config.maxAura, this.state.aura + rule.aura);
      this.state.correctCount += 1;
      const dialogueGroup: DialogueGroupId =
        item.baseRewardId === 'reward_pura_star' ? 'food.pura' : 'capture.correct';
      const audioCue = item.baseRewardId === 'reward_pura_star' ? 'sfx.food.pura' : 'sfx.food.collect';

      this.pushEvent(
        tickEvents,
        'ITEM_COLLECTED',
        {
          caseId: item.caseId,
          points,
          auraDelta: rule.aura,
          multiplierApplied: this.state.multiplier
        },
        'avatar',
        dialogueGroup,
        audioCue
      );

      if (prevAura <= 20 && this.state.aura > 20) {
        this.pushEvent(
          tickEvents,
          'AURA_RECOVERED',
          { aura: Math.round(this.state.aura) },
          'avatar',
          'aura.recovered'
        );
      }

      this.incrementStreak(tickEvents);
      return;
    }

    if (item.foodClass === 'contains_gluten') {
      this.state.score = Math.max(0, this.state.score - SLICE_01_CONSTANTS.glutenPenaltyPoints);
      this.state.aura = Math.max(0, this.state.aura - SLICE_01_CONSTANTS.glutenPenaltyAura);
      this.state.mistakesCount += 1;
      this.resetStreak();

      this.pushEvent(
        tickEvents,
        'ITEM_GLUTEN_HIT',
        {
          caseId: item.caseId,
          pointsDelta: -SLICE_01_CONSTANTS.glutenPenaltyPoints,
          auraDelta: -SLICE_01_CONSTANTS.glutenPenaltyAura
        },
        'avatar',
        'capture.error',
        'sfx.food.error'
      );

      this.pushEvent(
        tickEvents,
        'MARTIN_TRIP',
        { reason: 'gluten_hit', caseId: item.caseId },
        'martin',
        'martin.trip',
        'sfx.character.martin.trip'
      );

      if (this.state.eventFlags.caroinaCooldownTicks === 0) {
        this.state.eventFlags.caroinaCooldownTicks = SLICE_01_CONSTANTS.caroinaCooldownTicks;
        this.pushEvent(
          tickEvents,
          'CAROINA_WARNING',
          { reason: 'gluten_hit', aura: Math.round(this.state.aura) },
          'caroina',
          'caroina.warning',
          'sfx.character.caroina.warn'
        );
      }
      return;
    }

    // insufficient_info falling item: never rewards guessing and never penalizes
    this.pushEvent(
      tickEvents,
      'ITEM_COLLECTED',
      { caseId: item.caseId, points: 0, auraDelta: 0, uncertain: true },
      'caroina',
      'food.uncertain',
      'sfx.food.inspect'
    );
  }

  private resolveItemPassed(item: FallingItemState, tickEvents: GameEvent[]): void {
    item.resolved = true;

    if (item.foodClass === 'contains_gluten') {
      const clearedThreat = this.isOpenCourt()
        ? !this.isWithinHorizontalHitRange(item.x, this.state.playerX)
        : item.lane !== this.state.playerLane;
      if (item.threatSeenInPlayerLane && clearedThreat) {
        const points = SLICE_01_REWARDS.reward_avoid.points * this.state.multiplier;
        this.state.score += points;
        this.state.avoidedGlutenCount += 1;
        this.unlockCase(item.caseId);
        this.pushEvent(
          tickEvents,
          'ITEM_AVOIDED_ACTIVE',
          { caseId: item.caseId, points, multiplierApplied: this.state.multiplier },
          'avatar',
          'avoid.gluten',
          'sfx.food.avoid'
        );
        this.incrementStreak(tickEvents);
      }
      return;
    }

    if (item.foodClass === 'safe_in_scenario' && item.specialTag === 'none') {
      // slice-01: letting a safe item pass yields 0 points, 0 aura, and does not break streak
      this.pushEvent(
        tickEvents,
        'ITEM_MISSED_SAFE',
        { caseId: item.caseId },
        undefined,
        undefined,
        undefined
      );
      return;
    }

    // insufficient_info passing untouched: prudent caution, 0 penalty, streak preserved
    if (item.foodClass === 'insufficient_info') {
      this.unlockCase(item.caseId);
    }
  }

  private incrementStreak(tickEvents: GameEvent[]): void {
    this.state.streak += 1;
    if (this.state.streak > this.state.maxStreak) {
      this.state.maxStreak = this.state.streak;
    }

    for (const milestone of SLICE_01_CONSTANTS.streakMilestones) {
      if (this.state.streak === milestone && !this.state.emittedMilestonesInStreak.includes(milestone)) {
        this.state.emittedMilestonesInStreak.push(milestone);
        const dialogueGroup = `streak.${milestone}` as DialogueGroupId;
        this.pushEvent(
          tickEvents,
          'STREAK_MILESTONE',
          { streak: milestone },
          'avatar',
          dialogueGroup,
          milestone === 10 ? 'sfx.combo.10' : 'sfx.ui.confirm'
        );
      }
    }

    if (this.state.streak === SLICE_01_CONSTANTS.multiplierStreakThreshold && this.state.multiplier === 1) {
      this.state.multiplier = 2;
      this.pushEvent(
        tickEvents,
        'MULTIPLIER_CHANGED',
        { multiplier: 2, streak: this.state.streak },
        'avatar',
        undefined,
        'sfx.combo.10'
      );
    }

    if (
      this.state.streak === SLICE_01_CONSTANTS.powerPuraStreakThreshold &&
      !this.state.eventFlags.powerUsed &&
      !this.state.eventFlags.powerAvailable
    ) {
      this.state.eventFlags.powerAvailable = true;
      this.pushEvent(
        tickEvents,
        'POWER_PURA_READY',
        { streak: this.state.streak },
        undefined,
        'power.pura',
        'sfx.food.pura'
      );
    }
  }

  private resetStreak(): void {
    this.state.streak = 0;
    this.state.multiplier = 1;
    this.state.emittedMilestonesInStreak = [];
  }

  private tryActivatePower(tickEvents: GameEvent[]): void {
    if (!this.state.eventFlags.powerAvailable || this.state.eventFlags.powerUsed) {
      return;
    }
    this.state.eventFlags.powerAvailable = false;
    this.state.eventFlags.powerUsed = true;
    this.state.eventFlags.powerRemainingTicks =
      this.config.slowMoDurationSeconds * this.config.tickRateHz;
    this.pushEvent(
      tickEvents,
      'POWER_PURA_ACTIVATED',
      {
        slowMoMultiplier: this.config.slowMoMultiplier,
        durationTicks: this.state.eventFlags.powerRemainingTicks
      },
      undefined,
      'power.pura',
      'sfx.food.pura'
    );
  }

  private evaluateSpecialEventsAndVerifications(tickEvents: GameEvent[]): void {
    const t = this.state.elapsedActiveTicks;
    const [verify1, verify2] = SLICE_01_CONSTANTS.verificationActiveTicks;

    if (t === verify1 && this.state.eventFlags.verificationsTriggered < 1) {
      this.openVerification(tickEvents);
      return;
    }
    if (t === verify2 && this.state.eventFlags.verificationsTriggered < 2) {
      this.openVerification(tickEvents);
      return;
    }

    if (
      t === SLICE_01_CONSTANTS.naturalDeliveryTick &&
      !this.state.eventFlags.deliveryUsed &&
      this.state.phase === 'RUNNING'
    ) {
      this.triggerDelivery(tickEvents);
    }

    if (
      t === SLICE_01_CONSTANTS.naturalEmmaTick &&
      !this.state.eventFlags.emmaUsed &&
      this.state.eventFlags.deliveryRemainingTicks === 0 &&
      this.state.phase === 'RUNNING'
    ) {
      this.triggerEmmaMiracle(tickEvents);
    }
  }

  private openVerification(tickEvents: GameEvent[]): void {
    const nextCase = this.spawner.nextVerificationCase();
    if (!nextCase) return;
    this.state.eventFlags.verificationsTriggered += 1;
    this.state.pendingVerificationCaseId = nextCase.id;
    this.state.phase = 'VERIFYING';
    this.pushEvent(
      tickEvents,
      'VERIFICATION_OPENED',
      { caseId: nextCase.id, stage: this.state.stage },
      'caroina',
      undefined,
      'sfx.food.inspect'
    );
  }

  private resolveVerification(caseId: string, answer: FoodCase['correctAction'], tickEvents: GameEvent[]): void {
    const targetCaseId = this.state.pendingVerificationCaseId ?? caseId;
    const foodCase = this.casesById.get(targetCaseId);
    const isCorrect = foodCase !== undefined && answer === foodCase.correctAction;

    this.unlockCase(targetCaseId);
    this.state.pendingVerificationCaseId = null;
    this.state.phase = 'RUNNING';

    if (isCorrect) {
      const points = SLICE_01_REWARDS.reward_verify.points * this.state.multiplier;
      this.state.score += points;
      this.state.verificationsCorrect += 1;
      this.state.correctCount += 1;
      this.pushEvent(
        tickEvents,
        'VERIFICATION_RESOLVED',
        { caseId: targetCaseId, correct: true, points, answer },
        'caroina',
        'verify.correct',
        'sfx.food.inspect'
      );
      this.incrementStreak(tickEvents);
    } else {
      this.state.mistakesCount += 1;
      this.resetStreak();
      this.pushEvent(
        tickEvents,
        'VERIFICATION_RESOLVED',
        { caseId: targetCaseId, correct: false, points: 0, answer },
        'caroina',
        'verify.incorrect',
        'sfx.food.error'
      );
    }
  }

  private triggerDiegoRescue(tickEvents: GameEvent[]): void {
    if (this.state.eventFlags.rescueUsed) return;
    this.state.eventFlags.rescueUsed = true;
    this.pushEvent(
      tickEvents,
      'DIEGO_RESCUE_STARTED',
      { aura: Math.round(this.state.aura) },
      'diego',
      'diego.rescue',
      'sfx.character.diego.rescue'
    );
    const rescueItem = this.spawner.spawnSpecialItem('diego_rescue_dish', this.spawner.getLastSafeLane());
    this.state.items.push(rescueItem);
  }

  private triggerDelivery(tickEvents: GameEvent[]): void {
    if (this.state.eventFlags.deliveryUsed) return;
    this.state.eventFlags.deliveryUsed = true;
    this.state.eventFlags.deliveryRemainingTicks =
      this.config.deliveryDurationSeconds * this.config.tickRateHz;
    this.deliveryWaveCooldownTicks = 0;
    this.pushEvent(
      tickEvents,
      'DELIVERY_STARTED',
      { durationTicks: this.state.eventFlags.deliveryRemainingTicks },
      'delivery_d',
      'delivery.start',
      'sfx.character.delivery'
    );
  }

  private triggerEmmaMiracle(tickEvents: GameEvent[]): void {
    if (this.state.eventFlags.emmaUsed) return;
    this.state.eventFlags.emmaUsed = true;
    this.pushEvent(
      tickEvents,
      'EMMA_MIRACLE_STARTED',
      { bonusPoints: SLICE_01_REWARDS.reward_bonus.points },
      'emma',
      'emma.miracle',
      'sfx.character.emma.miracle'
    );
    const goldBasket = this.spawner.spawnSpecialItem('emma_gold_basket', this.spawner.getLastSafeLane());
    this.state.items.push(goldBasket);
  }

  private triggerQaEvent(event: NonNullable<Extract<InputCommand, { type: 'TRIGGER_QA_EVENT' }>['event']>, tickEvents: GameEvent[]): void {
    if (event === 'martin_trip') {
      this.pushEvent(tickEvents, 'MARTIN_TRIP', { qaTriggered: true }, 'martin', 'martin.trip', 'sfx.character.martin.trip');
    } else if (event === 'caroina_warning') {
      this.state.eventFlags.caroinaCooldownTicks = SLICE_01_CONSTANTS.caroinaCooldownTicks;
      this.pushEvent(tickEvents, 'CAROINA_WARNING', { qaTriggered: true }, 'caroina', 'caroina.warning', 'sfx.character.caroina.warn');
    } else if (event === 'diego_rescue') {
      this.triggerDiegoRescue(tickEvents);
    } else if (event === 'power_pura') {
      if (!this.state.eventFlags.powerUsed) {
        this.state.eventFlags.powerAvailable = true;
        this.tryActivatePower(tickEvents);
      }
    } else if (event === 'delivery_d') {
      this.triggerDelivery(tickEvents);
    } else if (event === 'emma_miracle') {
      this.triggerEmmaMiracle(tickEvents);
    }
  }

  private checkTermination(tickEvents: GameEvent[]): void {
    if (this.state.roundEnded) return;
    const maxActiveTicks = this.config.durationActiveSeconds * this.config.tickRateHz;

    if (this.state.aura <= 0) {
      this.state.aura = 0;
      this.state.terminalReason = 'aura_depleted';
      this.state.roundEnded = true;
      this.state.phase = 'RESULTS';
      this.pushEvent(
        tickEvents,
        'ROUND_ENDED',
        { reason: 'aura_depleted', score: this.state.score },
        undefined,
        'round.end_aura',
        'sfx.round.end'
      );
      return;
    }

    if (this.state.elapsedActiveTicks >= maxActiveTicks) {
      this.state.terminalReason = 'time_up';
      this.state.roundEnded = true;
      this.state.phase = 'RESULTS';
      this.pushEvent(
        tickEvents,
        'ROUND_ENDED',
        { reason: 'time_up', score: this.state.score },
        undefined,
        'round.complete',
        'sfx.round.end'
      );
    }
  }

  private unlockCase(caseId: string): void {
    if (!this.state.unlockedCaseIds.includes(caseId)) {
      this.state.unlockedCaseIds.push(caseId);
    }
  }

  private pushEvent(
    tickEvents: GameEvent[],
    type: GameEvent['type'],
    payload: Record<string, string | number | boolean>,
    character?: CharacterId,
    dialogueGroup?: DialogueGroupId,
    audioCueId?: string
  ): void {
    this.eventSeq += 1;
    this.logicalEventsCount += 1;
    const evt: GameEvent = {
      id: `evt_${this.state.tick}_${this.eventSeq}`,
      tick: this.state.tick,
      type,
      ...(character !== undefined ? { character } : {}),
      ...(dialogueGroup !== undefined ? { dialogueGroup } : {}),
      ...(audioCueId !== undefined ? { audioCueId } : {}),
      payload
    };
    tickEvents.push(evt);
    this.state.recentEvents.push(evt);
    if (this.state.recentEvents.length > MAX_RECENT_EVENTS) {
      this.state.recentEvents.shift();
    }
  }
}

export function replayRun(
  config: RunConfig,
  cases: readonly FoodCase[],
  inputs: readonly InputCommand[],
  runId = 'replay-run',
  options?: StartRunOptions
): ReplayRunOutput {
  const engine = new GameEngine(config, cases);
  engine.startNewRun({ seed: config.seed, ...options });

  const inputsByTick = new Map<number, InputCommand[]>();
  for (const cmd of inputs) {
    const existing = inputsByTick.get(cmd.tick);
    if (existing) {
      existing.push(cmd);
    } else {
      inputsByTick.set(cmd.tick, [cmd]);
    }
  }

  const allEvents: GameEvent[] = [];
  const safetyLimitTicks =
    (config.durationActiveSeconds + SLICE_01_CONSTANTS.countdownSeconds + 300) * config.tickRateHz;

  for (let i = 0; i < safetyLimitTicks; i += 1) {
    const state = engine.getState();
    if (state.roundEnded) break;
    const currentTick = state.tick;
    const cmds = inputsByTick.get(currentTick) ?? [];
    inputsByTick.delete(currentTick);
    const stepEvents = engine.step(cmds);
    allEvents.push(...stepEvents);
    if (engine.getState().roundEnded) break;
  }

  const finalState = structuredClone(engine.getState()) as GameState;
  const result = engine.getResult(runId);
  return { finalState, result, events: allEvents };
}
