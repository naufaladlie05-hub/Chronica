import { aiApi, roomApi } from "../shared/api.js";
import { DEFAULT_COLOR_PALETTE_ID } from "../shared/avatarRenderer.js";
import {
  hideBanner,
  showBanner,
  showExploreModeNotice,
} from "../shared/domUtils.js";
import { initThemeToggle } from "../shared/theme.js";
import { createPlaySocket } from "./playSocket.js";
import {
  renderClientFinalPodiumView,
  renderClientLobbyView,
  renderClientRevealAnswerView,
  renderClientRevealDecoyView,
  renderClientRoundRecapView,
  renderClientVotingView,
  renderClientWritingView,
  renderJoinView,
  stopClientTimers,
  updateClientLobbyCount,
  updateClientProgress,
} from "./playUI.js";

const SESSION_STORAGE_KEY = "chronica_player_session";

const clientState = {
  pin: null,
  playerId: null,
  sessionToken: null,
  nickname: "",
  colorPaletteId: DEFAULT_COLOR_PALETTE_ID,
  quizTitle: "",
  players: [],
  aiEvalCache: new Map(),
};

// Membaca token sesi pemain dari localStorage agar tahan refresh halaman
function loadSavedSession() {
  try {
    const raw = window.localStorage.getItem(SESSION_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

// Menyimpan sesi aktif pemain ke localStorage sesuai TDD Bagian 5.7
function saveSession(data) {
  try {
    window.localStorage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({
        pin: data.pin,
        sessionToken: data.sessionToken,
        nickname: data.nickname,
        colorPaletteId: data.colorPaletteId,
      })
    );
  } catch {
    // Abaikan jika browser memblokir storage
  }
}

function clearSavedSession() {
  try {
    window.localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // Abaikan
  }
}

// Merender ulang layar HP sesuai snapshot fase yang diterima saat reconnect
function renderFromPhaseSnapshot(root, snapshot, actions) {
  const phase = snapshot?.phase || "LOBBY";

  if (phase === "LOBBY") {
    clientState.players = snapshot.players || [];
    renderClientLobbyView(root, clientState, actions);
    return;
  }
  if (phase === "WRITING_DECOY") {
    renderClientWritingView(root, snapshot, actions);
    return;
  }
  if (phase === "VOTING") {
    renderClientVotingView(root, snapshot, actions);
    return;
  }
  if (phase === "REVEALING_DECOY") {
    renderClientRevealDecoyView(root, snapshot, clientState.colorPaletteId);
    return;
  }
  if (phase === "REVEALING_ANSWER") {
    renderClientRevealAnswerView(root, snapshot, clientState.colorPaletteId);
    return;
  }
  if (phase === "ROUND_RECAP") {
    renderClientRoundRecapView(root, snapshot);
    return;
  }
  if (phase === "FINAL_PODIUM") {
    renderClientFinalPodiumView(root, snapshot, actions);
  }
}

// Inisialisasi halaman Mobile Client Siswa + auto-reconnect
async function initPlayPage() {
  const root = document.getElementById("play-stage-root");
  const banner = document.getElementById("play-banner");
  const pinBadge = document.getElementById("play-pin-badge");
  const leaveBtn = document.getElementById("play-leave-btn");

  const params = new URLSearchParams(window.location.search);
  const urlPin = (params.get("pin") || "").trim().toUpperCase();

  function updateHeaderSession(activePin) {
    if (activePin) {
      if (pinBadge) {
        pinBadge.textContent = `PIN: ${activePin}`;
        pinBadge.classList.remove("hidden");
      }
      leaveBtn?.classList.remove("hidden");
    } else {
      pinBadge?.classList.add("hidden");
      leaveBtn?.classList.add("hidden");
    }
  }

  const actions = {
    onJoin: async ({ pin, nickname, colorPaletteId }) => {
      hideBanner(banner);
      const cleanPin = String(pin || "").trim().toUpperCase();
      if (cleanPin.length !== 4) {
        const msg = "Kode PIN lobby harus terdiri dari 4 huruf/angka.";
        showBanner(banner, "error", msg);
        throw new Error(msg);
      }

      try {
        // Cek mode room terlebih dahulu via GET /api/rooms/:pin/info
        const roomInfo = await roomApi.getInfo(cleanPin);
        if (roomInfo.mode === "EXPLORATION") {
          showExploreModeNotice(banner, cleanPin, {
            apkHref: "/#eksplorasi-app",
          });
          return;
        }
      } catch (err) {
        showBanner(
          banner,
          "error",
          err.message || "Lobby dengan PIN tersebut tidak ditemukan."
        );
        throw err;
      }

      try {
        const res = await playSocket.joinRoom({
          pin: cleanPin,
          nickname,
          colorPaletteId,
        });

        clientState.pin = res.pin;
        clientState.playerId = res.playerId;
        clientState.sessionToken = res.sessionToken;
        clientState.nickname = res.nickname;
        clientState.colorPaletteId = res.colorPaletteId;
        clientState.quizTitle = res.quizTitle;
        clientState.players = res.lobbySnapshot?.players || [];

        saveSession(clientState);
        updateHeaderSession(clientState.pin);
        renderClientLobbyView(root, clientState, actions);
      } catch (err) {
        showBanner(banner, "error", err.message || "Gagal masuk lobby.");
        throw err;
      }
    },
    onUpdateColor: async (colorPaletteId) => {
      try {
        await playSocket.updateColor({
          pin: clientState.pin,
          colorPaletteId,
        });
        clientState.colorPaletteId = colorPaletteId;
        saveSession(clientState);
      } catch (err) {
        showBanner(banner, "error", err.message);
      }
    },
    onSubmitDecoy: async (text) => {
      hideBanner(banner);
      try {
        const res = await playSocket.submitDecoy({
          pin: clientState.pin,
          text,
        });
        return res.progress;
      } catch (err) {
        showBanner(banner, "error", err.message || "Gagal mengirim jawaban.");
        throw err;
      }
    },
    onSubmitVote: async (optionId) => {
      hideBanner(banner);
      try {
        const res = await playSocket.submitVote({
          pin: clientState.pin,
          optionId,
        });
        return res.progress;
      } catch (err) {
        showBanner(banner, "error", err.message || "Gagal mengirim pilihan.");
        throw err;
      }
    },
    onRequestAiEvaluation: async ({ sessionId, sessionPlayerId }) => {
      if (!sessionId || !sessionPlayerId) {
        throw new Error("Evaluasi AI tersedia setelah sesi resmi berakhir dan tersimpan.");
      }
      if (clientState.aiEvalCache.has(sessionPlayerId)) {
        return clientState.aiEvalCache.get(sessionPlayerId);
      }
      const data = await aiApi.evaluateSession({ sessionId, sessionPlayerId });
      clientState.aiEvalCache.set(sessionPlayerId, data.evaluation);
      return data.evaluation;
    },
    getCachedAiEvaluation: (sessionPlayerId) =>
      sessionPlayerId ? clientState.aiEvalCache.get(sessionPlayerId) || null : null,
    onLeaveToJoin: () => {
      clearSavedSession();
      clientState.pin = null;
      clientState.playerId = null;
      clientState.sessionToken = null;
      updateHeaderSession(null);
      hideBanner(banner);
      renderJoinView(root, { pin: urlPin }, actions);
    },
  };

  leaveBtn?.addEventListener("click", () => {
    const confirmed = window.confirm("Keluar dari sesi lobby saat ini?");
    if (confirmed) {
      actions.onLeaveToJoin();
      window.location.reload();
    }
  });

  let hasTriedInitialReconnect = false;

  const playSocket = createPlaySocket({
    onConnect: async () => {
      const saved = loadSavedSession();
      const targetPin = urlPin || saved?.pin || "";

      // Jika sudah pernah terhubung atau punya token tersimpan, lakukan reconnect otomatis
      if (
        saved?.sessionToken &&
        saved?.pin &&
        (!urlPin || urlPin === saved.pin) &&
        (!hasTriedInitialReconnect || clientState.sessionToken)
      ) {
        hasTriedInitialReconnect = true;
        try {
          const res = await playSocket.reconnect({
            pin: targetPin,
            sessionToken: saved.sessionToken,
          });

          clientState.pin = res.pin;
          clientState.playerId = res.playerId;
          clientState.sessionToken = res.sessionToken;
          clientState.nickname = res.nickname;
          clientState.colorPaletteId = res.colorPaletteId;
          clientState.quizTitle = res.quizTitle;

          updateHeaderSession(clientState.pin);
          hideBanner(banner);
          renderFromPhaseSnapshot(root, res.phaseSnapshot, actions);
          return;
        } catch {
          clearSavedSession();
          clientState.pin = null;
          clientState.sessionToken = null;
          updateHeaderSession(null);
        }
      }

      hasTriedInitialReconnect = true;
      if (!clientState.pin) {
        renderJoinView(
          root,
          { pin: urlPin, nickname: saved?.nickname || "" },
          actions
        );
      }
    },
    onDisconnect: () => {
      if (clientState.pin) {
        showBanner(
          banner,
          "info",
          "Koneksi terputus sementara. Mencoba menghubungkan ulang..."
        );
      }
    },
    onPlayersUpdated: (data) => {
      clientState.players = data.players || [];
      updateClientLobbyCount(clientState.players);
    },
    onPlayerColorUpdated: ({ playerId, colorPaletteId }) => {
      if (playerId === clientState.playerId) {
        clientState.colorPaletteId = colorPaletteId;
      }
    },
    onResetToLobby: (data) => {
      hideBanner(banner);
      clientState.players = data.players || [];
      renderClientLobbyView(root, clientState, actions);
    },
    onHostClosed: (data) => {
      stopClientTimers();
      clearSavedSession();
      clientState.pin = null;
      clientState.sessionToken = null;
      updateHeaderSession(null);
      showBanner(
        banner,
        "info",
        data?.message || "Sesi permainan telah ditutup oleh guru."
      );
      renderJoinView(root, { pin: "" }, actions);
    },
    onPhaseWriting: (payload) => {
      hideBanner(banner);
      renderClientWritingView(root, payload, actions);
    },
    onProgressUpdated: (progress) => {
      updateClientProgress(progress);
    },
    onPhaseVoting: (payload) => {
      hideBanner(banner);
      renderClientVotingView(root, payload, actions);
    },
    onRevealDecoy: (payload) => {
      hideBanner(banner);
      renderClientRevealDecoyView(root, payload, clientState.colorPaletteId);
    },
    onRevealAnswer: (payload) => {
      hideBanner(banner);
      renderClientRevealAnswerView(root, payload, clientState.colorPaletteId);
    },
    onRoundRecap: (payload) => {
      hideBanner(banner);
      renderClientRoundRecapView(root, payload);
    },
    onFinalPodium: (payload) => {
      hideBanner(banner);
      renderClientFinalPodiumView(root, payload, actions);
    },
  });

  // Render form awal langsung sambil menunggu handshake Socket.IO selesai
  const saved = loadSavedSession();
  if (!saved?.sessionToken) {
    renderJoinView(root, { pin: urlPin }, actions);
  }

  // Jika datang dari QR Code / tautan ?pin=XXXX yang merupakan Mode Eksplorasi, tampilkan pemberitahuan langsung
  if (urlPin.length === 4) {
    roomApi
      .getInfo(urlPin)
      .then((info) => {
        if (info?.mode === "EXPLORATION") {
          showExploreModeNotice(banner, urlPin, {
            apkHref: "/#eksplorasi-app",
          });
        }
      })
      .catch(() => {
        // Biarkan pesan muncul saat siswa submit jika PIN sudah kadaluarsa
      });
  }

  window.addEventListener("beforeunload", () => {
    stopClientTimers();
  });
}

initThemeToggle();
initPlayPage();
