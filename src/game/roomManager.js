import crypto from "node:crypto";

// Alfabet PIN 4 huruf kapital (tanpa huruf ambigu I, O, L agar mudah dibaca di proyektor)
export const PIN_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ";
export const MAX_PLAYERS_PER_ROOM = 8;

const ROOM_IDLE_TTL_MS = 45 * 60 * 1000;
const ROOM_MAX_AGE_TTL_MS = 2 * 60 * 60 * 1000;
const ROOM_SWEEP_INTERVAL_MS = 5 * 60 * 1000;

// Daftar 8 Warna Primer karakter Redspin.png (badan atas)
export const PRIMARY_COLOR_HEXES = [
  "#AC3232", // Merah Marun
  "#3B6EF6", // Biru Laut
  "#22B573", // Hijau Zamrud
  "#F4C430", // Kuning Emas
  "#8B5CF6", // Ungu Violet
  "#F97316", // Oranye
  "#F06292", // Pink Coral
  "#2B2D42", // Hitam Slate
];

// Daftar 8 Warna Sekunder karakter Redspin.png (perut & kaki)
export const SECONDARY_COLOR_HEXES = [
  "#F3F1D8", // Krem Klasik
  "#F8FAFC", // Putih Salju
  "#BBF7D0", // Mint Muda
  "#BAE6FD", // Biru Langit
  "#FBCFE8", // Pink Pastel
  "#FEF08A", // Kuning Mentega
  "#DDD6FE", // Lavender Muda
  "#D6D3D1", // Abu Hangat
];

export const DEFAULT_COLOR_PALETTE_ID = "#AC3232|#F3F1D8";

const PRIMARY_SET = new Set(PRIMARY_COLOR_HEXES);
const SECONDARY_SET = new Set(SECONDARY_COLOR_HEXES);

// Memvalidasi dan menormalkan input kombinasi warna ("#PRIMER|#SEKUNDER" atau { primaryColor, secondaryColor })
export function parseColorPaletteInput(input) {
  let primaryRaw = "";
  let secondaryRaw = "";

  if (typeof input === "string" && input.includes("|")) {
    const [p, s] = input.split("|");
    primaryRaw = String(p || "").trim().toUpperCase();
    secondaryRaw = String(s || "").trim().toUpperCase();
  } else if (input && typeof input === "object") {
    primaryRaw = String(input.primaryColor || "").trim().toUpperCase();
    secondaryRaw = String(input.secondaryColor || "").trim().toUpperCase();
  }

  if (!PRIMARY_SET.has(primaryRaw) || !SECONDARY_SET.has(secondaryRaw)) {
    return null;
  }

  return {
    primaryColor: primaryRaw,
    secondaryColor: secondaryRaw,
    colorPaletteId: `${primaryRaw}|${secondaryRaw}`,
  };
}

// Mengecek apakah string/objek warna valid terhadap kombinasi 8x8
export function isValidColorPaletteId(input) {
  return parseColorPaletteInput(input) !== null;
}

// Penyimpanan seluruh room permainan aktif di RAM: Map<PIN, RoomState>
const rooms = new Map();
let externalPinChecker = null;
let roomSweeperHandle = null;

// Mendaftarkan pemeriksa PIN lintas mode (mis. exploreRooms) agar PIN tidak bertabrakan
export function setExternalPinChecker(fn) {
  externalPinChecker = typeof fn === "function" ? fn : null;
}

// Memperbarui timestamp aktivitas terakhir room untuk TTL sweeper
export function touchRoom(room) {
  if (room) {
    room.lastActivityAt = Date.now();
  }
}

// Menghasilkan nilai integer dalam rentang [min, max] untuk pengaturan durasi timer
function clampDuration(value, fallback, min = 10, max = 180) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.max(min, Math.min(max, Math.round(parsed)));
}

// Menghasilkan PIN 4 huruf kapital yang unik di antara seluruh room aktif
export function generateUniquePin(maxAttempts = 100) {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    let pin = "";
    for (let i = 0; i < 4; i += 1) {
      const idx = crypto.randomInt(0, PIN_ALPHABET.length);
      pin += PIN_ALPHABET[idx];
    }
    if (!rooms.has(pin) && !(externalPinChecker && externalPinChecker(pin))) {
      return pin;
    }
  }
  throw new Error("Gagal menghasilkan PIN lobby unik. Silakan coba lagi.");
}

// Membuat objek state kosong untuk satu ronde permainan
export function createEmptyRoundState() {
  return {
    decoys: new Map(), // key: playerId -> { rawText, normalizedText, submittedAt }
    displayOptions: [], // Maks 6 opsi: { optionId, label, text, normalizedText, isReal, authorIds }
    votes: new Map(), // key: playerId -> { optionId, responseTimeMs, votedAt }
    roundScoreSummary: null, // Hasil calculateRoundScores untuk fase reveal & simpan DB
    revealQueue: [], // Array optionId decoy berpemilih untuk looping reveal otomatis
    revealCursor: 0, // Indeks aktif decoy yang sedang dibuka
    revealSubStage: null, // CHOICE | VOTERS | VERDICT
  };
}

// Membuat objek data pemain baru di lobby lengkap dengan token reconnect
export function createPlayerRecord({ socketId, nickname, colorPaletteId, studentId = null }) {
  const parsedColor = parseColorPaletteInput(colorPaletteId);
  const cleanPalette = parsedColor
    ? parsedColor.colorPaletteId
    : DEFAULT_COLOR_PALETTE_ID;

  return {
    playerId: crypto.randomUUID(),
    sessionToken: crypto.randomBytes(24).toString("hex"),
    socketId: socketId || null,
    studentId: studentId || null,
    nickname: String(nickname || "").trim(),
    colorPaletteId: cleanPalette,
    isConnected: true,
    score: 0,
    stats: {
      correctCount: 0,
      wrongCount: 0,
      fooledOthersCount: 0,
      fooledByCount: 0,
      totalCorrectResponseMs: 0,
    },
  };
}

// Membuat RoomState baru di RAM untuk sesi permainan guru
export function createRoom({ hostSocketId, teacherId, quiz, settings = {} }) {
  if (!quiz || !Array.isArray(quiz.questions) || quiz.questions.length === 0) {
    throw new Error("Paket soal harus memiliki minimal 1 pertanyaan.");
  }

  const pin = generateUniquePin();
  const roomState = {
    pin,
    hostSocketId: hostSocketId || null,
    teacherId,
    quiz: {
      id: quiz.id,
      title: quiz.title,
      questions: quiz.questions.map((q, idx) => ({
        id: q.id,
        orderIndex: q.orderIndex ?? idx + 1,
        questionText: q.questionText,
        correctAnswer: q.correctAnswer,
        explanation: q.explanation || null,
      })),
    },
    settings: {
      timerEnabled: settings.timerEnabled !== false,
      writingDurationSec: clampDuration(settings.writingDurationSec, 45),
      votingDurationSec: clampDuration(settings.votingDurationSec, 30),
    },
    phase: "LOBBY",
    currentRoundIndex: 0,
    phaseStartedAt: null,
    phaseEndsAt: null,
    phaseTimerHandle: null,
    revealTimerHandle: null,
    revealGeneration: 0,
    startedAt: new Date(),
    lastActivityAt: Date.now(),
    endedAt: null,
    players: new Map(),
    currentRound: createEmptyRoundState(),
    completedRounds: [], // Snapshot hasil tiap ronde untuk batch-insert DB saat FINAL_PODIUM
    finalSummary: null,
    sessionSaved: false, // Penjaga idempoten agar sesi hanya disimpan 1 kali ke database
  };

  rooms.set(pin, roomState);
  return roomState;
}

// Mengambil room aktif berdasarkan PIN (case-insensitive)
export function getRoom(pin) {
  if (!pin) return null;
  return rooms.get(String(pin).trim().toUpperCase()) || null;
}

// Menghapus room dari RAM sekaligus membersihkan seluruh timer fase & reveal
export function deleteRoom(pin) {
  const cleanPin = String(pin || "").trim().toUpperCase();
  const room = rooms.get(cleanPin);
  if (!room) return false;

  if (room.phaseTimerHandle) {
    clearTimeout(room.phaseTimerHandle);
    room.phaseTimerHandle = null;
  }
  if (room.revealTimerHandle) {
    clearTimeout(room.revealTimerHandle);
    room.revealTimerHandle = null;
  }
  room.revealGeneration += 1;

  return rooms.delete(cleanPin);
}

// Mencari room berdasarkan socketId (baik milik Host maupun Client)
export function findRoomBySocketId(socketId) {
  if (!socketId) return null;

  for (const room of rooms.values()) {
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

// Menghitung jumlah room yang sedang aktif di memori
export function listActiveRoomsCount() {
  return rooms.size;
}

// Membersihkan seluruh room dan timer (berguna saat unit testing atau shutdown)
export function clearAllRooms() {
  for (const room of rooms.values()) {
    if (room.phaseTimerHandle) {
      clearTimeout(room.phaseTimerHandle);
      room.phaseTimerHandle = null;
    }
    if (room.revealTimerHandle) {
      clearTimeout(room.revealTimerHandle);
      room.revealTimerHandle = null;
    }
    room.revealGeneration += 1;
  }
  rooms.clear();
}

// Membersihkan room basi/idle secara berkala agar RAM 512MB tetap sehat
export function sweepStaleRooms(now = Date.now()) {
  let removed = 0;
  for (const [pin, room] of rooms.entries()) {
    const startedMs = room.startedAt ? room.startedAt.getTime() : now;
    const lastMs = room.lastActivityAt || startedMs;
    const isIdleState = room.phase === "LOBBY" || room.phase === "FINAL_PODIUM";
    const expiredIdle = isIdleState && now - lastMs > ROOM_IDLE_TTL_MS;
    const expiredMaxAge = now - startedMs > ROOM_MAX_AGE_TTL_MS;
    if (expiredIdle || expiredMaxAge) {
      deleteRoom(pin);
      removed += 1;
    }
  }
  return removed;
}

export function startRoomSweeper() {
  if (roomSweeperHandle) return;
  roomSweeperHandle = setInterval(() => {
    sweepStaleRooms();
  }, ROOM_SWEEP_INTERVAL_MS);
  if (typeof roomSweeperHandle.unref === "function") {
    roomSweeperHandle.unref();
  }
}

export function stopRoomSweeper() {
  if (roomSweeperHandle) {
    clearInterval(roomSweeperHandle);
    roomSweeperHandle = null;
  }
}
