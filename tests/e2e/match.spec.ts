import { test, expect, type Page } from "@playwright/test";
import { ISLAND_WORDS } from "../../src/data/words.ts";
import {
  MODE_BAGS,
  clearAudioLog,
  enterIsland,
  enterIslandGame,
  expectAudioContains,
  getState,
  openApp,
  pickCorrectMatchImage,
  seedProgress,
  snap,
  tapHotspot,
  waitScene,
} from "./helpers.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

test.describe("Word-to-picture match mini-game", () => {
  test("uppercase word, 3 unlabeled pictures, tap-to-hear hint, wrong retry, silent idle hint, reveal, point and awakening", async ({ page }) => {
    test.setTimeout(180_000);
    const errors = trackErrors(page);
    await seedProgress(page, { otthon: {} }, {}, { otthon: { points: 0, modeBag: [...MODE_BAGS.matchFirst] } });
    await openApp(page, "?test=1&wakeMs=250&varazsHintMs=6000&nextDelayMs=5000&holdMs=300");
      await enterIsland(page, "otthon");
    await enterIslandGame(page);

    let st = await getState(page);
    expect(st.scene).toMatchObject({
      mode: "match",
      index: 0,
      roundLength: 3,
      roundStartPoints: 0,
      points: 0,
      targetPoints: 5,
      practiceRound: false,
      roundIds: ["anya", "apa", "baba"],
      roundModes: ["match", "match", "order"],
      wordId: "anya",
      text: "anya",
      completed: false,
      hinted: false,
      matchLocked: false,
      matchWrongTries: 0,
      matchHintActive: false,
    });
    const choices = st.scene.matchChoices as Array<{ id: string; wordId: string; x: number; y: number }>;
    expect(choices).toHaveLength(3);
    expect(new Set(choices.map((c) => c.id)).size).toBe(3);
    expect(choices.map((c) => c.id)).toContain("anya");
    const allowed = ISLAND_WORDS.otthon.map((w) => w.id);
    for (const c of choices) {
      expect(allowed).toContain(c.id);
      expect(c.y).toBe(418);
    }
    expect(choices.map((c) => Math.round(c.x)).sort((a, b) => a - b)).toEqual([290, 640, 990]);
    expect(st.scene.matchWord).toMatchObject({ x: 640, y: 136 });
    expect(st.hotspots.some((h: any) => h.id === "match-word")).toBe(true);
    expect(st.hotspots.some((h: any) => h.id === "match-speaker")).toBe(true);
    for (const c of choices) {
      expect(st.hotspots.some((h: any) => h.id === `match-choice:${c.id}`)).toBe(true);
    }

    // The one-time spoken instruction explains the task without speaking the target word.
    await expectAudioContains(page, "voice:ui:intro_kincskereso");
    await page.waitForTimeout(200);
    st = await getState(page);
    expect((st.audio.log as string[]).filter((l) => l === "voice:word:anya:normal")).toEqual([]);
    await snap(page, "match-01-start");

    // Tapping the word or speaker pronounces it and counts as a hint, never losing a point.
    await clearAudioLog(page);
    await tapHotspot(page, "match-word");
    await expectAudioContains(page, "voice:word:anya:normal");
    st = await getState(page);
    expect(st.scene.hinted).toBe(true);
    expect(st.scene.hintsShown).toBeGreaterThanOrEqual(1);
    expect(st.scene.points).toBe(0);
    expect(st.progress.islands.otthon.words.anya.met).toBe(false);
    await clearAudioLog(page);
    await tapHotspot(page, "match-speaker");
    await expectAudioContains(page, "voice:word:anya:normal");
    await snap(page, "match-02-word-hint");

    // Wrong picture: wiggles and says what the tapped picture is, retry available, no progress change.
    const wrong = choices.find((c) => c.id !== "anya")!;
    await clearAudioLog(page);
    await tapHotspot(page, `match-choice:${wrong.id}`);
    await expectAudioContains(page, `voice:word:${wrong.id}:normal`);
    await page.waitForFunction(
      () => {
        const s = (window as any).__szovarazs.getState().scene;
        return s.matchWrongTries === 1 && !s.matchLocked;
      },
      null,
      { timeout: 5000 },
    );
    st = await getState(page);
    expect(st.scene.completed).toBe(false);
    expect(st.scene.points).toBe(0);
    expect(st.progress.islands.otthon.words.anya.met).toBe(false);
    expect((st.audio.log as string[]).includes("voice:word:anya:normal")).toBe(false);
    await snap(page, "match-03-wrong-retry");

    // The other wrong picture speaks its own word too.
    const wrong2 = choices.find((c) => c.id !== "anya" && c.id !== wrong.id)!;
    await clearAudioLog(page);
    await tapHotspot(page, `match-choice:${wrong2.id}`);
    await expectAudioContains(page, `voice:word:${wrong2.id}:normal`);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.matchWrongTries === 2 && !(window as any).__szovarazs.getState().scene.matchLocked, null, { timeout: 5000 });
    // Second wrong pick shows the top-icon hand hint immediately without counting a hint.
    let handState = await getState(page);
    expect(handState.scene.hintsShown).toBe(st.scene.hintsShown);
    expect(handState.scene.topHintTarget).toBe("match-speaker");
    expect(handState.scene.topHintHandActive).toBe(true);

    // Idle hint is silent visual only: pulses the correct card ring + word card, no auto-complete.
    const hintsBeforeIdle = st.scene.hintsShown as number;
    await clearAudioLog(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.matchHintActive === true, null, { timeout: 9000 });
    await page.waitForTimeout(250);
    st = await getState(page);
    expect(st.scene.hintsShown).toBeGreaterThan(hintsBeforeIdle);
    expect(st.scene.completed).toBe(false);
    expect(st.scene.points).toBe(0);
    expect(st.scene.topHintTarget).toBe("match-speaker");
    expect(st.scene.topHintHandActive).toBe(true);
    expect((st.audio.log as string[]).filter((l) => l.startsWith("ph:") || l.startsWith("voice:"))).toEqual([]);
    await snap(page, "match-04-idle-hint");

    // Correct picture: point + awakening saved immediately, then reveal audio and hotspot.
    await clearAudioLog(page);
    await tapHotspot(page, "match-choice:anya");
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 5000 });
    st = await getState(page);
    expect(st.scene.points).toBe(1);
    expect(st.scene.matchHintActive).toBe(false);
    expect(st.scene.topHintTarget).toBeNull();
    expect(st.scene.topHintHandActive).toBe(false);
    expect(st.progress.islands.otthon.points).toBe(1);
    expect(st.progress.islands.otthon.words.anya.met).toBe(true);
    const saved = await page.evaluate(() => JSON.parse(window.localStorage.getItem("szovarazs.progress.v2") ?? "{}"));
    expect(saved.islandGoals.otthon.points).toBe(1);
    expect(saved.islands.otthon.anya.met).toBe(true);

    // Tapping the just-chosen picture while the required completion phrase audio
    // is playing must not interrupt it or prevent the next-arrow prompt from appearing.
    await page.waitForFunction(() => (window as any).__szovarazs.getState().audio.log.includes("voice:word:anya:phrase"), null, { timeout: 3000 });
    await tapHotspot(page, "match-choice:anya");

    await page.waitForFunction(() => ((window as any).__szovarazs.getState().scene.fireworksPlayed ?? 0) >= 1, null, { timeout: 6000 });
    await page.waitForTimeout(550);
    await snap(page, "fireworks-03-match-reveal");
    await expect
      .poll(async () => (await getState(page)).hotspots.some((h: any) => h.id === "object-hatched"), { timeout: 5000 })
      .toBe(true);
    st = await getState(page);
    const hatched = st.hotspots.find((h: any) => h.id === "object-hatched");
    const anyaChoice = choices.find((c) => c.id === "anya")!;
    expect(hatched).toMatchObject({ x: anyaChoice.x, y: anyaChoice.y });
    expect(st.scene.fireworksPlayed).toBe(1);
    await expectAudioContains(page, "voice:word:anya:phrase");
    await expectAudioContains(page, "sfx:ui_hatch");
    await expectAudioContains(page, "sfx:twinkle");
    await expectAudioContains(page, "sfx:ui_sparkle");
    await expect
      .poll(async () => ((await getState(page)).audio.log as string[]).filter((l) => l.startsWith("voice:word:anya:")))
      .toEqual(["voice:word:anya:phrase"]);
    await snap(page, "match-05-correct-reveal");

    // Wait for the completion phrase to finish (next-arrow), then tapping the
    // completed picture replays its word without counting another hint or firework.
    await page.waitForFunction(
      () => (window as any).__szovarazs.getState().hotspots.some((h: any) => h.id === "next-arrow"),
      null,
      { timeout: 10_000 },
    );
    const hintCountBeforeReplay = st.scene.hintsShown as number;
    await clearAudioLog(page);
    await tapHotspot(page, "object-hatched");
    await expectAudioContains(page, "voice:word:anya:normal");
    st = await getState(page);
    expect(st.scene.hintsShown).toBe(hintCountBeforeReplay);
    expect(st.scene.fireworksPlayed).toBe(1);
    expect((st.audio.log as string[]).filter((l) => l === "sfx:ui_sparkle")).toEqual([]);

    // Next challenge is another match (apa); points persist and the target changes.
    await page.waitForFunction(
      () => (window as any).__szovarazs.getState().hotspots.some((h: any) => h.id === "next-arrow"),
      null,
      { timeout: 20_000 },
    );
    await tapHotspot(page, "next-arrow");
    await page.waitForFunction(
      () => {
        const s = (window as any).__szovarazs.getState().scene;
        return s.index === 1 && s.wordId === "apa" && s.mode === "match" && !s.completed;
      },
      null,
      { timeout: 10_000 },
    );
    st = await getState(page);
    expect(st.scene.points).toBe(1);
    expect(st.scene.fireworksPlayed).toBe(0); // reset for the next word
    expect(st.scene.matchChoices).toHaveLength(3);
    expect((st.scene.matchChoices as any[]).map((c) => c.wordId)).toContain("apa");
    await snap(page, "match-06-next-word-apa");

    // Complete apa via match, then advance to the ordering card from the 2/2/1 bag.
    await clearAudioLog(page);
    await pickCorrectMatchImage(page);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.completed === true, null, { timeout: 5000 });
    st = await getState(page);
    expect(st.scene.points).toBe(2);
    expect(st.progress.islands.otthon.words.apa.met).toBe(true);
    await page.waitForFunction(
      () => (window as any).__szovarazs.getState().hotspots.some((h: any) => h.id === "next-arrow"),
      null,
      { timeout: 20_000 },
    );
    await tapHotspot(page, "next-arrow");
    await page.waitForFunction(
      () => {
        const s = (window as any).__szovarazs.getState().scene;
        return s.index === 2 && s.wordId === "baba" && s.mode === "order" && !s.completed;
      },
      null,
      { timeout: 10_000 },
    );
    st = await getState(page);
    expect(st.scene.points).toBe(2);
    expect(st.hotspots.some((h: any) => h.id === "trace-stage")).toBe(false);

    // Leaving mid-round keeps earned points and awakened words.
    await tapHotspot(page, "back-to-island");
    await waitScene(page, "Island");
    st = await getState(page);
    expect(st.scene).toMatchObject({ points: 2, metCount: 2, roundDone: null });
    expect(errors).toEqual([]);
  });
});
