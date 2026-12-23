import { test, expect, type Page } from "@playwright/test";
import {
  clearAudioLog,
  enterActivity,
  enterIsland,
  expectAudioContains,
  getState,
  openApp,
  seedProgress,
  snap,
  tapHotspot,
  waitScene,
  wakeTitleToMap,
} from "./helpers.ts";

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

const SEED_3 = {
  otthon: {
    mama: { met: true, summoned: 1 },
    apa: { met: true, summoned: 1 },
    baba: { met: true, summoned: 1 },
  },
};

test.describe("Melyik szó? & Kincskereső", () => {
  test("Melyik szó?: pictureless choices, wrong pick blooms into meaning, self-corrects, replays & finishes round", async ({ page }) => {
    const errors = trackErrors(page);
    await seedProgress(page, SEED_3);
    await openApp(page);
    await wakeTitleToMap(page);
    await enterIsland(page, "otthon");
    await enterActivity(page, "melyik-szo", "MelyikSzo");

    let st = await getState(page);
    const q1 = st.scene;
    expect(q1.roundIds).toHaveLength(3);
    expect(q1.index).toBe(0);
    expect(q1.phase).toBe("answering");
    expect(q1.optionIds).toHaveLength(2); // fresh words: 2 pictureless choices
    expect(q1.optionIds).toContain(q1.targetId);
    expect(new Set(q1.optionIds).size).toBe(2);
    for (const id of q1.optionIds) expect(["mama", "apa", "baba"]).toContain(id);
    const wrongId = q1.optionIds.find((id: string) => id !== q1.targetId)!;
    await page.waitForTimeout(300);
    await snap(page, "10-melyik-question");

    // Wrong choice → blooms into what THAT word means, speaks it, self-corrects.
    await clearAudioLog(page);
    await tapHotspot(page, `choice:${wrongId}`);
    await page.waitForTimeout(140);
    st = await getState(page);
    expect(st.scene.phase).toBe("answering");
    expect(st.scene.bloomingIds).toContain(wrongId);
    expect(st.scene.wrongIds).toContain(wrongId);
    expect(st.scene.wrongThisQuestion).toBe(true);
    expect(st.progress.islands.otthon.words[q1.targetId].recognitionWrong).toBe(1);
    expect(st.progress.islands.otthon.words[q1.targetId].recognitionStreak).toBe(0);
    expect(st.audio.log).toContain(`voice:word:${wrongId}:normal`);
    expect(st.audio.log).toContain("sfx:ui_oops");
    await snap(page, "11-melyik-wrong-bloom");

    // After bloomMs the wrong card returns to its written word; phase stays answering.
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.bloomingIds.length === 0, null, { timeout: 4000 });
    st = await getState(page);
    expect(st.scene.phase).toBe("answering");
    expect(st.scene.wrongIds).toContain(wrongId);

    // Replay prompt via the big speaker button.
    const promptsBefore = st.scene.promptCount;
    await clearAudioLog(page);
    await tapHotspot(page, "speaker");
    await page.waitForTimeout(160);
    st = await getState(page);
    expect(st.scene.promptCount).toBe(promptsBefore + 1);
    expect(st.audio.log).toContain(`voice:word:${q1.targetId}:normal`);

    // Correct choice blooms the target and records a clean recognition.
    await clearAudioLog(page);
    await tapHotspot(page, `choice:${q1.targetId}`);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.phase === "correct", null, { timeout: 4000 });
    st = await getState(page);
    expect(st.scene.correctId).toBe(q1.targetId);
    expect(st.progress.islands.otthon.words[q1.targetId].recognitionCorrect).toBe(1);
    expect(st.progress.islands.otthon.words[q1.targetId].recognitionStreak).toBe(1);
    expect(st.audio.log).toContain("sfx:ui_correct");
    expect(st.audio.log).toContain(`voice:word:${q1.targetId}:normal`);
    expect(st.hotspots.some((h: any) => h.id === "next-arrow")).toBe(true);
    await page.waitForTimeout(320);
    await snap(page, "12-melyik-correct-bloom");

    // Next → question 2: answer immediately and correctly (no wrong this time).
    await tapHotspot(page, "next-arrow");
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return s.index === 1 && s.phase === "answering";
    }, null, { timeout: 5000 });
    st = await getState(page);
    const q2 = st.scene;
    expect(q2.optionIds).toHaveLength(2);
    await tapHotspot(page, `choice:${q2.targetId}`);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.phase === "correct", null, { timeout: 4000 });
    st = await getState(page);
    expect(st.scene.wrongThisQuestion).toBe(false);
    expect(st.progress.islands.otthon.words[q2.targetId].recognitionStreak).toBe(1);

    // Answer question 3 as well (auto-advance brings it in), then complete via next-arrow.
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return s.index === 2 && s.phase === "answering";
    }, null, { timeout: 6000 });
    st = await getState(page);
    const q3 = st.scene;
    expect(q3.optionIds).toHaveLength(2);
    expect(q3.optionIds).toContain(q3.targetId);
    await tapHotspot(page, `choice:${q3.targetId}`);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.phase === "correct", null, { timeout: 4000 });
    st = await getState(page);
    expect(st.progress.islands.otthon.words[q3.targetId].recognitionCorrect).toBe(1);

    // Finish the round via the next-arrow → Island celebration panel.
    await tapHotspot(page, "next-arrow");
    await waitScene(page, "Island", 10_000);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.panelVisible === true, null, { timeout: 6000 });
    st = await getState(page);
    expect(st.scene.roundDone).toBe("melyik-szo");
    expect(st.scene.freshWords).toEqual([]);
    expect(st.scene.metCount).toBe(3);
    expect(st.progress.stats.roundsCompleted).toBe(1);
    expect(st.progress.islands.otthon.words[q1.targetId].recognitionWrong).toBe(1);
    for (const id of [q1.targetId, q2.targetId, q3.targetId]) {
      expect(st.progress.islands.otthon.words[id].recognitionCorrect).toBeGreaterThanOrEqual(1);
    }
    await snap(page, "13-melyik-round-panel");

    expect(errors).toEqual([]);
  });

  test("Kincskereső: written word card, manual & automatic spoken hints, wrong object names itself, no penalty on wrong object", async ({ page }) => {
    const errors = trackErrors(page);
    await seedProgress(page, {
      otthon: {
        mama: { met: true, summoned: 1 },
        apa: { met: true, summoned: 1 },
        baba: { met: true, summoned: 1 },
        cica: { met: true, summoned: 1 },
      },
    });
    await openApp(page);
    await wakeTitleToMap(page);
    await enterIsland(page, "otthon");
    await enterActivity(page, "kincskereso", "Kincskereso");

    let st = await getState(page);
    const q1 = st.scene;
    expect(q1.phase).toBe("answering");
    expect(q1.huntIds).toHaveLength(4); // 4 met words → 4 objects visible
    expect(q1.huntIds).toContain(q1.targetId);
    expect(new Set(q1.huntIds).size).toBe(4);
    expect(q1.hintUsed).toBe(false);
    expect(q1.hintCount).toBe(0);
    expect(st.hotspots.some((h: any) => h.id === "word-card")).toBe(true);
    expect(st.hotspots.some((h: any) => h.id === "speaker")).toBe(true);
    await page.waitForTimeout(320);
    await snap(page, "14-kincskereso-question");

    // Manual hint via speaker → spoken target word, hint is recorded for this question.
    await clearAudioLog(page);
    await tapHotspot(page, "speaker");
    await page.waitForTimeout(130);
    st = await getState(page);
    expect(st.scene.hintUsed).toBe(true);
    expect(st.scene.hintCount).toBe(1);
    expect(st.audio.log).toContain(`voice:word:${q1.targetId}:normal`);

    // Wrong object: reacts, shows its own name + word badge; no progress penalty on target.
    const wrongId = q1.huntIds.find((id: string) => id !== q1.targetId)!;
    await clearAudioLog(page);
    await tapHotspot(page, `hunt:${wrongId}`);
    await page.waitForTimeout(160);
    st = await getState(page);
    expect(st.scene.phase).toBe("answering");
    expect(st.scene.wrongObjectIds).toContain(wrongId);
    expect(st.audio.log).toContain(`voice:word:${wrongId}:normal`);
    expect(st.progress.islands.otthon.words[q1.targetId].recognitionWrong).toBe(0);
    expect(st.progress.islands.otthon.words[q1.targetId].recognitionCorrect).toBe(0);
    await snap(page, "15-kincskereso-wrong-object");

    // Correct object (was hint-assisted): correct + hinted recorded, streak stays 0.
    await clearAudioLog(page);
    await tapHotspot(page, `hunt:${q1.targetId}`);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.phase === "correct", null, { timeout: 4000 });
    st = await getState(page);
    expect(st.progress.islands.otthon.words[q1.targetId].recognitionCorrect).toBe(1);
    expect(st.progress.islands.otthon.words[q1.targetId].hinted).toBeGreaterThanOrEqual(1);
    expect(st.progress.islands.otthon.words[q1.targetId].recognitionStreak).toBe(0);
    expect(st.audio.log).toContain("sfx:ui_correct");
    expect(st.audio.log).toContain(`voice:word:${q1.targetId}:normal`);
    expect(st.hotspots.some((h: any) => h.id === "next-arrow")).toBe(true);
    await page.waitForTimeout(300);
    await snap(page, "16-kincskereso-correct");

    // Question 2: solve quickly WITHOUT any hint → clean streak of 1.
    await tapHotspot(page, "next-arrow");
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return s.index === 1 && s.phase === "answering";
    }, null, { timeout: 5000 });
    st = await getState(page);
    const q2 = st.scene;
    const target2 = q2.targetId;
    await tapHotspot(page, `hunt:${target2}`);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.phase === "correct", null, { timeout: 4000 });
    st = await getState(page);
    expect(st.scene.hintUsed).toBe(false);
    expect(st.progress.islands.otthon.words[target2].recognitionCorrect).toBe(1);
    expect(st.progress.islands.otthon.words[target2].recognitionStreak).toBe(1);
    expect(st.progress.islands.otthon.words[target2].hinted).toBe(0);

    // Question 3: wait passively → automatic gentle spoken hint after 2.5s, then find the object.
    await tapHotspot(page, "next-arrow");
    await page.waitForFunction(() => {
      const s = (window as any).__szovarazs.getState().scene;
      return s.index === 2 && s.phase === "answering";
    }, null, { timeout: 5000 });
    st = await getState(page);
    const q3 = st.scene;
    expect(q3.hintUsed).toBe(false);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.hintUsed === true, null, { timeout: 6000 });
    st = await getState(page);
    expect(st.scene.hintCount).toBeGreaterThanOrEqual(1);
    await expectAudioContains(page, `voice:word:${q3.targetId}:normal`);
    await snap(page, "17-kincskereso-auto-hint");
    await tapHotspot(page, `hunt:${q3.targetId}`);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.phase === "correct", null, { timeout: 4000 });
    st = await getState(page);
    expect(st.progress.islands.otthon.words[q3.targetId].hinted).toBeGreaterThanOrEqual(1);
    expect(st.progress.islands.otthon.words[q3.targetId].recognitionStreak).toBe(0);

    // Next completes the round → island celebration panel.
    await tapHotspot(page, "next-arrow");
    await waitScene(page, "Island", 10_000);
    await page.waitForFunction(() => (window as any).__szovarazs.getState().scene.panelVisible === true, null, { timeout: 6000 });
    st = await getState(page);
    expect(st.scene.roundDone).toBe("kincskereso");
    expect(st.scene.freshWords).toEqual([]);
    expect(st.scene.metCount).toBe(4);
    expect(st.progress.stats.roundsCompleted).toBe(1);

    expect(errors).toEqual([]);
  });
});
