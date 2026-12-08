import Phaser from 'phaser';
import type {
  AssetManifestEntry,
  FoodCase,
  GameEvent,
  GameState,
  InputCommand,
  LaneIndex,
  RunConfig,
  RunResult
} from '../../../../packages/shared/src/types.ts';
import { GameEngine } from '../../../../packages/game-core/src/index.ts';
import type { I18nManager } from '../../../../packages/i18n/src/index.ts';
import type { AvatarStyleId } from '../storage/IndexedDbStore.ts';
import { InputManager, type GamepadStatusSnapshot } from './InputManager.ts';
import { isOpenCourtLook } from './look-mode.ts';
import { PerformanceScaler } from './PerformanceScaler.ts';
import { PlaySceneController } from './PlayScene.ts';

export interface HostCallbacks {
  onStateUpdated: (state: Readonly<GameState>) => void;
  onEventsEmitted: (events: readonly GameEvent[]) => void;
  onRoundFinished: (result: RunResult) => void;
  getAvatarStyle: () => AvatarStyleId;
}

/**
 * Bridges Phaser 3 render loop with the deterministic 60 Hz fixed-timestep GameEngine.
 * Simulation advances in exact 16.6667 ms increments regardless of display refresh rate.
 */
export class PhaserGameHost {
  private readonly engine: GameEngine;
  private readonly config: RunConfig;
  private readonly inputManager: InputManager;
  private readonly scaler: PerformanceScaler;
  private readonly sceneController: PlaySceneController;
  private readonly callbacks: HostCallbacks;

  private game: Phaser.Game | null = null;
  private accumulatorMs = 0;
  private activeRunId = 'run-local';
  private finishedEmittedForRun = false;

  constructor(
    container: HTMLElement,
    config: RunConfig,
    cases: readonly FoodCase[],
    manifestEntries: readonly AssetManifestEntry[],
    i18n: I18nManager,
    callbacks: HostCallbacks
  ) {
    const openCourt = isOpenCourtLook();
    const effectiveConfig: RunConfig = { ...config, openCourt };
    this.config = effectiveConfig;
    this.callbacks = callbacks;
    this.engine = new GameEngine(effectiveConfig, cases);
    this.inputManager = new InputManager(openCourt);
    this.scaler = new PerformanceScaler();

    this.sceneController = new PlaySceneController(
      manifestEntries,
      i18n,
      this.scaler,
      {
        getState: () => this.engine.getState(),
        getCaseById: (id) => this.engine.getCaseById(id),
        onFixedTickStep: (deltaMs) => this.advanceFixedStep(deltaMs),
        getAvatarStyle: () => this.callbacks.getAvatarStyle()
      },
      openCourt
    );

    this.inputManager.attach(container);

    this.game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: container,
      width: effectiveConfig.worldWidth,
      height: effectiveConfig.worldHeight,
      backgroundColor: '#F8E8D8',
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH
      },
      render: {
        antialias: true,
        roundPixels: true
      },
      scene: [this.sceneController.buildPhaserSceneConfig()]
    });
  }

  setReducedMotion(enabled: boolean): void {
    this.sceneController.setReducedMotion(enabled);
  }

  isOpenCourt(): boolean {
    return this.config.openCourt === true;
  }

  setOpenCourt(enabled: boolean): void {
    this.config.openCourt = enabled;
    this.inputManager.setOpenCourt(enabled);
    this.sceneController.setOpenCourt(enabled);
  }

  showActionLine(text: string): void {
    this.sceneController.showActionLine(text);
  }

  setHoldDirection(direction: 'left' | 'right' | null): void {
    this.inputManager.setHoldDirection(direction);
  }

  setAllowQaEventTriggers(enabled: boolean): void {
    this.config.allowQaEventTriggers = enabled;
  }

  startNewRun(seed: number, runId: string): void {
    this.activeRunId = runId;
    this.finishedEmittedForRun = false;
    this.accumulatorMs = 0;
    this.engine.startNewRun({ seed });
    const state = this.engine.getState();
    this.inputManager.setPhase(state.phase);
    this.callbacks.onStateUpdated(state);
  }

  goHome(): void {
    this.engine.startHome();
    const state = this.engine.getState();
    this.inputManager.setPhase(state.phase);
    this.callbacks.onStateUpdated(state);
  }

  pause(): void {
    this.enqueueAndFlushImmediate({ tick: this.engine.getState().tick, type: 'PAUSE' });
  }

  resume(): void {
    this.enqueueAndFlushImmediate({ tick: this.engine.getState().tick, type: 'RESUME' });
  }

  submitVerification(caseId: string, answer: FoodCase['correctAction']): void {
    this.enqueueAndFlushImmediate({
      tick: this.engine.getState().tick,
      type: 'VERIFY_ANSWER',
      caseId,
      answer
    });
  }

  triggerMove(direction: 'left' | 'right'): void {
    this.inputManager.enqueueLaneMove(direction, this.engine.getState().tick);
  }

  triggerSetLane(lane: LaneIndex): void {
    this.inputManager.enqueueSetLane(lane, this.engine.getState().tick);
  }

  triggerPower(): void {
    this.inputManager.enqueuePower(this.engine.getState().tick);
  }

  triggerQaEvent(event: Extract<InputCommand, { type: 'TRIGGER_QA_EVENT' }>['event']): void {
    this.inputManager.enqueue({
      tick: this.engine.getState().tick,
      type: 'TRIGGER_QA_EVENT',
      event
    });
  }

  getState(): Readonly<GameState> {
    return this.engine.getState();
  }

  getPendingVerificationCase(): FoodCase | null {
    return this.engine.getPendingVerificationCase();
  }

  getCaseById(caseId: string): FoodCase | null {
    return this.engine.getCaseById(caseId);
  }

  getGamepadSnapshot(): GamepadStatusSnapshot {
    return this.inputManager.getGamepadSnapshot();
  }

  getPerformanceStats(): { tier: string; fps: number } {
    return {
      tier: this.scaler.getTier(),
      fps: this.scaler.getLastFps()
    };
  }

  destroy(): void {
    this.inputManager.detach();
    if (this.game) {
      this.game.destroy(true);
      this.game = null;
    }
  }

  private enqueueAndFlushImmediate(cmd: InputCommand): void {
    const events = this.engine.step([cmd]);
    const state = this.engine.getState();
    this.inputManager.setPhase(state.phase);
    if (events.length > 0) {
      this.sceneController.handleGameEvents(events);
      this.callbacks.onEventsEmitted(events);
    }
    this.callbacks.onStateUpdated(state);
  }

  private advanceFixedStep(deltaMs: number): void {
    const state = this.engine.getState();
    this.inputManager.setPhase(state.phase);
    if (state.phase !== 'COUNTDOWN' && state.phase !== 'RUNNING') {
      // Still poll pause/resume from keyboard/gamepad while paused
      const cmds = this.inputManager.drain(state.tick);
      if (cmds.length > 0) {
        const events = this.engine.step(cmds);
        const nextState = this.engine.getState();
        this.inputManager.setPhase(nextState.phase);
        if (events.length > 0) {
          this.sceneController.handleGameEvents(events);
          this.callbacks.onEventsEmitted(events);
        }
        this.callbacks.onStateUpdated(nextState);
      }
      return;
    }

    const fixedStepMs = 1000 / this.config.tickRateHz;
    const clampedDelta = Math.min(100, Math.max(0, deltaMs));
    this.accumulatorMs += clampedDelta;

    let stepped = false;
    while (this.accumulatorMs >= fixedStepMs) {
      this.accumulatorMs -= fixedStepMs;
      const currentState = this.engine.getState();
      if (currentState.roundEnded || (currentState.phase !== 'COUNTDOWN' && currentState.phase !== 'RUNNING')) {
        break;
      }
      const cmds = this.inputManager.drain(currentState.tick);
      const events = this.engine.step(cmds);
      stepped = true;
      if (events.length > 0) {
        this.sceneController.handleGameEvents(events);
        this.callbacks.onEventsEmitted(events);
      }
      const afterState = this.engine.getState();
      this.inputManager.setPhase(afterState.phase);
      if (afterState.roundEnded && !this.finishedEmittedForRun) {
        this.finishedEmittedForRun = true;
        this.callbacks.onRoundFinished(this.engine.getResult(this.activeRunId));
        break;
      }
    }

    if (stepped) {
      this.callbacks.onStateUpdated(this.engine.getState());
    }
  }
}
