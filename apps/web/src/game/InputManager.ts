import type { GamePhase, InputCommand, LaneIndex } from '../../../../packages/shared/src/types.ts';

export interface GamepadStatusSnapshot {
  connected: boolean;
  name: string | null;
}

/**
 * Unified input adapter supporting Keyboard, Touch/Pointer zones + swipe, DOM buttons,
 * and standard Gamepad API (Xbox / PlayStation mapping).
 */
export class InputManager {
  private openCourt: boolean;
  private readonly pendingCommands: InputCommand[] = [];
  private activePhase: GamePhase = 'HOME';
  private pointerDownX: number | null = null;
  private pointerSwiped = false;

  private keyLeftHeld = false;
  private keyRightHeld = false;
  private pointerHoldDir: 'left' | 'right' | null = null;
  private buttonHoldDir: 'left' | 'right' | null = null;
  private gamepadHoldDir: 'left' | 'right' | null = null;
  private tapPulseDir: 'left' | 'right' | null = null;

  private prevGamepadLeft = false;
  private prevGamepadRight = false;
  private prevGamepadPower = false;
  private prevGamepadPause = false;

  private readonly onKeyDownBound: (e: KeyboardEvent) => void;
  private readonly onKeyUpBound: (e: KeyboardEvent) => void;
  private readonly onWindowBlurBound: () => void;
  private readonly onPointerDownBound: (e: PointerEvent) => void;
  private readonly onPointerMoveBound: (e: PointerEvent) => void;
  private readonly onPointerUpBound: (e: PointerEvent) => void;
  private readonly onWindowPointerUpBound: () => void;

  private canvasHost: HTMLElement | null = null;

  constructor(openCourt = false) {
    this.openCourt = openCourt;
    this.onKeyDownBound = (e) => this.handleKeyDown(e);
    this.onKeyUpBound = (e) => this.handleKeyUp(e);
    this.onWindowBlurBound = () => this.clearHolds();
    this.onPointerDownBound = (e) => this.handlePointerDown(e);
    this.onPointerMoveBound = (e) => this.handlePointerMove(e);
    this.onPointerUpBound = (e) => this.handlePointerUp(e);
    this.onWindowPointerUpBound = () => this.clearPointerHold();
  }

  setOpenCourt(enabled: boolean): void {
    this.openCourt = enabled;
    if (!enabled) {
      this.clearHolds();
    }
  }

  attach(canvasHost: HTMLElement): void {
    this.canvasHost = canvasHost;
    if (typeof window !== 'undefined') {
      window.addEventListener('keydown', this.onKeyDownBound);
      window.addEventListener('keyup', this.onKeyUpBound);
      window.addEventListener('blur', this.onWindowBlurBound);
      window.addEventListener('pointerup', this.onWindowPointerUpBound);
    }
    canvasHost.addEventListener('pointerdown', this.onPointerDownBound);
    canvasHost.addEventListener('pointermove', this.onPointerMoveBound);
    canvasHost.addEventListener('pointerup', this.onPointerUpBound);
    canvasHost.addEventListener('pointercancel', this.onPointerUpBound);
  }

  detach(): void {
    if (typeof window !== 'undefined') {
      window.removeEventListener('keydown', this.onKeyDownBound);
      window.removeEventListener('keyup', this.onKeyUpBound);
      window.removeEventListener('blur', this.onWindowBlurBound);
      window.removeEventListener('pointerup', this.onWindowPointerUpBound);
    }
    if (this.canvasHost) {
      this.canvasHost.removeEventListener('pointerdown', this.onPointerDownBound);
      this.canvasHost.removeEventListener('pointermove', this.onPointerMoveBound);
      this.canvasHost.removeEventListener('pointerup', this.onPointerUpBound);
      this.canvasHost.removeEventListener('pointercancel', this.onPointerUpBound);
      this.canvasHost = null;
    }
    this.clearHolds();
  }

  setPhase(phase: GamePhase): void {
    this.activePhase = phase;
    if (phase !== 'RUNNING') {
      this.pointerHoldDir = null;
      this.buttonHoldDir = null;
      this.gamepadHoldDir = null;
      this.tapPulseDir = null;
      this.pointerDownX = null;
      this.pointerSwiped = false;
    }
  }

  setHoldDirection(direction: 'left' | 'right' | null): void {
    this.buttonHoldDir = direction;
    if (this.openCourt && this.activePhase === 'RUNNING' && direction !== null) {
      this.tapPulseDir = direction;
    }
  }

  enqueue(cmd: InputCommand): void {
    this.pendingCommands.push(cmd);
  }

  enqueueLaneMove(direction: 'left' | 'right', currentTick: number): void {
    this.pendingCommands.push({
      tick: currentTick,
      type: direction === 'left' ? 'MOVE_LEFT' : 'MOVE_RIGHT'
    });
  }

  enqueueSetLane(lane: LaneIndex, currentTick: number): void {
    this.pendingCommands.push({ tick: currentTick, type: 'SET_LANE', lane });
  }

  enqueuePower(currentTick: number): void {
    this.pendingCommands.push({ tick: currentTick, type: 'ACTIVATE_POWER' });
  }

  drain(currentTick: number): InputCommand[] {
    this.pollGamepad(currentTick);
    if (this.openCourt && this.activePhase === 'RUNNING') {
      const holdLeft =
        this.keyLeftHeld ||
        this.pointerHoldDir === 'left' ||
        this.buttonHoldDir === 'left' ||
        this.gamepadHoldDir === 'left';
      const holdRight =
        this.keyRightHeld ||
        this.pointerHoldDir === 'right' ||
        this.buttonHoldDir === 'right' ||
        this.gamepadHoldDir === 'right';
      if (holdLeft && !holdRight) {
        this.pendingCommands.push({ tick: currentTick, type: 'MOVE_LEFT' });
        this.tapPulseDir = null;
      } else if (holdRight && !holdLeft) {
        this.pendingCommands.push({ tick: currentTick, type: 'MOVE_RIGHT' });
        this.tapPulseDir = null;
      } else if (this.tapPulseDir !== null) {
        this.pendingCommands.push({
          tick: currentTick,
          type: this.tapPulseDir === 'left' ? 'MOVE_LEFT' : 'MOVE_RIGHT'
        });
        this.tapPulseDir = null;
      }
    }
    if (this.pendingCommands.length === 0) return [];
    const drained = this.pendingCommands.splice(0, this.pendingCommands.length);
    return drained.map((cmd) => ({ ...cmd, tick: currentTick }));
  }

  getGamepadSnapshot(): GamepadStatusSnapshot {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return { connected: false, name: null };
    }
    const pads = navigator.getGamepads();
    for (const pad of pads) {
      if (pad && pad.connected) {
        return { connected: true, name: pad.id };
      }
    }
    return { connected: false, name: null };
  }

  private clearHolds(): void {
    this.keyLeftHeld = false;
    this.keyRightHeld = false;
    this.pointerHoldDir = null;
    this.buttonHoldDir = null;
    this.gamepadHoldDir = null;
    this.tapPulseDir = null;
    this.pointerDownX = null;
    this.pointerSwiped = false;
  }

  private clearPointerHold(): void {
    this.pointerHoldDir = null;
    this.pointerDownX = null;
    this.pointerSwiped = false;
  }

  private pointerDirectionFromEvent(e: PointerEvent): 'left' | 'right' | null {
    if (!this.canvasHost) return null;
    const rect = this.canvasHost.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const relX = e.clientX - rect.left;
    return relX < rect.width * 0.5 ? 'left' : 'right';
  }

  private handleKeyDown(e: KeyboardEvent): void {
    if (this.activePhase !== 'RUNNING' && this.activePhase !== 'PAUSED') {
      return;
    }

    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')
    ) {
      return;
    }

    if (this.openCourt) {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        this.keyLeftHeld = true;
        if (this.activePhase === 'RUNNING') {
          e.preventDefault();
          if (!e.repeat) {
            this.tapPulseDir = 'left';
          }
        }
        return;
      }
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        this.keyRightHeld = true;
        if (this.activePhase === 'RUNNING') {
          e.preventDefault();
          if (!e.repeat) {
            this.tapPulseDir = 'right';
          }
        }
        return;
      }
    }

    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      if (this.activePhase === 'RUNNING') {
        e.preventDefault();
        this.pendingCommands.push({ tick: 0, type: 'MOVE_LEFT' });
      }
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      if (this.activePhase === 'RUNNING') {
        e.preventDefault();
        this.pendingCommands.push({ tick: 0, type: 'MOVE_RIGHT' });
      }
    } else if (e.code === 'Space' || e.code === 'KeyE') {
      if (this.activePhase === 'RUNNING') {
        e.preventDefault();
        this.pendingCommands.push({ tick: 0, type: 'ACTIVATE_POWER' });
      }
    } else if (e.code === 'KeyP' || e.code === 'Escape') {
      e.preventDefault();
      this.pendingCommands.push({
        tick: 0,
        type: this.activePhase === 'RUNNING' ? 'PAUSE' : 'RESUME'
      });
    }
  }

  private handleKeyUp(e: KeyboardEvent): void {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
      this.keyLeftHeld = false;
    } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
      this.keyRightHeld = false;
    }
  }

  private handlePointerDown(e: PointerEvent): void {
    if (this.activePhase !== 'RUNNING') return;
    if (this.openCourt) {
      const dir = this.pointerDirectionFromEvent(e);
      this.pointerHoldDir = dir;
      if (dir !== null) {
        this.tapPulseDir = dir;
      }
      return;
    }
    this.pointerDownX = e.clientX;
    this.pointerSwiped = false;
  }

  private handlePointerMove(e: PointerEvent): void {
    if (this.activePhase !== 'RUNNING') return;
    if (this.openCourt) {
      if (this.pointerHoldDir !== null) {
        this.pointerHoldDir = this.pointerDirectionFromEvent(e);
      }
      return;
    }
    if (this.pointerDownX === null || this.pointerSwiped) return;
    const dx = e.clientX - this.pointerDownX;
    if (Math.abs(dx) >= 28) {
      this.pointerSwiped = true;
      this.pendingCommands.push({ tick: 0, type: dx < 0 ? 'MOVE_LEFT' : 'MOVE_RIGHT' });
    }
  }

  private handlePointerUp(e: PointerEvent): void {
    if (this.openCourt) {
      this.pointerHoldDir = null;
      this.pointerDownX = null;
      this.pointerSwiped = false;
      return;
    }
    if (this.activePhase !== 'RUNNING' || this.pointerDownX === null) {
      this.pointerDownX = null;
      this.pointerSwiped = false;
      return;
    }

    if (!this.pointerSwiped && this.canvasHost) {
      const rect = this.canvasHost.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      if (relX < rect.width * 0.5) {
        this.pendingCommands.push({ tick: 0, type: 'MOVE_LEFT' });
      } else {
        this.pendingCommands.push({ tick: 0, type: 'MOVE_RIGHT' });
      }
    }

    this.pointerDownX = null;
    this.pointerSwiped = false;
  }

  private pollGamepad(currentTick: number): void {
    if (typeof navigator === 'undefined' || typeof navigator.getGamepads !== 'function') {
      return;
    }
    const pads = navigator.getGamepads();
    let activePad: Gamepad | null = null;
    for (const pad of pads) {
      if (pad && pad.connected) {
        activePad = pad;
        break;
      }
    }
    if (!activePad) {
      this.gamepadHoldDir = null;
      this.prevGamepadLeft = false;
      this.prevGamepadRight = false;
      this.prevGamepadPower = false;
      this.prevGamepadPause = false;
      return;
    }

    const axisX = activePad.axes[0] ?? 0;
    const leftNow = axisX < -0.45 || Boolean(activePad.buttons[14]?.pressed);
    const rightNow = axisX > 0.45 || Boolean(activePad.buttons[15]?.pressed);
    const powerNow = Boolean(activePad.buttons[0]?.pressed);
    const pauseNow = Boolean(activePad.buttons[9]?.pressed);

    if (this.activePhase === 'RUNNING') {
      if (this.openCourt) {
        this.gamepadHoldDir =
          leftNow && !rightNow ? 'left' : rightNow && !leftNow ? 'right' : null;
      } else {
        if (leftNow && !this.prevGamepadLeft) {
          this.pendingCommands.push({ tick: currentTick, type: 'MOVE_LEFT' });
        }
        if (rightNow && !this.prevGamepadRight) {
          this.pendingCommands.push({ tick: currentTick, type: 'MOVE_RIGHT' });
        }
      }
      if (powerNow && !this.prevGamepadPower) {
        this.pendingCommands.push({ tick: currentTick, type: 'ACTIVATE_POWER' });
      }
    } else if (this.openCourt) {
      this.gamepadHoldDir = null;
    }

    if ((this.activePhase === 'RUNNING' || this.activePhase === 'PAUSED') && pauseNow && !this.prevGamepadPause) {
      this.pendingCommands.push({
        tick: currentTick,
        type: this.activePhase === 'RUNNING' ? 'PAUSE' : 'RESUME'
      });
    }

    this.prevGamepadLeft = leftNow;
    this.prevGamepadRight = rightNow;
    this.prevGamepadPower = powerNow;
    this.prevGamepadPause = pauseNow;
  }
}
