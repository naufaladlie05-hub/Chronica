import jwt from "jsonwebtoken";
import QRCode from "qrcode";
import { prisma } from "../config/db.js";
import { env } from "../config/env.js";
import { AUTH_COOKIE_NAME, verifyStudentToken } from "../middleware/authMiddleware.js";
import {
  CHEST_STATES,
  DEFAULT_EXPLORE_DURATION_SEC,
  EXPLORE_PHASES,
  answerChest,
  closeChest,
  createExploreRoom,
  deleteExploreRoom,
  disconnectExplorePlayer,
  endExploreSession,
  findExploreRoomBySocketId,
  getExplorePlayersProgress,
  getExploreRoom,
  getWorldTickSnapshot,
  isPointInPondWater,
  joinExplorePlayer,
  openChest,
  sanitizeChestsForClient,
  startExploreGame,
  touchExploreRoom,
  updatePlayerMovement,
} from "./exploreEngine.js";
import { refreshBannedWordsCache } from "./profanityFilter.js";

const MOVE_THROTTLE_MS = 65; // <= ~15 Hz
const WORLD_TICK_MS = 80;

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

async function authenticateExploreHost(socket) {
  const cookies = parseCookies(socket.handshake.headers?.cookie || "");
  const token = cookies[AUTH_COOKIE_NAME];
  if (!token) return null;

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

function resolveSafeBaseUrl(requestedOrigin) {
  if (typeof requestedOrigin === "string") {
    try {
      const parsed = new URL(requestedOrigin);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        return parsed.origin;
      }
    } catch {
      // Fallback ke env.BASE_URL
    }
  }
  return env.BASE_URL.replace(/\/+$/, "");
}

function replyAck(ack, payload) {
  if (typeof ack === "function") {
    ack(payload);
  }
}

function emitProgressToHost(io, room) {
  const progressPayload = {
    pin: room.pin,
    phase: room.phase,
    totalQuestions: room.chests.length,
    players: getExplorePlayersProgress(room),
  };

  if (room.hostSocketId) {
    io.to(room.hostSocketId).emit("explore:progress-update", progressPayload);
  } else {
    io.to(room.pin).emit("explore:progress-update", progressPayload);
  }
}

function emitChestUpdateToHost(io, room, { chestId, anchorIndex, state, isCorrect, playerId }) {
  if (!room || !chestId) return;
  const payload = {
    pin: room.pin,
    chestId,
    anchorIndex: Number.isFinite(anchorIndex) ? anchorIndex : -1,
    state: state || CHEST_STATES.UNOPENED,
    isCorrect: Boolean(isCorrect),
    playerId: playerId || "",
  };

  if (room.hostSocketId) {
    io.to(room.hostSocketId).emit("explore:chest-update", payload);
  } else {
    io.to(room.pin).emit("explore:chest-update", payload);
  }
}

function startWorldTickLoop(io, room) {
  if (room.worldTickHandle) {
    clearInterval(room.worldTickHandle);
  }
  room.worldTickHandle = setInterval(() => {
    if (room.phase !== EXPLORE_PHASES.PLAYING || getExploreRoom(room.pin) !== room) {
      clearInterval(room.worldTickHandle);
      room.worldTickHandle = null;
      return;
    }
    io.to(room.pin).emit("explore:world-tick", {
      pin: room.pin,
      serverTimeMs: Date.now(),
      endsAt: room.endsAt,
      players: getWorldTickSnapshot(room),
    });
  }, WORLD_TICK_MS);

  if (typeof room.worldTickHandle.unref === "function") {
    room.worldTickHandle.unref();
  }
}

// Simulasi pergerakan & interaksi peti bot uji (khusus non-production untuk mempermudah tes proyektor)
function startBotSimulationLoop(io, room) {
  if (room.botSimHandle) {
    clearInterval(room.botSimHandle);
  }

  const botStates = new Map();
  const BOT_STEP_PX = 24;
  const BOT_TICK_MS = 150;

  room.botSimHandle = setInterval(() => {
    if (
      room.phase !== EXPLORE_PHASES.PLAYING ||
      getExploreRoom(room.pin) !== room
    ) {
      clearInterval(room.botSimHandle);
      room.botSimHandle = null;
      return;
    }

    let progressChanged = false;

    for (const player of room.players.values()) {
      if (!player.isBot) continue;

      let sim = botStates.get(player.playerId);
      if (!sim) {
        sim = { targetChestId: null, waitTicks: 0 };
        botStates.set(player.playerId, sim);
      }

      if (sim.waitTicks > 0) {
        sim.waitTicks -= 1;
        player.animState = "idle";

        if (sim.waitTicks === 0 && sim.targetChestId) {
          const chest = room.chestById.get(sim.targetChestId);
          const entry = player.chestStates.get(sim.targetChestId);
          if (chest && entry && entry.state !== CHEST_STATES.ANSWERED) {
            const opts = ["A", "B", "C", "D"];
            const pickCorrect = Math.random() < 0.75;
            const chosen = pickCorrect
              ? chest.question.correctOption
              : opts[Math.floor(Math.random() * opts.length)];
            const ansRes = answerChest(room, player.playerId, sim.targetChestId, chosen);
            if (ansRes.ok) {
              emitChestUpdateToHost(io, room, {
                chestId: sim.targetChestId,
                anchorIndex: chest.anchorIndex,
                state: ansRes.state,
                isCorrect: ansRes.isCorrect,
                playerId: player.playerId,
              });
            }
            sim.targetChestId = null;
            progressChanged = true;
          } else {
            sim.targetChestId = null;
          }
        }
        continue;
      }

      // Pilih peti berikutnya yang belum dijawab
      if (!sim.targetChestId) {
        const candidates = room.chests.filter((c) => {
          const st = player.chestStates.get(c.chestId);
          return st && st.state !== CHEST_STATES.ANSWERED;
        });
        if (candidates.length === 0) {
          player.animState = "idle";
          continue;
        }
        const picked =
          candidates[Math.floor(Math.random() * candidates.length)];
        sim.targetChestId = picked.chestId;
      }

      const targetChest = room.chestById.get(sim.targetChestId);
      if (!targetChest) {
        sim.targetChestId = null;
        continue;
      }

      const dx = targetChest.x - player.x;
      const dy = targetChest.y - player.y;
      const dist = Math.hypot(dx, dy);

      if (dist <= 30) {
        const opened = openChest(room, player.playerId, targetChest.chestId);
        if (opened.ok) {
          player.animState = "idle";
          sim.waitTicks = 6; // Berhenti ~900ms seolah membaca soal
        } else {
          sim.targetChestId = null;
        }
        continue;
      }

      const stepX = (dx / dist) * BOT_STEP_PX;
      const stepY = (dy / dist) * BOT_STEP_PX;
      let nextX = player.x + stepX;
      let nextY = player.y + stepY;

      // Hindari berjalan di atas air kolam Danau Senja (arahkan lewat tepi atau jembatan x=487)
      if (isPointInPondWater(nextX, nextY)) {
        if (!isPointInPondWater(nextX, player.y)) {
          nextY = player.y;
        } else if (!isPointInPondWater(player.x, nextY)) {
          nextX = player.x;
        } else {
          const bridgeShift = 487 - player.x;
          nextX = player.x + Math.sign(bridgeShift || 1) * BOT_STEP_PX;
          nextY = player.y;
        }
      }

      const moveDx = nextX - player.x;
      const moveDy = nextY - player.y;
      const dir =
        Math.abs(moveDx) >= Math.abs(moveDy)
          ? moveDx >= 0
            ? "right"
            : "left"
          : moveDy >= 0
          ? "down"
          : "up";

      updatePlayerMovement(room, player.playerId, {
        x: nextX,
        y: nextY,
        dir,
        animState: "walk",
      });
    }

    if (progressChanged) {
      touchExploreRoom(room);
      emitProgressToHost(io, room);
    }
  }, BOT_TICK_MS);

  if (typeof room.botSimHandle.unref === "function") {
    room.botSimHandle.unref();
  }
}

async function finishAndEmitExploreSession(io, room, hooks = {}) {
  const endRes = endExploreSession(room);
  if (!endRes.ok || endRes.alreadyEnded) {
    return endRes;
  }

  if (typeof hooks.onExploreSessionFinished === "function") {
    try {
      await hooks.onExploreSessionFinished(room);
    } catch (err) {
      console.error("[CHRONICA] Gagal menyimpan sesi eksplorasi:", err);
    }
  }

  const summary = endRes.finalSummary;
  if (room.hostSocketId) {
    io.to(room.hostSocketId).emit("explore:end", {
      ...summary,
      sessionId: room.savedSessionId || null,
    });
  }

  for (const player of room.players.values()) {
    if (player.isConnected && player.socketId) {
      const personalFinal =
        summary.fullLeaderboard.find((p) => p.playerId === player.playerId) || null;
      io.to(player.socketId).emit("explore:end", {
        ...summary,
        personalFinal,
        sessionId: room.savedSessionId || null,
        sessionPlayerId: room.savedPlayerIdMap?.get(player.playerId) || null,
      });
    }
  }

  return endRes;
}

// Mendaftarkan seluruh listener Socket.IO Mode Eksplorasi 2D (prefix explore:*)
export function registerExploreSocketHandlers(io, hooks = {}) {
  const handleGlobalTimeout = async (room) => {
    if (!room || room.phase !== EXPLORE_PHASES.PLAYING) return;
    await finishAndEmitExploreSession(io, room, hooks);
  };

  io.on("connection", (socket) => {
    // 1. HOST -> SERVER: Membuat room lobby Eksplorasi 2D
    socket.on("explore:host-create", async (payload = {}, ack) => {
      try {
        const teacher = await authenticateExploreHost(socket);
        if (!teacher) {
          return replyAck(ack, {
            ok: false,
            code: "UNAUTHORIZED",
            message: "Sesi login guru tidak valid. Silakan login ulang.",
          });
        }

        const {
          quizId,
          durationSec = DEFAULT_EXPLORE_DURATION_SEC,
          baseUrl,
        } = payload || {};

        if (!quizId) {
          return replyAck(ack, {
            ok: false,
            code: "QUIZ_REQUIRED",
            message: "Silakan pilih paket soal Eksplorasi terlebih dahulu.",
          });
        }

        const quiz = await prisma.quiz.findFirst({
          where: {
            id: String(quizId),
            mode: "EXPLORATION",
            OR: [{ isTemplate: true }, { teacherId: teacher.id }],
          },
          include: {
            questions: {
              orderBy: { orderIndex: "asc" },
              select: {
                id: true,
                orderIndex: true,
                questionText: true,
                optionsJson: true,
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
            message: "Paket soal Eksplorasi tidak ditemukan atau kosong.",
          });
        }

        const existingHost = findExploreRoomBySocketId(socket.id);
        if (existingHost?.role === "host") {
          io.to(existingHost.room.pin).emit("explore:host-closed", {
            message: "Guru membuka sesi eksplorasi baru.",
          });
          deleteExploreRoom(existingHost.room.pin);
        }

        const room = createExploreRoom({
          hostSocketId: socket.id,
          teacherId: teacher.id,
          quiz,
          durationSec,
          isSolo: false,
        });

        socket.join(room.pin);
        socket.data.explorePin = room.pin;
        socket.data.exploreRole = "host";

        const safeOrigin = resolveSafeBaseUrl(baseUrl);
        const joinUrl = `${safeOrigin}/play.html?pin=${room.pin}`;
        const qrDataUrl = await QRCode.toDataURL(joinUrl, {
          width: 280,
          margin: 1,
          color: { dark: "#17152A", light: "#FFFFFF" },
        });

        return replyAck(ack, {
          ok: true,
          data: {
            pin: room.pin,
            mode: "EXPLORATION",
            joinUrl,
            qrDataUrl,
            quizTitle: room.quiz.title,
            totalQuestions: room.chests.length,
            durationSec: room.durationSec,
            chests: sanitizeChestsForClient(room.chests),
          },
        });
      } catch (err) {
        console.error("[Socket.IO] Error explore:host-create:", err);
        return replyAck(ack, {
          ok: false,
          code: "CREATE_ROOM_FAILED",
          message: "Gagal membuat room Eksplorasi.",
        });
      }
    });

    // 2. CLIENT -> SERVER: Siswa bergabung ke lobby Eksplorasi (Multiplayer atau Solo)
    socket.on("explore:join", async (payload = {}, ack) => {
      const pin = String(payload?.pin || "").trim().toUpperCase();
      const room = getExploreRoom(pin);
      const studentPayload = verifyStudentToken(payload?.studentToken);

      const colorInput =
        payload?.colorPaletteId ??
        (payload?.primaryColor && payload?.secondaryColor
          ? {
              primaryColor: payload.primaryColor,
              secondaryColor: payload.secondaryColor,
            }
          : undefined);

      await refreshBannedWordsCache();
      const result = joinExplorePlayer(room, {
        socketId: socket.id,
        nickname: payload?.nickname,
        colorPaletteId: colorInput,
        studentId: studentPayload?.studentId || null,
      });

      if (!result.ok) {
        return replyAck(ack, result);
      }
      touchExploreRoom(room);

      socket.join(room.pin);
      socket.data.explorePin = room.pin;
      socket.data.exploreRole = "player";
      socket.data.explorePlayerId = result.player.playerId;
      socket.data.lastExploreMoveAt = 0;

      touchExploreRoom(room);
      emitProgressToHost(io, room);

      return replyAck(ack, {
        ok: true,
        data: {
          pin: room.pin,
          mode: "EXPLORATION",
          isSolo: room.isSolo,
          phase: room.phase,
          quizTitle: room.quiz.title,
          totalQuestions: room.chests.length,
          durationSec: room.durationSec,
          playerId: result.player.playerId,
          sessionToken: result.player.sessionToken,
          nickname: result.player.nickname,
          colorPaletteId: result.player.colorPaletteId,
          chests: sanitizeChestsForClient(room.chests),
          playersProgress: result.playersProgress,
        },
      });
    });

    // 2B. HOST -> SERVER (DEV/TEST): Menambahkan 2 bot uji simulasi ke lobby
    socket.on("explore:host-spawn-bots", (payload = {}, ack) => {
      if (env.NODE_ENV === "production") {
        return replyAck(ack, {
          ok: false,
          code: "FORBIDDEN_IN_PROD",
          message: "Bot uji hanya tersedia di lingkungan pengembangan.",
        });
      }

      const room = getExploreRoom(payload?.pin || socket.data.explorePin);
      if (!room || room.hostSocketId !== socket.id) {
        return replyAck(ack, {
          ok: false,
          code: "FORBIDDEN",
          message: "Room tidak ditemukan atau Anda bukan Host.",
        });
      }

      if (room.phase !== EXPLORE_PHASES.LOBBY) {
        return replyAck(ack, {
          ok: false,
          code: "INVALID_PHASE",
          message: "Bot uji hanya dapat ditambahkan saat masih di Lobby.",
        });
      }

      const templates = [
        { base: "Bot Raka", colorPaletteId: "#3B6EF6|#BAE6FD" },
        { base: "Bot Sinta", colorPaletteId: "#22B573|#BBF7D0" },
      ];

      let spawnedCount = 0;
      for (const tpl of templates) {
        let candidate = tpl.base;
        let suffix = 2;
        while (
          Array.from(room.players.values()).some(
            (p) => p.nickname.toLowerCase() === candidate.toLowerCase()
          )
        ) {
          candidate = `${tpl.base} ${suffix}`;
          suffix += 1;
        }

        const joined = joinExplorePlayer(room, {
          socketId: null,
          nickname: candidate,
          colorPaletteId: tpl.colorPaletteId,
        });
        if (joined.ok) {
          joined.player.isBot = true;
          spawnedCount += 1;
        }
      }

      touchExploreRoom(room);
      emitProgressToHost(io, room);
      return replyAck(ack, {
        ok: true,
        data: {
          spawnedCount,
          playersProgress: getExplorePlayersProgress(room),
        },
      });
    });

    // 3. HOST / SOLO -> SERVER: Memulai sesi Eksplorasi & timer global
    socket.on("explore:start", (payload = {}, ack) => {
      const room = getExploreRoom(payload?.pin || socket.data.explorePin);
      const isHost = room && room.hostSocketId === socket.id;
      const isSoloOwner =
        room && room.isSolo && room.players.has(socket.data.explorePlayerId);

      if (!room || (!isHost && !isSoloOwner)) {
        return replyAck(ack, {
          ok: false,
          code: "FORBIDDEN",
          message: "Anda tidak memiliki izin memulai sesi eksplorasi ini.",
        });
      }

      const allowEmptyPreview =
        Boolean(payload?.allowEmptyPreview) && env.NODE_ENV !== "production";

      const started = startExploreGame(room, {
        onGlobalTimeout: handleGlobalTimeout,
        allowEmptyStart: allowEmptyPreview,
      });
      if (!started.ok) {
        return replyAck(ack, started);
      }
      touchExploreRoom(room);

      startWorldTickLoop(io, room);
      if (Array.from(room.players.values()).some((p) => p.isBot)) {
        startBotSimulationLoop(io, room);
      }
      const startPayload = {
        pin: room.pin,
        chests: started.chests,
        durationSec: started.durationSec,
        startTimeMs: started.startTimeMs,
        endsAt: started.endsAt,
        totalQuestions: started.totalQuestions,
      };

      io.to(room.pin).emit("explore:start", startPayload);
      touchExploreRoom(room);
      emitProgressToHost(io, room);

      return replyAck(ack, { ok: true, data: startPayload });
    });

    // 4. CLIENT -> SERVER: Gerak posisi karakter (di-throttle <= ~15 Hz)
    socket.on("explore:move", (payload = {}) => {
      const now = Date.now();
      if (now - (socket.data.lastExploreMoveAt || 0) < MOVE_THROTTLE_MS) {
        return;
      }
      socket.data.lastExploreMoveAt = now;

      const room = getExploreRoom(payload?.pin || socket.data.explorePin);
      const playerId = socket.data.explorePlayerId;
      if (!room || !playerId) return;

      touchExploreRoom(room);
      updatePlayerMovement(room, playerId, payload);
    });

    // 5. CLIENT -> SERVER: Membuka peti soal (tanpa membocorkan kunci & pembahasan)
    socket.on("explore:chest-open", (payload = {}, ack) => {
      const room = getExploreRoom(payload?.pin || socket.data.explorePin);
      const playerId = socket.data.explorePlayerId;
      if (!room || !playerId) {
        return replyAck(ack, {
          ok: false,
          code: "NOT_IN_ROOM",
          message: "Sesi pemain eksplorasi tidak ditemukan.",
        });
      }

      touchExploreRoom(room);
      const res = openChest(room, playerId, payload?.chestId);
      return replyAck(ack, res);
    });

    // 6. CLIENT -> SERVER: Menutup peti tanpa menjawab -> kembali ke UNOPENED tanpa penalti
    socket.on("explore:chest-close", (payload = {}, ack) => {
      const room = getExploreRoom(payload?.pin || socket.data.explorePin);
      const playerId = socket.data.explorePlayerId;
      if (!room || !playerId) {
        return replyAck(ack, {
          ok: false,
          code: "NOT_IN_ROOM",
          message: "Sesi pemain eksplorasi tidak ditemukan.",
        });
      }

      touchExploreRoom(room);
      const res = closeChest(room, playerId, payload?.chestId);
      return replyAck(ack, res);
    });

    // 7. CLIENT -> SERVER: Mengirim jawaban PG A-D untuk sebuah peti
    socket.on("explore:chest-answer", async (payload = {}, ack) => {
      const room = getExploreRoom(payload?.pin || socket.data.explorePin);
      const playerId = socket.data.explorePlayerId;
      if (!room || !playerId) {
        return replyAck(ack, {
          ok: false,
          code: "NOT_IN_ROOM",
          message: "Sesi pemain eksplorasi tidak ditemukan.",
        });
      }

      touchExploreRoom(room);
      const res = answerChest(
        room,
        playerId,
        payload?.chestId,
        payload?.selectedOption
      );
      if (!res.ok) {
        return replyAck(ack, res);
      }

      touchExploreRoom(room);
      emitProgressToHost(io, room);
      emitChestUpdateToHost(io, room, {
        chestId: res.chestId,
        anchorIndex: res.anchorIndex,
        state: res.state,
        isCorrect: res.isCorrect,
        playerId,
      });
      replyAck(ack, res);

      // Jika mode Solo dan seluruh peti telah dijawab, akhiri sesi otomatis & simpan DB
      if (room.isSolo && res.allSolved) {
        await finishAndEmitExploreSession(io, room, hooks);
      }
    });

    // 8. HOST / SOLO -> SERVER: Akhiri sesi eksplorasi secara manual menuju Podium
    socket.on("explore:end", async (payload = {}, ack) => {
      const room = getExploreRoom(payload?.pin || socket.data.explorePin);
      const isHost = room && room.hostSocketId === socket.id;
      const isSoloOwner =
        room && room.isSolo && room.players.has(socket.data.explorePlayerId);

      if (!room || (!isHost && !isSoloOwner)) {
        return replyAck(ack, {
          ok: false,
          code: "FORBIDDEN",
          message: "Anda tidak memiliki izin mengakhiri sesi ini.",
        });
      }

      touchExploreRoom(room);
      const endRes = await finishAndEmitExploreSession(io, room, hooks);
      return replyAck(ack, {
        ok: true,
        data: {
          ...endRes.finalSummary,
          sessionId: room.savedSessionId || null,
        },
      });
    });

    // 9. DISCONNECT
    socket.on("disconnect", async () => {
      const found = findExploreRoomBySocketId(socket.id);
      if (!found) return;

      const { room, role } = found;
      if (role === "host") {
        if (room.phase === EXPLORE_PHASES.PLAYING) {
          await finishAndEmitExploreSession(io, room, hooks);
        } else {
          io.to(room.pin).emit("explore:host-closed", {
            message: "Host menutup layar eksplorasi. Sesi telah berakhir.",
          });
        }
        deleteExploreRoom(room.pin);
        return;
      }

      const dc = disconnectExplorePlayer(room, socket.id);
      if (dc) {
        touchExploreRoom(room);
      emitProgressToHost(io, room);
      }
    });
  });
}
