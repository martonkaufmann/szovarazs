import Phaser from "phaser";
import type { IslandDef } from "../../data/islands.ts";
import { addIconButton, setPageBackdrop } from "../ui.ts";

/** Common bright "magic table" workspace for the three activities. */
export function buildActivityBackdrop(scene: Phaser.Scene, island: IslandDef, onBack: () => void): void {
  setPageBackdrop(island.skyColor, island.softColor, `${island.id}_awake`);
  scene.add.image(640, 360, `bg:${island.id}_awake`).setDisplaySize(1280, 720).setDepth(-30);
  const g = scene.add.graphics().setDepth(-20);
  g.fillStyle(0x4a3728, 0.12);
  g.fillRoundedRect(42, 38, 1208, 666, 44);
  g.fillStyle(0xfffbf3, 0.93);
  g.fillRoundedRect(36, 28, 1208, 666, 40);
  addIconButton(scene, {
    x: 86,
    y: 76,
    icon: "back_map",
    size: 82,
    hotspot: "back-to-island",
    onClick: onBack,
  });
}

/** Draw the 3-round progress dots (filled = finished, ring = current). */
export function drawRoundDots(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  total: number,
  currentIndex: number,
  color: number,
): void {
  g.clear();
  const gap = 30;
  const start = cx - ((total - 1) * gap) / 2;
  for (let i = 0; i < total; i += 1) {
    const x = start + i * gap;
    if (i < currentIndex) {
      g.fillStyle(color, 1);
      g.fillCircle(x, cy, 11);
      g.lineStyle(3, 0xffffff, 1);
      g.strokeCircle(x, cy, 11);
    } else if (i === currentIndex) {
      g.fillStyle(0xfffbf3, 1);
      g.fillCircle(x, cy, 14);
      g.lineStyle(5, color, 1);
      g.strokeCircle(x, cy, 14);
      g.fillStyle(color, 1);
      g.fillCircle(x, cy, 5);
    } else {
      g.fillStyle(0xffffff, 0.75);
      g.fillCircle(x, cy, 11);
      g.lineStyle(3, 0x8a7462, 0.4);
      g.strokeCircle(x, cy, 11);
    }
  }
}
