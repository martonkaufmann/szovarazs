// Szóvarázs guided recording studio client (dev-only, vanilla ES module).
const CATEGORY_LABEL = {
  phoneme: "Tiszta hang (betűhang)",
  word_slow: "Nyújtott, összekapcsolt szó",
  word_normal: "Szó — természetes hangon",
  phrase: "Mondat — mesélve",
  ui: "Játék hangja",
};

const els = {
  humanCount: document.getElementById("humanCount"),
  totalCount: document.getElementById("totalCount"),
  coverageBar: document.getElementById("coverageBar"),
  onlyMissing: document.getElementById("onlyMissing"),
  groupTabs: document.getElementById("groupTabs"),
  clipList: document.getElementById("clipList"),
  catBadge: document.getElementById("catBadge"),
  progressPos: document.getElementById("progressPos"),
  clipContext: document.getElementById("clipContext"),
  clipText: document.getElementById("clipText"),
  clipHint: document.getElementById("clipHint"),
  meterFill: document.getElementById("meterFill"),
  timer: document.getElementById("timer"),
  statusMsg: document.getElementById("statusMsg"),
  recordBtn: document.getElementById("recordBtn"),
  playBtn: document.getElementById("playBtn"),
  nextBtn: document.getElementById("nextBtn"),
  audio: document.getElementById("audio"),
};

let data = null;
let clipsByKey = new Map();
let order = [];
let activeGroup = "all";
let selectedKey = null;

// Microphone / recorder state
let micStream = null;
let audioCtx = null;
let analyser = null;
let analyserData = null;
let recorder = null;
let chunks = [];
let recording = false;
let saving = false;
let recStartedAt = 0;
let recAutoStop = null;
let rafId = 0;
let activeMime = "";

function setStatus(text, kind = "") {
  els.statusMsg.textContent = text;
  els.statusMsg.className = "status" + (kind ? ` ${kind}` : "");
}

function currentClip() {
  return selectedKey ? clipsByKey.get(selectedKey) : null;
}

function categoryLabel(cat) {
  return CATEGORY_LABEL[cat] ?? cat;
}

function displayTextFor(clip) {
  if (clip.category === "phoneme") return `„${clip.grapheme}”`;
  return clip.text;
}

function contextFor(clip) {
  if (clip.category === "ui") return "Szikra és a játék hangjai";
  const parts = [];
  if (clip.islandName) parts.push(`${clip.islandName} sziget`);
  if (clip.wordText) parts.push(`szó: ${clip.wordText}`);
  else if (clip.grapheme) parts.push("betűhang");
  return parts.join(" · ");
}

function refreshProgress() {
  const all = [...clipsByKey.values()];
  const human = all.filter((c) => c.source === "human").length;
  els.humanCount.textContent = String(human);
  els.totalCount.textContent = String(all.length);
  els.coverageBar.max = all.length;
  els.coverageBar.value = human;
}

function renderTabs() {
  els.groupTabs.replaceChildren();
  const tabs = [{ id: "all", title: "Mind" }, ...data.groups.map((g) => ({ id: g.id, title: g.title }))];
  for (const tab of tabs) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.setAttribute("role", "tab");
    btn.setAttribute("aria-selected", String(activeGroup === tab.id));
    // Compact tab label: strip leading numbering for island tabs
    btn.textContent = tab.id === "all" ? "Mind" : tab.id === "ui" ? "Játék hangjai" : tab.title.replace(/^\d+\.\s*sziget\s*—\s*/, "");
    btn.addEventListener("click", () => {
      activeGroup = tab.id;
      renderTabs();
      renderList();
    });
    els.groupTabs.append(btn);
  }
}

function clipsForActiveGroup() {
  if (activeGroup === "all") return order.map((k) => clipsByKey.get(k)).filter(Boolean);
  const group = data.groups.find((g) => g.id === activeGroup);
  return group ? group.clipKeys.map((k) => clipsByKey.get(k)).filter(Boolean) : [];
}

function shortLabel(clip) {
  if (clip.category === "phoneme") return `Hang: [${clip.grapheme}]`;
  if (clip.category === "word_slow") return `Lassan: ${clip.wordText ?? clip.text}`;
  if (clip.category === "word_normal") return `Szó: ${clip.wordText ?? clip.text}`;
  if (clip.category === "phrase") return `Mondat: ${clip.text}`;
  return `Játék: ${clip.text}`;
}

function renderList() {
  const clips = clipsForActiveGroup();
  els.clipList.replaceChildren();
  els.clipList.classList.toggle("only-missing", els.onlyMissing.checked);
  for (const clip of clips) {
    const li = document.createElement("li");
    li.classList.add(clip.source === "human" ? "is-human" : "is-placeholder");
    if (clip.key === selectedKey) li.classList.add("is-selected");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.dataset.key = clip.key;
    if (clip.key === selectedKey) btn.setAttribute("aria-current", "true");
    const dot = document.createElement("span");
    dot.className = "dot";
    dot.setAttribute("aria-hidden", "true");
    const main = document.createElement("span");
    main.className = "main";
    const label = document.createElement("span");
    label.className = "label";
    label.textContent = shortLabel(clip);
    const meta = document.createElement("span");
    meta.className = "meta";
    meta.textContent = clip.source === "human" ? `✓ kész · ${clip.durationSec ?? "?"} mp` : categoryLabel(clip.category);
    main.append(label, meta);
    btn.append(dot, main);
    btn.addEventListener("click", () => selectClip(clip.key, false));
    li.append(btn);
    els.clipList.append(li);
  }
}

function updateListSelection() {
  for (const btn of els.clipList.querySelectorAll("button[data-key]")) {
    const isSel = btn.dataset.key === selectedKey;
    btn.closest("li")?.classList.toggle("is-selected", isSel);
    if (isSel) btn.setAttribute("aria-current", "true");
    else btn.removeAttribute("aria-current");
  }
  renderList(); // cheap list re-render keeps status dots/counts in sync
}

function stopPlayback() {
  els.audio.pause();
  try {
    els.audio.currentTime = 0;
  } catch {
    /* ignore */
  }
}

function selectClip(key, { scroll = false } = {}) {
  if (recording) stopRecording();
  if (saving) return;
  stopPlayback();
  selectedKey = key;
  const clip = currentClip();
  if (!clip) return;
  els.catBadge.textContent = categoryLabel(clip.category);
  els.clipText.textContent = displayTextFor(clip);
  els.clipHint.textContent = clip.hint;
  els.clipContext.textContent = contextFor(clip);

  const groupClips = clipsForActiveGroup();
  const idx = groupClips.findIndex((c) => c.key === key);
  els.progressPos.textContent = idx >= 0 ? `${idx + 1} / ${groupClips.length}` : "";

  if (clip.audioUrl) {
    els.audio.src = clip.audioUrl;
    els.audio.hidden = false;
    els.playBtn.disabled = false;
  } else {
    els.audio.removeAttribute("src");
    els.audio.hidden = true;
    els.playBtn.disabled = true;
  }
  els.recordBtn.disabled = false;
  els.timer.textContent = "0.0 mp";
  els.meterFill.style.width = "0%";

  if (clip.source === "human") {
    setStatus(`✓ Saját felvétel kész (${clip.durationSec ?? "?"} mp). Ha tetszik, lépj a következőre (N), vagy vedd fel újra (Szóköz).`);
  } else {
    setStatus("Ez még robot hang (placeholderek). Nyomd meg a Szóközt vagy a Felvétel gombot, és olvasd fel!");
  }
  updateListSelection();
  if (scroll) {
    els.clipList.querySelector(`button[data-key="${CSS.escape(key)}"]`)?.scrollIntoView({ block: "nearest" });
  }
  els.recordBtn.focus({ preventScroll: true });
}

function nextCandidate(afterKey) {
  const onlyMissing = els.onlyMissing.checked;
  const active = clipsForActiveGroup();
  const usable = (c) => c && (!onlyMissing || c.source !== "human") && c.key !== afterKey;
  const groupsToSearch = activeGroup === "all" ? data.groups.map((g) => g.clipKeys.map((k) => clipsByKey.get(k)).filter(Boolean)) : [active];
  for (const list of groupsToSearch) {
    const start = list.findIndex((c) => c.key === afterKey);
    for (let step = 1; step <= list.length; step += 1) {
      const cand = list[(Math.max(0, start) + step) % list.length];
      if (usable(cand)) return cand;
    }
  }
  if (activeGroup !== "all") {
    for (const list of groupsToSearch) {
      const found = list.find(usable);
      if (found) return found;
    }
  }
  return null;
}

function goNext() {
  if (recording) stopRecording();
  if (saving) return;
  const next = nextCandidate(selectedKey);
  if (!next) {
    setStatus("🎉 Minden szükséges hang kész ebben a csoportban! Ha szeretnél, kapcsold ki a „Csak a hiányzó hangok” jelölőt, és hallgasd vissza őket.", "");
    return;
  }
  selectClip(next.key, { scroll: true });
}

async function ensureMic() {
  if (micStream && micStream.active) return true;
  if (!navigator.mediaDevices?.getUserMedia) {
    setStatus("Ez a böngésző nem támogatja a mikrofon használatát. Használj Firefoxot vagy Chrome-ot a localhost oldalon!", "error");
    return false;
  }
  try {
    setStatus("Mikrofon engedély kérése… (a böngésző tetején engedélyezd!)", "");
    micStream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true },
      video: false,
    });
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    const source = audioCtx.createMediaStreamSource(micStream);
    analyser = audioCtx.createAnalyser();
    analyser.fftSize = 1024;
    source.connect(analyser);
    analyserData = new Uint8Array(analyser.fftSize);
    return true;
  } catch (err) {
    micStream = null;
    setStatus(`Nem sikerült a mikrofon engedélyezése (${err?.name ?? "hiba"}). Engedélyezd a böngészőben, majd próbáld újra!`, "error");
    return false;
  }
}

function pickMime() {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  for (const m of candidates) {
    if (typeof MediaRecorder !== "undefined" && MediaRecorder.isTypeSupported(m)) return m;
  }
  return "";
}

function updateMeterAndTimer() {
  if (!recording) return;
  const elapsed = (performance.now() - recStartedAt) / 1000;
  els.timer.textContent = `${elapsed.toFixed(1)} mp`;
  const clip = currentClip();
  if (clip) {
    const ratio = Math.min(1, (elapsed * 1000) / clip.maxDurationMs);
    // timer bar fallback not needed; meter shows live level below
  }
  if (analyser && analyserData) {
    analyser.getByteTimeDomainData(analyserData);
    let sum = 0;
    for (let i = 0; i < analyserData.length; i += 1) {
      const v = (analyserData[i] - 128) / 128;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / analyserData.length);
    const pct = Math.min(100, Math.round(Math.min(1, rms * 3.2) * 100));
    els.meterFill.style.width = `${pct}%`;
  }
  rafId = requestAnimationFrame(updateMeterAndTimer);
}

async function startRecording() {
  if (recording || saving) return;
  const clip = currentClip();
  if (!clip) return;
  stopPlayback();
  const ok = await ensureMic();
  if (!ok) return;
  activeMime = pickMime();
  if (!activeMime) {
    setStatus("A böngésző nem támogatja a hangrögzítést (MediaRecorder). Használj Firefoxot vagy Chrome-ot!", "error");
    return;
  }
  try {
    recorder = new MediaRecorder(micStream, { mimeType: activeMime });
  } catch {
    recorder = new MediaRecorder(micStream);
  }
  chunks = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };
  recorder.onstop = () => {
    const blob = new Blob(chunks, { type: recorder?.mimeType || activeMime || "audio/webm" });
    chunks = [];
    saving = true;
    els.recordBtn.disabled = true;
    void saveTake(clip, blob);
  };
  recorder.onerror = () => {
    setStatus("Hiba történt a felvétel közben. Próbáld újra!", "error");
    stopRecording();
  };
  recorder.start(100);
  recording = true;
  recStartedAt = performance.now();
  els.recordBtn.textContent = "■ Leállítás";
  els.recordBtn.classList.add("recording");
  els.recordBtn.setAttribute("aria-pressed", "true");
  els.playBtn.disabled = true;
  els.nextBtn.disabled = true;
  setStatus("🔴 Felvétel… olvasd fel a fenti szöveget!", "recording");
  const maxMs = Math.min(clip.maxDurationMs + 250, 9000);
  recAutoStop = window.setTimeout(() => {
    if (recording) stopRecording();
  }, maxMs);
  cancelAnimationFrame(rafId);
  rafId = requestAnimationFrame(updateMeterAndTimer);
}

function resetRecordButton() {
  recording = false;
  els.recordBtn.classList.remove("recording");
  els.recordBtn.removeAttribute("aria-pressed");
  els.recordBtn.innerHTML = "● Felvétel <kbd>Szóköz</kbd>";
  els.recordBtn.disabled = false;
  els.nextBtn.disabled = false;
  if (recAutoStop) window.clearTimeout(recAutoStop);
  recAutoStop = null;
  cancelAnimationFrame(rafId);
  els.meterFill.style.width = "0%";
}

function stopRecording() {
  if (!recording) return;
  recording = false;
  if (recorder && recorder.state !== "inactive") {
    try {
      recorder.stop();
    } catch {
      /* ignore */
    }
  }
  if (recAutoStop) window.clearTimeout(recAutoStop);
  recAutoStop = null;
  cancelAnimationFrame(rafId);
  els.recordBtn.classList.remove("recording");
  els.recordBtn.disabled = true;
  setStatus("Feldolgozás… (vágás, hangerő-normalizálás)", "");
}

async function saveTake(clip, blob) {
  try {
    const res = await fetch(`./api/save?key=${encodeURIComponent(clip.key)}`, {
      method: "POST",
      headers: { "Content-Type": blob.type || "audio/webm" },
      body: blob,
    });
    const json = await res.json().catch(() => ({ ok: false, error: "A szerver nem válaszolt érthetően." }));
    if (!res.ok || !json.ok) {
      saving = false;
      resetRecordButton();
      els.timer.textContent = "0.0 mp";
      setStatus(`⚠ ${json.error ?? "Nem sikerült menteni a felvételt."}`, "error");
      return;
    }
    clip.source = "human";
    clip.durationSec = json.durationSec;
    clip.recordedAt = new Date().toISOString();
    clip.audioUrl = json.url;
    saving = false;
    resetRecordButton();
    els.audio.src = json.url;
    els.audio.hidden = false;
    els.playBtn.disabled = false;
    els.timer.textContent = `${json.durationSec.toFixed(1)} mp`;
    refreshProgress();
    setStatus(`✓ Kész! (${json.durationSec.toFixed(1)} mp) Ha tetszik, lépj a következőre (N) — ha nem, vedd fel újra (Szóköz).`, "");
    updateListSelection();
    try {
      await els.audio.play();
    } catch {
      /* autoplay may need another gesture; user can press P */
    }
  } catch (err) {
    saving = false;
    resetRecordButton();
    setStatus(`⚠ Hálózati hiba mentés közben: ${err?.message ?? err}`, "error");
  }
}

function toggleRecord() {
  if (saving) return;
  if (recording) stopRecording();
  else void startRecording();
}

function playCurrent() {
  const clip = currentClip();
  if (!clip || !clip.audioUrl) return;
  if (els.audio.hidden) return;
  els.audio.currentTime = 0;
  void els.audio.play().catch(() => {});
}

els.recordBtn.addEventListener("click", toggleRecord);
els.playBtn.addEventListener("click", playCurrent);
els.nextBtn.addEventListener("click", goNext);
els.onlyMissing.addEventListener("change", () => {
  renderList();
  updateListSelection();
});
els.audio.addEventListener("ended", () => {
  if (!recording) els.recordBtn.focus({ preventScroll: true });
});

document.addEventListener("keydown", (ev) => {
  const tag = (ev.target instanceof HTMLElement ? ev.target.tagName : "").toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select" || tag === "audio") return;
  if (ev.code === "Space") {
    // Native buttons activate on Space themselves; stop that so Space always toggles recording.
    ev.preventDefault();
    if (!els.recordBtn.disabled) toggleRecord();
  } else if (ev.key === "p" || ev.key === "P") {
    ev.preventDefault();
    if (!els.playBtn.disabled) playCurrent();
  } else if (ev.key === "n" || ev.key === "N") {
    ev.preventDefault();
    goNext();
  } else if (ev.key === "r" || ev.key === "R") {
    ev.preventDefault();
    if (!recording && !saving) void startRecording();
  }
});

window.addEventListener("pagehide", () => {
  cancelAnimationFrame(rafId);
  if (recAutoStop) window.clearTimeout(recAutoStop);
  micStream?.getTracks().forEach((t) => t.stop());
});

async function boot() {
  try {
    const res = await fetch("./api/script", { cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    data = await res.json();
  } catch (err) {
    setStatus(`Nem sikerült betölteni a hangok listáját (${err?.message ?? err}). Indítsd újra a szervert: npm run record`, "error");
    return;
  }
  clipsByKey = new Map(data.clips.map((c) => [c.key, c]));
  order = data.groups.flatMap((g) => g.clipKeys);
  refreshProgress();
  renderTabs();

  // Initial selection: first placeholder in the combined order.
  const firstMissing = order.map((k) => clipsByKey.get(k)).find((c) => c && c.source !== "human") ?? clipsByKey.get(order[0]);
  if (firstMissing) selectClip(firstMissing.key, { scroll: true });
  setStatus("Kész! Válassz egy hangot, vagy nyomd meg a Szóközt a felvételhez. Jó munkát! 🎙");
  document.body.dataset.ready = "true";
}

void boot();
