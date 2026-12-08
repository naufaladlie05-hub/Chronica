import jwt from "jsonwebtoken";
import QRCode from "qrcode";
import { prisma } from "../config/db.js";
import { env } from "../config/env.js";
import { AUTH_COOKIE_NAME, verifyStudentToken } from "../middleware/authMiddleware.js";
import {
  PHASES,
  REVEAL_ANSWER_VERDICT_DURATION_MS,
  advanceAfterRevealAnswer,
  advancePhase,
  clearRevealTimer,
  disconnectPlayer,
  finishRevealToNextPhase,
  getRevealAnswerStageTransition,
  getRevealDecoyStageTransition,
  joinPlayer,
  reconnectPlayer,
  resetRoomForPlayAgain,
  startGame,
  startRevealAnswerTimerState,
  submitDecoy,
  submitVote,
  toggleRevealAnswerPause,
  updatePlayerColor,
} from "./gameEngine.js";
import {
  createRoom,
  deleteRoom,
  findRoomBySocketId,
  getRoom,
  touchRoom,
} from "./roomManager.js";
import { refreshBannedWordsCache } from "./profanityFilter.js";

// Durasi baku tiap sub-tahap sekuens reveal otomatis penuh antisipasi (dalam ms)
export const DEFAULT_REVEAL_TIMINGS = {
  choiceMs: 1200,
  votersMs: 2000,
  noVotersMs: 1500,
  verdictMs: 2800,
  answerMs: REVEAL_ANSWER_VERDICT_DURATION_MS,
};

// Mem-parse header Cookie mentah pada handshake Socket.IO menjadi key-value object
function parseCookies(cookieHeader = "") {
  const result = {};
  for (const part of String(cookieHeader).split(";")) {
    const eqIndex = part.indexOf("=");
    if (eqIndex === -1) continue;
    const key = part.slice(0, eqIndex).trim();
    const val = part.slice(eqIndex + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

// Memverifikasi identitas guru dari JWT HTTP-only cookie saat Host membuat lobby
async function authenticateHostSocket(socket) {
  const cookies = parseCookies(socket.handshake.headers?.cookie || "");
  const token = cookies[AUTH_COOKIE_NAME];
  if (!token) {
    return null;
  }

  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    if (!payload?.teacherId) return null;
    const teacher = await prisma.teacher.findUnique({
      where: { id: payload.teacherId },
      select: { id: true, fullName: true, email: true },
    });
    return teacher || null;
  } catch {
    return null;
  }
}

// Menentukan base URL aman untuk QR Code agar otomatis mengikuti localhost / IP LAN / Tunnel
function resolveSafeBaseUrl(requestedOrigin) {
  if (typeof requestedOrigin === "string") {
    try {
      const parsed = new URL(requestedOrigin);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin;
      }
    } catch {
      // Gunakan fallback env.BASE_URL jika origin tidak valid
    }
  }
  return env.BASE_URL.replace(/\/+$/, "");
}

// Mengirim balasan acknowledgement Socket.IO secara aman
function replyAck(ack, payload) {
  if (typeof ack === "function") {
    ack(payload);
  }
}

// Mengirimkan event transisi fase ke Host dan setiap Client secara terpersonalisasi
async function emitPhaseTransition(io, room, transition, hooks = {}) {
  const { phase } = transition;

  if (phase === PHASES.WRITING_DECOY) {
    io.to(room.pin).emit("game:phase_writing", transition.payload);
    return;
  }

  const eventByPhase = {
    [PHASES.VOTING]: "game:phase_voting",
    [PHASES.REVEALING_DECOY]: "game:reveal_decoy",
    [PHASES.REVEALING_ANSWER]: "game:reveal_answer",
    [PHASES.ROUND_RECAP]: "game:round_recap",
    [PHASES.FINAL_PODIUM]: "game:final_podium",
  };

  const eventName = eventByPhase[phase];
  if (!eventName) return;

  // Simpan hasil sesi lebih dulu saat FINAL_PODIUM agar sessionId & sessionPlayerId tersedia untuk Evaluasi AI
  if (
    phase === PHASES.FINAL_PODIUM &&
    typeof hooks.onSessionFinished === "function"
  ) {
    try {
      await hooks.onSessionFinished(room);
    } catch (err) {
      console.error("[CHRONICA] Gagal menjalankan hook onSessionFinished:", err);
    }
  }

  if (room.hostSocketId) {
    const hostExtra =
      phase === PHASES.FINAL_PODIUM
        ? { sessionId: room.savedSessionId || null }
        : {};
    io.to(room.hostSocketId).emit(eventName, {
      ...transition.hostPayload,
      ...hostExtra,
    });
  }

  for (const player of room.players.values()) {
    if (player.isConnected && player.socketId) {
      const clientExtra =
        phase === PHASES.FINAL_PODIUM
          ? {
              sessionId: room.savedSessionId || null,
              sessionPlayerId:
                room.savedPlayerIdMap?.get(player.playerId) || null,
            }
          : {};
      io.to(player.socketId).emit(eventName, {
        ...transition.getClientPayload(player.playerId),
        ...clientExtra,
      });
    }
  }
}

// Helper penjadwal timer sekuens reveal yang aman terhadap pembatalan / skip / reset
function scheduleRevealStep(room, generation, delayMs, fn) {
  if (room.revealTimerHandle) {
    clearTimeout(room.revealTimerHandle);
    room.revealTimerHandle = null;
  }

  room.revealTimerHandle = setTimeout(() => {
    room.revealTimerHandle = null;
    if (room.revealGeneration !== generation || getRoom(room.pin) !== room) {
      return;
    }
    fn();
  }, Math.max(0, Number(delayMs) || 0));

  if (typeof room.revealTimerHandle.unref === "function") {
    room.revealTimerHandle.unref();
  }
}

// Menjalankan sekuens Reveal Otomatis Penuh Antisipasi:
// (CHOICE -> VOTERS -> VERDICT) tiap decoy berpemilih -> (CHOICE -> VOTERS -> VERDICT) jawaban asli -> Recap/Podium
function runAutoRevealSequence(io, room, hooks = {}) {
  const timings = {
    ...DEFAULT_REVEAL_TIMINGS,
    ...(hooks.revealTimings || {}),
  };

  clearRevealTimer(room);
  const gen = room.revealGeneration;
  const queue = room.currentRound.revealQueue || [];

  async function startAnswerSequence() {
    if (room.revealGeneration !== gen || getRoom(room.pin) !== room) return;

    // Tahap A: Tampilkan teks opsi dengan desain kartu netral yang sama persis (~1.2 dtk)
    const choiceTx = getRevealAnswerStageTransition(room, "CHOICE");
    await emitPhaseTransition(io, room, choiceTx, hooks);

    scheduleRevealStep(room, gen, timings.choiceMs, async () => {
      // Tahap B: Tampilkan pemilih atau pesan "Tidak ada yang memilih opsi ini." tanpa vonis benar/salah
      const votersTx = getRevealAnswerStageTransition(room, "VOTERS");
      await emitPhaseTransition(io, room, votersTx, hooks);

      const hasVoters = (votersTx.hostPayload.voters || []).length > 0;
      const votersDelayMs = hasVoters ? timings.votersMs : timings.noVotersMs;

      scheduleRevealStep(room, gen, votersDelayMs, async () => {
        // Tahap C: Baru buka vonis hijau JAWABAN BENAR! + pemenang + poin + pembahasan (60 detik default)
        startRevealAnswerTimerState(room, { durationMs: timings.answerMs });
        const verdictTx = getRevealAnswerStageTransition(room, "VERDICT");
        await emitPhaseTransition(io, room, verdictTx, hooks);

        function scheduleAnswerAutoFinish(delayMs) {
          const activeGen = room.revealGeneration;
          scheduleRevealStep(room, activeGen, delayMs, async () => {
            const nextTx = finishRevealToNextPhase(room);
            if (nextTx.ok) {
              await emitPhaseTransition(io, room, nextTx, hooks);
            }
          });
        }

        room.revealAnswerResumeFn = scheduleAnswerAutoFinish;
        scheduleAnswerAutoFinish(timings.answerMs);
      });
    });
  }

  async function processDecoyAt(index) {
    if (room.revealGeneration !== gen || getRoom(room.pin) !== room) return;

    if (index >= queue.length) {
      await startAnswerSequence();
      return;
    }

    room.currentRound.revealCursor = index;
    const optionId = queue[index];

    // Tahap A: Tampilkan teks pilihan saja (~1.2 dtk)
    const choiceTx = getRevealDecoyStageTransition(room, optionId, "CHOICE");
    await emitPhaseTransition(io, room, choiceTx, hooks);

    scheduleRevealStep(room, gen, timings.choiceMs, async () => {
      // Tahap B: Tampilkan avatar & nama pemilih tanpa vonis (~2.0 dtk)
      const votersTx = getRevealDecoyStageTransition(room, optionId, "VOTERS");
      await emitPhaseTransition(io, room, votersTx, hooks);

      scheduleRevealStep(room, gen, timings.votersMs, async () => {
        // Tahap C: Vonis palsu + pembuat + poin & animasi gugur (~2.8 dtk)
        const verdictTx = getRevealDecoyStageTransition(room, optionId, "VERDICT");
        await emitPhaseTransition(io, room, verdictTx, hooks);

        scheduleRevealStep(room, gen, timings.verdictMs, () => {
          processDecoyAt(index + 1);
        });
      });
    });
  }

  if (queue.length > 0) {
    processDecoyAt(0);
  } else {
    startAnswerSequence();
  }
}

// Menjalankan transisi dari VOTING ke sekuens reveal otomatis
function enterAutoRevealFromVoting(io, room, hooks) {
  runAutoRevealSequence(io, room, hooks);
}

// Menjalankan perpindahan fase otomatis saat timer habis (jika syarat minimum terpenuhi)
function createTimerExpireHandler(io, hooks) {
  return async function handleTimerExpire(room) {
    if (!room) return;
    if (
      room.phase !== PHASES.WRITING_DECOY &&
      room.phase !== PHASES.VOTING
    ) {
      return;
    }

    const connectedCount = Array.from(room.players.values()).filter(
      (p) => p.isConnected
    ).length;
    const minRequired = connectedCount >= 2 ? 2 : Math.max(1, connectedCount);
    const currentCount =
      room.phase === PHASES.WRITING_DECOY
        ? room.currentRound.decoys.size
        : room.currentRound.votes.size;

    if (currentCount < minRequired) {
      if (room.hostSocketId) {
        io.to(room.hostSocketId).emit("game:timer_waiting_min", {
          phase: room.phase,
          submittedCount: currentCount,
          minRequired,
          message: `Waktu habis, menunggu minimal ${minRequired} pemain mengirim.`,
        });
      }
      return;
    }

    const wasVoting = room.phase === PHASES.VOTING;
    const transition = advancePhase(room, {
      isAutoTimer: true,
      onTimerExpire: handleTimerExpire,
    });
    if (!transition.ok) return;
    touchRoom(room);

    if (wasVoting) {
      enterAutoRevealFromVoting(io, room, hooks);
    } else {
      await emitPhaseTransition(io, room, transition, hooks);
    }
  };
}

// Mendaftarkan seluruh event Socket.IO Host & Client sesuai kontrak TDD Bagian 7
export function registerSocketHandlers(io, hooks = {}) {
  const onTimerExpire = createTimerExpireHandler(io, hooks);

  io.on("connection", (socket) => {
    if (env.NODE_ENV === "development") {
      console.log(`[Socket.IO] Terhubung: ${socket.id}`);
    }

    // 1. HOST -> SERVER: Membuat room lobby baru + PIN 4 huruf + QR Code
    socket.on("host:create_room", async (payload = {}, ack) => {
      try {
        const teacher = await authenticateHostSocket(socket);
        if (!teacher) {
          return replyAck(ack, {
            ok: false,
            code: "UNAUTHORIZED",
            message: "Sesi login guru tidak valid. Silakan login ulang.",
          });
        }

        const {
          quizId,
          timerEnabled = true,
          writingDurationSec = 45,
          votingDurationSec = 30,
          baseUrl,
        } = payload || {};

        if (!quizId) {
          return replyAck(ack, {
            ok: false,
            code: "QUIZ_REQUIRED",
            message: "Silakan pilih paket soal terlebih dahulu.",
          });
        }

        const quiz = await prisma.quiz.findFirst({
          where: {
            id: String(quizId),
            mode: "DECEPTION",
            OR: [{ isTemplate: true }, { teacherId: teacher.id }],
          },
          include: {
            questions: {
              orderBy: { orderIndex: "asc" },
              select: {
                id: true,
                orderIndex: true,
                questionText: true,
                correctAnswer: true,
                explanation: true,
              },
            },
          },
        });

        if (!quiz || quiz.questions.length === 0) {
          return replyAck(ack, {
            ok: false,
            code: "QUIZ_NOT_FOUND",
            message: "Paket soal tidak ditemukan atau belum memiliki pertanyaan.",
          });
        }

        const existingHostRoom = findRoomBySocketId(socket.id);
        if (existingHostRoom?.role === "host") {
          io.to(existingHostRoom.room.pin).emit("room:host_closed", {
            message: "Guru membuka sesi lobby baru.",
          });
          deleteRoom(existingHostRoom.room.pin);
        }

        const room = createRoom({
          hostSocketId: socket.id,
          teacherId: teacher.id,
          quiz,
          settings: {
            timerEnabled: Boolean(timerEnabled),
            writingDurationSec,
            votingDurationSec,
          },
        });

        socket.join(room.pin);
        socket.data.pin = room.pin;
        socket.data.role = "host";

        const safeOrigin = resolveSafeBaseUrl(baseUrl);
        const joinUrl = `${safeOrigin}/play.html?pin=${room.pin}`;
        const qrDataUrl = await QRCode.toDataURL(joinUrl, {
          width: 280,
          margin: 1,
          color: {
            dark: "#17152A",
            light: "#FFFFFF",
          },
        });

        return replyAck(ack, {
          ok: true,
          data: {
            pin: room.pin,
            joinUrl,
            qrDataUrl,
            quizTitle: room.quiz.title,
            totalRounds: room.quiz.questions.length,
            settings: room.settings,
          },
        });
      } catch (err) {
        console.error("[Socket.IO] Error host:create_room:", err);
        return replyAck(ack, {
          ok: false,
          code: "CREATE_ROOM_FAILED",
          message: "Gagal membuat room permainan.",
        });
      }
    });

    // 2. HOST -> SERVER: Memulai permainan dari LOBBY ke Ronde 1
    socket.on("host:start_game", async (payload = {}, ack) => {
      const room = getRoom(payload?.pin || socket.data.pin);
      if (!room || room.hostSocketId !== socket.id) {
        return replyAck(ack, {
          ok: false,
          code: "FORBIDDEN",
          message: "Room tidak ditemukan atau Anda bukan Host.",
        });
      }

      const started = startGame(room, { onTimerExpire });
      if (!started.ok) {
        return replyAck(ack, started);
      }
      touchRoom(room);

      await emitPhaseTransition(io, room, started, hooks);
      return replyAck(ack, { ok: true, phase: started.phase });
    });

    // 3. HOST -> SERVER: Tombol Next > (saat keluar dari VOTING memicu sekuens reveal otomatis)
    socket.on("host:next_step", async (payload = {}, ack) => {
      const room = getRoom(payload?.pin || socket.data.pin);
      if (!room || room.hostSocketId !== socket.id) {
        return replyAck(ack, {
          ok: false,
          code: "FORBIDDEN",
          message: "Room tidak ditemukan atau Anda bukan Host.",
        });
      }

      const wasVoting = room.phase === PHASES.VOTING;
      const transition = advancePhase(room, { onTimerExpire });
      if (!transition.ok) {
        return replyAck(ack, transition);
      }
      touchRoom(room);

      if (wasVoting) {
        enterAutoRevealFromVoting(io, room, hooks);
        return replyAck(ack, { ok: true, phase: room.phase, autoReveal: true });
      }

      await emitPhaseTransition(io, room, transition, hooks);
      return replyAck(ack, { ok: true, phase: transition.phase });
    });

    // 4. HOST -> SERVER: Tombol opsional Lewati Reveal >> untuk mempercepat ke Recap / Podium
    socket.on("host:skip_reveal", async (payload = {}, ack) => {
      const room = getRoom(payload?.pin || socket.data.pin);
      if (!room || room.hostSocketId !== socket.id) {
        return replyAck(ack, {
          ok: false,
          code: "FORBIDDEN",
          message: "Room tidak ditemukan atau Anda bukan Host.",
        });
      }

      const skipped = finishRevealToNextPhase(room);
      if (!skipped.ok) {
        return replyAck(ack, skipped);
      }
      touchRoom(room);

      await emitPhaseTransition(io, room, skipped, hooks);
      return replyAck(ack, { ok: true, phase: skipped.phase });
    });

    // 4B. HOST -> SERVER: Tahan / Lanjutkan timer 60 detik saat menampilkan Jawaban Benar & Pembahasan
    socket.on("host:toggle_reveal_pause", (payload = {}, ack) => {
      const room = getRoom(payload?.pin || socket.data.pin);
      if (!room || room.hostSocketId !== socket.id) {
        return replyAck(ack, {
          ok: false,
          code: "FORBIDDEN",
          message: "Room tidak ditemukan atau Anda bukan Host.",
        });
      }

      const result = toggleRevealAnswerPause(room);
      if (!result.ok) {
        return replyAck(ack, result);
      }
      touchRoom(room);

      if (!result.isPaused && typeof room.revealAnswerResumeFn === "function") {
        room.revealAnswerResumeFn(result.remainingMs);
      }

      const timerState = {
        isPaused: result.isPaused,
        remainingMs: result.remainingMs,
        revealEndsAt: result.revealEndsAt,
      };

      if (room.hostSocketId) {
        io.to(room.hostSocketId).emit("game:reveal_timer_state", timerState);
      }

      return replyAck(ack, { ok: true, ...timerState });
    });

    // 4C. HOST -> SERVER: Lanjut Manual dari Reveal Jawaban Benar ke Recap / Podium tanpa tunggu 60 detik
    socket.on("host:next_after_reveal", async (payload = {}, ack) => {
      const room = getRoom(payload?.pin || socket.data.pin);
      if (!room || room.hostSocketId !== socket.id) {
        return replyAck(ack, {
          ok: false,
          code: "FORBIDDEN",
          message: "Room tidak ditemukan atau Anda bukan Host.",
        });
      }

      const nextTx = advanceAfterRevealAnswer(room);
      if (!nextTx.ok) {
        return replyAck(ack, nextTx);
      }
      touchRoom(room);

      await emitPhaseTransition(io, room, nextTx, hooks);
      return replyAck(ack, { ok: true, phase: nextTx.phase });
    });

    // 5. HOST -> SERVER: Reset room untuk Main Lagi bersama pemain yang masih terhubung
    socket.on("host:play_again", (payload = {}, ack) => {
      const room = getRoom(payload?.pin || socket.data.pin);
      if (!room || room.hostSocketId !== socket.id) {
        return replyAck(ack, {
          ok: false,
          code: "FORBIDDEN",
          message: "Room tidak ditemukan atau Anda bukan Host.",
        });
      }

      const reset = resetRoomForPlayAgain(room);
      if (!reset.ok) {
        return replyAck(ack, reset);
      }
      touchRoom(room);

      io.to(room.pin).emit("room:reset_to_lobby", {
        pin: room.pin,
        quizTitle: room.quiz.title,
        totalRounds: room.quiz.questions.length,
        settings: room.settings,
        ...reset.lobbySnapshot,
      });
      io.to(room.pin).emit("room:players_updated", reset.lobbySnapshot);

      return replyAck(ack, { ok: true, ...reset.lobbySnapshot });
    });

    // 6. CLIENT -> SERVER: Siswa bergabung ke Lobby via PIN + Nama + Warna Primer|Sekunder
    socket.on("client:join_room", async (payload = {}, ack) => {
      const pin = String(payload?.pin || "").trim().toUpperCase();
      const room = getRoom(pin);
      const colorInput =
        payload?.colorPaletteId ??
        (payload?.primaryColor && payload?.secondaryColor
          ? {
              primaryColor: payload.primaryColor,
              secondaryColor: payload.secondaryColor,
            }
          : undefined);

      await refreshBannedWordsCache();
      const studentPayload = verifyStudentToken(payload?.studentToken);
      const result = joinPlayer(room, {
        socketId: socket.id,
        nickname: payload?.nickname,
        colorPaletteId: colorInput,
        studentId: studentPayload?.studentId || null,
      });

      if (!result.ok) {
        return replyAck(ack, result);
      }
      touchRoom(room);

      socket.join(room.pin);
      socket.data.pin = room.pin;
      socket.data.role = "player";
      socket.data.playerId = result.player.playerId;

      io.to(room.pin).emit("room:players_updated", result.lobbySnapshot);

      return replyAck(ack, {
        ok: true,
        data: {
          pin: room.pin,
          quizTitle: room.quiz.title,
          totalRounds: room.quiz.questions.length,
          settings: room.settings,
          playerId: result.player.playerId,
          sessionToken: result.player.sessionToken,
          nickname: result.player.nickname,
          colorPaletteId: result.player.colorPaletteId,
          lobbySnapshot: result.lobbySnapshot,
        },
      });
    });

    // 7. CLIENT -> SERVER: Memulihkan sesi siswa saat halaman HP ter-refresh / putus koneksi
    socket.on("client:reconnect", (payload = {}, ack) => {
      const pin = String(payload?.pin || "").trim().toUpperCase();
      const room = getRoom(pin);
      const result = reconnectPlayer(room, {
        sessionToken: payload?.sessionToken,
        socketId: socket.id,
      });

      if (!result.ok) {
        return replyAck(ack, result);
      }
      touchRoom(room);

      socket.join(room.pin);
      socket.data.pin = room.pin;
      socket.data.role = "player";
      socket.data.playerId = result.player.playerId;

      io.to(room.pin).emit("room:players_updated", result.lobbySnapshot);

      return replyAck(ack, {
        ok: true,
        data: {
          pin: room.pin,
          quizTitle: room.quiz.title,
          totalRounds: room.quiz.questions.length,
          settings: room.settings,
          playerId: result.player.playerId,
          sessionToken: result.player.sessionToken,
          nickname: result.player.nickname,
          colorPaletteId: result.player.colorPaletteId,
          phaseSnapshot: result.phaseSnapshot,
        },
      });
    });

    // 8. CLIENT -> SERVER: Mengubah warna primer & sekunder karakter real-time saat berada di Lobby
    socket.on("client:update_color", (payload = {}, ack) => {
      const room = getRoom(payload?.pin || socket.data.pin);
      const playerId = socket.data.playerId;
      if (!room || !playerId) {
        return replyAck(ack, {
          ok: false,
          code: "NOT_IN_ROOM",
          message: "Anda belum tergabung di lobby mana pun.",
        });
      }

      const colorInput =
        payload?.colorPaletteId ??
        (payload?.primaryColor && payload?.secondaryColor
          ? {
              primaryColor: payload.primaryColor,
              secondaryColor: payload.secondaryColor,
            }
          : payload);

      const result = updatePlayerColor(room, playerId, colorInput);
      if (!result.ok) {
        return replyAck(ack, result);
      }
      touchRoom(room);

      io.to(room.pin).emit("room:player_color_updated", {
        playerId: result.playerId,
        colorPaletteId: result.colorPaletteId,
        primaryColor: result.primaryColor,
        secondaryColor: result.secondaryColor,
      });

      return replyAck(ack, {
        ok: true,
        colorPaletteId: result.colorPaletteId,
        primaryColor: result.primaryColor,
        secondaryColor: result.secondaryColor,
      });
    });

    // 9. CLIENT -> SERVER: Mengirim ketikan jawaban palsu (pengecoh)
    socket.on("client:submit_decoy", async (payload = {}, ack) => {
      const room = getRoom(payload?.pin || socket.data.pin);
      const playerId = socket.data.playerId;
      if (!room || !playerId) {
        return replyAck(ack, {
          ok: false,
          code: "NOT_IN_ROOM",
          message: "Sesi pemain tidak ditemukan.",
        });
      }

      await refreshBannedWordsCache();
      const result = submitDecoy(room, playerId, payload?.text);
      if (!result.ok) {
        return replyAck(ack, result);
      }
      touchRoom(room);

      io.to(room.pin).emit("game:progress_updated", result.progress);
      return replyAck(ack, { ok: true, progress: result.progress });
    });

    // 10. CLIENT -> SERVER: Mengirim pilihan voting jawaban A-F
    socket.on("client:submit_vote", (payload = {}, ack) => {
      const room = getRoom(payload?.pin || socket.data.pin);
      const playerId = socket.data.playerId;
      if (!room || !playerId) {
        return replyAck(ack, {
          ok: false,
          code: "NOT_IN_ROOM",
          message: "Sesi pemain tidak ditemukan.",
        });
      }

      const result = submitVote(room, playerId, payload?.optionId);
      if (!result.ok) {
        return replyAck(ack, result);
      }
      touchRoom(room);

      io.to(room.pin).emit("game:progress_updated", result.progress);
      return replyAck(ack, { ok: true, progress: result.progress });
    });

    // 11. DISCONNECT: Menjaga permainan tetap berjalan jika pemain putus, atau tutup room jika Host keluar
    socket.on("disconnect", () => {
      const found = findRoomBySocketId(socket.id);
      if (!found) return;

      const { room, role } = found;
      if (role === "host") {
        io.to(room.pin).emit("room:host_closed", {
          message: "Host menutup layar permainan. Sesi lobby telah berakhir.",
        });
        deleteRoom(room.pin);
        return;
      }

      const dcResult = disconnectPlayer(room, socket.id);
      if (dcResult) {
        io.to(room.pin).emit("room:players_updated", dcResult.lobbySnapshot);
      }
    });
  });
}
