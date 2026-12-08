export type QualityTier = 'high' | 'medium' | 'low';

/**
 * Adaptive FPS/DPR quality scaler (CAP-04).
 * Evaluates 1.4s rolling windows: drops tier below 32 FPS, recovers above 50 FPS.
 */
export class PerformanceScaler {
  private tier: QualityTier = 'high';
  private windowStartMs = 0;
  private frameCount = 0;
  private consecutiveHighWindows = 0;
  private lastFps = 60;
  private reducedMotion = false;
  private readonly windowMs = 1400;

  setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
  }

  recordFrame(nowMs: number): QualityTier {
    if (this.windowStartMs === 0) {
      this.windowStartMs = nowMs;
      this.frameCount = 0;
      return this.tier;
    }

    this.frameCount += 1;
    const elapsed = nowMs - this.windowStartMs;
    if (elapsed >= this.windowMs) {
      this.lastFps = (this.frameCount * 1000) / elapsed;
      if (this.lastFps < 32) {
        this.consecutiveHighWindows = 0;
        if (this.tier === 'high') this.tier = 'medium';
        else if (this.tier === 'medium') this.tier = 'low';
      } else if (this.lastFps > 50) {
        this.consecutiveHighWindows += 1;
        if (this.consecutiveHighWindows >= 2) {
          this.consecutiveHighWindows = 0;
          if (this.tier === 'low') this.tier = 'medium';
          else if (this.tier === 'medium') this.tier = 'high';
        }
      } else {
        this.consecutiveHighWindows = 0;
      }

      this.windowStartMs = nowMs;
      this.frameCount = 0;
    }
    return this.tier;
  }

  getTier(): QualityTier {
    return this.tier;
  }

  getLastFps(): number {
    return Math.round(this.lastFps);
  }

  getMaxParticles(): number {
    if (this.reducedMotion) return 0;
    if (this.tier === 'high') return 14;
    if (this.tier === 'medium') return 6;
    return 0;
  }

  getDprCap(): number {
    if (this.tier === 'high') return 2;
    if (this.tier === 'medium') return 1.5;
    return 1;
  }
}
