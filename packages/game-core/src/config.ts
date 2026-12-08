import type { BaseRewardId, RunConfig } from '../../shared/src/types.ts';

export const SLICE_01_CONFIG: RunConfig = {
  rulesVersion: 'slice-01',
  contentVersion: 'e1-demo-1.0',
  seed: 20261205,
  tickRateHz: 60,
  worldWidth: 540,
  worldHeight: 960,
  laneCentersX: [110, 270, 430],
  avatarY: 820,
  durationActiveSeconds: 90,
  stageDurationSeconds: 30,
  initialAura: 60,
  maxAura: 100,
  auraDrainPerSecond: 1,
  slowMoMultiplier: 0.7,
  slowMoDurationSeconds: 5,
  deliveryDurationSeconds: 5,
  allowQaEventTriggers: false,
  openCourt: false,
  experimental: true
};

export interface RewardRule {
  points: number;
  aura: number;
}

export const SLICE_01_REWARDS: Record<BaseRewardId, RewardRule> = {
  reward_simple: { points: 100, aura: 8 },
  reward_hard: { points: 250, aura: 8 },
  reward_pura_star: { points: 350, aura: 12 },
  reward_avoid: { points: 25, aura: 0 },
  reward_verify: { points: 200, aura: 0 },
  reward_bonus: { points: 500, aura: 0 }
};

export const SLICE_01_CONSTANTS = {
  countdownSeconds: 3,
  glutenPenaltyPoints: 200,
  glutenPenaltyAura: 20,
  diegoRescueAura: 25,
  diegoRescuePoints: 100,
  auraLowThreshold: 20,
  auraRescueThreshold: 10,
  caroinaCooldownTicks: 300,
  streakMilestones: [3, 5, 10, 15, 20] as const,
  multiplierStreakThreshold: 10,
  powerPuraStreakThreshold: 15,
  verificationActiveTicks: [1800, 3600] as const,
  naturalDeliveryTick: 2400,
  naturalEmmaTick: 4200,
  hitboxHalfWidthPx: 38,
  hitboxHalfHeightPx: 44,
  threatWindowTopOffsetPx: 220,
  threatWindowBottomOffsetPx: 40,
  openCourtSpeedPxPerSec: 360,
  openCourtEdgeMarginPx: 38
} as const;

export function validateRunConfig(config: RunConfig): string[] {
  const errors: string[] = [];
  if (config.tickRateHz !== 60) {
    errors.push('tickRateHz must be 60');
  }
  if (config.worldWidth !== 540 || config.worldHeight !== 960) {
    errors.push('world dimensions must be 540x960');
  }
  if (config.laneCentersX.length !== 3) {
    errors.push('laneCentersX must contain 3 lanes');
  }
  if (config.initialAura < 1 || config.initialAura > config.maxAura) {
    errors.push('initialAura must be between 1 and maxAura');
  }
  if (config.maxAura !== 100) {
    errors.push('maxAura must be 100');
  }
  if (config.durationActiveSeconds <= 0 || config.stageDurationSeconds <= 0) {
    errors.push('durations must be positive');
  }
  if (config.slowMoMultiplier <= 0 || config.slowMoMultiplier > 1) {
    errors.push('slowMoMultiplier must be in (0, 1]');
  }
  if (config.allowQaEventTriggers !== undefined && typeof config.allowQaEventTriggers !== 'boolean') {
    errors.push('allowQaEventTriggers must be a boolean');
  }
  if (config.openCourt !== undefined && typeof config.openCourt !== 'boolean') {
    errors.push('openCourt must be a boolean');
  }
  if (config.experimental !== true) {
    errors.push('experimental flag must be true for slice-01');
  }
  return errors;
}
