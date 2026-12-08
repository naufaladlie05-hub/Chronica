import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";

import {
  buildDisplayOptions,
  fisherYatesShuffle,
  matchesRealAnswer,
  normalizeAnswer,
  sanitizeOptionsForClient,
} from "../src/game/decoySelector.js";
import {
  BASE_CORRECT_POINTS,
  FOOL_PLAYER_POINTS,
  calculateRoundScores,
  computeAwardsAndLeaderboard,
} from "../src/game/scoringEngine.js";
import {
  DEFAULT_COLOR_PALETTE_ID,
  MAX_PLAYERS_PER_ROOM,
  PIN_ALPHABET,
  PRIMARY_COLOR_HEXES,
  ROOM_IDLE_TTL_MS,
  SECONDARY_COLOR_HEXES,
  clearAllRooms,
  createRoom,
  deleteRoom,
  getRoom,
  listActiveRoomsCount,
  parseColorPaletteInput,
  sweepStaleRooms,
} from "../src/game/roomManager.js";
import {
  PROFANITY_CACHE_TTL_MS,
  PROFANITY_ERROR_MESSAGE,
  containsProfanity,
  containsProfanitySync,
  getProfanityCacheStatus,
  normalizeForFilter,
  refreshBannedWordsCache,
  resetProfanityFilterCache,
  setBannedWordsCacheForTest,
  setBannedWordsLoaderForTest,
} from "../src/game/profanityFilter.js";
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
} from "../src/game/gameEngine.js";

// Generator angka acak deterministik (LCG sederhana) agar unit test selalu konsisten
function createSeededRng(seed = 42) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

// Helper untuk membuat daftar entri decoy tiruan dengan frekuensi tertentu
function makeDecoyEntries(rawText, count, prefix = "p") {
  const entries = [];
  for (let i = 0; i < count; i += 1) {
    entries.push({
      playerId: `${prefix}_${rawText}_${i}`,
      rawText,
      normalizedText: normalizeAnswer(rawText),
    });
  }
  return entries;
}

describe("Suite 1: decoySelector.js", () => {
  it("menormalkan spasi ganda dan huruf kapital serta menolak jawaban asli", () => {
    assert.equal(normalizeAnswer("  Sayuti   Melik "), "sayuti melik");
    assert.equal(matchesRealAnswer("  SAYUTI   melik  ", "Sayuti Melik"), true);
    assert.equal(matchesRealAnswer("Ahmad Soebardjo", "Sayuti Melik"), false);
  });

  it("menampilkan seluruh decoy jika kelompok unik <= 5 ditambah 1 jawaban asli", () => {
    const entries = [
      ...makeDecoyEntries("Soekarno", 2, "a"),
      ...makeDecoyEntries("  soekarno ", 1, "b"), // Harus ter-merge menjadi 1 kelompok (3 pembuat)
      ...makeDecoyEntries("Hatta", 1, "c"),
    ];
    const options = buildDisplayOptions(entries, "Sayuti Melik", createSeededRng(7));

    assert.equal(options.length, 3);
    assert.deepEqual(
      options.map((o) => o.label),
      ["A", "B", "C"]
    );
    const mergedSoekarno = options.find((o) => o.normalizedText === "soekarno");
    assert.equal(mergedSoekarno.authorIds.length, 3);
    const realOpt = options.find((o) => o.isReal);
    assert.equal(realOpt.text, "Sayuti Melik");
  });

  it("memilih Top-3 + 2 Random dari >5 kelompok decoy sesuai skenario PRD", () => {
    // Skenario PRD: Apel=7, Pisang=6, Nanas=5, Stroberi=5, Jeruk=3, Nangka=3, Sirsak=1, Belimbing=1
    const entries = [
      ...makeDecoyEntries("Apel", 7),
      ...makeDecoyEntries("Pisang", 6),
      ...makeDecoyEntries("Nanas", 5),
      ...makeDecoyEntries("Stroberi", 5),
      ...makeDecoyEntries("Jeruk", 3),
      ...makeDecoyEntries("Nangka", 3),
      ...makeDecoyEntries("Sirsak", 1),
      ...makeDecoyEntries("Belimbing", 1),
    ];

    // Uji beberapa seed acak untuk memastikan Top-2 & salah satu tie-3 selalu terpilih
    let sawNanas = false;
    let sawStroberi = false;
    for (let seed = 1; seed <= 20; seed += 1) {
      const options = buildDisplayOptions(entries, "Mangga", createSeededRng(seed));
      assert.equal(options.length, 6);
      assert.deepEqual(
        options.map((o) => o.label),
        ["A", "B", "C", "D", "E", "F"]
      );

      const texts = options.map((o) => o.text);
      assert.ok(texts.includes("Mangga"), "Jawaban asli harus selalu ada");
      assert.ok(texts.includes("Apel"), "Apel (7) wajib masuk Top-3");
      assert.ok(texts.includes("Pisang"), "Pisang (6) wajib masuk Top-3");
      assert.ok(
        texts.includes("Nanas") || texts.includes("Stroberi"),
        "Salah satu Nanas/Stroberi (5) wajib masuk Top-3"
      );
      if (texts.includes("Nanas")) sawNanas = true;
      if (texts.includes("Stroberi")) sawStroberi = true;
    }

    assert.ok(sawNanas && sawStroberi, "Tie-breaking Top-3 harus adil antara Nanas & Stroberi");
  });

  it("menyaring opsi client tanpa membocorkan isReal atau correctAnswer (Anti-Cheat)", () => {
    const entries = [
      { playerId: "p1", rawText: "Wikana", normalizedText: "wikana" },
      { playerId: "p2", rawText: "Chairul Saleh", normalizedText: "chairul saleh" },
    ];
    const displayOptions = buildDisplayOptions(entries, "Sayuti Melik", createSeededRng(3));
    const sanitizedForP1 = sanitizeOptionsForClient(displayOptions, "p1");

    for (const opt of sanitizedForP1) {
      assert.equal("isReal" in opt, false);
      assert.equal("correctAnswer" in opt, false);
      assert.equal("authorIds" in opt, false);
      if (opt.text === "Wikana") {
        assert.equal(opt.isOwnDecoy, true);
      } else {
        assert.equal(opt.isOwnDecoy, false);
      }
    }

    const original = [1, 2, 3];
    const shuffled = fisherYatesShuffle(original, createSeededRng(5));
    assert.deepEqual(original, [1, 2, 3]);
    assert.equal(shuffled.length, 3);
  });
});

describe("Suite 2: scoringEngine.js", () => {
  it("menghitung skor Timer ON sesuai sisa waktu dan poin menipu gabungan", () => {
    const displayOptions = [
      {
        optionId: "decoy_0",
        label: "A",
        text: "Soekarno",
        isReal: false,
        authorIds: ["p1", "p2"], // 2 pembuat menulis kata identik
      },
      {
        optionId: "real_answer",
        label: "B",
        text: "Sayuti Melik",
        isReal: true,
        authorIds: [],
      },
    ];

    const votes = new Map([
      ["p1", { optionId: "real_answer", responseTimeMs: 0 }], // sisa 100% -> 600 + 400 = 1000
      ["p2", { optionId: "real_answer", responseTimeMs: 15000 }], // sisa 50% -> 600 + 200 = 800
      ["p3", { optionId: "decoy_0", responseTimeMs: 5000 }], // tertipu -> +0
    ]);

    const res = calculateRoundScores({
      displayOptions,
      votes,
      timerEnabled: true,
      votingDurationSec: 30,
    });

    assert.equal(res.voteResults.get("p1").pointsEarned, BASE_CORRECT_POINTS + 400);
    assert.equal(res.voteResults.get("p2").pointsEarned, BASE_CORRECT_POINTS + 200);
    assert.equal(res.voteResults.get("p3").pointsEarned, 0);
    assert.equal(res.voteResults.get("p3").isCorrect, false);

    // Baik p1 maupun p2 sama-sama memperoleh +500 x 1 korban
    assert.equal(res.decoyPointsByAuthor.get("p1").points, FOOL_PLAYER_POINTS);
    assert.equal(res.decoyPointsByAuthor.get("p2").points, FOOL_PLAYER_POINTS);
    assert.deepEqual(res.revealQueue, ["decoy_0"]);
  });

  it("menghitung skor Timer OFF berdasarkan peringkat kecepatan (1000, 850, 700)", () => {
    const displayOptions = [
      { optionId: "real_answer", label: "A", text: "Budi Utomo", isReal: true, authorIds: [] },
    ];

    const votes3 = new Map([
      ["p2", { optionId: "real_answer", responseTimeMs: 4000 }],
      ["p1", { optionId: "real_answer", responseTimeMs: 1500 }],
      ["p3", { optionId: "real_answer", responseTimeMs: 9000 }],
    ]);

    const res3 = calculateRoundScores({
      displayOptions,
      votes: votes3,
      timerEnabled: false,
    });
    assert.equal(res3.voteResults.get("p1").pointsEarned, 1000);
    assert.equal(res3.voteResults.get("p2").pointsEarned, 850);
    assert.equal(res3.voteResults.get("p3").pointsEarned, 700);

    // Kasus 1 penjawab benar saat Timer OFF mendapat bonus maksimal (+400)
    const votes1 = new Map([
      ["p1", { optionId: "real_answer", responseTimeMs: 12000 }],
    ]);
    const res1 = calculateRoundScores({
      displayOptions,
      votes: votes1,
      timerEnabled: false,
    });
    assert.equal(res1.voteResults.get("p1").pointsEarned, 1000);
  });

  it("menentukan Top 3 Podium, Karangan Terbaik (Best Lie), dan 4 Penghargaan Spesial", () => {
    const players = [
      {
        playerId: "p1",
        nickname: "Anan",
        colorPaletteId: "#F06292|#F3F1D8",
        score: 2100,
        isConnected: true,
        stats: {
          correctCount: 1,
          wrongCount: 1,
          fooledOthersCount: 4, // Raja Tipu
          fooledByCount: 1,
          totalCorrectResponseMs: 5000,
        },
      },
      {
        playerId: "p2",
        nickname: "Naufal",
        colorPaletteId: "#3B6EF6|#BAE6FD",
        score: 1900,
        isConnected: true,
        stats: {
          correctCount: 2, // Detektif Sejati
          wrongCount: 0,
          fooledOthersCount: 1,
          fooledByCount: 0,
          totalCorrectResponseMs: 4000, // avg 2000ms (Si Kilat)
        },
      },
      {
        playerId: "p3",
        nickname: "Hamzah",
        colorPaletteId: "#22B573|#BBF7D0",
        score: 600,
        isConnected: true,
        stats: {
          correctCount: 0,
          wrongCount: 2,
          fooledOthersCount: 0,
          fooledByCount: 3, // Korban Hoaks
          totalCorrectResponseMs: 0,
        },
      },
    ];

    const completedRounds = [
      {
        roundNumber: 1,
        decoys: [
          {
            playerId: "p1",
            rawText: "Ahmad Soebardjo",
            normalizedText: "ahmad soebardjo",
            victimsCount: 3,
          },
          {
            playerId: "p2",
            rawText: "Wikana",
            normalizedText: "wikana",
            victimsCount: 1,
          },
        ],
      },
    ];

    const summary = computeAwardsAndLeaderboard(players, completedRounds);
    assert.equal(summary.top3.length, 3);
    assert.equal(summary.top3[0].nickname, "Anan");

    const byKey = new Map(summary.specialAwards.map((a) => [a.awardKey, a]));
    assert.equal(byKey.get("RAJA_TIPU").nickname, "Anan");
    assert.equal(byKey.get("KORBAN_HOAKS").nickname, "Hamzah");
    assert.equal(byKey.get("DETEKTIF_SEJATI").nickname, "Naufal");
    assert.equal(byKey.get("SI_KILAT").nickname, "Naufal");
    assert.equal(byKey.get("BEST_LIE").decoyText, "Ahmad Soebardjo");
    assert.equal(byKey.get("BEST_LIE").nickname, "Anan");
    assert.equal(byKey.get("BEST_LIE").victimsCount, 3);
  });
});

describe("Suite 3: roomManager.js & gameEngine.js", () => {
  afterEach(() => {
    clearAllRooms();
    resetProfanityFilterCache();
  });

  const sampleQuiz = {
    id: "quiz_1",
    title: "Sejarah Indonesia",
    questions: [
      {
        id: "q1",
        orderIndex: 1,
        questionText: "Pengetik teks proklamasi?",
        correctAnswer: "Sayuti Melik",
        explanation: "Diketik pada 17 Agustus 1945.",
      },
      {
        id: "q2",
        orderIndex: 2,
        questionText: "Organisasi modern 20 Mei 1908?",
        correctAnswer: "Budi Utomo",
        explanation: "Hari Kebangkitan Nasional.",
      },
    ],
  };

  it("menghasilkan PIN 4 huruf tanpa I, O, L dan memvalidasi warna dual-color 8x8", () => {
    assert.equal(PRIMARY_COLOR_HEXES.length, 8);
    assert.equal(SECONDARY_COLOR_HEXES.length, 8);
    assert.equal(parseColorPaletteInput("#123456|#FFFFFF"), null);

    const room = createRoom({
      hostSocketId: "host_1",
      teacherId: "t1",
      quiz: sampleQuiz,
      settings: { timerEnabled: false },
    });

    assert.equal(room.pin.length, 4);
    for (const ch of room.pin) {
      assert.ok(PIN_ALPHABET.includes(ch));
      assert.ok(!["I", "O", "L"].includes(ch));
    }
    assert.equal(getRoom(room.pin), room);

    const j1 = joinPlayer(room, {
      socketId: "s1",
      nickname: "Rani",
      colorPaletteId: "#F06292|#F3F1D8",
    });
    assert.equal(j1.ok, true);
    assert.equal(j1.player.colorPaletteId, "#F06292|#F3F1D8");
    assert.equal(j1.lobbySnapshot.canStart, false);

    const tooEarly = startGame(room);
    assert.equal(tooEarly.ok, false);
    assert.equal(tooEarly.code, "NOT_ENOUGH_PLAYERS");

    const j2 = joinPlayer(room, {
      socketId: "s2",
      nickname: "Budi",
      colorPaletteId: "#3B6EF6|#BAE6FD",
    });
    assert.equal(j2.ok, true);
    assert.equal(j2.lobbySnapshot.canStart, true);

    const invalidColor = updatePlayerColor(room, j1.player.playerId, "#INVALID|#000000");
    assert.equal(invalidColor.ok, false);
    assert.equal(invalidColor.code, "INVALID_COLOR");

    const colorUp = updatePlayerColor(room, j1.player.playerId, {
      primaryColor: "#F4C430",
      secondaryColor: "#FEF08A",
    });
    assert.equal(colorUp.ok, true);
    assert.equal(room.players.get(j1.player.playerId).colorPaletteId, "#F4C430|#FEF08A");

    deleteRoom(room.pin);
    assert.equal(getRoom(room.pin), null);
  });

  it("menjalankan alur penuh 2 ronde, sub-tahap reveal anti-spoiler, skip reveal, & Best Lie", () => {
    const rng = createSeededRng(10);
    const room = createRoom({
      hostSocketId: "host_1",
      teacherId: "t1",
      quiz: sampleQuiz,
      settings: { timerEnabled: false },
    });

    const p1 = joinPlayer(room, { socketId: "s1", nickname: "Andi", colorPaletteId: "#F06292|#F3F1D8" }).player;
    const p2 = joinPlayer(room, { socketId: "s2", nickname: "Bela", colorPaletteId: "#3B6EF6|#BAE6FD" }).player;
    const p3 = joinPlayer(room, { socketId: "s3", nickname: "Caca", colorPaletteId: DEFAULT_COLOR_PALETTE_ID }).player;

    // Mulai Ronde 1
    const started = startGame(room);
    assert.equal(started.ok, true);
    assert.equal(room.phase, PHASES.WRITING_DECOY);

    // Validasi tolak jika mengetik jawaban asli
    const realAttempt = submitDecoy(room, p1.playerId, "  SAYUTI   melik ");
    assert.equal(realAttempt.ok, false);
    assert.equal(realAttempt.code, "MATCHES_REAL_ANSWER");

    // Submit 1 decoy saja -> Host belum boleh Next (min 2)
    assert.equal(submitDecoy(room, p1.playerId, "Wikana").ok, true);
    assert.equal(advancePhase(room, { rng }).code, "MIN_SUBMISSIONS_NOT_MET");

    assert.equal(submitDecoy(room, p2.playerId, "Latief Hendraningrat").ok, true);
    assert.equal(submitDecoy(room, p3.playerId, "Sukarni").ok, true);

    // Transisi ke VOTING Ronde 1
    const voting1 = advancePhase(room, { rng });
    assert.equal(voting1.ok, true);
    assert.equal(room.phase, PHASES.VOTING);

    // Anti-Cheat: opsi voting tidak boleh mengandung isReal atau correctAnswer
    const p1VotingPayload = voting1.getClientPayload(p1.playerId);
    for (const opt of p1VotingPayload.options) {
      assert.equal("isReal" in opt, false);
      assert.equal("correctAnswer" in opt, false);
    }

    // Uji self-vote ditolak
    const p1OwnOpt = p1VotingPayload.options.find((o) => o.isOwnDecoy);
    assert.ok(p1OwnOpt);
    const selfVoteRes = submitVote(room, p1.playerId, p1OwnOpt.optionId);
    assert.equal(selfVoteRes.ok, false);
    assert.equal(selfVoteRes.code, "CANNOT_VOTE_OWN_DECOY");

    // p1 menebak benar, p2 tertipu decoy p1, p3 menebak benar
    const realOpt = room.currentRound.displayOptions.find((o) => o.isReal);
    assert.equal(submitVote(room, p1.playerId, realOpt.optionId).ok, true);
    assert.equal(submitVote(room, p2.playerId, p1OwnOpt.optionId).ok, true);
    assert.equal(submitVote(room, p3.playerId, realOpt.optionId).ok, true);

    // Uji disconnect & reconnect di tengah fase VOTING (tidak memblokir & tidak bocor isReal)
    const dc = disconnectPlayer(room, "s3");
    assert.equal(dc.removedFromLobby, false);
    assert.equal(p3.isConnected, false);

    const rc = reconnectPlayer(room, { sessionToken: p3.sessionToken, socketId: "s3_new" });
    assert.equal(rc.ok, true);
    assert.equal(p3.isConnected, true);
    assert.equal(p3.socketId, "s3_new");
    assert.equal(rc.phaseSnapshot.phase, PHASES.VOTING);
    for (const opt of rc.phaseSnapshot.options) {
      assert.equal("isReal" in opt, false);
    }

    // Transisi ke REVEALING_DECOY + uji sub-tahap CHOICE, VOTERS, VERDICT (Anti-Spoiler)
    const revDecoy = advancePhase(room, { rng });
    assert.equal(revDecoy.ok, true);
    assert.equal(revDecoy.phase, PHASES.REVEALING_DECOY);
    const decoyOptionId = room.currentRound.revealQueue[0];

    const choiceStage = getRevealDecoyStageTransition(room, decoyOptionId, "CHOICE");
    assert.equal(choiceStage.hostPayload.victims.length, 0);
    assert.equal(choiceStage.hostPayload.authors.length, 0);
    assert.equal(choiceStage.getClientPayload(p2.playerId).personalOutcome.status, "SUSPENSE");

    const votersStage = getRevealDecoyStageTransition(room, decoyOptionId, "VOTERS");
    assert.equal(votersStage.hostPayload.victims.length, 1);
    assert.equal(votersStage.hostPayload.authors.length, 0);
    assert.equal(votersStage.getClientPayload(p2.playerId).personalOutcome.status, "SUSPENSE_VOTED");

    const verdictStage = getRevealDecoyStageTransition(room, decoyOptionId, "VERDICT");
    assert.equal(verdictStage.hostPayload.authors.length, 1);
    assert.equal(verdictStage.getClientPayload(p2.playerId).personalOutcome.status, "FOOLED");
    assert.equal(verdictStage.getClientPayload(p1.playerId).personalOutcome.status, "DECEIVER");
    assert.equal(verdictStage.getClientPayload(p3.playerId).personalOutcome.status, "NEUTRAL");

    // Uji sub-tahap CHOICE -> VOTERS -> VERDICT anti-spoiler untuk Jawaban Asli
    const ansChoice = getRevealAnswerStageTransition(room, "CHOICE");
    assert.equal(ansChoice.hostPayload.correctAnswer, null);
    assert.equal(ansChoice.hostPayload.voters.length, 0);
    assert.equal(ansChoice.getClientPayload(p1.playerId).correctAnswer, null);
    assert.equal(ansChoice.getClientPayload(p1.playerId).personalOutcome.status, "SUSPENSE");

    const ansVoters = getRevealAnswerStageTransition(room, "VOTERS");
    assert.equal(ansVoters.hostPayload.correctAnswer, null);
    assert.equal(ansVoters.hostPayload.voters.length, 2);
    assert.equal(ansVoters.hostPayload.winners.length, 0);
    assert.equal(ansVoters.getClientPayload(p1.playerId).personalOutcome.status, "SUSPENSE_VOTED");
    assert.equal(ansVoters.getClientPayload(p2.playerId).personalOutcome.status, "SUSPENSE");

    const revAnswer1 = getRevealAnswerStageTransition(room, "VERDICT");
    assert.equal(revAnswer1.phase, PHASES.REVEALING_ANSWER);
    assert.equal(revAnswer1.hostPayload.correctAnswer, "Sayuti Melik");
    assert.equal(revAnswer1.getClientPayload(p1.playerId).personalOutcome.status, "CORRECT");
    assert.equal(revAnswer1.getClientPayload(p2.playerId).personalOutcome.status, "WRONG");

    // Transisi ke ROUND_RECAP Ronde 1 via finishRevealToNextPhase
    const recap1 = finishRevealToNextPhase(room);
    assert.equal(recap1.ok, true);
    assert.equal(recap1.phase, PHASES.ROUND_RECAP);
    assert.ok(p1.score > 1000);

    // Lanjut ke Ronde 2 (WRITING_DECOY)
    const round2 = advancePhase(room, { rng });
    assert.equal(round2.ok, true);
    assert.equal(round2.phase, PHASES.WRITING_DECOY);
    assert.equal(round2.payload.roundNumber, 2);

    assert.equal(submitDecoy(room, p1.playerId, "Sarekat Islam").ok, true);
    assert.equal(submitDecoy(room, p2.playerId, "Indische Partij").ok, true);
    assert.equal(advancePhase(room, { rng }).phase, PHASES.VOTING);

    // Semua memilih jawaban asli -> tidak ada decoy berpemilih, langsung loncat ke REVEALING_ANSWER
    const realOpt2 = room.currentRound.displayOptions.find((o) => o.isReal);
    assert.equal(submitVote(room, p1.playerId, realOpt2.optionId).ok, true);
    assert.equal(submitVote(room, p2.playerId, realOpt2.optionId).ok, true);

    const revAnswer2 = advancePhase(room, { rng });
    assert.equal(revAnswer2.ok, true);
    assert.equal(revAnswer2.phase, PHASES.REVEALING_ANSWER);

    // Soal terakhir -> langsung menuju FINAL_PODIUM (melewati ROUND_RECAP) + Best Lie terisi
    const podium = advancePhase(room, { rng });
    assert.equal(podium.ok, true);
    assert.equal(podium.phase, PHASES.FINAL_PODIUM);
    assert.equal(room.completedRounds.length, 2);
    assert.ok(podium.hostPayload.top3.length >= 2);
    assert.equal(podium.hostPayload.bestLie.decoyText, "Wikana");
    assert.ok(podium.getClientPayload(p1.playerId).personalFinal.score > 0);

    // Main Lagi -> kembali ke LOBBY dan seluruh skor kembali 0
    const reset = resetRoomForPlayAgain(room);
    assert.equal(reset.ok, true);
    assert.equal(room.phase, PHASES.LOBBY);
    assert.equal(p1.score, 0);
    assert.equal(room.completedRounds.length, 0);
  });

  it("mendukung countdown 60 detik, tahan/lanjut timer guru, dan lanjut manual anti race condition", () => {
    assert.equal(REVEAL_ANSWER_VERDICT_DURATION_MS, 60_000);

    const rng = createSeededRng(77);
    const room = createRoom({
      hostSocketId: "host_rev",
      teacherId: "t_rev",
      quiz: {
        id: "quiz_rev",
        title: "Uji Kontrol Reveal Guru",
        questions: [
          {
            id: "q1",
            questionText: "Ibu kota Jawa Barat?",
            correctAnswer: "Bandung",
            explanation: "Bandung adalah ibu kota provinsi Jawa Barat.",
          },
          {
            id: "q2",
            questionText: "Planet terbesar?",
            correctAnswer: "Jupiter",
            explanation: "Jupiter adalah planet terbesar di tata surya.",
          },
        ],
      },
      settings: { timerEnabled: true, writingDurationSec: 45, votingDurationSec: 30 },
    });

    const p1 = joinPlayer(room, { socketId: "s1", nickname: "Ayu" }).player;
    const p2 = joinPlayer(room, { socketId: "s2", nickname: "Budi" }).player;

    startGame(room);
    submitDecoy(room, p1.playerId, "Bogor");
    submitDecoy(room, p2.playerId, "Cimahi");
    advancePhase(room, { rng }); // -> VOTING

    const realOpt = room.currentRound.displayOptions.find((o) => o.isReal);
    submitVote(room, p1.playerId, realOpt.optionId);
    submitVote(room, p2.playerId, realOpt.optionId);
    advancePhase(room, { rng }); // -> REVEALING_ANSWER (karena semua pilih jawaban asli)

    startRevealAnswerTimerState(room, { now: 1_000_000 });
    const verdictTx = getRevealAnswerStageTransition(room, "VERDICT");
    assert.equal(verdictTx.hostPayload.revealDurationMs, 60_000);
    assert.equal(verdictTx.hostPayload.revealEndsAt, 1_060_000);
    assert.equal(verdictTx.hostPayload.isPaused, false);

    // Pause setelah 20 detik berjalan -> sisa 40 detik (40.000 ms)
    const genBeforePause = room.revealGeneration || 0;
    const paused = toggleRevealAnswerPause(room, { now: 1_020_000 });
    assert.equal(paused.ok, true);
    assert.equal(paused.isPaused, true);
    assert.equal(paused.remainingMs, 40_000);
    assert.equal(paused.revealEndsAt, null);
    assert.equal(room.revealGeneration, genBeforePause + 1);

    // Resume setelah dijelaskan 50 detik -> jalan ulang 40 detik dari waktu resume
    const resumed = toggleRevealAnswerPause(room, { now: 1_070_000 });
    assert.equal(resumed.ok, true);
    assert.equal(resumed.isPaused, false);
    assert.equal(resumed.remainingMs, 40_000);
    assert.equal(resumed.revealEndsAt, 1_110_000);

    // Guru klik Lanjut -> langsung pindah ke ROUND_RECAP tanpa menunggu timer habis
    const nextTx = advanceAfterRevealAnswer(room);
    assert.equal(nextTx.ok, true);
    assert.equal(nextTx.phase, PHASES.ROUND_RECAP);

    // Panggilan kedua bersamaan (misal race condition timer vs klik manual) harus ditolak aman
    const duplicateTx = advanceAfterRevealAnswer(room);
    assert.equal(duplicateTx.ok, false);
    assert.equal(duplicateTx.code, "INVALID_PHASE");

    clearRevealTimer(room);
  });

  it("membatasi maksimal 12 pemain per room Mode Tipu-Tipu", () => {
    assert.equal(MAX_PLAYERS_PER_ROOM, 12);
    const room = createRoom({
      hostSocketId: "h_cap",
      teacherId: "t_cap",
      quiz: {
        id: "q_cap",
        title: "Uji Kapasitas Room",
        questions: [
          {
            id: "qc1",
            questionText: "Q1?",
            correctAnswer: "A1",
          },
        ],
      },
    });

    for (let i = 1; i <= MAX_PLAYERS_PER_ROOM; i += 1) {
      const res = joinPlayer(room, { socketId: `s_${i}`, nickname: `Siswa ${i}` });
      assert.equal(res.ok, true);
      assert.equal(res.player.shownCount, 0);
    }

    const extra = joinPlayer(room, { socketId: "s_13", nickname: "Siswa 13" });
    assert.equal(extra.ok, false);
    assert.equal(extra.code, "ROOM_FULL");
  });

  it("membersihkan room Mode Tipu-Tipu yang idle > 30 menit di semua fase", () => {
    assert.equal(ROOM_IDLE_TTL_MS, 30 * 60 * 1000);

    const baseTime = 1_000_000_000;
    const quiz = {
      id: "q_ttl",
      title: "Uji Idle TTL",
      questions: [{ id: "qt1", questionText: "Q1?", correctAnswer: "A1" }],
    };

    const activeRoom = createRoom({ hostSocketId: "h_act", teacherId: "t1", quiz });
    activeRoom.startedAt = new Date(baseTime);
    activeRoom.lastActivityAt = baseTime + 15 * 60 * 1000;

    const idleLobbyRoom = createRoom({ hostSocketId: "h_lob", teacherId: "t2", quiz });
    idleLobbyRoom.startedAt = new Date(baseTime);
    idleLobbyRoom.lastActivityAt = baseTime;

    const idlePlayingRoom = createRoom({ hostSocketId: "h_ply", teacherId: "t3", quiz });
    idlePlayingRoom.phase = PHASES.WRITING_DECOY;
    idlePlayingRoom.startedAt = new Date(baseTime);
    idlePlayingRoom.lastActivityAt = baseTime;

    const removed = sweepStaleRooms(baseTime + 31 * 60 * 1000);
    assert.equal(removed, 2);
    assert.equal(getRoom(activeRoom.pin), activeRoom);
    assert.equal(getRoom(idleLobbyRoom.pin), null);
    assert.equal(getRoom(idlePlayingRoom.pin), null);
    assert.equal(listActiveRoomsCount(), 1);
  });
});

describe("Suite 4: 3 Populer + 2 Fair Random Rotation", () => {
  afterEach(() => {
    clearAllRooms();
    resetProfanityFilterCache();
  });

  it("mendahulukan minShownCount terendah pada tie-breaker Top-3 dan slot 4-5 Fair Random", () => {
    // 1 jawaban populer (count=3), 1 jawaban populer kedua (count=2), dan 6 jawaban unik (count=1)
    const entries = [
      { playerId: "p1", rawText: "Populer A", normalizedText: "populer a" },
      { playerId: "p2", rawText: "Populer A", normalizedText: "populer a" },
      { playerId: "p3", rawText: "Populer A", normalizedText: "populer a" },
      { playerId: "p4", rawText: "Populer B", normalizedText: "populer b" },
      { playerId: "p5", rawText: "Populer B", normalizedText: "populer b" },
      // Grup count=1 dengan berbagai shownCount; p6 pernah 3x tapi merged dgn p12 (0x) -> minShownCount=0
      { playerId: "p6", rawText: "Merged Fair", normalizedText: "merged fair" },
      { playerId: "p12", rawText: "Merged Fair", normalizedText: "merged fair" },
      { playerId: "p7", rawText: "Baru Nol A", normalizedText: "baru nol a" },
      { playerId: "p8", rawText: "Baru Nol B", normalizedText: "baru nol b" },
      { playerId: "p9", rawText: "Sudah Dua", normalizedText: "sudah dua" },
      { playerId: "p10", rawText: "Sudah Tiga", normalizedText: "sudah tiga" },
      { playerId: "p11", rawText: "Sudah Satu", normalizedText: "sudah satu" },
    ];

    // Buat kondisi: p6+p12 adalah grup count=2 (minShownCount=0), tambah satu lagi count=2
    // Agar teruji:
    // - Top-3 Populer: Populer A (3), Populer B (2), dan pilih 1 dari dua grup count=2 berdasarkan minShownCount terendah
    // - Slot 4-5 Fair Random: dari sisa grup count=1, harus prioritaskan minShownCount=0 sebelum 1/2/3
    const entriesWithTie = [
      ...entries.filter((e) => e.normalizedText !== "merged fair"),
      { playerId: "p6", rawText: "Tie Populer Lama", normalizedText: "tie populer lama" },
      { playerId: "p12", rawText: "Tie Populer Lama", normalizedText: "tie populer lama" },
      { playerId: "p13", rawText: "Tie Populer Baru", normalizedText: "tie populer baru" },
      { playerId: "p14", rawText: "Tie Populer Baru", normalizedText: "tie populer baru" },
      { playerId: "p15", rawText: "Unik Nol C", normalizedText: "unik nol c" },
    ];

    const playerShownCounts = new Map([
      ["p1", { shownCount: 2 }],
      ["p2", { shownCount: 2 }],
      ["p3", { shownCount: 2 }],
      ["p4", { shownCount: 1 }],
      ["p5", { shownCount: 1 }],
      ["p6", { shownCount: 3 }],
      ["p12", { shownCount: 2 }], // minShownCount grup Tie Populer Lama = 2
      ["p13", { shownCount: 4 }],
      ["p14", { shownCount: 0 }], // minShownCount grup Tie Populer Baru = 0 -> wajib menang tie Top-3!
      ["p7", { shownCount: 0 }],
      ["p8", { shownCount: 0 }],
      ["p9", { shownCount: 2 }],
      ["p10", { shownCount: 3 }],
      ["p11", { shownCount: 1 }],
      ["p15", { shownCount: 0 }],
    ]);

    for (let seed = 1; seed <= 10; seed += 1) {
      const options = buildDisplayOptions(
        entriesWithTie,
        "Jawaban Asli",
        createSeededRng(seed),
        playerShownCounts
      );
      const texts = options.map((o) => o.text);
      assert.equal(options.length, 6);
      assert.ok(texts.includes("Populer A"));
      assert.ok(texts.includes("Populer B"));
      assert.ok(
        texts.includes("Tie Populer Baru"),
        "Grup seri count=2 dengan minShownCount=0 harus menang tie-breaker Top-3"
      );
      assert.ok(!texts.includes("Sudah Dua"), "Pemain shownCount=2 tidak boleh mengalahkan yang masih 0");
      assert.ok(!texts.includes("Sudah Tiga"), "Pemain shownCount=3 tidak boleh mengalahkan yang masih 0");
      assert.ok(!texts.includes("Sudah Satu"), "Pemain shownCount=1 tidak boleh mengalahkan yang masih 0");
    }
  });

  it("menaikkan shownCount hanya untuk authorIds decoy tampil di gameEngine & mereset saat play_again", () => {
    const rng = createSeededRng(2026);
    const room = createRoom({
      hostSocketId: "h_rot",
      teacherId: "t_rot",
      quiz: {
        id: "q_rot",
        title: "Rotasi Adil 10 Pemain",
        questions: [
          { id: "qr1", orderIndex: 1, questionText: "Soal 1?", correctAnswer: "Benar 1" },
          { id: "qr2", orderIndex: 2, questionText: "Soal 2?", correctAnswer: "Benar 2" },
        ],
      },
      settings: { timerEnabled: false },
    });

    const players = [];
    for (let i = 1; i <= 10; i += 1) {
      const res = joinPlayer(room, { socketId: `s_${i}`, nickname: `Pemain ${i}` });
      assert.equal(res.ok, true);
      players.push(res.player);
    }

    startGame(room);

    // Ronde 1: p1 & p2 menulis jawaban identik (populer count=2), p3..p10 menulis jawaban unik (count=1)
    assert.equal(submitDecoy(room, players[0].playerId, "Tipuan Sama").ok, true);
    assert.equal(submitDecoy(room, players[1].playerId, "  tipuan sama ").ok, true);
    for (let i = 2; i < 10; i += 1) {
      assert.equal(submitDecoy(room, players[i].playerId, `Tipuan Unik ${i + 1}`).ok, true);
    }

    const voting1 = advancePhase(room, { rng });
    assert.equal(voting1.ok, true);
    assert.equal(room.currentRound.displayOptions.length, 6);

    const shownIdsRound1 = new Set();
    for (const opt of room.currentRound.displayOptions) {
      if (!opt.isReal) {
        for (const aid of opt.authorIds) {
          shownIdsRound1.add(aid);
        }
      }
    }

    // Kedua author dari grup merged "Tipuan Sama" harus naik shownCount-nya (+1)
    assert.equal(players[0].shownCount, 1);
    assert.equal(players[1].shownCount, 1);
    for (const p of players) {
      assert.equal(p.shownCount, shownIdsRound1.has(p.playerId) ? 1 : 0);
    }

    // Selesaikan voting Ronde 1 lalu masuk ke Ronde 2
    const real1 = room.currentRound.displayOptions.find((o) => o.isReal);
    for (const p of players) {
      assert.equal(submitVote(room, p.playerId, real1.optionId).ok, true);
    }
    assert.equal(advancePhase(room, { rng }).phase, PHASES.REVEALING_ANSWER);
    assert.equal(advancePhase(room, { rng }).phase, PHASES.ROUND_RECAP);
    assert.equal(advancePhase(room, { rng }).phase, PHASES.WRITING_DECOY);

    // Ronde 2: semua 10 pemain menulis jawaban unik -> 5 pemain yang belum tampil (shownCount=0) wajib dapat giliran!
    for (let i = 0; i < 10; i += 1) {
      assert.equal(submitDecoy(room, players[i].playerId, `Ronde2 Unik ${i + 1}`).ok, true);
    }
    const voting2 = advancePhase(room, { rng });
    assert.equal(voting2.ok, true);

    const shownIdsRound2 = new Set();
    for (const opt of room.currentRound.displayOptions) {
      if (!opt.isReal) {
        for (const aid of opt.authorIds) {
          shownIdsRound2.add(aid);
        }
      }
    }
    assert.equal(shownIdsRound2.size, 5);

    // Setiap pemain yang sebelumnya 0 di Ronde 1 harus terpilih di Ronde 2 sehingga min(shownCount) >= 1
    for (const p of players) {
      if (!shownIdsRound1.has(p.playerId)) {
        assert.equal(
          shownIdsRound2.has(p.playerId),
          true,
          `${p.nickname} yang belum tampil di Ronde 1 wajib tampil di Ronde 2`
        );
      }
      assert.ok(p.shownCount >= 1, `${p.nickname} minimal sudah tampil 1x setelah 2 ronde`);
    }

    // Reset play again harus mengembalikan shownCount = 0 untuk semua pemain
    const reset = resetRoomForPlayAgain(room);
    assert.equal(reset.ok, true);
    for (const p of players) {
      assert.equal(p.shownCount, 0);
    }
  });
});

describe("Suite 5: profanityFilter.js & Integrasi Game Engine", () => {
  afterEach(() => {
    clearAllRooms();
    resetProfanityFilterCache();
  });

  it("menormalkan leetspeak, pemisah simbol, dan huruf kembar beruntun tanpa false-positive", () => {
    assert.equal(normalizeForFilter("  G.o.B.l.O.k  "), "goblok");
    assert.equal(normalizeForFilter("4nj111ng"), "anjing");
    assert.equal(normalizeForFilter("b@ng$47"), "bangsat");
    assert.equal(normalizeForFilter("gobloooook"), "goblok");

    setBannedWordsCacheForTest(["anjing", "goblok", "bangsat", "bego", "kontol"]);

    // Varian wajib tertangkap
    assert.equal(containsProfanitySync("anjiiiing"), true);
    assert.equal(containsProfanitySync("g.o.b.l.o.k"), true);
    assert.equal(containsProfanitySync("goblok!"), true);
    assert.equal(containsProfanitySync("andi_goblok"), true);
    assert.equal(containsProfanitySync("pro_g.o.b.l.o.k!"), true);
    assert.equal(containsProfanitySync("kamu.goblok"), true);
    assert.equal(containsProfanitySync("4nj111ng"), true);
    assert.equal(containsProfanitySync("b@ng$47"), true);
    assert.equal(containsProfanitySync("K0n70L!!"), true);

    // Kata akademik/normal tidak boleh terkena false-positive
    assert.equal(containsProfanitySync("analisis"), false);
    assert.equal(containsProfanitySync("konteks sejarah"), false);
    assert.equal(containsProfanitySync("Sayuti Melik"), false);
  });

  it("menyegarkan cache TTL 60 detik dan fallback aman ke cache terakhir saat DB gagal", async () => {
    assert.equal(PROFANITY_CACHE_TTL_MS, 60 * 1000);

    let loadCalls = 0;
    let shouldFail = false;
    let currentRows = [{ word: "goblok" }];

    setBannedWordsLoaderForTest(async () => {
      loadCalls += 1;
      if (shouldFail) {
        throw new Error("Simulated Neon timeout");
      }
      return currentRows;
    });

    const t0 = 10_000_000;
    assert.equal(await refreshBannedWordsCache({ now: t0 }), true);
    assert.equal(loadCalls, 1);
    assert.equal(containsProfanitySync("goblok"), true);
    assert.equal(containsProfanitySync("bacot"), false);

    // Dalam rentang < 60 detik -> tidak hit DB lagi (pakai cache)
    assert.equal(await refreshBannedWordsCache({ now: t0 + 30_000 }), true);
    assert.equal(loadCalls, 1);

    // Simulasikan DB menambah kata baru & TTL 60 detik lewat -> DB gagal, harus tetap pakai cache lama
    currentRows = [{ word: "goblok" }, { word: "bacot" }];
    shouldFail = true;
    assert.equal(await refreshBannedWordsCache({ now: t0 + 61_000 }), false);
    assert.equal(loadCalls, 2);
    assert.equal(containsProfanitySync("goblok"), true);
    assert.equal(getProfanityCacheStatus().wordCount, 1);

    // DB pulih kembali setelah backoff -> kata baru langsung aktif
    shouldFail = false;
    assert.equal(await containsProfanity("b4c000t", { now: t0 + 70_000 }), true);
    assert.equal(loadCalls, 3);
    assert.equal(getProfanityCacheStatus().wordCount, 2);
  });

  it("menolak nickname dan jawaban palsu kotor pada joinPlayer dan submitDecoy", () => {
    setBannedWordsCacheForTest(["anjing", "goblok", "bego"]);

    const room = createRoom({
      hostSocketId: "h_prof",
      teacherId: "t_prof",
      quiz: {
        id: "q_prof",
        title: "Uji Filter Kata Kasar",
        questions: [{ id: "qp1", questionText: "Ibu kota?", correctAnswer: "Jakarta" }],
      },
      settings: { timerEnabled: false },
    });

    const badJoin = joinPlayer(room, { socketId: "s_bad", nickname: "4nj111ng!" });
    assert.equal(badJoin.ok, false);
    assert.equal(badJoin.code, "PROFANITY_DETECTED");
    assert.equal(badJoin.message, PROFANITY_ERROR_MESSAGE);

    const p1 = joinPlayer(room, { socketId: "s_1", nickname: "Raka" }).player;
    const p2 = joinPlayer(room, { socketId: "s_2", nickname: "Sinta" }).player;
    assert.ok(p1 && p2);

    startGame(room);

    const badDecoy = submitDecoy(room, p1.playerId, "g.o.b.l.o.k banget");
    assert.equal(badDecoy.ok, false);
    assert.equal(badDecoy.code, "PROFANITY_DETECTED");
    assert.equal(badDecoy.message, PROFANITY_ERROR_MESSAGE);

    const safeDecoy = submitDecoy(room, p1.playerId, "analisis konteks");
    assert.equal(safeDecoy.ok, true);
  });
});
