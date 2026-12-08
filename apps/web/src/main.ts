import '@fontsource/bodoni-moda/600.css';
import '@fontsource/bodoni-moda/700.css';
import '@fontsource/figtree/400.css';
import '@fontsource/figtree/500.css';
import '@fontsource/figtree/600.css';
import '@fontsource/figtree/700.css';
import '@fontsource/figtree/800.css';
import './styles/tokens.css';
import './styles/app.css';

import {
  LOCALE_CODES,
  type AssetManifestEntry,
  type FoodCase,
  type FoodEntity,
  type FoodSource,
  type LocaleCode,
  type RunConfig,
  type RunResult
} from '../../../packages/shared/src/types.ts';
import { SLICE_01_CONFIG } from '../../../packages/game-core/src/index.ts';
import { DynamicDialogueEngine } from '../../../packages/dialogue/src/index.ts';
import { I18nManager, type DialogueLocaleBank } from '../../../packages/i18n/src/index.ts';
import { ContentCatalog, type AssetManifestDocument, type DialogueLocaleFile } from '../../../packages/content/src/index.ts';
import { SoundEngine } from './audio/SoundEngine.ts';
import { PhaserGameHost } from './game/PhaserGameHost.ts';
import { isOpenCourtLook } from './game/look-mode.ts';
import { IndexedDbStore } from './storage/IndexedDbStore.ts';
import { UIManager } from './ui/UIManager.ts';

async function fetchJsonSafe<T>(url: string): Promise<T | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

function unwrapArray<T>(raw: unknown, key: string): T[] {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === 'object') {
    const nested = (raw as Record<string, unknown>)[key];
    if (Array.isArray(nested)) return nested as T[];
  }
  return [];
}

function createEmergencyFallbackCases(): {
  entities: FoodEntity[];
  cases: FoodCase[];
  sources: FoodSource[];
} {
  const sources: FoodSource[] = [
    {
      id: 'src.demo.fallback',
      urlOrPrivateRef: 'internal://demo-fallback',
      title: 'Ficha educativa demostrativa E1',
      publisher: 'PURA GAME Demo',
      sourceType: 'educational_scenario',
      accessedAt: '2026-12-05',
      market: 'UY',
      productVariant: 'Demo E1',
      evidenceSummary: 'Fixture de respaldo local cuando el catálogo JSON no se encuentra.',
      limitations: 'Solo uso de demostración técnica.',
      rightsStatus: 'public_reference'
    }
  ];
  const entities: FoodEntity[] = [
    {
      id: 'food.manzana',
      kind: 'generic',
      category: 'fruta',
      nameKey: 'food.manzana.name',
      market: 'UY',
      sourceIds: ['src.demo.fallback'],
      identityStatus: 'confirmed',
      imageAssetId: 'food.manzana.sprite'
    },
    {
      id: 'food.pan_trigo',
      kind: 'generic',
      category: 'panificado',
      nameKey: 'food.pan_trigo.name',
      market: 'UY',
      sourceIds: ['src.demo.fallback'],
      identityStatus: 'confirmed',
      imageAssetId: 'food.pan_trigo.sprite'
    },
    {
      id: 'food.alfajor_sin_datos',
      kind: 'generic',
      category: 'dulce',
      nameKey: 'food.alfajor_sin_datos.name',
      market: 'UY',
      sourceIds: ['src.demo.fallback'],
      identityStatus: 'draft',
      imageAssetId: 'food.alfajor_sin_datos.sprite'
    }
  ];
  const cases: FoodCase[] = [
    {
      id: 'case.manzana.natural',
      foodId: 'food.manzana',
      version: 1,
      nameKey: 'food.manzana.name',
      imageAssetId: 'food.manzana.sprite',
      ingredientsKey: 'case.manzana.natural.ingredients',
      preparationKey: 'case.manzana.natural.preparation',
      clueKey: 'case.manzana.natural.clue',
      class: 'safe_in_scenario',
      reasonCode: 'natural',
      mode: 'falling',
      correctAction: 'collect',
      explanationKey: 'case.manzana.natural.explanation',
      difficulty: 1,
      baseRewardId: 'reward_simple',
      audioCueId: 'sfx.food.collect',
      sourceIds: ['src.demo.fallback'],
      source: 'Demo fallback',
      status: 'draft',
      reviewedAt: null,
      reviewer: null,
      isDemo: true
    },
    {
      id: 'case.pan_trigo.gluten',
      foodId: 'food.pan_trigo',
      version: 1,
      nameKey: 'food.pan_trigo.name',
      imageAssetId: 'food.pan_trigo.sprite',
      ingredientsKey: 'case.pan_trigo.gluten.ingredients',
      preparationKey: 'case.pan_trigo.gluten.preparation',
      clueKey: 'case.pan_trigo.gluten.clue',
      class: 'contains_gluten',
      reasonCode: 'gluten_ingredient',
      mode: 'falling',
      correctAction: 'avoid',
      explanationKey: 'case.pan_trigo.gluten.explanation',
      difficulty: 1,
      baseRewardId: 'reward_avoid',
      audioCueId: 'sfx.food.avoid',
      sourceIds: ['src.demo.fallback'],
      source: 'Demo fallback',
      status: 'draft',
      reviewedAt: null,
      reviewer: null,
      isDemo: true
    },
    {
      id: 'case.alfajor_sin_datos.verify',
      foodId: 'food.alfajor_sin_datos',
      version: 1,
      nameKey: 'food.alfajor_sin_datos.name',
      imageAssetId: 'food.alfajor_sin_datos.sprite',
      ingredientsKey: 'case.alfajor_sin_datos.verify.ingredients',
      preparationKey: 'case.alfajor_sin_datos.verify.preparation',
      clueKey: 'case.alfajor_sin_datos.verify.clue',
      class: 'insufficient_info',
      reasonCode: 'missing_info',
      mode: 'verification',
      correctAction: 'verify',
      explanationKey: 'case.alfajor_sin_datos.verify.explanation',
      difficulty: 2,
      baseRewardId: 'reward_verify',
      audioCueId: 'sfx.food.inspect',
      sourceIds: ['src.demo.fallback'],
      source: 'Demo fallback',
      status: 'draft',
      reviewedAt: null,
      reviewer: null,
      isDemo: true
    }
  ];
  return { entities, cases, sources };
}

async function bootstrap(): Promise<void> {
  const phaserHostEl = document.getElementById('phaser-host');
  const overlayEl = document.getElementById('ui-overlay');
  if (!phaserHostEl || !overlayEl) {
    throw new Error('Missing #phaser-host or #ui-overlay root containers.');
  }

  const store = new IndexedDbStore();
  await store.init();
  const settings = await store.getSettings();
  const profile = await store.getProfile();

  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('qa') === '1') {
    settings.qaTriggersEnabled = true;
  }

  const i18n = new I18nManager({
    initialLocale: settings.locale,
    allowDevFallback: true
  });

  // Load UI, Dialogue, and Food i18n across all 9 locales
  await Promise.all(
    LOCALE_CODES.map(async (locale) => {
      const [uiDict, dlgFile, foodDict] = await Promise.all([
        fetchJsonSafe<Record<string, string>>(`./content/i18n/ui/${locale}.json`),
        fetchJsonSafe<DialogueLocaleFile>(`./content/i18n/dialogue/${locale}.json`),
        fetchJsonSafe<Record<string, string>>(`./content/i18n/food/${locale}.json`)
      ]);
      if (uiDict) i18n.registerLocaleDictionary(locale, uiDict);
      if (foodDict) i18n.registerLocaleDictionary(locale, foodDict);
      if (dlgFile?.groups) i18n.registerDialogueBank(locale, dlgFile.groups as DialogueLocaleBank);
    })
  );

  // Load food catalog & asset manifest
  const [rawEntities, rawCases, rawSources, manifestDoc] = await Promise.all([
    fetchJsonSafe<unknown>('./content/food/food-entities.json'),
    fetchJsonSafe<unknown>('./content/food/food-cases.json'),
    fetchJsonSafe<unknown>('./content/food/sources.json'),
    fetchJsonSafe<AssetManifestDocument>('./assets/manifest.json')
  ]);

  let entities = unwrapArray<FoodEntity>(rawEntities, 'entities');
  let cases = unwrapArray<FoodCase>(rawCases, 'cases');
  let sources = unwrapArray<FoodSource>(rawSources, 'sources');

  if (cases.length === 0 || entities.length === 0) {
    const fallback = createEmergencyFallbackCases();
    entities = fallback.entities;
    cases = fallback.cases;
    sources = fallback.sources;
  }

  const manifestEntries: AssetManifestEntry[] = manifestDoc?.entries ?? [];
  const catalog = new ContentCatalog(entities, cases, sources, manifestEntries);
  const playableCases = catalog.getPlayableCases({ includeDemo: true, includeDraft: true });

  await store.saveContentPackageInfo({
    version: SLICE_01_CONFIG.contentVersion,
    verifiedAt: new Date().toISOString(),
    caseCount: playableCases.length
  });

  const sound = new SoundEngine();
  sound.applySettings(settings.audio);

  const initialBank = i18n.getDialogueBank(settings.locale) ?? {};
  const dialogueEngine = new DynamicDialogueEngine(initialBank, {
    seed: 987654321
  });

  document.documentElement.lang = settings.locale;
  document.documentElement.dataset.reducedMotion = settings.reducedMotion ? 'true' : 'false';

  let host: PhaserGameHost | null = null;
  let runCounter = 0;

  const ui = new UIManager(
    {
      overlayRoot: overlayEl,
      i18n,
      catalog,
      store,
      sound,
      getHost: () => host,
      onStartRound: (openCourt: boolean) => {
        sound.unlock();
        runCounter += 1;
        const seed = (Date.now() ^ (runCounter * 2654435761)) >>> 0;
        const runId = `run_${Date.now()}_${runCounter}`;
        dialogueEngine.onRoundStart();
        ui.navigate('screen.play');
        host?.setOpenCourt(openCourt || isOpenCourtLook());
        host?.startNewRun(seed, runId);
        sound.startMusic(1);
      },
      onLocaleChanged: (locale: LocaleCode) => {
        document.documentElement.lang = locale;
        i18n.setLocale(locale);
        const bank = i18n.getDialogueBank(locale);
        if (bank) {
          dialogueEngine.setBank(bank);
        }
      },
      onReducedMotionChanged: (enabled: boolean) => {
        document.documentElement.dataset.reducedMotion = enabled ? 'true' : 'false';
        host?.setReducedMotion(enabled);
      },
      onQaModeChanged: (enabled: boolean) => {
        runConfig.allowQaEventTriggers = enabled;
        host?.setAllowQaEventTriggers(enabled);
      }
    },
    settings,
    profile
  );

  await ui.refreshPersistenceCache();

  const runConfig: RunConfig = {
    ...SLICE_01_CONFIG,
    allowQaEventTriggers: settings.qaTriggersEnabled
  };

  host = new PhaserGameHost(phaserHostEl, runConfig, playableCases, manifestEntries, i18n, {
    getAvatarStyle: () => ui.getProfile().avatarId,
    onStateUpdated: (state) => {
      if (state.phase === 'RUNNING') {
        sound.setMusicStage(state.stage);
        sound.setMusicPaused(false);
      } else if (state.phase === 'PAUSED' || state.phase === 'VERIFYING') {
        sound.setMusicPaused(true);
      }
      ui.syncGameState(state);
    },
    onEventsEmitted: (events) => {
      for (const evt of events) {
        if (evt.audioCueId) {
          sound.playCue(evt.audioCueId);
        }
      }
      const dialogueSelections = dialogueEngine.processEvents(events);
      const latest = dialogueSelections[dialogueSelections.length - 1];
      if (latest) {
        ui.showDialogue(latest);
        host?.showActionLine(latest.text);
        sound.speak(latest.text, i18n.getLocale(), {
          group: latest.group,
          variantIndex: latest.variantIndex
        });
      }
    },
    onRoundFinished: (result: RunResult) => {
      sound.stopMusic();
      const activeProfile = ui.getProfile();
      void store
        .saveRun({
          runId: result.runId,
          alias: activeProfile.alias.trim() || i18n.t('home.guestDefault'),
          avatarId: activeProfile.avatarId,
          score: result.score,
          maxStreak: result.maxStreak,
          finalAura: result.finalAura,
          terminalReason: result.terminalReason,
          correctCount: result.correctCount,
          avoidedGlutenCount: result.avoidedGlutenCount,
          verificationsCorrect: result.verificationsCorrect,
          unlockedCaseIds: result.unlockedCaseIds,
          rulesVersion: result.rulesVersion,
          contentVersion: result.contentVersion,
          seed: result.seed,
          stateHash: result.stateHash,
          timestamp: new Date().toISOString(),
          syncStatus: 'local'
        })
        .then(() => ui.showResults(result))
        .catch(() => ui.showResults(result));
    }
  });

  host.setReducedMotion(settings.reducedMotion);

  // Unlock Web Audio on first user gesture
  const unlockOnce = () => {
    sound.unlock();
    window.removeEventListener('pointerdown', unlockOnce);
    window.removeEventListener('keydown', unlockOnce);
  };
  window.addEventListener('pointerdown', unlockOnce, { passive: true });
  window.addEventListener('keydown', unlockOnce, { passive: true });

  // Auto-pause active runs when tab goes hidden
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && host?.getState().phase === 'RUNNING') {
      host.pause();
    }
  });

  // Register Service Worker & check offline readiness
  if ('serviceWorker' in navigator) {
    const registerServiceWorker = () => {
      void navigator.serviceWorker
        .register('./sw.js')
        .then(async (reg) => {
          let worker = reg.active ?? navigator.serviceWorker.controller;
          if (!worker) {
            const readyReg = await Promise.race([
              navigator.serviceWorker.ready,
              new Promise<null>((resolve) => setTimeout(() => resolve(null), 10000))
            ]);
            worker = readyReg?.active ?? navigator.serviceWorker.controller;
          }
          if (!worker) return;
          const channel = new MessageChannel();
          channel.port1.onmessage = (evt) => {
            const payload = evt.data as { ready?: boolean };
            ui.setOfflineBadge(Boolean(payload.ready));
          };
          worker.postMessage({ type: 'CHECK_OFFLINE_READY' }, [channel.port2]);
        })
        .catch(() => {
          // SW unavailable in non-secure / dev environments
        });
    };

    if (document.readyState === 'complete') {
      registerServiceWorker();
    } else {
      window.addEventListener('load', registerServiceWorker, { once: true });
    }
  }

  const startScreen = urlParams.get('mode') === 'kiosk' ? 'screen.kiosk' : 'screen.home';
  ui.navigate(startScreen);
}

void bootstrap();
