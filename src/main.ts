import "./styles/main.css";
import Phaser from "phaser";
import { gameState, type ArtManifest } from "./game/GameContext.ts";
import type { AudioManifest } from "./audio/AudioEngine.ts";
import { BootScene } from "./game/scenes/BootScene.ts";
import { MapScene } from "./game/scenes/MapScene.ts";
import { IslandScene } from "./game/scenes/IslandScene.ts";
import { IslandGameScene } from "./game/scenes/IslandGameScene.ts";
import { StickerAlbumScene } from "./game/scenes/StickerAlbumScene.ts";
import { SolarSystemScene } from "./game/scenes/SolarSystemScene.ts";
import { EarthLayersScene } from "./game/scenes/EarthLayersScene.ts";
import { createAdultCorner } from "./ui/adultCorner.ts";
import { initInstallPrompt } from "./pwa/installPrompt.ts";
import { installNavigationLock } from "./pwa/navigationLock.ts";
import { initServiceWorker } from "./pwa/registerSW.ts";
import { installLandscape } from "./pwa/landscape.ts";
import { restartSceneWarm } from "./game/sceneNav.ts";
import { UI_CLIPS } from "./data/clipScript.ts";

function assetUrl(path: string): string {
  return new URL(`./${path}`, document.baseURI).href;
}

async function loadJson<T>(path: string, earlyFetch?: Promise<Response>): Promise<T> {
  const res = earlyFetch ? await earlyFetch : await fetch(assetUrl(path));
  if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
  return (await res.json()) as T;
}

function showBootError(err: unknown): void {
  const loader = document.getElementById("boot-loader");
  if (!loader) return;
  loader.replaceChildren();
  const title = document.createElement("div");
  title.className = "boot-title";
  title.textContent = "Hoppá!";
  const msg = document.createElement("p");
  msg.className = "boot-note";
  msg.textContent = "Nem sikerült betölteni a játékot. Töltsd újra az oldalt!";
  const detail = document.createElement("p");
  detail.className = "boot-note";
  detail.style.fontSize = "0.78rem";
  detail.textContent = String((err as Error)?.message ?? err);
  loader.append(title, msg, detail);
}

async function boot(): Promise<void> {
  try {
    // Manifest fetches start inline in <head> (in parallel with JS download); fall back to direct fetch.
    const early = (window as unknown as {
      __bootJsonFetches?: { art: Promise<Response>; audio: Promise<Response> };
    }).__bootJsonFetches;
    const [art, audioManifest] = await Promise.all([
      loadJson<ArtManifest>("assets/art-manifest.json", early?.art),
      loadJson<AudioManifest>("assets/audio/manifest.json", early?.audio),
    ]);
    gameState.art = art;
    gameState.audio.configure(audioManifest);
    gameState.init();
    gameState.installTestHook();
    initInstallPrompt();

    const adult = createAdultCorner();
    gameState.openAdultGate = () => adult.openGate();

    // E2E builds render with Canvas 2D and unsmoothed frame deltas so timers and
    // pointer input track wall time on software-rendered CI runners.
    const isE2EBuild = import.meta.env.VITE_E2E === "1";
    const game = new Phaser.Game({
      type: isE2EBuild ? Phaser.CANVAS : Phaser.AUTO,
      width: 1280,
      height: 720,
      parent: "game-root",
      backgroundColor: "#FFF4DE",
      banner: false,
      disableContextMenu: true,
      audio: { noAudio: true },
      scale: {
        mode: Phaser.Scale.FIT,
        // CSS centers every canvas so a rotated portrait fallback cannot confuse margin math.
        autoCenter: Phaser.Scale.NO_CENTER,
        width: 1280,
        height: 720,
        expandParent: false,
        // Fullscreen the whole #app so backdrop gradients and the rotated stage stay visible.
        fullscreenTarget: "app",
      },
      render: {
        antialias: true,
        roundPixels: false,
      },
      fps: {
        smoothStep: !isE2EBuild,
      },
      input: {
        activePointers: 2,
      },
      scene: [BootScene, MapScene, IslandScene, IslandGameScene, StickerAlbumScene, SolarSystemScene, EarthLayersScene],
    });

    installLandscape(game);

    // After an adult structural change (reset / unlock-all toggle) rebuild the
    // currently visible scene.
    gameState.refreshAfterAdult = () => {
      const active = game.scene.getScenes(true)[0];
      if (!active) return;
      const key = active.scene.key;
      if (key === "Map" || key === "Island" || key === "StickerAlbum") {
        const data = { ...gameState.sceneContext.data };
        restartSceneWarm(active, key, data);
      }
    };

    // Pause Phaser input while any adult modal dialog is open so clicks on
    // dialog buttons can never leak through to scenes underneath.
    gameState.onModalChange = (open) => {
      for (const scene of game.scene.getScenes(false)) {
        const plugin = (scene as unknown as { input?: { enabled: boolean } }).input;
        if (plugin) plugin.enabled = !open;
      }
    };

    // Safety net: every pointer/touch gesture retries Web Audio unlock until the
    // context is actually running, so audio recovers even if the first tap was unusual.
    let storagePersistRequested = false;
    const unlockOnFirstGesture = (): void => {
      if (!storagePersistRequested) {
        storagePersistRequested = true;
        try {
          if (navigator.storage?.persist) void navigator.storage.persist().catch(() => false);
        } catch {
          /* best-effort */
        }
      }
      if (gameState.audio.isReady()) {
        document.removeEventListener("pointerdown", unlockOnFirstGesture, true);
        return;
      }
      void gameState.audio.unlock().then(() => {
        gameState.audio.applySettings(gameState.progress.settings);
        gameState.audio.preload(UI_CLIPS.map((c) => c.key));
        gameState.audio.resumeMusicIfNeeded();
        if (gameState.audio.isReady()) {
          document.removeEventListener("pointerdown", unlockOnFirstGesture, true);
        }
      });
    };
    document.addEventListener("pointerdown", unlockOnFirstGesture, true);

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) gameState.audio.pauseForBackground();
      else gameState.audio.resumeFromBackground();
    });

    initServiceWorker();
  } catch (err) {
    console.error(err);
    showBootError(err);
  }
}

// Install before boot() awaits anything so browser Back/Forward never changes
// screens or leaves the app, even during the initial loading phase.
installNavigationLock();
void boot();
