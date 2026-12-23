export type Rng = () => number;

/** Small deterministic PRNG (mulberry32) for reproducible review rounds & tests. */
export function createRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle<T>(items: readonly T[], rng: Rng): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

/** Weighted sampling without replacement. Returns up to `count` items. */
export function weightedSample<T>(
  entries: readonly { item: T; weight: number }[],
  count: number,
  rng: Rng,
): T[] {
  const pool = entries.filter((e) => e.weight > 0).map((e) => ({ ...e }));
  const picked: T[] = [];
  while (picked.length < count && pool.length > 0) {
    const total = pool.reduce((sum, e) => sum + e.weight, 0);
    let roll = rng() * total;
    let index = 0;
    for (let i = 0; i < pool.length; i += 1) {
      roll -= pool[i]!.weight;
      if (roll <= 0) {
        index = i;
        break;
      }
      index = i;
    }
    const chosen = pool.splice(index, 1)[0]!;
    picked.push(chosen.item);
  }
  return picked;
}
