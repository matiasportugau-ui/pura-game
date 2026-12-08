import type { LocaleCode, RunResult } from '../../../../packages/shared/src/types.ts';
import { DEFAULT_AUDIO_SETTINGS, type AudioChannelSettings } from '../audio/SoundEngine.ts';

export type AvatarStyleId = 'base' | 'martin' | 'caroina' | 'diego';

export interface StoredSettings {
  id: 'user_settings';
  locale: LocaleCode;
  audio: AudioChannelSettings;
  reducedMotion: boolean;
  tutorialCompleted: boolean;
  qaTriggersEnabled: boolean;
}

/** Local player profile — strictly zero gender or medical fields. */
export interface StoredProfile {
  id: 'default';
  alias: string;
  avatarId: AvatarStyleId;
  updatedAt: string;
}

export interface StoredRunRecord {
  runId: string;
  alias: string;
  avatarId: AvatarStyleId;
  score: number;
  maxStreak: number;
  finalAura: number;
  terminalReason: RunResult['terminalReason'];
  correctCount: number;
  avoidedGlutenCount: number;
  verificationsCorrect: number;
  unlockedCaseIds: string[];
  rulesVersion: string;
  contentVersion: string;
  seed: number;
  stateHash: string;
  timestamp: string;
  syncStatus: 'local';
}

export interface StoredContentPackage {
  version: string;
  verifiedAt: string;
  caseCount: number;
}

const DB_NAME = 'pura_game_db';
const DB_VERSION = 1;
const FALLBACK_KEY = 'pura_game_db_fallback_v1';

export const DEFAULT_STORED_SETTINGS: StoredSettings = {
  id: 'user_settings',
  locale: 'es-UY',
  audio: { ...DEFAULT_AUDIO_SETTINGS },
  reducedMotion: false,
  tutorialCompleted: false,
  qaTriggersEnabled: false
};

export const DEFAULT_STORED_PROFILE: StoredProfile = {
  id: 'default',
  alias: '',
  avatarId: 'base',
  updatedAt: ''
};

interface FallbackSnapshot {
  settings: StoredSettings;
  profile: StoredProfile;
  runs: StoredRunRecord[];
  unlockedCaseIds: string[];
  contentPackages: StoredContentPackage[];
}

function createEmptyFallback(): FallbackSnapshot {
  return {
    settings: { ...DEFAULT_STORED_SETTINGS, audio: { ...DEFAULT_AUDIO_SETTINGS } },
    profile: { ...DEFAULT_STORED_PROFILE },
    runs: [],
    unlockedCaseIds: [],
    contentPackages: []
  };
}

/**
 * IndexedDB persistence layer (`pura_game_db` v1) with safe fallback if IDB is blocked.
 */
export class IndexedDbStore {
  private db: IDBDatabase | null = null;
  private memoryFallback: FallbackSnapshot = createEmptyFallback();
  private usingFallback = false;

  async init(): Promise<void> {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      this.usingFallback = true;
      this.loadLocalStorageFallback();
      return;
    }

    try {
      this.db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = window.indexedDB.open(DB_NAME, DB_VERSION);
        request.onupgradeneeded = () => {
          const db = request.result;
          if (!db.objectStoreNames.contains('settings')) {
            db.createObjectStore('settings', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('localProfiles')) {
            db.createObjectStore('localProfiles', { keyPath: 'id' });
          }
          if (!db.objectStoreNames.contains('runs')) {
            const runsStore = db.createObjectStore('runs', { keyPath: 'runId' });
            runsStore.createIndex('by_score', 'score', { unique: false });
            runsStore.createIndex('by_timestamp', 'timestamp', { unique: false });
          }
          if (!db.objectStoreNames.contains('contentPackages')) {
            db.createObjectStore('contentPackages', { keyPath: 'version' });
          }
          if (!db.objectStoreNames.contains('syncQueue')) {
            db.createObjectStore('syncQueue', { keyPath: 'id' });
          }
        };
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error ?? new Error('IndexedDB open error'));
      });
    } catch {
      this.usingFallback = true;
      this.loadLocalStorageFallback();
    }
  }

  async getSettings(): Promise<StoredSettings> {
    if (this.usingFallback || !this.db) {
      return { ...this.memoryFallback.settings, audio: { ...this.memoryFallback.settings.audio } };
    }
    const stored = await this.idbGet<StoredSettings>('settings', 'user_settings');
    if (!stored) {
      return { ...DEFAULT_STORED_SETTINGS, audio: { ...DEFAULT_AUDIO_SETTINGS } };
    }
    return {
      ...DEFAULT_STORED_SETTINGS,
      ...stored,
      audio: { ...DEFAULT_AUDIO_SETTINGS, ...(stored.audio ?? {}) }
    };
  }

  async saveSettings(settings: StoredSettings): Promise<void> {
    if (this.usingFallback || !this.db) {
      this.memoryFallback.settings = { ...settings, audio: { ...settings.audio } };
      this.saveLocalStorageFallback();
      return;
    }
    await this.idbPut('settings', settings);
  }

  async getProfile(): Promise<StoredProfile> {
    if (this.usingFallback || !this.db) {
      return { ...this.memoryFallback.profile };
    }
    const stored = await this.idbGet<StoredProfile>('localProfiles', 'default');
    return stored ? { ...DEFAULT_STORED_PROFILE, ...stored } : { ...DEFAULT_STORED_PROFILE };
  }

  async saveProfile(profile: StoredProfile): Promise<void> {
    const cleanProfile: StoredProfile = {
      id: 'default',
      alias: profile.alias.trim().slice(0, 20),
      avatarId: profile.avatarId,
      updatedAt: new Date().toISOString()
    };
    if (this.usingFallback || !this.db) {
      this.memoryFallback.profile = cleanProfile;
      this.saveLocalStorageFallback();
      return;
    }
    await this.idbPut('localProfiles', cleanProfile);
  }

  async saveRun(record: StoredRunRecord): Promise<void> {
    if (this.usingFallback || !this.db) {
      const idx = this.memoryFallback.runs.findIndex((r) => r.runId === record.runId);
      if (idx >= 0) {
        this.memoryFallback.runs[idx] = record;
      } else {
        this.memoryFallback.runs.push(record);
      }
      this.saveLocalStorageFallback();
      return;
    }
    await this.idbPut('runs', record);
  }

  async getTopRuns(limit = 20): Promise<StoredRunRecord[]> {
    const all = await this.getAllRuns();
    return all
      .slice()
      .sort((a, b) => b.score - a.score || b.maxStreak - a.maxStreak)
      .slice(0, limit);
  }

  async getBestScore(): Promise<number> {
    const top = await this.getTopRuns(1);
    return top[0]?.score ?? 0;
  }

  async getUnlockedCaseIds(): Promise<Set<string>> {
    const runs = await this.getAllRuns();
    const unlocked = new Set<string>();
    for (const run of runs) {
      for (const caseId of run.unlockedCaseIds) {
        unlocked.add(caseId);
      }
    }
    return unlocked;
  }

  async saveContentPackageInfo(pkg: StoredContentPackage): Promise<void> {
    if (this.usingFallback || !this.db) {
      this.memoryFallback.contentPackages = [pkg];
      this.saveLocalStorageFallback();
      return;
    }
    await this.idbPut('contentPackages', pkg);
  }

  async resetAllLocalData(): Promise<void> {
    this.memoryFallback = createEmptyFallback();
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(FALLBACK_KEY);
      } catch {
        // Ignore storage errors
      }
    }
    if (this.usingFallback || !this.db) {
      return;
    }
    for (const storeName of ['settings', 'localProfiles', 'runs', 'contentPackages', 'syncQueue']) {
      await this.idbClear(storeName);
    }
  }

  private async getAllRuns(): Promise<StoredRunRecord[]> {
    if (this.usingFallback || !this.db) {
      return this.memoryFallback.runs.slice();
    }
    return new Promise<StoredRunRecord[]>((resolve, reject) => {
      if (!this.db) {
        resolve([]);
        return;
      }
      const tx = this.db.transaction('runs', 'readonly');
      const store = tx.objectStore('runs');
      const req = store.getAll();
      req.onsuccess = () => resolve((req.result as StoredRunRecord[]) ?? []);
      req.onerror = () => reject(req.error ?? new Error('Failed reading runs'));
    });
  }

  private idbGet<T>(storeName: string, key: IDBValidKey): Promise<T | undefined> {
    return new Promise<T | undefined>((resolve, reject) => {
      if (!this.db) {
        resolve(undefined);
        return;
      }
      const tx = this.db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error ?? new Error(`IDB get failed: ${storeName}`));
    });
  }

  private idbPut<T>(storeName: string, value: T): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (!this.db) {
        resolve();
        return;
      }
      const tx = this.db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(value);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error(`IDB put failed: ${storeName}`));
    });
  }

  private idbClear(storeName: string): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      if (!this.db) {
        resolve();
        return;
      }
      const tx = this.db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error(`IDB clear failed: ${storeName}`));
    });
  }

  private loadLocalStorageFallback(): void {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.localStorage.getItem(FALLBACK_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<FallbackSnapshot>;
        this.memoryFallback = {
          ...createEmptyFallback(),
          ...parsed
        };
      }
    } catch {
      this.memoryFallback = createEmptyFallback();
    }
  }

  private saveLocalStorageFallback(): void {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(FALLBACK_KEY, JSON.stringify(this.memoryFallback));
    } catch {
      // Ignore quota/storage errors
    }
  }
}
