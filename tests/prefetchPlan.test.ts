import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { ISLANDS, ISLAND_BY_ID } from "../src/data/islands.ts";
import { ISLAND_WORDS } from "../src/data/words.ts";
import { TRACE_GLYPHS } from "../src/data/traceGlyphs.ts";
import { createFreshProgress, type ProgressState } from "../src/logic/progress.ts";
import { phonemeFile, phonemeSlug } from "../src/logic/tokenizer.ts";
import { ALL_CLIPS, ALL_SFX_IDS, wordNormalFile, wordPhraseFile, wordSlowFile } from "../src/data/clipScript.ts";
import { computePrefetchPlan } from "../src/logic/prefetchPlan.ts";
import {
  _resetBackgroundPrefetchForTests,
  BACKGROUND_PREFETCH_CONCURRENCY,
  loadImages,
  getBackgroundPrefetchStats,
  onBackgroundPrefetchStats,
  preloadInBackground,
  updateBackgroundPrefetch,
} from "../src/game/assetLoader.ts";

const root = join(import.meta.dirname, "..");
const pub = join(root, "public");

function stateWithUnlockAll(points: Record<string, number>, lastAt: Record<string, number> = {}): ProgressState {
  const s = createFreshProgress();
  s.settings.unlockAll = true;
  for (const isl of ISLANDS) {
    const p = points[isl.id] ?? 0;
    s.islandGoals[isl.id]!.points = p;
    const ts = lastAt[isl.id] ?? 0;
    for (const w of ISLAND_WORDS[isl.id]) {
      s.islands[isl.id]![w.id]!.lastPracticedAt = ts;
    }
  }
  return s;
}

describe("priority-tiered prefetch planner", () => {
  it("Tier 1 = started unfinished (1–4 pts) most recently played first; Tier 2 = other unlocked; Tier 3 = rest", () => {
    const state = stateWithUnlockAll(
      { otthon: 3, allatok: 2, finomsagok: 1, termeszet: 0, jatekok: 5, ruhak: 0 },
      { otthon: 1000, finomsagok: 2000, allatok: 5000, termeszet: 9000, jatekok: 9000 },
    );
    const plan = computePrefetchPlan(state);
    expect(plan.tierIslands[1]).toEqual(["allatok", "finomsagok", "otthon"]);

    const t2 = plan.tierIslands[2];
    expect(t2).not.toContain("allatok");
    expect(t2).not.toContain("otthon");
    // 0-point unlocked before completed 5-point islands.
    expect(t2[0]).toBe("termeszet"); // lowest index among remaining 0-pt islands
    const firstCompletedIdx = t2.findIndex((id) => (state.islandGoals[id]?.points ?? 0) >= 5);
    expect(firstCompletedIdx).toBeGreaterThan(0);

    // Items sorted non-decreasing by tier; tier islands match item tiers for island-tagged URLs.
    for (let i = 1; i < plan.items.length; i += 1) {
      expect(plan.items[i]!.tier).toBeGreaterThanOrEqual(plan.items[i - 1]!.tier);
    }
    const urlSet = new Set(plan.items.map((i) => i.url));
    expect(urlSet.size).toBe(plan.items.length); // deduplicated URLs

    // Boost option puts boosted island first.
    const boosted = computePrefetchPlan(state, { boostIslandId: "otthon" });
    expect(boosted.tierIslands[1][0]).toBe("otthon");
  });

  it("respects sequential unlock progression (unlockAll false)", () => {
    const s = createFreshProgress();
    s.settings.unlockAll = false;
    const p0 = computePrefetchPlan(s);
    expect(p0.tierIslands[1]).toEqual([]); // nothing started with 1–4 points
    expect(p0.tierIslands[2]).toEqual(["otthon"]); // only first island unlocked

    s.islandGoals.otthon!.points = 5; // completes island 0, unlocks island 1
    const p1 = computePrefetchPlan(s);
    expect(p1.tierIslands[1]).toEqual([]);
    expect(p1.tierIslands[2]).toEqual(["allatok", "otthon"]); // 0-pt unlocked before completed 5-pt
  });

  it("gives every Tier-1 island all gameplay textures, trace PNGs and voice/SFX files, and every planned URL exists on disk", () => {
    const state = stateWithUnlockAll({ otthon: 5, allatok: 2, finomsagok: 3 });
    const plan = computePrefetchPlan(state);
    const byUrl = new Map(plan.items.map((i) => [i.url, i] as const));

    for (const tier of [1, 2] as const) {
      for (const islandId of plan.tierIslands[tier]) {
        const island = ISLAND_BY_ID[islandId]!;
        const words = ISLAND_WORDS[islandId]!;
        const mustInclude = [
          `./assets/bg/${islandId}_awake.png`,
          `./assets/bg/${islandId}_sleeping.png`,
          `./assets/flaticon/islands/${island.icon}.png`,
        ];
        for (const w of words) {
          mustInclude.push(`./assets/flaticon/words/${w.id}.png`, `./assets/sprites/patches/${w.id}.png`);
          mustInclude.push(`./assets/audio/${wordSlowFile(w.id)}`, `./assets/audio/${wordNormalFile(w.id)}`, `./assets/audio/${wordPhraseFile(w.id)}`);
          mustInclude.push(`./assets/audio/sfx/${w.sfx}.mp3`);
          for (const g of w.graphemes) {
            mustInclude.push(`./assets/audio/${phonemeFile(g)}`);
            const gl = TRACE_GLYPHS[g]!;
            const slug = phonemeSlug(g);
            mustInclude.push(`./assets/trace/${slug}_ghost.png`);
            gl.strokes.forEach((_, i) => mustInclude.push(`./assets/trace/${slug}_s${i}.png`));
          }
        }
        for (const u of mustInclude) {
          const it = byUrl.get(u);
          expect(it, `missing planned URL ${u}`).toBeDefined();
          expect(it!.tier, `${u} tier`).toBeLessThanOrEqual(tier);
        }
      }
    }

    // The map ocean loop is warmed before Tier-2 island bulk so first-tap ambience starts promptly.
    const mapMusic = byUrl.get("./assets/audio/music/map.mp3");
    expect(mapMusic?.kind).toBe("http");
    expect(mapMusic?.tier).toBe(1);

    // Every planned URL points to an existing committed file in public/ (zero 404s).
    expect(plan.items.length).toBeGreaterThan(850);
    for (const it of plan.items) {
      const rel = it.url.replace(/^\.\//, "");
      expect(existsSync(join(pub, rel)), `missing on disk: ${rel}`).toBe(true);
      if (it.url.endsWith(".mp3")) expect(it.kind).toBe("http");
    }

    // Complete offline coverage: plan URLs ∪ SW shell categories must cover EVERY voice clip,
    // every SFX on disk (ALL_SFX_IDS exact), every background, trace PNG and music loop.
    const diskSfx = readdirSync(join(pub, "assets/audio/sfx")).filter((f) => f.endsWith(".mp3")).map((f) => f.slice(0, -4)).sort();
    expect([...ALL_SFX_IDS].sort()).toEqual(diskSfx);
    for (const sfx of ALL_SFX_IDS) {
      expect(byUrl.get(`./assets/audio/sfx/${sfx}.mp3`)?.tier).toBeLessThanOrEqual(3);
    }
    for (const c of ALL_CLIPS) {
      expect(byUrl.has(`./assets/audio/${c.file}`), `voice clip missing from plan: ${c.file}`).toBe(true);
    }
    for (const island of ISLANDS) {
      expect(byUrl.has(`./assets/bg/${island.id}_sleeping.png`)).toBe(true);
      expect(byUrl.has(`./assets/bg/${island.id}_awake.png`)).toBe(true);
    }
  });
});

class FakeImg {
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  src = "";
  static all: FakeImg[] = [];
  constructor() { FakeImg.all.push(this); }
}

describe("shared priority background scheduler", () => {
  beforeEach(() => {
    _resetBackgroundPrefetchForTests();
    FakeImg.all = [];
  });
  afterEach(() => {
    _resetBackgroundPrefetchForTests();
    vi.unstubAllGlobals();
  });

  it("drains strictly in plan order with bounded concurrency <= BACKGROUND_PREFETCH_CONCURRENCY and reports stats", async () => {
    let active = 0;
    let peak = 0;
    const startedUrls: string[] = [];
    const resolvers = new Map<string, () => void>();
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      startedUrls.push(url);
      active += 1;
      peak = Math.max(peak, active);
      return new Promise((resolve) => {
        resolvers.set(url, () => {
          active -= 1;
          resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(4)) });
        });
      });
    }));

    const items = [
      { id: "a", url: "/a.mp3", kind: "http" as const, tier: 1 as const },
      { id: "b", url: "/b.mp3", kind: "http" as const, tier: 1 as const },
      { id: "c", url: "/c.mp3", kind: "http" as const, tier: 1 as const },
      { id: "d", url: "/d.mp3", kind: "http" as const, tier: 1 as const },
      { id: "e", url: "/e.mp3", kind: "http" as const, tier: 2 as const },
    ];
    let lastStats = { pending: 0, running: 0, pendingTier1: 0 };
    onBackgroundPrefetchStats((s) => { lastStats = s; });
    const fakeTm = { exists: () => false } as unknown as Phaser.Textures.TextureManager;
    updateBackgroundPrefetch(fakeTm, items);

    expect(startedUrls).toEqual(["/a.mp3", "/b.mp3", "/c.mp3"]);
    expect(peak).toBe(BACKGROUND_PREFETCH_CONCURRENCY);
    expect(lastStats.pendingTier1).toBe(1); // 4 tier-1 items total, 3 running, 1 pending

    // Complete c out of order → next started must be d (still tier 1 before tier 2 e).
    resolvers.get("/b.mp3")!();
    await vi.waitFor(() => expect(startedUrls).toEqual(["/a.mp3", "/b.mp3", "/c.mp3", "/d.mp3"]));
    for (const u of ["/a.mp3", "/c.mp3", "/d.mp3"]) resolvers.get(u)!();
    await vi.waitFor(() => expect(startedUrls).toContain("/e.mp3"));
    resolvers.get("/e.mp3")!();
    await vi.waitFor(() => expect(lastStats.pending).toBe(0));
    expect(lastStats.pendingTier1).toBe(0);
    expect(peak).toBeLessThanOrEqual(BACKGROUND_PREFETCH_CONCURRENCY);
  });

  it("never blocks or duplicates foreground loadImages behind held background HTTP warm", async () => {
    vi.stubGlobal("Image", FakeImg);
    // Background HTTP fetch never resolves until released.
    let releaseFetch!: () => void;
    vi.stubGlobal("fetch", vi.fn(() => new Promise((resolve) => {
      releaseFetch = () => resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(2)) });
    })));
    const fakeTmKeys = new Set<string>();
    const fakeTm = {
      exists: (k: string) => fakeTmKeys.has(k),
      addImage: (k: string) => { fakeTmKeys.add(k); },
    } as unknown as Phaser.Textures.TextureManager;

    updateBackgroundPrefetch(fakeTm, [
      { id: "http1", url: "/slow.mp3", kind: "http", tier: 1 },
    ]);

    // Foreground texture request starts immediately despite held background fetch.
    const fg = loadImages(fakeTm, [{ key: "fg", url: "/fg.png" }]);
    const fgImg = FakeImg.all.find((i) => i.src === "/fg.png")!;
    expect(fgImg).toBeTruthy();
    fgImg.onload!();
    await expect(fg).resolves.toBeUndefined();

    // Foreground shares inFlight for a texture item already started by background queue.
    updateBackgroundPrefetch(fakeTm, [
      { id: "tex1", url: "/bg-tex.png", kind: "texture", tier: 1, textureKey: "sharedTex" },
    ]);
    const bgImgs = FakeImg.all.filter((i) => i.src === "/bg-tex.png");
    expect(bgImgs).toHaveLength(1);
    const fgShared = loadImages(fakeTm, [{ key: "sharedTex", url: "/bg-tex.png" }]);
    expect(FakeImg.all.filter((i) => i.src === "/bg-tex.png")).toHaveLength(1); // no duplicate Image!
    bgImgs[0]!.onload!();
    await expect(fgShared).resolves.toBeUndefined();

    releaseFetch();
  });
});

describe("shared scheduler in-flight dedupe and unified concurrency budget", () => {
  beforeEach(() => {
    _resetBackgroundPrefetchForTests();
    FakeImg.all = [];
  });
  afterEach(() => {
    _resetBackgroundPrefetchForTests();
    vi.unstubAllGlobals();
  });

  it("does not enqueue duplicate in-flight HTTP work when the plan is refreshed", async () => {
    const startedUrls: string[] = [];
    const resolvers = new Map<string, () => void>();
    vi.stubGlobal("fetch", vi.fn((url: string) => {
      startedUrls.push(url);
      return new Promise((resolve) => {
        resolvers.set(url, () => resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(2)) }));
      });
    }));
    const fakeTm = { exists: () => false } as unknown as Phaser.Textures.TextureManager;
    const base = [
      { id: "a", url: "/a.mp3", kind: "http" as const, tier: 1 as const },
      { id: "b", url: "/b.mp3", kind: "http" as const, tier: 1 as const },
      { id: "c", url: "/c.mp3", kind: "http" as const, tier: 1 as const },
    ];
    updateBackgroundPrefetch(fakeTm, base);
    expect(startedUrls).toEqual(["/a.mp3", "/b.mp3", "/c.mp3"]);

    // Refresh while all three are still in flight, adding one new item.
    updateBackgroundPrefetch(fakeTm, [...base, { id: "d", url: "/d.mp3", kind: "http" as const, tier: 1 as const }]);
    expect(startedUrls).toEqual(["/a.mp3", "/b.mp3", "/c.mp3"]);

    resolvers.get("/c.mp3")!();
    await vi.waitFor(() => expect(startedUrls).toEqual(["/a.mp3", "/b.mp3", "/c.mp3", "/d.mp3"]));
    for (const u of ["/a.mp3", "/b.mp3", "/d.mp3"]) resolvers.get(u)!();
    await vi.waitFor(() => {
      expect(getBackgroundPrefetchStats().pending).toBe(0);
      expect(getBackgroundPrefetchStats().running).toBe(0);
    });
  });

  it("shares one concurrency budget between the background plan and urgent trace prefetch", async () => {
    const resolvers = new Map<string, () => void>();
    vi.stubGlobal("fetch", vi.fn((url: string) => new Promise((resolve) => {
      resolvers.set(url, () => resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(2)) }));
    })));
    vi.stubGlobal("Image", FakeImg);
    const keys = new Set<string>();
    const fakeTm = {
      exists: (k: string) => keys.has(k),
      addImage: (k: string) => { keys.add(k); },
    } as unknown as Phaser.Textures.TextureManager;

    updateBackgroundPrefetch(fakeTm, [
      { id: "a", url: "/a.mp3", kind: "http", tier: 1 },
      { id: "b", url: "/b.mp3", kind: "http", tier: 1 },
      { id: "c", url: "/c.mp3", kind: "http", tier: 1 },
    ]);
    preloadInBackground(fakeTm, [
      { key: "t0", url: "/t0.png" },
      { key: "t1", url: "/t1.png" },
    ], { concurrency: 2 });
    // All three shared slots are busy, so no trace image starts yet.
    expect(FakeImg.all).toHaveLength(0);

    resolvers.get("/a.mp3")!();
    await vi.waitFor(() => expect(FakeImg.all).toHaveLength(1));
    resolvers.get("/b.mp3")!();
    await vi.waitFor(() => expect(FakeImg.all).toHaveLength(2));
    // Never exceed the shared 3-request budget.
    expect(getBackgroundPrefetchStats().running).toBeLessThanOrEqual(BACKGROUND_PREFETCH_CONCURRENCY);

    resolvers.get("/c.mp3")!();
    for (const img of [...FakeImg.all]) img.onload?.();
    await vi.waitFor(() => expect(getBackgroundPrefetchStats().pending).toBe(0));
  });
});
