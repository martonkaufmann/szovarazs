// Shared mutable game state + hotspot registry for E2E tests.
// Kept framework-free (no Phaser imports) so DOM modules can use it too.
import { AudioEngine } from "../audio/AudioEngine.ts";
import type { IslandId } from "../data/islands.ts";
import { ISLAND_BY_ID, ISLANDS, ISLAND_POINTS_NEEDED } from "../data/islands.ts";
import { ISLAND_WORDS, WORD_BY_ID, type WordDef } from "../data/words.ts";
import {
  completeWordChallenge,
  completeRound,
  createFreshProgress,
  islandGoal,
  isIslandUnlocked,
  loadProgress,
  recordSummon,
  resetProgress,
  saveProgress,
  checkStorageWritable,
  updateSettings,
  wordProgress,
  type ProgressState,
  type Settings,
} from "../logic/progress.ts";
import { IS_TEST_MODE } from "./timing.ts";

export interface ArtManifest {
  fx: string[];
  mapSprites: Array<{ name: string; w: number; h: number }>;
}

export interface Hotspot {
  id: string;
  x: number;
  y: number;
  r: number;
  meta?: Record<string, unknown>;
}

export interface SceneRegistration {
  key: string;
  data: Record<string, unknown>;
}

type StructuralListener = () => void;

class GameState {
  progress: ProgressState = createFreshProgress();
  art: ArtManifest | null = null;
  audio = new AudioEngine();
  hotspots = new Map<string, Hotspot>();
  private hotspotScene = "";
  sceneSnapshot: Record<string, unknown> = { scene: "Boot" };
  sceneContext: SceneRegistration = { key: "Boot", data: {} };
  recentlyUnlocked: IslandId | null = null;
  mapGreeted = false;
  albumGreeted = false;
  openAdultGate: () => void = () => {};
  refreshAfterAdult: () => void = () => {};
  /** Set by main: called when any adult dialog opens/closes so Phaser input can be paused. */
  onModalChange: ((open: boolean) => void) | null = null;
  private structuralListeners: StructuralListener[] = [];
  storageSaveFailed = false;
  private storageListeners = new Set<(failed: boolean) => void>();

  init(): void {
    this.progress = loadProgress();
    this.audio.applySettings(this.progress.settings);
    this.storageSaveFailed = !checkStorageWritable();
  }

  setProgress(next: ProgressState): void {
    this.progress = next;
    // saveProgress writes the complete snapshot, so a later successful write also
    // persists any changes accumulated while storage was temporarily failing.
    const ok = saveProgress(next);
    this.setStorageFailed(!ok);
  }

  onStorageStatusChange(fn: (failed: boolean) => void): () => void {
    this.storageListeners.add(fn);
    return () => {
      this.storageListeners.delete(fn);
    };
  }

  private setStorageFailed(failed: boolean): void {
    if (this.storageSaveFailed === failed) return;
    this.storageSaveFailed = failed;
    for (const fn of this.storageListeners) fn(failed);
  }

  /** Awaken/summon a word (with optional hint) without awarding island points. */
  recordSummon(wordId: string, opts: { hinted?: boolean } = {}): ProgressState {
    const word = WORD_BY_ID[wordId];
    if (!word) return this.progress;
    const after = recordSummon(this.progress, wordId, { ...opts, now: Date.now() });
    this.setProgress(after);
    return after;
  }

  /**
   * One completed word challenge in the unified island game: awakens the word
   * and awards one island point ONLY when this completion newly awakened a word
   * below 5 points. Both are persisted once; crossing 5 points queues the
   * next-island Map celebration.
   */
  completeChallenge(
    islandId: IslandId,
    wordId: string,
    opts: { hinted?: boolean; awardPoint?: boolean } = {},
  ): ProgressState {
    const before = this.progress;
    const after = completeWordChallenge(before, islandId, wordId, {
      hinted: opts.hinted,
      awardPoint: opts.awardPoint,
      now: Date.now(),
    });
    this.setProgress(after);
    const island = ISLAND_BY_ID[islandId];
    const nextIsland = ISLANDS[island.index + 1];
    if (!this.progress.settings.unlockAll && nextIsland && !isIslandUnlocked(before, nextIsland.id) && isIslandUnlocked(after, nextIsland.id)) {
      this.recentlyUnlocked = nextIsland.id;
    }
    return after;
  }

  completeRound(): void {
    this.setProgress(completeRound(this.progress));
  }

  updateSettings(patch: Partial<Settings>): void {
    const after = updateSettings(this.progress, patch);
    this.setProgress(after);
    this.audio.applySettings(after.settings);
  }

  resetProgress(): void {
    const after = resetProgress(this.progress);
    this.setProgress(after);
    this.audio.applySettings(after.settings);
    this.recentlyUnlocked = null;
  }

  markStructuralChange(): void {
    for (const fn of this.structuralListeners) fn();
  }

  onStructuralChange(fn: StructuralListener): () => void {
    this.structuralListeners.push(fn);
    return () => {
      this.structuralListeners = this.structuralListeners.filter((f) => f !== fn);
    };
  }

  metWords(islandId: IslandId): WordDef[] {
    return ISLAND_WORDS[islandId].filter((w) => wordProgress(this.progress, w.id).met);
  }

  // ── Hotspot registry (test hook) ─────────────────────────────────────────
  private ensureHotspotScene(sceneKey: string): void {
    if (this.hotspotScene !== sceneKey) {
      this.hotspots.clear();
      this.hotspotScene = sceneKey;
    }
  }

  addHotspot(sceneKey: string, item: Hotspot): void {
    this.ensureHotspotScene(sceneKey);
    this.hotspots.set(item.id, item);
  }

  registerHotspots(sceneKey: string, items: Hotspot[]): void {
    this.ensureHotspotScene(sceneKey);
    const keep = new Set(items.map((i) => i.id));
    for (const key of [...this.hotspots.keys()]) {
      if (!keep.has(key)) this.hotspots.delete(key);
    }
    for (const item of items) this.hotspots.set(item.id, item);
  }

  updateHotspot(id: string, patch: Partial<Hotspot>): void {
    const existing = this.hotspots.get(id);
    if (existing) this.hotspots.set(id, { ...existing, ...patch });
  }

  removeHotspot(id: string): void {
    this.hotspots.delete(id);
  }

  clearHotspots(sceneKey: string): void {
    if (this.hotspotScene === sceneKey) {
      this.hotspots.clear();
      this.hotspotScene = "";
    }
  }

  setSnapshot(sceneKey: string, data: Record<string, unknown>): void {
    this.sceneSnapshot = { scene: sceneKey, ...data };
  }

  patchSnapshot(patch: Record<string, unknown>): void {
    this.sceneSnapshot = { ...this.sceneSnapshot, ...patch };
  }

  /** Read-only state dump for Playwright test hook. */
  dump(): Record<string, unknown> {
    const islands: Record<string, unknown> = {};
    for (const island of ISLANDS) {
      const words: Record<string, { met: boolean; summoned: number; hinted: number }> = {};
      for (const w of ISLAND_WORDS[island.id]) {
        const wp = wordProgress(this.progress, w.id);
        words[w.id] = { met: wp.met, summoned: wp.summoned, hinted: wp.hinted };
      }
      const goal = islandGoal(this.progress, island.id);
      islands[island.id] = {
        met: ISLAND_WORDS[island.id].filter((w) => wordProgress(this.progress, w.id).met).length,
        unlocked: isIslandUnlocked(this.progress, island.id),
        points: goal.points,
        modeBag: [...goal.modeBag],
        words,
      };
    }
    return {
      activeScene: this.sceneContext.key,
      scene: this.sceneSnapshot,
      hotspots: [...this.hotspots.values()],
      progress: {
        schemaVersion: this.progress.schemaVersion,
        islands,
        settings: this.progress.settings,
        stats: this.progress.stats,
        islandPointsNeeded: ISLAND_POINTS_NEEDED,
      },
      audio: { unlocked: this.audio.unlocked, log: this.audio.log },
      recentlyUnlocked: this.recentlyUnlocked,
    };
  }

  installTestHook(): void {
    if (!IS_TEST_MODE && !import.meta.env.DEV) return;
    window.addEventListener("error", (ev) => {
      const w = window as unknown as { __szovarazsErrors?: string[] };
      w.__szovarazsErrors ??= [];
      w.__szovarazsErrors.push(String(ev.message ?? ev.error ?? "error"));
    });
    window.addEventListener("unhandledrejection", (ev) => {
      const w = window as unknown as { __szovarazsErrors?: string[] };
      w.__szovarazsErrors ??= [];
      w.__szovarazsErrors.push(String(ev.reason ?? "rejection"));
    });
    const hook = {
      getState: () => this.dump(),
      getHotspot: (id: string) => this.hotspots.get(id) ?? null,
      clearAudioLog: () => {
        this.audio.log.length = 0;
      },
    };
    (window as unknown as { __szovarazs?: typeof hook }).__szovarazs = hook;
  }
}

export const gameState = new GameState();
