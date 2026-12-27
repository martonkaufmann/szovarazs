import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import {
  EARTH_INTRO_KEY,
  EARTH_LAYER_BY_ID,
  EARTH_LAYERS,
  earthFactKey,
  type EarthLayerId,
} from "../../data/earthLayers.ts";
import { computeEarthLayout, LAYER_HIGHLIGHT_SPAN, layerAtRadiusRatio, type EarthLayoutResult } from "../../logic/earthLayout.ts";
import { addCard, addIconButton, drawCard, hotspot, setPageBackdrop, txt } from "../ui.ts";
import { upperWord } from "../../logic/textDisplay.ts";
import { riseUpToMap } from "../earthDiveTransition.ts";
import { CROSS_DISK_FRAC, CROSS_TEX_SIZE, drawEarthCrossSection, drawMiniLayerBadge } from "../earthCrossSectionArt.ts";

let introShownThisSession = false;

const CROSS_TEX_KEY = "earthLayers:crossSectionTex";
const BADGE_TEX_KEY = "earthLayers:cardBadgeTex";

interface EarthLayersSceneData {
  revealUi?: boolean;
}

interface ButtonParts {
  container: Phaser.GameObjects.Container;
  bg: Phaser.GameObjects.Graphics;
  swatch: Phaser.GameObjects.Graphics;
  nameTxt: Phaser.GameObjects.Text;
  depthTxt: Phaser.GameObjects.Text;
}

const DEFAULT_PROMPT = "Koppints egy rétegre a Föld metszetén vagy a jobb oldali gombokon — mesélünk róla!";

/** Earth's layers explorer: interactive cutaway Earth + 6 tappable zones, 3 current spoken facts each. */
export class EarthLayersScene extends Phaser.Scene {
  private selectedId: EarthLayerId | null = null;
  private factIndex = 0;
  private layoutResult!: EarthLayoutResult;

  private bgImg!: Phaser.GameObjects.Image;
  private crossImg!: Phaser.GameObjects.Image;
  private highlightG!: Phaser.GameObjects.Graphics;
  private globeZone!: Phaser.GameObjects.Zone;
  private embers: Array<{ img: Phaser.GameObjects.Image; ux: number; uy: number }> = [];

  private buttonParts: ButtonParts[] = [];
  private backBtn!: Phaser.GameObjects.Container;
  private hdrLeft!: Phaser.GameObjects.Text;
  private hdrRight!: Phaser.GameObjects.Text;

  private cardHandle!: { container: Phaser.GameObjects.Container; g: Phaser.GameObjects.Graphics };
  private cardW = 0;
  private cardH = 0;
  private cardAlpha = 1;
  private previewImg!: Phaser.GameObjects.Image;
  private nameText!: Phaser.GameObjects.Text;
  private kindText!: Phaser.GameObjects.Text;
  private factText!: Phaser.GameObjects.Text;
  private countText!: Phaser.GameObjects.Text;
  private replayBtn!: Phaser.GameObjects.Container;
  private nextBtn!: Phaser.GameObjects.Container;

  private cancelAmbientIntro: (() => void) | null = null;
  private dataIn: EarthLayersSceneData = {};
  private uiRevealTargets: Phaser.GameObjects.GameObject[] = [];
  private readonly handleScaleResize = (): void => {
    if (!this.scene.isActive()) return;
    this.layoutEarth();
  };

  constructor() {
    super({ key: "EarthLayers" });
  }

  init(data: EarthLayersSceneData = {}): void {
    this.dataIn = data;
    this.selectedId = null;
    this.factIndex = 0;
    this.buttonParts = [];
    this.embers = [];
    this.cardW = 0;
    this.cardH = 0;
    this.cardAlpha = 1;
    this.uiRevealTargets = [];
  }

  private ensureTextures(): void {
    if (!this.textures.exists(CROSS_TEX_KEY)) {
      const tex = this.textures.createCanvas(CROSS_TEX_KEY, CROSS_TEX_SIZE, CROSS_TEX_SIZE);
      if (tex) {
        drawEarthCrossSection(tex.getContext(), CROSS_TEX_SIZE / 2, CROSS_TEX_SIZE / 2, CROSS_TEX_SIZE * CROSS_DISK_FRAC);
        tex.refresh();
      }
    }
    if (!this.textures.exists(BADGE_TEX_KEY)) {
      const b = this.textures.createCanvas(BADGE_TEX_KEY, 160, 160);
      if (b) {
        drawMiniLayerBadge(b.getContext(), 80, 80, 72, null);
        b.refresh();
      }
    }
  }

  create(): void {
    this.selectedId = null;
    this.factIndex = 0;
    gameState.sceneContext = { key: "EarthLayers", data: {} };
    setPageBackdrop("#2A1830", "#4A1D22", "earth_layers");
    gameState.audio.setMusic(null);

    // Full-viewport scaling like Map & SolarSystem (fills whole screen, no FIT letterbox).
    this.scale.scaleMode = Phaser.Scale.EXPAND;
    this.scale.displaySize.setAspectMode(Phaser.Scale.NONE);
    this.scale.setGameSize(1280, 720);
    this.cameras.main.setSize(this.scale.width, this.scale.height);

    this.ensureTextures();

    this.bgImg = this.add.image(640, 360, "bg:earth_layers").setDepth(-30);

    // Gentle rising warm embers in the background (pure decorative, behind everything).
    const emberSpots: Array<[number, number]> = [
      [0.08, 0.78], [0.18, 0.35], [0.28, 0.85], [0.44, 0.62], [0.52, 0.24],
      [0.62, 0.82], [0.72, 0.4], [0.86, 0.7], [0.94, 0.28], [0.36, 0.42],
    ];
    for (const [ux, uy] of emberSpots) {
      const e = this.add.image(ux * 1280, uy * 720, "fx:dot").setScale(0.22).setTint(0xffb347).setAlpha(0.35).setDepth(-20);
      this.tweens.add({ targets: e, alpha: 0.65, duration: 1800 + ux * 900, yoyo: true, repeat: -1, ease: "Sine.InOut" });
      this.embers.push({ img: e, ux, uy });
    }

    this.crossImg = this.add.image(360, 320, CROSS_TEX_KEY).setDepth(1);
    this.highlightG = this.add.graphics().setDepth(3).setVisible(false);
    this.tweens.add({ targets: this.highlightG, alpha: 0.85, duration: 800, yoyo: true, repeat: -1, ease: "Sine.InOut" });

    // One interactive cross-section zone; tap radius determines which layer was tapped.
    this.globeZone = this.add.zone(360, 320, 400, 400).setDepth(14).setInteractive({ cursor: "pointer" });
    this.globeZone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, (pointer: Phaser.Input.Pointer) => {
      const g = this.layoutResult.globe;
      const ratio = Math.hypot(pointer.worldX - g.cx, pointer.worldY - g.cy) / g.r;
      this.selectLayer(layerAtRadiusRatio(ratio));
    });

    // Build the 6 layer selector rows once (redrawn/positioned in layoutEarth).
    for (const layer of EARTH_LAYERS) {
      const c = this.add.container(0, 0).setDepth(25);
      const bg = this.add.graphics();
      const swatch = this.add.graphics();
      const nameTxt = txt(this, 0, 0, upperWord(layer.nameHu), 19, "#FFF8E8", { originX: 0 }).setDepth(26);
      const depthTxt = txt(this, 0, 0, layer.depthBadge, 14, "#FFD9B0", { originX: 0 }).setDepth(26);
      c.add([bg, swatch, nameTxt, depthTxt]);
      c.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.selectLayer(layer.id));
      this.buttonParts.push({ container: c, bg, swatch, nameTxt, depthTxt });
      this.uiRevealTargets.push(c);
    }

    // Top header & back button.
    this.backBtn = addIconButton(this, {
      x: 56,
      y: 46,
      icon: "back_map",
      size: 78,
      depth: 45,
      hotspot: "earth-back",
      onClick: () => this.goBack(),
    });
    this.hdrLeft = txt(this, 114, 46, "A FÖLD RÉTEGEI", 28, "#FFF3C4", { originX: 0 }).setDepth(44);
    this.hdrRight = txt(this, 1240, 46, "Koppints egy rétegre!", 20, "#FFD9B0", { originX: 1 }).setDepth(44);

    this.cardHandle = addCard(this, 640, 630, 1220, 140, {
      radius: 32,
      fill: 0xfffdf8,
      stroke: 0xffb02e,
      strokeWidth: 4,
      shadow: true,
    }, 40);

    this.previewImg = this.add.image(0, 0, BADGE_TEX_KEY).setDisplaySize(108, 108).setDepth(42);
    this.nameText = txt(this, 0, 0, "A FÖLD RÉTEGEI", 28, "#3D2C20", { originX: 0, wrapWidth: 250 }).setDepth(42);
    this.kindText = txt(this, 0, 0, "rétegek a felszíntől a középpontig", 19, "#7B6858", { originX: 0 }).setDepth(42);
    this.countText = txt(this, 0, 0, "", 18, "#B0751E", { originX: 0 }).setDepth(42);
    this.factText = txt(this, 0, 0, DEFAULT_PROMPT, 23, "#3D2C20", { originX: 0, wrapWidth: 600 }).setDepth(42);

    this.buildActionButtons();
    this.setActionButtonsEnabled(false);
    this.uiRevealTargets.push(
      this.cardHandle.container,
      this.previewImg,
      this.nameText,
      this.kindText,
      this.factText,
      this.countText,
      this.backBtn,
      this.hdrLeft,
      this.hdrRight,
    );
    this.uiRevealTargets = [...new Set(this.uiRevealTargets)];

    this.layoutEarth();

    if (this.dataIn.revealUi) {
      this.cardAlpha = 0;
      for (const obj of this.uiRevealTargets) {
        (obj as Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Alpha).setAlpha(0);
      }
      this.tweens.add({
        targets: this.uiRevealTargets,
        alpha: 1,
        duration: 420,
        delay: 60,
        ease: "Sine.Out",
        onUpdate: () => {
          this.cardAlpha = this.cardHandle.container.alpha;
        },
      });
    }

    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleScaleResize);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.handleScaleResize);
      this.restoreFixedViewport();
      this.cancelAmbientIntro?.();
      this.cancelAmbientIntro = null;
      gameState.clearHotspots("EarthLayers");
      gameState.audio.stopVoice(25);
    });

    // Ambient welcome on first entry per session; yields to any user tap.
    if (!introShownThisSession) {
      introShownThisSession = true;
      let introTimer: Phaser.Time.TimerEvent | null = this.time.delayedCall(600, () => {
        introTimer = null;
        if (this.scene.isActive()) void gameState.audio.playVoice(EARTH_INTRO_KEY, { interrupt: false });
      });
      const cancelIntro = (): void => {
        introTimer?.remove(false);
        introTimer = null;
      };
      this.input.once(Phaser.Input.Events.POINTER_DOWN, cancelIntro);
      this.cancelAmbientIntro = cancelIntro;
    }
  }

  private restoreFixedViewport(): void {
    this.scale.scaleMode = Phaser.Scale.FIT;
    this.scale.displaySize.setAspectMode(Phaser.Scale.FIT);
    this.scale.setGameSize(1280, 720);
  }

  private layoutEarth(): void {
    const W = this.scale.width, H = this.scale.height;
    this.cameras.main.setSize(W, H);
    const layout = computeEarthLayout(W, H);
    this.layoutResult = layout;

    const cover = Math.max(W / 1280, H / 720);
    this.bgImg.setPosition(W / 2, H / 2).setDisplaySize(1280 * cover, 720 * cover);
    for (const e of this.embers) e.img.setPosition(e.ux * W, e.uy * H);

    // Cross-section texture scaled so its disk radius (CROSS_DISK_FRAC of image size) equals globe.r.
    const disp = layout.globe.r / CROSS_DISK_FRAC;
    this.crossImg.setPosition(layout.globe.cx, layout.globe.cy).setDisplaySize(disp, disp);
    this.globeZone.setPosition(layout.globe.cx, layout.globe.cy);
    this.globeZone.setInteractive(new Phaser.Geom.Circle(0, 0, layout.globe.r), Phaser.Geom.Circle.Contains);

    // Layer selector rows.
    for (let i = 0; i < this.buttonParts.length; i += 1) {
      const parts = this.buttonParts[i]!;
      const b = layout.buttons[i]!;
      const selected = this.selectedId === b.id;
      parts.container.setPosition(b.x, b.y);
      parts.container.setInteractive(
        new Phaser.Geom.Rectangle(-b.w / 2, -b.h / 2, b.w, b.h),
        Phaser.Geom.Rectangle.Contains,
      );
      if (parts.container.input) parts.container.input.cursor = "pointer";

      parts.bg.clear();
      parts.bg.fillStyle(selected ? 0x4a2d3f : 0x2a1d33, 0.94);
      parts.bg.fillRoundedRect(-b.w / 2, -b.h / 2, b.w, b.h, 18);
      parts.bg.lineStyle(selected ? 4 : 2, selected ? 0xffd23f : 0x8c5a3c, 1);
      parts.bg.strokeRoundedRect(-b.w / 2, -b.h / 2, b.w, b.h, 18);

      const swX = b.swatchX - b.x;
      parts.swatch.clear();
      parts.swatch.fillStyle(layerSwatch(b.id), 1);
      parts.swatch.fillCircle(swX, 0, Math.min(19, b.h * 0.3));
      parts.swatch.lineStyle(2.5, 0x3d2c20, 1);
      parts.swatch.strokeCircle(swX, 0, Math.min(19, b.h * 0.3));

      parts.nameTxt.setPosition(b.textX - b.x, b.nameY - b.y).setFontSize(b.h < 62 ? 17 : 19);
      parts.depthTxt.setPosition(b.textX - b.x, b.depthY - b.y).setFontSize(b.h < 62 ? 12 : 14);

      hotspot(this, { id: `earth-layer:${b.id}`, x: b.x, y: b.y, r: b.hotspotR, meta: { layerId: b.id } });
    }

    // Header.
    this.backBtn.setPosition(56, 46);
    this.hdrLeft.setPosition(114, 46);
    this.hdrRight.setPosition(W - 32, 46);
    gameState.updateHotspot("earth-back", { x: 56, y: 46 });

    // Card — keep the SAME container instance so active reveal tweens never lose track of it.
    const c = layout.card;
    const cardOpts = { radius: 32, fill: 0xfffdf8, stroke: 0xffb02e, strokeWidth: 4, shadow: true };
    this.cardHandle.container.setPosition(c.x, c.y);
    if (c.w !== this.cardW || c.h !== this.cardH) {
      this.cardW = c.w;
      this.cardH = c.h;
      this.cardHandle.g.clear();
      drawCard(this.cardHandle.g, c.w, c.h, cardOpts);
    }

    this.previewImg.setPosition(c.previewX, c.y).setDisplaySize(c.h - 32, c.h - 32);
    this.nameText.setPosition(c.textX, c.y - 28).setWordWrapWidth(c.leftColW);
    this.kindText.setPosition(c.textX, c.y + 12).setWordWrapWidth(c.leftColW);
    this.countText.setPosition(c.textX, c.y + 42);
    this.factText.setPosition(c.factX, c.y).setWordWrapWidth(c.factWrapW);

    this.replayBtn.setPosition(c.replayX, c.y);
    this.nextBtn.setPosition(c.nextX, c.y);
    this.setActionButtonsEnabled(this.selectedId !== null);
    this.drawHighlight();
    this.syncSnapshot();
  }

  private drawHighlight(): void {
    this.highlightG.clear();
    if (!this.selectedId) {
      this.highlightG.setVisible(false);
      return;
    }
    const g = this.layoutResult.globe;
    const [f0, f1] = LAYER_HIGHLIGHT_SPAN[this.selectedId];
    const innerR = g.r * f0;
    const outerR = g.r * f1;

    // Glowing bright gold rings around selected band (stroke only — never washes out layer fill colors).
    const drawGoldRing = (radius: number): void => {
      this.highlightG.lineStyle(15, 0xffd23f, 0.22);
      this.highlightG.strokeCircle(g.cx, g.cy, radius);
      this.highlightG.lineStyle(6, 0xffd23f, 1);
      this.highlightG.strokeCircle(g.cx, g.cy, radius);
      this.highlightG.lineStyle(2, 0xfff6c8, 0.9);
      this.highlightG.strokeCircle(g.cx, g.cy, radius);
    };
    drawGoldRing(outerR);
    if (innerR > 3) drawGoldRing(innerR);
    this.highlightG.setVisible(true);
  }

  private updateBadgeTexture(): void {
    if (!this.textures.exists(BADGE_TEX_KEY)) return;
    const b = this.textures.get(BADGE_TEX_KEY) as Phaser.Textures.CanvasTexture;
    drawMiniLayerBadge(b.getContext(), 80, 80, 72, this.selectedId);
    b.refresh();
  }

  private buildActionButtons(): void {
    const repC = this.add.container(0, 0).setDepth(44);
    const rg = this.add.graphics();
    rg.fillStyle(0x45bfb3, 1);
    rg.fillCircle(0, 0, 38);
    rg.lineStyle(3, 0x2f8c83, 1);
    rg.strokeCircle(0, 0, 38);
    const spImg = this.add.image(0, 0, "ui:speaker").setDisplaySize(52, 52);
    repC.add([rg, spImg]);
    repC.setInteractive(new Phaser.Geom.Circle(0, 0, 40), Phaser.Geom.Circle.Contains);
    repC.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.replayFact());
    this.replayBtn = repC;

    const nextC = this.add.container(0, 0).setDepth(44);
    const ng = this.add.graphics();
    ng.fillStyle(0xffd23f, 1);
    ng.fillCircle(0, 0, 38);
    ng.lineStyle(3, 0xd99a1f, 1);
    ng.strokeCircle(0, 0, 38);
    ng.fillStyle(0x3d2c20, 1);
    ng.beginPath();
    ng.moveTo(-9, -14);
    ng.lineTo(13, 0);
    ng.lineTo(-9, 14);
    ng.closePath();
    ng.fillPath();
    nextC.add(ng);
    nextC.setInteractive(new Phaser.Geom.Circle(0, 0, 40), Phaser.Geom.Circle.Contains);
    nextC.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.nextFact());
    this.nextBtn = nextC;
  }

  private setActionButtonsEnabled(enabled: boolean): void {
    for (const [btn, id] of [
      [this.replayBtn, "earth-replay"],
      [this.nextBtn, "earth-next-fact"],
    ] as const) {
      btn.setVisible(enabled);
      if (enabled) {
        btn.setInteractive(new Phaser.Geom.Circle(0, 0, 40), Phaser.Geom.Circle.Contains);
        hotspot(this, { id, x: btn.x, y: btn.y, r: 40 });
      } else {
        btn.disableInteractive();
        gameState.removeHotspot(id);
      }
    }
  }

  private selectLayer(id: EarthLayerId): void {
    const layer = EARTH_LAYER_BY_ID[id];
    if (!layer) return;
    this.selectedId = id;
    this.factIndex = 0;
    this.layoutEarth();
    this.updateBadgeTexture();
    this.updateCard();
    gameState.audio.playSfx("ui_sparkle", 0.35);
    void gameState.audio.playVoice(earthFactKey(id, 1), { interrupt: true });
  }

  private nextFact(): void {
    if (!this.selectedId) return;
    this.factIndex = (this.factIndex + 1) % 3;
    this.updateCard();
    gameState.audio.playSfx("ui_page", 0.45);
    const n = (this.factIndex + 1) as 1 | 2 | 3;
    void gameState.audio.playVoice(earthFactKey(this.selectedId, n), { interrupt: true });
  }

  private replayFact(): void {
    if (!this.selectedId) return;
    const n = (this.factIndex + 1) as 1 | 2 | 3;
    gameState.audio.playSfx("ui_pop", 0.4);
    void gameState.audio.playVoice(earthFactKey(this.selectedId, n), { interrupt: true });
  }

  private updateCard(): void {
    if (!this.selectedId) {
      this.nameText.setText("A FÖLD RÉTEGEI").setFontSize(28);
      this.kindText.setText("rétegek a felszíntől a középpontig");
      this.countText.setText("");
      this.factText.setText(DEFAULT_PROMPT);
      this.setActionButtonsEnabled(false);
      this.updateBadgeTexture();
      this.syncSnapshot();
      return;
    }
    const layer = EARTH_LAYER_BY_ID[this.selectedId];
    if (!layer) return;
    const label = upperWord(layer.nameHu);
    this.nameText.setText(label).setFontSize(label.length >= 12 ? 24 : 28);
    this.kindText.setText(layer.subtitleHu);
    const n = this.factIndex + 1;
    this.countText.setText(`${n} / 3 érdekesség`);
    this.factText.setText(layer.facts[this.factIndex]!);
    this.setActionButtonsEnabled(true);
    this.syncSnapshot();
  }

  private syncSnapshot(): void {
    const layer = this.selectedId ? EARTH_LAYER_BY_ID[this.selectedId] : null;
    gameState.setSnapshot("EarthLayers", {
      selectedLayer: this.selectedId,
      selectedName: layer ? upperWord(layer.nameHu) : null,
      factIndex: this.factIndex,
      factNumber: this.factIndex + 1,
      factText: layer ? layer.facts[this.factIndex] : null,
      layerCount: EARTH_LAYERS.length,
      earthDive: null,
      logicalW: this.layoutResult?.width ?? this.scale.width,
      logicalH: this.layoutResult?.height ?? this.scale.height,
      cardTop: this.layoutResult?.cardTop ?? 560,
      globe: this.layoutResult?.globe ?? { cx: 360, cy: 320, r: 210 },
    });
  }

  private goBack(): void {
    gameState.audio.stopVoice(20);
    riseUpToMap(this);
  }
}

function layerSwatch(id: EarthLayerId): number {
  return EARTH_LAYER_BY_ID[id]!.swatch;
}
