import QRCode from 'qrcode';
import {
  LOCALE_AUTONYMS,
  LOCALE_CODES,
  type CharacterId,
  type FoodCase,
  type FoodCorrectAction,
  type GameScreenId,
  type GameState,
  type InputCommand,
  type LocaleCode,
  type RunResult
} from '../../../../packages/shared/src/types.ts';
import type { ContentCatalog } from '../../../../packages/content/src/index.ts';
import type { DialogueSelection } from '../../../../packages/dialogue/src/index.ts';
import type { I18nManager } from '../../../../packages/i18n/src/index.ts';
import type { SoundEngine } from '../audio/SoundEngine.ts';
import type { PhaserGameHost } from '../game/PhaserGameHost.ts';
import { isOpenCourtLook } from '../game/look-mode.ts';
import type {
  AvatarStyleId,
  IndexedDbStore,
  StoredProfile,
  StoredRunRecord,
  StoredSettings
} from '../storage/IndexedDbStore.ts';

type CollectionFilter = 'all' | 'safe_in_scenario' | 'contains_gluten' | 'insufficient_info' | 'unlocked';

const CHARACTER_LABELS: Record<CharacterId, string> = {
  martin: 'Martín',
  caroina: 'Caroina',
  diego: 'Diego',
  emma: 'Emma',
  delivery_d: 'Delivery D',
  avatar: 'PURA'
};

const CHARACTER_AVATAR_PATHS: Record<CharacterId, string> = {
  martin: './assets/characters/martin.svg',
  caroina: './assets/characters/caroina.svg',
  diego: './assets/characters/diego.svg',
  emma: './assets/characters/emma.svg',
  delivery_d: './assets/characters/delivery-d.svg',
  avatar: './assets/characters/avatar-01.svg'
};

export interface UIManagerDependencies {
  overlayRoot: HTMLElement;
  i18n: I18nManager;
  catalog: ContentCatalog;
  store: IndexedDbStore;
  sound: SoundEngine;
  getHost: () => PhaserGameHost | null;
  onStartRound: (openCourt: boolean) => void;
  onLocaleChanged: (locale: LocaleCode) => void;
  onReducedMotionChanged: (enabled: boolean) => void;
  onQaModeChanged: (enabled: boolean) => void;
}

/**
 * Accessible DOM UI manager for all 11 PURA GAME screens (P0 vertical slice).
 * Updates gameplay HUD nodes in-place without re-creating DOM trees per frame.
 */
export class UIManager {
  private readonly root: HTMLElement;
  private readonly i18n: I18nManager;
  private readonly catalog: ContentCatalog;
  private readonly store: IndexedDbStore;
  private readonly sound: SoundEngine;
  private readonly getHost: () => PhaserGameHost | null;
  private readonly onStartRound: (openCourt: boolean) => void;
  private pendingOpenCourt = isOpenCourtLook();
  private readonly onLocaleChanged: (locale: LocaleCode) => void;
  private readonly onReducedMotionChanged: (enabled: boolean) => void;
  private readonly onQaModeChanged: (enabled: boolean) => void;

  private currentScreen: GameScreenId = 'screen.home';
  private settings: StoredSettings;
  private profile: StoredProfile;
  private bestScore = 0;
  private topRuns: StoredRunRecord[] = [];
  private unlockedCaseIds: Set<string> = new Set();
  private lastResult: RunResult | null = null;
  private lastIsNewRecord = false;
  private collectionFilter: CollectionFilter = 'all';
  private offlineReadyBadge = false;
  private offlineStatusDetail = '';

  // Verification modal internal feedback state
  private verificationFeedback: {
    foodCase: FoodCase;
    correct: boolean;
    answer: FoodCorrectAction;
  } | null = null;

  // In-place Play HUD references
  private hudScoreEl: HTMLElement | null = null;
  private hudMultiplierEl: HTMLElement | null = null;
  private hudTimeEl: HTMLElement | null = null;
  private hudStreakEl: HTMLElement | null = null;
  private hudStageEl: HTMLElement | null = null;
  private hudAuraValueEl: HTMLElement | null = null;
  private hudAuraFillEl: HTMLElement | null = null;
  private hudPowerBtnEl: HTMLButtonElement | null = null;
  private dialogueBannerEl: HTMLElement | null = null;
  private dialogueAvatarEl: HTMLImageElement | null = null;
  private dialogueTextEl: HTMLElement | null = null;

  constructor(
    deps: UIManagerDependencies,
    initialSettings: StoredSettings,
    initialProfile: StoredProfile
  ) {
    this.root = deps.overlayRoot;
    this.i18n = deps.i18n;
    this.catalog = deps.catalog;
    this.store = deps.store;
    this.sound = deps.sound;
    this.getHost = deps.getHost;
    this.onStartRound = deps.onStartRound;
    this.onLocaleChanged = deps.onLocaleChanged;
    this.onReducedMotionChanged = deps.onReducedMotionChanged;
    this.onQaModeChanged = deps.onQaModeChanged;
    this.settings = initialSettings;
    this.profile = initialProfile;
  }

  async refreshPersistenceCache(): Promise<void> {
    this.bestScore = await this.store.getBestScore();
    this.topRuns = await this.store.getTopRuns(15);
    this.unlockedCaseIds = await this.store.getUnlockedCaseIds();
  }

  setOfflineBadge(ready: boolean): void {
    this.offlineReadyBadge = ready;
    if (this.currentScreen === 'screen.home' || this.currentScreen === 'screen.kiosk') {
      this.render();
    }
  }

  getCurrentScreen(): GameScreenId {
    return this.currentScreen;
  }

  getProfile(): StoredProfile {
    return { ...this.profile };
  }

  navigate(screen: GameScreenId): void {
    this.currentScreen = screen;
    if (screen === 'screen.kiosk') {
      // Kiosk attraction mode clears active player alias display for next guest
      this.profile = { ...this.profile, alias: '' };
    }
    this.render();
  }

  showVerificationModal(foodCase: FoodCase): void {
    this.verificationFeedback = null;
    this.currentScreen = 'screen.verification';
    this.render(foodCase);
  }

  showPauseModal(): void {
    this.currentScreen = 'screen.pause';
    this.render();
  }

  async showResults(result: RunResult): Promise<void> {
    const prevBest = this.bestScore;
    this.lastResult = result;
    this.lastIsNewRecord = result.score > prevBest && result.score > 0;
    await this.refreshPersistenceCache();
    this.currentScreen = 'screen.results';
    this.render();
  }

  showDialogue(selection: DialogueSelection): void {
    if (!this.dialogueBannerEl || !this.dialogueTextEl) return;
    const prefix = selection.character ? `${CHARACTER_LABELS[selection.character]}: ` : '';
    this.dialogueTextEl.textContent = `${prefix}${selection.text}`;
    if (this.dialogueAvatarEl) {
      if (selection.character) {
        this.dialogueAvatarEl.src = CHARACTER_AVATAR_PATHS[selection.character];
        this.dialogueAvatarEl.hidden = false;
      } else {
        this.dialogueAvatarEl.hidden = true;
      }
    }
    this.dialogueBannerEl.classList.toggle('is-critical', selection.isCritical);
    this.dialogueBannerEl.hidden = false;
  }

  syncGameState(state: Readonly<GameState>): void {
    if (state.phase === 'VERIFYING' && this.currentScreen !== 'screen.verification') {
      const pending = this.getHost()?.getPendingVerificationCase();
      if (pending) {
        this.showVerificationModal(pending);
        return;
      }
    }

    if (state.phase === 'PAUSED' && this.currentScreen === 'screen.play') {
      this.showPauseModal();
      return;
    }

    if (
      (state.phase === 'RUNNING' || state.phase === 'COUNTDOWN') &&
      (this.currentScreen === 'screen.pause' || this.currentScreen === 'screen.verification')
    ) {
      this.currentScreen = 'screen.play';
      this.render();
      return;
    }

    if (this.currentScreen !== 'screen.play') return;
    this.updateHudInPlace(state);
  }

  render(activeVerificationCase?: FoodCase): void {
    this.root.classList.toggle('is-playing-passthru', this.currentScreen === 'screen.play');

    if (this.currentScreen === 'screen.play') {
      this.renderPlayHud();
      const state = this.getHost()?.getState();
      if (state) this.updateHudInPlace(state);
      return;
    }

    this.clearHudRefs();

    switch (this.currentScreen) {
      case 'screen.kiosk':
        this.renderKioskScreen();
        break;
      case 'screen.home':
        this.renderHomeScreen();
        break;
      case 'screen.profile':
        this.renderProfileScreen();
        break;
      case 'screen.tutorial':
        this.renderTutorialScreen();
        break;
      case 'screen.verification':
        this.renderVerificationScreen(
          activeVerificationCase ?? this.getHost()?.getPendingVerificationCase() ?? null
        );
        break;
      case 'screen.pause':
        this.renderPauseScreen();
        break;
      case 'screen.results':
        this.renderResultsScreen();
        break;
      case 'screen.leaderboard':
        this.renderLeaderboardScreen();
        break;
      case 'screen.collection':
        this.renderCollectionScreen();
        break;
      case 'screen.settings':
        this.renderSettingsScreen();
        break;
    }
  }

  private clearHudRefs(): void {
    this.hudScoreEl = null;
    this.hudMultiplierEl = null;
    this.hudTimeEl = null;
    this.hudStreakEl = null;
    this.hudStageEl = null;
    this.hudAuraValueEl = null;
    this.hudAuraFillEl = null;
    this.hudPowerBtnEl = null;
    this.dialogueBannerEl = null;
    this.dialogueAvatarEl = null;
    this.dialogueTextEl = null;
  }

  private renderBrandHeader(showBack = false): string {
    return `
      <header class="pura-brand-header">
        <div class="pura-logo-lockup">
          <img class="pura-logo-mark" src="./assets/brand/logo-pura-placeholder.svg" alt="" width="44" height="44" />
          <div>
            <h1 class="pura-title">${this.esc(this.i18n.t('app.title'))}</h1>
            <p class="pura-subtitle">${this.esc(this.i18n.t('app.subtitle'))}</p>
          </div>
        </div>
        ${
          showBack
            ? `<button type="button" class="pura-btn pura-btn-secondary pura-btn-small" data-action="go-home">${this.esc(
                this.i18n.t('nav.back')
              )}</button>`
            : this.renderLocaleSelectHtml('locale-select-header')
        }
      </header>
    `;
  }

  private renderLocaleSelectHtml(id: string): string {
    const current = this.i18n.getLocale();
    const options = LOCALE_CODES.map(
      (code) =>
        `<option value="${code}" ${code === current ? 'selected' : ''}>${this.esc(
          LOCALE_AUTONYMS[code]
        )}</option>`
    ).join('');
    return `
      <label class="pura-stack" style="gap:2px;min-width:130px;">
        <span class="pura-hud-label">${this.esc(this.i18n.t('settings.languageLabel'))}</span>
        <select id="${id}" class="pura-select" data-action="change-locale" aria-label="${this.esc(
          this.i18n.t('settings.languageLabel')
        )}">
          ${options}
        </select>
      </label>
    `;
  }

  private renderHomeScreen(): void {
    const alias = this.profile.alias.trim() || this.i18n.t('home.guestDefault');
    const offlineBadge = this.offlineReadyBadge
      ? `<span class="pura-badge pura-badge-safe">● ${this.esc(this.i18n.t('home.offlineReady'))}</span>`
      : `<span class="pura-badge">○ ${this.esc(this.i18n.t('home.offlinePending'))}</span>`;

    this.root.innerHTML = `
      <section class="pura-screen" data-screen="screen.home">
        ${this.renderBrandHeader(false)}
        <div class="pura-badge-row">
          <span class="pura-badge">${this.esc(this.i18n.t('app.prototypeBadge'))}</span>
          ${offlineBadge}
        </div>
        <article class="glass-panel-warm pura-card pura-stack">
          <h2 class="pura-h2">${this.esc(this.i18n.t('home.welcome'))}</h2>
          <p class="pura-body-text">${this.esc(this.i18n.t('home.description'))}</p>
          <div class="pura-grid-2">
            <div class="pura-card">
              <div class="pura-hud-label">${this.esc(this.i18n.t('home.activeProfile'))}</div>
              <div class="pura-hud-value">${this.esc(alias)}</div>
            </div>
            <div class="pura-card">
              <div class="pura-hud-label">${this.esc(this.i18n.t('home.bestScore'))}</div>
              <div class="pura-hud-value">${this.esc(this.i18n.formatNumber(this.bestScore))}</div>
            </div>
          </div>
        </article>
        <div class="pura-stack">
          <button type="button" class="pura-btn pura-btn-primary" data-action="play-now">${this.esc(
            this.i18n.t('home.playLanes')
          )}</button>
          <button type="button" class="pura-btn pura-btn-secondary" data-action="play-free">${this.esc(
            this.i18n.t('home.playFree')
          )}</button>
          <div class="pura-grid-2">
            <button type="button" class="pura-btn pura-btn-secondary" data-action="nav-tutorial">${this.esc(
              this.i18n.t('home.tutorial')
            )}</button>
            <button type="button" class="pura-btn pura-btn-secondary" data-action="nav-collection">${this.esc(
              this.i18n.t('home.collection')
            )}</button>
            <button type="button" class="pura-btn pura-btn-secondary" data-action="nav-leaderboard">${this.esc(
              this.i18n.t('home.leaderboard')
            )}</button>
            <button type="button" class="pura-btn pura-btn-secondary" data-action="nav-profile">${this.esc(
              this.i18n.t('home.profile')
            )}</button>
            <button type="button" class="pura-btn pura-btn-secondary" data-action="nav-settings">${this.esc(
              this.i18n.t('home.settings')
            )}</button>
            <button type="button" class="pura-btn pura-btn-ghost" data-action="nav-kiosk">${this.esc(
              this.i18n.t('home.kioskMode')
            )}</button>
          </div>
        </div>
        <aside class="pura-card pura-stack" aria-label="${this.esc(this.i18n.t('home.futureTitle'))}">
          <div class="pura-badge-row">
            <span class="pura-badge">${this.esc(this.i18n.t('app.e3FutureBadge'))}</span>
            <strong>${this.esc(this.i18n.t('home.futureTitle'))}</strong>
          </div>
          <p class="pura-body-text" style="font-size:0.82rem;">${this.esc(
            this.i18n.t('home.futureAccount')
          )}<br/>${this.esc(this.i18n.t('home.futureGlobalRanking'))}</p>
        </aside>
      </section>
    `;
    this.bindCommonActions();
  }

  private renderKioskScreen(): void {
    this.root.innerHTML = `
      <section class="pura-screen" data-screen="screen.kiosk">
        ${this.renderBrandHeader(false)}
        <article class="glass-panel-warm pura-card pura-stack" style="text-align:center;">
          <h2 class="pura-h2">${this.esc(this.i18n.t('kiosk.headline'))}</h2>
          <p class="pura-body-text">${this.esc(this.i18n.t('kiosk.subheadline'))}</p>
          <button type="button" class="pura-btn pura-btn-primary" data-action="play-now">${this.esc(
            this.i18n.t('home.playLanes')
          )}</button>
          <button type="button" class="pura-btn pura-btn-secondary" data-action="play-free">${this.esc(
            this.i18n.t('home.playFree')
          )}</button>
          <div class="pura-card">
            <div class="pura-hud-label">${this.esc(this.i18n.t('home.bestScore'))}</div>
            <div class="pura-hud-value">${this.esc(this.i18n.formatNumber(this.bestScore))}</div>
          </div>
        </article>
        <div class="pura-qr-box">
          <strong>${this.esc(this.i18n.t('kiosk.qrTitle'))}</strong>
          <canvas id="kiosk-qr-canvas" width="160" height="160" aria-label="QR"></canvas>
          <p class="pura-body-text" style="font-size:0.8rem;text-align:center;">${this.esc(
            this.i18n.t('kiosk.qrNotice')
          )}</p>
        </div>
        <p class="pura-body-text" style="font-size:0.82rem;">${this.esc(
          this.i18n.t('kiosk.privacyNote')
        )}</p>
        <button type="button" class="pura-btn pura-btn-secondary" data-action="go-home">${this.esc(
          this.i18n.t('nav.home')
        )}</button>
      </section>
    `;
    this.bindCommonActions();
    this.renderQrIntoCanvas('kiosk-qr-canvas');
  }

  private renderProfileScreen(): void {
    const avatars: readonly { id: AvatarStyleId; key: string }[] = [
      { id: 'base', key: 'profile.avatar.base' },
      { id: 'martin', key: 'profile.avatar.martin' },
      { id: 'caroina', key: 'profile.avatar.caroina' },
      { id: 'diego', key: 'profile.avatar.diego' }
    ];

    this.root.innerHTML = `
      <section class="pura-screen" data-screen="screen.profile">
        ${this.renderBrandHeader(true)}
        <article class="pura-card pura-stack">
          <h2 class="pura-h2">${this.esc(this.i18n.t('profile.title'))}</h2>
          <p class="pura-body-text">${this.esc(this.i18n.t('profile.description'))}</p>
          <label class="pura-stack">
            <span class="pura-hud-label">${this.esc(this.i18n.t('profile.aliasLabel'))}</span>
            <input id="profile-alias-input" class="pura-input" type="text" maxlength="20"
              value="${this.esc(this.profile.alias)}"
              placeholder="${this.esc(this.i18n.t('profile.aliasPlaceholder'))}" />
          </label>
          <div class="pura-stack">
            <span class="pura-hud-label">${this.esc(this.i18n.t('profile.avatarLabel'))}</span>
            <div class="pura-grid-2">
              ${avatars
                .map(
                  (av) => `
                <button type="button" class="pura-chip" data-action="pick-avatar" data-avatar="${av.id}"
                  aria-pressed="${this.profile.avatarId === av.id ? 'true' : 'false'}">
                  ${this.esc(this.i18n.t(av.key))}
                </button>`
                )
                .join('')}
            </div>
          </div>
          <button type="button" class="pura-btn pura-btn-primary" data-action="save-profile">${this.esc(
            this.i18n.t('profile.save')
          )}</button>
          <p id="profile-saved-msg" class="pura-body-text" aria-live="polite"></p>
        </article>
      </section>
    `;
    this.bindCommonActions();
  }

  private renderTutorialScreen(): void {
    const steps = [1, 2, 3, 4, 5].map(
      (idx) => `
      <article class="pura-card">
        <strong>${this.esc(this.i18n.t(`tutorial.step${idx}Title`))}</strong>
        <p class="pura-body-text">${this.esc(this.i18n.t(`tutorial.step${idx}Body`))}</p>
      </article>`
    );

    this.root.innerHTML = `
      <section class="pura-screen" data-screen="screen.tutorial">
        ${this.renderBrandHeader(true)}
        <h2 class="pura-h2">${this.esc(this.i18n.t('tutorial.title'))}</h2>
        <div class="pura-stack">${steps.join('')}</div>
        <div class="pura-stack">
          <button type="button" class="pura-btn pura-btn-primary" data-action="complete-tutorial">${this.esc(
            this.i18n.t('tutorial.start')
          )}</button>
          ${
            this.settings.tutorialCompleted
              ? `<button type="button" class="pura-btn pura-btn-secondary" data-action="complete-tutorial">${this.esc(
                  this.i18n.t('tutorial.skip')
                )}</button>`
              : ''
          }
        </div>
      </section>
    `;
    this.bindCommonActions();
  }

  private renderPlayHud(): void {
    const qaBar = this.settings.qaTriggersEnabled
      ? `
      <div class="glass-panel pura-qa-bar" aria-label="${this.esc(this.i18n.t('qa.panelTitle'))}">
        <span class="pura-qa-label">${this.esc(this.i18n.t('qa.panelTitle'))}</span>
        <button type="button" class="pura-qa-btn" data-qa="martin_trip">${this.esc(this.i18n.t('qa.martin'))}</button>
        <button type="button" class="pura-qa-btn" data-qa="caroina_warning">${this.esc(this.i18n.t('qa.caroina'))}</button>
        <button type="button" class="pura-qa-btn" data-qa="diego_rescue">${this.esc(this.i18n.t('qa.diego'))}</button>
        <button type="button" class="pura-qa-btn" data-qa="power_pura">${this.esc(this.i18n.t('qa.power'))}</button>
        <button type="button" class="pura-qa-btn" data-qa="delivery_d">${this.esc(this.i18n.t('qa.delivery'))}</button>
        <button type="button" class="pura-qa-btn" data-qa="emma_miracle">${this.esc(this.i18n.t('qa.emma'))}</button>
      </div>`
      : '';

    this.root.innerHTML = `
      <div class="glass-panel pura-hud-bar" data-screen="screen.play">
        <div class="pura-hud-top">
          <div class="pura-hud-metric">
            <span class="pura-hud-label">${this.esc(this.i18n.t('hud.score'))}</span>
            <span id="hud-score" class="pura-hud-value">0</span>
          </div>
          <div class="pura-hud-metric">
            <span class="pura-hud-label">${this.esc(this.i18n.t('hud.streak'))}</span>
            <span id="hud-streak" class="pura-hud-value">0</span>
          </div>
          <div class="pura-hud-metric">
            <span class="pura-hud-label">${this.esc(this.i18n.t('hud.time'))}</span>
            <span id="hud-time" class="pura-hud-value">01:30</span>
          </div>
          <div class="pura-hud-metric">
            <span class="pura-hud-label">${this.esc(this.i18n.t('hud.stage'))}</span>
            <span id="hud-stage" class="pura-hud-value">1/3</span>
          </div>
          <button type="button" class="pura-btn pura-btn-secondary pura-btn-small" data-action="pause-game">
            ${this.esc(this.i18n.t('hud.pause'))}
          </button>
        </div>
        <div class="pura-aura-row">
          <span class="pura-hud-label">${this.esc(this.i18n.t('hud.aura'))}</span>
          <div class="pura-aura-track" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="60">
            <div id="hud-aura-fill" class="pura-aura-fill"></div>
          </div>
          <span id="hud-aura-value" class="pura-hud-value" style="font-size:0.9rem;">60/100</span>
          <span id="hud-multiplier" class="pura-badge pura-badge-safe" hidden>${this.esc(
            this.i18n.t('hud.multiplier')
          )}</span>
        </div>
      </div>
      <div id="dialogue-banner" class="glass-panel pura-dialogue-banner" aria-live="polite" hidden>
        <img id="dialogue-avatar" class="pura-dialogue-avatar" src="" alt="" width="24" height="24" hidden />
        <span id="dialogue-text"></span>
      </div>
      <div class="pura-play-spacer"></div>
      ${qaBar}
      <div class="pura-touch-controls">
        <button type="button" class="pura-btn pura-btn-secondary pura-touch-btn" data-action="move-left"
          aria-label="${this.esc(this.i18n.t('hud.left'))}">←</button>
        <button type="button" id="hud-power-btn" class="pura-btn pura-btn-primary pura-touch-btn" data-action="activate-power" disabled>
          ${this.esc(this.formatPowerLockedLabel(0))}
        </button>
        <button type="button" class="pura-btn pura-btn-secondary pura-touch-btn" data-action="move-right"
          aria-label="${this.esc(this.i18n.t('hud.right'))}">→</button>
      </div>
    `;

    this.hudScoreEl = this.root.querySelector('#hud-score');
    this.hudMultiplierEl = this.root.querySelector('#hud-multiplier');
    this.hudTimeEl = this.root.querySelector('#hud-time');
    this.hudStreakEl = this.root.querySelector('#hud-streak');
    this.hudStageEl = this.root.querySelector('#hud-stage');
    this.hudAuraValueEl = this.root.querySelector('#hud-aura-value');
    this.hudAuraFillEl = this.root.querySelector('#hud-aura-fill');
    this.hudPowerBtnEl = this.root.querySelector('#hud-power-btn');
    this.dialogueBannerEl = this.root.querySelector('#dialogue-banner');
    this.dialogueAvatarEl = this.root.querySelector('#dialogue-avatar');
    this.dialogueTextEl = this.root.querySelector('#dialogue-text');

    this.root.querySelector('[data-action="pause-game"]')?.addEventListener('click', () => {
      this.sound.playCue('sfx.ui.confirm');
      this.getHost()?.pause();
    });
    this.bindMoveButton('[data-action="move-left"]', 'left');
    this.bindMoveButton('[data-action="move-right"]', 'right');
    this.root.querySelector('[data-action="activate-power"]')?.addEventListener('click', () => {
      this.getHost()?.triggerPower();
    });
    this.root.querySelectorAll<HTMLElement>('[data-qa]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const eventId = btn.dataset.qa as Extract<InputCommand, { type: 'TRIGGER_QA_EVENT' }>['event'];
        this.getHost()?.triggerQaEvent(eventId);
      });
    });
  }

  private updateHudInPlace(state: Readonly<GameState>): void {
    if (this.hudScoreEl) {
      this.hudScoreEl.textContent = this.i18n.formatNumber(state.score);
    }
    if (this.hudStreakEl) {
      this.hudStreakEl.textContent = String(state.streak);
    }
    if (this.hudStageEl) {
      this.hudStageEl.textContent = `${state.stage}/3`;
    }
    if (this.hudTimeEl) {
      const remainingSeconds = Math.max(0, 90 - Math.floor(state.elapsedActiveTicks / 60));
      const mins = Math.floor(remainingSeconds / 60);
      const secs = remainingSeconds % 60;
      this.hudTimeEl.textContent = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    if (this.hudMultiplierEl) {
      this.hudMultiplierEl.hidden = state.multiplier < 2;
    }

    const auraInt = Math.max(0, Math.min(100, Math.round(state.aura)));
    if (this.hudAuraValueEl) {
      this.hudAuraValueEl.textContent = `${auraInt}/100`;
    }
    if (this.hudAuraFillEl) {
      this.hudAuraFillEl.style.width = `${auraInt}%`;
      this.hudAuraFillEl.classList.toggle('is-mid', auraInt > 20 && auraInt <= 45);
      this.hudAuraFillEl.classList.toggle('is-low', auraInt <= 20);
      const track = this.hudAuraFillEl.parentElement;
      track?.setAttribute('aria-valuenow', String(auraInt));
    }

    if (this.hudPowerBtnEl) {
      if (state.eventFlags.powerRemainingTicks > 0) {
        this.hudPowerBtnEl.disabled = true;
        this.hudPowerBtnEl.textContent = this.i18n.t('hud.powerActive');
      } else if (state.eventFlags.powerAvailable) {
        this.hudPowerBtnEl.disabled = false;
        this.hudPowerBtnEl.textContent = this.formatPowerReadyLabel();
      } else if (state.eventFlags.powerUsed) {
        this.hudPowerBtnEl.disabled = true;
        this.hudPowerBtnEl.textContent = this.i18n.t('hud.powerUsed');
      } else {
        this.hudPowerBtnEl.disabled = true;
        this.hudPowerBtnEl.textContent = this.formatPowerLockedLabel(state.streak);
      }
    }
  }

  private formatPowerLockedLabel(streak: number): string {
    const capped = Math.min(Math.max(0, streak), 15);
    return `${this.i18n.t('qa.power')} · ${capped}/15`;
  }

  private formatPowerReadyLabel(): string {
    if (this.i18n.getLocale() === 'es-UY') {
      return '¡Activar Poder PURA!';
    }
    return this.i18n.t('hud.powerReady');
  }

  private renderVerificationScreen(foodCase: FoodCase | null): void {
    if (!foodCase) {
      this.navigate('screen.play');
      return;
    }

    const feedbackHtml = this.verificationFeedback
      ? `
      <div class="pura-card ${
        this.verificationFeedback.correct ? 'pura-badge-safe' : 'pura-badge-uncertain'
      }">
        <strong>${this.esc(
          this.i18n.t(
            this.verificationFeedback.correct
              ? 'verification.correctTitle'
              : 'verification.incorrectTitle'
          )
        )}</strong>
        <p class="pura-body-text">${this.esc(this.i18n.t(foodCase.explanationKey))}</p>
        <p class="pura-body-text" style="font-size:0.82rem;">${this.esc(
          this.i18n.t('verification.noAuraPenalty')
        )}</p>
      </div>
      <button type="button" class="pura-btn pura-btn-primary" data-action="continue-after-verify">
        ${this.esc(this.i18n.t('verification.continue'))}
      </button>`
      : `
      <p class="pura-body-text"><strong>${this.esc(this.i18n.t('verification.choose'))}</strong></p>
      <div class="pura-stack">
        <button type="button" class="pura-btn pura-btn-primary" data-verify-answer="collect">
          ✓ ${this.esc(this.i18n.t('verification.action.collect'))}
        </button>
        <button type="button" class="pura-btn pura-btn-secondary" data-verify-answer="avoid">
          ✕ ${this.esc(this.i18n.t('verification.action.avoid'))}
        </button>
        <button type="button" class="pura-btn pura-btn-secondary" data-verify-answer="verify">
          ? ${this.esc(this.i18n.t('verification.action.verify'))}
        </button>
      </div>`;

    this.root.innerHTML = `
      <div class="pura-modal-backdrop" role="dialog" aria-modal="true" data-screen="screen.verification">
        <article class="pura-modal-card">
          <div class="pura-badge-row">
            <span class="pura-badge">${this.esc(this.i18n.t('verification.title'))}</span>
          </div>
          <p class="pura-body-text" style="font-size:0.85rem;">${this.esc(
            this.i18n.t('verification.subtitle')
          )}</p>
          <h2 class="pura-h2">${this.esc(this.i18n.t(foodCase.nameKey))}</h2>
          <div class="pura-card pura-stack">
            <div><strong>${this.esc(this.i18n.t('verification.ingredients'))}:</strong> ${this.esc(
              this.i18n.t(foodCase.ingredientsKey)
            )}</div>
            <div><strong>${this.esc(this.i18n.t('verification.preparation'))}:</strong> ${this.esc(
              this.i18n.t(foodCase.preparationKey)
            )}</div>
            <div><strong>${this.esc(this.i18n.t('verification.clue'))}:</strong> ${this.esc(
              this.i18n.t(foodCase.clueKey)
            )}</div>
          </div>
          ${feedbackHtml}
        </article>
      </div>
    `;

    this.root.querySelectorAll<HTMLElement>('[data-verify-answer]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const answer = btn.dataset.verifyAnswer as FoodCorrectAction;
        const correct = answer === foodCase.correctAction;
        this.verificationFeedback = { foodCase, correct, answer };
        this.sound.playCue(correct ? 'sfx.food.inspect' : 'sfx.food.error');
        this.renderVerificationScreen(foodCase);
      });
    });

    this.root.querySelector('[data-action="continue-after-verify"]')?.addEventListener('click', () => {
      const answer = this.verificationFeedback?.answer ?? foodCase.correctAction;
      this.verificationFeedback = null;
      this.currentScreen = 'screen.play';
      this.render();
      this.getHost()?.submitVerification(foodCase.id, answer);
    });
  }

  private renderPauseScreen(): void {
    this.root.innerHTML = `
      <div class="pura-modal-backdrop" role="dialog" aria-modal="true" data-screen="screen.pause">
        <article class="pura-modal-card">
          <h2 class="pura-h2">${this.esc(this.i18n.t('pause.title'))}</h2>
          <p class="pura-body-text">${this.esc(this.i18n.t('pause.subtitle'))}</p>
          ${this.renderLocaleSelectHtml('locale-select-pause')}
          <button type="button" class="pura-btn pura-btn-primary" data-action="resume-game">${this.esc(
            this.i18n.t('pause.resume')
          )}</button>
          <button type="button" class="pura-btn pura-btn-secondary" data-action="toggle-mute">${this.esc(
            this.i18n.t(this.settings.audio.muted ? 'pause.unmute' : 'pause.mute')
          )}</button>
          <button type="button" class="pura-btn pura-btn-secondary" data-action="restart-round">${this.esc(
            this.i18n.t('pause.restart')
          )}</button>
          <button type="button" class="pura-btn pura-btn-ghost" data-action="exit-to-home">${this.esc(
            this.i18n.t('pause.exit')
          )}</button>
        </article>
      </div>
    `;
    this.bindCommonActions();
    this.root.querySelector('[data-action="resume-game"]')?.addEventListener('click', () => {
      this.sound.playCue('sfx.ui.confirm');
      this.currentScreen = 'screen.play';
      this.render();
      this.getHost()?.resume();
    });
    this.root.querySelector('[data-action="restart-round"]')?.addEventListener('click', () => {
      this.onStartRound(this.pendingOpenCourt);
    });
    this.root.querySelector('[data-action="exit-to-home"]')?.addEventListener('click', () => {
      this.sound.stopMusic();
      this.getHost()?.goHome();
      this.navigate('screen.home');
    });
    this.root.querySelector('[data-action="toggle-mute"]')?.addEventListener('click', () => {
      this.settings.audio.muted = !this.settings.audio.muted;
      this.sound.applySettings(this.settings.audio);
      void this.store.saveSettings(this.settings);
      this.renderPauseScreen();
    });
  }

  private renderResultsScreen(): void {
    const res = this.lastResult;
    if (!res) {
      this.navigate('screen.home');
      return;
    }

    const titleKey = res.terminalReason === 'time_up' ? 'results.titleTimeUp' : 'results.titleAuraEmpty';
    const learnedHtml =
      res.unlockedCaseIds.length === 0
        ? `<p class="pura-body-text">${this.esc(this.i18n.t('results.learnedEmpty'))}</p>`
        : res.unlockedCaseIds
            .slice(0, 6)
            .map((id) => {
              const c = this.catalog.getCaseById(id);
              if (!c) return '';
              return `
                <div class="pura-card">
                  <strong>${this.esc(this.i18n.t(c.nameKey))}</strong>
                  <p class="pura-body-text" style="font-size:0.84rem;">${this.esc(
                    this.i18n.t(c.explanationKey)
                  )}</p>
                </div>`;
            })
            .join('');

    this.root.innerHTML = `
      <section class="pura-screen" data-screen="screen.results">
        ${this.renderBrandHeader(false)}
        <article class="glass-panel-warm pura-card pura-stack">
          <div class="pura-badge-row">
            <h2 class="pura-h2">${this.esc(this.i18n.t(titleKey))}</h2>
            ${
              this.lastIsNewRecord
                ? `<span class="pura-badge pura-badge-safe">★ ${this.esc(
                    this.i18n.t('results.newRecord')
                  )}</span>`
                : ''
            }
          </div>
          <div class="pura-grid-2">
            <div class="pura-card">
              <div class="pura-hud-label">${this.esc(this.i18n.t('results.score'))}</div>
              <div class="pura-hud-value">${this.esc(this.i18n.formatNumber(res.score))}</div>
            </div>
            <div class="pura-card">
              <div class="pura-hud-label">${this.esc(this.i18n.t('results.bestScore'))}</div>
              <div class="pura-hud-value">${this.esc(this.i18n.formatNumber(this.bestScore))}</div>
            </div>
            <div class="pura-card">
              <div class="pura-hud-label">${this.esc(this.i18n.t('results.maxStreak'))}</div>
              <div class="pura-hud-value">${res.maxStreak}</div>
            </div>
            <div class="pura-card">
              <div class="pura-hud-label">${this.esc(this.i18n.t('results.correct'))}</div>
              <div class="pura-hud-value">${res.correctCount}</div>
            </div>
            <div class="pura-card">
              <div class="pura-hud-label">${this.esc(this.i18n.t('results.avoided'))}</div>
              <div class="pura-hud-value">${res.avoidedGlutenCount}</div>
            </div>
            <div class="pura-card">
              <div class="pura-hud-label">${this.esc(this.i18n.t('results.verifications'))}</div>
              <div class="pura-hud-value">${res.verificationsCorrect}</div>
            </div>
            <div class="pura-card">
              <div class="pura-hud-label">${this.esc(this.i18n.t('results.mistakes'))}</div>
              <div class="pura-hud-value">${res.mistakesCount}</div>
            </div>
          </div>
          <p class="pura-body-text" style="font-size:0.8rem;">${this.esc(
            this.i18n.t('results.disclaimer')
          )}</p>
        </article>

        <div class="pura-stack">
          <h3 class="pura-h2" style="font-size:1.05rem;">${this.esc(
            this.i18n.t('results.learnedTitle')
          )}</h3>
          ${learnedHtml}
        </div>

        <div class="pura-stack">
          <button type="button" class="pura-btn pura-btn-primary" data-action="play-now">${this.esc(
            this.i18n.t('results.playAgain')
          )}</button>
          <div class="pura-grid-2">
            <button type="button" class="pura-btn pura-btn-secondary" data-action="share-result">${this.esc(
              this.i18n.t('results.share')
            )}</button>
            <button type="button" class="pura-btn pura-btn-secondary" data-action="download-card">${this.esc(
              this.i18n.t('results.downloadCard')
            )}</button>
            <button type="button" class="pura-btn pura-btn-secondary" data-action="copy-summary">${this.esc(
              this.i18n.t('results.copySummary')
            )}</button>
            <button type="button" class="pura-btn pura-btn-secondary" data-action="nav-collection">${this.esc(
              this.i18n.t('results.viewCollection')
            )}</button>
          </div>
          <p id="results-share-status" class="pura-body-text" aria-live="polite"></p>
          <button type="button" class="pura-btn pura-btn-ghost" data-action="go-home">${this.esc(
            this.i18n.t('nav.home')
          )}</button>
        </div>
      </section>
    `;

    this.bindCommonActions();
    this.root.querySelector('[data-action="share-result"]')?.addEventListener('click', () => {
      void this.handleShareResult(res);
    });
    this.root.querySelector('[data-action="download-card"]')?.addEventListener('click', () => {
      this.downloadResultCardPng(res);
    });
    this.root.querySelector('[data-action="copy-summary"]')?.addEventListener('click', () => {
      void this.copyResultSummary(res);
    });
  }

  private renderLeaderboardScreen(): void {
    const rowsHtml =
      this.topRuns.length === 0
        ? `<p class="pura-body-text">${this.esc(this.i18n.t('leaderboard.empty'))}</p>`
        : `
      <table class="pura-table">
        <thead>
          <tr>
            <th>${this.esc(this.i18n.t('leaderboard.colRank'))}</th>
            <th>${this.esc(this.i18n.t('leaderboard.colAlias'))}</th>
            <th>${this.esc(this.i18n.t('leaderboard.colScore'))}</th>
            <th>${this.esc(this.i18n.t('leaderboard.colStreak'))}</th>
            <th>${this.esc(this.i18n.t('leaderboard.colReason'))}</th>
          </tr>
        </thead>
        <tbody>
          ${this.topRuns
            .map(
              (run, idx) => `
            <tr>
              <td>${idx + 1}</td>
              <td>${this.esc(run.alias || this.i18n.t('home.guestDefault'))}</td>
              <td><strong>${this.esc(this.i18n.formatNumber(run.score))}</strong></td>
              <td>${run.maxStreak}</td>
              <td>${this.esc(this.i18n.t(`leaderboard.reason.${run.terminalReason}`))}</td>
            </tr>`
            )
            .join('')}
        </tbody>
      </table>`;

    this.root.innerHTML = `
      <section class="pura-screen" data-screen="screen.leaderboard">
        ${this.renderBrandHeader(true)}
        <div class="pura-badge-row">
          <h2 class="pura-h2">${this.esc(this.i18n.t('leaderboard.title'))}</h2>
          <span class="pura-badge">${this.esc(this.i18n.t('leaderboard.localOnlyBadge'))}</span>
        </div>
        <article class="pura-card">${rowsHtml}</article>
        <p class="pura-body-text" style="font-size:0.84rem;">${this.esc(
          this.i18n.t('leaderboard.futureNotice')
        )}</p>
      </section>
    `;
    this.bindCommonActions();
  }

  private renderCollectionScreen(): void {
    const allCases = this.catalog.getAllCases();
    const filtered = allCases.filter((c) => {
      if (this.collectionFilter === 'all') return true;
      if (this.collectionFilter === 'unlocked') return this.unlockedCaseIds.has(c.id);
      return c.class === this.collectionFilter;
    });

    const filters: readonly { id: CollectionFilter; labelKey: string }[] = [
      { id: 'all', labelKey: 'collection.filter.all' },
      { id: 'safe_in_scenario', labelKey: 'collection.filter.safe' },
      { id: 'contains_gluten', labelKey: 'collection.filter.gluten' },
      { id: 'insufficient_info', labelKey: 'collection.filter.uncertain' },
      { id: 'unlocked', labelKey: 'collection.filter.unlocked' }
    ];

    this.root.innerHTML = `
      <section class="pura-screen" data-screen="screen.collection">
        ${this.renderBrandHeader(true)}
        <h2 class="pura-h2">${this.esc(this.i18n.t('collection.title'))}</h2>
        <p class="pura-body-text" style="font-size:0.86rem;">${this.esc(
          this.i18n.t('collection.subtitle')
        )}</p>
        <div class="pura-chip-row" role="group" aria-label="${this.esc(this.i18n.t('collection.title'))}">
          ${filters
            .map(
              (f) => `
            <button type="button" class="pura-chip" data-filter="${f.id}"
              aria-pressed="${this.collectionFilter === f.id ? 'true' : 'false'}">
              ${this.esc(this.i18n.t(f.labelKey))}
            </button>`
            )
            .join('')}
        </div>
        <p class="pura-body-text" aria-live="polite" style="font-weight:700;">
          ${this.esc(this.i18n.t('collection.countLabel', { count: filtered.length }))}
        </p>
        <div class="pura-stack">
          ${filtered
            .map((c) => {
              const badgeClass =
                c.class === 'safe_in_scenario'
                  ? 'pura-badge-safe'
                  : c.class === 'contains_gluten'
                    ? 'pura-badge-gluten'
                    : 'pura-badge-uncertain';
              const unlocked = this.unlockedCaseIds.has(c.id);
              return `
                <article class="pura-card pura-stack">
                  <div class="pura-badge-row">
                    <strong>${this.esc(this.i18n.t(c.nameKey))}</strong>
                    <span class="pura-badge ${badgeClass}">${this.esc(
                      this.i18n.t(
                        c.class === 'safe_in_scenario'
                          ? 'hud.clue.safe'
                          : c.class === 'contains_gluten'
                            ? 'hud.clue.gluten'
                            : 'hud.clue.uncertain'
                      )
                    )}</span>
                    <span class="pura-badge">${this.esc(
                      this.i18n.t(`collection.status.${c.status}`)
                    )}</span>
                    <span class="pura-badge">${this.esc(
                      this.i18n.t(unlocked ? 'collection.unlockedBadge' : 'collection.lockedBadge')
                    )}</span>
                  </div>
                  <p class="pura-body-text" style="font-size:0.85rem;">${this.esc(
                    this.i18n.t(c.explanationKey)
                  )}</p>
                  <p class="pura-body-text" style="font-size:0.78rem;color:var(--pura-ink-muted);">
                    ${this.esc(this.i18n.t('collection.sourceLabel'))}: ${this.esc(c.source)}
                  </p>
                </article>`;
            })
            .join('')}
        </div>
      </section>
    `;

    this.bindCommonActions();
    this.root.querySelectorAll<HTMLElement>('[data-filter]').forEach((chip) => {
      chip.addEventListener('click', () => {
        this.collectionFilter = chip.dataset.filter as CollectionFilter;
        this.renderCollectionScreen();
      });
    });
  }

  private renderSettingsScreen(): void {
    const pad = this.getHost()?.getGamepadSnapshot() ?? { connected: false, name: null };
    const padText = pad.connected
      ? this.i18n.t('settings.gamepadConnected', { name: pad.name ?? 'Gamepad' })
      : this.i18n.t('settings.gamepadNone');

    this.root.innerHTML = `
      <section class="pura-screen" data-screen="screen.settings">
        ${this.renderBrandHeader(true)}
        <h2 class="pura-h2">${this.esc(this.i18n.t('settings.title'))}</h2>

        <article class="pura-card pura-stack">
          ${this.renderLocaleSelectHtml('locale-select-settings')}
        </article>

        <article class="pura-card pura-stack">
          <strong>${this.esc(this.i18n.t('settings.audioTitle'))}</strong>
          <label class="pura-stack">
            <span>${this.esc(this.i18n.t('settings.masterVolume'))}: ${Math.round(
              this.settings.audio.master * 100
            )}%</span>
            <input id="vol-master" type="range" min="0" max="100" value="${Math.round(
              this.settings.audio.master * 100
            )}" />
          </label>
          <label class="pura-stack">
            <span>${this.esc(this.i18n.t('settings.sfxVolume'))}: ${Math.round(
              this.settings.audio.sfx * 100
            )}%</span>
            <input id="vol-sfx" type="range" min="0" max="100" value="${Math.round(
              this.settings.audio.sfx * 100
            )}" />
          </label>
          <label class="pura-stack">
            <span>${this.esc(this.i18n.t('settings.musicVolume'))}: ${Math.round(
              this.settings.audio.music * 100
            )}%</span>
            <input id="vol-music" type="range" min="0" max="100" value="${Math.round(
              this.settings.audio.music * 100
            )}" />
          </label>
          <label style="display:flex;align-items:center;gap:10px;min-height:44px;">
            <input id="chk-muted" type="checkbox" ${this.settings.audio.muted ? 'checked' : ''} />
            <span>${this.esc(this.i18n.t('settings.muted'))}</span>
          </label>
        </article>

        <article class="pura-card pura-stack">
          <strong>${this.esc(this.i18n.t('settings.accessibilityTitle'))}</strong>
          <label style="display:flex;align-items:center;gap:10px;min-height:44px;">
            <input id="chk-reduced-motion" type="checkbox" ${
              this.settings.reducedMotion ? 'checked' : ''
            } />
            <span>${this.esc(this.i18n.t('settings.reducedMotion'))}</span>
          </label>
          <label style="display:flex;align-items:center;gap:10px;min-height:44px;">
            <input id="chk-qa-mode" type="checkbox" ${
              this.settings.qaTriggersEnabled ? 'checked' : ''
            } />
            <span>${this.esc(this.i18n.t('settings.qaModeToggle'))}</span>
          </label>
          <p class="pura-body-text" style="font-size:0.84rem;">${this.esc(
            this.i18n.t('settings.controlsSummary')
          )}</p>
          <p class="pura-body-text" style="font-size:0.84rem;">${this.esc(padText)}</p>
        </article>

        <article class="pura-card pura-stack">
          <strong>${this.esc(this.i18n.t('settings.offlineTitle'))}</strong>
          <button type="button" class="pura-btn pura-btn-secondary" data-action="check-offline">
            ${this.esc(this.i18n.t('settings.checkOffline'))}
          </button>
          <p id="offline-check-status" class="pura-body-text" aria-live="polite">${this.esc(
            this.offlineStatusDetail
          )}</p>
        </article>

        <article class="pura-qr-box">
          <strong>${this.esc(this.i18n.t('settings.qrTitle'))}</strong>
          <canvas id="settings-qr-canvas" width="160" height="160" aria-label="QR"></canvas>
          <p class="pura-body-text" style="font-size:0.82rem;text-align:center;">${this.esc(
            this.i18n.t('settings.qrDescription')
          )}</p>
        </article>

        <button type="button" class="pura-btn pura-btn-ghost" data-action="reset-local-data">
          ${this.esc(this.i18n.t('settings.resetData'))}
        </button>
      </section>
    `;

    this.bindCommonActions();
    this.renderQrIntoCanvas('settings-qr-canvas');

    const syncAudio = () => {
      const m = Number((this.root.querySelector('#vol-master') as HTMLInputElement | null)?.value ?? 80) / 100;
      const s = Number((this.root.querySelector('#vol-sfx') as HTMLInputElement | null)?.value ?? 90) / 100;
      const mu = Number((this.root.querySelector('#vol-music') as HTMLInputElement | null)?.value ?? 40) / 100;
      const muted = Boolean((this.root.querySelector('#chk-muted') as HTMLInputElement | null)?.checked);
      this.settings.audio = { master: m, sfx: s, music: mu, muted };
      this.sound.applySettings(this.settings.audio);
      void this.store.saveSettings(this.settings);
    };

    ['#vol-master', '#vol-sfx', '#vol-music', '#chk-muted'].forEach((sel) => {
      this.root.querySelector(sel)?.addEventListener('change', syncAudio);
    });

    this.root.querySelector('#chk-reduced-motion')?.addEventListener('change', (e) => {
      const checked = (e.target as HTMLInputElement).checked;
      this.settings.reducedMotion = checked;
      this.onReducedMotionChanged(checked);
      void this.store.saveSettings(this.settings);
    });

    this.root.querySelector('#chk-qa-mode')?.addEventListener('change', (e) => {
      const checked = (e.target as HTMLInputElement).checked;
      this.settings.qaTriggersEnabled = checked;
      this.onQaModeChanged(checked);
      void this.store.saveSettings(this.settings);
    });

    this.root.querySelector('[data-action="check-offline"]')?.addEventListener('click', () => {
      void this.checkOfflineReadiness();
    });

    this.root.querySelector('[data-action="reset-local-data"]')?.addEventListener('click', () => {
      void this.handleResetLocalData();
    });
  }

  private requestStart(openCourt: boolean): void {
    this.pendingOpenCourt = isOpenCourtLook() || openCourt;
    this.sound.playCue('sfx.ui.confirm');
    if (!this.settings.tutorialCompleted) {
      this.navigate('screen.tutorial');
      return;
    }
    this.onStartRound(this.pendingOpenCourt);
  }

  private bindCommonActions(): void {
    this.root.querySelectorAll<HTMLSelectElement>('[data-action="change-locale"]').forEach((sel) => {
      sel.addEventListener('change', () => {
        const nextLocale = sel.value as LocaleCode;
        this.settings.locale = nextLocale;
        this.onLocaleChanged(nextLocale);
        void this.store.saveSettings(this.settings);
        this.render();
      });
    });

    this.root.querySelectorAll<HTMLElement>('[data-action]').forEach((el) => {
      const action = el.dataset.action;
      if (!action || action === 'change-locale') return;

      el.addEventListener('click', () => {
        this.sound.unlock();
        if (action === 'go-home') {
          this.sound.playCue('sfx.ui.confirm');
          this.navigate('screen.home');
        } else if (action === 'play-now') {
          this.requestStart(false);
        } else if (action === 'play-free') {
          this.requestStart(true);
        } else if (action === 'complete-tutorial') {
          this.sound.playCue('sfx.ui.confirm');
          this.settings.tutorialCompleted = true;
          void this.store.saveSettings(this.settings);
          this.onStartRound(this.pendingOpenCourt);
        } else if (action === 'nav-tutorial') {
          this.navigate('screen.tutorial');
        } else if (action === 'nav-leaderboard') {
          void this.refreshPersistenceCache().then(() => this.navigate('screen.leaderboard'));
        } else if (action === 'nav-collection') {
          void this.refreshPersistenceCache().then(() => this.navigate('screen.collection'));
        } else if (action === 'nav-profile') {
          this.navigate('screen.profile');
        } else if (action === 'nav-settings') {
          this.navigate('screen.settings');
        } else if (action === 'nav-kiosk') {
          this.navigate('screen.kiosk');
        } else if (action === 'pick-avatar') {
          const aliasInput = this.root.querySelector('#profile-alias-input') as HTMLInputElement | null;
          if (aliasInput) {
            this.profile.alias = aliasInput.value.slice(0, 20);
          }
          const av = el.dataset.avatar as AvatarStyleId;
          this.profile.avatarId = av;
          this.renderProfileScreen();
        } else if (action === 'save-profile') {
          const input = this.root.querySelector('#profile-alias-input') as HTMLInputElement | null;
          this.profile.alias = (input?.value ?? '').trim().slice(0, 20);
          void this.store.saveProfile(this.profile).then(() => {
            const msg = this.root.querySelector('#profile-saved-msg');
            if (msg) msg.textContent = this.i18n.t('profile.saved');
          });
        }
      });
    });
  }

  private async checkOfflineReadiness(): Promise<void> {
    const statusEl = this.root.querySelector('#offline-check-status');
    if (!('serviceWorker' in navigator)) {
      this.offlineStatusDetail = this.i18n.t('settings.offlineResultNotReady', {
        cached: 0,
        total: 0
      });
      if (statusEl) statusEl.textContent = this.offlineStatusDetail;
      return;
    }

    const reg = await navigator.serviceWorker.getRegistration();
    const worker = reg?.active ?? navigator.serviceWorker.controller;
    if (!worker) {
      this.offlineStatusDetail = this.i18n.t('settings.offlineResultNotReady', {
        cached: 0,
        total: 0
      });
      if (statusEl) statusEl.textContent = this.offlineStatusDetail;
      return;
    }

    const result = await new Promise<{ ready: boolean; cachedCount: number; totalCount: number }>(
      (resolve) => {
        const channel = new MessageChannel();
        const timer = window.setTimeout(
          () => resolve({ ready: false, cachedCount: 0, totalCount: 0 }),
          1500
        );
        channel.port1.onmessage = (evt) => {
          window.clearTimeout(timer);
          resolve(evt.data as { ready: boolean; cachedCount: number; totalCount: number });
        };
        worker.postMessage({ type: 'CHECK_OFFLINE_READY' }, [channel.port2]);
      }
    );

    this.offlineReadyBadge = result.ready;
    this.offlineStatusDetail = this.i18n.t(
      result.ready ? 'settings.offlineResultReady' : 'settings.offlineResultNotReady',
      { cached: result.cachedCount, total: result.totalCount }
    );
    if (statusEl) statusEl.textContent = this.offlineStatusDetail;
  }

  private renderQrIntoCanvas(canvasId: string): void {
    const canvas = this.root.querySelector(`#${canvasId}`) as HTMLCanvasElement | null;
    if (!canvas || typeof window === 'undefined') return;
    const localUrl = window.location.href.split('#')[0] ?? window.location.origin;
    void QRCode.toCanvas(canvas, localUrl, {
      width: 160,
      margin: 1,
      color: { dark: '#781808', light: '#FFFFFF' }
    }).catch(() => {
      // Canvas fallback ignored if blocked
    });
  }

  private async handleShareResult(res: RunResult): Promise<void> {
    const text = this.i18n.t('share.textTemplate', {
      score: res.score,
      streak: res.maxStreak
    });
    const statusEl = this.root.querySelector('#results-share-status');
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'PURA GAME E1',
          text
        });
        return;
      } catch {
        // User cancelled or share unsupported; fall back to copy
      }
    }
    await this.copyResultSummary(res);
    if (statusEl) statusEl.textContent = this.i18n.t('results.copied');
  }

  private async copyResultSummary(res: RunResult): Promise<void> {
    const text = this.i18n.t('share.textTemplate', {
      score: res.score,
      streak: res.maxStreak
    });
    const statusEl = this.root.querySelector('#results-share-status');
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(text);
        if (statusEl) statusEl.textContent = this.i18n.t('results.copied');
      } catch {
        // Ignore clipboard denial
      }
    }
  }

  private downloadResultCardPng(res: RunResult): void {
    const canvas = document.createElement('canvas');
    canvas.width = 540;
    canvas.height = 720;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#F8E8D8';
    ctx.fillRect(0, 0, 540, 720);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(28, 28, 484, 664);
    ctx.strokeStyle = '#781808';
    ctx.lineWidth = 4;
    ctx.strokeRect(28, 28, 484, 664);

    ctx.fillStyle = '#781808';
    ctx.font = 'bold 34px Georgia, serif';
    ctx.fillText('PURA GAME E1', 56, 94);

    const alias = this.profile.alias.trim() || this.i18n.t('home.guestDefault');
    ctx.fillStyle = '#080808';
    ctx.font = 'bold 24px sans-serif';
    ctx.fillText(alias, 56, 152);

    ctx.fillStyle = '#781808';
    ctx.font = 'bold 56px sans-serif';
    ctx.fillText(`${res.score}`, 56, 236);

    ctx.fillStyle = '#3F2922';
    ctx.font = '20px sans-serif';
    ctx.fillText(`${this.i18n.t('results.maxStreak')}: ${res.maxStreak}`, 56, 300);
    ctx.fillText(`${this.i18n.t('results.correct')}: ${res.correctCount}`, 56, 340);
    ctx.fillText(`${this.i18n.t('results.avoided')}: ${res.avoidedGlutenCount}`, 56, 380);
    ctx.fillText(`${this.i18n.t('results.verifications')}: ${res.verificationsCorrect}`, 56, 420);

    ctx.font = '15px sans-serif';
    ctx.fillText(this.i18n.t('results.disclaimer').slice(0, 56), 56, 620);

    const link = document.createElement('a');
    link.download = `pura-game-${res.score}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }

  private async handleResetLocalData(): Promise<void> {
    await this.store.resetAllLocalData();
    this.settings = await this.store.getSettings();
    this.profile = await this.store.getProfile();
    await this.refreshPersistenceCache();
    this.onLocaleChanged(this.settings.locale);
    this.onReducedMotionChanged(this.settings.reducedMotion);
    this.onQaModeChanged(this.settings.qaTriggersEnabled);
    this.renderSettingsScreen();
    const status = this.root.querySelector('#offline-check-status');
    if (status) status.textContent = this.i18n.t('settings.resetDone');
  }

  private bindMoveButton(selector: string, direction: 'left' | 'right'): void {
    const btn = this.root.querySelector<HTMLElement>(selector);
    if (!btn) return;
    if (this.getHost()?.isOpenCourt()) {
      const stopHold = () => {
        this.getHost()?.setHoldDirection(null);
      };
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.getHost()?.setHoldDirection(direction);
      });
      btn.addEventListener('pointerup', stopHold);
      btn.addEventListener('pointerleave', stopHold);
      btn.addEventListener('pointercancel', stopHold);
      btn.addEventListener('click', (e) => {
        if (e.detail === 0) {
          this.getHost()?.triggerMove(direction);
        }
      });
      return;
    }
    btn.addEventListener('click', () => {
      this.getHost()?.triggerMove(direction);
    });
  }

  private esc(text: string): string {
    return text
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }
}
