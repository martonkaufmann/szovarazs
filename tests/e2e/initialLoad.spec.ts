import { test, expect } from "@playwright/test";
import { openApp } from "./helpers.ts";

test.describe("Inline initial shell and priority font loading", () => {
  test("index.html ships inlined CSS, inline boot icon/favicons and valid font preload links", async ({ page }) => {
    const res = await page.request.get("/index.html");
    expect(res.ok()).toBe(true);
    const html = await res.text();

    expect(html).not.toContain('rel="stylesheet"');
    expect(html).toContain('id="boot-critical"');
    expect(html).toMatch(/font-display:\s*block/);
    expect(html).toContain('src="data:image/png;base64,');
    expect(html).toContain('href="data:image/png;base64,');

    const preloads = [...html.matchAll(/<link rel="preload" href="(\.\/[^"]+)" as="font" type="font\/woff2" crossorigin>/g)].map((m) => m[1]!);
    expect(preloads).toHaveLength(6);
    for (const href of preloads) {
      const r = await page.request.get(href);
      expect(r.ok(), `font preload ${href} HTTP status`).toBe(true);
      const ct = r.headers()["content-type"] ?? "";
      expect(ct.toLowerCase()).not.toContain("text/html");
      const buf = await r.body();
      expect(buf.byteLength).toBeGreaterThan(10_000);
    }
  });

  test("page load makes zero external stylesheet requests and all font subsets finish loading before game starts", async ({ page }) => {
    const cssRequests: string[] = [];
    const fontResponses: Array<{ url: string; status: number; ct: string }> = [];
    page.on("request", (req) => {
      if (req.resourceType() === "stylesheet") cssRequests.push(req.url());
    });
    page.on("response", (res) => {
      if (res.url().includes(".woff2")) {
        fontResponses.push({ url: res.url(), status: res.status(), ct: res.headers()["content-type"] ?? "" });
      }
    });

    await openApp(page);

    expect(cssRequests).toEqual([]);
    expect(fontResponses.length).toBeGreaterThanOrEqual(6);
    for (const f of fontResponses) {
      expect(f.status, `font response ${f.url}`).toBe(200);
      expect(f.ct.toLowerCase()).not.toContain("text/html");
    }

    const fontState = await page.evaluate(async () => {
      await document.fonts.ready;
      return {
        fontsReadyClass: document.documentElement.classList.contains("fonts-ready"),
        check600Oe: document.fonts.check('600 48px "Baloo 2"', "ő"),
        check700Ue: document.fonts.check('700 48px "Baloo 2"', "ű"),
        check800Oe: document.fonts.check('800 48px "Baloo 2"', "ő"),
        statuses: [...document.fonts].map((f) => f.status),
        bootLoaderCount: document.querySelectorAll("#boot-loader").length,
      };
    });
    expect(fontState.fontsReadyClass).toBe(true);
    expect(fontState.check600Oe).toBe(true);
    expect(fontState.check700Ue).toBe(true);
    expect(fontState.check800Oe).toBe(true);
    expect(fontState.statuses.length).toBeGreaterThanOrEqual(6);
    expect(fontState.statuses.every((s) => s === "loaded")).toBe(true);
    expect(fontState.bootLoaderCount).toBe(0);
  });
});
