import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { txt } from "../ui.ts";
import { TRACE_GLYPHS } from "../../data/traceGlyphs.ts";
import { WORDS } from "../../data/words.ts";
import { phonemeSlug } from "../../logic/tokenizer.ts";

const A = (p: string): string => `./assets/${p}`;

/** UI button icons served from downloaded Flaticon PNGs (others fall back to bundled sprites). */
const FLATICON_UI_ICONS = new Set([
  "back_map",
  "album",
  "adult",
  "install",
  "play_again",
  "home",
  "speaker",
  "island_game",
  "locked_island",
]);

export class BootScene extends Phaser.Scene {
  private bar!: Phaser.GameObjects.Graphics;
  private barX = 390;
  private barY = 470;
  private barW = 500;

  constructor() {
    super({ key: "Boot" });
  }

  preload(): void {
    const art = gameState.art;
    if (!art) throw new Error("Art manifest not loaded");
    this.cameras.main.setBackgroundColor("#FFF4DE");
    txt(this, 640, 360, "Szóvarázs", 86, "#3D2C20");
    txt(this, 640, 424, "Ébredezik a varázsvilág…", 30, "#8A7462", { weight: "normal" });
    this.bar = this.add.graphics();
    this.drawBar(0);

    this.load.on(Phaser.Loader.Events.PROGRESS, (value: number) => {
      this.drawBar(value);
    });

    for (const name of art.backgrounds) this.load.image(`bg:${name}`, A(`bg/${name}.png`));
    // Word objects are single clean Flaticon PNG illustrations (no layered badge art).
    for (const word of WORDS) this.load.image(`wordimg:${word.id}`, A(`flaticon/words/${word.id}.png`));
    // Szikra the mascot bee is a clean Flaticon illustration from the same family as the other icons.
    this.load.image("mascot:bee", A("flaticon/mascot/bee.png"));
    for (const layer of art.pod.layers) this.load.image(`pod:${layer}`, A(`sprites/pod/${layer}.png`));
    for (const id of art.patches) this.load.image(`patch:${id}`, A(`sprites/patches/${id}.png`));
    for (const icon of art.uiIcons) {
      const file = FLATICON_UI_ICONS.has(icon) ? `flaticon/ui/${icon}.png` : `sprites/ui/${icon}.png`;
      this.load.image(`ui:${icon}`, A(file));
    }
    for (const icon of art.islandIcons) this.load.image(`island:${icon}`, A(`flaticon/islands/${icon}.png`));
    for (const fx of art.fx) this.load.image(`fx:${fx}`, A(`sprites/fx/${fx}.png`));
    for (const s of art.mapSprites ?? []) this.load.image(`mapArt:${s.name}`, A(`sprites/map/${s.name}.png`));
    // Uppercase tracing glyphs for Varázsszó (ghost guide + one ink PNG per stroke).
    for (const [grapheme, glyph] of Object.entries(TRACE_GLYPHS)) {
      const slug = phonemeSlug(grapheme);
      this.load.image(`trace:${grapheme}:ghost`, A(`trace/${slug}_ghost.png`));
      glyph.strokes.forEach((_, i) => this.load.image(`trace:${grapheme}:s${i}`, A(`trace/${slug}_s${i}.png`)));
    }
  }

  private drawBar(value: number): void {
    const v = Phaser.Math.Clamp(value, 0, 1);
    this.bar.clear();
    this.bar.fillStyle(0xffffff, 0.8);
    this.bar.fillRoundedRect(this.barX, this.barY, this.barW, 26, 13);
    this.bar.fillStyle(0xffb454, 1);
    this.bar.fillRoundedRect(this.barX + 4, this.barY + 4, Math.max(18, (this.barW - 8) * v), 18, 9);
  }

  create(): void {
    this.scene.start("Title");
  }
}
