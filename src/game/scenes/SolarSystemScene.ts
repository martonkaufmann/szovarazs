import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { CELESTIAL_BODIES, CELESTIAL_BODY_BY_ID, SPACE_INTRO_KEY, spaceFactKey } from "../../data/solarSystem.ts";
import { orbitForOffset, SPACE_BELT_ROCKS, SPACE_BODY_SPOTS, SPACE_INFO_CARD, type SpaceBodySpot } from "../../logic/solarLayout.ts";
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

/** Solar System sky explorer: all 13 tappable bodies with 3 spoken Hungarian facts each. */
export class SolarSystemScene extends Phaser.Scene {
  private selectedId: string | null = null;
  private factIndex = 0;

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

  constructor() {
    super({ key: "SolarSystem" });
  }

  init(data: SolarSystemSceneData = {}): void {
    this.dataIn = data;
    this.uiRevealTargets = [];
  }

  create(): void {
    this.selectedId = null;
    this.factIndex = 0;
    gameState.sceneContext = { key: "SolarSystem", data: {} };
    setPageBackdrop("#0B1437", "#1B2A6B", "space");
    // Pause map ocean ambience in space so spoken planet facts stay crystal clear.
    gameState.audio.setMusic(null);

    this.add.image(640, 360, "bg:space").setDisplaySize(1280, 720).setDepth(-30);

    // Gentle twinkling star sparkles in the sky (fx textures are preloaded at Boot).
    const twinkles: Array<[number, number, number]> = [
      [260, 128, 0.3], [438, 168, 0.24], [700, 126, 0.28], [920, 122, 0.3], [1210, 118, 0.24],
      [64, 226, 0.26], [230, 536, 0.22], [420, 528, 0.24], [888, 516, 0.26], [1230, 300, 0.24],
      [60, 420, 0.24], [1200, 536, 0.22], [588, 120, 0.24],
    ];
    for (const [x, y, sc] of twinkles) {
      const sp = this.add.image(x, y, "fx:sparkle").setScale(sc).setAlpha(0.5).setDepth(-18);
      this.tweens.add({ targets: sp, alpha: 0.95, scale: sc * 1.25, duration: 1200 + (x % 700), yoyo: true, repeat: -1, ease: "Sine.InOut" });
    }

    // Sun center for nested elliptical orbits; every planet lies exactly on its orbit ellipse.
    const sunSpot = SPACE_BODY_SPOTS.find((s) => s.id === "nap")!;
    const orbitG = this.add.graphics().setDepth(-12);
    for (const b of CELESTIAL_BODIES) {
      if (b.kind !== "planet") continue;
      const sp = this.spotFor(b.id);
      const { rx, ry } = orbitForOffset(sp.x - sunSpot.x, sp.y - sunSpot.y, 0.62);
      orbitG.lineStyle(2, 0x8ec5ff, 0.2);
      orbitG.strokeEllipse(sunSpot.x, sunSpot.y, rx * 2, ry * 2);
    }

    // Moon's small orbit circle around Earth.
    const foldSpot = this.spotFor("fold");
    const holdSpot = this.spotFor("hold");
    orbitG.lineStyle(2, 0xbfe3ff, 0.38);
    orbitG.strokeCircle(foldSpot.x, foldSpot.y, Phaser.Math.Distance.Between(foldSpot.x, foldSpot.y, holdSpot.x, holdSpot.y));

    // Halley's sweeping dashed-style orbit curve across upper sky.
    const halleySpot = this.spotFor("halley");
    orbitG.lineStyle(3, 0x9ce8ff, 0.4);
    for (let i = 0; i <= 40; i += 2) {
      const t0 = i / 40, t1 = (i + 1) / 40;
      const curvePt = (t: number): [number, number] => {
        const p0x = 1245, p0y = 70, p1x = 1180, p1y = 300, p2x = halleySpot.x, p2y = halleySpot.y;
        const x = (1 - t) * (1 - t) * p0x + 2 * (1 - t) * t * p1x + t * t * p2x;
        const y = (1 - t) * (1 - t) * p0y + 2 * (1 - t) * t * p1y + t * t * p2y;
        return [x, y];
      };
      const [ax, ay] = curvePt(t0), [bx, by] = curvePt(t1);
      orbitG.lineBetween(ax, ay, bx, by);
    }

    // Asteroid belt band: rocky belt arc drawn with asteroid icons around belt center.
    const rockImages: Phaser.GameObjects.Image[] = [];
    for (const rock of SPACE_BELT_ROCKS) {
      const img = this.add.image(rock.x, rock.y, "spaceArt:asteroid").setDisplaySize(rock.size, rock.size).setDepth(-4).setAlpha(0.92);
      rockImages.push(img);
    }
    this.tweens.add({ targets: rockImages, angle: 25, duration: 5200, yoyo: true, repeat: -1, ease: "Sine.InOut" });

    // Halley comet tail glow behind icon (pure vector glow, no extra textures).
    const tailG = this.add.graphics().setDepth(-5);
    // Tapered comet tail pointing back along incoming orbit path toward upper-right.
    tailG.fillStyle(0x9ce8ff, 0.1);
    tailG.fillTriangle(halleySpot.x + 6, halleySpot.y - 8, halleySpot.x + 98, halleySpot.y - 150, halleySpot.x + 140, halleySpot.y - 110);
    tailG.fillStyle(0x9ce8ff, 0.16);
    tailG.fillTriangle(halleySpot.x + 4, halleySpot.y - 6, halleySpot.x + 86, halleySpot.y - 124, halleySpot.x + 118, halleySpot.y - 94);

    // Body icons and generous non-overlapping interactive zones (hotspots stay fixed).
    for (const body of CELESTIAL_BODIES) {
      const sp = this.spotFor(body.id);
      if (body.kind !== "belt") {
        const holder = this.add.container(sp.x, sp.y).setDepth(2);
        const img = this.add.image(0, 0, `spaceArt:${body.icon}`).setDisplaySize(sp.size, sp.size);
        holder.add(img);
        this.tweens.add({ targets: holder, y: sp.y - 4, duration: 1900 + (sp.x % 700), yoyo: true, repeat: -1, ease: "Sine.InOut" });
      }

      const zone = this.add.container(sp.x, sp.y).setDepth(15);
      zone.setInteractive(new Phaser.Geom.Circle(0, 0, sp.r), Phaser.Geom.Circle.Contains);
      if (zone.input) zone.input.cursor = "pointer";
      zone.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, () => this.selectBody(body.id));

      hotspot(this, {
        id: `space-body:${body.id}`,
        x: sp.x,
        y: sp.y,
        r: sp.r,
        meta: { bodyId: body.id, nameHu: body.nameHu, kind: body.kind },
      });

      if (body.kind !== "belt") {
        const labelY = sp.y + sp.labelDy;
        this.drawLabelPill(sp.x, labelY, upperWord(body.nameHu), body.kind === "star" || body.kind === "planet" ? 16 : 15);
      }
    }

    // Belt label sits in the rock-free horizontal band at y≈347 between rock rows.
    const beltSpot = this.spotFor("kisbolygoov");
    this.drawLabelPill(beltSpot.x, beltSpot.y + 2, upperWord("kisbolygó-öv"), 13, 118, 24);

    // Top header & back arrow (standard back icon loaded at Boot).
    const backBtn = addIconButton(this, {
      x: 72,
      y: 54,
      icon: "back_map",
      size: 82,
      depth: 45,
      hotspot: "space-back",
      onClick: () => this.goBack(),
    });
    const hdrLeft = txt(this, 136, 54, "A NAPRENDSZER", 30, "#FFF3C4", { originX: 0 }).setDepth(44);
    const hdrRight = txt(this, 1240, 54, "Koppints egy bolygóra!", 20, "#BFE3FF", { originX: 1 }).setDepth(44);

    // Bottom fact card — never overlaps any planet hit circle.
    const card = addCard(this, SPACE_INFO_CARD.x, SPACE_INFO_CARD.y, SPACE_INFO_CARD.w, SPACE_INFO_CARD.h, {
      radius: 32,
      fill: 0xfffdf8,
      stroke: 0xffd23f,
      strokeWidth: 4,
      shadow: true,
    }, 40);
    this.uiRevealTargets.push(backBtn, hdrLeft, hdrRight, card.container);

    this.previewImg = this.add.image(104, SPACE_INFO_CARD.y, "spaceArt:nap").setDisplaySize(104, 104).setDepth(42).setVisible(false);
    this.nameText = txt(this, 178, SPACE_INFO_CARD.y - 30, "A NAPRENDSZER", 28, "#3D2C20", { originX: 0, wrapWidth: 260 }).setDepth(42);
    this.kindText = txt(this, 178, SPACE_INFO_CARD.y + 14, "válassz egyetlen bolygót a képen", 19, "#7B6858", { originX: 0 }).setDepth(42);
    this.countText = txt(this, 178, SPACE_INFO_CARD.y + 44, "", 18, "#B07A1E", { originX: 0 }).setDepth(42);
    this.factText = txt(this, 452, SPACE_INFO_CARD.y, "Koppints egy bolygóra, a Holdra, a kisbolygóövre vagy az üstökösre — mesélünk róla!", 23, "#3D2C20", {
      originX: 0,
      wrapWidth: 590,
    }).setDepth(42);

    this.uiRevealTargets.push(this.previewImg, this.nameText, this.kindText, this.factText, this.countText);

    this.buildActionButtons();
    this.setActionButtonsEnabled(false);
    this.syncSpaceSnapshot();

    if (this.dataIn.revealUi) {
      // Sky and planets are already at their exact final coordinates from the camera
      // pan landing frame; gently fade the info card, labels and header into view.
      for (const obj of this.uiRevealTargets) {
        (obj as Phaser.GameObjects.GameObject & Phaser.GameObjects.Components.Alpha).setAlpha(0);
      }
      this.tweens.add({
        targets: this.uiRevealTargets,
        alpha: 1,
        duration: 420,
        delay: 60,
        ease: "Sine.Out",
      });
    }

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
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

  private spotFor(id: string): SpaceBodySpot {
    const spot = SPACE_BODY_SPOTS.find((s) => s.id === id);
    if (!spot) throw new Error(`Missing solar layout spot for "${id}"`);
    return spot;
  }

  private drawLabelPill(x: number, y: number, text: string, fontSize: number, minW = 0, h = 28): void {
    const label = txt(this, x, y, text, fontSize, "#FFF8E8", { originX: 0.5 }).setDepth(22);
    const w = Math.max(minW, label.width + 24);
    const pill = this.add.graphics().setDepth(21);
    pill.fillStyle(0x0d183d, 0.78);
    pill.fillRoundedRect(x - w / 2, y - h / 2, w, h, h / 2);
    pill.lineStyle(1.5, 0x8ec5ff, 0.35);
    pill.strokeRoundedRect(x - w / 2, y - h / 2, w, h, h / 2);
    this.uiRevealTargets.push(label, pill);
  }

  private buildActionButtons(): void {
    // Replay speaker button
    const repC = this.add.container(1100, SPACE_INFO_CARD.y).setDepth(44);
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
    const nextC = this.add.container(1190, SPACE_INFO_CARD.y).setDepth(44);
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
        if (!gameState.hotspots.has(id)) hotspot(this, { id, x: btn.x, y: btn.y, r: 40 });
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
      this.nameText.setText("A NAPRENDSZER");
      this.kindText.setText("válassz egy bolygót a képen");
      this.countText.setText("");
      this.factText.setText("Koppints egy bolygóra, a Holdra, a kisbolygóövre vagy az üstökösre — mesélünk róla!");
      this.setActionButtonsEnabled(false);
      this.syncSpaceSnapshot();
      return;
    }
    const body = CELESTIAL_BODY_BY_ID[this.selectedId]!;
    const label = upperWord(body.nameHu);
    this.previewImg.setTexture(`spaceArt:${body.icon}`).setDisplaySize(body.kind === "belt" ? 104 : 100, body.kind === "belt" ? 104 : 100).setVisible(true);
    this.nameText.setText(label).setFontSize(label.length >= 13 ? 22 : label.length >= 11 ? 25 : 29);
    this.kindText.setText(KIND_SUBTITLE[body.kind] ?? "égitest");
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
      skyTilt: null,
    });
  }

  private goBack(): void {
    gameState.audio.stopVoice(20);
    panDownToMap(this);
  }
}
