import Phaser from 'phaser';
import type {
  AssetManifestEntry,
  FallingItemState,
  FoodCase,
  GameEvent,
  GameState
} from '../../../../packages/shared/src/types.ts';
import type { I18nManager } from '../../../../packages/i18n/src/index.ts';
import type { AvatarStyleId } from '../storage/IndexedDbStore.ts';
import type { PerformanceScaler } from './PerformanceScaler.ts';
import { SLICE_01_CONFIG } from '../../../../packages/game-core/src/config.ts';
import { isOpenCourtLook, OPEN_COURT_ZOOM } from './look-mode.ts';

interface RenderedItemNode {
  container: Phaser.GameObjects.Container;
  badgeText: Phaser.GameObjects.Text;
  clueText: Phaser.GameObjects.Text;
}

export interface PlaySceneCallbacks {
  getState: () => Readonly<GameState>;
  getCaseById: (caseId: string) => FoodCase | null;
  onFixedTickStep: (deltaMs: number) => void;
  getAvatarStyle: () => AvatarStyleId;
}

/**
 * Phaser 3.90 PlayScene controller for the 540x960 3-lane arcade stage.
 * Uses pure vector fallbacks alongside manifest-loaded SVG/PNG assets.
 */
export class PlaySceneController {
  private scene: Phaser.Scene | null = null;
  private readonly manifestEntries: readonly AssetManifestEntry[];
  private readonly i18n: I18nManager;
  private readonly scaler: PerformanceScaler;
  private readonly callbacks: PlaySceneCallbacks;

  private avatarNode: Phaser.GameObjects.Container | null = null;
  private avatarSprite: Phaser.GameObjects.Image | null = null;
  private readonly itemNodes: Map<string, RenderedItemNode> = new Map();
  private countdownText: Phaser.GameObjects.Text | null = null;
  private slowMoOverlay: Phaser.GameObjects.Rectangle | null = null;
  private reducedMotion = false;
  private openCourt: boolean;
  private readonly loadedTextureKeys: Set<string> = new Set();
  private stageBackground: Phaser.GameObjects.Image | null = null;
  private stageFallback: Phaser.GameObjects.Rectangle | null = null;
  private goldRing: Phaser.GameObjects.Arc | null = null;
  private actionBubble: Phaser.GameObjects.Text | null = null;
  private renderedStage: 0 | 1 | 2 | 3 = 0;

  constructor(
    manifestEntries: readonly AssetManifestEntry[],
    i18n: I18nManager,
    scaler: PerformanceScaler,
    callbacks: PlaySceneCallbacks,
    openCourt = isOpenCourtLook()
  ) {
    this.manifestEntries = manifestEntries;
    this.i18n = i18n;
    this.scaler = scaler;
    this.callbacks = callbacks;
    this.openCourt = openCourt;
  }

  setReducedMotion(enabled: boolean): void {
    this.reducedMotion = enabled;
    this.scaler.setReducedMotion(enabled);
  }

  setOpenCourt(enabled: boolean): void {
    this.openCourt = enabled;
    this.renderedStage = 0;
    this.applyCourtCamera();
    this.goldRing?.setVisible(enabled);
    if (this.scene) {
      this.applyStageTexture(this.callbacks.getState().stage);
    }
  }

  showActionLine(text: string): void {
    if (!this.scene) return;
    const clean = text.replace(/\s+/g, ' ').trim();
    if (!clean) return;
    if (this.actionBubble) {
      this.actionBubble.destroy();
      this.actionBubble = null;
    }
    const state = this.callbacks.getState();
    const bubble = this.scene.add
      .text(state.playerX, SLICE_01_CONFIG.avatarY - 90, clean, {
        fontFamily: ACTION_FONT,
        fontSize: '15px',
        color: '#080808',
        backgroundColor: '#FFFFFF',
        padding: { x: 8, y: 6 },
        wordWrap: { width: 220 },
        align: 'center'
      })
      .setOrigin(0.5, 1)
      .setDepth(32);
    this.actionBubble = bubble;
    this.scene.time.delayedCall(2600, () => {
      if (this.actionBubble === bubble) {
        bubble.destroy();
        this.actionBubble = null;
      }
    });
  }

  attachScene(scene: Phaser.Scene): void {
    this.scene = scene;
  }

  buildPhaserSceneConfig(): Phaser.Types.Scenes.SettingsConfig &
    Phaser.Types.Scenes.CreateSceneFromObjectConfig {
    return buildSceneConfigFor(this);
  }

  handleGameEvents(events: readonly GameEvent[]): void {
    if (!this.scene) return;
    const state = this.callbacks.getState();

    for (const evt of events) {
      if (evt.type === 'ITEM_COLLECTED' && evt.payload.uncertain !== true) {
        const pts = Number(evt.payload.points ?? 0);
        this.spawnFloatingFeedback(state.playerX, 720, `+${pts}`, '#0D5332');
        this.spawnBurst(state.playerX, 752, 0x146c43);
      } else if (evt.type === 'ITEM_AVOIDED_ACTIVE') {
        const pts = Number(evt.payload.points ?? 25);
        this.spawnFloatingFeedback(state.playerX, 720, `+${pts}`, '#146C43');
      } else if (evt.type === 'ITEM_GLUTEN_HIT') {
        this.spawnFloatingFeedback(state.playerX, 720, '-200 / -20 Aura', '#A61B1B');
        this.spawnBurst(state.playerX, 752, 0xa61b1b);
      } else if (evt.type === 'DIEGO_RESCUE_COMPLETED') {
        this.spawnFloatingFeedback(state.playerX, 708, '+25 Aura!', '#0D5332');
      } else if (evt.type === 'EMMA_MIRACLE_STARTED' || evt.type === 'EMMA_MIRACLE_COLLECTED') {
        this.spawnBurst(state.playerX, 724, 0xd4af37);
      }
    }
  }

  private handlePreload(scene: Phaser.Scene): void {
    scene.load.on('filecomplete', (key: string) => {
      this.loadedTextureKeys.add(key);
    });
    scene.load.on('loaderror', () => {
      // Fallback textures generated in create() guarantee rendering continues cleanly
    });

    for (const entry of this.manifestEntries) {
      if (entry.type === 'audio') continue;
      const url = `./${entry.path.replace(/^\.\//, '')}`;
      if (entry.mime.includes('svg') || url.endsWith('.svg')) {
        const svgSize =
          entry.type === 'background' ? { width: 540, height: 960 } : { width: 96, height: 96 };
        scene.load.svg(entry.id, url, svgSize);
      } else if (url.endsWith('.png') || url.endsWith('.webp')) {
        scene.load.image(entry.id, url);
      }
    }
  }

  private handleCreate(scene: Phaser.Scene): void {
    this.createFallbackTextures(scene);

    const view = this.stageViewSize();
    this.stageFallback = scene.add.rectangle(270, 480, view.w, view.h, 0xf8e8d8).setDepth(0);
    this.applyCourtCamera();
    this.applyStageTexture(1);

    // Slow-motion tint overlay
    this.slowMoOverlay = scene.add
      .rectangle(270, 480, 540, 960, 0x146c43, 0.08)
      .setDepth(5)
      .setVisible(false);

    // Same Y the simulator uses for the hit, so the sprite and the collision match.
    this.avatarNode = scene.add.container(270, SLICE_01_CONFIG.avatarY).setDepth(15);
    const avatarTexture = this.resolveAvatarTextureKey(this.callbacks.getAvatarStyle());
    this.avatarSprite = scene.add.image(0, 0, avatarTexture).setDisplaySize(76, 76);
    const baseRing = scene.add.ellipse(0, 32, 68, 18, 0x781808, 0.22);
    this.goldRing = scene.add.circle(0, 6, 70).setStrokeStyle(4, 0xe8c872, 0.95);
    this.goldRing.setVisible(this.openCourt);
    this.avatarNode.add([this.goldRing, baseRing, this.avatarSprite]);

    // Countdown overlay
    this.countdownText = scene.add
      .text(270, 440, '', {
        fontFamily: 'Bodoni Moda, Georgia, serif',
        fontSize: '72px',
        fontStyle: 'bold',
        color: '#781808',
        stroke: '#FFFFFF',
        strokeThickness: 8
      })
      .setOrigin(0.5)
      .setDepth(30)
      .setVisible(false);
  }

  private stageViewSize(): { w: number; h: number } {
    if (!this.openCourt) {
      return { w: SLICE_01_CONFIG.worldWidth, h: SLICE_01_CONFIG.worldHeight };
    }
    return {
      w: SLICE_01_CONFIG.worldWidth / OPEN_COURT_ZOOM,
      h: SLICE_01_CONFIG.worldHeight / OPEN_COURT_ZOOM
    };
  }

  private applyCourtCamera(): void {
    if (!this.scene) return;
    const cam = this.scene.cameras.main;
    cam.setZoom(this.openCourt ? OPEN_COURT_ZOOM : 1);
    cam.centerOn(SLICE_01_CONFIG.worldWidth / 2, SLICE_01_CONFIG.worldHeight / 2);
  }

  private stageBackgroundId(stage: 1 | 2 | 3): string {
    if (stage === 2) return 'background.pura.service';
    if (stage === 3) return 'background.pura.close';
    return 'background.pura.main';
  }

  private applyStageTexture(stage: 1 | 2 | 3): void {
    if (!this.scene) return;
    const id = this.stageBackgroundId(stage);
    const ready = this.loadedTextureKeys.has(id) && this.scene.textures.exists(id);
    if (ready) {
      if (!this.stageBackground) {
        this.stageBackground = this.scene.add.image(270, 480, id).setDepth(0);
      } else if (this.stageBackground.texture.key !== id) {
        this.stageBackground.setTexture(id);
      }
      this.stageBackground.setVisible(true);
    } else {
      this.stageBackground?.setVisible(false);
    }
    const view = this.stageViewSize();
    this.stageFallback?.setSize(view.w, view.h);
    this.stageBackground?.setDisplaySize(view.w, view.h);
    this.renderedStage = stage;
  }

  private handleUpdate(deltaMs: number): void {
    this.scaler.recordFrame(performance.now());
    this.callbacks.onFixedTickStep(deltaMs);
    this.syncRenderState();
  }

  private syncRenderState(): void {
    if (!this.scene) return;
    const state = this.callbacks.getState();
    if (state.stage !== this.renderedStage) {
      this.applyStageTexture(state.stage);
    }
    if (this.actionBubble) {
      this.actionBubble.setPosition(state.playerX, SLICE_01_CONFIG.avatarY - 90);
    }

    // Update avatar texture & smooth X interpolation
    if (this.avatarNode && this.avatarSprite) {
      const targetTexture = this.resolveAvatarTextureKey(this.callbacks.getAvatarStyle());
      if (this.avatarSprite.texture.key !== targetTexture) {
        this.avatarSprite.setTexture(targetTexture).setDisplaySize(76, 76);
      }
      if (this.reducedMotion || this.openCourt) {
        this.avatarNode.x = state.playerX;
      } else {
        this.avatarNode.x = Phaser.Math.Linear(this.avatarNode.x, state.playerX, 0.38);
      }
    }

    // Slow-mo overlay
    if (this.slowMoOverlay) {
      this.slowMoOverlay.setVisible(
        state.phase === 'RUNNING' && state.eventFlags.powerRemainingTicks > 0
      );
    }

    // Countdown text
    if (this.countdownText) {
      if (state.phase === 'COUNTDOWN') {
        const secs = Math.max(1, Math.ceil(state.countdownTicksRemaining / 60));
        this.countdownText.setText(String(secs)).setVisible(true);
      } else {
        this.countdownText.setVisible(false);
      }
    }

    const activeIds = new Set<string>();
    const playVisible =
      state.phase === 'RUNNING' || state.phase === 'PAUSED' || state.phase === 'VERIFYING';
    for (const item of state.items) {
      if (item.resolved) continue;
      activeIds.add(item.itemId);
      let node = this.itemNodes.get(item.itemId);
      if (!node) {
        node = this.createItemNode(this.scene, item, state.stage);
        this.itemNodes.set(item.itemId, node);
      }
      node.container.setPosition(item.x, item.y);
      node.container.setVisible(playVisible);
    }

    for (const [itemId, node] of this.itemNodes.entries()) {
      if (!activeIds.has(itemId)) {
        node.container.destroy(true);
        this.itemNodes.delete(itemId);
      }
    }
  }

  private createItemNode(
    scene: Phaser.Scene,
    item: FallingItemState,
    stage: 1 | 2 | 3
  ): RenderedItemNode {
    const container = scene.add.container(item.x, item.y).setDepth(12);

    const textureKey = this.resolveFoodTextureKey(item);
    const sprite = scene.add.image(0, -6, textureKey).setDisplaySize(58, 58);

    // Non-color-only badge (shape + symbol)
    let symbol = '✓';
    let badgeBgColor = 0x146c43;
    let clueLabel = this.i18n.t('hud.clue.safe');

    if (item.specialTag === 'emma_gold_basket' || item.specialTag === 'diego_rescue_dish') {
      symbol = '★';
      badgeBgColor = 0x781808;
      clueLabel = item.specialTag === 'emma_gold_basket' ? '+500' : '+25 Aura';
    } else if (item.foodClass === 'contains_gluten') {
      symbol = '✕';
      badgeBgColor = 0xa61b1b;
      clueLabel = this.i18n.t('hud.clue.gluten');
    } else if (item.foodClass === 'insufficient_info') {
      symbol = '?';
      badgeBgColor = 0x9e5a00;
      clueLabel = this.i18n.t('hud.clue.uncertain');
    }

    // In Stage 3, hide direct verdict badge and show the case short name clue instead
    if (stage === 3 && item.specialTag === 'none') {
      const foodCase = this.callbacks.getCaseById(item.caseId);
      if (foodCase) {
        const localizedName = this.i18n.t(foodCase.nameKey);
        if (!localizedName.startsWith('[missing:')) {
          clueLabel = localizedName.slice(0, 16);
        }
      }
      symbol = '•';
      badgeBgColor = 0x5e1306;
    }

    const badgeCircle = scene.add.circle(24, -28, 12, badgeBgColor).setStrokeStyle(2, 0xffffff);
    const badgeText = scene.add
      .text(24, -28, symbol, {
        fontFamily: 'Figtree, sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#FFFFFF'
      })
      .setOrigin(0.5);

    const clueText = scene.add
      .text(0, 32, clueLabel, {
        fontFamily: 'Figtree, sans-serif',
        fontSize: '12px',
        fontStyle: 'bold',
        color: '#080808',
        backgroundColor: '#FFFFFF',
        padding: { x: 6, y: 2 }
      })
      .setOrigin(0.5);

    container.add([sprite, badgeCircle, badgeText, clueText]);
    return { container, badgeText, clueText };
  }

  private resolveFoodTextureKey(item: FallingItemState): string {
    if (this.loadedTextureKeys.has(item.imageAssetId) && this.scene?.textures.exists(item.imageAssetId)) {
      return item.imageAssetId;
    }
    if (item.specialTag === 'emma_gold_basket' || item.specialTag === 'diego_rescue_dish') {
      return 'food_bonus_fallback';
    }
    if (item.foodClass === 'contains_gluten') return 'food_gluten_fallback';
    if (item.foodClass === 'insufficient_info') return 'food_uncertain_fallback';
    return 'food_safe_fallback';
  }

  private resolveAvatarTextureKey(style: AvatarStyleId): string {
    const candidateMap: Record<AvatarStyleId, string> = {
      base: 'avatar.01.idle',
      martin: 'character.martin.idle',
      caroina: 'character.caroina.call',
      diego: 'character.diego.throw'
    };
    const key = candidateMap[style];
    if (this.loadedTextureKeys.has(key) && this.scene?.textures.exists(key)) {
      return key;
    }
    return 'avatar_fallback';
  }

  private spawnFloatingFeedback(x: number, y: number, label: string, color: string): void {
    if (!this.scene) return;
    const text = this.scene.add
      .text(x, y, label, {
        fontFamily: 'Figtree, sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color,
        stroke: '#FFFFFF',
        strokeThickness: 4
      })
      .setOrigin(0.5)
      .setDepth(28);

    if (this.reducedMotion) {
      this.scene.time.delayedCall(550, () => text.destroy());
      return;
    }

    this.scene.tweens.add({
      targets: text,
      y: y - 48,
      alpha: 0,
      duration: 650,
      ease: 'Cubic.easeOut',
      onComplete: () => text.destroy()
    });
  }

  private spawnBurst(x: number, y: number, color: number): void {
    if (!this.scene || this.reducedMotion) return;
    const count = this.scaler.getMaxParticles();
    if (count <= 0) return;

    for (let i = 0; i < count; i += 1) {
      const dot = this.scene.add.circle(x, y, 4, color).setDepth(26);
      const angle = (Math.PI * 2 * i) / count;
      const dist = 28 + (i % 3) * 14;
      this.scene.tweens.add({
        targets: dot,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist,
        alpha: 0,
        scale: 0.3,
        duration: 420,
        onComplete: () => dot.destroy()
      });
    }
  }

  private createFallbackTextures(scene: Phaser.Scene): void {
    const ensureCirclePlate = (key: string, fill: number, rim: number) => {
      if (scene.textures.exists(key)) return;
      const g = scene.add.graphics();
      g.fillStyle(rim, 1);
      g.fillCircle(32, 32, 30);
      g.fillStyle(fill, 1);
      g.fillCircle(32, 32, 24);
      g.generateTexture(key, 64, 64);
      g.destroy();
    };

    ensureCirclePlate('food_safe_fallback', 0xe6f4ec, 0x146c43);
    ensureCirclePlate('food_gluten_fallback', 0xfce8e8, 0xa61b1b);
    ensureCirclePlate('food_uncertain_fallback', 0xfff3dc, 0x9e5a00);
    ensureCirclePlate('food_bonus_fallback', 0xf8e8d8, 0x781808);
    ensureCirclePlate('avatar_fallback', 0x781808, 0xe8e898);
    ensureCirclePlate('char_martin', 0xf8e8d8, 0x781808);
    ensureCirclePlate('char_caroina', 0x781808, 0xffffff);
    ensureCirclePlate('char_diego', 0x146c43, 0xf8e8d8);
    ensureCirclePlate('char_emma', 0xe8e898, 0x781808);
    ensureCirclePlate('char_delivery_d', 0x9e5a00, 0xffffff);
  }
}

const ACTION_FONT =
  "'Figtree', 'Noto Sans', 'Noto Sans CJK SC', 'PingFang SC', 'Microsoft YaHei', system-ui, sans-serif";

function buildSceneConfigFor(
  controller: PlaySceneController
): Phaser.Types.Scenes.SettingsConfig & Phaser.Types.Scenes.CreateSceneFromObjectConfig {
  return {
    key: 'PlayScene',
    preload: function (this: Phaser.Scene) {
      controller.attachScene(this);
      (controller as unknown as { handlePreload(s: Phaser.Scene): void }).handlePreload(this);
    },
    create: function (this: Phaser.Scene) {
      controller.attachScene(this);
      (controller as unknown as { handleCreate(s: Phaser.Scene): void }).handleCreate(this);
    },
    update: function (this: Phaser.Scene, _time: number, delta: number) {
      (controller as unknown as { handleUpdate(d: number): void }).handleUpdate(delta);
    }
  };
}
