import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SYS_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

function listFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    return e.isDirectory() ? listFiles(p) : [p];
  });
}

describe("system font stack (no web font loading or swap)", () => {
  it("uses the exact same system font stack in CSS and Phaser text styles", () => {
    const mainCss = readFileSync(join(root, "src/styles/main.css"), "utf8");
    const uiTs = readFileSync(join(root, "src/game/ui.ts"), "utf8");
    expect(mainCss).toContain(`--font-display: ${SYS_STACK};`);
    expect(mainCss).toContain(`--font-body: ${SYS_STACK};`);
    expect(uiTs).toContain(`export const FONT_FAMILY = '${SYS_STACK}';`);
    expect(mainCss).not.toContain("Baloo");
    expect(uiTs).not.toContain("Baloo");
  });

  it("never hides boot title or Ébredezik note behind font readiness", () => {
    const html = readFileSync(join(root, "index.html"), "utf8");
    const mainCss = readFileSync(join(root, "src/styles/main.css"), "utf8");
    const mainTs = readFileSync(join(root, "src/main.ts"), "utf8");

    const critical = html.slice(html.indexOf('<style id="boot-critical">'), html.indexOf("</style>"));
    expect(critical).not.toContain("visibility");
    expect(critical).not.toContain("fonts-ready");
    expect(critical).toContain(`.boot-title { font-family: ${SYS_STACK};`);
    expect(html).toContain('<div class="boot-title">Szóvarázs</div>');
    expect(html).toContain('<p class="boot-note">Ébredezik a varázsvilág…</p>');
    expect(mainCss).not.toContain("fonts-ready");
    expect(mainTs).not.toContain("document.fonts");
    expect(mainTs).not.toContain("waitForFonts");
    expect(mainTs).not.toContain("fonts.css");
  });

  it("ships zero web font files or @font-face rules", () => {
    expect(existsSync(join(root, "src/styles/fonts.css"))).toBe(false);
    expect(existsSync(join(root, "src/assets/fonts"))).toBe(false);
    expect(existsSync(join(root, "public/licenses"))).toBe(false);
    const fontFiles = [...listFiles(join(root, "public")), ...listFiles(join(root, "src"))].filter((f) =>
      /\.(woff2?|ttf|otf)$/i.test(f),
    );
    expect(fontFiles).toEqual([]);
    const viteConfig = readFileSync(join(root, "vite.config.ts"), "utf8");
    expect(viteConfig).not.toContain('as="font"');
  });
});
