import { expect, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const CHROME =
  process.env.SZ_CHROME ??
  "/var/home/user/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome";

/** Fast-but-real timing overrides (only honoured when test=1). */
export const FAST_QUERY =
  "?test=1&wakeMs=250&varazsHintMs=6000&huntHintMs=2500&nextDelayMs=350&bloomMs=450&roundDoneDelayMs=250&holdMs=300";

export function withQuery(extra: string): string {
  return `${FAST_QUERY}&${extra}`;
}

export interface HotspotInfo {
  id: string;
  x: number;
  y: number;
  r: number;
  meta?: Record<string, unknown>;
}

export async function getState(page: Page): Promise<any> {
  return page.evaluate(() => (window as any).__szovarazs.getState());
}

export async function clearAudioLog(page: Page): Promise<void> {
  await page.evaluate(() => (window as any).__szovarazs.clearAudioLog());
}

export async function screenPoint(page: Page, lx: number, ly: number): Promise<{ x: number; y: number; box: any }> {
  const box = await page.locator("#game-root canvas").boundingBox();
  if (!box) throw new Error("Canvas bounding box unavailable");
  return {
    x: box.x + (lx / 1280) * box.width,
    y: box.y + (ly / 720) * box.height,
    box,
  };
}

export async function hotspot(page: Page, id: string): Promise<HotspotInfo & { sx: number; sy: number; box: any }> {
  const st = await getState(page);
  const h = (st.hotspots as HotspotInfo[]).find((it) => it.id === id);
  if (!h) {
    throw new Error(`Hotspot "${id}" not found. Available: ${(st.hotspots as HotspotInfo[]).map((it) => it.id).join(", ")}`);
  }
  const p = await screenPoint(page, h.x, h.y);
  return { ...h, sx: p.x, sy: p.y, box: p.box };
}

export async function tapHotspot(page: Page, id: string): Promise<void> {
  const h = await hotspot(page, id);
  await page.mouse.click(h.sx, h.sy);
}

/**
 * Finger-safe magic sweep: drag along the rail BELOW the letters (never over
 * the tiles), so the hand never blocks the word. Uses the rail hotspot meta.
 */
export async function sweepWord(page: Page, graphemes?: string[]): Promise<void> {
  const st = await getState(page);
  const letters: string[] = graphemes ?? st.scene.graphemes;
  const rail = (st.hotspots as any[]).find((h) => h.id === "rail");
  if (!rail) throw new Error("Rail hotspot not found");
  const meta = rail.meta as { startX: number; endX: number; y: number };
  const tiles: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < letters.length; i += 1) tiles.push(await hotspot(page, `tile:${i}`));
  const start = await screenPoint(page, meta.startX, meta.y);
  const end = await screenPoint(page, meta.endX, meta.y);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (const t of tiles) {
    const p = await screenPoint(page, t.x, meta.y);
    await page.mouse.move(p.x, p.y, { steps: 4 });
  }
  await page.mouse.move(end.x, end.y, { steps: 2 });
  await page.mouse.up();
}

/** Tap tiles one by one left-to-right (with a tiny pause between taps). */
export async function tapTilesInOrder(page: Page, graphemes?: string[]): Promise<void> {
  const st = await getState(page);
  const letters: string[] = graphemes ?? st.scene.graphemes;
  for (let i = 0; i < letters.length; i += 1) {
    await tapHotspot(page, `tile:${i}`);
    await page.waitForTimeout(90);
  }
}

export async function waitScene(page: Page, name: string, timeout = 15_000): Promise<void> {
  await page.waitForFunction((n) => (window as any).__szovarazs?.getState().activeScene === n, name, { timeout });
}

export async function waitTitleReady(page: Page, timeout = 30_000): Promise<void> {
  await page.waitForFunction(() => (window as any).__szovarazsReady === true, null, { timeout });
  await page.waitForFunction(() => (window as any).__szovarazs?.getState().activeScene === "Title", null, { timeout });
}

export async function openApp(page: Page, query = FAST_QUERY): Promise<void> {
  await page.goto(`/${query}`, { waitUntil: "domcontentloaded" });
  await waitTitleReady(page);
}

export interface SeedWord {
  met?: boolean;
  summoned?: number;
  hinted?: number;
  recognitionCorrect?: number;
  recognitionWrong?: number;
  recognitionStreak?: number;
  lastPracticedAt?: number | null;
}

/** Seed localStorage progress before app scripts run (test-only convenience). */
export async function seedProgress(
  page: Page,
  islands: Record<string, Record<string, SeedWord>>,
  settings: Record<string, unknown> = {},
): Promise<void> {
  const state = { schemaVersion: 1, islands, settings, stats: { roundsCompleted: 0 } };
  await page.addInitScript((payload) => {
    window.localStorage.setItem("szovarazs.progress.v1", payload);
  }, JSON.stringify(state));
}

export async function wakeTitleToMap(page: Page): Promise<void> {
  await tapHotspot(page, "title-tap");
  await waitScene(page, "Map");
  await page.waitForTimeout(350);
}

export async function enterIsland(page: Page, islandId = "otthon"): Promise<void> {
  await tapHotspot(page, `island:${islandId}`);
  await waitScene(page, "Island");
  await page.waitForFunction(
    (id) => {
      const st = (window as any).__szovarazs.getState();
      return st.scene.scene === "Island" && st.scene.islandId === id;
    },
    islandId,
    { timeout: 10_000 },
  );
}

export async function enterActivity(page: Page, activity: "varazsszo" | "melyik-szo" | "kincskereso", expectedScene: string): Promise<void> {
  await tapHotspot(page, `activity:${activity}`);
  await waitScene(page, expectedScene);
  await page.waitForTimeout(900); // let cached audio preload + UI settle
}

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
export async function snap(page: Page, name: string): Promise<void> {
  const dir = join(root, "artifacts/screenshots");
  mkdirSync(dir, { recursive: true });
  await page.screenshot({ path: join(dir, `${name}.png`) });
}

/** Click the first hotspot matching a predicate. */
export async function tapWhere(page: Page, predicate: (h: HotspotInfo, all: HotspotInfo[]) => boolean): Promise<HotspotInfo> {
  const st = await getState(page);
  const all = st.hotspots as HotspotInfo[];
  const target = all.find((h) => predicate(h, all));
  if (!target) throw new Error(`No hotspot matches predicate. Have: ${all.map((h) => h.id).join(", ")}`);
  const p = await screenPoint(page, target.x, target.y);
  await page.mouse.click(p.x, p.y);
  return target;
}

export async function expectAudioContains(page: Page, entry: string): Promise<void> {
  await expect.poll(async () => (await getState(page)).audio.log as string[], { timeout: 12_000 }).toContain(entry);
}

/** Wait until a completed Varázsszó word has fully hatched and was recorded. */
export async function waitSummonRecorded(page: Page, wordId: string): Promise<void> {
  await page.waitForFunction(
    (id) => {
      const st = (window as any).__szovarazs.getState();
      const islandId = st.scene.islandId;
      return st.progress.islands[islandId]?.words[id]?.met === true && st.scene.completed === true;
    },
    wordId,
    { timeout: 15_000 },
  );
}
