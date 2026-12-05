import {
  DEFAULT_COLOR_PALETTE_ID,
  PRIMARY_COLORS,
  SECONDARY_COLORS,
  applyAvatarToImg,
  buildColorPaletteId,
  createAvatarImg,
  createSpinningAvatar,
  parseColorPalette,
} from "../shared/avatarRenderer.js";
import { clearElement, el, setButtonLoading } from "../shared/domUtils.js";

let clientTimerId = null;

// Menghentikan interval countdown lokal di layar HP
export function stopClientTimers() {
  if (clientTimerId) {
    clearInterval(clientTimerId);
    clientTimerId = null;
  }
}

// Mengatur tema terang (cream) vs gelap (navy) untuk FINAL_PODIUM di HP
function setClientDarkTheme(isDark) {
  const body = document.getElementById("play-body");
  const header = document.getElementById("play-header");
  if (!body || !header) return;

  body.classList.toggle("bg-chronica-navy", isDark);
  body.classList.toggle("text-chronica-cream", isDark);
  body.classList.toggle("bg-chronica-cream", !isDark);
  body.classList.toggle("text-chronica-textPrimary", !isDark);

  header.classList.toggle("bg-chronica-navy", isDark);
  header.classList.toggle("border-chronica-cream/20", isDark);
  header.classList.toggle("bg-chronica-creamSoft/95", !isDark);
}

// Memformat sisa waktu countdown ke format 00:SS
function formatRemaining(sec) {
  const clamped = Math.max(0, Math.ceil(sec));
  const mins = String(Math.floor(clamped / 60)).padStart(2, "0");
  const secs = String(clamped % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

// Membuat badge countdown Mobile (disembunyikan jika Timer OFF)
function createClientTimerBadge(phaseEndsAt) {
  if (!phaseEndsAt) return null;

  const badge = el("span", {
    className:
      "inline-flex items-center justify-center rounded-full border-[1.5px] border-chronica-navy bg-chronica-yellow px-3 py-0.5 font-monoPin text-[14px] font-extrabold tracking-wider text-chronica-navy",
    text: formatRemaining((phaseEndsAt - Date.now()) / 1000),
  });

  clientTimerId = setInterval(() => {
    const remainingSec = (phaseEndsAt - Date.now()) / 1000;
    badge.textContent = formatRemaining(remainingSec);
    if (remainingSec <= 5 && remainingSec > 0) {
      badge.classList.add("bg-chronica-danger", "text-white");
    }
    if (remainingSec <= 0) {
      clearInterval(clientTimerId);
      clientTimerId = null;
    }
  }, 250);

  return badge;
}

// Membuat pemilih 2 baris: 8 Warna Primer (badan atas) x 8 Warna Sekunder (perut & kaki)
function createDualColorPicker(initialPaletteId, onSelectPalette) {
  const initial = parseColorPalette(initialPaletteId || DEFAULT_COLOR_PALETTE_ID);
  let activePrimary = initial.primaryColor;
  let activeSecondary = initial.secondaryColor;

  const primaryButtons = [];
  const secondaryButtons = [];

  function syncActiveStyles() {
    for (const { btn, hex } of primaryButtons) {
      const selected = hex === activePrimary;
      btn.setAttribute("aria-checked", String(selected));
      btn.className = selected
        ? "h-9 w-full rounded-chronica-sm border-[3px] border-chronica-navy ring-2 ring-chronica-coral ring-offset-1 scale-105 transition-transform"
        : "h-9 w-full rounded-chronica-sm border-2 border-chronica-navy/35 transition-transform hover:scale-105";
    }
    for (const { btn, hex } of secondaryButtons) {
      const selected = hex === activeSecondary;
      btn.setAttribute("aria-checked", String(selected));
      btn.className = selected
        ? "h-9 w-full rounded-chronica-sm border-[3px] border-chronica-navy ring-2 ring-chronica-coral ring-offset-1 scale-105 transition-transform"
        : "h-9 w-full rounded-chronica-sm border-2 border-chronica-navy/35 transition-transform hover:scale-105";
    }
  }

  function emitChange() {
    syncActiveStyles();
    const paletteId = buildColorPaletteId(activePrimary, activeSecondary);
    onSelectPalette?.(paletteId);
  }

  const primaryRow = el("div", {
    className: "grid grid-cols-8 gap-1.5",
    attrs: { role: "radiogroup", "aria-label": "Warna Primer Badan Atas" },
  });

  for (const color of PRIMARY_COLORS) {
    const btn = el("button", {
      attrs: {
        type: "button",
        role: "radio",
        title: color.label,
        "aria-label": `Primer ${color.label}`,
      },
      on: {
        click: () => {
          activePrimary = color.hex;
          emitChange();
        },
      },
    });
    btn.style.backgroundColor = color.hex;
    primaryButtons.push({ btn, hex: color.hex });
    primaryRow.appendChild(btn);
  }

  const secondaryRow = el("div", {
    className: "grid grid-cols-8 gap-1.5",
    attrs: { role: "radiogroup", "aria-label": "Warna Sekunder Perut & Kaki" },
  });

  for (const color of SECONDARY_COLORS) {
    const btn = el("button", {
      attrs: {
        type: "button",
        role: "radio",
        title: color.label,
        "aria-label": `Sekunder ${color.label}`,
      },
      on: {
        click: () => {
          activeSecondary = color.hex;
          emitChange();
        },
      },
    });
    btn.style.backgroundColor = color.hex;
    secondaryButtons.push({ btn, hex: color.hex });
    secondaryRow.appendChild(btn);
  }

  syncActiveStyles();

  return el(
    "div",
    { className: "space-y-3 text-left" },
    el(
      "div",
      { className: "space-y-1.5" },
      el("p", {
        className: "font-condensed text-xs font-bold uppercase tracking-wider text-chronica-navy",
        text: "Warna Primer (8 pilihan)",
      }),
      primaryRow
    ),
    el(
      "div",
      { className: "space-y-1.5" },
      el("p", {
        className: "font-condensed text-xs font-bold uppercase tracking-wider text-chronica-navy",
        text: "Warna Sekunder (8 pilihan)",
      }),
      secondaryRow
    )
  );
}

// Memperbarui counter progres menunggu di layar HP (X/N)
export function updateClientProgress({ submittedCount, totalPlayers }) {
  const counterEl = document.getElementById("client-wait-counter");
  if (counterEl) {
    counterEl.textContent = `${submittedCount}/${totalPlayers} Pemain Siap`;
  }
}

// Memperbarui jumlah pemain di layar Lobby HP
export function updateClientLobbyCount(players = []) {
  const countEl = document.getElementById("client-lobby-count");
  if (countEl) {
    const activeCount = players.filter((p) => p.isConnected).length;
    countEl.textContent = `${activeCount} Pemain di Lobby`;
  }
}

// 1. FORM GABUNG LOBBY (PIN 4 huruf + Nama + Pilihan 8x8 Warna Dual-Color)
export function renderJoinView(root, initialState, actions) {
  stopClientTimers();
  setClientDarkTheme(false);
  clearElement(root);

  let chosenPalette = parseColorPalette(
    initialState.colorPaletteId || DEFAULT_COLOR_PALETTE_ID
  ).colorPaletteId;

  const previewImg = createAvatarImg(chosenPalette, {
    alt: "Preview Karaktermu",
    className: "h-24 w-24",
  });

  const pinInput = el("input", {
    className:
      "mt-1.5 w-full rounded-chronica-md border-2 border-chronica-navy bg-chronica-white px-4 py-3 text-center font-monoPin text-[28px] font-extrabold uppercase tracking-[0.28em] text-chronica-navy focus:border-chronica-coral focus:outline-none",
    attrs: {
      id: "join-pin-input",
      type: "text",
      maxlength: "4",
      required: true,
      autocomplete: "off",
      autocapitalize: "characters",
      placeholder: "NQAM",
    },
    on: {
      input: () => {
        pinInput.value = pinInput.value
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, "")
          .slice(0, 4);
      },
    },
  });
  pinInput.value = (initialState.pin || "").toUpperCase().slice(0, 4);

  const nameInput = el("input", {
    className:
      "mt-1.5 w-full rounded-chronica-md border-2 border-chronica-navy bg-chronica-white px-4 py-3 text-base font-bold text-chronica-navy focus:border-chronica-coral focus:outline-none",
    attrs: {
      id: "join-nickname-input",
      type: "text",
      maxlength: "24",
      required: true,
      autocomplete: "nickname",
      placeholder: "Nama panggilanmu (maks. 24 huruf)",
    },
  });
  nameInput.value = initialState.nickname || "";

  const submitBtn = el("button", {
    className: "btn-mobile-coral w-full shadow-soft-sm",
    text: "Gabung Lobby >",
    attrs: { type: "submit" },
  });

  const form = el(
    "form",
    {
      className:
        "space-y-5 rounded-chronica-2xl border-[3px] border-chronica-navy bg-chronica-white p-6 shadow-retro-md",
      attrs: { novalidate: true },
      on: {
        submit: async (event) => {
          event.preventDefault();
          const pin = pinInput.value.trim().toUpperCase();
          const nickname = nameInput.value.trim();

          try {
            setButtonLoading(submitBtn, true, "Menghubungkan...");
            await actions.onJoin({
              pin,
              nickname,
              colorPaletteId: chosenPalette,
            });
          } finally {
            setButtonLoading(submitBtn, false);
          }
        },
      },
    },
    el(
      "div",
      { className: "text-center" },
      el("span", {
        className:
          "inline-block rounded-full bg-chronica-yellow px-3 py-0.5 text-[11px] font-extrabold text-chronica-navy",
        text: "GABUNG PERMAINAN",
      }),
      el("h1", {
        className: "mt-2 font-pixel text-[32px] font-bold text-chronica-navy",
        text: "MASUK LOBBY",
      })
    ),
    el(
      "div",
      {},
      el("label", {
        className: "block font-pixel text-base font-bold text-chronica-navy",
        text: "Kode PIN (4 Huruf)",
        attrs: { for: "join-pin-input" },
      }),
      pinInput
    ),
    el(
      "div",
      {},
      el("label", {
        className: "block font-pixel text-base font-bold text-chronica-navy",
        text: "Nama Panggilan",
        attrs: { for: "join-nickname-input" },
      }),
      nameInput
    ),
    el(
      "div",
      {
        className:
          "space-y-3 rounded-chronica-xl border-2 border-chronica-navy/15 bg-chronica-creamSoft p-4",
      },
      el(
        "div",
        { className: "flex items-center gap-4" },
        previewImg,
        el(
          "div",
          {},
          el("p", {
            className: "font-pixel text-lg font-bold text-chronica-navy",
            text: "Kustomisasi Karakter (64 Kombinasi)",
          }),
          el("p", {
            className: "text-xs text-chronica-textSecondary",
            text: "Pilih warna primer & sekunder favoritmu.",
          })
        )
      ),
      createDualColorPicker(chosenPalette, (paletteId) => {
        chosenPalette = paletteId;
        applyAvatarToImg(previewImg, paletteId);
      })
    ),
    submitBtn
  );

  root.appendChild(form);
}

// 2. FASE LOBBY CLIENT: Tampil avatar, pemilih warna 8x8 real-time, & status menunggu guru
export function renderClientLobbyView(root, state, actions) {
  stopClientTimers();
  setClientDarkTheme(false);
  clearElement(root);

  const avatarImg = createAvatarImg(state.colorPaletteId, {
    alt: `Karakter ${state.nickname}`,
    className: "h-28 w-28",
  });

  const card = el(
    "section",
    {
      className:
        "space-y-5 rounded-chronica-2xl border-[3px] border-chronica-navy bg-chronica-white p-6 text-center shadow-retro-md",
    },
    el(
      "div",
      { className: "space-y-1" },
      el("p", {
        className:
          "font-condensed text-xs font-bold uppercase tracking-widest text-chronica-textSecondary",
        text: `TERHUBUNG KE LOBBY • ${state.quizTitle || "CHRONICA"}`,
      }),
      el("p", {
        className: "font-monoPin text-[46px] font-extrabold leading-none tracking-[0.22em] text-chronica-coral",
        text: state.pin,
      })
    ),
    el(
      "div",
      {
        className:
          "mx-auto flex flex-col items-center gap-2 rounded-chronica-xl border-2 border-chronica-navy bg-chronica-creamSoft p-4",
      },
      avatarImg,
      el("p", {
        className: "font-pixel text-[24px] font-bold text-chronica-navy",
        text: state.nickname,
      })
    ),
    el(
      "div",
      { className: "space-y-2.5 text-left" },
      el("p", {
        className: "font-condensed text-sm font-bold text-chronica-navy",
        text: "GANTI WARNA REAL-TIME (LANGSUNG TAMPIL DI PROYEKTOR):",
      }),
      createDualColorPicker(state.colorPaletteId, (paletteId) => {
        applyAvatarToImg(avatarImg, paletteId);
        actions.onUpdateColor(paletteId);
      })
    ),
    el(
      "div",
      {
        className:
          "rounded-chronica-md border-2 border-chronica-navy bg-chronica-cream px-4 py-3",
      },
      el("p", {
        className: "font-pixel text-lg font-bold text-chronica-navy",
        text: "MENUNGGU GURU MEMULAI...",
      }),
      el("p", {
        className: "mt-0.5 font-condensed text-xs font-bold text-chronica-textSecondary",
        text: "0 Pemain di Lobby",
        attrs: { id: "client-lobby-count", "aria-live": "polite" },
      })
    )
  );

  root.appendChild(card);
  updateClientLobbyCount(state.players || []);
}

// Merender layar tunggu setelah siswa selesai kirim jawaban palsu atau voting
function renderWaitingScreen(root, { title, subtitle, submittedCount = 0, totalPlayers = 0 }) {
  stopClientTimers();
  clearElement(root);

  root.appendChild(
    el(
      "section",
      {
        className:
          "space-y-4 rounded-chronica-2xl border-[3px] border-chronica-navy bg-chronica-white p-7 text-center shadow-retro-md",
      },
      el("div", {
        className:
          "mx-auto flex h-16 w-16 items-center justify-center rounded-full border-2 border-chronica-navy bg-chronica-yellow font-pixel text-3xl font-bold text-chronica-navy",
        text: "OK",
      }),
      el("h1", {
        className: "font-pixel text-[28px] font-bold text-chronica-navy",
        text: title,
      }),
      el("p", {
        className: "text-sm font-medium text-chronica-textSecondary",
        text: subtitle,
      }),
      el("span", {
        className:
          "inline-block rounded-full border-2 border-chronica-navy bg-chronica-cream px-5 py-2 font-condensed text-base font-bold text-chronica-navy",
        text: `${submittedCount}/${totalPlayers} Pemain Siap`,
        attrs: { id: "client-wait-counter", "aria-live": "polite" },
      })
    )
  );
}

// 3. FASE WRITING_DECOY CLIENT: Input jawaban palsu maks 80 karakter
export function renderClientWritingView(root, payload, actions) {
  stopClientTimers();
  setClientDarkTheme(false);

  if (payload.hasSubmitted) {
    renderWaitingScreen(root, {
      title: "MENUNGGU PEMAIN LAIN",
      subtitle: "Jawaban palsumu sudah masuk! Siap-siap memilih jawaban.",
      submittedCount: payload.submittedCount || 1,
      totalPlayers: payload.totalPlayers || 2,
    });
    return;
  }

  clearElement(root);
  const timerBadge = createClientTimerBadge(payload.phaseEndsAt);

  const charCounter = el("span", {
    className: "font-condensed text-xs font-bold text-chronica-textSecondary",
    text: "0/80 karakter",
  });

  const decoyInput = el("textarea", {
    className:
      "mt-1.5 w-full rounded-chronica-md border-[3px] border-chronica-navy bg-chronica-white p-3.5 font-pixel text-[22px] font-bold text-chronica-navy placeholder:text-base placeholder:font-normal focus:border-chronica-coral focus:outline-none",
    attrs: {
      id: "decoy-text-input",
      rows: "3",
      maxlength: "80",
      required: true,
      placeholder: "Tulis jawaban palsu yang meyakinkan...",
    },
    on: {
      input: () => {
        charCounter.textContent = `${decoyInput.value.length}/80 karakter`;
      },
    },
  });

  const submitBtn = el("button", {
    className: "btn-mobile-coral w-full shadow-soft-sm",
    text: "Kirim Jawaban >",
    attrs: { type: "submit" },
  });

  const form = el(
    "form",
    {
      className: "space-y-4",
      attrs: { novalidate: true },
      on: {
        submit: async (event) => {
          event.preventDefault();
          const text = decoyInput.value.trim();
          try {
            setButtonLoading(submitBtn, true, "Mengirim...");
            const progress = await actions.onSubmitDecoy(text);
            renderWaitingScreen(root, {
              title: "MENUNGGU PEMAIN LAIN",
              subtitle: "Jawaban palsumu sudah masuk! Perhatikan layar proyektor.",
              submittedCount: progress?.submittedCount || 1,
              totalPlayers: progress?.totalPlayers || payload.totalPlayers || 2,
            });
          } catch {
            setButtonLoading(submitBtn, false);
            decoyInput.focus();
          }
        },
      },
    },
    el(
      "div",
      { className: "flex items-center justify-between gap-2" },
      el("span", {
        className:
          "font-condensed text-xs font-bold uppercase tracking-wider text-chronica-navy",
        text: `PERTANYAAN RONDE ${payload.roundNumber}/${payload.totalRounds}`,
      }),
      timerBadge
    ),
    el(
      "section",
      {
        className:
          "rounded-chronica-xl border-[3px] border-chronica-navy bg-chronica-white p-5 shadow-retro-md",
      },
      el("h1", {
        className: "font-pixel text-[22px] font-bold leading-snug text-chronica-navy",
        text: payload.questionText,
      })
    ),
    el(
      "section",
      { className: "space-y-1.5" },
      el(
        "div",
        { className: "flex items-center justify-between" },
        el("label", {
          className: "font-pixel text-base font-bold text-chronica-navy",
          text: "Ketik jawaban palsu:",
          attrs: { for: "decoy-text-input" },
        }),
        charCounter
      ),
      decoyInput
    ),
    submitBtn
  );

  root.appendChild(form);
}

// 4. FASE VOTING CLIENT: Maksimal 6 kartu Pil A-F (karangan sendiri di-disable) + Send >
export function renderClientVotingView(root, payload, actions) {
  stopClientTimers();
  setClientDarkTheme(false);

  if (payload.hasVoted) {
    renderWaitingScreen(root, {
      title: "PILIHAN TERKIRIM!",
      subtitle: "Menunggu teman lain selesai memilih jawaban...",
      submittedCount: payload.submittedCount || 1,
      totalPlayers: payload.totalPlayers || 2,
    });
    return;
  }

  clearElement(root);
  const timerBadge = createClientTimerBadge(payload.phaseEndsAt);

  let selectedOptionId = null;
  const optionRows = [];

  const sendBtn = el("button", {
    className: "btn-send-mobile shadow-soft-sm",
    text: "Send >",
    attrs: { type: "button", disabled: true },
  });

  function updateOptionStyles() {
    for (const { btn, badgeEl, opt } of optionRows) {
      if (opt.isOwnDecoy) continue;
      const isSelected = opt.optionId === selectedOptionId;
      btn.dataset.selected = String(isSelected);
      badgeEl.textContent = isSelected ? "DIPILIH" : opt.label;
      badgeEl.className = isSelected
        ? "shrink-0 rounded-full bg-chronica-navy px-2.5 py-1 font-pixel text-[12px] font-bold text-chronica-yellow"
        : "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-chronica-navy bg-chronica-cream font-condensed text-base font-bold text-chronica-slate";
    }
    sendBtn.disabled = !selectedOptionId;
  }

  const optionsList = el("div", { className: "space-y-2.5" });

  for (const opt of payload.options || []) {
    const badgeEl = el("span", {
      className: opt.isOwnDecoy
        ? "shrink-0 rounded-full bg-chronica-borderSubtle px-2.5 py-1 font-pixel text-[12px] font-bold text-chronica-textSecondary"
        : "flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-chronica-navy bg-chronica-cream font-condensed text-base font-bold text-chronica-slate",
      text: opt.isOwnDecoy ? "JAWABANMU" : opt.label,
    });

    const btn = el(
      "button",
      {
        className: "pil-option",
        attrs: {
          type: "button",
          disabled: Boolean(opt.isOwnDecoy),
        },
        on: {
          click: () => {
            if (opt.isOwnDecoy) return;
            selectedOptionId = opt.optionId;
            updateOptionStyles();
          },
        },
      },
      badgeEl,
      el("span", {
        className: "flex-1 leading-snug",
        text: opt.text,
      })
    );

    optionRows.push({ btn, badgeEl, opt });
    optionsList.appendChild(btn);
  }

  sendBtn.addEventListener("click", async () => {
    if (!selectedOptionId) return;
    try {
      setButtonLoading(sendBtn, true, "Kirim...");
      const progress = await actions.onSubmitVote(selectedOptionId);
      renderWaitingScreen(root, {
        title: "PILIHAN TERKIRIM!",
        subtitle: "Menunggu hasil reveal di layar proyektor...",
        submittedCount: progress?.submittedCount || 1,
        totalPlayers: progress?.totalPlayers || payload.totalPlayers || 2,
      });
    } catch {
      setButtonLoading(sendBtn, false);
    }
  });

  root.appendChild(
    el(
      "div",
      { className: "space-y-4" },
      el(
        "div",
        { className: "flex items-center justify-between gap-2" },
        el("span", {
          className:
            "font-condensed text-xs font-bold uppercase tracking-wider text-chronica-navy",
          text: `VOTING RONDE ${payload.roundNumber}/${payload.totalRounds}`,
        }),
        timerBadge
      ),
      el(
        "section",
        {
          className:
            "rounded-chronica-xl border-2 border-chronica-navy bg-chronica-white p-4 shadow-soft-sm",
        },
        el("h1", {
          className: "font-pixel text-[20px] font-bold leading-snug text-chronica-navy",
          text: payload.questionText,
        })
      ),
      optionsList,
      el("div", { className: "flex justify-end pt-1" }, sendBtn)
    )
  );
}

// 5. FASE REVEALING_DECOY CLIENT: Tahap CHOICE/VOTERS netral penuh antisipasi; VERDICT baru tampilkan hasil
export function renderClientRevealDecoyView(root, payload, playerPaletteId) {
  stopClientTimers();
  setClientDarkTheme(false);
  clearElement(root);

  const stage = payload.stage || "VERDICT";
  const outcome = payload.personalOutcome || { status: "NEUTRAL", message: "" };

  if (stage !== "VERDICT") {
    const isSelfVoted = outcome.status === "SUSPENSE_VOTED";
    root.appendChild(
      el(
        "section",
        {
          className:
            "space-y-4 rounded-chronica-2xl border-[3px] border-chronica-navy bg-chronica-white p-7 text-center shadow-retro-md",
        },
        el("span", {
          className: isSelfVoted
            ? "inline-block rounded-full border-2 border-chronica-navy bg-chronica-yellow px-4 py-1 font-pixel text-sm font-bold text-chronica-navy"
            : "inline-block rounded-full border border-chronica-navy/30 bg-chronica-cream px-4 py-1 font-pixel text-sm font-bold text-chronica-navy",
          text: isSelfVoted ? "PILIHANMU SEDANG DIBUKA!" : "PERHATIKAN LAYAR PROYEKTOR",
        }),
        el("h1", {
          className: "font-pixel text-[28px] font-bold leading-tight text-chronica-navy",
          text: payload.decoyText,
        }),
        el("p", {
          className: "text-sm font-bold text-chronica-textSecondary",
          text: outcome.message,
        })
      )
    );
    return;
  }

  const isFooled = outcome.status === "FOOLED";
  const isDeceiver = outcome.status === "DECEIVER";

  const cardClass = isFooled
    ? "animate-fooled border-chronica-danger bg-[#FFF0F0] text-chronica-dangerBright"
    : isDeceiver
    ? "animate-correct border-chronica-success bg-[#ECFDF0] text-chronica-success"
    : "border-chronica-navy bg-chronica-white text-chronica-navy";

  const badgeText = isFooled
    ? "TERTIPU! +0 POIN"
    : isDeceiver
    ? `BERHASIL MENIPU! +${outcome.points} POIN`
    : "JAWABAN PALSU TERUNGKAP";

  const celebrationAvatar = isDeceiver
    ? createSpinningAvatar(playerPaletteId, {
        alt: "Selebrasi Berhasil Menipu",
        className: "h-20 w-20 mx-auto",
      })
    : null;

  root.appendChild(
    el(
      "section",
      {
        className: `space-y-4 rounded-chronica-2xl border-[3px] p-7 text-center shadow-retro-md ${cardClass}`,
      },
      el("span", {
        className:
          "inline-block rounded-full border border-current px-4 py-1 font-pixel text-sm font-bold",
        text: badgeText,
      }),
      celebrationAvatar,
      el("h1", {
        className: "font-pixel text-[30px] font-bold leading-tight text-chronica-navy",
        text: payload.decoyText,
      }),
      el("p", {
        className: "text-sm font-bold",
        text: outcome.message,
      })
    )
  );
}

// 6. FASE REVEALING_ANSWER CLIENT: Tahap CHOICE/VOTERS netral anti-spoiler -> VERDICT status menang/salah
export function renderClientRevealAnswerView(root, payload, playerPaletteId) {
  stopClientTimers();
  setClientDarkTheme(false);
  clearElement(root);

  const stage = payload.stage || "VERDICT";
  const outcome = payload.personalOutcome || { status: "NO_ANSWER", pointsEarned: 0 };

  if (stage !== "VERDICT") {
    const isSelfVoted = outcome.status === "SUSPENSE_VOTED";
    root.appendChild(
      el(
        "section",
        {
          className:
            "space-y-4 rounded-chronica-2xl border-[3px] border-chronica-navy bg-chronica-white p-7 text-center shadow-retro-md",
        },
        el("span", {
          className: isSelfVoted
            ? "inline-block rounded-full border-2 border-chronica-navy bg-chronica-yellow px-4 py-1 font-pixel text-sm font-bold text-chronica-navy"
            : "inline-block rounded-full border border-chronica-navy/30 bg-chronica-cream px-4 py-1 font-pixel text-sm font-bold text-chronica-navy",
          text: isSelfVoted ? "PILIHANMU SEDANG DIBUKA!" : "PERHATIKAN LAYAR PROYEKTOR",
        }),
        el("h1", {
          className: "font-pixel text-[28px] font-bold leading-tight text-chronica-navy",
          text: payload.optionText || "",
        }),
        el("p", {
          className: "text-sm font-bold text-chronica-textSecondary",
          text: outcome.message || "Pilihan sedang diperiksa di layar utama...",
        })
      )
    );
    return;
  }

  const isCorrect = outcome.status === "CORRECT";

  const children = [
    el("span", {
      className: isCorrect
        ? "inline-block rounded-full border-2 border-chronica-success bg-[#ECFDF0] px-4 py-1 font-pixel text-base font-bold text-chronica-success"
        : "inline-block rounded-full border-2 border-chronica-danger bg-[#FFF0F0] px-4 py-1 font-pixel text-base font-bold text-chronica-danger",
      text: isCorrect ? "JAWABAN BENAR!" : "JAWABAN YANG BENAR",
    }),
    isCorrect
      ? createSpinningAvatar(playerPaletteId, {
          alt: "Selebrasi Jawaban Benar",
          className: "h-20 w-20 mx-auto",
        })
      : null,
    el("h1", {
      className: "font-pixel text-[32px] font-bold leading-tight text-chronica-navy",
      text: payload.correctAnswer || payload.optionText || "",
    }),
    el("p", {
      className: `font-pixel text-[24px] font-bold ${
        isCorrect ? "text-chronica-success" : "text-chronica-danger"
      }`,
      text: isCorrect
        ? `+${outcome.pointsEarned} Poin (Base +${outcome.basePoints} • Kecepatan +${outcome.speedBonus})`
        : outcome.message || "+0 Poin",
    }),
  ];

  if (payload.explanation) {
    children.push(
      el("p", {
        className:
          "rounded-chronica-md bg-chronica-surfaceMuted p-3.5 text-xs leading-relaxed text-chronica-textMuted",
        text: payload.explanation,
      })
    );
  }

  root.appendChild(
    el(
      "section",
      {
        className: `space-y-4 rounded-chronica-2xl border-[3px] border-chronica-navy bg-chronica-white p-6 text-center shadow-retro-md ${
          isCorrect ? "animate-correct" : ""
        }`,
      },
      ...children
    )
  );
}

// 7. FASE ROUND_RECAP CLIENT: Peringkat sementara & rincian performa ronde pribadi
export function renderClientRoundRecapView(root, payload) {
  stopClientTimers();
  setClientDarkTheme(false);
  clearElement(root);

  const summary = payload.personalSummary || {
    rank: "-",
    totalScore: 0,
    guessPoints: 0,
    foolPoints: 0,
    fooledByNicknames: [],
  };

  const children = [
    el("span", {
      className:
        "inline-block rounded-full bg-chronica-yellow px-4 py-1 font-condensed text-xs font-bold uppercase tracking-wider text-chronica-navy",
      text: `REKAP RONDE ${payload.roundNumber}/${payload.totalRounds}`,
    }),
    el("h1", {
      className: "font-pixel text-[36px] font-bold text-chronica-navy",
      text: `PERINGKAT #${summary.rank}`,
    }),
    el("p", {
      className: "font-pixel text-[44px] font-bold leading-none text-chronica-coralHover",
      text: `${summary.totalScore} pts`,
    }),
    el(
      "div",
      { className: "grid grid-cols-2 gap-3 pt-2" },
      el(
        "div",
        {
          className:
            "rounded-chronica-md border-2 border-chronica-navy/20 bg-chronica-creamSoft p-3",
        },
        el("p", {
          className: "text-xs font-bold text-chronica-textSecondary",
          text: "Poin Tebakan",
        }),
        el("p", {
          className: "font-pixel text-2xl font-bold text-chronica-success",
          text: `+${summary.guessPoints}`,
        })
      ),
      el(
        "div",
        {
          className:
            "rounded-chronica-md border-2 border-chronica-navy/20 bg-chronica-creamSoft p-3",
        },
        el("p", {
          className: "text-xs font-bold text-chronica-textSecondary",
          text: "Poin Nipu!",
        }),
        el("p", {
          className: "font-pixel text-2xl font-bold text-chronica-coralHover",
          text: `+${summary.foolPoints}`,
        })
      )
    ),
  ];

  if (summary.fooledByNicknames?.length > 0) {
    children.push(
      el("p", {
        className:
          "rounded-chronica-md bg-[#FFF0F0] px-3 py-2 text-xs font-bold text-chronica-danger",
        text: `Tertipu oleh: ${summary.fooledByNicknames.join(", ")}`,
      })
    );
  }

  children.push(
    el("p", {
      className: "text-xs font-semibold text-chronica-textSecondary",
      text: "Tunggu guru menekan Next > untuk lanjut ke soal berikutnya.",
    })
  );

  root.appendChild(
    el(
      "section",
      {
        className:
          "space-y-4 rounded-chronica-2xl border-[3px] border-chronica-navy bg-chronica-white p-6 text-center shadow-retro-md",
      },
      ...children
    )
  );
}

// 8. FASE FINAL_PODIUM CLIENT: Mode gelap, posisi akhir pribadi, avatar spin jika juara/peraih gelar
export function renderClientFinalPodiumView(root, payload, actions) {
  stopClientTimers();
  setClientDarkTheme(true);
  clearElement(root);

  const personal = payload.personalFinal || {
    rank: "-",
    score: 0,
    colorPaletteId: DEFAULT_COLOR_PALETTE_ID,
    correctCount: 0,
    fooledOthersCount: 0,
    fooledByCount: 0,
    title: null,
  };
  const awards = payload.personalAwards || [];
  const shouldSpin = personal.rank === 1 || awards.some((a) => a.awardKey !== "KORBAN_HOAKS");

  const avatarNode = shouldSpin
    ? createSpinningAvatar(personal.colorPaletteId, {
        alt: "Animasi Karaktermu",
        className: "h-24 w-24 mx-auto",
      })
    : createAvatarImg(personal.colorPaletteId, {
        alt: "Karaktermu",
        className: "h-24 w-24 mx-auto",
      });

  const awardsBlock =
    awards.length > 0
      ? el(
          "div",
          { className: "space-y-2 pt-2 text-left" },
          el("p", {
            className: "font-pixel text-base font-bold text-chronica-yellow",
            text: "PENGHARGAAN SPESIALMU:",
          }),
          ...awards.map((a) =>
            el(
              "div",
              {
                className:
                  "rounded-chronica-md border-2 border-chronica-coral bg-chronica-creamSoft px-4 py-2.5 text-chronica-navy",
              },
              el("p", { className: "font-pixel text-lg font-bold", text: a.title }),
              a.decoyText
                ? el("p", {
                    className: "font-pixel text-base font-bold text-chronica-coralHover",
                    text: `"${a.decoyText}"`,
                  })
                : null,
              el("p", {
                className: "text-xs font-semibold text-chronica-textSecondary",
                text: `${a.subtitle} (${a.metricLabel})`,
              })
            )
          )
        )
      : null;

  const newGameBtn = el("button", {
    className:
      "w-full rounded-chronica-md border-2 border-chronica-creamSoft bg-chronica-coral px-5 py-3.5 font-pixel text-lg font-bold text-chronica-creamSoft transition-colors hover:bg-chronica-cream hover:text-chronica-coral",
    text: "Gabung Game Baru",
    attrs: { type: "button" },
    on: {
      click: () => actions.onLeaveToJoin(),
    },
  });

  const cachedEval = actions.getCachedAiEvaluation?.(payload.sessionPlayerId);
  const aiErrorBanner = el("div", { className: "hidden" });

  function openAiEvaluationModal(evaluation) {
    const existingOverlay = document.getElementById("client-ai-eval-modal");
    existingOverlay?.remove();

    const closeBtn = el("button", {
      className:
        "rounded-chronica-sm border-2 border-chronica-navy bg-chronica-cream px-3 py-1 text-xs font-bold text-chronica-navy hover:bg-chronica-coral hover:text-chronica-creamSoft",
      text: "Tutup",
      attrs: { type: "button" },
      on: { click: () => overlay.remove() },
    });

    const topicsList = el(
      "ul",
      { className: "list-disc space-y-1 pl-5 text-xs text-chronica-navy" },
      ...(evaluation.topik_perlu_diperkuat || []).map((t) =>
        el("li", { text: t })
      )
    );

    const overlay = el(
      "div",
      {
        className:
          "fixed inset-0 z-50 flex items-center justify-center bg-chronica-navy/80 p-4 backdrop-blur-sm",
        attrs: {
          id: "client-ai-eval-modal",
          role: "dialog",
          "aria-modal": "true",
        },
        on: {
          click: (e) => {
            if (e.target === overlay) overlay.remove();
          },
        },
      },
      el(
        "div",
        {
          className:
            "max-h-[85vh] w-full max-w-md space-y-4 overflow-y-auto rounded-chronica-2xl border-[3px] border-chronica-navy bg-chronica-creamSoft p-5 text-left text-chronica-navy shadow-retro-lg",
        },
        el(
          "div",
          { className: "flex items-center justify-between gap-2 border-b border-chronica-navy/15 pb-3" },
          el(
            "div",
            {},
            el("span", {
              className:
                "inline-block rounded-full bg-chronica-yellow px-2.5 py-0.5 text-[10px] font-extrabold text-chronica-navy",
              text: "EVALUASI AI CHRONICA",
            }),
            el("h2", {
              className: "mt-1 font-sans text-lg font-bold text-chronica-navy",
              text: "Rapor & Ringkasan Materi",
            })
          ),
          closeBtn
        ),
        el(
          "section",
          { className: "rounded-chronica-lg border-2 border-chronica-navy/15 bg-chronica-white p-3.5" },
          el("h3", {
            className: "text-xs font-extrabold uppercase tracking-wide text-chronica-coralHover",
            text: "Ringkasan Performa",
          }),
          el("p", {
            className: "mt-1 text-xs leading-relaxed text-chronica-navy",
            text: evaluation.ringkasan_performa,
          })
        ),
        (evaluation.topik_perlu_diperkuat || []).length > 0
          ? el(
              "section",
              { className: "rounded-chronica-lg border-2 border-chronica-navy/15 bg-chronica-white p-3.5" },
              el("h3", {
                className: "text-xs font-extrabold uppercase tracking-wide text-chronica-coralHover",
                text: "Topik Perlu Diperkuat",
              }),
              el("div", { className: "mt-1.5" }, topicsList)
            )
          : null,
        el(
          "section",
          { className: "rounded-chronica-lg border-2 border-chronica-navy/15 bg-chronica-white p-3.5" },
          el("h3", {
            className: "text-xs font-extrabold uppercase tracking-wide text-chronica-success",
            text: "Materi Ringkas & Tips",
          }),
          el("p", {
            className: "mt-1 whitespace-pre-line text-xs leading-relaxed text-chronica-navy",
            text: evaluation.materi_ringkas,
          })
        )
      )
    );

    document.body.appendChild(overlay);
  }

  const aiEvalBtn = el("button", {
    className:
      "w-full rounded-chronica-md border-2 border-chronica-navy bg-chronica-yellow px-5 py-3.5 font-pixel text-lg font-bold text-chronica-navy transition-colors hover:bg-chronica-cream disabled:cursor-not-allowed disabled:opacity-60",
    text: cachedEval ? "Buka Hasil Evaluasi" : "Lihat Evaluasi AI",
    attrs: {
      type: "button",
      ...(payload.sessionId && payload.sessionPlayerId ? {} : { disabled: true }),
    },
    on: {
      click: async () => {
        aiErrorBanner.className = "hidden";
        aiErrorBanner.textContent = "";
        try {
          setButtonLoading(aiEvalBtn, true, "Menyiapkan Evaluasi AI...");
          const evaluation = await actions.onRequestAiEvaluation({
            sessionId: payload.sessionId,
            sessionPlayerId: payload.sessionPlayerId,
          });
          aiEvalBtn.dataset.originalText = "Buka Hasil Evaluasi";
          setButtonLoading(aiEvalBtn, false);
          openAiEvaluationModal(evaluation);
        } catch (err) {
          setButtonLoading(aiEvalBtn, false);
          aiErrorBanner.className =
            "rounded-chronica-md border-2 border-chronica-danger bg-[#FFF0F0] px-4 py-2.5 text-xs font-bold text-[#9E1C1A]";
          aiErrorBanner.textContent =
            err.message || "Gagal memuat Evaluasi AI saat ini.";
        }
      },
    },
  });

  root.appendChild(
    el(
      "section",
      { className: "space-y-4 text-center" },
      el("h1", {
        className: "font-pixel text-[36px] font-bold text-chronica-coral",
        text: "HASIL AKHIR",
      }),
      el(
        "div",
        {
          className:
            "space-y-3 rounded-chronica-2xl border-[3px] border-chronica-coral bg-chronica-white p-6 text-chronica-navy shadow-retro-md",
        },
        el("span", {
          className:
            "inline-block rounded-full bg-chronica-yellow px-4 py-1 font-pixel text-lg font-bold text-chronica-navy",
          text: `PERINGKAT #${personal.rank}`,
        }),
        avatarNode,
        personal.title
          ? el("p", {
              className: "text-sm font-extrabold text-chronica-coralHover",
              text: personal.title,
            })
          : null,
        el("p", {
          className: "font-pixel text-[52px] font-bold leading-none text-chronica-success",
          text: `${personal.score} pts`,
        }),
        el("p", {
          className: "font-condensed text-sm font-bold text-chronica-textSecondary",
          text: `Benar ${personal.correctCount}x • Nipu ${personal.fooledOthersCount}x • Ketipu ${personal.fooledByCount}x`,
        }),
        awardsBlock
      ),
      aiErrorBanner,
      aiEvalBtn,
      newGameBtn
    )
  );
}
