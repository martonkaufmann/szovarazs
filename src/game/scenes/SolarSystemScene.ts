import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { CELESTIAL_BODIES, CELESTIAL_BODY_BY_ID, SPACE_INTRO_KEY, spaceFactKey } from "../../data/solarSystem.ts";
import {
  computeSolarLayout,
  halleyCurvePoint,
  halleyTailTriangles,
  spotInLayout,
  type SolarBeltRock,
  type SolarLayoutResult,
  type SpaceBodySpot,
} from "../../logic/solarLayout.ts";
import { addCard, addIconButton, hotspot, setPageBackdrop, txt } from "../ui.ts";
import { upperWord } from "../../logic/textDisplay.ts";
import { panDownToMap } from "../skyTransition.ts";

let introShownThisSession = false;

interface SolarSystemSceneData {
  /** After a first-person camera tilt-up, fade HUD card/labels in once sky has landed. */
  revealUi?: boolean;
}

const KIND_SUBTITLE: Record<string, string> = {
  star: "csillag",
  planet: "bolygó",
  moon: "a Föld holdja",
  belt: "kisbolygók gyűrűje",
  comet: "üstökös",
  asteroid: "kisbolygó",
};

const DEFAULT_PROMPT = "Koppints egy bolygóra, a Holdra, a kisbolygóövre vagy az üstökösre — mesélünk róla!";
const TWINKLE_SPOTS: ReadonlyArray<readonly [number, number, number]> = [
  [0.2, 0.17, 0.3], [0.34, 0.23, 0.24], [0.55, 0.17, 0.28], [0.72, 0.17, 0.3], [0.95, 0.16, 0.24],
  [0.05, 0.31, 0.26], [0.18, 0.74, 0.22], [0.33, 0.73, 0.24], [0.69, 0.72, 0.26], [0.96, 0.42, 0.24],
  [0.05, 0.58, 0.24], [0.94, 0.74, 0.22], [0.46, 0.16, 0.24],
];

interface LabelParts {
  pill: Phaser.GameObjects.Graphics;
  label: Phaser.GameObjects.Text;
}

/** Solar System sky explorer: fills the entire viewport (EXPAND), arching belt, 13 bodies × 3 Hungarian facts. */
export class SolarSystemScene extends Phaser.Scene {
  private selectedId: string | null = null;
  private factIndex = 0;

  private layoutResult!: SolarLayoutResult;
  private bgSpace!: Phaser.GameObjects.Image;
  private orbitG!: Phaser.GameObjects.Graphics;
  private tailG!: Phaser.GameObjects.Graphics;
  private twinkles: Array<{ img: Phaser.GameObjects.Image; ux: number; uy: number; sc: number }> = [];
  private rockPool: Phaser.GameObjects.Image[] = [];
  private bodyHolders = new Map<string, Phaser.GameObjects.Container>();
  private zones = new Map<string, Phaser.GameObjects.Container>();
  private labels = new Map<string, LabelParts>();

  private backBtn!: Phaser.GameObjects.Container;
  private hdrLeft!: Phaser.GameObjects.Text;
  private hdrRight!: Phaser.GameObjects.Text;
  private cardHandle!: { container: Phaser.GameObjects.Container; g: Phaser.GameObjects.Graphics };
  private cardW = 0;
  private cardH = 0;
  private cardAlpha = 1;

  private highlightContainer: Phaser.GameObjects.Container | null = null;
  private previewImg!: Phaser.GameObjects.Image;
  private nameText!: Phaser.GameObjects.Text;
  private kindText!: Phaser.GameObjects.Text;
  private factText!: Phaser.GameObjects.Text;
  private countText!: Phaser.GameObjects.Text;
  private replayBtn!: Phaser.GameObjects.Container;
  private nextBtn!: Phaser.GameObjects.Container;

  private cancelAmbientIntro: (() => void) | null = null;
  private dataIn: SolarSystemSceneData = {};
  private uiRevealTargets: Phaser.GameObjects.GameObject[] = [];
  private readonly handleScaleResize = (): void => {
    if (!this.scene.isActive()) return;
    this.layoutSpace();
  };

  constructor() {
    super({ key: "SolarSystem" });
  }

  init(data: SolarSystemSceneData = {}): void {
    this.dataIn = data;
    this.uiRevealTargets = [];
    this.twinkles = [];
    this.rockPool = [];
    this.bodyHolders = new Map();
    this.zones = new Map();
    this.labels = new Map();
    this.highlightContainer = null;
    this.cardAlpha = 1;
    this.cardW = 0;
    this.cardH = 0;
  }

  create(): void {
    this.selectedId = null;
    this.factIndex = 0;
    gameState.sceneContext = { key: "SolarSystem", data: {} };
    setPageBackdrop("#0B1437", "#1B2A6B", "space");
    // Pause map ocean ambience in space so spoken planet facts stay crystal clear.
    gameState.audio.setMusic(null);

    // Full-viewport scaling like Map (fills 100% of screen on any aspect ratio, no FIT letterbox).
    this.scale.scaleMode = Phaser.Scale.EXPAND;
    this.scale.displaySize.setAspectMode(Phaser.Scale.NONE);
    this.scale.setGameSize(1280, 720);
    this.cameras.main.setSize(this.scale.width, this.scale.height);

    this.bgSpace = this.add.image(640, 360, "bg:space").setDepth(-30);

    for (const [ux, uy, sc] of TWINKLE_SPOTS) {
      const sp = this.add.image(ux * 1280, uy * 720, "fx:sparkle").setScale(sc).setAlpha(0.5).setDepth(-18);
      this.tweens.add({ targets: sp, alpha: 0.95, scale: sc * 1.25, duration: 1200 + ((ux * 1000) % 700), yoyo: true, repeat: -1, ease: "Sine.InOut" });
      this.twinkles.push({ img: sp, ux, uy, sc });
    }

    this.orbitG = this.add.graphics().setDepth(-12);
    this.tailG = this.add.graphics().setDepth(-5);

    // Pool of asteroid rock sprites (repositioned on layout/resize, never recreated per frame).
    for (let i = 0; i < 64; i += 1) {
      const img = this.add.image(0, 0, "spaceArt:asteroid").setDepth(-4).setAlpha(0.92).setVisible(false);
      this.rockPool.push(img);
    }

    // Build body holders, zones and label objects once; positions come from computeSolarLayout(W, H).
    for (const body of CELESTIAL_BODIES) {
      if (body.kind !== "belt") {
        const holder = this.add.container(0, 0).setDepth(2);
        const img = this.add.image(0, 0, `spaceArt:${body.icon}`).setDisplaySize(80, 80);
        holder.add(img);
        // Gentle bob on inner icon local Y so holder position can move freely on resize.
        this.tweens.add({ targets: img, y: -4, duration: 1900 + (body.id.length * 137), yoyo: true, repeat: -1, ease: "Sine.InOut" });
        this.bodyHolders.set(body.id, holder);
      }

      const zone = this.add.container(0, 0).setDepth(15);
      zone.setInteractive(new Phaser.Geom.Circle(0, 0, 40), Phaser.Geom.Circle.Contains);
      if (zone.input) zone.input.cursor = "pointer";
      zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.selectBody(body.id));
      this.zones.set(body.id, zone);

      const label = txt(this, 0, 0, upperWord(body.nameHu), 16, "#FFF8E8", { originX: 0.5 }).setDepth(22);
      const pill = this.add.graphics().setDepth(21);
      this.labels.set(body.id, { pill, label });
      this.uiRevealTargets.push(label, pill);
    }

    // Top header & back arrow (standard back icon loaded at Boot).
    this.backBtn = addIconButton(this, {
      x: 56,
      y: 46,
      icon: "back_map",
      size: 78,
      depth: 45,
      hotspot: "space-back",
      onClick: () => this.goBack(),
    });
    this.hdrLeft = txt(this, 114, 46, "A NAPRENDSZER", 28, "#FFF3C4", { originX: 0 }).setDepth(44);
    this.hdrRight = txt(this, 1240, 46, "Koppints egy bolygóra!", 20, "#BFE3FF", { originX: 1 }).setDepth(44);

    // Bottom fact card — spans full width, never overlaps any body hit circle.
    this.cardHandle = addCard(this, 640, 630, 1220, 140, {
      radius: 32,
      fill: 0xfffdf8,
      stroke: 0xffd23f,
      strokeWidth: 4,
      shadow: true,
    }, 40);

    this.previewImg = this.add.image(0, 0, "spaceArt:nap").setDisplaySize(100, 100).setDepth(42).setVisible(false);
    this.nameText = txt(this, 0, 0, "A NAPRENDSZER", 28, "#3D2C20", { originX: 0, wrapWidth: 250 }).setDepth(42);
    this.kindText = txt(this, 0, 0, "válassz egy bolygót a képen", 19, "#7B6858", { originX: 0 }).setDepth(42);
    this.countText = txt(this, 0, 0, "", 18, "#B07A1E", { originX: 0 }).setDepth(42);
    this.factText = txt(this, 0, 0, DEFAULT_PROMPT, 23, "#3D2C20", { originX: 0, wrapWidth: 600 }).setDepth(42);

    this.buildActionButtons();
    this.setActionButtonsEnabled(false);
    this.uiRevealTargets.push(this.cardHandle.container, this.previewImg, this.nameText, this.kindText, this.factText, this.countText, this.backBtn, this.hdrLeft, this.hdrRight);
    this.uiRevealTargets = [...new Set(this.uiRevealTargets)];

    this.layoutSpace();

    if (this.dataIn.revealUi) {
      // Sky and planets are already at their exact final coordinates from the camera
      // pan landing frame; gently fade the info card, labels and header into view.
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
      if (this.highlightContainer) this.tweens.killTweensOf(this.highlightContainer);
      gameState.clearHotspots("SolarSystem");
      gameState.audio.stopVoice(25);
    });

    // Ambient space welcome on first entry in session; cancelled on first user tap.
    if (!introShownThisSession) {
      introShownThisSession = true;
      let introTimer: Phaser.Time.TimerEvent | null = this.time.delayedCall(500, () => {
        introTimer = null;
        if (this.scene.isActive()) void gameState.audio.playVoice(SPACE_INTRO_KEY, { interrupt: false });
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

  private spotFor(id: string): SpaceBodySpot {
    return spotInLayout(this.layoutResult, id);
  }

  /** Full-viewport layout: called at create() and on every Scale RESIZE event. */
  private layoutSpace(): void {
    const W = this.scale.width;
    const H = this.scale.height;
    this.cameras.main.setSize(W, H);
    this.layoutResult = computeSolarLayout(W, H);
    const layout = this.layoutResult;

    // Background covers the whole screen edge-to-edge.
    const cover = Math.max(W / 1280, H / 720);
    this.bgSpace.setPosition(W / 2, H / 2).setDisplaySize(1280 * cover, 720 * cover);

    for (const t of this.twinkles) {
      t.img.setPosition(t.ux * W, t.uy * H);
    }

    // Orbit guides, belt track arcs, Moon orbit and Halley curve.
    const sun = spotInLayout(layout, "nap");
    this.orbitG.clear();
    this.orbitG.lineStyle(2, 0x8ec5ff, 0.2);
    for (const sp of layout.spots) {
      if (sp.orbitRx > 0 && sp.orbitRy > 0) {
        this.orbitG.strokeEllipse(sun.x, sun.y, sp.orbitRx * 2, sp.orbitRy * 2);
      }
    }
    this.orbitG.lineStyle(2, 0xd9a066, 0.26);
    for (const [x0, y0, x1, y1] of layout.beltTrackSegments) {
      this.orbitG.lineBetween(x0, y0, x1, y1);
    }
    const fold = spotInLayout(layout, "fold");
    const hold = spotInLayout(layout, "hold");
    this.orbitG.lineStyle(2, 0xbfe3ff, 0.38);
    this.orbitG.strokeCircle(fold.x, fold.y, Math.hypot(hold.x - fold.x, hold.y - fold.y));

    const halley = spotInLayout(layout, "halley");
    this.orbitG.lineStyle(3, 0x9ce8ff, 0.4);
    for (let i = 0; i <= 40; i += 2) {
      const [ax, ay] = halleyCurvePoint(i / 40, halley, layout.width, layout.height);
      const [bx, by] = halleyCurvePoint((i + 1) / 40, halley, layout.width, layout.height);
      this.orbitG.lineBetween(ax, ay, bx, by);
    }

    // Halley tail glow behind body icons.
    this.tailG.clear();
    const [outer, inner] = halleyTailTriangles(halley, sun);
    this.tailG.fillStyle(0x9ce8ff, 0.1);
    this.tailG.fillTriangle(outer[0]!, outer[1]!, outer[2]!, outer[3]!, outer[4]!, outer[5]!);
    this.tailG.fillStyle(0x9ce8ff, 0.16);
    this.tailG.fillTriangle(inner[0]!, inner[1]!, inner[2]!, inner[3]!, inner[4]!, inner[5]!);

    // Belt rocks from pool.
    for (let i = 0; i < this.rockPool.length; i += 1) {
      const img = this.rockPool[i]!;
      const rock: SolarBeltRock | undefined = layout.beltRocks[i];
      if (rock) {
        img.setPosition(rock.x, rock.y).setDisplaySize(rock.size, rock.size).setAngle(0).setVisible(true);
      } else {
        img.setVisible(false);
      }
    }

    // Body holders, interactive zones, hotspots and labels.
    for (const sp of layout.spots) {
      const holder = this.bodyHolders.get(sp.id);
      if (holder) {
        holder.setPosition(sp.x, sp.y);
        const img = holder.first as Phaser.GameObjects.Image | null;
        if (img) img.setDisplaySize(sp.size, sp.size);
      }
      const zone = this.zones.get(sp.id);
      if (zone) {
        zone.setPosition(sp.x, sp.y);
        zone.setInteractive(new Phaser.Geom.Circle(0, 0, sp.r), Phaser.Geom.Circle.Contains);
      }
      hotspot(this, {
        id: `space-body:${sp.id}`,
        x: sp.x,
        y: sp.y,
        r: sp.r,
        meta: { bodyId: sp.id, kind: sp.id },
      });

      const parts = this.labels.get(sp.id);
      if (parts) {
        const lx = sp.x + sp.labelDx;
        const ly = sp.y + sp.labelDy;
        parts.label.setPosition(lx, ly).setFontSize(sp.fontPx);
        if (parts.label.width > sp.labelW - 16) {
          parts.label.setFontSize(Math.max(11, Math.floor(sp.fontPx * ((sp.labelW - 16) / parts.label.width))));
        }
        parts.pill.clear();
        parts.pill.fillStyle(0x0d183d, 0.88);
        parts.pill.fillRoundedRect(lx - sp.labelW / 2, ly - sp.labelH / 2, sp.labelW, sp.labelH, sp.labelH / 2);
        parts.pill.lineStyle(1.5, 0x8ec5ff, 0.35);
        parts.pill.strokeRoundedRect(lx - sp.labelW / 2, ly - sp.labelH / 2, sp.labelW, sp.labelH, sp.labelH / 2);
      }
    }

    // Header layout.
    this.backBtn.setPosition(56, 46);
    this.hdrLeft.setPosition(114, 46);
    this.hdrRight.setPosition(W - 32, 46);
    gameState.updateHotspot("space-back", { x: 56, y: 46 });

    // Card layout (redraw card background if dimensions changed).
    const c = layout.card;
    const prevCardContainer = this.cardHandle.container;
    if (c.w !== this.cardW || c.h !== this.cardH) {
      this.cardW = c.w;
      this.cardH = c.h;
      this.cardHandle.container.destroy(true);
      this.cardHandle = addCard(this, c.x, c.y, c.w, c.h, {
        radius: 32,
        fill: 0xfffdf8,
        stroke: 0xffd23f,
        strokeWidth: 4,
        shadow: true,
      }, 40);
      this.cardHandle.container.setAlpha(this.cardAlpha);
    } else {
      this.cardHandle.container.setPosition(c.x, c.y);
    }
    this.uiRevealTargets = [...new Set(this.uiRevealTargets.map((o) => (o === prevCardContainer ? this.cardHandle.container : o)))];

    this.previewImg.setPosition(c.previewX, c.y).setDisplaySize(c.h - 34, c.h - 34);
    this.nameText.setPosition(c.textX, c.y - 28).setWordWrapWidth(c.leftColW);
    this.kindText.setPosition(c.textX, c.y + 12).setWordWrapWidth(c.leftColW);
    this.countText.setPosition(c.textX, c.y + 42);
    this.factText.setPosition(c.factX, c.y).setWordWrapWidth(c.factWrapW);

    this.replayBtn.setPosition(c.replayX, c.y);
    this.nextBtn.setPosition(c.nextX, c.y);
    this.setActionButtonsEnabled(this.selectedId !== null);
    if (this.selectedId) this.updateSelectionVisual();
    this.syncSpaceSnapshot();
  }

  private buildActionButtons(): void {
    // Replay speaker button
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

    // Next fact arrow button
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
      [this.replayBtn, "space-replay"],
      [this.nextBtn, "space-next-fact"],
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

  private selectBody(id: string): void {
    const body = CELESTIAL_BODY_BY_ID[id];
    if (!body) return;
    this.selectedId = id;
    this.factIndex = 0;
    this.updateSelectionVisual();
    this.updateCard();
    gameState.audio.playSfx("ui_sparkle", 0.35);
    void gameState.audio.playVoice(spaceFactKey(id, 1), { interrupt: true });
  }

  private nextFact(): void {
    if (!this.selectedId) return;
    this.factIndex = (this.factIndex + 1) % 3;
    this.updateCard();
    gameState.audio.playSfx("ui_page", 0.45);
    const factNum = (this.factIndex + 1) as 1 | 2 | 3;
    void gameState.audio.playVoice(spaceFactKey(this.selectedId, factNum), { interrupt: true });
  }

  private replayFact(): void {
    if (!this.selectedId) return;
    const factNum = (this.factIndex + 1) as 1 | 2 | 3;
    gameState.audio.playSfx("ui_pop", 0.4);
    void gameState.audio.playVoice(spaceFactKey(this.selectedId, factNum), { interrupt: true });
  }

  private updateSelectionVisual(): void {
    if (this.highlightContainer) {
      this.tweens.killTweensOf(this.highlightContainer);
      this.highlightContainer.destroy(true);
      this.highlightContainer = null;
    }
    if (!this.selectedId) return;
    const sp = this.spotFor(this.selectedId);
    const ring = this.add.graphics();
    ring.lineStyle(5, 0xffd23f, 0.95);
    ring.strokeCircle(0, 0, sp.r + 7);
    ring.lineStyle(2, 0xfff3c4, 0.55);
    ring.strokeCircle(0, 0, sp.r + 13);
    const c = this.add.container(sp.x, sp.y, [ring]).setDepth(1);
    this.tweens.add({ targets: c, scale: 1.06, duration: 700, yoyo: true, repeat: -1, ease: "Sine.InOut" });
    this.highlightContainer = c;
  }

  private updateCard(): void {
    if (!this.selectedId) {
      this.previewImg.setVisible(false);
      this.nameText.setText("A NAPRENDSZER").setFontSize(28);
      this.kindText.setText("válassz egy bolygót a képen");
      this.countText.setText("");
      this.factText.setText(DEFAULT_PROMPT);
      this.setActionButtonsEnabled(false);
      this.syncSpaceSnapshot();
      return;
    }
    const body = CELESTIAL_BODY_BY_ID[this.selectedId]!;
    const label = upperWord(body.nameHu);
    this.previewImg.setTexture(`spaceArt:${body.icon}`).setVisible(true);
    this.nameText.setText(label).setFontSize(label.length >= 13 ? 22 : label.length >= 11 ? 25 : 29);
    this.kindText.setText(body.kind === "planet" && body.planetOrder ? `${body.planetOrder}. bolygó a Naptól` : (KIND_SUBTITLE[body.kind] ?? "égitest"));
    const factNum = this.factIndex + 1;
    this.countText.setText(`${factNum} / 3 érdekesség`);
    this.factText.setText(body.facts[this.factIndex]!);
    this.setActionButtonsEnabled(true);
    this.syncSpaceSnapshot();
  }

  private syncSpaceSnapshot(): void {
    const body = this.selectedId ? CELESTIAL_BODY_BY_ID[this.selectedId] : null;
    gameState.setSnapshot("SolarSystem", {
      selectedBody: this.selectedId,
      selectedName: body ? upperWord(body.nameHu) : null,
      factIndex: this.factIndex,
      factNumber: this.factIndex + 1,
      factText: body ? body.facts[this.factIndex] : null,
      bodyCount: CELESTIAL_BODIES.length,
      selectedOrder: body?.planetOrder ?? null,
      skyTilt: null,
      logicalW: this.layoutResult?.width ?? this.scale.width,
      logicalH: this.layoutResult?.height ?? this.scale.height,
      cardTop: this.layoutResult ? this.layoutResult.card.y - this.layoutResult.card.h / 2 : 560,
    });
  }

  private goBack(): void {
    gameState.audio.stopVoice(20);
    panDownToMap(this);
  }
}
