import { afterEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";

import { buildTeacherSessionsWhere } from "../src/controllers/analyticsController.js";
import {
  buildStudentEvaluationsWhere,
  buildStudentHistoryWhere,
} from "../src/controllers/studentController.js";
import { parseSoloNotesAiResponse } from "../src/services/aiService.js";
import {
  generateExplorationTemplateWorkbookBuffer,
  generateTemplateWorkbookBuffer,
  parseExplorationQuizFileBuffer,
  parseQuizFileBuffer,
  sanitizeExcelCell,
} from "../src/utils/excelHelper.js";

import {
  ANCHOR_COORDS,
  BASE_CORRECT_POINTS,
  CHEST_STATES,
  EXPLORE_IDLE_TTL_MS,
  EXPLORE_PHASES,
  MAX_EXPLORE_QUESTIONS,
  MAX_PLAYERS_PER_ROOM,
  MAX_SPEED_BONUS,
  POND_BOUNDS,
  TOTAL_ANCHOR_POINTS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
  answerChest,
  assignChestsFixedButRandom,
  buildShuffledSoloChests,
  clearAllExploreRooms,
  closeChest,
  createExploreRoom,
  endExploreSession,
  getExplorePlayersProgress,
  getExploreRoom,
  isPointInPondWater,
  joinExplorePlayer,
  openChest,
  startExploreGame,
  sweepStaleExploreRooms,
} from "../src/game/exploreEngine.js";
import {
  PIN_ALPHABET,
  clearAllRooms,
  createRoom,
} from "../src/game/roomManager.js";
import {
  PROFANITY_ERROR_MESSAGE,
  resetProfanityFilterCache,
  setBannedWordsCacheForTest,
} from "../src/game/profanityFilter.js";

function createSeededRng(seed = 123) {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function makeExploreQuestions(count) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `eq_${idx + 1}`,
    orderIndex: idx + 1,
    questionText: `Pertanyaan Eksplorasi #${idx + 1}?`,
    optionsJson: {
      A: `Opsi A-${idx + 1}`,
      B: `Opsi B-${idx + 1}`,
      C: `Opsi C-${idx + 1}`,
      D: `Opsi D-${idx + 1}`,
    },
    correctAnswer: ["A", "B", "C", "D"][idx % 4],
    explanation: `Pembahasan resmi soal #${idx + 1}`,
  }));
}

describe("Suite Exploration: exploreEngine.js", () => {
  afterEach(() => {
    clearAllExploreRooms();
    clearAllRooms();
    resetProfanityFilterCache();
  });

  it("mengacak peti Fixed-but-Random dari 35 titik anchor dan menolak > 25 soal", () => {
    assert.equal(ANCHOR_COORDS.length, TOTAL_ANCHOR_POINTS);
    assert.equal(TOTAL_ANCHOR_POINTS, 35);

    assert.throws(
      () => assignChestsFixedButRandom(makeExploreQuestions(26)),
      /maksimal 25/i
    );
    assert.throws(
      () => assignChestsFixedButRandom([]),
      /minimal memiliki 1 soal/i
    );

    const questions = makeExploreQuestions(MAX_EXPLORE_QUESTIONS);
    const chestsA = assignChestsFixedButRandom(questions, createSeededRng(1));
    const chestsB = assignChestsFixedButRandom(questions, createSeededRng(99));

    assert.equal(chestsA.length, 25);
    const uniqueAnchors = new Set(chestsA.map((c) => c.anchorIndex));
    assert.equal(uniqueAnchors.size, 25);
    for (const c of chestsA) {
      assert.ok(c.anchorIndex >= 0 && c.anchorIndex < 35);
      assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y));
    }

    const sigA = chestsA.map((c) => `${c.anchorIndex}:${c.question.id}`).join(",");
    const sigB = chestsB.map((c) => `${c.anchorIndex}:${c.question.id}`).join(",");
    assert.notEqual(sigA, sigB);
  });

  it("menghasilkan PIN unik lintas mode dan mencegah bocornya kunci jawaban saat chest-open", () => {
    // Buat room Mode Tipu-Tipu dulu untuk memastikan generateUniqueExplorePin mengecek lintas mode
    const deceptionRoom = createRoom({
      hostSocketId: "h_dec",
      teacherId: "t1",
      quiz: {
        id: "q_dec",
        title: "Tipu",
        questions: [
          {
            id: "qd1",
            questionText: "Q1",
            correctAnswer: "Ans",
          },
        ],
      },
    });

    const exploreRoom = createExploreRoom({
      hostSocketId: "h_exp",
      teacherId: "t1",
      quiz: {
        id: "q_exp",
        title: "Eksplorasi Desain",
        questions: makeExploreQuestions(4),
      },
      durationSec: 600,
      rng: createSeededRng(5),
    });

    assert.equal(exploreRoom.pin.length, 4);
    assert.notEqual(exploreRoom.pin, deceptionRoom.pin);
    for (const ch of ["O", "I", "L", "0", "1"]) {
      assert.equal(
        PIN_ALPHABET.includes(ch),
        false,
        `Karakter ambigu ${ch} wajib dikecualikan dari PIN_ALPHABET`
      );
    }
    for (const ch of exploreRoom.pin) {
      assert.ok(PIN_ALPHABET.includes(ch));
    }

    const joined = joinExplorePlayer(exploreRoom, {
      socketId: "s1",
      nickname: "Naufal",
      colorPaletteId: "#3B6EF6|#BAE6FD",
      studentId: "stu_1",
    });
    assert.equal(joined.ok, true);

    const started = startExploreGame(exploreRoom, { now: 1_000_000 });
    assert.equal(started.ok, true);
    assert.equal(exploreRoom.phase, EXPLORE_PHASES.PLAYING);

    const chestId = exploreRoom.chests[0].chestId;
    const opened = openChest(exploreRoom, joined.player.playerId, chestId);
    assert.equal(opened.ok, true);
    assert.equal(opened.state, CHEST_STATES.OPENING_FIRST);
    assert.equal("correctOption" in opened.question, false);
    assert.equal("correctAnswer" in opened.question, false);
    assert.equal("explanation" in opened.question, false);
  });

  it("menerapkan aturan 1x jawab, bonus kecepatan, dan bebas tutup peti tanpa penalti", () => {
    const durationSec = 600;
    const startMs = 10_000_000;
    const room = createExploreRoom({
      hostSocketId: "h1",
      teacherId: "t1",
      quiz: {
        id: "q_exp",
        title: "Uji Mekanik Peti",
        questions: makeExploreQuestions(3),
      },
      durationSec,
      rng: createSeededRng(7),
    });

    const p1 = joinExplorePlayer(room, {
      socketId: "s1",
      nickname: "Anan",
      colorPaletteId: "#F06292|#FBCFE8",
    }).player;

    startExploreGame(room, { now: startMs });

    const [c1, c2, c3] = room.chests;

    // 0. Tidak boleh menjawab sebelum peti dibuka
    const unopenAttempt = answerChest(room, p1.playerId, c1.chestId, "A", {
      now: startMs + 1000,
    });
    assert.equal(unopenAttempt.ok, false);
    assert.equal(unopenAttempt.code, "CHEST_NOT_OPENED");

    // 1. Buka c1 & langsung jawab benar pada sisa waktu 50% (300s dari 600s) -> 1000 + 150 = 1150
    assert.equal(openChest(room, p1.playerId, c1.chestId).ok, true);
    const ans1 = answerChest(
      room,
      p1.playerId,
      c1.chestId,
      c1.question.correctOption,
      { now: startMs + 300_000 }
    );
    assert.equal(ans1.ok, true);
    assert.equal(ans1.isCorrect, true);
    assert.equal(ans1.wasPenalized, false);
    assert.equal(
      ans1.pointsAwarded,
      BASE_CORRECT_POINTS + Math.round(0.5 * MAX_SPEED_BONUS)
    );

    // Aturan keras 1x jawab: tidak bisa buka atau jawab ulang c1
    const reopenC1 = openChest(room, p1.playerId, c1.chestId);
    assert.equal(reopenC1.ok, false);
    assert.equal(reopenC1.code, "CHEST_ALREADY_ANSWERED");

    const reanswerC1 = answerChest(
      room,
      p1.playerId,
      c1.chestId,
      c1.question.correctOption
    );
    assert.equal(reanswerC1.ok, false);
    assert.equal(reanswerC1.code, "CHEST_ALREADY_ANSWERED");

    // 2. Buka c2 -> tutup tanpa menjawab -> kembali ke UNOPENED tanpa penalti
    assert.equal(openChest(room, p1.playerId, c2.chestId).ok, true);
    const closedC2 = closeChest(room, p1.playerId, c2.chestId);
    assert.equal(closedC2.ok, true);
    assert.equal(closedC2.state, CHEST_STATES.UNOPENED);
    assert.equal(closedC2.newlyPeeked, false);
    assert.equal(closedC2.peekCount, 0);

    // Kembali buka c2 & jawab benar tepat saat sisa waktu 50% -> skor penuh tanpa potongan
    const reopenC2 = openChest(room, p1.playerId, c2.chestId);
    assert.equal(reopenC2.ok, true);
    assert.equal(reopenC2.wasPeeked, false);

    const ans2 = answerChest(
      room,
      p1.playerId,
      c2.chestId,
      c2.question.correctOption,
      { now: startMs + 300_000 }
    );
    assert.equal(ans2.ok, true);
    assert.equal(ans2.isCorrect, true);
    assert.equal(ans2.wasPenalized, false);
    assert.equal(ans2.pointsAwarded, 1150);

    // 3. Buka c3 & jawab salah -> +0 poin + catat finishTimeMs karena semua peti selesai
    assert.equal(openChest(room, p1.playerId, c3.chestId).ok, true);
    const wrongOpt = c3.question.correctOption === "A" ? "B" : "A";
    const ans3 = answerChest(room, p1.playerId, c3.chestId, wrongOpt, {
      now: startMs + 420_000,
    });
    assert.equal(ans3.ok, true);
    assert.equal(ans3.isCorrect, false);
    assert.equal(ans3.pointsAwarded, 0);
    assert.equal(ans3.allSolved, true);
    assert.equal(ans3.finishTimeMs, 420_000);
    assert.equal(p1.score, 2300);
  });

  it("menentukan peringkat akhir dan pembagian Badges otomatis", () => {
    const startMs = 50_000_000;
    const durationSec = 600;
    const room = createExploreRoom({
      hostSocketId: "h1",
      teacherId: "t1",
      quiz: {
        id: "q_exp",
        title: "Uji Podium & Badges",
        questions: makeExploreQuestions(2),
      },
      durationSec,
      rng: createSeededRng(11),
    });

    const p1 = joinExplorePlayer(room, {
      socketId: "s1",
      nickname: "Hamzah",
      colorPaletteId: "#22B573|#BBF7D0",
      studentId: "stu_hamzah",
    }).player;

    const p2 = joinExplorePlayer(room, {
      socketId: "s2",
      nickname: "Budi",
      colorPaletteId: "#AC3232|#F3F1D8",
      studentId: "stu_budi",
    }).player;

    startExploreGame(room, { now: startMs });

    const [c1, c2] = room.chests;

    // Hamzah menjawab semua benar sangat cepat (dalam 60 dtk <= 50% durasi)
    openChest(room, p1.playerId, c1.chestId);
    answerChest(room, p1.playerId, c1.chestId, c1.question.correctOption, {
      now: startMs + 30_000,
    });
    openChest(room, p1.playerId, c2.chestId);
    answerChest(room, p1.playerId, c2.chestId, c2.question.correctOption, {
      now: startMs + 60_000,
    });

    // Budi sempat menutup lalu menjawab 1 soal benar
    openChest(room, p2.playerId, c1.chestId);
    closeChest(room, p2.playerId, c1.chestId);
    openChest(room, p2.playerId, c1.chestId);
    answerChest(room, p2.playerId, c1.chestId, c1.question.correctOption, {
      now: startMs + 120_000,
    });

    const liveProgress = getExplorePlayersProgress(room);
    assert.equal(liveProgress[0].nickname, "Hamzah");
    assert.equal(liveProgress[0].solvedCount, 2);

    const endRes = endExploreSession(room, { now: startMs + 180_000 });
    assert.equal(endRes.ok, true);
    assert.equal(endRes.finalSummary.top3[0].nickname, "Hamzah");
    assert.equal(endRes.finalSummary.fullLeaderboard[0].rank, 1);

    const hamzahBadges = endRes.finalSummary.fullLeaderboard[0].badges;
    assert.ok(hamzahBadges.includes("JUARA_EKSPLORASI"));
    assert.ok(hamzahBadges.includes("NILAI_SEMPURNA"));
    assert.ok(hamzahBadges.includes("PENJELAJAH_KILAT"));
    assert.ok(hamzahBadges.includes("PENJELAJAH_TUNTAS"));
    assert.equal(hamzahBadges.includes("TANPA_INTIP"), false);

    const budiEntry = endRes.finalSummary.fullLeaderboard[1];
    assert.equal(budiEntry.rank, 2);
    assert.equal(budiEntry.badges.length, 0);
  });

  it("mendukung durationSec === 0 (tanpa batas waktu) tanpa NaN atau timer timeout", () => {
    const startMs = 70_000_000;
    const room = createExploreRoom({
      hostSocketId: "h_unlim",
      teacherId: "t1",
      quiz: {
        id: "q_unlim",
        title: "Eksplorasi Santai Tanpa Timer",
        questions: makeExploreQuestions(2),
      },
      durationSec: 0,
      rng: createSeededRng(21),
    });

    assert.equal(room.durationSec, 0);
    const p1 = joinExplorePlayer(room, {
      socketId: "s_u1",
      nickname: "Dina",
      colorPaletteId: "#3B6EF6|#BAE6FD",
    }).player;

    const startRes = startExploreGame(room, {
      now: startMs,
      onGlobalTimeout: () => {
        throw new Error("Timeout tidak boleh terjadwal saat durationSec === 0");
      },
    });
    assert.equal(startRes.ok, true);
    assert.equal(startRes.durationSec, 0);
    assert.equal(startRes.endsAt, null);
    assert.equal(room.timerHandle, null);

    const [c1, c2] = room.chests;
    openChest(room, p1.playerId, c1.chestId);
    const ans1 = answerChest(
      room,
      p1.playerId,
      c1.chestId,
      c1.question.correctOption,
      { now: startMs + 45_000 }
    );
    assert.equal(ans1.ok, true);
    assert.equal(ans1.pointsAwarded, BASE_CORRECT_POINTS);
    assert.equal(Number.isNaN(ans1.pointsAwarded), false);

    openChest(room, p1.playerId, c2.chestId);
    closeChest(room, p1.playerId, c2.chestId);
    openChest(room, p1.playerId, c2.chestId);
    const ans2 = answerChest(
      room,
      p1.playerId,
      c2.chestId,
      c2.question.correctOption,
      { now: startMs + 90_000 }
    );
    assert.equal(ans2.ok, true);
    assert.equal(ans2.pointsAwarded, BASE_CORRECT_POINTS);

    const endRes = endExploreSession(room, { now: startMs + 120_000 });
    assert.equal(endRes.ok, true);
    assert.equal(endRes.finalSummary.durationSec, 0);
    assert.equal(
      endRes.finalSummary.fullLeaderboard[0].badges.includes("PENJELAJAH_KILAT"),
      false
    );
  });

  it("membatasi maksimal 8 pemain per room Eksplorasi & menghasilkan peti Solo lokal valid", () => {
    assert.equal(MAX_PLAYERS_PER_ROOM, 8);
    const room = createExploreRoom({
      hostSocketId: "h_cap",
      teacherId: "t_cap",
      quiz: {
        id: "q_cap",
        title: "Uji Kapasitas Eksplorasi",
        questions: makeExploreQuestions(2),
      },
    });

    for (let i = 1; i <= MAX_PLAYERS_PER_ROOM; i += 1) {
      const res = joinExplorePlayer(room, {
        socketId: `se_${i}`,
        nickname: `Penjelajah ${i}`,
      });
      assert.equal(res.ok, true);
    }

    const extra = joinExplorePlayer(room, {
      socketId: "se_9",
      nickname: "Penjelajah 9",
    });
    assert.equal(extra.ok, false);
    assert.equal(extra.code, "ROOM_FULL");

    const soloChests = buildShuffledSoloChests(makeExploreQuestions(5), createSeededRng(33));
    assert.equal(soloChests.length, 5);
    assert.ok(soloChests[0].question.correctOption);
    assert.ok(soloChests[0].question.options.A);
  });

  it("memastikan seluruh 35 anchor berada di daratan aman peta 1.5x di luar air kolam Danau Senja", () => {
    assert.equal(WORLD_WIDTH, 2400);
    assert.equal(WORLD_HEIGHT, 1440);

    for (const pt of ANCHOR_COORDS) {
      assert.ok(pt.x >= 120 && pt.x <= 2280, `Anchor #${pt.index} x=${pt.x} keluar batas aman`);
      assert.ok(pt.y >= 120 && pt.y <= 1340, `Anchor #${pt.index} y=${pt.y} keluar batas aman`);
      assert.equal(
        isPointInPondWater(pt.x, pt.y),
        false,
        `Anchor #${pt.index} (${pt.x},${pt.y}) jatuh di atas air kolam (${JSON.stringify(POND_BOUNDS)})`
      );
      const insideWholePondBox =
        pt.x >= POND_BOUNDS.minX &&
        pt.x <= POND_BOUNDS.maxX &&
        pt.y >= POND_BOUNDS.minY &&
        pt.y <= POND_BOUNDS.maxY;
      assert.equal(
        insideWholePondBox,
        false,
        `Anchor #${pt.index} (${pt.x},${pt.y}) berada di kotak Danau Senja`
      );
    }
  });

  it("membersihkan room Eksplorasi idle > 30 menit dan menolak nickname kata kasar saat join", () => {
    assert.equal(EXPLORE_IDLE_TTL_MS, 30 * 60 * 1000);

    const baseTime = 2_000_000_000;
    const quiz = {
      id: "q_exp_ttl",
      title: "Uji Idle & Filter Eksplorasi",
      questions: makeExploreQuestions(2),
    };

    const activeRoom = createExploreRoom({ hostSocketId: "h_act", teacherId: "t1", quiz });
    activeRoom.lastActivityAt = baseTime + 10 * 60 * 1000;

    const idleLobby = createExploreRoom({ hostSocketId: "h_lob", teacherId: "t2", quiz });
    idleLobby.lastActivityAt = baseTime;

    const idlePlaying = createExploreRoom({ hostSocketId: "h_ply", teacherId: "t3", quiz });
    idlePlaying.phase = EXPLORE_PHASES.PLAYING;
    idlePlaying.startedAt = new Date(baseTime);
    idlePlaying.lastActivityAt = baseTime;

    const removed = sweepStaleExploreRooms(baseTime + 31 * 60 * 1000);
    assert.equal(removed, 2);
    assert.equal(getExploreRoom(activeRoom.pin), activeRoom);
    assert.equal(getExploreRoom(idleLobby.pin), null);
    assert.equal(getExploreRoom(idlePlaying.pin), null);

    setBannedWordsCacheForTest(["anjing", "goblok", "tolol"]);
    const badJoin = joinExplorePlayer(activeRoom, {
      socketId: "s_prof",
      nickname: "pro_g.o.b.l.o.k!",
    });
    assert.equal(badJoin.ok, false);
    assert.equal(badJoin.code, "PROFANITY_DETECTED");
    assert.equal(badJoin.message, PROFANITY_ERROR_MESSAGE);

    const okJoin = joinExplorePlayer(activeRoom, {
      socketId: "s_ok",
      nickname: "AnalisisHebat",
    });
    assert.equal(okJoin.ok, true);
  });
});

describe("Suite Revisi Final: Batas 25 Soal, Panduan Excel, Soft-Delete, & Parser Solo AI", () => {
  it("memastikan batas maksimal Mode Tipu-Tipu adalah 25 soal, ExcelJS template valid, dan sanitasi formula", async () => {
    // 1. Buat CSV 25 soal -> harus diterima
    const header = "no,pertanyaan,jawaban_benar,pembahasan";
    const rows25 = Array.from({ length: 25 }, (_, i) => `${i + 1},Soal ke ${i + 1},Jawaban ${i + 1},Bahasan`);
    const csv25 = [header, ...rows25].join("\n");
    const parsed25 = await parseQuizFileBuffer(Buffer.from(csv25, "utf-8"), "uji25.csv");
    assert.equal(parsed25.length, 25);

    // 2. Buat CSV 26 soal -> harus ditolak dengan batas 25
    const rows26 = Array.from({ length: 26 }, (_, i) => `${i + 1},Soal ke ${i + 1},Jawaban ${i + 1},Bahasan`);
    const csv26 = [header, ...rows26].join("\n");
    await assert.rejects(
      () => parseQuizFileBuffer(Buffer.from(csv26, "utf-8"), "uji26.csv"),
      /maksimal adalah 25 butir/i
    );

    // 3. Verifikasi Sheet 2 bernama "Panduan Pengisian" & round-trip parsing .xlsx via ExcelJS
    const tipuBuf = await generateTemplateWorkbookBuffer();
    const tipuWb = new ExcelJS.Workbook();
    await tipuWb.xlsx.load(tipuBuf);
    assert.deepEqual(
      tipuWb.worksheets.map((w) => w.name),
      ["Template_Soal", "Panduan Pengisian"]
    );
    const parsedTipuXlsx = await parseQuizFileBuffer(tipuBuf, "template_soal_chronica.xlsx");
    assert.equal(parsedTipuXlsx.length, 2);

    const exploreBuf = await generateExplorationTemplateWorkbookBuffer();
    const exploreWb = new ExcelJS.Workbook();
    await exploreWb.xlsx.load(exploreBuf);
    assert.deepEqual(
      exploreWb.worksheets.map((w) => w.name),
      ["Template_Eksplorasi_PG", "Panduan Pengisian"]
    );
    const parsedExploreXlsx = await parseExplorationQuizFileBuffer(
      exploreBuf,
      "template_eksplorasi_pg_chronica.xlsx"
    );
    assert.equal(parsedExploreXlsx.length, 2);

    // 4. Verifikasi sanitasi Excel Formula Injection
    assert.equal(sanitizeExcelCell("=CMD('calc')"), "'=CMD('calc')");
    assert.equal(sanitizeExcelCell("+1+1"), "'+1+1");
    assert.equal(sanitizeExcelCell("-10"), "'-10");
    assert.equal(sanitizeExcelCell("@SUM(A1)"), "'@SUM(A1)");
    assert.equal(sanitizeExcelCell("Teks Aman"), "Teks Aman");
  });

  it("memastikan filter riwayat sesi guru & riwayat siswa masing-masing mengecualikan hidden flag", () => {
    const whereAll = buildTeacherSessionsWhere("teacher_1");
    assert.equal(whereAll.teacherId, "teacher_1");
    assert.equal(whereAll.hiddenByTeacher, false);

    const whereExplore = buildTeacherSessionsWhere("teacher_1", "EXPLORATION");
    assert.equal(whereExplore.hiddenByTeacher, false);
    assert.equal(whereExplore.mode, "EXPLORATION");

    const studentHistoryWhere = buildStudentHistoryWhere("stu_1");
    assert.equal(studentHistoryWhere.studentId, "stu_1");
    assert.equal(studentHistoryWhere.hiddenByStudent, false);

    const studentEvalWhere = buildStudentEvaluationsWhere("stu_1");
    assert.equal(studentEvalWhere.studentId, "stu_1");
    assert.equal(studentEvalWhere.hiddenByStudent, false);
  });

  it("memvalidasi parser Solo AI (mock JSON tanpa API call): 3-10 soal, clamping <=10, dan rejected", () => {
    // 1. Mock respons valid berisi 12 soal -> harus di-clamp ke maksimal 10 soal
    const mockQuestions12 = Array.from({ length: 12 }, (_, idx) => ({
      questionText: `Pertanyaan Catatan #${idx + 1}?`,
      options: {
        A: "Pilihan A",
        B: "Pilihan B",
        C: "Pilihan C",
        D: "Pilihan D",
      },
      correctOption: ["a", "b", "c", "d"][idx % 4],
      explanation: "Penjelasan ringkas.",
    }));

    const parsed = parseSoloNotesAiResponse(
      JSON.stringify({
        rejected: false,
        title: "Hukum Newton",
        questions: mockQuestions12,
      }),
      { fallbackTitle: "Hukum Newton", maxCount: 15 }
    );

    assert.equal(parsed.title, "Hukum Newton");
    assert.equal(parsed.questions.length, 10);
    assert.equal(parsed.questions[0].correctAnswer, "A");

    // 2. Mock respons rejected: true -> harus melempar error status 400
    assert.throws(
      () =>
        parseSoloNotesAiResponse(
          JSON.stringify({
            rejected: true,
            rejectionReason: "Catatan bukan materi pelajaran.",
            title: "",
            questions: [],
          })
        ),
      (err) => err.status === 400 && /bukan materi pelajaran/i.test(err.message)
    );
  });
});
