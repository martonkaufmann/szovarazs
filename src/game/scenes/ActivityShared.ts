import Phaser from "phaser";
import type { IslandDef } from "../../data/islands.ts";
import { gameState } from "../GameContext.ts";
import { addIconButton, hotspot, setPageBackdrop } from "../ui.ts";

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

export interface FactActionButtons {
  readonly replayBtn: Phaser.GameObjects.Container;
  readonly nextBtn: Phaser.GameObjects.Container;
  setEnabled(enabled: boolean): void;
}

/** Shared replay-speaker / next-fact buttons used by both science explorers. */
export function createFactActionButtons(
  scene: Phaser.Scene,
  opts: {
    replayHotspot: string;
    nextHotspot: string;
    onReplay: () => void;
    onNext: () => void;
  },
): FactActionButtons {
  const repC = scene.add.container(0, 0).setDepth(44);
  const rg = scene.add.graphics();
  rg.fillStyle(0x45bfb3, 1);
  rg.fillCircle(0, 0, 38);
  rg.lineStyle(3, 0x2f8c83, 1);
  rg.strokeCircle(0, 0, 38);
  const spImg = scene.add.image(0, 0, "ui:speaker").setDisplaySize(52, 52);
  repC.add([rg, spImg]);
  repC.setInteractive(new Phaser.Geom.Circle(0, 0, 40), Phaser.Geom.Circle.Contains);
  repC.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, opts.onReplay);

  const nextC = scene.add.container(0, 0).setDepth(44);
  const ng = scene.add.graphics();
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
  nextC.on(Phaser.Input.Events.GAMEOBJECT_POINTER_DOWN, opts.onNext);

  return {
    replayBtn: repC,
    nextBtn: nextC,
    setEnabled(enabled: boolean): void {
      for (const [btn, id] of [
        [repC, opts.replayHotspot],
        [nextC, opts.nextHotspot],
      ] as const) {
        btn.setVisible(enabled);
        if (enabled) {
          btn.setInteractive(new Phaser.Geom.Circle(0, 0, 40), Phaser.Geom.Circle.Contains);
          hotspot(scene, { id, x: btn.x, y: btn.y, r: 40 });
        } else {
          btn.disableInteractive();
          gameState.removeHotspot(id);
        }
      }
    },
  };
}
