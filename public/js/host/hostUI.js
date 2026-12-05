import {
  applyAvatarToImg,
  createAvatarImg,
  createSpinningAvatar,
  parseColorPalette,
} from "../shared/avatarRenderer.js";
import { clearElement, el, setButtonLoading } from "../shared/domUtils.js";

let countdownTimerId = null;
const activeTimeouts = [];
const activeIntervals = [];
const lobbyAvatarImgMap = new Map();

// Menjadwalkan timeout yang terlacak agar aman dibersihkan saat pindah fase / Main Lagi
function trackTimeout(fn, delayMs) {
  const id = setTimeout(() => {
    const idx = activeTimeouts.indexOf(id);
    if (idx !== -1) activeTimeouts.splice(idx, 1);
    fn();
  }, delayMs);
  activeTimeouts.push(id);
  return id;
}

// Menjadwalkan interval yang terlacak agar tidak pernah bocor antar sesi
function trackInterval(fn, intervalMs) {
  const id = setInterval(fn, intervalMs);
  activeIntervals.push(id);
  return id;
}

// Menghentikan seluruh timer aktif (countdown fase, animasi intro podium, & auto-flip kartu gelar)
export function stopHostTimers() {
  if (countdownTimerId) {
    clearInterval(countdownTimerId);
    countdownTimerId = null;
  }
  while (activeTimeouts.length > 0) {
    clearTimeout(activeTimeouts.pop());
  }
  while (activeIntervals.length > 0) {
    clearInterval(activeIntervals.pop());
  }
}

// Mengatur tema latar cream (gameplay normal) vs navy gelap (FINAL_PODIUM)
function setHostDarkTheme(isDark) {
  const body = document.getElementById("host-body");
  const header = document.getElementById("host-header");
  if (!body || !header) return;

  body.classList.toggle("bg-chronica-navy", isDark);
  body.classList.toggle("text-chronica-cream", isDark);
  body.classList.toggle("bg-chronica-cream", !isDark);
  body.classList.toggle("text-chronica-textPrimary", !isDark);

  header.classList.toggle("bg-chronica-navy", isDark);
  header.classList.toggle("border-chronica-cream/20", isDark);
  header.classList.toggle("bg-chronica-creamSoft/90", !isDark);
}

// Memformat sisa detik menjadi 00:SS
function formatRemainingSeconds(sec) {
  const clamped = Math.max(0, Math.ceil(sec));
  const mins = String(Math.floor(clamped / 60)).padStart(2, "0");
  const secs = String(clamped % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

// Membuat TimerBadge yang berhitung mundur secara real-time (disembunyikan jika Timer OFF)
function createTimerBadge(phaseEndsAt) {
  if (!phaseEndsAt) return null;

  const badge = el("div", {
    className: "timer-badge min-w-[132px]",
    text: formatRemainingSeconds((phaseEndsAt - Date.now()) / 1000),
    attrs: { "aria-live": "off" },
  });

  countdownTimerId = setInterval(() => {
    const remainingSec = (phaseEndsAt - Date.now()) / 1000;
    badge.textContent = formatRemainingSeconds(remainingSec);
    if (remainingSec <= 5 && remainingSec > 0) {
      badge.classList.add("bg-chronica-danger", "text-white");
    }
    if (remainingSec <= 0) {
      clearInterval(countdownTimerId);
      countdownTimerId = null;
    }
  }, 250);

  return badge;
}

// Memperbarui status countdown 90 detik & label Ditahan oleh Guru pada tahap Reveal Jawaban Benar
export function updateRevealAnswerTimerState({
  isPaused = false,
  remainingMs = 90000,
  revealEndsAt = null,
} = {}) {
  if (countdownTimerId) {
    clearInterval(countdownTimerId);
    countdownTimerId = null;
  }

  const badge = document.getElementById("reveal-answer-timer-badge");
  const pauseBtn = document.getElementById("reveal-pause-btn");
  if (!badge) return;

  if (isPaused) {
    const pausedSec = Math.max(0, (Number(remainingMs) || 0) / 1000);
    badge.className =
      "inline-flex items-center justify-center rounded-full border-2 border-chronica-navy bg-chronica-yellow px-4 py-1.5 font-sans text-sm font-extrabold text-chronica-navy shadow-soft-sm";
    badge.textContent = `Ditahan oleh Guru (${formatRemainingSeconds(pausedSec)})`;
    if (pauseBtn) {
      pauseBtn.textContent = "Lanjutkan Timer";
      pauseBtn.className =
        "rounded-chronica-md border-2 border-chronica-navy bg-chronica-yellow px-4 py-2 text-sm font-extrabold text-chronica-navy shadow-soft-sm transition-colors hover:opacity-90";
    }
    return;
  }

  const targetEndMs =
    Number(revealEndsAt) || Date.now() + Math.max(1000, Number(remainingMs) || 90000);

  badge.className = "timer-badge min-w-[120px]";
  if (pauseBtn) {
    pauseBtn.textContent = "Tahan Timer";
    pauseBtn.className =
      "rounded-chronica-md border-2 border-chronica-navy bg-chronica-white px-4 py-2 text-sm font-bold text-chronica-navy shadow-soft-sm transition-colors hover:bg-chronica-yellow hover:text-chronica-navy";
  }

  function syncTick() {
    const remainingSec = (targetEndMs - Date.now()) / 1000;
    badge.textContent = formatRemainingSeconds(remainingSec);
    if (remainingSec <= 5 && remainingSec > 0) {
      badge.classList.add("bg-chronica-danger", "text-white");
    }
    if (remainingSec <= 0 && countdownTimerId) {
      clearInterval(countdownTimerId);
      countdownTimerId = null;
    }
  }

  syncTick();
  countdownTimerId = setInterval(syncTick, 250);
}

// Membuat footer standar layar proyektor Host (status kiri, counter X/N, tombol Next >)
function createHostFooter({
  leftText,
  counterText,
  nextLabel = "Next >",
  nextDisabled = false,
  onNext,
}) {
  const counterEl = counterText
    ? el("span", {
        className:
          "rounded-full border-2 border-chronica-navy bg-chronica-creamSoft px-5 py-2 font-condensed text-[28px] font-bold text-chronica-navy",
        text: counterText,
        attrs: { id: "host-progress-counter", "aria-live": "polite" },
      })
    : null;

  const nextBtn = onNext
    ? el("button", {
        className: "btn-next-desktop border-2 border-chronica-navy shadow-soft-sm",
        text: nextLabel,
        attrs: {
          id: "host-next-btn",
          type: "button",
          disabled: nextDisabled,
        },
        on: {
          click: async () => {
            try {
              setButtonLoading(nextBtn, true, "Lanjut...");
              await onNext();
            } catch {
              setButtonLoading(nextBtn, false);
            }
          },
        },
      })
    : null;

  const footer = el(
    "footer",
    {
      className:
        "mt-6 flex flex-wrap items-center justify-between gap-4 rounded-chronica-xl border-[3px] border-chronica-navy bg-chronica-coral px-6 py-4 shadow-retro-md",
    },
    el("p", {
      className: "font-condensed text-[20px] font-bold text-chronica-creamSoft",
      text: leftText || "",
    }),
    el("div", { className: "flex items-center gap-4" }, counterEl, nextBtn)
  );

  return { footer, counterEl, nextBtn };
}

// Membuat bar atas kecil dengan tombol opsional Lewati Reveal >> saat sekuens otomatis berjalan
function createRevealHeaderBar(labelText, onSkipReveal) {
  const skipBtn = onSkipReveal
    ? el("button", {
        className:
          "rounded-full border-2 border-chronica-navy/40 bg-chronica-white px-4 py-1 text-xs font-bold text-chronica-textSecondary transition-colors hover:border-chronica-navy hover:bg-chronica-yellow hover:text-chronica-navy",
        text: "Lewati Reveal >>",
        attrs: { type: "button" },
        on: {
          click: async () => {
            try {
              setButtonLoading(skipBtn, true, "Melewati...");
              await onSkipReveal();
            } catch {
              setButtonLoading(skipBtn, false);
            }
          },
        },
      })
    : null;

  return el(
    "div",
    { className: "mb-4 flex flex-wrap items-center justify-between gap-3" },
    el("span", {
      className:
        "rounded-full border-2 border-chronica-navy bg-chronica-white px-4 py-1 font-condensed text-sm font-bold uppercase tracking-wider text-chronica-navy",
      text: labelText,
    }),
    skipBtn
  );
}

// Memperbarui angka counter X/N dan status tombol Next > secara instan
export function updateHostProgress({ submittedCount, totalPlayers, canHostAdvance }) {
  const counterEl = document.getElementById("host-progress-counter");
  const nextBtn = document.getElementById("host-next-btn");
  if (counterEl) {
    counterEl.textContent = `${submittedCount}/${totalPlayers}`;
  }
  if (nextBtn) {
    nextBtn.disabled = !canHostAdvance;
  }
}

// Memperbarui warna 1 pemain di grid Lobby tanpa merender ulang seluruh elemen
export function updateLobbyPlayerColor(playerId, colorPaletteId) {
  const img = lobbyAvatarImgMap.get(playerId);
  if (img) {
    applyAvatarToImg(img, colorPaletteId);
  }
}

// Merender ulang daftar pemain di Lobby Host secara real-time
export function updateLobbyPlayersList(players = [], canStart = false) {
  const grid = document.getElementById("host-lobby-players-grid");
  const counterPill = document.getElementById("host-lobby-counter");
  const startBtn = document.getElementById("host-start-btn");

  if (counterPill) {
    const activeCount = players.filter((p) => p.isConnected).length;
    counterPill.textContent = `${activeCount} Pemain Bergabung`;
  }
  if (startBtn) {
    startBtn.disabled = !canStart;
  }
  if (!grid) return;

  clearElement(grid);
  lobbyAvatarImgMap.clear();

  if (players.length === 0) {
    grid.appendChild(
      el(
        "div",
        {
          className:
            "col-span-full rounded-chronica-xl border-2 border-dashed border-chronica-slate bg-chronica-creamSoft/80 p-8 text-center font-condensed text-lg font-bold text-chronica-textSecondary",
        },
        "Menunggu siswa masuk dengan PIN atau scan QR Code di sebelah kiri..."
      )
    );
    return;
  }

  for (const player of players) {
    const avatarImg = createAvatarImg(player.colorPaletteId, {
      alt: `Avatar ${player.nickname}`,
      className: "h-20 w-20",
    });
    lobbyAvatarImgMap.set(player.playerId, avatarImg);

    const card = el(
      "div",
      {
        className: `flex flex-col items-center gap-2 rounded-chronica-xl border-2 border-chronica-navy bg-chronica-white p-3.5 shadow-soft-sm ${
          player.isConnected ? "" : "opacity-50"
        }`,
      },
      avatarImg,
      el("span", {
        className:
          "max-w-full truncate font-pixel text-[20px] font-bold text-chronica-navy",
        text: player.nickname,
      })
    );
    grid.appendChild(card);
  }
}

// 1. FASE LOBBY: PIN 4 huruf, QR Code, daftar avatar live, dan tombol Mulai Permainan
export function renderLobbyView(root, state, actions) {
  stopHostTimers();
  setHostDarkTheme(false);
  clearElement(root);

  const qrImg = el("img", {
    className:
      "h-56 w-56 rounded-chronica-lg border-2 border-chronica-navy bg-white p-2 shadow-soft-sm",
    attrs: {
      src: state.qrDataUrl,
      alt: `QR Code Lobby PIN ${state.pin}`,
    },
  });

  const leftPanel = el(
    "section",
    {
      className:
        "flex flex-col items-center justify-between rounded-chronica-2xl border-[3px] border-chronica-navy bg-chronica-white p-6 text-center shadow-retro-md lg:col-span-4",
    },
    el(
      "div",
      { className: "space-y-2" },
      el("p", {
        className:
          "font-condensed text-sm font-bold uppercase tracking-widest text-chronica-textSecondary",
        text: "MASUKKAN KODE LOBBY",
      }),
      el("div", {
        className:
          "rounded-chronica-xl border-2 border-chronica-navy bg-chronica-coral px-6 py-3 font-monoPin text-[60px] font-extrabold leading-none tracking-[0.22em] text-chronica-creamSoft",
        text: state.pin,
      })
    ),
    el(
      "div",
      { className: "my-5 flex flex-col items-center gap-2" },
      qrImg,
      el("p", {
        className: "max-w-[260px] break-all text-xs font-semibold text-chronica-textSecondary",
        text: state.joinUrl,
      })
    ),
    el("span", {
      className: "player-counter-pill",
      text: "0 Pemain Bergabung",
      attrs: { id: "host-lobby-counter", "aria-live": "polite" },
    })
  );

  const startBtn = el("button", {
    className:
      "btn-lobby border-2 border-chronica-navy px-7 py-3.5 text-lg shadow-soft-sm disabled:cursor-not-allowed disabled:opacity-50",
    text: "Mulai Permainan >",
    attrs: {
      id: "host-start-btn",
      type: "button",
      disabled: !state.canStart,
    },
    on: {
      click: async () => {
        try {
          setButtonLoading(startBtn, true, "Memulai...");
          await actions.onStartGame();
        } catch {
          setButtonLoading(startBtn, false);
        }
      },
    },
  });

  const rightPanel = el(
    "section",
    {
      className:
        "flex flex-col justify-between rounded-chronica-2xl border-[3px] border-chronica-navy bg-chronica-creamSoft p-6 shadow-retro-md lg:col-span-8",
    },
    el(
      "div",
      {
        className:
          "flex flex-wrap items-center justify-between gap-3 border-b-2 border-chronica-navy/10 pb-4",
      },
      el(
        "div",
        {},
        el("h1", {
          className:
            "font-pixel text-[36px] font-bold leading-tight text-chronica-navy lg:text-[48px]",
          text: "MENUNGGU PEMAIN",
        }),
        el("p", {
          className: "text-sm font-medium text-chronica-textSecondary",
          text: `${state.quizTitle} (${state.totalRounds} Soal) — Minimal 2 pemain untuk memulai.`,
        })
      ),
      startBtn
    ),
    el("div", {
      className:
        "my-5 grid max-h-[420px] grid-cols-2 gap-3.5 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4",
      attrs: { id: "host-lobby-players-grid" },
    }),
    el("p", {
      className: "text-xs font-semibold text-chronica-textSecondary",
      text: "Tip: Perubahan warna primer & sekunder siswa di HP akan tampil otomatis di layar ini.",
    })
  );

  root.appendChild(
    el("div", { className: "grid gap-6 lg:grid-cols-12" }, leftPanel, rightPanel)
  );

  updateLobbyPlayersList(state.players, state.canStart);
}

// 2. FASE WRITING_DECOY: Tampil pertanyaan & progress siswa menulis jawaban palsu
export function renderWritingView(root, payload, actions) {
  stopHostTimers();
  setHostDarkTheme(false);
  clearElement(root);

  const timerBadge = createTimerBadge(payload.phaseEndsAt);

  const topBar = el(
    "div",
    { className: "flex flex-wrap items-center justify-between gap-3" },
    el("span", {
      className:
        "rounded-full border-2 border-chronica-navy bg-chronica-white px-4 py-1.5 font-condensed text-base font-bold uppercase tracking-wider text-chronica-navy",
      text: `RONDE ${payload.roundNumber} DARI ${payload.totalRounds} — TULIS JAWABAN PALSU`,
    }),
    timerBadge
  );

  const questionCard = el(
    "section",
    {
      className:
        "mt-5 flex min-h-[340px] flex-col items-center justify-center rounded-[28px] border-[3px] border-chronica-navy bg-chronica-coral p-6 shadow-retro-lg lg:p-10",
    },
    el(
      "div",
      {
        className:
          "w-full rounded-chronica-lg border-2 border-chronica-slate bg-chronica-white p-8 text-center shadow-soft-md lg:p-12",
      },
      el("h1", {
        className:
          "font-pixel text-[32px] font-bold leading-snug text-chronica-navy lg:text-[42px]",
        text: payload.questionText,
      })
    )
  );

  const { footer } = createHostFooter({
    leftText: "Siswa sedang mengetik jawaban palsu di HP masing-masing...",
    counterText: `0/${payload.totalPlayers}`,
    nextDisabled: true,
    onNext: actions.onNextStep,
  });

  root.appendChild(topBar);
  root.appendChild(questionCard);
  root.appendChild(footer);
}

// 3. FASE VOTING: Tampil pertanyaan & maksimal 6 kartu opsi (3x2 grid) tanpa label asli/palsu
export function renderVotingView(root, payload, actions) {
  stopHostTimers();
  setHostDarkTheme(false);
  clearElement(root);

  const timerBadge = createTimerBadge(payload.phaseEndsAt);

  const topBar = el(
    "div",
    { className: "flex flex-wrap items-center justify-between gap-3" },
    el("span", {
      className:
        "rounded-full border-2 border-chronica-navy bg-chronica-white px-4 py-1.5 font-condensed text-base font-bold uppercase tracking-wider text-chronica-navy",
      text: `RONDE ${payload.roundNumber} DARI ${payload.totalRounds} — PILIH JAWABAN YANG BENAR`,
    }),
    timerBadge
  );

  const questionBox = el(
    "section",
    {
      className:
        "mt-5 rounded-[28px] border-[3px] border-chronica-navy bg-chronica-coral p-6 shadow-retro-md",
    },
    el(
      "div",
      {
        className:
          "rounded-chronica-lg border-2 border-chronica-slate bg-chronica-white px-6 py-6 text-center",
      },
      el("h1", {
        className:
          "font-pixel text-[28px] font-bold leading-snug text-chronica-navy lg:text-[38px]",
        text: payload.questionText,
      })
    )
  );

  const optionsGrid = el("section", {
    className: "mt-6 grid grid-cols-1 gap-4 md:grid-cols-2",
    attrs: { "aria-label": "Daftar Pilihan Jawaban" },
  });

  for (const option of payload.options || []) {
    const optionCard = el(
      "div",
      {
        className:
          "flex min-h-[96px] items-center gap-4 rounded-chronica-lg border-2 border-chronica-slate bg-chronica-white p-5 shadow-soft-sm",
      },
      el("span", {
        className:
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border-2 border-chronica-navy bg-chronica-cream font-condensed text-[18px] font-bold text-chronica-slate",
        text: option.label,
      }),
      el("p", {
        className:
          "font-pixel text-[22px] font-bold leading-[1.2] text-chronica-coral lg:text-[28px]",
        text: option.text,
      })
    );
    optionsGrid.appendChild(optionCard);
  }

  const { footer } = createHostFooter({
    leftText: "Pilih jawaban yang menurutmu paling tepat di layar HP!",
    counterText: `0/${payload.totalPlayers}`,
    nextDisabled: true,
    onNext: actions.onNextStep,
  });

  root.appendChild(topBar);
  root.appendChild(questionBox);
  root.appendChild(optionsGrid);
  root.appendChild(footer);
}

// 4. FASE REVEALING_DECOY (Otomatis 3 Tahap: CHOICE -> VOTERS -> VERDICT)
export function renderRevealDecoyView(root, payload, actions) {
  stopHostTimers();
  setHostDarkTheme(false);
  clearElement(root);

  const stage = payload.stage || "VERDICT";
  const isChoice = stage === "CHOICE";
  const isVoters = stage === "VOTERS";
  const isVerdict = stage === "VERDICT";

  const headerBar = createRevealHeaderBar(
    `RONDE ${payload.roundNumber} — MEMBUKA PILIHAN`,
    actions.onSkipReveal
  );

  // Tahap A & B: Tidak boleh ada label "JAWABAN SALAH" sebelum Tahap C (VERDICT)
  const optionLabelText = payload.label
    ? `PILIHAN OPSI ${payload.label}:`
    : "PILIHAN JAWABAN:";
  const topBadge = isVerdict
    ? el("span", {
        className:
          "animate-fooled inline-block rounded-full border-2 border-chronica-danger bg-[#FFF0F0] px-5 py-1.5 font-pixel text-[22px] font-bold text-chronica-dangerBright",
        text: "TERTIPU! JAWABAN PALSU!",
      })
    : el("span", {
        className:
          "inline-block rounded-full border-2 border-chronica-navy bg-chronica-yellow px-5 py-1.5 font-pixel text-[20px] font-bold text-chronica-navy",
        text: optionLabelText,
      });

  let votersSection;
  if (isChoice) {
    votersSection = el(
      "div",
      { className: "mt-6 py-6" },
      el("p", {
        className: "font-pixel text-[24px] font-bold text-chronica-textSecondary",
        text: "Dipilih oleh...",
      })
    );
  } else {
    const victimsRow = el(
      "div",
      { className: "mt-4 flex flex-wrap items-center justify-center gap-4" },
      ...(payload.victims || []).map((v) =>
        el(
          "div",
          {
            className: isVerdict
              ? "animate-fooled flex flex-col items-center gap-1.5 rounded-chronica-lg border-2 border-chronica-danger bg-[#FFF0F0] px-4 py-3"
              : "animate-correct flex flex-col items-center gap-1.5 rounded-chronica-lg border-2 border-chronica-navy bg-chronica-creamSoft px-4 py-3 shadow-soft-sm",
          },
          createAvatarImg(v.colorPaletteId, {
            alt: `Pemilih ${v.nickname}`,
            className: "h-16 w-16",
          }),
          el("span", {
            className: isVerdict
              ? "font-pixel text-base font-bold text-chronica-dangerBright"
              : "font-pixel text-base font-bold text-chronica-navy",
            text: v.nickname,
          })
        )
      )
    );

    votersSection = el(
      "div",
      { className: "mt-6" },
      el("p", {
        className:
          "font-pixel text-[22px] font-bold text-chronica-textSecondary lg:text-[28px]",
        text: "Dipilih oleh:",
      }),
      victimsRow
    );
  }

  let verdictSection = null;
  if (isVerdict) {
    const authorsRow = el(
      "div",
      { className: "mt-4 flex flex-wrap items-center justify-center gap-4" },
      ...(payload.authors || []).map((a) =>
        el(
          "div",
          {
            className:
              "animate-correct flex items-center gap-3 rounded-full border-2 border-chronica-navy bg-chronica-yellow px-5 py-2 shadow-soft-sm",
          },
          createSpinningAvatar(a.colorPaletteId, {
            alt: `Pembuat ${a.nickname}`,
            className: "h-12 w-12",
          }),
          el("span", {
            className: "font-pixel text-xl font-bold text-chronica-navy",
            text: `${a.nickname} (+${payload.pointsPerAuthor} Poin)`,
          })
        )
      )
    );

    verdictSection = el(
      "div",
      { className: "mt-8 border-t-2 border-chronica-navy/15 pt-6" },
      el("p", {
        className: "font-pixel text-[24px] font-bold text-chronica-danger lg:text-[30px]",
        text: "TERTIPU! Ini karangan:",
      }),
      authorsRow
    );
  } else if (isVoters) {
    verdictSection = el(
      "p",
      { className: "mt-8 font-condensed text-lg font-bold text-chronica-textSecondary" },
      "Apakah jawaban ini benar atau jebakan?..."
    );
  }

  const card = el(
    "section",
    {
      className:
        "rounded-[28px] border-[3px] border-chronica-navy bg-chronica-white p-8 text-center shadow-retro-lg lg:p-10",
    },
    topBadge,
    el("h1", {
      className:
        "mt-5 font-pixel text-[40px] font-bold leading-tight text-chronica-navy lg:text-[64px]",
      text: payload.decoyText,
    }),
    votersSection,
    verdictSection
  );

  root.appendChild(headerBar);
  root.appendChild(card);
}

// 5. FASE REVEALING_ANSWER (Otomatis 3 Tahap Anti-Spoiler: CHOICE -> VOTERS -> VERDICT)
export function renderRevealAnswerView(root, payload, actions) {
  stopHostTimers();
  setHostDarkTheme(false);
  clearElement(root);

  const stage = payload.stage || "VERDICT";
  const isChoice = stage === "CHOICE";
  const isVoters = stage === "VOTERS";
  const isVerdict = stage === "VERDICT";

  if (!isVerdict) {
    const headerBar = createRevealHeaderBar(
      `RONDE ${payload.roundNumber} — MEMBUKA PILIHAN`,
      actions.onSkipReveal
    );
    root.appendChild(headerBar);
  } else {
    const timerBadge = el("span", {
      className: "timer-badge min-w-[120px]",
      text: "01:30",
      attrs: { id: "reveal-answer-timer-badge", "aria-live": "off" },
    });

    const pauseBtn = el("button", {
      className:
        "rounded-chronica-md border-2 border-chronica-navy bg-chronica-white px-4 py-2 text-sm font-bold text-chronica-navy shadow-soft-sm transition-colors hover:bg-chronica-yellow hover:text-chronica-navy disabled:opacity-60",
      text: payload.isPaused ? "Lanjutkan Timer" : "Tahan Timer",
      attrs: { id: "reveal-pause-btn", type: "button" },
      on: {
        click: async () => {
          pauseBtn.disabled = true;
          try {
            await actions.onToggleRevealPause?.();
          } finally {
            if (pauseBtn.isConnected) pauseBtn.disabled = false;
          }
        },
      },
    });

    const nextBtn = el("button", {
      className:
        "rounded-chronica-md border-2 border-chronica-navy bg-[#D94B5C] px-5 py-2 font-pixel text-base font-bold text-[#FFF9EF] shadow-soft-sm transition-colors hover:bg-[#C33B4C] disabled:opacity-60",
      text: "Lanjut →",
      attrs: { id: "reveal-next-btn", type: "button" },
      on: {
        click: async () => {
          setButtonLoading(nextBtn, true, "Melanjutkan...");
          try {
            await actions.onNextAfterReveal?.();
          } catch {
            if (nextBtn.isConnected) setButtonLoading(nextBtn, false);
          }
        },
      },
    });

    const verdictHeader = el(
      "div",
      { className: "mb-5 flex flex-wrap items-center justify-between gap-3" },
      el(
        "div",
        { className: "flex flex-wrap items-center gap-3" },
        el("span", {
          className:
            "rounded-full border-2 border-chronica-navy bg-chronica-yellow px-4 py-1.5 font-pixel text-sm font-bold text-chronica-navy",
          text: `RONDE ${payload.roundNumber} — JAWABAN BENAR & PEMBAHASAN`,
        }),
        timerBadge
      ),
      el("div", { className: "flex flex-wrap items-center gap-2.5" }, pauseBtn, nextBtn)
    );

    root.appendChild(verdictHeader);
  }

  // Tahap A & B: Tampilan kartu putih & badge netral 100% identik dengan reveal jawaban palsu (tanpa spoiler)
  if (!isVerdict) {
    const optionLabelText = payload.label
      ? `PILIHAN OPSI ${payload.label}:`
      : "PILIHAN JAWABAN:";
    const topBadge = el("span", {
      className:
        "inline-block rounded-full border-2 border-chronica-navy bg-chronica-yellow px-5 py-1.5 font-pixel text-[20px] font-bold text-chronica-navy",
      text: optionLabelText,
    });

    const votersList = payload.voters || [];
    let votersSection;
    if (isChoice) {
      votersSection = el(
        "div",
        { className: "mt-6 py-6" },
        el("p", {
          className: "font-pixel text-[24px] font-bold text-chronica-textSecondary",
          text: "Dipilih oleh...",
        })
      );
    } else if (votersList.length === 0) {
      votersSection = el(
        "div",
        { className: "mt-6 py-4" },
        el("p", {
          className:
            "font-pixel text-[22px] font-bold text-chronica-textSecondary lg:text-[26px]",
          text: "Tidak ada yang memilih opsi ini.",
        })
      );
    } else {
      const votersRow = el(
        "div",
        { className: "mt-4 flex flex-wrap items-center justify-center gap-4" },
        ...votersList.map((v) =>
          el(
            "div",
            {
              className:
                "animate-correct flex flex-col items-center gap-1.5 rounded-chronica-lg border-2 border-chronica-navy bg-chronica-creamSoft px-4 py-3 shadow-soft-sm",
            },
            createAvatarImg(v.colorPaletteId, {
              alt: `Pemilih ${v.nickname}`,
              className: "h-16 w-16",
            }),
            el("span", {
              className: "font-pixel text-base font-bold text-chronica-navy",
              text: v.nickname,
            })
          )
        )
      );

      votersSection = el(
        "div",
        { className: "mt-6" },
        el("p", {
          className:
            "font-pixel text-[22px] font-bold text-chronica-textSecondary lg:text-[28px]",
          text: "Dipilih oleh:",
        }),
        votersRow
      );
    }

    const suspenseNote = isVoters
      ? el(
          "p",
          { className: "mt-8 font-condensed text-lg font-bold text-chronica-textSecondary" },
          "Apakah jawaban ini benar atau jebakan?..."
        )
      : null;

    root.appendChild(
      el(
        "section",
        {
          className:
            "rounded-[28px] border-[3px] border-chronica-navy bg-chronica-white p-8 text-center shadow-retro-lg lg:p-10",
        },
        topBadge,
        el("h1", {
          className:
            "mt-5 font-pixel text-[40px] font-bold leading-tight text-chronica-navy lg:text-[64px]",
          text: payload.optionText || payload.correctAnswer || "",
        }),
        votersSection,
        suspenseNote
      )
    );
    return;
  }

  // Tahap C (VERDICT): Baru ubah kartu menjadi hijau "JAWABAN BENAR!", tampilkan pemenang & pembahasan
  let winnersSection;
  if (!payload.winners || payload.winners.length === 0) {
    winnersSection = el(
      "div",
      {
        className:
          "mx-auto mt-5 inline-flex items-center justify-center rounded-chronica-md border-2 border-chronica-danger bg-chronica-creamSoft px-6 py-3 font-pixel text-[22px] font-bold text-chronica-danger",
      },
      "Sayang sekali, tidak ada yang menebak jawaban ini."
    );
  } else {
    winnersSection = el(
      "div",
      { className: "mt-5 flex flex-wrap items-center justify-center gap-4" },
      ...payload.winners.map((w) =>
        el(
          "div",
          {
            className:
              "animate-correct flex flex-col items-center gap-1.5 rounded-chronica-lg border-2 border-chronica-success bg-[#ECFDF0] px-5 py-3 shadow-soft-sm",
          },
          createSpinningAvatar(w.colorPaletteId, {
            alt: `Pemenang ${w.nickname}`,
            className: "h-16 w-16",
          }),
          el("span", {
            className: "font-pixel text-lg font-bold text-chronica-success",
            text: w.nickname,
          }),
          el("span", {
            className: "font-condensed text-sm font-bold text-chronica-navy",
            text: `+${w.pointsEarned} Poin`,
          })
        )
      )
    );
  }

  const children = [
    el("span", {
      className:
        "animate-correct inline-block rounded-full border-2 border-chronica-success bg-[#ECFDF0] px-5 py-1.5 font-pixel text-[22px] font-bold text-chronica-success",
      text: "JAWABAN BENAR!",
    }),
    el("h1", {
      className:
        "mt-4 font-pixel text-[48px] font-bold leading-tight text-chronica-navy lg:text-[72px]",
      text: payload.correctAnswer || payload.optionText || "",
    }),
  ];

  if (payload.explanation) {
    children.push(
      el("p", {
        className:
          "mx-auto mt-3 max-w-3xl rounded-chronica-lg bg-chronica-surfaceMuted px-5 py-3 text-base font-medium text-chronica-textMuted",
        text: payload.explanation,
      })
    );
  }

  children.push(
    el(
      "div",
      { className: "mt-7 border-t-2 border-chronica-navy/15 pt-6" },
      el("p", {
        className: "font-pixel text-[24px] font-bold text-chronica-navy",
        text: payload.winners?.length > 0 ? "Dipilih oleh:" : "HASIL TEBAKAN:",
      }),
      winnersSection
    )
  );

  root.appendChild(
    el(
      "section",
      {
        className:
          "rounded-[28px] border-[3px] border-chronica-success bg-chronica-white p-8 text-center shadow-retro-lg lg:p-10",
      },
      ...children
    )
  );

  updateRevealAnswerTimerState({
    isPaused: Boolean(payload.isPaused),
    remainingMs: payload.revealDurationMs ?? 90000,
    revealEndsAt: payload.revealEndsAt,
  });
}

// 6. FASE ROUND_RECAP: Papan peringkat sementara (Soal 1..N-1) dengan Next > manual Guru
export function renderRoundRecapView(root, payload, actions) {
  stopHostTimers();
  setHostDarkTheme(false);
  clearElement(root);

  const rows = (payload.leaderboard || []).map((entry) => {
    const palette = parseColorPalette(entry.colorPaletteId);
    const rowEl = el(
      "li",
      {
        className:
          "flex items-center justify-between gap-4 rounded-chronica-md border-2 border-chronica-navy bg-chronica-white px-5 py-3 shadow-soft-sm",
      },
      el(
        "div",
        { className: "flex items-center gap-4" },
        el("span", {
          className: `flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 border-chronica-navy font-pixel text-xl font-bold ${
            entry.rank === 1
              ? "bg-chronica-yellow text-chronica-navy"
              : "bg-chronica-slate text-chronica-creamSoft"
          }`,
          text: `#${entry.rank}`,
        }),
        createAvatarImg(entry.colorPaletteId, {
          alt: `Avatar ${entry.nickname}`,
          className: "h-12 w-12",
        }),
        el(
          "div",
          {},
          el("p", {
            className: "font-pixel text-[22px] font-bold text-chronica-navy",
            text: entry.nickname,
          }),
          el("p", {
            className: "font-condensed text-xs font-bold text-chronica-textSecondary",
            text: `${entry.correctCount} Benar • ${entry.fooledOthersCount}x Menipu`,
          })
        )
      ),
      el("span", {
        className: "font-pixel text-[28px] font-bold text-chronica-coralHover",
        text: `${entry.score} pts`,
      })
    );
    rowEl.style.borderLeftWidth = "8px";
    rowEl.style.borderLeftColor = palette.primaryColor;
    return rowEl;
  });

  const board = el(
    "section",
    {
      className:
        "rounded-[28px] border-[3px] border-chronica-navy bg-chronica-creamSoft p-7 shadow-retro-lg lg:p-9",
    },
    el(
      "div",
      { className: "text-center" },
      el("h1", {
        className: "font-pixel text-[44px] font-bold text-chronica-navy lg:text-[64px]",
        text: `SKOR RONDE ${payload.roundNumber}:`,
      }),
      el("p", {
        className: "font-condensed text-lg font-bold text-chronica-textSecondary",
        text: `Bersiap menuju ronde ${payload.roundNumber + 1} dari ${payload.totalRounds}`,
      })
    ),
    el("ol", { className: "mt-6 max-h-[430px] space-y-3 overflow-y-auto pr-1" }, ...rows)
  );

  const { footer } = createHostFooter({
    leftText: "Semua siswa sudah melihat peringkat sementara?",
    counterText: null,
    nextDisabled: false,
    onNext: actions.onNextStep,
  });

  root.appendChild(board);
  root.appendChild(footer);
}

// Menyusun daftar kartu gelar untuk Auto-Flip tiap ~4 detik di layar Hasil Akhir
function buildAwardDeck(payload) {
  const deck = [];
  const full = payload.fullLeaderboard || [];
  const champion = full[0];

  if (champion) {
    deck.push({
      key: "CHAMPION",
      badge: "JUARA UTAMA",
      title: "JUARA #1",
      subtitle: "Skor Tertinggi di Kelas",
      nickname: champion.nickname,
      colorPaletteId: champion.colorPaletteId,
      highlightText: `${champion.score} Poin`,
      detailText: `${champion.correctCount} Benar • ${champion.fooledOthersCount}x Menipu • ${champion.fooledByCount}x Tertipu`,
      useSpin: true,
    });
  }

  for (const award of payload.specialAwards || []) {
    if (award.awardKey === "BEST_LIE") {
      deck.push({
        key: "BEST_LIE",
        badge: "KARANGAN TERBAIK",
        title: "KARANGAN TERBAIK",
        subtitle: "Best Lie — Jawaban Palsu Paling Mematikan",
        nickname: award.nickname,
        colorPaletteId: award.colorPaletteId,
        highlightText: `"${award.decoyText}"`,
        detailText: `${award.metricLabel} (Ronde ${award.roundNumber})`,
        useSpin: true,
      });
      continue;
    }

    deck.push({
      key: award.awardKey,
      badge: "PENGHARGAAN SPESIAL",
      title: award.title.toUpperCase(),
      subtitle: award.subtitle,
      nickname: award.nickname,
      colorPaletteId: award.colorPaletteId,
      highlightText: award.metricLabel,
      detailText: "Statistik Terbaik Sepanjang Permainan",
      useSpin: award.awardKey !== "KORBAN_HOAKS",
    });
  }

  return deck;
}

// 7. FASE FINAL_PODIUM: Redesign Ala Ending Fibbage (Intro Tumpukan -> Spotlight -> 2 Kolom + Auto-Flip 4 dtk)
export function renderFinalPodiumView(root, payload, actions) {
  stopHostTimers();
  setHostDarkTheme(true);
  clearElement(root);

  const leaderboard = payload.fullLeaderboard || [];
  const champion = leaderboard[0] || null;
  const awardDeck = buildAwardDeck(payload);

  // Tahap Intro 1: Animasi Tumpukan Peringkat dari peringkat terbawah naik ke #1
  function showStackIntro() {
    clearElement(root);

    const stackList = el("ol", {
      className: "mx-auto mt-6 flex max-w-2xl flex-col-reverse gap-3",
    });

    root.appendChild(
      el(
        "section",
        { className: "space-y-4 py-4 text-center" },
        el("span", {
          className:
            "inline-block rounded-full border border-chronica-yellow px-4 py-1 font-condensed text-sm font-bold tracking-widest text-chronica-yellow",
          text: "MENGHITUNG PERINGKAT AKHIR...",
        }),
        el("h1", {
          className: "font-pixel text-[40px] font-bold text-chronica-coral lg:text-[56px]",
          text: "SKOR AKHIR KELAS",
        }),
        stackList
      )
    );

    const reversedFromBottom = [...leaderboard].reverse();
    const stepDelay = Math.max(
      140,
      Math.min(360, Math.floor(2200 / Math.max(1, reversedFromBottom.length)))
    );

    reversedFromBottom.forEach((player, idx) => {
      trackTimeout(() => {
        const palette = parseColorPalette(player.colorPaletteId);
        const bar = el(
          "li",
          {
            className:
              "animate-stack-rise flex items-center justify-between gap-4 rounded-chronica-md border-2 border-chronica-cream bg-chronica-white px-5 py-3 text-chronica-navy shadow-soft-md",
          },
          el(
            "div",
            { className: "flex items-center gap-3.5" },
            el("span", {
              className:
                "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-chronica-navy font-pixel text-lg font-bold text-white",
              text: `#${player.rank}`,
            }),
            createAvatarImg(player.colorPaletteId, {
              alt: `Avatar ${player.nickname}`,
              className: "h-11 w-11",
            }),
            el("span", {
              className: "font-pixel text-[22px] font-bold text-chronica-navy",
              text: player.nickname,
            })
          ),
          el("span", {
            className: "font-pixel text-[26px] font-bold text-chronica-coralHover",
            text: `${player.score} pts`,
          })
        );
        bar.style.borderLeftWidth = "10px";
        bar.style.borderLeftColor = palette.primaryColor;
        const rankBadge = bar.querySelector("span");
        if (rankBadge) rankBadge.style.backgroundColor = palette.primaryColor;

        stackList.appendChild(bar);
      }, idx * stepDelay);
    });

    const totalStackMs = reversedFromBottom.length * stepDelay + 700;
    trackTimeout(() => {
      if (champion) {
        showChampionSpotlight();
      } else {
        showStableEndingView();
      }
    }, totalStackMs);
  }

  // Tahap Intro 2: Spotlight Juara #1 dengan avatar berputar 8 frame (~2.6 detik)
  function showChampionSpotlight() {
    clearElement(root);
    const palette = parseColorPalette(champion.colorPaletteId);

    const card = el(
      "section",
      {
        className:
          "animate-spotlight-pop mx-auto flex min-h-[420px] max-w-2xl flex-col items-center justify-center space-y-4 rounded-chronica-2xl border-[3px] border-chronica-yellow bg-chronica-white p-10 text-center text-chronica-navy shadow-retro-lg",
      },
      el("span", {
        className:
          "rounded-full border-2 border-chronica-navy bg-chronica-yellow px-5 py-1.5 font-pixel text-xl font-bold text-chronica-navy",
        text: "JUARA #1 CHRONICA!",
      }),
      createSpinningAvatar(champion.colorPaletteId, {
        alt: `Selebrasi Juara #1 ${champion.nickname}`,
        className: "h-36 w-36",
      }),
      el("h1", {
        className: "font-pixel text-[48px] font-bold leading-none text-chronica-navy lg:text-[64px]",
        text: champion.nickname,
      }),
      el("p", {
        className: "font-pixel text-[44px] font-bold text-chronica-success",
        text: `${champion.score} POIN`,
      }),
      el("p", {
        className: "font-condensed text-base font-bold text-chronica-textSecondary",
        text: `Benar ${champion.correctCount}x • Nipu ${champion.fooledOthersCount}x • Ketipu ${champion.fooledByCount}x`,
      })
    );
    card.style.borderTopWidth = "12px";
    card.style.borderTopColor = palette.primaryColor;

    root.appendChild(card);

    trackTimeout(() => {
      showStableEndingView();
    }, 2600);
  }

  // Tampilan Akhir Stabil: 2 Kolom (Daftar Peringkat Lengkap + Kartu Gelar Auto-Flip 4 dtk, tanpa Jeda Slide)
  function showStableEndingView() {
    clearElement(root);

    const playAgainBtn = el("button", {
      className:
        "rounded-full border-2 border-chronica-cream bg-chronica-cream px-6 py-2.5 font-pixel text-[18px] font-bold text-chronica-coral transition-colors hover:bg-chronica-coralHover hover:text-chronica-cream",
      text: "Main Lagi",
      attrs: { type: "button" },
      on: {
        click: async () => {
          setButtonLoading(playAgainBtn, true, "Menyiapkan...");
          try {
            await actions.onPlayAgain();
          } catch {
            setButtonLoading(playAgainBtn, false);
          }
        },
      },
    });

    const homeBtn = el("a", {
      className:
        "rounded-full border-2 border-chronica-slate bg-chronica-slate px-6 py-2.5 font-pixel text-[18px] font-bold text-chronica-cream transition-colors hover:bg-chronica-creamSoft hover:text-chronica-textSecondary",
      text: "Beranda",
      attrs: { href: "/dashboard.html" },
    });

    // Kolom Kiri: Daftar Peringkat Lengkap (#1, #2, #3, #4, #5...)
    const rankRows = leaderboard.map((entry) => {
      const palette = parseColorPalette(entry.colorPaletteId);
      let rankBadgeText = `#${entry.rank}`;
      let rankBadgeClass =
        "border border-chronica-navy/30 bg-chronica-surfaceMuted text-chronica-navy";

      if (entry.rank === 1) {
        rankBadgeText = "#1 JUARA";
        rankBadgeClass =
          "border-2 border-chronica-navy bg-chronica-yellow text-chronica-navy";
      } else if (entry.rank === 2) {
        rankBadgeClass =
          "border border-chronica-navy bg-chronica-slate text-chronica-creamSoft";
      } else if (entry.rank === 3) {
        rankBadgeClass =
          "border border-chronica-navy bg-chronica-coral text-chronica-creamSoft";
      }

      const row = el(
        "li",
        {
          className:
            "flex items-center justify-between gap-3 rounded-chronica-md border-2 border-chronica-navy bg-chronica-white px-4 py-3 text-chronica-navy shadow-soft-sm",
        },
        el(
          "div",
          { className: "flex min-w-0 items-center gap-3" },
          el("span", {
            className: `shrink-0 rounded-full px-3 py-1 font-pixel text-sm font-bold ${rankBadgeClass}`,
            text: rankBadgeText,
          }),
          entry.rank === 1
            ? createSpinningAvatar(entry.colorPaletteId, {
                alt: `Juara #1 ${entry.nickname}`,
                className: "h-12 w-12",
              })
            : createAvatarImg(entry.colorPaletteId, {
                alt: `Avatar ${entry.nickname}`,
                className: "h-11 w-11 shrink-0",
              }),
          el(
            "div",
            { className: "min-w-0" },
            el("p", {
              className: "truncate font-pixel text-[20px] font-bold text-chronica-navy",
              text: entry.nickname,
            }),
            el("p", {
              className: "font-condensed text-xs font-bold text-chronica-textSecondary",
              text: `${entry.correctCount} Benar • ${entry.fooledOthersCount}x Nipu • ${entry.fooledByCount}x Ketipu`,
            })
          )
        ),
        el("span", {
          className: `shrink-0 font-pixel text-[24px] font-bold ${
            entry.rank === 1 ? "text-chronica-success" : "text-chronica-coralHover"
          }`,
          text: `${entry.score}`,
        })
      );
      row.style.borderLeftWidth = "8px";
      row.style.borderLeftColor = palette.primaryColor;
      return row;
    });

    const leaderboardPanel = el(
      "section",
      {
        className:
          "rounded-chronica-2xl border-2 border-chronica-cream/30 bg-chronica-creamSoft p-6 text-chronica-navy shadow-retro-md lg:col-span-7",
      },
      el(
        "div",
        { className: "flex items-center justify-between gap-2 border-b-2 border-chronica-navy/10 pb-3" },
        el("h2", {
          className: "font-pixel text-[26px] font-bold text-chronica-navy",
          text: "DAFTAR PERINGKAT LENGKAP",
        }),
        el("span", {
          className: "rounded-full bg-chronica-navy px-3 py-0.5 font-condensed text-xs font-bold text-chronica-cream",
          text: `${leaderboard.length} Pemain`,
        })
      ),
      el("ol", { className: "mt-4 max-h-[460px] space-y-2.5 overflow-y-auto pr-1" }, ...rankRows)
    );

    // Kolom Kanan: Kartu Gelar Auto-Flip otomatis tiap ~4 detik (tanpa tombol jeda)
    const awardCardMount = el("div", { className: "mt-4" });
    const dotsRow = el("div", { className: "mt-4 flex items-center justify-center gap-2" });
    let awardIndex = 0;

    function renderAwardCardAt(idx) {
      clearElement(awardCardMount);
      clearElement(dotsRow);

      const item = awardDeck[idx];
      if (!item) {
        awardCardMount.appendChild(
          el(
            "div",
            {
              className:
                "rounded-chronica-xl border-2 border-chronica-navy bg-chronica-white p-6 text-center text-chronica-textSecondary",
            },
            "Belum ada gelar spesial yang diraih."
          )
        );
        return;
      }

      const palette = parseColorPalette(item.colorPaletteId);
      const avatarNode = item.useSpin
        ? createSpinningAvatar(item.colorPaletteId, {
            alt: `Penerima ${item.title}`,
            className: "h-28 w-28 mx-auto",
          })
        : createAvatarImg(item.colorPaletteId, {
            alt: `Penerima ${item.title}`,
            className: "h-28 w-28 mx-auto",
          });

      const card = el(
        "article",
        {
          className:
            "animate-card-flip flex min-h-[340px] flex-col items-center justify-between rounded-chronica-2xl border-[3px] border-chronica-coral bg-chronica-white p-7 text-center text-chronica-navy shadow-retro-md",
        },
        el(
          "div",
          { className: "space-y-1.5" },
          el("span", {
            className:
              "inline-block rounded-full bg-chronica-yellow px-3.5 py-0.5 font-condensed text-xs font-extrabold uppercase tracking-wider text-chronica-navy",
            text: item.badge,
          }),
          el("h3", {
            className: "font-pixel text-[32px] font-bold leading-tight text-chronica-coralHover",
            text: item.title,
          }),
          el("p", {
            className: "text-xs font-semibold text-chronica-textSecondary",
            text: item.subtitle,
          })
        ),
        el("div", { className: "my-3" }, avatarNode),
        el(
          "div",
          { className: "w-full space-y-1.5 border-t-2 border-chronica-navy/10 pt-4" },
          el("p", {
            className: "font-pixel text-[28px] font-bold text-chronica-navy",
            text: item.nickname,
          }),
          el("p", {
            className:
              "rounded-chronica-md bg-chronica-creamSoft px-4 py-2 font-pixel text-[20px] font-bold text-chronica-coralHover",
            text: item.highlightText,
          }),
          el("p", {
            className: "font-condensed text-xs font-bold text-chronica-textSecondary",
            text: item.detailText,
          })
        )
      );
      card.style.borderTopWidth = "10px";
      card.style.borderTopColor = palette.primaryColor;
      awardCardMount.appendChild(card);

      awardDeck.forEach((_entry, dotIdx) => {
        dotsRow.appendChild(
          el("span", {
            className:
              dotIdx === idx
                ? "h-2.5 w-6 rounded-full bg-chronica-yellow transition-all"
                : "h-2.5 w-2.5 rounded-full bg-chronica-cream/35",
          })
        );
      });
    }

    renderAwardCardAt(0);
    if (awardDeck.length > 1) {
      trackInterval(() => {
        awardIndex = (awardIndex + 1) % awardDeck.length;
        renderAwardCardAt(awardIndex);
      }, 4000);
    }

    const awardsPanel = el(
      "section",
      { className: "lg:col-span-5" },
      el("h2", {
        className: "font-pixel text-[26px] font-bold text-chronica-yellow",
        text: "KARTU GELAR & PENGHARGAAN",
      }),
      el("p", {
        className: "text-xs font-medium text-chronica-cream/80",
        text: "Sorotan gelar otomatis berganti setiap 4 detik.",
      }),
      awardCardMount,
      dotsRow
    );

    root.appendChild(
      el(
        "section",
        { className: "space-y-6" },
        el(
          "div",
          { className: "flex flex-wrap items-center justify-between gap-4" },
          el("h1", {
            className: "font-pixel text-[40px] font-bold text-chronica-coral lg:text-[58px]",
            text: "HASIL PERMAINAN AKHIR:",
          }),
          el("div", { className: "flex flex-wrap items-center gap-3" }, playAgainBtn, homeBtn)
        ),
        el("div", { className: "grid items-start gap-6 lg:grid-cols-12" }, leaderboardPanel, awardsPanel)
      )
    );
  }

  if (leaderboard.length > 0) {
    showStackIntro();
  } else {
    showStableEndingView();
  }
}
