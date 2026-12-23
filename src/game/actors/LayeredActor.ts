import Phaser from "phaser";
import type { ArtObjectMeta } from "../GameContext.ts";

const BASE_ORDER = ["body", "details", "cheeks", "eyes", "mouth"] as const;

/**
 * Layered vector actor: each SVG layer was rasterized to its own 320×320 PNG.
 * Layers with a custom pivot (e.g. tail/wing/hand) rotate around their joint.
 */
export class LayeredActor extends Phaser.GameObjects.Container {
  readonly layerMeta: ArtObjectMeta;
  readonly layers: Record<string, Phaser.GameObjects.Image> = {};
  readonly layerScale: number;

  constructor(scene: Phaser.Scene, x: number, y: number, prefix: string, meta: ArtObjectMeta, scale: number) {
    super(scene, x, y);
    this.layerMeta = meta;
    this.layerScale = scale;
    const extraExists = meta.layers.includes("extra");
    const extraBack = meta.extraBack !== false;
    const addLayer = (layer: string) => {
      if (!meta.layers.includes(layer)) return;
      const img = scene.add.image(0, 0, `${prefix}:${layer}`);
      const pivot = meta.pivots?.[layer] ?? [0.5, 0.5];
      img.setOrigin(pivot[0], pivot[1]);
      img.setPosition((pivot[0] - 0.5) * 320 * scale, (pivot[1] - 0.5) * 320 * scale);
      img.setScale(scale);
      this.add(img);
      this.layers[layer] = img;
    };
    if (extraBack && extraExists) addLayer("extra");
    for (const layer of BASE_ORDER) addLayer(layer);
    if (!extraBack && extraExists) addLayer("extra");
    scene.add.existing(this);
  }
}
