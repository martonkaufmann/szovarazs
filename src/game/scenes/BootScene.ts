import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { txt } from "../ui.ts";
import { startSceneWarm } from "../sceneNav.ts";

const A = (p: string): string => `./assets/${p}`;

/** The 7 UI icons actually rendered by screens (all clean Flaticon PNGs). */
const UI_ICONS = ["back_map", "album", "adult", "play_again", "home", "speaker", "island_game"] as const;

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

    // Load only small shared sprites at boot; scenes load their own backgrounds,
    // word pictures and current trace glyph so first paint stays light.
    this.load.image("mascot:bee", A("flaticon/mascot/bee.png"));
    for (const icon of UI_ICONS) this.load.image(`ui:${icon}`, A(`flaticon/ui/${icon}.png`));
    for (const fx of art.fx) this.load.image(`fx:${fx}`, A(`sprites/fx/${fx}.png`));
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
    startSceneWarm(this, "Title");
  }
}
