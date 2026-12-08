import crypto from "node:crypto";
import { fisherYatesShuffle } from "./decoySelector.js";
import {
  PROFANITY_ERROR_MESSAGE,
  containsProfanitySync,
} from "./profanityFilter.js";
import {
  DEFAULT_COLOR_PALETTE_ID,
  PIN_ALPHABET,
  getRoom,
  parseColorPaletteInput,
} from "./roomManager.js";

export const EXPLORE_PHASES = {
  LOBBY: "LOBBY",
  PLAYING: "PLAYING",
  ENDED: "ENDED",
};

export const CHEST_STATES = {
  UNOPENED: "UNOPENED",
  OPENING_FIRST: "OPENING_FIRST",
  ANSWERED: "ANSWERED",
};

export const TOTAL_ANCHOR_POINTS = 35;
export const MAX_EXPLORE_QUESTIONS = 25;
export const MAX_PLAYERS_PER_ROOM = 8;
export const BASE_CORRECT_POINTS = 1000;
export const MAX_SPEED_BONUS = 300;
export const DEFAULT_EXPLORE_DURATION_SEC = 600;
export const MIN_EXPLORE_DURATION_SEC = 60;
export const MAX_EXPLORE_DURATION_SEC = 3600;
export const WORLD_WIDTH = 2400;
export const WORLD_HEIGHT = 1440;

export const EXPLORE_IDLE_TTL_MS = 30 * 60 * 1000;
export const EXPLORE_MAX_AGE_TTL_MS = 2 * 60 * 60 * 1000;
export const EXPLORE_SWEEP_INTERVAL_MS = 5 * 60 * 1000;

// Batas area kolam air Danau Senja (koordinat pixel server top-down 2400x1440) beserta jembatan kayu penyeberangan
export const POND_BOUNDS = {
  minX: 255,
  maxX: 705,
  minY: 975,
  maxY: 1215,
  bridgeMinX: 442,
  bridgeMaxX: 532,
};

export function isPointInPondWater(x, y) {
  return (
    x >= POND_BOUNDS.minX &&
    x <= POND_BOUNDS.maxX &&
    y >= POND_BOUNDS.minY &&
    y <= POND_BOUNDS.maxY &&
    !(x >= POND_BOUNDS.bridgeMinX && x <= POND_BOUNDS.bridgeMaxX)
  );
}

// 35 titik anchor tetap di area daratan aman peta 2400x1440 (terbebas dari kolam & pagar)
export const ANCHOR_COORDS = [
  { index: 0, x: 240, y: 225, zone: "Padang Pastel Barat" },
  { index: 1, x: 465, y: 210, zone: "Padang Pastel Barat" },
  { index: 2, x: 705, y: 255, zone: "Padang Pastel Barat" },
  { index: 3, x: 960, y: 210, zone: "Gerbang Utara" },
  { index: 4, x: 1200, y: 195, zone: "Gerbang Utara" },
  { index: 5, x: 1440, y: 210, zone: "Gerbang Utara" },
  { index: 6, x: 1710, y: 240, zone: "Reruntuhan Ungu" },
  { index: 7, x: 1965, y: 210, zone: "Reruntuhan Ungu" },
  { index: 8, x: 2175, y: 255, zone: "Reruntuhan Ungu" },
  { index: 9, x: 225, y: 465, zone: "Hutan Toska Barat" },
  { index: 10, x: 510, y: 450, zone: "Hutan Toska Barat" },
  { index: 11, x: 780, y: 480, zone: "Hutan Toska Barat" },
  { index: 12, x: 1035, y: 435, zone: "Alun-Alun Tengah" },
  { index: 13, x: 1365, y: 435, zone: "Alun-Alun Tengah" },
  { index: 14, x: 1635, y: 465, zone: "Reruntuhan Ungu" },
  { index: 15, x: 1920, y: 450, zone: "Reruntuhan Ungu" },
  { index: 16, x: 2190, y: 495, zone: "Reruntuhan Ungu" },
  { index: 17, x: 255, y: 720, zone: "Hutan Toska Barat" },
  { index: 18, x: 540, y: 705, zone: "Hutan Toska Barat" },
  { index: 19, x: 810, y: 735, zone: "Alun-Alun Tengah" },
  { index: 20, x: 1590, y: 735, zone: "Alun-Alun Tengah" },
  { index: 21, x: 1875, y: 705, zone: "Taman Kristal" },
  { index: 22, x: 2160, y: 735, zone: "Taman Kristal" },
  { index: 23, x: 165, y: 990, zone: "Danau Senja" },
  { index: 24, x: 488, y: 885, zone: "Danau Senja" },
  { index: 25, x: 810, y: 990, zone: "Danau Senja" },
  { index: 26, x: 1065, y: 1005, zone: "Alun-Alun Selatan" },
  { index: 27, x: 1335, y: 1005, zone: "Alun-Alun Selatan" },
  { index: 28, x: 1620, y: 975, zone: "Taman Kristal" },
  { index: 29, x: 1905, y: 990, zone: "Taman Kristal" },
  { index: 30, x: 2175, y: 975, zone: "Taman Kristal" },
  { index: 31, x: 360, y: 1298, zone: "Pesisir Selatan" },
  { index: 32, x: 780, y: 1290, zone: "Pesisir Selatan" },
  { index: 33, x: 1200, y: 1230, zone: "Alun-Alun Selatan" },
  { index: 34, x: 1710, y: 1230, zone: "Pesisir Selatan" },
];

// Penyimpanan room Mode Eksplorasi aktif di RAM: Map<PIN, ExploreRoomState>
const exploreRooms = new Map();
let exploreSweeperHandle = null;

export function hasExploreRoom(pin) {
  if (!pin) return false;
  return exploreRooms.has(String(pin).trim().toUpperCase());
}

export function touchExploreRoom(room) {
  if (room) {
    room.lastActivityAt = Date.now();
  }
}

function clampExploreDuration(durationSec) {
  const parsed = Number(durationSec);
  if (!Number.isFinite(parsed)) return DEFAULT_EXPLORE_DURATION_SEC;
  const rounded = Math.round(parsed);
  if (rounded <= 0) return 0;
  return Math.max(
    MIN_EXPLORE_DURATION_SEC,
    Math.min(MAX_EXPLORE_DURATION_SEC, rounded)
  );
}

// Menghasilkan PIN 4 huruf unik yang tidak bertabrakan dengan room Tipu-Tipu maupun Eksplorasi
export function generateUniqueExplorePin(maxAttempts = 100) {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    let pin = "";
    for (let i = 0; i < 4; i += 1) {
      const idx = crypto.randomInt(0, PIN_ALPHABET.length);
      pin += PIN_ALPHABET[idx];
    }
    if (!exploreRooms.has(pin) && !getRoom(pin)) {
      return pin;
    }
  }
  throw new Error("Gagal menghasilkan PIN lobby eksplorasi unik.");
}

// Memilih N anchor acak dari 35 titik tetap dan mengacak penempatan soal (Fixed-but-Random)
export function assignChestsFixedButRandom(questions, rng = Math.random) {
  if (!Array.isArray(questions) || questions.length === 0) {
    throw new Error("Paket soal eksplorasi minimal memiliki 1 soal.");
  }
  if (questions.length > MAX_EXPLORE_QUESTIONS) {
    throw new Error(
      `Mode Eksplorasi mendukung maksimal ${MAX_EXPLORE_QUESTIONS} soal per sesi.`
    );
  }

  const allIndices = Array.from({ length: TOTAL_ANCHOR_POINTS }, (_, i) => i);
  const shuffledAnchors = fisherYatesShuffle(allIndices, rng).slice(0, questions.length);
  const shuffledQuestions = fisherYatesShuffle(questions, rng);

  return shuffledAnchors.map((anchorIndex, idx) => {
    const q = shuffledQuestions[idx];
    const coord = ANCHOR_COORDS[anchorIndex] || { index: anchorIndex, x: 1200, y: 720 };
    return {
      chestId: `chest_${idx + 1}`,
      anchorIndex,
      x: coord.x,
      y: coord.y,
      question: {
        id: q.id,
        orderIndex: q.orderIndex ?? idx + 1,
        questionText: q.questionText,
        options: normalizeOptionsMap(q.optionsJson),
        correctOption: String(q.correctAnswer || "").trim().toUpperCase(),
        explanation: q.explanation || null,
      },
    };
  });
}

// Menyeragamkan format optionsJson {"A": ..., "B": ..., "C": ..., "D": ...}
function normalizeOptionsMap(rawOptions) {
  const src = rawOptions && typeof rawOptions === "object" ? rawOptions : {};
  return {
    A: String(src.A ?? src.a ?? "").trim(),
    B: String(src.B ?? src.b ?? "").trim(),
    C: String(src.C ?? src.c ?? "").trim(),
    D: String(src.D ?? src.d ?? "").trim(),
  };
}

// Menghasilkan daftar peti acak beserta soal & kunci untuk Mode Solo lokal di HP
export function buildShuffledSoloChests(questions, rng = Math.random) {
  return assignChestsFixedButRandom(questions, rng);
}

// Menyaring daftar peti untuk dikirim ke client tanpa membocorkan soal/kunci
export function sanitizeChestsForClient(chests = []) {
  return chests.map((c) => ({
    chestId: c.chestId,
    anchorIndex: c.anchorIndex,
    x: c.x,
    y: c.y,
  }));
}

// Membuat objek room Eksplorasi baru di RAM
export function createExploreRoom({
  hostSocketId = null,
  teacherId = null,
  quiz,
  durationSec = DEFAULT_EXPLORE_DURATION_SEC,
  isSolo = false,
  rng = Math.random,
}) {
  if (!quiz || !Array.isArray(quiz.questions) || quiz.questions.length === 0) {
    throw new Error("Paket soal eksplorasi wajib memiliki minimal 1 soal.");
  }
  if (quiz.questions.length > MAX_EXPLORE_QUESTIONS) {
    throw new Error(
      `Paket soal eksplorasi maksimal berisi ${MAX_EXPLORE_QUESTIONS} soal.`
    );
  }

  const pin = generateUniqueExplorePin();
  const safeDurationSec = clampExploreDuration(durationSec);
  const chests = assignChestsFixedButRandom(quiz.questions, rng);
  const chestById = new Map(chests.map((c) => [c.chestId, c]));

  const room = {
    pin,
    mode: "EXPLORATION",
    isSolo: Boolean(isSolo),
    hostSocketId,
    teacherId,
    quiz: {
      id: quiz.id,
      title: quiz.title,
      totalQuestions: chests.length,
    },
    durationSec: safeDurationSec,
    phase: EXPLORE_PHASES.LOBBY,
    chests,
    chestById,
    players: new Map(),
    startedAt: null,
    lastActivityAt: Date.now(),
    startTimeMs: null,
    endsAt: null,
    endedAt: null,
    timerHandle: null,
    worldTickHandle: null,
    botSimHandle: null,
    finalSummary: null,
    sessionSaved: false,
    savedSessionId: null,
    savedPlayerIdMap: null,
  };

  exploreRooms.set(pin, room);
  return room;
}

export function getExploreRoom(pin) {
  if (!pin) return null;
  return exploreRooms.get(String(pin).trim().toUpperCase()) || null;
}

export function deleteExploreRoom(pin) {
  const cleanPin = String(pin || "").trim().toUpperCase();
  const room = exploreRooms.get(cleanPin);
  if (!room) return false;

  if (room.timerHandle) {
    clearTimeout(room.timerHandle);
    room.timerHandle = null;
  }
  if (room.worldTickHandle) {
    clearInterval(room.worldTickHandle);
    room.worldTickHandle = null;
  }
  if (room.botSimHandle) {
    clearInterval(room.botSimHandle);
    room.botSimHandle = null;
  }

  return exploreRooms.delete(cleanPin);
}

export function findExploreRoomBySocketId(socketId) {
  if (!socketId) return null;
  for (const room of exploreRooms.values()) {
    if (room.hostSocketId === socketId) {
      return { room, role: "host", player: null };
    }
    for (const player of room.players.values()) {
      if (player.socketId === socketId) {
        return { room, role: "player", player };
      }
    }
  }
  return null;
}

export function clearAllExploreRooms() {
  for (const room of exploreRooms.values()) {
    if (room.timerHandle) {
      clearTimeout(room.timerHandle);
      room.timerHandle = null;
    }
    if (room.worldTickHandle) {
      clearInterval(room.worldTickHandle);
      room.worldTickHandle = null;
    }
    if (room.botSimHandle) {
      clearInterval(room.botSimHandle);
      room.botSimHandle = null;
    }
  }
  exploreRooms.clear();
}

export function sweepStaleExploreRooms(now = Date.now()) {
  let removed = 0;
  for (const [pin, room] of exploreRooms.entries()) {
    const refMs = room.lastActivityAt || (room.startedAt ? room.startedAt.getTime() : now);
    const createdMs = room.startedAt ? room.startedAt.getTime() : refMs;
    const expiredIdle = now - refMs > EXPLORE_IDLE_TTL_MS;
    const expiredMaxAge = now - createdMs > EXPLORE_MAX_AGE_TTL_MS;
    if (expiredIdle || expiredMaxAge) {
      deleteExploreRoom(pin);
      removed += 1;
    }
  }
  return removed;
}

export function startExploreRoomSweeper() {
  if (exploreSweeperHandle) return;
  exploreSweeperHandle = setInterval(() => {
    sweepStaleExploreRooms();
  }, EXPLORE_SWEEP_INTERVAL_MS);
  if (typeof exploreSweeperHandle.unref === "function") {
    exploreSweeperHandle.unref();
  }
}

export function stopExploreRoomSweeper() {
  if (exploreSweeperHandle) {
    clearInterval(exploreSweeperHandle);
    exploreSweeperHandle = null;
  }
}

// Membuat state awal seluruh peti untuk satu siswa
function createInitialChestStates(chests) {
  const map = new Map();
  for (const c of chests) {
    map.set(c.chestId, {
      chestId: c.chestId,
      anchorIndex: c.anchorIndex,
      questionId: c.question.id,
      state: CHEST_STATES.UNOPENED,
      wasPeeked: false,
      selectedOption: null,
      isCorrect: false,
      pointsAwarded: 0,
      answeredAt: null,
    });
  }
  return map;
}

// Memasukkan siswa ke lobby Eksplorasi 2D
export function joinExplorePlayer(
  room,
  { socketId, nickname, colorPaletteId, studentId = null }
) {
  if (!room) {
    return {
      ok: false,
      code: "ROOM_NOT_FOUND",
      message: "Lobby eksplorasi dengan PIN tersebut tidak ditemukan.",
    };
  }

  if (room.phase === EXPLORE_PHASES.ENDED) {
    return {
      ok: false,
      code: "GAME_ENDED",
      message: "Sesi eksplorasi ini telah berakhir.",
    };
  }

  if (room.phase !== EXPLORE_PHASES.LOBBY) {
    return {
      ok: false,
      code: "GAME_ALREADY_STARTED",
      message: "Eksplorasi sudah dimulai. Tunggu sesi berikutnya untuk bergabung.",
    };
  }

  if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
    return {
      ok: false,
      code: "ROOM_FULL",
      message: `Maaf, room eksplorasi sudah penuh (maksimal ${MAX_PLAYERS_PER_ROOM} pemain).`,
    };
  }

  const cleanName = String(nickname || "")
    .trim()
    .replace(/\s+/g, " ");
  if (!cleanName || cleanName.length > 24) {
    return {
      ok: false,
      code: "INVALID_NICKNAME",
      message: "Nama panggilan wajib diisi (maksimal 24 karakter).",
    };
  }

  if (containsProfanitySync(cleanName)) {
    return {
      ok: false,
      code: "PROFANITY_DETECTED",
      message: PROFANITY_ERROR_MESSAGE,
    };
  }

  const normalizedName = cleanName.toLowerCase();
  for (const existing of room.players.values()) {
    if (existing.nickname.toLowerCase() === normalizedName) {
      return {
        ok: false,
        code: "NICKNAME_TAKEN",
        message: "Nama panggilan sudah dipakai di lobby eksplorasi ini.",
      };
    }
  }

  const parsedColor = parseColorPaletteInput(colorPaletteId);
  const cleanPalette = parsedColor
    ? parsedColor.colorPaletteId
    : DEFAULT_COLOR_PALETTE_ID;

  // Spawn sedikit menyebar di Alun-Alun Tengah (1200, 720) agar karakter tidak bertumpuk persis
  const spawnOffset = room.players.size;
  const spawnX = 1200 + ((spawnOffset % 5) - 2) * 60;
  const spawnY = 720 + (Math.floor(spawnOffset / 5) % 3) * 60;

  const player = {
    playerId: crypto.randomUUID(),
    sessionToken: crypto.randomBytes(24).toString("hex"),
    socketId: socketId || null,
    studentId: studentId || null,
    nickname: cleanName,
    colorPaletteId: cleanPalette,
    isConnected: true,
    x: spawnX,
    y: spawnY,
    dir: "down",
    animState: "idle",
    score: 0,
    correctCount: 0,
    wrongCount: 0,
    peekCount: 0,
    solvedCount: 0,
    finishTimeMs: null,
    chestStates: createInitialChestStates(room.chests),
  };

  room.players.set(player.playerId, player);

  return {
    ok: true,
    player,
    playersProgress: getExplorePlayersProgress(room),
  };
}

export function disconnectExplorePlayer(room, socketId) {
  if (!room || !socketId) return null;
  for (const [playerId, player] of room.players.entries()) {
    if (player.socketId === socketId) {
      if (room.phase === EXPLORE_PHASES.LOBBY) {
        room.players.delete(playerId);
      } else {
        player.isConnected = false;
        player.socketId = null;
      }
      return {
        playerId,
        nickname: player.nickname,
        removedFromLobby: room.phase === EXPLORE_PHASES.LOBBY,
        playersProgress: getExplorePlayersProgress(room),
      };
    }
  }
  return null;
}

// Memperbarui posisi & arah gerak karakter siswa di peta
export function updatePlayerMovement(room, playerId, { x, y, dir, animState } = {}) {
  if (!room || room.phase !== EXPLORE_PHASES.PLAYING) return null;
  const player = room.players.get(playerId);
  if (!player) return null;

  const nx = Number(x);
  const ny = Number(y);
  if (Number.isFinite(nx)) {
    player.x = Math.max(0, Math.min(WORLD_WIDTH, Math.round(nx)));
  }
  if (Number.isFinite(ny)) {
    player.y = Math.max(0, Math.min(WORLD_HEIGHT, Math.round(ny)));
  }

  const allowedDirs = new Set(["up", "down", "left", "right"]);
  if (allowedDirs.has(String(dir))) {
    player.dir = String(dir);
  }
  const allowedAnims = new Set(["idle", "walk"]);
  if (allowedAnims.has(String(animState))) {
    player.animState = String(animState);
  }

  return {
    playerId: player.playerId,
    x: player.x,
    y: player.y,
    dir: player.dir,
    animState: player.animState,
  };
}

// Mengambil snapshot seluruh posisi pemain untuk broadcast explore:world-tick
export function getWorldTickSnapshot(room) {
  if (!room) return [];
  const list = [];
  for (const p of room.players.values()) {
    const [primaryColor = "#AC3232", secondaryColor = "#F3F1D8"] = String(
      p.colorPaletteId || ""
    ).split("|");
    list.push({
      id: p.playerId,
      playerId: p.playerId,
      nickname: p.nickname,
      colorPaletteId: p.colorPaletteId,
      primaryColor,
      secondaryColor,
      x: p.x,
      y: p.y,
      dir: p.dir,
      animState: p.animState,
      isMoving: p.animState === "walk",
      isConnected: p.isConnected,
    });
  }
  return list;
}

// Mengambil daftar progres siswa live untuk panel kanan layar proyektor guru
export function getExplorePlayersProgress(room) {
  if (!room) return [];
  const total = room.chests.length;
  return Array.from(room.players.values())
    .map((p) => ({
      playerId: p.playerId,
      nickname: p.nickname,
      colorPaletteId: p.colorPaletteId,
      score: p.score,
      correctCount: p.correctCount,
      wrongCount: p.wrongCount,
      peekCount: p.peekCount,
      solvedCount: p.solvedCount,
      totalQuestions: total,
      finishTimeMs: p.finishTimeMs,
      isConnected: p.isConnected,
      x: p.x,
      y: p.y,
    }))
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.solvedCount - a.solvedCount ||
        a.nickname.localeCompare(b.nickname)
    );
}

// Memulai sesi Eksplorasi dari LOBBY ke PLAYING dan menyalakan timer global
export function startExploreGame(
  room,
  { now = Date.now(), onGlobalTimeout, allowEmptyStart = false } = {}
) {
  if (!room) {
    return { ok: false, code: "ROOM_NOT_FOUND", message: "Room tidak ditemukan." };
  }
  if (room.phase !== EXPLORE_PHASES.LOBBY) {
    return { ok: false, code: "INVALID_PHASE", message: "Eksplorasi sudah dimulai." };
  }
  if (!room.isSolo && !allowEmptyStart && room.players.size === 0) {
    return {
      ok: false,
      code: "NO_PLAYERS",
      message: "Minimal 1 siswa bergabung sebelum memulai eksplorasi.",
    };
  }

  room.phase = EXPLORE_PHASES.PLAYING;
  room.startedAt = new Date(now);
  room.startTimeMs = now;
  const unlimited = room.durationSec === 0;
  room.endsAt = unlimited ? null : now + room.durationSec * 1000;

  if (!unlimited && typeof onGlobalTimeout === "function") {
    if (room.timerHandle) clearTimeout(room.timerHandle);
    room.timerHandle = setTimeout(() => {
      room.timerHandle = null;
      onGlobalTimeout(room);
    }, room.durationSec * 1000);
    if (typeof room.timerHandle.unref === "function") {
      room.timerHandle.unref();
    }
  }

  return {
    ok: true,
    chests: sanitizeChestsForClient(room.chests),
    durationSec: room.durationSec,
    startTimeMs: room.startTimeMs,
    endsAt: room.endsAt,
    totalQuestions: room.chests.length,
  };
}

// Membuka peti soal untuk seorang siswa (ANTI-CHEAT: kunci & pembahasan TIDAK pernah dikirim)
export function openChest(room, playerId, chestId) {
  if (!room || room.phase !== EXPLORE_PHASES.PLAYING) {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "Sesi eksplorasi sedang tidak aktif.",
    };
  }

  const player = room.players.get(playerId);
  if (!player) {
    return { ok: false, code: "PLAYER_NOT_FOUND", message: "Pemain tidak ditemukan." };
  }

  const chest = room.chestById.get(String(chestId || ""));
  if (!chest) {
    return { ok: false, code: "CHEST_NOT_FOUND", message: "Peti soal tidak ditemukan." };
  }

  const entry = player.chestStates.get(chest.chestId);
  if (!entry) {
    return { ok: false, code: "CHEST_NOT_FOUND", message: "Status peti tidak ditemukan." };
  }

  if (entry.state === CHEST_STATES.ANSWERED) {
    return {
      ok: false,
      code: "CHEST_ALREADY_ANSWERED",
      message: "Peti ini sudah kamu jawab dan terkunci permanen.",
    };
  }

  if (entry.state === CHEST_STATES.UNOPENED) {
    entry.state = CHEST_STATES.OPENING_FIRST;
  }

  return {
    ok: true,
    chestId: chest.chestId,
    anchorIndex: chest.anchorIndex,
    state: entry.state,
    wasPeeked: false,
    question: {
      id: chest.question.id,
      questionText: chest.question.questionText,
      options: chest.question.options,
    },
  };
}

// Menutup peti tanpa menjawab -> kembali ke UNOPENED tanpa penalti apa pun
export function closeChest(room, playerId, chestId) {
  if (!room || room.phase !== EXPLORE_PHASES.PLAYING) {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "Sesi eksplorasi sedang tidak aktif.",
    };
  }

  const player = room.players.get(playerId);
  if (!player) {
    return { ok: false, code: "PLAYER_NOT_FOUND", message: "Pemain tidak ditemukan." };
  }

  const chest = room.chestById.get(String(chestId || ""));
  if (!chest) {
    return { ok: false, code: "CHEST_NOT_FOUND", message: "Peti soal tidak ditemukan." };
  }

  const entry = player.chestStates.get(chest.chestId);
  if (!entry) {
    return { ok: false, code: "CHEST_NOT_FOUND", message: "Status peti tidak ditemukan." };
  }

  if (entry.state === CHEST_STATES.OPENING_FIRST) {
    entry.state = CHEST_STATES.UNOPENED;
  }

  return {
    ok: true,
    chestId: chest.chestId,
    anchorIndex: chest.anchorIndex,
    state: entry.state,
    wasPeeked: false,
    newlyPeeked: false,
    peekCount: 0,
  };
}

// Mengirim jawaban Pilihan Ganda A-D untuk sebuah peti (aturan keras 1x jawab per peti, tanpa penalti tutup)
export function answerChest(
  room,
  playerId,
  chestId,
  selectedOption,
  { now = Date.now() } = {}
) {
  if (!room || room.phase !== EXPLORE_PHASES.PLAYING) {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "Sesi eksplorasi sedang tidak aktif.",
    };
  }

  const player = room.players.get(playerId);
  if (!player) {
    return { ok: false, code: "PLAYER_NOT_FOUND", message: "Pemain tidak ditemukan." };
  }

  const chest = room.chestById.get(String(chestId || ""));
  if (!chest) {
    return { ok: false, code: "CHEST_NOT_FOUND", message: "Peti soal tidak ditemukan." };
  }

  const entry = player.chestStates.get(chest.chestId);
  if (!entry) {
    return { ok: false, code: "CHEST_NOT_FOUND", message: "Status peti tidak ditemukan." };
  }

  if (entry.state === CHEST_STATES.ANSWERED) {
    return {
      ok: false,
      code: "CHEST_ALREADY_ANSWERED",
      message: "Peti ini sudah dijawab (hanya 1x kesempatan per peti).",
    };
  }

  if (entry.state === CHEST_STATES.UNOPENED) {
    return {
      ok: false,
      code: "CHEST_NOT_OPENED",
      message: "Buka peti terlebih dahulu sebelum mengirim jawaban.",
    };
  }

  const cleanOption = String(selectedOption || "").trim().toUpperCase();
  if (!["A", "B", "C", "D"].includes(cleanOption)) {
    return {
      ok: false,
      code: "INVALID_OPTION",
      message: "Pilihan jawaban harus berupa A, B, C, atau D.",
    };
  }

  const wasPenalized = false;
  const isCorrect = cleanOption === chest.question.correctOption;

  let rawPoints = 0;
  let pointsAwarded = 0;

  if (isCorrect) {
    let speedBonus = 0;
    if (room.durationSec > 0 && room.endsAt) {
      const totalDurationMs = Math.max(1000, room.durationSec * 1000);
      const remainingMs = Math.max(
        0,
        Math.min(totalDurationMs, room.endsAt - now)
      );
      speedBonus = Math.round((remainingMs / totalDurationMs) * MAX_SPEED_BONUS);
    }
    rawPoints = BASE_CORRECT_POINTS + speedBonus;
    pointsAwarded = rawPoints;
  }

  entry.state = CHEST_STATES.ANSWERED;
  entry.wasPeeked = false;
  entry.selectedOption = cleanOption;
  entry.isCorrect = isCorrect;
  entry.pointsAwarded = pointsAwarded;
  entry.answeredAt = new Date(now);

  player.score += pointsAwarded;
  if (isCorrect) {
    player.correctCount += 1;
  } else {
    player.wrongCount += 1;
  }
  player.solvedCount += 1;

  if (player.solvedCount === room.chests.length && player.finishTimeMs === null) {
    player.finishTimeMs = Math.max(0, now - (room.startTimeMs || now));
  }

  return {
    ok: true,
    chestId: chest.chestId,
    anchorIndex: chest.anchorIndex,
    state: entry.state,
    selectedOption: cleanOption,
    isCorrect,
    correctOption: chest.question.correctOption,
    explanation: chest.question.explanation,
    rawPoints,
    pointsAwarded,
    wasPenalized,
    totalScore: player.score,
    correctCount: player.correctCount,
    wrongCount: player.wrongCount,
    peekCount: player.peekCount,
    solvedCount: player.solvedCount,
    totalQuestions: room.chests.length,
    finishTimeMs: player.finishTimeMs,
    allSolved: player.solvedCount === room.chests.length,
  };
}

// Menentukan lencana otomatis untuk tiap pemain Eksplorasi 2D (reusable untuk multiplayer & Solo lokal)
export function evaluateExploreBadges({
  rank = 1,
  score = 0,
  correctCount = 0,
  totalQuestions = 0,
  solvedCount = 0,
  finishTimeMs = null,
  durationSec = 0,
  totalPlayers = 1,
}) {
  const badges = [];
  if (rank === 1 && score > 0 && (totalPlayers > 1 || correctCount === totalQuestions)) {
    badges.push("JUARA_EKSPLORASI");
  }
  if (totalQuestions > 0 && correctCount === totalQuestions) {
    badges.push("NILAI_SEMPURNA");
  }
  if (
    totalQuestions > 0 &&
    durationSec > 0 &&
    finishTimeMs !== null &&
    finishTimeMs <= durationSec * 1000 * 0.5 &&
    correctCount >= Math.ceil(totalQuestions * 0.6)
  ) {
    badges.push("PENJELAJAH_KILAT");
  }
  if (totalQuestions > 0 && solvedCount === totalQuestions) {
    badges.push("PENJELAJAH_TUNTAS");
  }
  return badges;
}

export const BADGE_LABELS = {
  JUARA_EKSPLORASI: "Juara Eksplorasi",
  NILAI_SEMPURNA: "Nilai Sempurna",
  PENJELAJAH_KILAT: "Penjelajah Kilat",
  PENJELAJAH_TUNTAS: "Penjelajah Tuntas",
};

// Mengakhiri sesi Eksplorasi, menghitung peringkat akhir & badges
export function endExploreSession(room, { now = Date.now() } = {}) {
  if (!room) {
    return { ok: false, code: "ROOM_NOT_FOUND", message: "Room tidak ditemukan." };
  }

  if (room.timerHandle) {
    clearTimeout(room.timerHandle);
    room.timerHandle = null;
  }
  if (room.worldTickHandle) {
    clearInterval(room.worldTickHandle);
    room.worldTickHandle = null;
  }
  if (room.botSimHandle) {
    clearInterval(room.botSimHandle);
    room.botSimHandle = null;
  }

  if (room.phase === EXPLORE_PHASES.ENDED && room.finalSummary) {
    return { ok: true, alreadyEnded: true, finalSummary: room.finalSummary };
  }

  room.phase = EXPLORE_PHASES.ENDED;
  room.endedAt = new Date(now);
  if (!room.startedAt) {
    room.startedAt = room.endedAt;
  }

  const totalQuestions = room.chests.length;
  const playersArr = Array.from(room.players.values());

  const sorted = [...playersArr].sort(
    (a, b) =>
      b.score - a.score ||
      b.correctCount - a.correctCount ||
      (a.finishTimeMs ?? Number.MAX_SAFE_INTEGER) -
        (b.finishTimeMs ?? Number.MAX_SAFE_INTEGER) ||
      a.nickname.localeCompare(b.nickname)
  );

  const fullLeaderboard = sorted.map((p, idx) => {
    const rank = idx + 1;
    const badges = evaluateExploreBadges({
      rank,
      score: p.score,
      correctCount: p.correctCount,
      totalQuestions,
      solvedCount: p.solvedCount,
      finishTimeMs: p.finishTimeMs,
      durationSec: room.durationSec,
      totalPlayers: sorted.length,
    });
    const primaryBadge = badges[0] ? BADGE_LABELS[badges[0]] || badges[0] : null;
    const accuracyPercent =
      totalQuestions > 0 ? Math.round((p.correctCount / totalQuestions) * 100) : 0;

    return {
      rank,
      playerId: p.playerId,
      studentId: p.studentId || null,
      nickname: p.nickname,
      colorPaletteId: p.colorPaletteId,
      score: p.score,
      correctCount: p.correctCount,
      wrongCount: p.wrongCount,
      unansweredCount: Math.max(0, totalQuestions - p.solvedCount),
      peekCount: p.peekCount,
      solvedCount: p.solvedCount,
      totalQuestions,
      finishTimeMs: p.finishTimeMs,
      accuracyPercent,
      badges,
      awardTitle: primaryBadge,
      attempts: Array.from(p.chestStates.values()).map((st) => ({
        chestId: st.chestId,
        anchorIndex: st.anchorIndex,
        questionId: st.questionId,
        wasPeeked: st.wasPeeked,
        selectedOption: st.selectedOption,
        isCorrect: st.isCorrect,
        pointsAwarded: st.pointsAwarded,
        answeredAt: st.answeredAt,
      })),
    };
  });

  const finalSummary = {
    pin: room.pin,
    mode: "EXPLORATION",
    isSolo: room.isSolo,
    quizTitle: room.quiz.title,
    totalQuestions,
    durationSec: room.durationSec,
    top3: fullLeaderboard.slice(0, 3),
    fullLeaderboard,
  };

  room.finalSummary = finalSummary;

  return {
    ok: true,
    alreadyEnded: false,
    finalSummary,
  };
}
