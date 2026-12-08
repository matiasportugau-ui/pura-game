import {
  DIALOGUE_GROUP_IDS,
  type CharacterId,
  type DialogueGroupId,
  type GameEvent
} from '../../shared/src/types.ts';
import { createPrng, type Mulberry32Prng } from '../../game-core/src/prng.ts';

export type DialogueBank = Record<DialogueGroupId, readonly string[]>;

export interface DialogueEngineOptions {
  seed: number;
  ordinaryCooldownTicks?: number;
  groupCooldownTicks?: number;
  maxHistory?: number;
}

export interface DialogueSelection {
  group: DialogueGroupId;
  variantIndex: number;
  text: string;
  character?: CharacterId;
  isCritical: boolean;
  tick: number;
}

export interface DialogueHistoryEntry {
  group: DialogueGroupId;
  variantIndex: number;
  tick: number;
  isCritical: boolean;
}

interface GroupBagState {
  remainingIndices: number[];
  lastDeliveredIndex: number | null;
  lastDeliveredTick: number;
}

export const CRITICAL_DIALOGUE_GROUPS: ReadonlySet<DialogueGroupId> = new Set<DialogueGroupId>([
  'streak.10',
  'streak.15',
  'streak.20',
  'aura.low',
  'caroina.call',
  'diego.rescue',
  'emma.miracle',
  'power.pura',
  'delivery.start',
  'round.new_record',
  'round.complete',
  'round.end_aura'
]);

/**
 * Pure dynamic dialogue engine with independent PRNG, per-group shuffle bags,
 * cycle-boundary anti-repeat protection, cooldowns, and critical alert bypass.
 */
export class DynamicDialogueEngine {
  private readonly prng: Mulberry32Prng;
  private bank: Partial<Record<DialogueGroupId, readonly string[]>>;
  private readonly bags: Map<DialogueGroupId, GroupBagState>;
  private readonly history: DialogueHistoryEntry[] = [];
  private readonly ordinaryCooldownTicks: number;
  private readonly groupCooldownTicks: number;
  private readonly maxHistory: number;
  private lastOrdinaryTick = -100000;

  constructor(
    bank: Partial<Record<DialogueGroupId, readonly string[]>>,
    options: DialogueEngineOptions
  ) {
    this.bank = bank;
    this.prng = createPrng(options.seed);
    this.ordinaryCooldownTicks = options.ordinaryCooldownTicks ?? 120;
    this.groupCooldownTicks = options.groupCooldownTicks ?? 300;
    this.maxHistory = options.maxHistory ?? 50;
    this.bags = new Map<DialogueGroupId, GroupBagState>();

    for (const group of DIALOGUE_GROUP_IDS) {
      this.bags.set(group, {
        remainingIndices: [],
        lastDeliveredIndex: null,
        lastDeliveredTick: -100000
      });
    }
  }

  /** Replaces localized dialogue strings without altering PRNG or shuffle bags. */
  setBank(bank: Partial<Record<DialogueGroupId, readonly string[]>>): void {
    this.bank = bank;
  }

  /** Resets tick-based cooldowns at the start of a new round while keeping session bags/history. */
  onRoundStart(): void {
    this.lastOrdinaryTick = -100000;
    for (const bag of this.bags.values()) {
      bag.lastDeliveredTick = -100000;
    }
  }

  trigger(
    group: DialogueGroupId,
    tick: number,
    character?: CharacterId,
    bypassCooldown = false
  ): DialogueSelection | null {
    const variants = this.bank[group];
    if (!variants || variants.length === 0) {
      return null;
    }

    const isCritical = CRITICAL_DIALOGUE_GROUPS.has(group);
    const bag = this.getOrCreateBag(group);

    if (!isCritical && !bypassCooldown) {
      if (tick - this.lastOrdinaryTick < this.ordinaryCooldownTicks) {
        return null;
      }
      if (tick - bag.lastDeliveredTick < this.groupCooldownTicks) {
        return null;
      }
    }

    const variantIndex = this.drawNextIndex(bag, variants.length);
    const text = variants[variantIndex] ?? variants[0] ?? '';

    bag.lastDeliveredIndex = variantIndex;
    bag.lastDeliveredTick = tick;
    if (!isCritical) {
      this.lastOrdinaryTick = tick;
    }

    this.history.push({ group, variantIndex, tick, isCritical });
    if (this.history.length > this.maxHistory) {
      this.history.shift();
    }

    return {
      group,
      variantIndex,
      text,
      ...(character !== undefined ? { character } : {}),
      isCritical,
      tick
    };
  }

  processEvents(events: readonly GameEvent[]): DialogueSelection[] {
    const selections: DialogueSelection[] = [];
    // Sort critical events after ordinary or prioritize critical if multiple arrive on same tick
    const prioritized = events
      .filter((evt): evt is GameEvent & { dialogueGroup: DialogueGroupId } => evt.dialogueGroup !== undefined)
      .sort((a, b) => {
        const aCrit = CRITICAL_DIALOGUE_GROUPS.has(a.dialogueGroup) ? 1 : 0;
        const bCrit = CRITICAL_DIALOGUE_GROUPS.has(b.dialogueGroup) ? 1 : 0;
        return bCrit - aCrit;
      });

    for (const evt of prioritized) {
      const selected = this.trigger(
        evt.dialogueGroup,
        evt.tick,
        evt.character,
        evt.payload.qaTriggered === true
      );
      if (selected) {
        selections.push(selected);
      }
    }
    return selections;
  }

  getHistory(): readonly DialogueHistoryEntry[] {
    return this.history;
  }

  private getOrCreateBag(group: DialogueGroupId): GroupBagState {
    let bag = this.bags.get(group);
    if (!bag) {
      bag = {
        remainingIndices: [],
        lastDeliveredIndex: null,
        lastDeliveredTick: -100000
      };
      this.bags.set(group, bag);
    }
    return bag;
  }

  private drawNextIndex(bag: GroupBagState, variantCount: number): number {
    // Re-sync if bank variant count shrunk
    bag.remainingIndices = bag.remainingIndices.filter((idx) => idx >= 0 && idx < variantCount);

    if (bag.remainingIndices.length === 0) {
      const indices: number[] = [];
      for (let i = 0; i < variantCount; i += 1) {
        indices.push(i);
      }
      const shuffled = this.prng.shuffle(indices);

      // Anti-repeat at cycle boundary: first element drawn (index 0 via shift) != lastDeliveredIndex
      if (variantCount > 1 && bag.lastDeliveredIndex !== null && shuffled[0] === bag.lastDeliveredIndex) {
        const swapIdx = this.prng.nextInt(1, variantCount);
        const first = shuffled[0];
        const target = shuffled[swapIdx];
        if (first !== undefined && target !== undefined) {
          shuffled[0] = target;
          shuffled[swapIdx] = first;
        }
      }

      bag.remainingIndices = shuffled;
    }

    const nextIdx = bag.remainingIndices.shift();
    return nextIdx ?? 0;
  }
}
