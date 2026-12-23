import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { txt } from "../ui.ts";
import { TRACE_GLYPHS } from "../../data/traceGlyphs.ts";
import { phonemeSlug } from "../../logic/tokenizer.ts";

const A = (p: string): string => `./assets/${p}`;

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
    for (const [id, meta] of Object.entries(art.objects)) {
      for (const layer of meta.layers) this.load.image(`obj:${id}:${layer}`, A(`sprites/objects/${id}/${layer}.png`));
    }
    for (const layer of art.mascot.layers) this.load.image(`mascot:${layer}`, A(`sprites/mascot/${layer}.png`));
    for (const layer of art.pod.layers) this.load.image(`pod:${layer}`, A(`sprites/pod/${layer}.png`));
    for (const id of art.patches) this.load.image(`patch:${id}`, A(`sprites/patches/${id}.png`));
    for (const icon of art.uiIcons) this.load.image(`ui:${icon}`, A(`sprites/ui/${icon}.png`));
    for (const icon of art.islandIcons) this.load.image(`island:${icon}`, A(`sprites/islands/${icon}.png`));
    for (const fx of art.fx) this.load.image(`fx:${fx}`, A(`sprites/fx/${fx}.png`));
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
