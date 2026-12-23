// Centralized timing constants. Production values match the agreed spec;
// E2E tests may shorten waits with ?test=1&varazsHintMs=... etc.
const params = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();

export const IS_TEST_MODE = params.get("test") === "1";

function num(name: string, fallback: number): number {
  if (!IS_TEST_MODE) return fallback;
  const raw = params.get(name);
  if (raw === null) return fallback;
  const v = Number(raw);
  return Number.isFinite(v) && v >= 0 ? v : fallback;
}

export const TIMING = {
  wakeMs: num("wakeMs", 1900),
  varazsHintMs: num("varazsHintMs", 6000),
  huntHintMs: num("huntHintMs", 12000),
  nextDelayMs: num("nextDelayMs", 1100),
  bloomMs: num("bloomMs", 1200),
  roundDoneDelayMs: num("roundDoneDelayMs", 700),
  adultHoldMs: num("holdMs", 3000),
};
