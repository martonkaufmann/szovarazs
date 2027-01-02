// Grown-up corner: 3-second hold gate + Hungarian settings / progress /
// install / reset panel. Built on native <dialog> elements (focus trapping,
// top layer and inert background come from the browser). Back/close requests
// are vetoed so only in-app buttons dismiss dialogs; desktop Esc is handled
// explicitly for the topmost dialog.
import { gameState } from "../game/GameContext.ts";
import { ISLANDS, ISLAND_POINTS_NEEDED, WORDS_PER_ISLAND } from "../data/islands.ts";
import { ISLAND_WORDS } from "../data/words.ts";
import { islandPoints, metCount, wordProgress } from "../logic/progress.ts";
import { TIMING } from "../game/timing.ts";
import { getInstallState, onInstallChange, promptInstall } from "../pwa/installPrompt.ts";
import { applyUpdate, getPwaState, onPwaChange } from "../pwa/registerSW.ts";


export interface AdultCornerHandle {
  openGate(): void;
  openPanel(): void;
}

const HOLD_CIRCUMFERENCE = 2 * Math.PI * 70;

export function createAdultCorner(): AdultCornerHandle {
  let dirty = false;

  // ── 0. Parent-visible persistence failure alert (never blocks gameplay) ──
  const storageBanner = document.createElement("div");
  storageBanner.id = "storage-warning";
  storageBanner.className = "storage-warning";
  storageBanner.setAttribute("role", "alert");
  storageBanner.hidden = !gameState.storageSaveFailed;
  const storageMsg = document.createElement("span");
  storageMsg.textContent = "A haladás most nem mentődik el a böngésző tárhelyébe. Újratöltés vagy bezárás után az új haladás elveszhet!";
  const storageClose = document.createElement("button");
  storageClose.type = "button";
  storageClose.className = "storage-warning-close";
  storageClose.setAttribute("aria-label", "Figyelmeztetés bezárása");
  storageClose.textContent = "✕";
  storageClose.addEventListener("click", () => {
    storageBanner.hidden = true;
  });
  const storageBox = document.createElement("div");
  storageBox.className = "storage-warning-box";
  storageBox.append(storageMsg, storageClose);
  storageBanner.append(storageBox);
  // Phaser also listens for mouse events on window; keep non-modal banner clicks from tapping the game underneath.
  for (const type of ["pointerdown", "pointerup", "mousedown", "mouseup", "touchstart", "touchend"]) {
    storageBanner.addEventListener(type, (ev) => ev.stopPropagation());
  }
  document.body.append(storageBanner);
  const saveStatusEl = document.createElement("p");
  const syncSaveStatus = (): void => {
    const failed = gameState.storageSaveFailed;
    saveStatusEl.className = failed ? "save-status save-status-error" : "save-status save-status-ok";
    saveStatusEl.textContent = failed
      ? "⚠ A mentés nem sikerül — a haladás csak ideiglenesen marad meg ebben a munkamenetben."
      : "✔ A haladás mentése működik.";
  };
  syncSaveStatus();
  gameState.onStorageStatusChange((failed) => {
    storageBanner.hidden = !failed;
    syncSaveStatus();
  });

  // ── 1. Hold-to-open gate ─────────────────────────────────────────────────
  const gate = document.createElement("dialog");
  gate.className = "sz-dialog gate-dialog";
  gate.setAttribute("aria-labelledby", "gate-title");
  gate.innerHTML = `
    <button type="button" class="gate-close" aria-label="Mégse">✕</button>
    <div class="gate-body">
      <h1 id="gate-title">Felnőtteknek</h1>
      <p>Tartsd nyomva a gombot 3 másodpercig a beállítások megnyitásához.</p>
      <div class="hold-wrap">
        <svg class="hold-ring" viewBox="0 0 164 164" aria-hidden="true">
          <circle class="ring-bg" cx="82" cy="82" r="70"></circle>
          <circle class="ring-fg" cx="82" cy="82" r="70"></circle>
        </svg>
        <button type="button" class="hold-btn" id="adult-hold" autofocus aria-label="Tartsd nyomva 3 másodpercig a beállításokért">
          <span><span class="hold-icon" aria-hidden="true">⚙</span>Nyomd és<br />tartsd</span>
        </button>
      </div>
      <span class="hold-hint">amíg a kör körbefut · elengedve megszakad</span>
    </div>`;
  document.body.append(gate);
  const holdBtn = gate.querySelector<HTMLButtonElement>("#adult-hold")!;
  const ringFg = gate.querySelector<SVGCircleElement>(".ring-fg")!;
  ringFg.style.strokeDasharray = String(HOLD_CIRCUMFERENCE);
  ringFg.style.strokeDashoffset = String(HOLD_CIRCUMFERENCE);
  // Phaser's mouse manager also processes pointer events whose target is a DOM
  // dialog button; pause scene input plugins whenever any adult dialog is open.
  let lastModalOpen = false;
  function syncModalState(): void {
    const open = document.querySelector("dialog.sz-dialog[open]") !== null;
    if (open !== lastModalOpen) {
      lastModalOpen = open;
      gameState.onModalChange?.(open);
    }
  }

  const gateClose = gate.querySelector<HTMLButtonElement>(".gate-close")!;

  let holding = false;
  let holdStart = 0;
  let holdRaf = 0;

  const setRing = (progress: number): void => {
    const p = Math.min(1, Math.max(0, progress));
    ringFg.style.strokeDashoffset = String(HOLD_CIRCUMFERENCE * (1 - p));
  };

  const tick = (): void => {
    if (!holding) return;
    const p = (performance.now() - holdStart) / TIMING.adultHoldMs;
    setRing(p);
    if (p >= 1) {
      holding = false;
      holdBtn.classList.remove("holding");
      completeGate();
      return;
    }
    holdRaf = requestAnimationFrame(tick);
  };

  const beginHold = (ev?: Event): void => {
    if (holding || adult.open) return;
    ev?.preventDefault();
    holding = true;
    holdStart = performance.now();
    holdBtn.classList.add("holding");
    if (ev instanceof PointerEvent) {
      try {
        holdBtn.setPointerCapture(ev.pointerId);
      } catch {
        /* not fatal */
      }
    }
    holdRaf = requestAnimationFrame(tick);
  };

  const cancelHold = (): void => {
    if (!holding) return;
    holding = false;
    cancelAnimationFrame(holdRaf);
    holdBtn.classList.remove("holding");
    setRing(0);
  };

  const completeGate = (): void => {
    setRing(0);
    if (gate.open) gate.close("ok");
    openPanel();
  };

  holdBtn.addEventListener("pointerdown", beginHold);
  holdBtn.addEventListener("pointerup", cancelHold);
  holdBtn.addEventListener("pointercancel", cancelHold);
  // NOTE: lostpointercapture is NOT used to cancel — some Android browsers drop
  // capture while the finger is still down, which would abort a valid hold.
  window.addEventListener("pointerup", cancelHold);
  window.addEventListener("pointercancel", cancelHold);
  holdBtn.addEventListener("contextmenu", (ev) => ev.preventDefault());
  holdBtn.addEventListener("selectstart", (ev) => ev.preventDefault());
  holdBtn.addEventListener("keydown", (ev) => {
    if (ev.key === " " || ev.key === "Enter") {
      if (!ev.repeat) beginHold(ev);
    }
  });
  holdBtn.addEventListener("keyup", (ev) => {
    if (ev.key === " " || ev.key === "Enter") {
      ev.preventDefault();
      cancelHold();
    }
  });
  holdBtn.addEventListener("click", (ev) => {
    // Pointer/keyboard activation is handled above; an unsupported synthetic
    // click must never open the panel without the full hold.
    ev.preventDefault();
  });
  gateClose.addEventListener("click", () => {
    cancelHold();
    gate.close("cancel");
  });
  gate.addEventListener("close", () => {
    cancelHold();
    syncModalState();
  });
  gate.addEventListener("click", (ev) => {
    if (ev.target === gate) {
      cancelHold();
      gate.close("cancel");
    }
  });
  window.addEventListener("blur", cancelHold);

  // ── 2. Reset confirmation (nested native modal dialog) ───────────────────
  const confirm = document.createElement("dialog");
  confirm.className = "sz-dialog confirm-dialog";
  confirm.setAttribute("aria-labelledby", "confirm-title");
  confirm.innerHTML = `
    <div class="confirm-body">
      <h1 id="confirm-title">Biztosan törlöd az összes haladást?</h1>
      <p>Minden sziget újra elalszik, és a szavak, csillagok eltűnnek. Ez nem visszavonható. A hangerő-beállítások megmaradnak.</p>
      <form method="dialog" class="confirm-actions">
        <button type="submit" value="cancel" class="btn" autofocus>Mégse</button>
        <button type="submit" value="confirm" class="btn solid-danger">Igen, törlöm</button>
      </form>
    </div>`;
  document.body.append(confirm);
  for (const btn of confirm.querySelectorAll<HTMLButtonElement>('button[type="submit"]')) {
    btn.addEventListener("click", (ev) => {
      ev.preventDefault();
      if (confirm.open) confirm.close(btn.value);
    });
  }

  // ── 3. Adult panel ───────────────────────────────────────────────────────
  const adult = document.createElement("dialog");
  adult.className = "sz-dialog adult-dialog";
  adult.setAttribute("aria-labelledby", "adult-title");
  // explicit close handler below complements <form method="dialog"> for WebViews

  adult.innerHTML = `
    <form method="dialog" class="adult-head">
      <div>
        <h1 id="adult-title">Szóvarázs — Szülőknek</h1>
        <p>Hangok, haladás, telepítés és adatvédelem. A gyerekjáték eközben nyugodtan vár a háttérben.</p>
      </div>
      <button type="submit" value="close" class="btn" autofocus>Bezárás</button>
    </form>
    <div class="dialog-body">
      <section class="adult-section" aria-labelledby="adult-audio-title">
        <h2 id="adult-audio-title">Hangok</h2>
        <div class="slider-row">
          <label for="adult-voice">Beszéd hangereje</label>
          <input id="adult-voice" type="range" min="0" max="100" step="1" />
          <output id="adult-voice-out" for="adult-voice">100%</output>
        </div>
        <div class="slider-row">
          <label for="adult-sfx">Hanghatások</label>
          <input id="adult-sfx" type="range" min="0" max="100" step="1" />
          <output id="adult-sfx-out" for="adult-sfx">75%</output>
        </div>
        <div class="slider-row">
          <label for="adult-music">Zene</label>
          <input id="adult-music" type="range" min="0" max="100" step="1" />
          <output id="adult-music-out" for="adult-music">40%</output>
        </div>
        <p class="hint">Beszéd közben a zene automatikusan halkabbra veszi magát, hogy a hangok tisztán hallhatóak legyenek.</p>
      </section>

      <section class="adult-section" aria-labelledby="adult-unlock-title">
        <h2 id="adult-unlock-title">Szigetek feloldása</h2>
        <label class="switch-row" for="adult-unlock-all">
          <input type="checkbox" id="adult-unlock-all" role="switch" />
          Minden sziget feloldása most
        </label>
        <p class="hint">Normál esetben minden sziget 5 pontot kér: a betűátrajzoló, a betűsorba rendező és a kép-párosító feladatok egyaránt pontot adnak. 5 pontnál a következő sziget felébred. Ez a kapcsoló azonnal mind a ${ISLANDS.length} szigetet elérhetővé teszi.</p>
      </section>

      <section class="adult-section" aria-labelledby="adult-progress-title">
        <header>
          <h2 id="adult-progress-title">Haladás áttekintése</h2>
          <span class="hint">Szigetenként a pontok és az életre keltett szavak.</span>
        </header>
        <div class="legend" aria-hidden="true">
          <span><i class="dot status-not-met"></i> még nincs életre keltve</span>
          <span><i class="dot status-met"></i> életre keltve</span>
        </div>
        <div id="adult-progress"></div>
      </section>

      <section class="adult-section" aria-labelledby="adult-install-title">
        <h2 id="adult-install-title">Telepítés és frissítés</h2>
        <div id="adult-install" class="install-status"></div>
        <div id="adult-install-actions" class="action-row"></div>
        <div id="adult-update-row" class="action-row"></div>
      </section>

      <section class="adult-section" aria-labelledby="adult-privacy-title">
        <h2 id="adult-privacy-title">Adatvédelem és haladás</h2>
        <p class="hint">Minden haladás és hang a készülékeden marad. A játék internet nélkül is működik, nem tartalmaz reklámot, követőkódot, fiókot vagy vásárlást. A böngésző „webhelyadatok törlése” művelete vagy az alkalmazás törlése a haladást is törli.</p>
        <div class="action-row">
          <button type="button" class="btn danger" id="adult-reset-btn">Haladás törlése…</button>
        </div>
        <p id="adult-live" class="hint" aria-live="polite"></p>
      </section>

      <div class="adult-foot">
        <span>Szóvarázs · magyar olvasójáték 5–7 éveseknek</span>
        <span>Minden adat a készüléken marad.</span>
      </div>
    </div>`;
  document.body.append(adult);

  // Back / CloseWatcher requests (Android back gesture) must not dismiss
  // dialogs: only the on-screen buttons navigate. Desktop Esc stays available
  // via the explicit topmost-dialog handler below.
  const vetoCancel = (dialog: HTMLDialogElement): void => {
    dialog.addEventListener("cancel", (ev) => ev.preventDefault());
  };
  vetoCancel(gate);
  vetoCancel(confirm);
  vetoCancel(adult);

  window.addEventListener(
    "keydown",
    (ev) => {
      if (ev.key !== "Escape" || ev.repeat || ev.defaultPrevented) return;
      // DOM order is gate, confirm, adult — but confirm is nested above adult.
      const top = confirm.open ? confirm : adult.open ? adult : gate.open ? gate : null;
      if (!top) return;
      ev.preventDefault();
      if (top === confirm) confirm.close("cancel");
      else if (top === adult) adult.close("close");
      else gate.close("cancel");
    },
    true,
  );

  const voiceInput = adult.querySelector<HTMLInputElement>("#adult-voice")!;
  const sfxInput = adult.querySelector<HTMLInputElement>("#adult-sfx")!;
  const musicInput = adult.querySelector<HTMLInputElement>("#adult-music")!;
  const voiceOut = adult.querySelector<HTMLOutputElement>("#adult-voice-out")!;
  const sfxOut = adult.querySelector<HTMLOutputElement>("#adult-sfx-out")!;
  const musicOut = adult.querySelector<HTMLOutputElement>("#adult-music-out")!;
  const unlockCheckbox = adult.querySelector<HTMLInputElement>("#adult-unlock-all")!;
  const progressHost = adult.querySelector<HTMLDivElement>("#adult-progress")!;
  const installHost = adult.querySelector<HTMLDivElement>("#adult-install")!;
  const installActions = adult.querySelector<HTMLDivElement>("#adult-install-actions")!;
  const updateRow = adult.querySelector<HTMLDivElement>("#adult-update-row")!;
  const resetBtn = adult.querySelector<HTMLButtonElement>("#adult-reset-btn")!;
  const liveMsg = adult.querySelector<HTMLParagraphElement>("#adult-live")!;
  const adultCloseBtn = adult.querySelector<HTMLButtonElement>('.adult-head button[type="submit"]')!;
  adultCloseBtn.addEventListener("click", (ev) => {
    ev.preventDefault();
    if (adult.open) adult.close("close");
  });

  const pct = (v: number): string => `${Math.round(v * 100)}%`;

  function syncAudioInputs(): void {
    const s = gameState.progress.settings;
    voiceInput.value = String(Math.round(s.voiceVolume * 100));
    sfxInput.value = String(Math.round(s.sfxVolume * 100));
    musicInput.value = String(Math.round(s.musicVolume * 100));
    voiceOut.textContent = pct(s.voiceVolume);
    sfxOut.textContent = pct(s.sfxVolume);
    musicOut.textContent = pct(s.musicVolume);
  }

  voiceInput.addEventListener("input", () => {
    const v = Number(voiceInput.value) / 100;
    voiceOut.textContent = pct(v);
    gameState.updateSettings({ voiceVolume: v });
  });
  sfxInput.addEventListener("input", () => {
    const v = Number(sfxInput.value) / 100;
    sfxOut.textContent = pct(v);
    gameState.updateSettings({ sfxVolume: v });
  });
  sfxInput.addEventListener("change", () => gameState.audio.playSfx("ui_button"));
  musicInput.addEventListener("input", () => {
    const v = Number(musicInput.value) / 100;
    musicOut.textContent = pct(v);
    gameState.updateSettings({ musicVolume: v });
  });

  unlockCheckbox.addEventListener("change", () => {
    gameState.updateSettings({ unlockAll: unlockCheckbox.checked });
    dirty = true;
    renderProgress();
    liveMsg.textContent = unlockCheckbox.checked ? "Minden sziget feloldva." : "Ismét a haladás szerint nyílnak a szigetek.";
  });

  function renderProgress(): void {
    progressHost.replaceChildren();
    progressHost.append(saveStatusEl);
    syncSaveStatus();
    const state = gameState.progress;
    for (const island of ISLANDS) {
      const words = ISLAND_WORDS[island.id];
      const met = metCount(state, island.id);
      const points = islandPoints(state, island.id);
      const block = document.createElement("div");
      block.className = "island-progress";
      const header = document.createElement("header");
      const h3 = document.createElement("h3");
      h3.textContent = `${island.index + 1}. ${island.nameHu}`;
      const meta = document.createElement("span");
      meta.className = "island-meta";
      meta.textContent = `${points} / ${ISLAND_POINTS_NEEDED} pont · ${met} / ${WORDS_PER_ISLAND} szó`;
      header.append(h3, meta);
      const ul = document.createElement("ul");
      ul.className = "word-grid";
      for (const word of words) {
        const metWord = wordProgress(state, word.id).met;
        const status = metWord ? "met" : "not-met";
        const stateHu = metWord ? "életre keltve" : "még nincs életre keltve";
        const li = document.createElement("li");
        li.className = `word-chip status-${status}`;
        li.title = `${word.text}: ${stateHu}`;
        const dot = document.createElement("i");
        dot.className = `dot status-${status}`;
        dot.setAttribute("aria-hidden", "true");
        const name = document.createElement("span");
        name.textContent = word.text;
        const sr = document.createElement("span");
        sr.className = "sr-only";
        sr.textContent = `: ${stateHu}`;
        li.append(dot, name, sr);
        ul.append(li);
      }
      block.append(header, ul);
      progressHost.append(block);
    }
  }

  let installNotice = "";
  function renderInstall(): void {
    const info = getInstallState();
    installHost.replaceChildren();
    installActions.replaceChildren();
    if (info.standalone) {
      installHost.innerHTML = `<strong>✔ Az alkalmazás már a főképernyőn van.</strong> Nyisd meg onnan; internet nélkül is működik.`;
      return;
    }
    if (installNotice) {
      installHost.innerHTML = `<strong>Köszönjük!</strong> ${installNotice}`;
      return;
    }
    if (info.canInstall) {
      installHost.innerHTML = `<strong>Telepítsd a Szóvarázst a főképernyőre!</strong> Egy koppintással felkerül az ikon, és utána már offline is játszható.`;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn primary";
      btn.textContent = "Telepítés a főképernyőre";
      btn.addEventListener("click", () => {
        void (async () => {
          const outcome = await promptInstall();
          installNotice = outcome === "accepted" ? "Az ikon hamarosan megjelenik a főképernyőn." : "";
          renderInstall();
        })();
      });
      installActions.append(btn);
    } else {
      installHost.innerHTML =
        `<strong>Telepítés Android Chrome-ból:</strong> nyisd meg a Chrome menüjét (⋮), majd válaszd a „Hozzáadás a főképernyőhöz” vagy az „Alkalmazás telepítése” pontot.` +
        (installNotice ? ` <em>${installNotice}</em>` : "");
    }
  }

  function renderUpdate(): void {
    const pwa = getPwaState();
    updateRow.replaceChildren();
    if (pwa.updateReady) {
      const note = document.createElement("span");
      note.className = "hint";
      note.textContent = "Új verzió áll készen. A jelenlegi játék nem szakad meg; frissítheted most, vagy majd a következő indításkor.";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn primary";
      btn.textContent = "Frissítés most";
      btn.addEventListener("click", () => {
        gameState.audio.stopVoice(20);
        applyUpdate();
      });
      updateRow.append(btn, note);
    } else {
      const note = document.createElement("span");
      note.className = "hint";
      note.textContent = "A játék a legfrissebb elérhető verziót használja.";
      updateRow.append(note);
    }
  }

  onInstallChange(() => {
    if (adult.open) renderInstall();
  });
  onPwaChange(() => {
    if (adult.open) renderUpdate();
  });

  resetBtn.addEventListener("click", () => {
    if (!confirm.open) confirm.showModal();
    syncModalState();
  });
  confirm.addEventListener("close", () => {
    syncModalState();
    const value = confirm.returnValue;
    confirm.returnValue = "";
    if (value === "confirm") {
      gameState.resetProgress();
      dirty = true;
      syncAudioInputs();
      unlockCheckbox.checked = false;
      renderProgress();
      liveMsg.textContent = "Minden haladás törölve. A szigetek újra alszanak.";
    }
  });

  adult.addEventListener("close", () => {
    liveMsg.textContent = "";
    syncModalState();
    if (dirty) {
      dirty = false;
      gameState.refreshAfterAdult();
    }
  });
  adult.addEventListener("click", (ev) => {
    // Clicking the dark backdrop closes only when the press started outside.
    if (ev.target === adult) {
      const rect = adult.getBoundingClientRect();
      const inside = ev.clientX >= rect.left && ev.clientX <= rect.right && ev.clientY >= rect.top && ev.clientY <= rect.bottom;
      if (!inside) adult.close("backdrop");
    }
  });

  function openGate(): void {
    if (gate.open || adult.open || confirm.open) return;
    cancelHold();
    setRing(0);
    gate.showModal();
    holdBtn.focus({ preventScroll: true });
    syncModalState();
  }

  function openPanel(): void {
    if (adult.open) return;
    cancelHold();
    setRing(0);
    syncAudioInputs();
    unlockCheckbox.checked = gameState.progress.settings.unlockAll;
    renderProgress();
    renderInstall();
    renderUpdate();
    liveMsg.textContent = "";
    adult.showModal();
    syncModalState();
  }

  return { openGate, openPanel };
}
