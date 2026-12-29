import { afterEach, describe, expect, it, vi } from "vitest";
import { ensureImages, loadImages, preloadInBackground, type ImageAssetRef } from "../src/game/assetLoader.ts";

class FakeImage {
  static created: FakeImage[] = [];
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  src = "";
  constructor() {
    FakeImage.created.push(this);
  }
  fireLoad(): void {
    this.onload?.();
  }
  fireError(): void {
    this.onerror?.();
  }
}

function makeFakeTm() {
  const keys = new Set<string>();
  const addImage = vi.fn((key: string) => {
    keys.add(key);
  });
  return {
    tm: { exists: (k: string) => keys.has(k), addImage } as unknown as Phaser.Textures.TextureManager,
    addImage,
    keys,
  };
}

const refs = (n: number): ImageAssetRef[] =>
  Array.from({ length: n }, (_, i) => ({ key: `k${i}`, url: `/img/${i}.png` }));

afterEach(() => {
  vi.unstubAllGlobals();
  FakeImage.created = [];
});

describe("shared image loader & background prefetch", () => {
  it("dedupes concurrent prefetch and foreground ensureImages into one Image fetch per key", async () => {
    vi.stubGlobal("Image", FakeImage);
    const { tm, addImage } = makeFakeTm();
    let doneCount = 0;

    preloadInBackground(tm, refs(2), { concurrency: 2 });
    ensureImages({ textures: tm } as never, refs(2), () => {
      doneCount += 1;
    });

    expect(FakeImage.created).toHaveLength(2);
    for (const img of FakeImage.created) img.fireLoad();
    await vi.waitFor(() => expect(doneCount).toBe(1));
    expect(addImage).toHaveBeenCalledTimes(2);

    // Warm call resolves synchronously with zero new Image instances.
    ensureImages({ textures: tm } as never, refs(2), () => {
      doneCount += 1;
    });
    expect(doneCount).toBe(2);
    expect(FakeImage.created).toHaveLength(2);
  });

  it("respects concurrency limit in background prefetch and settles foreground even on image errors", async () => {
    vi.stubGlobal("Image", FakeImage);
    const { tm } = makeFakeTm();
    preloadInBackground(tm, refs(6), { concurrency: 2 });
    expect(FakeImage.created).toHaveLength(2);
    FakeImage.created[0]!.fireLoad();
    await vi.waitFor(() => expect(FakeImage.created).toHaveLength(3));

    const p = loadImages(tm, [{ key: "broken", url: "/broken.png" }]);
    const brokenImg = FakeImage.created.find((i) => i.src === "/broken.png")!;
    brokenImg.fireError();
    await expect(p).resolves.toBeUndefined();

    // Error clears the in-flight entry so a later request retries cleanly.
    const retry = loadImages(tm, [{ key: "broken", url: "/broken.png" }]);
    const brokenLoads = FakeImage.created.filter((i) => i.src === "/broken.png");
    expect(brokenLoads).toHaveLength(2);
    brokenLoads[1]!.fireLoad();
    await expect(retry).resolves.toBeUndefined();

    // Drain background workers so no in-flight loads leak into later tests.
    for (let round = 0; round < 6; round += 1) {
      for (const img of FakeImage.created) img.fireLoad();
      await new Promise((r) => setTimeout(r, 0));
    }
  });

  it("ensureImages cancel function suppresses callback after async load", async () => {
    vi.stubGlobal("Image", FakeImage);
    const { tm } = makeFakeTm();
    let called = false;
    const cancel = ensureImages({ textures: tm } as never, refs(1), () => {
      called = true;
    });
    cancel();
    FakeImage.created[0]!.fireLoad();
    await new Promise((r) => setTimeout(r, 5));
    expect(called).toBe(false);
  });
});

describe("ensureImages failure handling", () => {
  it("reports failed images via onError instead of invoking the ready callback", async () => {
    vi.stubGlobal("Image", FakeImage);
    const { tm } = makeFakeTm();
    let ready = false;
    const onError = vi.fn();
    ensureImages({ textures: tm } as never, refs(1), () => {
      ready = true;
    }, onError);
    FakeImage.created[0]!.fireError();
    await vi.waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(ready).toBe(false);
    expect(onError.mock.calls[0]![0]).toEqual(refs(1));
  });
});
