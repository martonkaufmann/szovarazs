import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioEngine, MAX_DECODED_CLIPS, SFX_SPEECH_VOLUME_SCALE, type AudioManifest } from "../src/audio/AudioEngine.ts";

interface FakeParam {
  value: number;
  targets: number[];
  linearRamps: number[];
  setValueAtTime(v: number): void;
  linearRampToValueAtTime(v: number): void;
  exponentialRampToValueAtTime(v: number): void;
  setTargetAtTime(v: number): void;
  cancelScheduledValues(): void;
}

function makeParam(initial = 1): FakeParam {
  const p: FakeParam = {
    value: initial,
    targets: [],
    linearRamps: [],
    setValueAtTime(v) { p.value = v; },
    linearRampToValueAtTime(v) { p.value = v; p.linearRamps.push(v); },
    exponentialRampToValueAtTime(v) { p.value = v; },
    setTargetAtTime(v) { p.value = v; p.targets.push(v); },
    cancelScheduledValues() {},
  };
  return p;
}

class FakeSource {
  buffer: unknown = null;
  loop = false;
  onended: (() => void) | null = null;
  started = false;
  stopped = false;
  connect(next: unknown) { return next; }
  disconnect() {}
  start() { this.started = true; }
  stop() {
    if (this.stopped) return;
    this.stopped = true;
    const cb = this.onended;
    if (cb) queueMicrotask(() => cb());
  }
}

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  static hangResume = false;
  currentTime = 0;
  state = "running";
  destination = {};
  sources: FakeSource[] = [];
  gains: Array<{ gain: FakeParam; connect: (n: unknown) => unknown }> = [];
  decodeImpl: (() => Promise<unknown>) | null = null;

  constructor() {
    if (FakeAudioContext.hangResume) this.state = "suspended";
    FakeAudioContext.instances.push(this);
  }
  createGain() {
    const g = { gain: makeParam(1), connect: (n: unknown) => n };
    this.gains.push(g);
    return g;
  }
  createBufferSource() {
    const s = new FakeSource();
    this.sources.push(s);
    return s;
  }
  createOscillator() {
    return { type: "sine", frequency: { value: 0 }, connect: (n: unknown) => n, start() {}, stop() {} };
  }
  resume() { if (FakeAudioContext.hangResume) return new Promise<void>(() => {}); this.state = "running"; return Promise.resolve(); }
  suspend() { this.state = "suspended"; return Promise.resolve(); }
  decodeAudioData(_arr: ArrayBuffer): Promise<unknown> {
    if (this.decodeImpl) return this.decodeImpl() as Promise<unknown>;
    return Promise.resolve({ duration: 1.2 });
  }
}

const MANIFEST: AudioManifest = {
  version: 1,
  clips: {
    "ui:a": { file: "hu/a.mp3", source: "placeholder", category: "ui" },
    "ui:b": { file: "hu/b.mp3", source: "placeholder", category: "ui" },
    "ui:c": { file: "hu/c.mp3", source: "placeholder", category: "ui" },
    "ui:d": { file: "hu/d.mp3", source: "placeholder", category: "ui" },
  },
};

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

let originalWindow: unknown;
let originalFetch: typeof fetch;

beforeEach(() => {
  vi.useFakeTimers();
  originalWindow = (globalThis as Record<string, unknown>).window;
  originalFetch = globalThis.fetch;
  FakeAudioContext.instances = [];
  FakeAudioContext.hangResume = false;
  (globalThis as Record<string, unknown>).window = globalThis;
  (window as unknown as Record<string, unknown>).AudioContext = FakeAudioContext;
  (globalThis as Record<string, unknown>).document = { baseURI: "http://localhost/" };
});

afterEach(() => {
  vi.useRealTimers();
  (globalThis as Record<string, unknown>).window = originalWindow;
  globalThis.fetch = originalFetch;
  vi.restoreAllMocks();
});

async function makeEngine(): Promise<{ engine: AudioEngine; ctx: FakeAudioContext }> {
  const engine = new AudioEngine();
  engine.configure(MANIFEST);
  await engine.unlock();
  const ctx = FakeAudioContext.instances[0]!;
  return { engine, ctx };
}

describe("AudioEngine music lifecycle", () => {
  it("retries music after a failed load instead of staying silent forever", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    let fail = true;
    globalThis.fetch = vi.fn(async () => {
      if (fail) throw new Error("network down");
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) } as unknown as Response;
    });
    const { engine, ctx } = await makeEngine();

    engine.setMusic("otthon");
    await vi.advanceTimersByTimeAsync(20);
    expect(ctx.sources).toHaveLength(0);

    fail = false;
    engine.resumeMusicIfNeeded();
    await vi.advanceTimersByTimeAsync(20);
    expect(ctx.sources.filter((s) => s.loop && !s.stopped)).toHaveLength(1);
    expect(engine.log).toContain("music:otthon");
  });

  it("rapid map → island switch never starts overlapping loops or leaves runaway sources", async () => {
    const bBuffer = deferred<ArrayBuffer>();
    let bStartedLoading = false;
    globalThis.fetch = vi.fn(async (url: unknown) => {
      const u = String(url);
      return {
        ok: true,
        arrayBuffer: () => {
          if (u.includes("allatok")) {
            bStartedLoading = true;
            return bBuffer.promise;
          }
          return Promise.resolve(new ArrayBuffer(8));
        },
      } as unknown as Response;
    });
    const { engine, ctx } = await makeEngine();

    engine.setMusic("otthon");
    await vi.advanceTimersByTimeAsync(20);
    expect(engine.log).toContain("music:otthon");

    // Map (null) → next island within 110ms, while next island's MP3 is still decoding/loading.
    engine.setMusic(null);
    await vi.advanceTimersByTimeAsync(110);
    engine.setMusic("allatok");
    await vi.advanceTimersByTimeAsync(150);
    expect(bStartedLoading).toBe(true);

    bBuffer.resolve(new ArrayBuffer(8));
    await vi.advanceTimersByTimeAsync(1500);

    const playingLoops = ctx.sources.filter((s) => s.loop && !s.stopped);
    expect(playingLoops).toHaveLength(1);
    expect(playingLoops[0]!.buffer).toBeDefined();
    const musicLogs = engine.log.filter((l) => l.startsWith("music:"));
    expect(musicLogs).toEqual(["music:otthon", "music:allatok"]);
  });
});

describe("AudioEngine voice request sequencing", () => {
  it("a slower older clip that finishes loading last never cuts off the newer clip", async () => {
    const aFetch = deferred<ArrayBuffer>();
    globalThis.fetch = vi.fn(async (url: unknown) => {
      const u = String(url);
      return {
        ok: true,
        arrayBuffer: () => (u.endsWith("/a.mp3") ? aFetch.promise : Promise.resolve(new ArrayBuffer(8))),
      } as unknown as Response;
    });
    const { engine, ctx } = await makeEngine();

    const pA = engine.playVoice("ui:a", { interrupt: true });
    await vi.advanceTimersByTimeAsync(5);
    const pB = engine.playVoice("ui:b", { interrupt: true });
    await vi.advanceTimersByTimeAsync(20);

    // B is playing now; A's slow fetch resolves after B started.
    aFetch.resolve(new ArrayBuffer(8));
    await vi.advanceTimersByTimeAsync(20);
    expect(await pA).toBe(false);

    expect(engine.log.filter((l) => l.startsWith("voice:"))).toEqual(["voice:ui:b"]);
    const bSource = ctx.sources[0]!;
    expect(bSource.stopped).toBe(false);
    bSource.onended?.();
    expect(await pB).toBe(true);
  });

  it("stopVoice cancels a clip still loading and resolves false without playing", async () => {
    const cFetch = deferred<ArrayBuffer>();
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      arrayBuffer: () => cFetch.promise,
    } as unknown as Response));
    const { engine, ctx } = await makeEngine();

    const p = engine.playVoice("ui:c", { interrupt: true });
    await vi.advanceTimersByTimeAsync(5);
    engine.stopVoice(20);
    cFetch.resolve(new ArrayBuffer(8));
    await vi.advanceTimersByTimeAsync(20);

    expect(await p).toBe(false);
    expect(ctx.sources).toHaveLength(0);
    expect(engine.log).not.toContain("voice:ui:c");
  });

  it("resolves false and unducks when a playing clip is stopped early", async () => {
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(8),
    } as unknown as Response));
    const { engine, ctx } = await makeEngine();

    engine.setMusic("otthon");
    await vi.advanceTimersByTimeAsync(20);

    const p = engine.playVoice("ui:d", { interrupt: true });
    await vi.advanceTimersByTimeAsync(20);
    engine.stopVoice(20);

    expect(await p).toBe(false);
    await vi.advanceTimersByTimeAsync(300);
    // Last music gain target must be the unducked volume (0.4 * 0.72), not the ducked 14%.
    const musicBusGain = ctx.gains[2]!.gain;
    expect(musicBusGain.targets[musicBusGain.targets.length - 1]).toBeCloseTo(0.4 * 0.72, 5);
  });
});

describe("AudioEngine fixed per-effect speech attenuation", () => {
  const okFetch = () => {
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(8),
    } as unknown as Response));
  };

  it("keeps speech-overlapped SFX at a fixed reduced gain from start to finish while normal SFX stay unchanged", async () => {
    okFetch();
    const { engine, ctx } = await makeEngine();

    engine.playSfx("ui_hatch", 0.8);
    await vi.advanceTimersByTimeAsync(20);
    const normalGain = ctx.gains[3]!.gain;
    expect(normalGain.value).toBeCloseTo(0.8, 5);

    engine.playSfx("ui_sparkle", 0.6, { speechOverlap: true });
    await vi.advanceTimersByTimeAsync(20);
    const overlapGain = ctx.gains[4]!.gain;
    const expected = 0.6 * SFX_SPEECH_VOLUME_SCALE;
    expect(overlapGain.value).toBeCloseTo(expected, 5);
    expect(overlapGain.targets).toEqual([]);
    expect(overlapGain.linearRamps).toEqual([]);

    const voiceDone = engine.playVoice("ui:a");
    await vi.advanceTimersByTimeAsync(20);
    // Voice starts: neither effect gain changes, and music ducking still works.
    expect(overlapGain.value).toBeCloseTo(expected, 5);
    expect(normalGain.value).toBeCloseTo(0.8, 5);
    expect(overlapGain.targets).toEqual([]);
    expect(ctx.gains[2]!.gain.value).toBeCloseTo(0.4 * 0.72 * 0.14, 5);

    // Changing the master SFX setting scales the bus, not the fixed per-clip attenuation.
    engine.applySettings({ voiceVolume: 1, sfxVolume: 0.5, musicVolume: 0.4 });
    expect(ctx.gains[1]!.gain.value).toBeCloseTo(0.5 * 0.9, 5);
    expect(overlapGain.value).toBeCloseTo(expected, 5);
    expect(normalGain.value).toBeCloseTo(0.8, 5);

    // Voice ends and music unducks: the effect that overlapped it never gets louder.
    ctx.currentTime += 1.3;
    await vi.advanceTimersByTimeAsync(1800);
    expect(await voiceDone).toBe(true);
    expect(overlapGain.value).toBeCloseTo(expected, 5);
    expect(normalGain.value).toBeCloseTo(0.8, 5);
    expect(overlapGain.targets).toEqual([]);
    expect(overlapGain.linearRamps).toEqual([]);
    expect(ctx.gains[2]!.gain.value).toBeCloseTo(0.4 * 0.72, 5);
  });

  it("does not automate the SFX bus gain when voices start or end", async () => {
    okFetch();
    const { engine, ctx } = await makeEngine();
    const sfxBus = ctx.gains[1]!.gain;
    const targetsBefore = sfxBus.targets.length;

    const voiceDone = engine.playVoice("ui:a");
    await vi.advanceTimersByTimeAsync(20);
    expect(sfxBus.targets.length).toBe(targetsBefore);

    ctx.currentTime += 1.3;
    await vi.advanceTimersByTimeAsync(1800);
    expect(await voiceDone).toBe(true);
    expect(sfxBus.targets.length).toBe(targetsBefore);
  });
});

describe("AudioEngine suspended-context and timer honesty", () => {
  const okFetch = () => {
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(8),
    } as unknown as Response));
  };

  it("never schedules a voice clip when the AudioContext stays suspended, and resolves false", async () => {
    okFetch();
    FakeAudioContext.hangResume = true;
    const engine = new AudioEngine();
    engine.configure(MANIFEST);
    const unlockP = engine.unlock();
    await vi.advanceTimersByTimeAsync(600); // unlock's 550ms bound elapses
    await unlockP;
    const ctx = FakeAudioContext.instances[0]!;
    expect(ctx.state).toBe("suspended");
    expect(engine.unlocked).toBe(true);

    const p = engine.playVoice("ui:a");
    await vi.advanceTimersByTimeAsync(250);
    expect(await p).toBe(false);
    expect(ctx.sources).toHaveLength(0); // nothing scheduled on frozen clock
    expect(engine.log).toEqual([]);
  });

  it("never starts a voice if context suspends again while its MP3 is loading", async () => {
    const clipFetch = deferred<ArrayBuffer>();
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      arrayBuffer: () => clipFetch.promise,
    } as unknown as Response));
    const { engine, ctx } = await makeEngine();

    const p = engine.playVoice("ui:a");
    await vi.advanceTimersByTimeAsync(10);
    ctx.state = "suspended";
    FakeAudioContext.hangResume = true;
    clipFetch.resolve(new ArrayBuffer(8));
    await vi.advanceTimersByTimeAsync(30);

    expect(await p).toBe(false);
    expect(ctx.sources).toHaveLength(0);
    expect(engine.log).not.toContain("voice:ui:a");
  });

  it("fallback timer stops a stuck source and resolves false when context froze mid-clip", async () => {
    okFetch();
    const { engine, ctx } = await makeEngine();
    engine.setMusic("otthon");
    await vi.advanceTimersByTimeAsync(20);

    const p = engine.playVoice("ui:d");
    await vi.advanceTimersByTimeAsync(20);
    const src = ctx.sources.find((s) => !s.loop)!;
    expect(src.started).toBe(true);

    // Context suspends mid-play: currentTime stops advancing and onended never fires.
    ctx.state = "suspended";
    await vi.advanceTimersByTimeAsync(2000);

    expect(await p).toBe(false);
    expect(src.stopped).toBe(true); // source explicitly stopped, never left scheduled
    await vi.advanceTimersByTimeAsync(300);
    const musicBusGain = ctx.gains[2]!.gain;
    expect(musicBusGain.targets[musicBusGain.targets.length - 1]).toBeCloseTo(0.4 * 0.72, 5);
  });

  it("fallback timer resolves true only when context advanced full duration and still cleans up source", async () => {
    okFetch();
    const { engine, ctx } = await makeEngine();

    const p = engine.playVoice("ui:b");
    await vi.advanceTimersByTimeAsync(20);
    const src = ctx.sources[0]!;
    // Simulate AudioContext clock advancing through full clip (no onended fired),
    // then advance timers past the duration + 250ms fallback timeout.
    ctx.currentTime += 1.3; // > 1.2s fake clip duration
    await vi.advanceTimersByTimeAsync(1600);
    expect(await p).toBe(true);
    expect(src.stopped).toBe(true);
  });
});

describe("AudioEngine per-track music volumeScale (ocean ambience)", () => {
  const okFetch = () => {
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(8),
    } as unknown as Response));
  };

  it("starts pre-unlock map music at full configured scale immediately after unlock (no extra resume call, no fade ramp)", async () => {
    okFetch();
    const engine = new AudioEngine();
    engine.configure(MANIFEST);
    engine.setMusic("map", { volumeScale: 0.65 }); // called on Map.create before any user tap
    expect(engine.log).toEqual([]); // still locked — no audio scheduled

    await engine.unlock();
    await vi.advanceTimersByTimeAsync(30);

    expect(engine.log).toContain("music:map");
    const loops = ctxLoopsPlaying();
    expect(loops).toHaveLength(1);
    function ctxLoopsPlaying() {
      return engineCtx().sources.filter((s) => s.loop && !s.stopped);
    }
    function engineCtx() {
      return FakeAudioContext.instances[0]!;
    }
    const trackGain = ctxGainsOf(FakeAudioContext.instances[0]!)[3]!.gain;
    expect(trackGain.value).toBeCloseTo(0.65, 5); // per-track scale, not bus gain
    expect(trackGain.linearRamps).toEqual([]); // immediate ocean start, no 1.2s delayed ramp
  });

  function ctxGainsOf(ctx: FakeAudioContext) {
    return ctx.gains;
  }

  it("switching map ocean → island music stops ocean loop and resets island track scale back to 1", async () => {
    okFetch();
    const { engine, ctx } = await makeEngine();

    engine.setMusic("map", { volumeScale: 0.65 });
    await vi.advanceTimersByTimeAsync(30);
    const oceanSrc = ctx.sources.filter((s) => s.loop && !s.stopped)[0]!;
    expect(oceanSrc).toBeDefined();
    expect(ctx.gains[3]!.gain.value).toBeCloseTo(0.65, 5);

    engine.setMusic("otthon"); // default scale = 1 (no leakage of map's 0.5)
    await vi.advanceTimersByTimeAsync(1600);

    expect(oceanSrc.stopped).toBe(true);
    const playing = ctx.sources.filter((s) => s.loop && !s.stopped);
    expect(playing).toHaveLength(1);
    expect(playing[0]).not.toBe(oceanSrc);
    expect(ctx.gains[4]!.gain.value).toBeCloseTo(1, 5);
    expect(engine.log.filter((l) => l.startsWith("music:"))).toEqual(["music:map", "music:otthon"]);
  });

  it("music bus volume and ducking stay controlled by settings while track scale applies per loop", async () => {
    okFetch();
    const { engine, ctx } = await makeEngine();
    engine.setMusic("map", { volumeScale: 0.65 });
    await vi.advanceTimersByTimeAsync(30);

    engine.applySettings({ voiceVolume: 1, sfxVolume: 0.75, musicVolume: 0 });
    const musicBus = ctx.gains[2]!.gain;
    expect(musicBus.targets[musicBus.targets.length - 1]).toBe(0); // music slider at 0 silences ocean

    engine.applySettings({ voiceVolume: 1, sfxVolume: 0.75, musicVolume: 0.4 });
    expect(musicBus.targets[musicBus.targets.length - 1]).toBeCloseTo(0.4 * 0.72, 5); // bus unchanged by track scale
  });
});

describe("AudioEngine suspended-context guards for non-voice sounds", () => {
  const okFetch = () => {
    globalThis.fetch = vi.fn(async () => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(8),
    } as unknown as Response));
  };

  it("never schedules marimba or SFX sounds while the context stays suspended", async () => {
    okFetch();
    FakeAudioContext.hangResume = true;
    const engine = new AudioEngine();
    engine.configure(MANIFEST);
    const unlockP = engine.unlock();
    await vi.advanceTimersByTimeAsync(600);
    await unlockP;
    const ctx = FakeAudioContext.instances[0]!;
    expect(ctx.state).toBe("suspended");

    engine.playMarimbaNote(0);
    engine.playSfx("ui_button");
    await vi.advanceTimersByTimeAsync(300);

    expect(ctx.sources).toHaveLength(0);
    expect(engine.log).toEqual([]);
  });
});

describe("AudioEngine decoded-buffer LRU cache", () => {
  it("evicts inactive decoded clips beyond MAX_DECODED_CLIPS and re-decodes on replay", async () => {
    const fetchMock = vi.fn(async (_url: unknown) => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(8),
    } as unknown as Response));
    globalThis.fetch = fetchMock;
    const engine = new AudioEngine();
    engine.configure(MANIFEST);
    await engine.unlock();

    for (let i = 0; i <= MAX_DECODED_CLIPS; i += 1) {
      engine.playSfx(`n${i}`);
      await vi.advanceTimersByTimeAsync(1);
    }
    const callsFor = (name: string): number =>
      fetchMock.mock.calls.filter(([url]) => String(url).endsWith(`/sfx/${name}.mp3`)).length;
    expect(callsFor("n0")).toBe(1);

    // n0 was the least-recently-used inactive clip, so replaying it decodes again.
    engine.playSfx("n0");
    await vi.advanceTimersByTimeAsync(1);
    expect(callsFor("n0")).toBe(2);
  });

  it("keeps the currently playing voice buffer while trimming other clips", async () => {
    const fetchMock = vi.fn(async (_url: unknown) => ({
      ok: true,
      arrayBuffer: async () => new ArrayBuffer(8),
    } as unknown as Response));
    globalThis.fetch = fetchMock;
    const { engine, ctx } = await makeEngine();

    const active = engine.playVoice("ui:a", { interrupt: true });
    await vi.advanceTimersByTimeAsync(10);
    expect(ctx.sources.some((s) => !s.loop && !s.stopped)).toBe(true);

    for (let i = 0; i < MAX_DECODED_CLIPS; i += 1) {
      engine.playSfx(`kept${i}`);
      await vi.advanceTimersByTimeAsync(1);
    }
    engine.playVoice("ui:a", { interrupt: true });
    await vi.advanceTimersByTimeAsync(10);
    await active;

    const voiceFetches = fetchMock.mock.calls.filter(([url]) => String(url).endsWith("/hu/a.mp3")).length;
    expect(voiceFetches).toBe(1);
  });
});
