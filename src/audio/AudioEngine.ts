// Web Audio engine: offline-decoded MP3 buffers, separate voice/SFX/music
// buses, strict speech ducking for music, finger-speed phoneme crossfades,
// synthesized marimba syllable notes, and a test-observable playback log.

export interface AudioManifestEntry {
  file: string;
  source: "human" | "placeholder" | "omnivoice";
  category: string;
  text?: string;
  durationSec?: number;
}

export interface AudioManifest {
  version: number;
  clips: Record<string, AudioManifestEntry>;
}

export interface AudioSettings {
  voiceVolume: number;
  sfxVolume: number;
  musicVolume: number;
}

type VoiceOpts = { interrupt?: boolean; volumeScale?: number };

const MARIMBA_NOTES = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
/** Upper bound for decoded PCM clips retained in memory (LRU). */
export const MAX_DECODED_CLIPS = 64;

export class AudioEngine {
  private manifest: AudioManifest | null = null;
  private ctx: AudioContext | null = null;
  private voiceGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private pending = new Map<string, Promise<AudioBuffer | null>>();
  private settings: AudioSettings = { voiceVolume: 1, sfxVolume: 0.75, musicVolume: 0.4 };

  private activeVoice: { source: AudioBufferSourceNode; key: string; stop: (fadeMs: number) => void } | null = null;
  private voiceReq = 0;
  private sweepPhoneme: { source: AudioBufferSourceNode; gain: GainNode; grapheme: string } | null = null;
  private activeFullPhoneme: { source: AudioBufferSourceNode; gain: GainNode; key: string } | null = null;
  private fullPhonemeReq = 0;
  private musicSource: AudioBufferSourceNode | null = null;
  private musicSourceGain: GainNode | null = null;
  private musicId: string | null = null;
  private musicVolumeScale = 1;
  private musicBuffer: AudioBuffer | null = null;
  private musicLoading: Promise<void> | null = null;
  private duckCount = 0;
  private duckTimer: number | null = null;
  private ducked = false;

  unlocked = false;
  /** Observable playback log for tests & debugging (most recent last, capped). */
  log: string[] = [];

  configure(manifest: AudioManifest): void {
    this.manifest = manifest;
  }

  /** True once audio exists and the context is actually running (safe to schedule). */
  isReady(): boolean {
    return this.unlocked && this.ctx?.state === "running";
  }

  applySettings(settings: AudioSettings): void {
    this.settings = { ...settings };
    this.applyVolumes();
  }

  private pushLog(entry: string): void {
    this.log.push(entry);
    if (this.log.length > 300) this.log.splice(0, this.log.length - 300);
  }

  private audioUrl(file: string): string {
    return new URL(`./assets/audio/${file}`, document.baseURI).href;
  }

  /**
   * Must be called from a user gesture. Creates/resumes the AudioContext.
   * NEVER throws or hangs: if audio is blocked on a device the game simply
   * continues silently and gameplay/navigation always advance.
   */
  async unlock(): Promise<void> {
    try {
      if (!this.ctx) {
        const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
        const Ctor = w.AudioContext ?? w.webkitAudioContext;
        if (!Ctor) {
          console.warn("[audio] Web Audio API not available; continuing silently");
          return;
        }
        this.ctx = new Ctor();
        this.voiceGain = this.ctx.createGain();
        this.sfxGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.voiceGain.connect(this.ctx.destination);
        this.sfxGain.connect(this.ctx.destination);
        this.musicGain.connect(this.ctx.destination);
        this.applyVolumes();
      }
      this.unlocked = true;
      this.kickResume();
      // Start fetching/decoding the pending music immediately in parallel with resume()
      // so the map ocean can start as soon as the context is running.
      if (this.musicId && !this.musicBuffer && !this.musicLoading) this.loadMusicFor(this.musicId);
      if (this.ctx.state !== "running") {
        const resumed = Promise.resolve(this.ctx.resume()).catch((err) => {
          console.warn("[audio] resume() failed; will retry on next gesture", err);
        });
        await Promise.race([resumed, new Promise<void>((resolve) => window.setTimeout(resolve, 550))]);
      }
      this.resumeMusicIfNeeded();
    } catch (err) {
      console.warn("[audio] Web Audio unavailable; continuing silently", err);
    }
  }

  private kickResume(): void {
    if (this.ctx && this.ctx.state === "suspended") {
      void this.ctx.resume().catch(() => {
        /* retried on the next user gesture */
      });
    }
  }

  private async waitForRunning(timeoutMs: number): Promise<boolean> {
    if (!this.ctx) return false;
    this.kickResume();
    if (this.ctx.state === "running") return true;
    try {
      await Promise.race([
        Promise.resolve(this.ctx.resume()).catch(() => undefined),
        new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
      ]);
    } catch {
      /* fall through to the running-state check */
    }
    return (this.ctx?.state as AudioContextState | undefined) === "running";
  }

  private rememberBuffer(key: string, buffer: AudioBuffer): void {
    this.buffers.delete(key);
    this.buffers.set(key, buffer);
    this.trimBuffers();
  }

  private trimBuffers(): void {
    if (this.buffers.size <= MAX_DECODED_CLIPS) return;
    const protectedKeys = new Set<string>();
    if (this.activeVoice) protectedKeys.add(this.activeVoice.key);
    if (this.activeFullPhoneme) protectedKeys.add(this.activeFullPhoneme.key);
    if (this.sweepPhoneme) protectedKeys.add(`ph:${this.sweepPhoneme.grapheme}`);
    if (this.musicId) protectedKeys.add(`music:${this.musicId}`);
    for (const key of [...this.buffers.keys()]) {
      if (this.buffers.size <= MAX_DECODED_CLIPS) break;
      if (!protectedKeys.has(key)) this.buffers.delete(key);
    }
  }

  private applyVolumes(): void {
    if (!this.ctx || !this.voiceGain || !this.sfxGain || !this.musicGain) return;
    const t = this.ctx.currentTime;
    this.voiceGain.gain.setTargetAtTime(this.settings.voiceVolume, t, 0.03);
    this.sfxGain.gain.setTargetAtTime(this.settings.sfxVolume * 0.9, t, 0.03);
    const musicTarget = this.settings.musicVolume * 0.72 * (this.ducked ? 0.14 : 1);
    this.musicGain.gain.setTargetAtTime(musicTarget, t, 0.08);
  }

  private entryFor(key: string): { file: string } | null {
    if (key.startsWith("sfx:")) return { file: `sfx/${key.slice(4)}.mp3` };
    if (key.startsWith("music:")) return { file: `music/${key.slice(6)}.mp3` };
    const entry = this.manifest?.clips[key];
    return entry ? { file: entry.file } : null;
  }

  private async loadClip(key: string): Promise<AudioBuffer | null> {
    if (!this.unlocked || !this.ctx) return null;
    const cached = this.buffers.get(key);
    if (cached) return cached;
    const pending = this.pending.get(key);
    if (pending) return pending;
    const info = this.entryFor(key);
    if (!info) return null;
    const promise = (async () => {
      try {
        const res = await fetch(this.audioUrl(info.file));
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const arr = await res.arrayBuffer();
        const decoded = await this.ctx!.decodeAudioData(arr);
        this.rememberBuffer(key, decoded);
        return decoded;
      } catch (err) {
        console.warn(`[audio] failed to load ${key}:`, err);
        return null;
      } finally {
        this.pending.delete(key);
      }
    })();
    this.pending.set(key, promise);
    return promise;
  }

  /** Warm the cache for a list of clip keys (ignores errors). */
  preload(keys: readonly string[]): void {
    if (!this.unlocked) return;
    for (const key of keys) void this.loadClip(key);
  }

  // ── Ducking ──────────────────────────────────────────────────────────────
  private duck(): void {
    this.duckCount += 1;
    if (this.duckTimer !== null) {
      window.clearTimeout(this.duckTimer);
      this.duckTimer = null;
    }
    if (!this.ducked) {
      this.ducked = true;
      this.applyVolumes();
    }
  }

  private unduck(): void {
    this.duckCount = Math.max(0, this.duckCount - 1);
    if (this.duckCount === 0) {
      this.duckTimer = window.setTimeout(() => {
        this.duckTimer = null;
        if (this.duckCount === 0) {
          this.ducked = false;
          this.applyVolumes();
        }
      }, 140);
    }
  }

  // ── Voice playback ───────────────────────────────────────────────────────
  /** Stops the currently playing voice without cancelling newer requests. */
  private stopActiveVoice(fadeMs: number): void {
    this.activeVoice?.stop(fadeMs);
  }

  /** Stop voice playback and cancel any voice clip still loading. */
  stopVoice(fadeMs = 30): void {
    this.voiceReq += 1;
    this.stopActiveVoice(fadeMs);
  }

  /**
   * Play a voice clip. Resolves `true` only when the clip played to its natural
   * end, and `false` when unavailable, superseded by a newer voice request or
   * stopped via `stopVoice`. `interrupt` stops the previous clip first.
   */
  async playVoice(key: string, opts: VoiceOpts = {}): Promise<boolean> {
    if (!this.unlocked || !this.ctx || !this.voiceGain) return false;
    const { interrupt = true, volumeScale = 1 } = opts;
    if (interrupt) this.stopVoice(25);
    const req = this.voiceReq;
    // NEVER queue sources onto a suspended context: ctx.currentTime is frozen, so
    // timers would expire and later resume() would unleash all queued voices at once.
    if (!(await this.waitForRunning(180))) return false;
    const buffer = await this.loadClip(key);
    if (!buffer || !this.ctx || !this.voiceGain || req !== this.voiceReq || this.ctx.state !== "running") return false;
    this.rememberBuffer(key, buffer);
    if (interrupt) this.stopActiveVoice(20);

    const ctx = this.ctx;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, volumeScale);
    source.connect(gain).connect(this.voiceGain);

    this.pushLog(`voice:${key}`);
    this.duck();
    const startTime = ctx.currentTime;
    const finished = new Promise<boolean>((resolve) => {
      let settled = false;
      let timer: number | null = null;
      const finish = (completed: boolean) => {
        if (settled) return;
        settled = true;
        if (timer !== null) {
          window.clearTimeout(timer);
          timer = null;
        }
        if (this.activeVoice?.source === source) this.activeVoice = null;
        source.onended = null;
        this.unduck();
        resolve(completed);
      };
      this.activeVoice = {
        source,
        key,
        stop: (fadeMs: number) => {
          if (settled) return;
          const t = ctx.currentTime;
          try {
            gain.gain.cancelScheduledValues(t);
            gain.gain.setValueAtTime(gain.gain.value, t);
            gain.gain.linearRampToValueAtTime(0.0001, t + fadeMs / 1000);
            source.stop(t + fadeMs / 1000 + 0.02);
          } catch {
            /* already stopped */
          }
          finish(false);
        },
      };
      source.onended = () => finish(true);
      // Safety fallback for a swallowed onended: ALWAYS stop the source so nothing
      // remains scheduled, and report true only when context time actually advanced
      // through the full clip on a running context (never fake completion).
      timer = window.setTimeout(() => {
        const playedNaturally = ctx.state === "running" && ctx.currentTime - startTime >= buffer.duration - 0.02;
        try { source.stop(); } catch { /* already stopped */ }
        finish(playedNaturally);
      }, Math.max(250, buffer.duration * 1000 + 250));
    });
    source.start();
    return finished;
  }

  // ── Phonemes ─────────────────────────────────────────────────────────────
  /** Sweep mode: fire-and-forget, crossfades the previous phoneme over ~40ms. */
  playPhonemeSweep(grapheme: string): void {
    if (!this.unlocked || !this.ctx || !this.sfxGain) return;
    // Any pending/active full phoneme (exploration tap, hint, tap queue) yields to the sweep.
    this.fullPhonemeReq += 1;
    if (!this.isReady()) {
      this.kickResume();
      return;
    }
    const key = `ph:${grapheme}`;
    void (async () => {
      const buffer = await this.loadClip(key);
      if (!buffer || !this.ctx || !this.sfxGain || this.ctx.state !== "running") return;
      this.rememberBuffer(key, buffer);
      this.fadeOutSweep(40);
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      const gain = this.ctx.createGain();
      const t = this.ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.95, t + 0.012);
      source.connect(gain).connect(this.sfxGain!);
      this.sweepPhoneme = { source, gain, grapheme };
      this.pushLog(`ph:${grapheme}`);
      source.start();
      source.onended = () => {
        if (this.sweepPhoneme?.source === source) this.sweepPhoneme = null;
      };
    })();
  }

  private fadeOutSweep(fadeMs: number): void {
    if (!this.ctx || !this.sweepPhoneme) return;
    const { source, gain } = this.sweepPhoneme;
    this.sweepPhoneme = null;
    try {
      const t = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + fadeMs / 1000);
      source.stop(t + fadeMs / 1000 + 0.015);
    } catch {
      /* already stopped */
    }
  }

  stopPhonemes(fadeMs = 35): void {
    this.fullPhonemeReq += 1;
    this.fadeOutSweep(fadeMs);
    this.fadeActiveFullPhoneme(fadeMs);
  }

  private fadeActiveFullPhoneme(fadeMs = 25): void {
    if (!this.ctx || !this.activeFullPhoneme) return;
    const { source, gain } = this.activeFullPhoneme;
    this.activeFullPhoneme = null;
    try {
      const t = this.ctx.currentTime;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + fadeMs / 1000);
      source.stop(t + fadeMs / 1000 + 0.015);
    } catch {
      /* already stopped */
    }
  }

  /** Tap / hint mode: full clean phoneme with ducking; resolves when done. */
  async playPhonemeFull(grapheme: string, opts: { interrupt?: boolean } = {}): Promise<void> {
    if (!this.unlocked || !this.ctx || !this.sfxGain) return;
    const { interrupt = true } = opts;
    const reqId = ++this.fullPhonemeReq;
    if (!(await this.waitForRunning(180))) return;
    const key = `ph:${grapheme}`;
    const buffer = await this.loadClip(key);
    // A newer tap/sweep/hint superseded this request, or the context froze while loading.
    if (!buffer || reqId !== this.fullPhonemeReq || !this.ctx || !this.sfxGain || this.ctx.state !== "running") return;
    this.rememberBuffer(key, buffer);
    if (interrupt) {
      this.fadeOutSweep(20);
      this.fadeActiveFullPhoneme(20);
    }
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.95;
    source.connect(gain).connect(this.sfxGain);
    this.pushLog(`ph:${grapheme}`);
    this.duck();
    this.activeFullPhoneme = { source, gain, key };
    const finished = new Promise<void>((resolve) => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        if (this.activeFullPhoneme?.source === source) this.activeFullPhoneme = null;
        this.unduck();
        resolve();
      };
      source.onended = finish;
      window.setTimeout(finish, Math.max(200, buffer.duration * 1000 + 200));
    });
    source.start();
    await finished;
  }

  // ── Synthesized marimba note for syllable merges ─────────────────────────
  playMarimbaNote(index: number): void {
    if (!this.unlocked || !this.ctx || !this.sfxGain) return;
    if (!this.isReady()) {
      this.kickResume();
      return;
    }
    const freq = MARIMBA_NOTES[Math.abs(index) % MARIMBA_NOTES.length]!;
    const t = this.ctx.currentTime;
    const out = this.ctx.createGain();
    out.gain.value = 0.6;
    out.connect(this.sfxGain);
    const partials: Array<[number, number, number]> = [
      [1, 0.55, 0.42],
      [4, 0.16, 0.12],
      [2, 0.14, 0.2],
    ];
    for (const [mult, amp, decay] of partials) {
      const osc = this.ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.value = freq * mult;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(amp, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      osc.connect(g).connect(out);
      osc.start(t);
      osc.stop(t + decay + 0.03);
    }
  }

  // ── SFX ──────────────────────────────────────────────────────────────────
  playSfx(name: string, volumeScale = 1): void {
    if (!this.unlocked || !this.ctx || !this.sfxGain) return;
    if (!this.isReady()) {
      this.kickResume();
      return;
    }
    const key = `sfx:${name}`;
    // Keep the synchronous log entry: tests and game logic observe the tap immediately.
    this.pushLog(key);
    void (async () => {
      const buffer = await this.loadClip(key);
      if (!buffer || !this.ctx || !this.sfxGain || this.ctx.state !== "running") return;
      this.rememberBuffer(key, buffer);
      const source = this.ctx.createBufferSource();
      source.buffer = buffer;
      const g = this.ctx.createGain();
      g.gain.value = volumeScale;
      source.connect(g).connect(this.sfxGain);
      source.start();
    })();
  }

  // ── Music ────────────────────────────────────────────────────────────────
  setMusic(islandId: string | null, opts: { volumeScale?: number } = {}): void {
    const nextScale =
      opts.volumeScale !== undefined && Number.isFinite(opts.volumeScale) ? Math.max(0, opts.volumeScale) : 1;
    if (this.musicId === islandId) {
      this.musicVolumeScale = nextScale;
      if (this.musicSourceGain && this.ctx) {
        this.musicSourceGain.gain.setTargetAtTime(nextScale, this.ctx.currentTime, 0.25);
      }
      this.resumeMusicIfNeeded();
      return;
    }
    this.stopMusicSource(300);
    this.musicId = islandId;
    this.musicVolumeScale = nextScale;
    this.musicBuffer = null;
    if (!islandId || !this.unlocked || !this.ctx) return;
    this.kickResume();
    this.loadMusicFor(islandId);
  }

  private loadMusicFor(id: string): void {
    const task = this.loadClip(`music:${id}`)
      .then((buffer) => {
        if (!buffer || !this.ctx || !this.musicGain || this.musicId !== id) return;
        this.musicBuffer = buffer;
        if (!this.musicSource && this.ctx.state === "running") this.startMusicSource();
      })
      .catch(() => undefined)
      .finally(() => {
        if (this.musicLoading === task) this.musicLoading = null;
      });
    this.musicLoading = task;
  }

  private startMusicSource(): void {
    if (!this.ctx || !this.musicGain || !this.musicBuffer || !this.musicId || this.musicSource) return;
    if (this.ctx.state !== "running") return;
    const source = this.ctx.createBufferSource();
    source.buffer = this.musicBuffer;
    source.loop = true;
    if (this.musicId) this.rememberBuffer(`music:${this.musicId}`, this.musicBuffer);
    const gain = this.ctx.createGain();
    const t = this.ctx.currentTime;
    if (this.musicId === "map") {
      // Ocean ambience must be audible immediately on the first tap / return to the map.
      gain.gain.setValueAtTime(this.musicVolumeScale, t);
    } else {
      // Gentle fade-in to per-track scale for island melodies.
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(this.musicVolumeScale, t + 1.2);
    }
    source.connect(gain).connect(this.musicGain);
    source.start();
    this.musicSource = source;
    this.musicSourceGain = gain;
    this.pushLog(`music:${this.musicId}`);
  }

  private stopMusicSource(fadeMs: number): void {
    const src = this.musicSource;
    const gain = this.musicSourceGain;
    this.musicSource = null;
    this.musicSourceGain = null;
    if (!src) return;
    if (this.ctx && gain) {
      const t = this.ctx.currentTime;
      try {
        gain.gain.cancelScheduledValues(t);
        gain.gain.setValueAtTime(gain.gain.value, t);
        gain.gain.linearRampToValueAtTime(0.0001, t + fadeMs / 1000);
      } catch {
        /* gain automation unavailable */
      }
    }
    // Each fading source always stops itself; timers never start music or touch the bus.
    window.setTimeout(() => {
      try {
        src.stop();
        src.disconnect();
      } catch {
        /* ignore */
      }
    }, fadeMs + 30);
  }

  /** Re-sync music after unlock/settings/scene changes. */
  resumeMusicIfNeeded(): void {
    if (!this.unlocked || !this.ctx || !this.musicId || this.musicSource) return;
    if (this.ctx.state !== "running") return;
    if (this.musicBuffer) this.startMusicSource();
    else if (!this.musicLoading) this.loadMusicFor(this.musicId);
  }

  pauseForBackground(): void {
    if (this.ctx && this.ctx.state === "running") void this.ctx.suspend();
  }

  resumeFromBackground(): void {
    if (this.unlocked && this.ctx && this.ctx.state === "suspended") void this.ctx.resume();
  }
}
