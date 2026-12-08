import {
  buildDisplayOptions,
  matchesRealAnswer,
  normalizeAnswer,
  sanitizeOptionsForClient,
} from "./decoySelector.js";
import {
  PROFANITY_ERROR_MESSAGE,
  containsProfanitySync,
} from "./profanityFilter.js";
import {
  DEFAULT_COLOR_PALETTE_ID,
  MAX_PLAYERS_PER_ROOM,
  createEmptyRoundState,
  createPlayerRecord,
  parseColorPaletteInput,
} from "./roomManager.js";
import {
  calculateRoundScores,
  computeAwardsAndLeaderboard,
} from "./scoringEngine.js";

// Konstanta fase State Machine permainan CHRONICA
export const PHASES = {
  LOBBY: "LOBBY",
  WRITING_DECOY: "WRITING_DECOY",
  VOTING: "VOTING",
  REVEALING_DECOY: "REVEALING_DECOY",
  REVEALING_ANSWER: "REVEALING_ANSWER",
  ROUND_RECAP: "ROUND_RECAP",
  FINAL_PODIUM: "FINAL_PODIUM",
};

export const MIN_PLAYERS_TO_START = 2;
export const MAX_DECOY_LENGTH = 80;
export const MAX_NICKNAME_LENGTH = 24;
export const REVEAL_ANSWER_VERDICT_DURATION_MS = 60_000;

// Menghentikan timer fase (Writing/Voting) yang sedang aktif pada sebuah room
export function clearPhaseTimer(room) {
  if (room?.phaseTimerHandle) {
    clearTimeout(room.phaseTimerHandle);
    room.phaseTimerHandle = null;
  }
  if (room) {
    room.phaseEndsAt = null;
  }
}

// Menghentikan timer sekuens reveal otomatis dan membatalkan generasi timer lama
export function clearRevealTimer(room) {
  if (!room) return;
  if (room.revealTimerHandle) {
    clearTimeout(room.revealTimerHandle);
    room.revealTimerHandle = null;
  }
  room.revealGeneration = (room.revealGeneration || 0) + 1;
  room.revealAnswerEndsAt = null;
  room.revealAnswerRemainingMs = null;
  room.revealAnswerPaused = false;
  room.revealAnswerResumeFn = null;
}

// Menjadwalkan timer hitung mundur fase jika fitur Timer diaktifkan Host
export function schedulePhaseTimer(room, durationSec, onTimeout) {
  clearPhaseTimer(room);
  if (!room?.settings?.timerEnabled) {
    return null;
  }

  const durationMs = Math.max(1, Number(durationSec) || 30) * 1000;
  room.phaseEndsAt = room.phaseStartedAt + durationMs;

  if (typeof onTimeout === "function") {
    room.phaseTimerHandle = setTimeout(() => {
      room.phaseTimerHandle = null;
      onTimeout(room);
    }, durationMs);
    if (typeof room.phaseTimerHandle.unref === "function") {
      room.phaseTimerHandle.unref();
    }
  }

  return room.phaseEndsAt;
}

// Menghitung jumlah pemain yang saat ini terhubung ke room
function countConnectedPlayers(room) {
  let count = 0;
  for (const player of room.players.values()) {
    if (player.isConnected) count += 1;
  }
  return count;
}

// Menentukan syarat minimal jumlah submit/vote agar Host bisa menekan Next >
function getMinimumActionRequired(room) {
  const connected = countConnectedPlayers(room);
  return connected >= MIN_PLAYERS_TO_START ? MIN_PLAYERS_TO_START : Math.max(1, connected);
}

// Mengambil daftar pemain dan status kesiapan mulai untuk Lobby
export function getPlayersSnapshot(room) {
  const players = Array.from(room.players.values()).map((p) => ({
    playerId: p.playerId,
    nickname: p.nickname,
    colorPaletteId: p.colorPaletteId,
    isConnected: p.isConnected,
  }));

  const connectedCount = players.filter((p) => p.isConnected).length;
  return {
    players,
    connectedCount,
    canStart: connectedCount >= MIN_PLAYERS_TO_START,
  };
}

// Memasukkan siswa baru ke room pada fase LOBBY
export function joinPlayer(room, { socketId, nickname, colorPaletteId, studentId = null }) {
  if (!room) {
    return {
      ok: false,
      code: "ROOM_NOT_FOUND",
      message: "Lobby dengan PIN tersebut tidak ditemukan.",
    };
  }

  if (room.phase !== PHASES.LOBBY) {
    return {
      ok: false,
      code: "GAME_ALREADY_STARTED",
      message: "Permainan sudah dimulai. Tunggu sesi berikutnya untuk bergabung.",
    };
  }

  if (room.players.size >= MAX_PLAYERS_PER_ROOM) {
    return {
      ok: false,
      code: "ROOM_FULL",
      message: `Maaf, room sudah penuh (maksimal ${MAX_PLAYERS_PER_ROOM} pemain).`,
    };
  }

  const cleanName = String(nickname || "")
    .trim()
    .replace(/\s+/g, " ");

  if (!cleanName || cleanName.length > MAX_NICKNAME_LENGTH) {
    return {
      ok: false,
      code: "INVALID_NICKNAME",
      message: `Nama panggilan wajib diisi (maksimal ${MAX_NICKNAME_LENGTH} karakter).`,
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
        message: "Nama panggilan ini sudah dipakai di lobby. Pilih nama lain.",
      };
    }
  }

  const player = createPlayerRecord({
    socketId,
    nickname: cleanName,
    colorPaletteId,
    studentId,
  });
  room.players.set(player.playerId, player);

  return {
    ok: true,
    player,
    lobbySnapshot: getPlayersSnapshot(room),
  };
}

// Mengubah kombinasi warna primer & sekunder karakter pemain secara real-time di Lobby
export function updatePlayerColor(room, playerId, colorInput) {
  if (!room) {
    return { ok: false, code: "ROOM_NOT_FOUND", message: "Lobby tidak ditemukan." };
  }

  const player = room.players.get(playerId);
  if (!player) {
    return { ok: false, code: "PLAYER_NOT_FOUND", message: "Pemain tidak ditemukan." };
  }

  if (room.phase !== PHASES.LOBBY) {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "Warna karakter hanya dapat diubah saat berada di Lobby.",
    };
  }

  const parsed = parseColorPaletteInput(colorInput);
  if (!parsed) {
    return {
      ok: false,
      code: "INVALID_COLOR",
      message: "Kombinasi warna primer & sekunder tidak tersedia.",
    };
  }

  player.colorPaletteId = parsed.colorPaletteId;
  return {
    ok: true,
    playerId: player.playerId,
    colorPaletteId: parsed.colorPaletteId,
    primaryColor: parsed.primaryColor,
    secondaryColor: parsed.secondaryColor,
  };
}

// Menangani pemain yang terputus koneksinya tanpa memblokir jalannya game
export function disconnectPlayer(room, socketId) {
  if (!room || !socketId) return null;

  for (const [playerId, player] of room.players.entries()) {
    if (player.socketId === socketId) {
      if (room.phase === PHASES.LOBBY) {
        room.players.delete(playerId);
      } else {
        player.isConnected = false;
        player.socketId = null;
      }
      return {
        playerId,
        nickname: player.nickname,
        removedFromLobby: room.phase === PHASES.LOBBY,
        lobbySnapshot: getPlayersSnapshot(room),
      };
    }
  }
  return null;
}

// Memulihkan sesi pemain yang ter-refresh/reconnect berdasarkan sessionToken
export function reconnectPlayer(room, { sessionToken, socketId }) {
  if (!room) {
    return {
      ok: false,
      code: "ROOM_NOT_FOUND",
      message: "Lobby tidak ditemukan atau sudah berakhir.",
    };
  }

  if (!sessionToken) {
    return { ok: false, code: "INVALID_TOKEN", message: "Token sesi tidak valid." };
  }

  let matchedPlayer = null;
  for (const player of room.players.values()) {
    if (player.sessionToken === sessionToken) {
      matchedPlayer = player;
      break;
    }
  }

  if (!matchedPlayer) {
    return {
      ok: false,
      code: "SESSION_EXPIRED",
      message: "Sesi pemain tidak ditemukan di lobby ini.",
    };
  }

  matchedPlayer.isConnected = true;
  matchedPlayer.socketId = socketId || null;

  return {
    ok: true,
    player: matchedPlayer,
    lobbySnapshot: getPlayersSnapshot(room),
    phaseSnapshot: getPlayerPhaseSnapshot(room, matchedPlayer.playerId),
  };
}

// Mengambil objek pertanyaan aktif berdasarkan currentRoundIndex
function getCurrentQuestion(room) {
  return room.quiz.questions[room.currentRoundIndex] || null;
}

// Membangun payload transisi ke fase WRITING_DECOY untuk ronde aktif
function enterWritingPhase(room, onTimerExpire) {
  const question = getCurrentQuestion(room);
  if (!question) {
    throw new Error("Pertanyaan untuk ronde ini tidak ditemukan.");
  }

  room.phase = PHASES.WRITING_DECOY;
  room.currentRound = createEmptyRoundState();
  room.phaseStartedAt = Date.now();
  const phaseEndsAt = schedulePhaseTimer(
    room,
    room.settings.writingDurationSec,
    onTimerExpire
  );

  return {
    phase: room.phase,
    payload: {
      roundNumber: room.currentRoundIndex + 1,
      totalRounds: room.quiz.questions.length,
      questionText: question.questionText,
      phaseEndsAt,
      totalPlayers: countConnectedPlayers(room),
    },
  };
}

// Memulai permainan dari LOBBY ke ronde 1 (WRITING_DECOY)
export function startGame(room, { onTimerExpire } = {}) {
  if (!room) {
    return { ok: false, code: "ROOM_NOT_FOUND", message: "Lobby tidak ditemukan." };
  }

  if (room.phase !== PHASES.LOBBY) {
    return { ok: false, code: "INVALID_PHASE", message: "Permainan sudah berjalan." };
  }

  const connectedCount = countConnectedPlayers(room);
  if (connectedCount < MIN_PLAYERS_TO_START) {
    return {
      ok: false,
      code: "NOT_ENOUGH_PLAYERS",
      message: `Minimal ${MIN_PLAYERS_TO_START} pemain terhubung untuk memulai permainan.`,
    };
  }

  clearRevealTimer(room);
  room.currentRoundIndex = 0;
  room.startedAt = new Date();
  room.endedAt = null;
  room.completedRounds = [];
  room.finalSummary = null;

  const transition = enterWritingPhase(room, onTimerExpire);
  return { ok: true, ...transition };
}

// Menerima ketikan jawaban palsu siswa pada fase WRITING_DECOY
export function submitDecoy(room, playerId, rawText) {
  if (!room || room.phase !== PHASES.WRITING_DECOY) {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "Saat ini bukan fase menulis jawaban palsu.",
    };
  }

  const player = room.players.get(playerId);
  if (!player) {
    return { ok: false, code: "PLAYER_NOT_FOUND", message: "Pemain tidak ditemukan." };
  }

  if (room.currentRound.decoys.has(playerId)) {
    return {
      ok: false,
      code: "ALREADY_SUBMITTED",
      message: "Anda sudah mengirim jawaban palsu untuk ronde ini.",
    };
  }

  const cleanedText = String(rawText || "")
    .trim()
    .replace(/\s+/g, " ");

  if (!cleanedText || cleanedText.length > MAX_DECOY_LENGTH) {
    return {
      ok: false,
      code: "INVALID_LENGTH",
      message: `Jawaban palsu harus 1 sampai ${MAX_DECOY_LENGTH} karakter.`,
    };
  }

  if (containsProfanitySync(cleanedText)) {
    return {
      ok: false,
      code: "PROFANITY_DETECTED",
      message: PROFANITY_ERROR_MESSAGE,
    };
  }

  const question = getCurrentQuestion(room);
  if (matchesRealAnswer(cleanedText, question.correctAnswer)) {
    return {
      ok: false,
      code: "MATCHES_REAL_ANSWER",
      message: "Itu jawaban aslinya! Buat jawaban palsu lain.",
    };
  }

  room.currentRound.decoys.set(playerId, {
    playerId,
    rawText: cleanedText,
    normalizedText: normalizeAnswer(cleanedText),
    submittedAt: Date.now(),
  });

  const submittedCount = room.currentRound.decoys.size;
  const totalPlayers = Math.max(countConnectedPlayers(room), submittedCount);

  return {
    ok: true,
    progress: {
      submittedCount,
      totalPlayers,
      canHostAdvance: submittedCount >= getMinimumActionRequired(room),
    },
  };
}

// Menerima pilihan voting siswa pada fase VOTING (mencegah memilih decoy karangan sendiri)
export function submitVote(room, playerId, optionId) {
  if (!room || room.phase !== PHASES.VOTING) {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "Saat ini bukan fase memilih jawaban.",
    };
  }

  const player = room.players.get(playerId);
  if (!player) {
    return { ok: false, code: "PLAYER_NOT_FOUND", message: "Pemain tidak ditemukan." };
  }

  if (room.currentRound.votes.has(playerId)) {
    return {
      ok: false,
      code: "ALREADY_VOTED",
      message: "Anda sudah memilih jawaban pada ronde ini.",
    };
  }

  const chosenOption = room.currentRound.displayOptions.find(
    (opt) => opt.optionId === optionId
  );
  if (!chosenOption) {
    return {
      ok: false,
      code: "OPTION_NOT_FOUND",
      message: "Opsi jawaban tidak valid.",
    };
  }

  if (!chosenOption.isReal && chosenOption.authorIds.includes(playerId)) {
    return {
      ok: false,
      code: "CANNOT_VOTE_OWN_DECOY",
      message: "Anda tidak dapat memilih jawaban palsu karangan Anda sendiri.",
    };
  }

  const now = Date.now();
  const responseTimeMs = Math.max(0, now - (room.phaseStartedAt || now));

  room.currentRound.votes.set(playerId, {
    optionId,
    responseTimeMs,
    votedAt: now,
  });

  const submittedCount = room.currentRound.votes.size;
  const totalPlayers = Math.max(countConnectedPlayers(room), submittedCount);

  return {
    ok: true,
    progress: {
      submittedCount,
      totalPlayers,
      canHostAdvance: submittedCount >= getMinimumActionRequired(room),
    },
  };
}

// Membangun payload sub-tahap REVEALING_DECOY (CHOICE -> VOTERS -> VERDICT) secara aman anti-spoiler
function buildRevealDecoyTransition(room, optionId, stage = "VERDICT") {
  const summary = room.currentRound.roundScoreSummary;
  const outcome = summary.decoyOutcomes.find((d) => d.optionId === optionId);

  const mappedVictims = outcome.victimIds.map((pid) => {
    const p = room.players.get(pid);
    return {
      playerId: pid,
      nickname: p?.nickname || "Pemain",
      colorPaletteId: p?.colorPaletteId || DEFAULT_COLOR_PALETTE_ID,
    };
  });

  const mappedAuthors = outcome.authorIds.map((pid) => {
    const p = room.players.get(pid);
    return {
      playerId: pid,
      nickname: p?.nickname || "Pemain",
      colorPaletteId: p?.colorPaletteId || DEFAULT_COLOR_PALETTE_ID,
    };
  });

  const isChoiceOnly = stage === "CHOICE";
  const isVotersStage = stage === "VOTERS";
  const isVerdict = stage === "VERDICT";

  const visibleVictims = isChoiceOnly ? [] : mappedVictims;
  const visibleAuthors = isVerdict ? mappedAuthors : [];
  const visiblePoints = isVerdict ? outcome.pointsPerAuthor : 0;

  // Menghasilkan status personal layar HP sesuai sub-tahap agar tidak membocorkan vonis lebih awal
  function getPersonalOutcome(playerId) {
    if (isChoiceOnly) {
      return {
        status: "SUSPENSE",
        points: null,
        message: "Pilihan sedang diperiksa di layar utama...",
      };
    }
    if (isVotersStage) {
      const votedThisOption = outcome.victimIds.includes(playerId);
      return {
        status: votedThisOption ? "SUSPENSE_VOTED" : "SUSPENSE",
        points: null,
        message: votedThisOption
          ? "Pilihanmu sedang dibuka! Tahan napas..."
          : "Pilihan sedang diperiksa di layar utama...",
      };
    }

    if (outcome.victimIds.includes(playerId)) {
      return {
        status: "FOOLED",
        points: 0,
        message: "TERTIPU! Ini adalah karangan pemain lain (+0 Poin).",
      };
    }
    if (outcome.authorIds.includes(playerId)) {
      return {
        status: "DECEIVER",
        points: outcome.pointsPerAuthor,
        victimsCount: outcome.victimCount,
        message: `Mantap! Kamu berhasil menipu ${outcome.victimCount} pemain (+${outcome.pointsPerAuthor} Poin).`,
      };
    }
    return {
      status: "NEUTRAL",
      points: null,
      message: "Menunggu pembukaan jawaban berikutnya...",
    };
  }

  return {
    phase: PHASES.REVEALING_DECOY,
    stage,
    hostPayload: {
      stage,
      roundNumber: room.currentRoundIndex + 1,
      decoyText: outcome.text,
      label: outcome.label,
      decoyIndex: room.currentRound.revealCursor + 1,
      totalDecoys: room.currentRound.revealQueue.length,
      victims: visibleVictims,
      authors: visibleAuthors,
      pointsPerAuthor: visiblePoints,
      remainingDecoys:
        room.currentRound.revealQueue.length - (room.currentRound.revealCursor + 1),
    },
    getClientPayload: (playerId) => ({
      stage,
      roundNumber: room.currentRoundIndex + 1,
      decoyText: outcome.text,
      label: outcome.label,
      victims: visibleVictims,
      authors: visibleAuthors,
      pointsPerAuthor: visiblePoints,
      personalOutcome: getPersonalOutcome(playerId),
    }),
  };
}

// Membangun payload sub-tahap REVEALING_ANSWER dengan alur 3 langkah anti-spoiler (CHOICE -> VOTERS -> VERDICT)
function buildRevealAnswerTransition(room, stage = "VERDICT") {
  const question = getCurrentQuestion(room);
  const summary = room.currentRound.roundScoreSummary;
  const realOption = (room.currentRound.displayOptions || []).find(
    (opt) => opt.isReal
  );

  const isChoiceOnly = stage === "CHOICE";
  const isVotersStage = stage === "VOTERS";
  const isVerdict = stage === "VERDICT";

  const mappedWinners = summary.correctWinnerIds.map((pid) => {
    const p = room.players.get(pid);
    const voteRes = summary.voteResults.get(pid);
    return {
      playerId: pid,
      nickname: p?.nickname || "Pemain",
      colorPaletteId: p?.colorPaletteId || DEFAULT_COLOR_PALETTE_ID,
      pointsEarned: isVerdict ? voteRes?.pointsEarned || 0 : null,
      basePoints: isVerdict ? voteRes?.basePoints || 0 : null,
      speedBonus: isVerdict ? voteRes?.speedBonus || 0 : null,
    };
  });

  // Tahap CHOICE: belum tampilkan pemilih. Tahap VOTERS: tampilkan avatar & nama pemilih tanpa status/poin.
  const visibleVoters = isChoiceOnly
    ? []
    : mappedWinners.map(({ playerId, nickname, colorPaletteId }) => ({
        playerId,
        nickname,
        colorPaletteId,
      }));
  const visibleWinners = isVerdict ? mappedWinners : [];

  const nobodyChose =
    isVerdict && (room.currentRound.votes.size === 0 || mappedWinners.length === 0);

  // Menghasilkan status personal layar HP sesuai sub-tahap agar vonis benar/salah belum bocor sebelum VERDICT
  function getPersonalOutcome(playerId) {
    if (isChoiceOnly) {
      return {
        status: "SUSPENSE",
        pointsEarned: null,
        message: "Pilihan sedang diperiksa di layar utama...",
      };
    }

    if (isVotersStage) {
      const votedThisOption = summary.correctWinnerIds.includes(playerId);
      return {
        status: votedThisOption ? "SUSPENSE_VOTED" : "SUSPENSE",
        pointsEarned: null,
        message: votedThisOption
          ? "Pilihanmu sedang dibuka! Tahan napas..."
          : "Pilihan sedang diperiksa di layar utama...",
      };
    }

    const voteRes = summary.voteResults.get(playerId);
    if (voteRes?.isCorrect) {
      return {
        status: "CORRECT",
        pointsEarned: voteRes.pointsEarned,
        basePoints: voteRes.basePoints,
        speedBonus: voteRes.speedBonus,
        message: `Jawaban BENAR! +${voteRes.pointsEarned} Poin.`,
      };
    }
    if (voteRes) {
      return {
        status: "WRONG",
        pointsEarned: 0,
        basePoints: 0,
        speedBonus: 0,
        message: "Sayang sekali, jawabanmu belum tepat (+0 Poin).",
      };
    }
    return {
      status: "NO_ANSWER",
      pointsEarned: 0,
      basePoints: 0,
      speedBonus: 0,
      message: "Anda tidak sempat memilih di ronde ini (+0 Poin).",
    };
  }

  return {
    phase: PHASES.REVEALING_ANSWER,
    stage,
    hostPayload: {
      stage,
      roundNumber: room.currentRoundIndex + 1,
      label: realOption?.label || "",
      optionText: question.correctAnswer,
      // Anti-Spoiler: jangan kirim konfirmasi correctAnswer atau explanation sebelum VERDICT
      correctAnswer: isVerdict ? question.correctAnswer : null,
      explanation: isVerdict ? question.explanation : null,
      voters: visibleVoters,
      winners: visibleWinners,
      nobodyChose,
      noCorrectGuessers: isVerdict && mappedWinners.length === 0,
      revealEndsAt: isVerdict ? room.revealAnswerEndsAt || null : null,
      revealDurationMs: isVerdict
        ? room.revealAnswerRemainingMs || REVEAL_ANSWER_VERDICT_DURATION_MS
        : null,
      isPaused: isVerdict ? Boolean(room.revealAnswerPaused) : false,
    },
    getClientPayload: (playerId) => ({
      stage,
      roundNumber: room.currentRoundIndex + 1,
      label: realOption?.label || "",
      optionText: question.correctAnswer,
      correctAnswer: isVerdict ? question.correctAnswer : null,
      explanation: isVerdict ? question.explanation : null,
      voters: visibleVoters,
      winners: visibleWinners,
      nobodyChose,
      personalOutcome: getPersonalOutcome(playerId),
    }),
  };
}

// Helper publik untuk mengaktifkan sub-tahap reveal decoy tertentu pada sekuens otomatis
export function getRevealDecoyStageTransition(room, optionId, stage) {
  room.phase = PHASES.REVEALING_DECOY;
  room.currentRound.revealSubStage = stage;
  room.phaseStartedAt = Date.now();
  return buildRevealDecoyTransition(room, optionId, stage);
}

// Helper publik untuk mengaktifkan sub-tahap reveal jawaban asli (CHOICE / VOTERS / VERDICT)
export function getRevealAnswerStageTransition(room, stage) {
  room.phase = PHASES.REVEALING_ANSWER;
  room.currentRound.revealSubStage = stage;
  room.phaseStartedAt = Date.now();
  return buildRevealAnswerTransition(room, stage);
}

// Membangun ringkasan skor pribadi tiap pemain pada ronde berjalan untuk ROUND_RECAP
function buildRoundRecapTransition(room) {
  const summary = room.currentRound.roundScoreSummary;
  const leaderboard = Array.from(room.players.values())
    .map((p) => ({
      playerId: p.playerId,
      nickname: p.nickname,
      colorPaletteId: p.colorPaletteId,
      score: p.score,
      correctCount: p.stats.correctCount,
      fooledOthersCount: p.stats.fooledOthersCount,
    }))
    .sort((a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname))
    .map((entry, idx) => ({ ...entry, rank: idx + 1 }));

  function getPersonalSummary(playerId) {
    const rankInfo = leaderboard.find((item) => item.playerId === playerId);
    const voteRes = summary?.voteResults?.get(playerId);
    const decoyInfo = summary?.decoyPointsByAuthor?.get(playerId);
    const guessPoints = voteRes?.isCorrect ? voteRes.pointsEarned : 0;
    const foolPoints = decoyInfo?.points || 0;

    let fooledByNicknames = [];
    if (voteRes && !voteRes.isCorrect && voteRes.fooledByAuthorIds?.length) {
      fooledByNicknames = voteRes.fooledByAuthorIds.map(
        (aid) => room.players.get(aid)?.nickname || "Pemain"
      );
    }

    return {
      rank: rankInfo?.rank || leaderboard.length,
      totalScore: rankInfo?.score || 0,
      guessPoints,
      foolPoints,
      roundTotalPoints: guessPoints + foolPoints,
      fooledByNicknames,
    };
  }

  return {
    phase: PHASES.ROUND_RECAP,
    hostPayload: {
      roundNumber: room.currentRoundIndex + 1,
      totalRounds: room.quiz.questions.length,
      leaderboard,
    },
    getClientPayload: (playerId) => ({
      roundNumber: room.currentRoundIndex + 1,
      totalRounds: room.quiz.questions.length,
      leaderboard,
      personalSummary: getPersonalSummary(playerId),
    }),
  };
}

// Membangun payload akhir FINAL_PODIUM termasuk Best Lie & Penghargaan Spesial
function buildFinalPodiumTransition(room) {
  room.phase = PHASES.FINAL_PODIUM;
  room.currentRound.revealSubStage = null;
  room.phaseStartedAt = Date.now();
  room.endedAt = new Date();

  const finalSummary = computeAwardsAndLeaderboard(
    Array.from(room.players.values()),
    room.completedRounds
  );
  room.finalSummary = finalSummary;

  return {
    phase: PHASES.FINAL_PODIUM,
    hostPayload: finalSummary,
    getClientPayload: (playerId) => {
      const personalFinal =
        finalSummary.fullLeaderboard.find((p) => p.playerId === playerId) || null;
      const personalAwards = finalSummary.specialAwards.filter(
        (a) =>
          a.playerId === playerId ||
          (Array.isArray(a.authorIds) && a.authorIds.includes(playerId))
      );
      return {
        ...finalSummary,
        personalFinal,
        personalAwards,
      };
    },
  };
}

// Mengakhiri fase Reveal (otomatis atau lewat tombol Lewati Reveal) menuju ROUND_RECAP / FINAL_PODIUM
export function finishRevealToNextPhase(room) {
  if (!room) {
    return { ok: false, code: "ROOM_NOT_FOUND", message: "Lobby tidak ditemukan." };
  }

  if (
    room.phase !== PHASES.REVEALING_DECOY &&
    room.phase !== PHASES.REVEALING_ANSWER
  ) {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "Tidak sedang berada pada fase Reveal.",
    };
  }

  clearRevealTimer(room);
  room.currentRound.revealSubStage = null;

  const isLastQuestion =
    room.currentRoundIndex >= room.quiz.questions.length - 1;

  if (!isLastQuestion) {
    room.phase = PHASES.ROUND_RECAP;
    room.phaseStartedAt = Date.now();
    return {
      ok: true,
      ...buildRoundRecapTransition(room),
    };
  }

  return {
    ok: true,
    ...buildFinalPodiumTransition(room),
  };
}

// Mengaktifkan state countdown 60 detik saat masuk tahap Reveal Jawaban Benar & Pembahasan
export function startRevealAnswerTimerState(
  room,
  { durationMs = REVEAL_ANSWER_VERDICT_DURATION_MS, now = Date.now() } = {}
) {
  if (!room) return null;
  const safeDuration = Math.max(
    1000,
    Number(durationMs) || REVEAL_ANSWER_VERDICT_DURATION_MS
  );
  room.revealAnswerPaused = false;
  room.revealAnswerRemainingMs = safeDuration;
  room.revealAnswerEndsAt = now + safeDuration;
  return {
    isPaused: false,
    remainingMs: room.revealAnswerRemainingMs,
    revealEndsAt: room.revealAnswerEndsAt,
  };
}

// Tahan / Lanjutkan timer pada fase Reveal Jawaban Benar & Pembahasan (khusus Host)
export function toggleRevealAnswerPause(room, { now = Date.now() } = {}) {
  if (
    !room ||
    room.phase !== PHASES.REVEALING_ANSWER ||
    room.currentRound?.revealSubStage !== "VERDICT"
  ) {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message:
        "Kontrol Tahan Timer hanya tersedia saat menampilkan Jawaban Benar & Pembahasan.",
    };
  }

  if (!room.revealAnswerPaused) {
    if (room.revealTimerHandle) {
      clearTimeout(room.revealTimerHandle);
      room.revealTimerHandle = null;
    }
    room.revealGeneration = (room.revealGeneration || 0) + 1;

    const remainingMs = Math.max(
      1000,
      (room.revealAnswerEndsAt || now + REVEAL_ANSWER_VERDICT_DURATION_MS) - now
    );
    room.revealAnswerPaused = true;
    room.revealAnswerRemainingMs = remainingMs;
    room.revealAnswerEndsAt = null;

    return {
      ok: true,
      isPaused: true,
      remainingMs,
      revealEndsAt: null,
    };
  }

  const remainingMs = Math.max(
    1000,
    Number(room.revealAnswerRemainingMs) || REVEAL_ANSWER_VERDICT_DURATION_MS
  );
  room.revealAnswerPaused = false;
  room.revealAnswerRemainingMs = remainingMs;
  room.revealAnswerEndsAt = now + remainingMs;

  return {
    ok: true,
    isPaused: false,
    remainingMs,
    revealEndsAt: room.revealAnswerEndsAt,
  };
}

// Melompati sisa waktu Reveal secara manual oleh Host tanpa race condition
export function advanceAfterRevealAnswer(room) {
  if (
    !room ||
    (room.phase !== PHASES.REVEALING_ANSWER &&
      room.phase !== PHASES.REVEALING_DECOY)
  ) {
    return {
      ok: false,
      code: "INVALID_PHASE",
      message: "Tidak sedang berada pada tahap Reveal.",
    };
  }

  return finishRevealToNextPhase(room);
}

// Menggerakkan State Machine ke fase berikutnya (dipanggil oleh Host klik Next > atau Timer habis)
export function advancePhase(
  room,
  { isAutoTimer = false, onTimerExpire, rng = Math.random } = {}
) {
  if (!room) {
    return { ok: false, code: "ROOM_NOT_FOUND", message: "Lobby tidak ditemukan." };
  }

  // 1. Dari WRITING_DECOY -> VOTING
  if (room.phase === PHASES.WRITING_DECOY) {
    const submittedCount = room.currentRound.decoys.size;
    const minRequired = getMinimumActionRequired(room);

    if (!isAutoTimer && submittedCount < minRequired) {
      return {
        ok: false,
        code: "MIN_SUBMISSIONS_NOT_MET",
        message: `Minimal ${minRequired} pemain harus mengirim jawaban palsu sebelum lanjut.`,
      };
    }

    clearPhaseTimer(room);

    const question = getCurrentQuestion(room);
    const decoyEntries = Array.from(room.currentRound.decoys.values());
    const displayOptions = buildDisplayOptions(
      decoyEntries,
      question.correctAnswer,
      rng,
      room.players
    );

    const shownAuthorIds = new Set();
    for (const opt of displayOptions) {
      if (opt.isReal || !Array.isArray(opt.authorIds)) continue;
      for (const authorId of opt.authorIds) {
        shownAuthorIds.add(authorId);
      }
    }
    for (const authorId of shownAuthorIds) {
      const author = room.players.get(authorId);
      if (author) {
        author.shownCount = (author.shownCount || 0) + 1;
      }
    }

    room.currentRound.displayOptions = displayOptions;
    room.phase = PHASES.VOTING;
    room.phaseStartedAt = Date.now();
    const phaseEndsAt = schedulePhaseTimer(
      room,
      room.settings.votingDurationSec,
      onTimerExpire
    );

    const roundNumber = room.currentRoundIndex + 1;
    const totalPlayers = countConnectedPlayers(room);

    return {
      ok: true,
      phase: PHASES.VOTING,
      // Anti-Cheat: opsi untuk Host dan Client TIDAK pernah menyertakan isReal atau correctAnswer
      hostPayload: {
        roundNumber,
        totalRounds: room.quiz.questions.length,
        questionText: question.questionText,
        options: sanitizeOptionsForClient(displayOptions, null),
        phaseEndsAt,
        totalPlayers,
      },
      getClientPayload: (playerId) => ({
        roundNumber,
        totalRounds: room.quiz.questions.length,
        questionText: question.questionText,
        options: sanitizeOptionsForClient(displayOptions, playerId),
        phaseEndsAt,
        totalPlayers,
      }),
    };
  }

  // 2. Dari VOTING -> REVEALING_DECOY (jika ada decoy terpilih) atau REVEALING_ANSWER
  if (room.phase === PHASES.VOTING) {
    const voteCount = room.currentRound.votes.size;
    const minRequired = getMinimumActionRequired(room);

    if (!isAutoTimer && voteCount < minRequired) {
      return {
        ok: false,
        code: "MIN_VOTES_NOT_MET",
        message: `Minimal ${minRequired} pemain harus memilih jawaban sebelum lanjut.`,
      };
    }

    clearPhaseTimer(room);

    const summary = calculateRoundScores({
      displayOptions: room.currentRound.displayOptions,
      votes: room.currentRound.votes,
      timerEnabled: room.settings.timerEnabled,
      votingDurationSec: room.settings.votingDurationSec,
    });

    room.currentRound.roundScoreSummary = summary;
    room.currentRound.revealQueue = summary.revealQueue;
    room.currentRound.revealCursor = 0;

    // Terapkan skor & statistik ke setiap pemain dalam room
    for (const [playerId, voteRes] of summary.voteResults.entries()) {
      const player = room.players.get(playerId);
      if (!player) continue;

      if (voteRes.isCorrect) {
        player.score += voteRes.pointsEarned;
        player.stats.correctCount += 1;
        player.stats.totalCorrectResponseMs += voteRes.responseTimeMs;
      } else {
        player.stats.wrongCount += 1;
        player.stats.fooledByCount += 1;
      }
    }

    for (const [authorId, decoyReward] of summary.decoyPointsByAuthor.entries()) {
      const author = room.players.get(authorId);
      if (!author) continue;
      author.score += decoyReward.points;
      author.stats.fooledOthersCount += decoyReward.victimsCount;
    }

    // Simpan snapshot ronde untuk batch-insert analitik ke PostgreSQL & Best Lie
    const question = getCurrentQuestion(room);
    const selectedNormalized = new Set(
      room.currentRound.displayOptions
        .filter((o) => !o.isReal)
        .map((o) => o.normalizedText)
    );
    const victimsByNormalized = new Map();
    for (const outcome of summary.decoyOutcomes) {
      const opt = room.currentRound.displayOptions.find(
        (o) => o.optionId === outcome.optionId
      );
      if (opt) {
        victimsByNormalized.set(opt.normalizedText, outcome.victimCount);
      }
    }

    room.completedRounds.push({
      questionId: question.id,
      roundNumber: room.currentRoundIndex + 1,
      correctCount: summary.correctWinnerIds.length,
      fooledCount: summary.decoyOutcomes.reduce((acc, d) => acc + d.victimCount, 0),
      decoys: Array.from(room.currentRound.decoys.values()).map((d) => ({
        playerId: d.playerId,
        rawText: d.rawText,
        normalizedText: d.normalizedText,
        wasSelected: selectedNormalized.has(d.normalizedText),
        victimsCount: victimsByNormalized.get(d.normalizedText) || 0,
      })),
      votes: Array.from(summary.voteResults.entries()).map(([voterId, v]) => ({
        voterId,
        chosenText: v.chosenText,
        isCorrect: v.isCorrect,
        responseTimeMs: v.responseTimeMs,
        pointsEarned: v.pointsEarned,
      })),
    });

    if (summary.revealQueue.length > 0) {
      return {
        ok: true,
        ...getRevealDecoyStageTransition(room, summary.revealQueue[0], "VERDICT"),
      };
    }

    return {
      ok: true,
      ...getRevealAnswerStageTransition(room, "VERDICT"),
    };
  }

  // 3. Dari REVEALING_DECOY -> decoy berikutnya atau REVEALING_ANSWER (dipakai di unit test manual)
  if (room.phase === PHASES.REVEALING_DECOY) {
    const nextCursor = room.currentRound.revealCursor + 1;
    if (nextCursor < room.currentRound.revealQueue.length) {
      room.currentRound.revealCursor = nextCursor;
      const nextOptionId = room.currentRound.revealQueue[nextCursor];
      return {
        ok: true,
        ...getRevealDecoyStageTransition(room, nextOptionId, "VERDICT"),
      };
    }

    return {
      ok: true,
      ...getRevealAnswerStageTransition(room, "VERDICT"),
    };
  }

  // 4. Dari REVEALING_ANSWER -> ROUND_RECAP atau FINAL_PODIUM
  if (room.phase === PHASES.REVEALING_ANSWER) {
    return finishRevealToNextPhase(room);
  }

  // 5. Dari ROUND_RECAP -> WRITING_DECOY ronde berikutnya
  if (room.phase === PHASES.ROUND_RECAP) {
    room.currentRoundIndex += 1;
    const nextWriting = enterWritingPhase(room, onTimerExpire);
    return {
      ok: true,
      ...nextWriting,
    };
  }

  return {
    ok: false,
    code: "INVALID_PHASE",
    message: "Permainan sudah berada pada fase akhir.",
  };
}

// Mereset skor dan ronde di room yang sama agar dapat Main Lagi dari LOBBY
export function resetRoomForPlayAgain(room) {
  if (!room) {
    return { ok: false, code: "ROOM_NOT_FOUND", message: "Lobby tidak ditemukan." };
  }

  clearPhaseTimer(room);
  clearRevealTimer(room);

  // Hapus pemain yang sudah terputus, dan nol-kan statistik pemain yang masih terhubung
  for (const [playerId, player] of room.players.entries()) {
    if (!player.isConnected) {
      room.players.delete(playerId);
      continue;
    }
    player.score = 0;
    player.shownCount = 0;
    player.stats = {
      correctCount: 0,
      wrongCount: 0,
      fooledOthersCount: 0,
      fooledByCount: 0,
      totalCorrectResponseMs: 0,
    };
  }

  room.phase = PHASES.LOBBY;
  room.currentRoundIndex = 0;
  room.phaseStartedAt = null;
  room.endedAt = null;
  room.currentRound = createEmptyRoundState();
  room.completedRounds = [];
  room.finalSummary = null;
  room.sessionSaved = false;

  return {
    ok: true,
    phase: PHASES.LOBBY,
    lobbySnapshot: getPlayersSnapshot(room),
  };
}

// Membangun snapshot fase aktif untuk memulihkan layar HP pemain saat reconnect
export function getPlayerPhaseSnapshot(room, playerId) {
  const question = getCurrentQuestion(room);
  const connectedCount = countConnectedPlayers(room);

  if (room.phase === PHASES.LOBBY) {
    return {
      phase: PHASES.LOBBY,
      ...getPlayersSnapshot(room),
    };
  }

  if (room.phase === PHASES.WRITING_DECOY) {
    return {
      phase: PHASES.WRITING_DECOY,
      roundNumber: room.currentRoundIndex + 1,
      totalRounds: room.quiz.questions.length,
      questionText: question.questionText,
      phaseEndsAt: room.phaseEndsAt,
      hasSubmitted: room.currentRound.decoys.has(playerId),
      submittedCount: room.currentRound.decoys.size,
      totalPlayers: connectedCount,
    };
  }

  if (room.phase === PHASES.VOTING) {
    const existingVote = room.currentRound.votes.get(playerId);
    return {
      phase: PHASES.VOTING,
      roundNumber: room.currentRoundIndex + 1,
      totalRounds: room.quiz.questions.length,
      questionText: question.questionText,
      // Anti-Cheat: tetap sanitasi opsi saat reconnect
      options: sanitizeOptionsForClient(
        room.currentRound.displayOptions,
        playerId
      ),
      phaseEndsAt: room.phaseEndsAt,
      hasVoted: Boolean(existingVote),
      chosenOptionId: existingVote?.optionId || null,
      submittedCount: room.currentRound.votes.size,
      totalPlayers: connectedCount,
    };
  }

  if (room.phase === PHASES.REVEALING_DECOY) {
    const optionId =
      room.currentRound.revealQueue[room.currentRound.revealCursor];
    const subStage = room.currentRound.revealSubStage || "VERDICT";
    const transition = buildRevealDecoyTransition(room, optionId, subStage);
    return {
      phase: PHASES.REVEALING_DECOY,
      ...transition.getClientPayload(playerId),
    };
  }

  if (room.phase === PHASES.REVEALING_ANSWER) {
    const subStage = room.currentRound.revealSubStage || "VERDICT";
    const transition = buildRevealAnswerTransition(room, subStage);
    return {
      phase: PHASES.REVEALING_ANSWER,
      ...transition.getClientPayload(playerId),
    };
  }

  if (room.phase === PHASES.ROUND_RECAP) {
    const transition = buildRoundRecapTransition(room);
    return {
      phase: PHASES.ROUND_RECAP,
      ...transition.getClientPayload(playerId),
    };
  }

  if (room.phase === PHASES.FINAL_PODIUM && room.finalSummary) {
    const personalFinal =
      room.finalSummary.fullLeaderboard.find((p) => p.playerId === playerId) ||
      null;
    const personalAwards = room.finalSummary.specialAwards.filter(
      (a) =>
        a.playerId === playerId ||
        (Array.isArray(a.authorIds) && a.authorIds.includes(playerId))
    );
    return {
      phase: PHASES.FINAL_PODIUM,
      ...room.finalSummary,
      personalFinal,
      personalAwards,
    };
  }

  return { phase: room.phase };
}
