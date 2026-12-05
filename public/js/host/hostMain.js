import { authApi, quizApi } from "../shared/api.js";
import {
  clearElement,
  el,
  hideBanner,
  setButtonLoading,
  showBanner,
} from "../shared/domUtils.js";
import { initThemeToggle } from "../shared/theme.js";
import { createHostSocket } from "./hostSocket.js";
import {
  renderFinalPodiumView,
  renderLobbyView,
  renderRevealAnswerView,
  renderRevealDecoyView,
  renderRoundRecapView,
  renderVotingView,
  renderWritingView,
  stopHostTimers,
  updateHostProgress,
  updateLobbyPlayerColor,
  updateLobbyPlayersList,
  updateRevealAnswerTimerState,
} from "./hostUI.js";

const hostState = {
  teacher: null,
  quizzes: [],
  pin: null,
  joinUrl: "",
  qrDataUrl: "",
  quizTitle: "",
  totalRounds: 0,
  players: [],
  canStart: false,
};

// Memuat daftar paket soal untuk dropdown setup Lobby Host
async function loadTeacherAndQuizzes() {
  const banner = document.getElementById("host-banner");
  const selectEl = document.getElementById("host-quiz-select");

  try {
    const { teacher } = await authApi.me();
    if (!teacher) {
      window.location.replace("/login.html");
      return false;
    }
    hostState.teacher = teacher;

    const { quizzes } = await quizApi.list();
    const allQuizzes = quizzes || [];

    const params = new URLSearchParams(window.location.search);
    const preselectedId = params.get("quizId");

    if (preselectedId) {
      const target = allQuizzes.find((q) => q.id === preselectedId);
      if (target && target.mode === "EXPLORATION") {
        window.location.replace(
          `/host-explore.html?quizId=${encodeURIComponent(target.id)}`
        );
        return false;
      }
    }

    hostState.quizzes = allQuizzes.filter(
      (q) => (q.mode || "DECEPTION") === "DECEPTION"
    );

    if (!selectEl) return true;
    clearElement(selectEl);

    if (hostState.quizzes.length === 0) {
      selectEl.appendChild(
        el("option", { attrs: { value: "" }, text: "Belum ada paket soal Mode Tipu-Tipu" })
      );
      return true;
    }

    for (const q of hostState.quizzes) {
      const opt = el("option", {
        text: `${q.isTemplate ? "[Template]" : "[Kustom]"} ${q.title} (${q.questionCount} soal)`,
        attrs: { value: q.id },
      });
      if (preselectedId && preselectedId === q.id) {
        opt.selected = true;
      }
      selectEl.appendChild(opt);
    }

    return true;
  } catch (err) {
    if (err.status === 401) {
      window.location.replace("/login.html");
      return false;
    }
    showBanner(banner, "error", err.message || "Gagal memuat data Host.");
    return false;
  }
}

// Inisialisasi halaman Host Proyektor
async function initHostPage() {
  const ok = await loadTeacherAndQuizzes();
  if (!ok) return;

  const banner = document.getElementById("host-banner");
  const setupView = document.getElementById("host-setup-view");
  const setupForm = document.getElementById("host-setup-form");
  const timerToggle = document.getElementById("host-timer-toggle");
  const durationFields = document.getElementById("host-duration-fields");
  const createRoomBtn = document.getElementById("host-create-room-btn");
  const stageRoot = document.getElementById("host-stage-root");
  const pinPill = document.getElementById("host-pin-pill");
  const quizBadge = document.getElementById("host-quiz-badge");

  timerToggle?.addEventListener("change", () => {
    durationFields?.classList.toggle("opacity-50", !timerToggle.checked);
  });

  const actions = {
    onStartGame: async () => {
      hideBanner(banner);
      try {
        await hostSocket.startGame(hostState.pin);
      } catch (err) {
        showBanner(banner, "error", err.message);
        throw err;
      }
    },
    onNextStep: async () => {
      hideBanner(banner);
      try {
        await hostSocket.nextStep(hostState.pin);
      } catch (err) {
        showBanner(banner, "error", err.message);
        throw err;
      }
    },
    onSkipReveal: async () => {
      hideBanner(banner);
      try {
        await hostSocket.skipReveal(hostState.pin);
      } catch (err) {
        showBanner(banner, "error", err.message);
        throw err;
      }
    },
    onToggleRevealPause: async () => {
      hideBanner(banner);
      try {
        const timerState = await hostSocket.toggleRevealPause(hostState.pin);
        updateRevealAnswerTimerState(timerState);
      } catch (err) {
        showBanner(banner, "error", err.message);
        throw err;
      }
    },
    onNextAfterReveal: async () => {
      hideBanner(banner);
      try {
        await hostSocket.nextAfterReveal(hostState.pin);
      } catch (err) {
        showBanner(banner, "error", err.message);
        throw err;
      }
    },
    onPlayAgain: async () => {
      hideBanner(banner);
      try {
        await hostSocket.playAgain(hostState.pin);
      } catch (err) {
        showBanner(banner, "error", err.message);
        throw err;
      }
    },
  };

  const hostSocket = createHostSocket({
    onDisconnect: () => {
      showBanner(
        banner,
        "error",
        "Koneksi Socket.IO ke server terputus. Mencoba menyambung kembali..."
      );
    },
    onConnect: () => {
      hideBanner(banner);
    },
    onPlayersUpdated: (data) => {
      hostState.players = data.players || [];
      hostState.canStart = Boolean(data.canStart);
      updateLobbyPlayersList(hostState.players, hostState.canStart);
    },
    onPlayerColorUpdated: ({ playerId, colorPaletteId }) => {
      const target = hostState.players.find((p) => p.playerId === playerId);
      if (target) target.colorPaletteId = colorPaletteId;
      updateLobbyPlayerColor(playerId, colorPaletteId);
    },
    onResetToLobby: (data) => {
      hostState.players = data.players || [];
      hostState.canStart = Boolean(data.canStart);
      renderLobbyView(stageRoot, hostState, actions);
    },
    onPhaseWriting: (payload) => {
      hideBanner(banner);
      renderWritingView(stageRoot, payload, actions);
    },
    onProgressUpdated: (progress) => {
      updateHostProgress(progress);
    },
    onPhaseVoting: (payload) => {
      hideBanner(banner);
      renderVotingView(stageRoot, payload, actions);
    },
    onRevealDecoy: (payload) => {
      hideBanner(banner);
      renderRevealDecoyView(stageRoot, payload, actions);
    },
    onRevealAnswer: (payload) => {
      hideBanner(banner);
      renderRevealAnswerView(stageRoot, payload, actions);
    },
    onRevealTimerState: (timerState) => {
      updateRevealAnswerTimerState(timerState);
    },
    onRoundRecap: (payload) => {
      hideBanner(banner);
      renderRoundRecapView(stageRoot, payload, actions);
    },
    onFinalPodium: (payload) => {
      hideBanner(banner);
      renderFinalPodiumView(stageRoot, payload, actions);
    },
    onTimerWaitingMin: (data) => {
      showBanner(banner, "info", data.message);
    },
  });

  setupForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideBanner(banner);

    const quizId = setupForm.quizId?.value;
    if (!quizId) {
      showBanner(banner, "error", "Pilih paket soal terlebih dahulu.");
      return;
    }

    const timerEnabled = Boolean(setupForm.timerEnabled?.checked);
    const writingDurationSec = Number(setupForm.writingDurationSec?.value || 45);
    const votingDurationSec = Number(setupForm.votingDurationSec?.value || 30);

    try {
      setButtonLoading(createRoomBtn, true, "Membuka Lobby...");
      const roomInfo = await hostSocket.createRoom({
        quizId,
        timerEnabled,
        writingDurationSec,
        votingDurationSec,
        baseUrl: window.location.origin,
      });

      hostState.pin = roomInfo.pin;
      hostState.joinUrl = roomInfo.joinUrl;
      hostState.qrDataUrl = roomInfo.qrDataUrl;
      hostState.quizTitle = roomInfo.quizTitle;
      hostState.totalRounds = roomInfo.totalRounds;
      hostState.players = [];
      hostState.canStart = false;

      if (pinPill) {
        pinPill.textContent = `PIN: ${roomInfo.pin}`;
        pinPill.classList.remove("hidden");
      }
      if (quizBadge) {
        quizBadge.textContent = roomInfo.quizTitle;
      }

      setupView?.classList.add("hidden");
      stageRoot?.classList.remove("hidden");
      renderLobbyView(stageRoot, hostState, actions);
    } catch (err) {
      showBanner(banner, "error", err.message || "Gagal membuka lobby.");
    } finally {
      setButtonLoading(createRoomBtn, false);
    }
  });

  window.addEventListener("beforeunload", () => {
    stopHostTimers();
  });
}

initThemeToggle();
initHostPage();
