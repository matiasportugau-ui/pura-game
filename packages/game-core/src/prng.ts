export const PRNG_ALGORITHM = 'mulberry32-v1';

/**
 * Deterministic 32-bit Mulberry32 PRNG (`mulberry32-v1`).
 * Pure TypeScript, zero global state or environment dependencies.
 */
export class Mulberry32Prng {
  private state: number;

  constructor(seed: number) {
    const normalized = Math.trunc(seed) >>> 0;
    this.state = normalized === 0 ? 0x6d2b79f5 : normalized;
  }

  /** Returns a deterministic pseudo-random float in [0, 1). */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Returns a deterministic integer in [minInclusive, maxExclusive). */
  nextInt(minInclusive: number, maxExclusive: number): number {
    if (maxExclusive <= minInclusive) {
      return minInclusive;
    }
    const span = maxExclusive - minInclusive;
    return minInclusive + Math.floor(this.next() * span);
  }

  /** Picks one element from a non-empty readonly array. */
  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error('Cannot pick from an empty array.');
    }
    const idx = this.nextInt(0, items.length);
    const value = items[idx];
    if (value === undefined) {
      throw new Error('Unexpected undefined element in pick().');
    }
    return value;
  }

  /** Returns a new Fisher-Yates shuffled copy of the input array. */
  shuffle<T>(items: readonly T[]): T[] {
    const copy = items.slice();
    for (let i = copy.length - 1; i > 0; i -= 1) {
      const j = this.nextInt(0, i + 1);
      const a = copy[i];
      const b = copy[j];
      if (a !== undefined && b !== undefined) {
        copy[i] = b;
        copy[j] = a;
      }
    }
    return copy;
  }

  getState(): number {
    return this.state >>> 0;
  }
}

export function createPrng(seed: number): Mulberry32Prng {
  return new Mulberry32Prng(seed);
}

function canonicalizeValue(value: unknown): string {
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return '"non_finite"';
    return Object.is(value, -0) ? '0' : String(Math.round(value * 1000000) / 1000000);
  }
  if (typeof value === 'boolean' || typeof value === 'string') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => canonicalizeValue(entry)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record).sort();
    const parts: string[] = [];
    for (const key of keys) {
      const entry = record[key];
      if (entry !== undefined) {
        parts.push(`${JSON.stringify(key)}:${canonicalizeValue(entry)}`);
      }
    }
    return `{${parts.join(',')}}`;
  }
  return JSON.stringify(String(value));
}

function fnv1a32(input: string, initialSeed: number): number {
  let hash = initialSeed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Computes a deterministic 16-character hex hash over any JSON-like state structure.
 * Keys are canonically sorted so identical logical states always produce the same hash.
 */
export function hashState(value: unknown): string {
  const canonical = canonicalizeValue(value);
  const h1 = fnv1a32(canonical, 0x811c9dc5);
  const h2 = fnv1a32(`pura:${canonical}`, 0x9e3779b1);
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}
