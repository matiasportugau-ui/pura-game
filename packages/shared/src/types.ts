export const LOCALE_CODES = [
  'es-UY',
  'en',
  'pt-BR',
  'fr',
  'it',
  'de',
  'ru',
  'zh-Hans',
  'uk'
] as const;

export type LocaleCode = (typeof LOCALE_CODES)[number];

export const LOCALE_AUTONYMS: Record<LocaleCode, string> = {
  'es-UY': 'Español',
  en: 'English',
  'pt-BR': 'Português',
  fr: 'Français',
  it: 'Italiano',
  de: 'Deutsch',
  ru: 'Русский',
  'zh-Hans': '简体中文',
  uk: 'Українська'
};

export type CharacterId = 'martin' | 'caroina' | 'diego' | 'emma' | 'delivery_d' | 'avatar';

export type FoodEntityKind = 'generic' | 'pura_dish' | 'market_sku';
export type FoodCaseClass = 'safe_in_scenario' | 'contains_gluten' | 'insufficient_info';
export type FoodReasonCode =
  | 'natural'
  | 'verified_recipe'
  | 'verified_label'
  | 'gluten_ingredient'
  | 'explicit_cross_contact'
  | 'missing_info'
  | 'conflicting_evidence';
export type FoodMode = 'falling' | 'verification';
export type FoodCorrectAction = 'collect' | 'avoid' | 'verify';
export type ReviewStatus = 'draft' | 'reviewed' | 'published' | 'retired';
export type BaseRewardId =
  | 'reward_simple'
  | 'reward_hard'
  | 'reward_pura_star'
  | 'reward_avoid'
  | 'reward_verify'
  | 'reward_bonus';

export interface FoodEntity {
  id: string;
  kind: FoodEntityKind;
  category: string;
  nameKey: string;
  market: 'UY';
  sourceIds: string[];
  identityStatus: 'confirmed' | 'draft';
  imageAssetId: string;
  brand?: string;
  variant?: string;
  gtin?: string;
}

export interface FoodCase {
  id: string;
  foodId: string;
  version: number;
  nameKey: string;
  imageAssetId: string;
  ingredientsKey: string;
  preparationKey: string;
  clueKey: string;
  class: FoodCaseClass;
  reasonCode: FoodReasonCode;
  mode: FoodMode;
  correctAction: FoodCorrectAction;
  explanationKey: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  baseRewardId: BaseRewardId;
  audioCueId: string;
  sourceIds: string[];
  source: string;
  status: ReviewStatus;
  reviewedAt: string | null;
  reviewer: string | null;
  isDemo: boolean;
}

export interface FoodSource {
  id: string;
  urlOrPrivateRef: string;
  title: string;
  publisher: string;
  sourceType: 'official_guideline' | 'manufacturer_label' | 'pura_internal_reference' | 'educational_scenario';
  accessedAt: string;
  market: 'UY' | 'GLOBAL';
  productVariant: string;
  evidenceSummary: string;
  limitations: string;
  rightsStatus: 'approved' | 'pending' | 'public_reference';
}

export interface AssetManifestEntry {
  id: string;
  type: 'brand' | 'background' | 'character' | 'food' | 'ui' | 'audio';
  path: string;
  version: string;
  mime: string;
  bytes: number;
  sha256: string;
  width?: number;
  height?: number;
  pivot?: { x: number; y: number };
  durationMs?: number;
  sourceRefs: string[];
  license: string;
  rightsStatus: 'approved' | 'pending' | 'placeholder';
  status: 'ready' | 'draft';
  fallbackId: string;
  replaceable: boolean;
}

export type GameScreenId =
  | 'screen.home'
  | 'screen.tutorial'
  | 'screen.play'
  | 'screen.verification'
  | 'screen.pause'
  | 'screen.results'
  | 'screen.settings'
  | 'screen.leaderboard'
  | 'screen.collection'
  | 'screen.kiosk'
  | 'screen.profile';

export const DIALOGUE_GROUP_IDS = [
  'streak.3',
  'streak.5',
  'streak.10',
  'streak.15',
  'streak.20',
  'capture.correct',
  'capture.error',
  'avoid.gluten',
  'aura.low',
  'aura.recovered',
  'food.pura',
  'food.uncertain',
  'verify.correct',
  'verify.incorrect',
  'power.pura',
  'martin.trip',
  'caroina.warning',
  'caroina.call',
  'diego.rescue',
  'emma.miracle',
  'delivery.start',
  'delivery.end',
  'round.new_record',
  'round.complete',
  'round.end_aura',
  'progress.unlock',
  'session.return'
] as const;

export type DialogueGroupId = (typeof DIALOGUE_GROUP_IDS)[number];

export type GamePhase =
  | 'BOOT'
  | 'HOME'
  | 'TUTORIAL'
  | 'COUNTDOWN'
  | 'RUNNING'
  | 'PAUSED'
  | 'VERIFYING'
  | 'RESULTS';

export type LaneIndex = 0 | 1 | 2;

export type QaTriggerId =
  | 'martin_trip'
  | 'caroina_warning'
  | 'diego_rescue'
  | 'power_pura'
  | 'delivery_d'
  | 'emma_miracle';

export type InputCommand =
  | { tick: number; type: 'MOVE_LEFT' }
  | { tick: number; type: 'MOVE_RIGHT' }
  | { tick: number; type: 'SET_LANE'; lane: LaneIndex }
  | { tick: number; type: 'ACTIVATE_POWER' }
  | { tick: number; type: 'VERIFY_ANSWER'; caseId: string; answer: FoodCorrectAction }
  | { tick: number; type: 'PAUSE' }
  | { tick: number; type: 'RESUME' }
  | { tick: number; type: 'TRIGGER_QA_EVENT'; event: QaTriggerId };

export interface RunConfig {
  rulesVersion: string;
  contentVersion: string;
  seed: number;
  tickRateHz: number;
  worldWidth: number;
  worldHeight: number;
  laneCentersX: [number, number, number];
  avatarY: number;
  durationActiveSeconds: number;
  stageDurationSeconds: number;
  initialAura: number;
  maxAura: number;
  auraDrainPerSecond: number;
  slowMoMultiplier: number;
  slowMoDurationSeconds: number;
  deliveryDurationSeconds: number;
  allowQaEventTriggers: boolean;
  openCourt?: boolean;
  experimental: true;
}

export interface FallingItemState {
  itemId: string;
  caseId: string;
  foodId: string;
  imageAssetId: string;
  foodClass: FoodCaseClass;
  correctAction: FoodCorrectAction;
  baseRewardId: BaseRewardId;
  difficulty: 1 | 2 | 3 | 4 | 5;
  lane: LaneIndex;
  x: number;
  y: number;
  speedPxPerSec: number;
  radius: number;
  resolved: boolean;
  threatSeenInPlayerLane: boolean;
  specialTag: 'none' | 'diego_rescue_dish' | 'emma_gold_basket' | 'delivery_order';
}

export interface ActiveEventFlags {
  powerAvailable: boolean;
  powerUsed: boolean;
  powerRemainingTicks: number;
  rescueUsed: boolean;
  deliveryUsed: boolean;
  deliveryRemainingTicks: number;
  deliveryBonusAwarded: boolean;
  emmaUsed: boolean;
  caroinaCooldownTicks: number;
  verificationsTriggered: number;
}

export interface GameEvent {
  id: string;
  tick: number;
  type:
    | 'COUNTDOWN_FINISHED'
    | 'ITEM_COLLECTED'
    | 'ITEM_AVOIDED_ACTIVE'
    | 'ITEM_MISSED_SAFE'
    | 'ITEM_GLUTEN_HIT'
    | 'STREAK_MILESTONE'
    | 'MULTIPLIER_CHANGED'
    | 'VERIFICATION_OPENED'
    | 'VERIFICATION_RESOLVED'
    | 'POWER_PURA_READY'
    | 'POWER_PURA_ACTIVATED'
    | 'MARTIN_TRIP'
    | 'CAROINA_WARNING'
    | 'DIEGO_RESCUE_STARTED'
    | 'DIEGO_RESCUE_COMPLETED'
    | 'DELIVERY_STARTED'
    | 'DELIVERY_COMPLETED'
    | 'EMMA_MIRACLE_STARTED'
    | 'EMMA_MIRACLE_COLLECTED'
    | 'AURA_LOW'
    | 'AURA_RECOVERED'
    | 'ROUND_ENDED';
  character?: CharacterId;
  dialogueGroup?: DialogueGroupId;
  audioCueId?: string;
  payload: Record<string, string | number | boolean>;
}

export type TerminalReason = 'time_up' | 'aura_depleted' | null;

export interface GameState {
  phase: GamePhase;
  tick: number;
  countdownTicksRemaining: number;
  elapsedActiveTicks: number;
  stage: 1 | 2 | 3;
  playerLane: LaneIndex;
  playerX: number;
  aura: number;
  score: number;
  streak: number;
  maxStreak: number;
  multiplier: 1 | 2;
  correctCount: number;
  avoidedGlutenCount: number;
  mistakesCount: number;
  verificationsCorrect: number;
  unlockedCaseIds: string[];
  emittedMilestonesInStreak: number[];
  items: FallingItemState[];
  pendingVerificationCaseId: string | null;
  eventFlags: ActiveEventFlags;
  terminalReason: TerminalReason;
  roundEnded: boolean;
  recentEvents: GameEvent[];
}

export interface RunResult {
  runId: string;
  rulesVersion: string;
  contentVersion: string;
  seed: number;
  inputs: InputCommand[];
  score: number;
  finalAura: number;
  elapsedActiveTicks: number;
  maxStreak: number;
  correctCount: number;
  avoidedGlutenCount: number;
  mistakesCount: number;
  verificationsCorrect: number;
  unlockedCaseIds: string[];
  terminalReason: Exclude<TerminalReason, null>;
  logicalEventsCount: number;
  stateHash: string;
}
