import { test, expect, type Page } from "@playwright/test";
import {
  MODE_BAGS,
  dragCurrentOrderWord,
  enterIsland,
  enterIslandGame,
  expectAudioContains,
  getState,
  openApp,
  seedProgress,
  snap,
  traceWord,
  wakeTitleToMap,
} from "./helpers.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

function equalGaps(slots: Array<{ x: number }>): number | null {
  if (slots.length < 2) return null;
  const gaps = slots.slice(1).map((s, i) => Math.round((s.x - slots[i]!.x) * 10) / 10);
  for (const g of gaps) if (g !== gaps[0]) return null;
  return gaps[0]!;
}

test.describe("Finished word letter spacing", () => {
  test("tracing strip keeps equal-width cells and uniform letter gaps from start through completion (csiga)", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await seedProgress(
      page,
      { termeszet: {} },
      { unlockAll: true },
      { termeszet: { points: 0, modeBag: [...MODE_BAGS.traceFirst] } },
    );
    await openApp(page);
    await wakeTitleToMap(page);
    await enterIsland(page, "termeszet");
    await enterIslandGame(page);

    let st = await getState(page);
    expect(st.scene).toMatchObject({ mode: "trace", wordId: "csiga", graphemes: ["cs", "i", "g", "a"], completed: false });
    const initial = st.scene.traceSlots as Array<{ x: number; w: number; filled: boolean }>;
    expect(initial).toHaveLength(4);
    expect(new Set(initial.map((s) => s.w)).size).toBe(1);
    const initialGap = equalGaps(initial);
    expect(initialGap).not.toBeNull();
    expect(initialGap!).toBeGreaterThan(50);

    await traceWord(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 8000 });
    await expectAudioContains(page, "voice:word:csiga:slow");
    st = await getState(page);
    const after = st.scene.traceSlots as Array<{ x: number; w: number; filled: boolean }>;
    expect(after).toHaveLength(4);
    expect(after.every((s) => s.filled)).toBe(true);
    expect(new Set(after.map((s) => s.w)).size).toBe(1);
    const afterGap = equalGaps(after);
    expect(afterGap).not.toBeNull();
    expect(afterGap).toBe(initialGap);
    // No sylable squeeze: centers stay evenly spaced across the whole word.
    expect(after[3]!.x - after[0]!.x).toBeCloseTo(afterGap! * 3, 1);
    await snap(page, "spacing-01-trace-csiga-complete");
    expect(errors).toEqual([]);
  });

  test("ordering slot row keeps equal-width cells and uniform letter gaps at completion (csiga)", async ({ page }) => {
    test.setTimeout(120_000);
    const errors = trackErrors(page);
    await seedProgress(
      page,
      { termeszet: {} },
      { unlockAll: true },
      { termeszet: { points: 0, modeBag: [...MODE_BAGS.orderFirst] } },
    );
    await openApp(page);
    await wakeTitleToMap(page);
    await enterIsland(page, "termeszet");
    await enterIslandGame(page);

    let st = await getState(page);
    expect(st.scene).toMatchObject({ mode: "order", wordId: "csiga", graphemes: ["cs", "i", "g", "a"], completed: false });
    const slotsInitial = st.scene.orderSlots as Array<{ x: number; w: number; filled: boolean }>;
    const tilesInitial = st.scene.trayTiles as Array<{ w: number }>;
    expect(slotsInitial).toHaveLength(4);
    expect(new Set(slotsInitial.map((s) => s.w)).size).toBe(1);
    expect(new Set(tilesInitial.map((t) => t.w)).size).toBe(1);
    const initialGap = equalGaps(slotsInitial);
    expect(initialGap).not.toBeNull();

    await dragCurrentOrderWord(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 8000 });
    await expectAudioContains(page, "voice:word:csiga:slow");
    st = await getState(page);
    const after = st.scene.orderSlots as Array<{ x: number; w: number; filled: boolean }>;
    expect(after).toHaveLength(4);
    expect(after.every((s) => s.filled)).toBe(true);
    expect(new Set(after.map((s) => s.w)).size).toBe(1);
    const afterGap = equalGaps(after);
    expect(afterGap).not.toBeNull();
    expect(afterGap).toBe(initialGap);
    expect(after[3]!.x - after[0]!.x).toBeCloseTo(afterGap! * 3, 1);
    await snap(page, "spacing-02-order-csiga-complete");
    expect(errors).toEqual([]);
  });
});
