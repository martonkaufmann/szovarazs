import { test, expect } from "@playwright/test";
import { FAST_QUERY, getState, openApp, waitScene } from "./helpers.ts";

test.describe("Inline initial shell and system fonts (instant text, zero shifting)", () => {
  test("index.html ships inlined CSS and data-URI icons with zero web font preloads or visibility gating", async ({ page }) => {
    const res = await page.request.get("/index.html");
    expect(res.ok()).toBe(true);
    const html = await res.text();

    expect(html).not.toContain('rel="stylesheet"');
    expect(html).toContain('id="boot-critical"');
    expect(html).toContain('src="data:image/png;base64,');
    expect(html).toContain('href="data:image/png;base64,');
    expect(html).not.toContain('as="font"');
    expect(html).not.toContain(".woff2");
    expect(html).not.toContain("@font-face");
    expect(html).not.toContain("fonts-ready");
    expect(html).toContain('<div class="boot-title">Szóvarázs</div>');
    expect(html).toContain('<p class="boot-note">Ébredezik a varázsvilág…</p>');
  });

  test("boot title and Ébredezik text are visible immediately while game JS is still downloading, with 0 layout shift and 0 font requests", async ({ page }) => {
    // Hold the main game JS bundle until explicitly released so we prove the HTML
    // boot screen paints its full text BEFORE any game script could run.
    let releaseJs: (() => void) | null = null;
    const jsGate = new Promise<void>((resolve) => {
      releaseJs = resolve;
    });
    await page.route("**/assets/index-*.js", async (route) => {
      await jsGate;
      await route.continue();
    });

    const fontRequests: string[] = [];
    const cssRequests: string[] = [];
    page.on("request", (req) => {
      if (req.resourceType() === "font" || req.url().includes(".woff")) fontRequests.push(req.url());
      if (req.resourceType() === "stylesheet") cssRequests.push(req.url());
    });

    // Collect browser-native layout shifts (CLS) from before first paint.
    await page.addInitScript(() => {
      (window as unknown as { __cls?: number }).__cls = 0;
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries() as Array<PerformanceEntry & { hadRecentInput?: boolean; value?: number }>) {
          if (!entry.hadRecentInput) (window as unknown as { __cls: number }).__cls += entry.value ?? 0;
        }
      }).observe({ type: "layout-shift", buffered: true });
    });

    await page.goto(`/${FAST_QUERY}`, { waitUntil: "commit" });

    const title = page.locator("#boot-loader .boot-title");
    const note = page.locator("#boot-loader .boot-note");
    // Both must be visible while the JS bundle gate is still closed.
    await expect(title).toBeVisible();
    await expect(note).toBeVisible();
    expect(await title.textContent()).toBe("Szóvarázs");
    expect(await note.textContent()).toBe("Ébredezik a varázsvilág…");

    const early = await page.evaluate(() => {
      const t = document.querySelector("#boot-loader .boot-title")!;
      const n = document.querySelector("#boot-loader .boot-note")!;
      const tc = getComputedStyle(t);
      const nc = getComputedStyle(n);
      return {
        bootLoaderPresent: !!document.getElementById("boot-loader"),
        gameBooted: Boolean((window as unknown as { __szovarazsReady?: boolean }).__szovarazsReady),
        titleVis: tc.visibility,
        noteVis: nc.visibility,
        titleFamily: tc.fontFamily,
        titleBox: t.getBoundingClientRect().toJSON(),
        noteBox: n.getBoundingClientRect().toJSON(),
        fontFaces: document.fonts.size,
      };
    });
    expect(early.bootLoaderPresent).toBe(true);
    expect(early.gameBooted).toBe(false); // game JS still blocked by route gate
    expect(early.titleVis).toBe("visible");
    expect(early.noteVis).toBe("visible");
    expect(early.titleFamily).toContain("system-ui");
    expect(early.titleFamily).not.toContain("Baloo");
    expect(early.fontFaces).toBe(0);

    // Wait several frames while JS is still held: text must not move.
    await page.waitForTimeout(300);
    const mid = await page.evaluate(() => ({
      titleBox: document.querySelector("#boot-loader .boot-title")!.getBoundingClientRect().toJSON(),
      noteBox: document.querySelector("#boot-loader .boot-note")!.getBoundingClientRect().toJSON(),
    }));
    expect(mid.titleBox).toEqual(early.titleBox);
    expect(mid.noteBox).toEqual(early.noteBox);

    releaseJs!();
    await waitScene(page, "Map", 15_000);
    await page.waitForTimeout(400);

    const cls = await page.evaluate(() => (window as unknown as { __cls?: number }).__cls ?? 0);
    expect(cls).toBe(0);
    expect(fontRequests).toEqual([]);
    expect(cssRequests).toEqual([]);
  });

  test("page uses zero @font-face rules and system font everywhere", async ({ page }) => {
    await openApp(page);
    const info = await page.evaluate(() => ({
      fontFaces: document.fonts.size,
      bodyFont: getComputedStyle(document.body).fontFamily,
      loaderGone: !document.getElementById("boot-loader"),
      ready: (window as unknown as { __szovarazsReady?: boolean }).__szovarazsReady,
    }));
    expect(info.fontFaces).toBe(0);
    expect(info.bodyFont).toContain("system-ui");
    expect(info.bodyFont).not.toContain("Baloo");
    expect(info.loaderGone).toBe(true);
    expect((await getState(page)).activeScene).toBe("Map");
    expect(info.ready).toBe(true);
  });
});
