/**
 * Pure, priority-tiered background prefetch planner (owner-approved order).
 *
 * Tier 1: started-but-unfinished islands (unlocked, 1–4 points), most recently
 *         practiced first, then the boosted/currently opened island if given.
 * Tier 2: all other unlocked islands (0-point unlocked first, then completed 5-point).
 * Tier 3: the rest — alternative map lushness stages, science explorer textures,
 *         trace PNGs of locked islands, and remaining voice/music audio.
 *
 * Mode policy ("texture" vs "http"):
 * - Small scene sprites/backgrounds/icons use "texture" (loaded straight into Phaser's
 *   TextureManager via the shared `inFlight` dedupe loader).
 * - Trace glyph PNGs and audio MP3s use "http" (fetch into HTTP/Service-Worker cache):
 *   trace textures keep their bounded 4-letter GPU window in IslandGameScene, and audio
 *   is cached as compressed MP3 bytes rather than decoding hundreds of AudioBuffers into RAM.
 */
import { ISLANDS, ISLAND_BY_ID, ISLAND_POINTS_NEEDED, type IslandId } from "../data/islands.ts";
import { ISLAND_WORDS } from "../data/words.ts";
import { TRACE_GLYPHS } from "../data/traceGlyphs.ts";
import { ALL_CLIPS, ALL_SFX_IDS, wordNormalFile, wordPhraseFile, wordSlowFile } from "../data/clipScript.ts";
import { isIslandUnlocked, islandPoints, wordProgress, type ProgressState } from "./progress.ts";
import { phonemeFile, phonemeSlug } from "./tokenizer.ts";
import { SPACE_ICON_FILES } from "../data/solarSystem.ts";

export type PrefetchTier = 1 | 2 | 3;
export type PrefetchWarmKind = "texture" | "http";

export interface PrefetchPlanItem {
  readonly id: string;
  readonly url: string;
  readonly kind: PrefetchWarmKind;
  readonly tier: PrefetchTier;
  readonly textureKey?: string;
}

export interface PrefetchPlan {
  readonly items: readonly PrefetchPlanItem[];
  readonly tierIslands: Readonly<Record<1 | 2, readonly IslandId[]>>;
}

function lastPracticedForIsland(state: ProgressState, islandId: IslandId): number {
  let latest = 0;
  for (const w of ISLAND_WORDS[islandId] ?? []) {
    const ts = wordProgress(state, w.id).lastPracticedAt;
    if (typeof ts === "number" && Number.isFinite(ts) && ts > latest) latest = ts;
  }
  return latest;
}

export function computePrefetchPlan(state: ProgressState, opts?: { boostIslandId?: IslandId }): PrefetchPlan {
  const items: PrefetchPlanItem[] = [];
  const seenUrls = new Set<string>();

  const push = (
    url: string,
    kind: PrefetchWarmKind,
    tier: PrefetchTier,
    textureKey?: string,
  ): void => {
    if (seenUrls.has(url)) return;
    seenUrls.add(url);
    items.push({
      id: `${kind}:${url}`,
      url,
      kind,
      tier,
      ...(textureKey ? { textureKey } : {}),
    });
  };

  const pushIsland = (islandId: IslandId, tier: PrefetchTier): void => {
    const island = ISLAND_BY_ID[islandId];
    const words = ISLAND_WORDS[islandId] ?? [];
    // 1) Hub & mini-game image textures (shared keys with scene critical refs).
    push(`./assets/bg/${islandId}_awake.png`, "texture", tier, `bg:${islandId}_awake`);
    push(`./assets/bg/${islandId}_sleeping.png`, "texture", tier, `bg:${islandId}_sleeping`);
    push(`./assets/flaticon/islands/${island.icon}.png`, "texture", tier, `island:${island.icon}`);
    for (const w of words) push(`./assets/flaticon/words/${w.id}.png`, "texture", tier, `wordimg:${w.id}`);
    for (const w of words) push(`./assets/sprites/patches/${w.id}.png`, "texture", tier, `patch:${w.id}`);

    // 2) Trace glyph PNGs into HTTP/SW cache (not TextureManager).
    for (const w of words) {
      for (const g of w.graphemes) {
        const glyph = TRACE_GLYPHS[g];
        if (!glyph) continue;
        const slug = phonemeSlug(g);
        push(`./assets/trace/${slug}_ghost.png`, "http", tier);
        glyph.strokes.forEach((_, i) => push(`./assets/trace/${slug}_s${i}.png`, "http", tier));
      }
    }

    // 3) Compressed phoneme + word voice MP3s and word SFX into HTTP/SW cache (no AudioBuffer decode).
    const graphemes = new Set<string>();
    for (const w of words) for (const g of w.graphemes) graphemes.add(g);
    for (const g of graphemes) push(`./assets/audio/${phonemeFile(g)}`, "http", tier);
    for (const w of words) {
      push(`./assets/audio/${wordNormalFile(w.id)}`, "http", tier);
      push(`./assets/audio/${wordSlowFile(w.id)}`, "http", tier);
      push(`./assets/audio/${wordPhraseFile(w.id)}`, "http", tier);
      push(`./assets/audio/sfx/${w.sfx}.mp3`, "http", tier);
    }
  };

  // Tier 1: started but unfinished (1–4 points), most recently practiced first, then boosted island first.
  const t1Ids = ISLANDS
    .filter((i) => isIslandUnlocked(state, i.id))
    .map((i) => ({ id: i.id, points: islandPoints(state, i.id), index: i.index, last: lastPracticedForIsland(state, i.id) }))
    .filter((x) => x.points >= 1 && x.points < ISLAND_POINTS_NEEDED)
    .sort((a, b) => b.last - a.last || a.index - b.index)
    .map((x) => x.id);

  const placed = new Set<IslandId>();
  const tier1Final: IslandId[] = [];
  if (opts?.boostIslandId && isIslandUnlocked(state, opts.boostIslandId)) {
    tier1Final.push(opts.boostIslandId);
    placed.add(opts.boostIslandId);
  }
  for (const id of t1Ids) {
    if (placed.has(id)) continue;
    tier1Final.push(id);
    placed.add(id);
  }
  for (const id of tier1Final) pushIsland(id, 1);

  // The tiny map ocean loop is needed on the very first tap, so warm it before
  // the bulk of Tier-2 island audio. It is deduped from the music loop below.
  push("./assets/audio/music/map.mp3", "http", 1);

  // Tier 2: remaining unlocked islands — 0-point unlocked first, then completed (>=5 points).
  const t2Ids = ISLANDS
    .filter((i) => isIslandUnlocked(state, i.id) && !placed.has(i.id))
    .sort((a, b) => {
      const aZero = islandPoints(state, a.id) === 0 ? 0 : 1;
      const bZero = islandPoints(state, b.id) === 0 ? 0 : 1;
      return aZero - bZero || a.index - b.index;
    })
    .map((i) => i.id);
  for (const id of t2Ids) pushIsland(id, 2);

  // Tier 3: everything else.
  for (const island of ISLANDS) {
    // Word pictures, ground patches and island icons not already warmed in Tiers 1–2:
    // warm via HTTP/SW cache ("http") so offline & later taps load instantly without
    // retaining hundreds of decoded 512×512 sprites in RAM.
    push(`./assets/bg/${island.id}_sleeping.png`, "http", 3);
    push(`./assets/bg/${island.id}_awake.png`, "http", 3);
    push(`./assets/flaticon/islands/${island.icon}.png`, "http", 3);
    for (const w of ISLAND_WORDS[island.id] ?? []) {
      push(`./assets/flaticon/words/${w.id}.png`, "http", 3);
      push(`./assets/sprites/patches/${w.id}.png`, "http", 3);
    }
    push(`./assets/sprites/map/${island.id}_locked.png`, "texture", 3, `mapArt:${island.id}_locked`);
    for (let s = 0; s <= 5; s += 1) {
      push(`./assets/sprites/map/${island.id}_s${s}.png`, "texture", 3, `mapArt:${island.id}_s${s}`);
    }
  }
  push("./assets/sprites/map/cloud.png", "texture", 3, "mapArt:cloud");
  push("./assets/sprites/map/wave-strip.png", "texture", 3, "mapArt:wave-strip");
  push("./assets/sprites/map/glow.png", "texture", 3, "mapArt:glow");
  push("./assets/sprites/map/sun-rays.png", "texture", 3, "mapArt:sun-rays");
  push("./assets/sprites/map/sun-core.png", "texture", 3, "mapArt:sun-core");
  push("./assets/sprites/map/boat.png", "texture", 3, "mapArt:boat");

  push("./assets/bg/space.png", "texture", 3, "bg:space");
  for (const icon of SPACE_ICON_FILES) {
    push(`./assets/flaticon/space/${icon}.png`, "texture", 3, `spaceArt:${icon}`);
  }
  push("./assets/bg/earth_layers.png", "texture", 3, "bg:earth_layers");
  push("./assets/flaticon/ui/telescope.png", "texture", 3, "ui:telescope");
  push("./assets/flaticon/ui/earth_layers.png", "texture", 3, "ui:earth_layers");

  // Trace PNGs for any still-locked islands' graphemes not already covered.
  for (const island of ISLANDS) {
    for (const w of ISLAND_WORDS[island.id] ?? []) {
      for (const g of w.graphemes) {
        const glyph = TRACE_GLYPHS[g];
        if (!glyph) continue;
        const slug = phonemeSlug(g);
        push(`./assets/trace/${slug}_ghost.png`, "http", 3);
        glyph.strokes.forEach((_, i) => push(`./assets/trace/${slug}_s${i}.png`, "http", 3));
      }
    }
  }

  // All remaining voice clips from ALL_CLIPS (deduped via seenUrls), plus island & map music loops.
  for (const c of ALL_CLIPS) {
    push(`./assets/audio/${c.file}`, "http", 3);
  }
  for (const sfx of ALL_SFX_IDS) {
    push(`./assets/audio/sfx/${sfx}.mp3`, "http", 3);
  }
  for (const m of ["map", ...ISLANDS.map((i) => i.id)]) {
    push(`./assets/audio/music/${m}.mp3`, "http", 3);
  }

  return {
    items,
    tierIslands: { 1: tier1Final, 2: t2Ids },
  };
}
