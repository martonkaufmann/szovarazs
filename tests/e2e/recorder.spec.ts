import { test, expect, chromium } from "@playwright/test";
import { spawn, execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CHROME, snap } from "./helpers.ts";
import { ALL_CLIPS } from "../../src/data/clipScript.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const MANIFEST = join(root, "public/assets/audio/manifest.json");
const TARGET_KEY = "ui:praise_1";
const TARGET_FILE = join(root, "public/assets/audio/hu/ui_praise_1.mp3");
const TAKES_DIR = join(root, "voice-takes");
const PORT = 5189;

test.describe("Development voice-recording studio", () => {
  test("records a take with a fake microphone, normalizes via ffmpeg, updates manifest & coverage, then restores placeholders", async () => {
    test.setTimeout(90_000);
    const manifestBackup = readFileSync(MANIFEST, "utf8");
    const mp3Backup = readFileSync(TARGET_FILE);
    const takesBefore = existsSync(TAKES_DIR) ? readdirSync(TAKES_DIR) : [];
    mkdirSync(TAKES_DIR, { recursive: true });

    const server = spawn(process.execPath, ["scripts/recorder-server.mjs", "--no-open"], {
      cwd: root,
      env: { ...process.env, RECORD_PORT: String(PORT), NO_OPEN: "1" },
      stdio: ["ignore", "pipe", "pipe"],
    });
    let serverLog = "";
    server.stdout.on("data", (d) => (serverLog += String(d)));
    server.stderr.on("data", (d) => (serverLog += String(d)));

    const browser = await chromium.launch({
      executablePath: CHROME,
      headless: true,
      args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "--autoplay-policy=no-user-gesture-required"],
    });
    try {
      // Wait for the local studio server (no external network involved).
      let ready = false;
      for (let i = 0; i < 60 && !ready; i += 1) {
        try {
          const res = await fetch(`http://127.0.0.1:${PORT}/api/script`);
          ready = res.ok;
        } catch {
          await new Promise((r) => setTimeout(r, 150));
        }
      }
      expect(ready, `recorder server did not start:\n${serverLog}`).toBe(true);

      const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, permissions: ["microphone"] });
      const page = await context.newPage();
      const pageErrors: string[] = [];
      page.on("pageerror", (e) => pageErrors.push(e.message));

      await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: "domcontentloaded" });
      await page.waitForSelector('body[data-ready="true"]', { timeout: 15_000 });
      const totalClips = String(ALL_CLIPS.length);
      expect(totalClips).toBe("297");
      await expect(page.locator("#totalCount")).toHaveText(totalClips);
      expect((await page.locator("#humanCount").innerText()).trim()).toBe("0");

      // UI copy check (Hungarian, adult-facing studio only)
      await expect(page.locator("h1")).toContainText("Hangstúdió");

      // Pick the "Ügyes vagy!" praise line from the list.
      await page.locator(`button[data-key="${TARGET_KEY}"]`).click();
      await expect(page.locator("#clipText")).toHaveText("Ügyes vagy!");
      await expect(page.locator("#catBadge")).toContainText("Játék hangja");
      await page.waitForTimeout(250);
      await snap(page, "30-recorder-studio");

      // Record ~1s with the fake microphone, then stop.
      await page.locator("#recordBtn").click();
      await expect(page.locator("#statusMsg")).toContainText("Felvétel");
      await page.waitForTimeout(1000);
      await page.locator("#recordBtn").click();

      // Server trims, normalizes with ffmpeg and writes the MP3 + manifest.
      await expect(page.locator("#statusMsg")).toContainText("Kész!", { timeout: 20_000 });
      await expect(page.locator("#humanCount")).toHaveText("1");
      await expect(page.locator("#audio")).toBeVisible();
      expect(await page.locator("#audio").getAttribute("src")).toContain("ui_praise_1.mp3");
      await snap(page, "30b-recorder-recorded");

      // On-disk effects
      const manifest = JSON.parse(readFileSync(MANIFEST, "utf8"));
      expect(manifest.clips[TARGET_KEY].source).toBe("human");
      expect(manifest.clips[TARGET_KEY].recordedAt).toBeTruthy();
      expect(manifest.clips[TARGET_KEY].durationSec).toBeGreaterThan(0.2);
      expect(manifest.clips[TARGET_KEY].durationSec).toBeLessThan(6.2);
      expect(readFileSync(TARGET_FILE).length).not.toBe(mp3Backup.length);
      const probed = Number(
        execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "default=nw=1:nk=1", TARGET_FILE], { encoding: "utf8" }).trim(),
      );
      expect(probed).toBeGreaterThan(0.2);
      expect(probed).toBeLessThan(6.5);
      // Raw take kept locally in gitignored voice-takes/
      const takesAfter = readdirSync(TAKES_DIR);
      expect(takesAfter.length).toBe(takesBefore.length + 1);
      expect(takesAfter.some((f) => f.startsWith("hu_ui_praise_1_mp3"))).toBe(true);

      // "Következő" advances to the next missing clip in the script order.
      await page.locator("#nextBtn").click();
      await expect(page.locator("#clipText")).not.toHaveText("Ügyes vagy!");
      await expect(page.locator("#progressPos")).toContainText(`/ ${totalClips}`);

      expect(pageErrors).toEqual([]);
    } finally {
      await browser.close();
      server.kill("SIGTERM");
      // Always restore the placeholder state so the committed repo & other tests stay clean.
      writeFileSync(MANIFEST, manifestBackup);
      writeFileSync(TARGET_FILE, mp3Backup);
      for (const f of readdirSync(TAKES_DIR)) {
        if (!takesBefore.includes(f)) rmSync(join(TAKES_DIR, f), { force: true });
      }
    }

    // Restored: manifest is back to placeholder and the original MP3 bytes are intact.
    const restored = JSON.parse(readFileSync(MANIFEST, "utf8"));
    expect(restored.clips[TARGET_KEY].source).toBe("placeholder");
    expect(readFileSync(TARGET_FILE).equals(mp3Backup)).toBe(true);
  });
});
