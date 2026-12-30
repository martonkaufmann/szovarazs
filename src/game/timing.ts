// Centralized timing constants. Production values match the agreed spec;
// E2E builds (VITE_E2E=1) may shorten waits with ?test=1&varazsHintMs=... etc.
const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();

export const IS_TEST_MODE = import.meta.env.VITE_E2E === "1" && params.get("test") === "1";

function num(name: string, fallback: number): number {
  if (!IS_TEST_MODE) return fallback;
  const raw = params.get(name);
  if (raw === null) return fallback;
  const v = Number(raw);
  return Number.isFinite(v) && v >= 0 ? v : fallback;
}

export const TIMING = {
  varazsHintMs: num("varazsHintMs", 6000),
  nextDelayMs: num("nextDelayMs", 1100),
  adultHoldMs: num("holdMs", 3000),
  mapRevisitHintMs: num("mapRevisitHintMs", 8000),
  allDoneReturnMs: num("allDoneReturnMs", 2500),
};
