import Phaser from "phaser";
import { gameState } from "../GameContext.ts";
import { mapOverviewRefs, startSceneWarm } from "../sceneNav.ts";
import { loadImages } from "../assetLoader.ts";

const A = (p: string): string => `./assets/${p}`;

/** The 8 UI icons actually rendered by screens (all clean Flaticon PNGs). */
const UI_ICONS = ["back_map", "album", "adult", "play_again", "home", "speaker", "island_game", "telescope", "earth_layers", "hint_hand"] as const;

/** Loads small shared sprites while the inline HTML splash stays visible, then warm-starts Map. */
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: "Boot" });
  }

  preload(): void {
    const art = gameState.art;
    if (!art) throw new Error("Art manifest not loaded");
    this.cameras.main.setBackgroundColor("#FFF4DE");

    // Load only small shared sprites at boot; scenes load their own backgrounds,
    // word pictures and current trace glyph so first paint stays light.
    this.load.image("mascot:bee", A("flaticon/mascot/bee.png"));
    for (const icon of UI_ICONS) this.load.image(`ui:${icon}`, A(`flaticon/ui/${icon}.png`));
    for (const fx of art.fx) this.load.image(`fx:${fx}`, A(`sprites/fx/${fx}.png`));
    // Start critical Map first-frame textures immediately alongside Boot's 16 sprites
    // (shared in-flight loader dedupes with startSceneWarm in create()).
    void loadImages(this.textures, mapOverviewRefs());
  }

  create(): void {
    // Keeps the opaque HTML splash visible until Map's first-frame assets are warm.
    startSceneWarm(this, "Map");
  }
}
