import crypto from "node:crypto";
import { prisma } from "../config/db.js";
import { generateSessionReportWorkbookBuffer } from "../utils/excelHelper.js";

// Menggabungkan lencana baru ke Student.badgesJson secara batch (minim round-trip DB)
export async function awardStudentBadgesBatch(tx, badgeMap) {
  if (!badgeMap || badgeMap.size === 0) return;

  const entries = [];
  for (const [studentId, badges] of badgeMap.entries()) {
    if (studentId && Array.isArray(badges) && badges.length > 0) {
      entries.push([studentId, Array.from(new Set(badges))]);
    }
  }
  if (entries.length === 0) return;

  const studentIds = entries.map(([id]) => id);
  const students = await tx.student.findMany({
    where: { id: { in: studentIds } },
    select: { id: true, badgesJson: true },
  });
  const studentById = new Map(students.map((s) => [s.id, s]));

  const updateOps = [];
  for (const [studentId, newBadges] of entries) {
    const student = studentById.get(studentId);
    if (!student) continue;
    const existing = Array.isArray(student.badgesJson) ? student.badgesJson : [];
    const merged = Array.from(new Set([...existing, ...newBadges]));
    if (merged.length !== existing.length) {
      updateOps.push(
        tx.student.update({
          where: { id: studentId },
          data: { badgesJson: merged },
        })
      );
    }
  }

  if (updateOps.length > 0) {
    await Promise.all(updateOps);
  }
}

// Menentukan kode lencana Mode Tipu-Tipu dari specialAwards & rank
function extractDeceptionBadges(playerEntry, specialAwards = []) {
  const badges = [];
  if (playerEntry.rank === 1 && (playerEntry.score || 0) > 0) {
    badges.push("JUARA_TIPU");
  }
  for (const a of specialAwards) {
    const matchesPlayer =
      a.playerId === playerEntry.playerId ||
      (Array.isArray(a.authorIds) && a.authorIds.includes(playerEntry.playerId));
    if (!matchesPlayer) continue;
    if (["RAJA_TIPU", "DETEKTIF_SEJATI", "SI_KILAT"].includes(a.awardKey)) {
      badges.push(a.awardKey);
    }
  }
  return badges;
}

// Menyimpan seluruh data sesi Mode Tipu-Tipu yang baru selesai ke PostgreSQL dalam 1 transaksi atomik
export async function saveCompletedSession(room) {
  if (!room || room.sessionSaved || !room.finalSummary || !room.teacherId) {
    return null;
  }

  // Tandai lebih awal untuk mencegah duplikasi simpan jika ada pemanggilan bersamaan
  room.sessionSaved = true;

  const leaderboard = room.finalSummary.fullLeaderboard || [];
  const specialAwards = room.finalSummary.specialAwards || [];
  const rounds = room.completedRounds || [];

  try {
    const saved = await prisma.$transaction(
      async (tx) => {
        const createdSession = await tx.gameSession.create({
          data: {
            pin: room.pin,
            quizId: room.quiz.id,
            teacherId: room.teacherId,
            mode: "DECEPTION",
            isSolo: false,
            timerEnabled: Boolean(room.settings?.timerEnabled),
            status: "COMPLETED",
            startedAt: room.startedAt || new Date(),
            endedAt: room.endedAt || new Date(),
          },
        });

        const playerIdMap = new Map();
        const playerRows = [];
        const badgeMap = new Map();

        for (const p of leaderboard) {
          const ramPlayer = room.players?.get(p.playerId);
          const studentId = ramPlayer?.studentId || null;
          const dbPlayerId = crypto.randomUUID();
          playerIdMap.set(p.playerId, dbPlayerId);

          playerRows.push({
            id: dbPlayerId,
            sessionId: createdSession.id,
            studentId,
            nickname: p.nickname,
            colorPaletteId: p.colorPaletteId,
            finalScore: p.score || 0,
            finalRank: p.rank || 0,
            correctCount: p.correctCount || 0,
            wrongCount: p.wrongCount || 0,
            fooledOthersCount: p.fooledOthersCount || 0,
            fooledByCount: p.fooledByCount || 0,
            avgAnswerMs: p.avgAnswerMs || 0,
            awardTitle: p.awardTitle || p.title || null,
          });

          if (studentId) {
            const badges = extractDeceptionBadges(p, specialAwards);
            if (badges.length > 0) {
              const prev = badgeMap.get(studentId) || [];
              badgeMap.set(studentId, [...prev, ...badges]);
            }
          }
        }

        if (playerRows.length > 0) {
          await tx.sessionPlayer.createMany({ data: playerRows });
        }

        const roundLogRows = [];
        const decoyRows = [];
        const voteRows = [];

        for (const round of rounds) {
          const dbRoundId = crypto.randomUUID();
          roundLogRows.push({
            id: dbRoundId,
            sessionId: createdSession.id,
            questionId: round.questionId,
            roundNumber: round.roundNumber,
            correctCount: round.correctCount || 0,
            fooledCount: round.fooledCount || 0,
          });

          for (const d of round.decoys || []) {
            if (!playerIdMap.has(d.playerId)) continue;
            decoyRows.push({
              roundLogId: dbRoundId,
              playerId: playerIdMap.get(d.playerId),
              rawText: d.rawText,
              normalizedText: d.normalizedText,
              wasSelected: Boolean(d.wasSelected),
              victimsCount: d.victimsCount || 0,
            });
          }

          for (const v of round.votes || []) {
            if (!playerIdMap.has(v.voterId)) continue;
            voteRows.push({
              roundLogId: dbRoundId,
              voterId: playerIdMap.get(v.voterId),
              chosenText: v.chosenText,
              isCorrect: Boolean(v.isCorrect),
              responseTimeMs: Math.max(0, Number(v.responseTimeMs) || 0),
              pointsEarned: Number(v.pointsEarned) || 0,
            });
          }
        }

        if (roundLogRows.length > 0) {
          await tx.roundLog.createMany({ data: roundLogRows });
        }
        if (decoyRows.length > 0) {
          await tx.decoySubmission.createMany({ data: decoyRows });
        }
        if (voteRows.length > 0) {
          await tx.voteRecord.createMany({ data: voteRows });
        }

        await awardStudentBadgesBatch(tx, badgeMap);

        return { sessionId: createdSession.id, playerIdMap };
      },
      { timeout: 20_000, maxWait: 10_000 }
    );

    room.savedSessionId = saved.sessionId;
    room.savedPlayerIdMap = saved.playerIdMap;
    return saved.sessionId;
  } catch (err) {
    room.sessionSaved = false;
    throw err;
  }
}

// Menyimpan seluruh data sesi Mode Eksplorasi 2D ke PostgreSQL dengan kueri batch
export async function saveCompletedExploreSession(room) {
  if (!room || room.sessionSaved || !room.finalSummary) {
    return null;
  }
  if (!room.isSolo && !room.teacherId) {
    return null;
  }

  room.sessionSaved = true;
  const leaderboard = room.finalSummary.fullLeaderboard || [];

  try {
    const saved = await prisma.$transaction(
      async (tx) => {
        const createdSession = await tx.gameSession.create({
          data: {
            pin: room.pin,
            quizId: room.quiz.id,
            teacherId: room.teacherId || null,
            mode: "EXPLORATION",
            isSolo: Boolean(room.isSolo),
            timerEnabled: room.durationSec > 0,
            explorationConfig: {
              durationSec: room.durationSec,
              chests: (room.chests || []).map((c) => ({
                chestId: c.chestId,
                anchorIndex: c.anchorIndex,
                questionId: c.question.id,
              })),
            },
            status: "COMPLETED",
            startedAt: room.startedAt || new Date(),
            endedAt: room.endedAt || new Date(),
          },
        });

        const playerIdMap = new Map();
        const playerRows = [];
        const attemptRows = [];
        const badgeMap = new Map();

        for (const p of leaderboard) {
          const dbPlayerId = crypto.randomUUID();
          playerIdMap.set(p.playerId, dbPlayerId);

          playerRows.push({
            id: dbPlayerId,
            sessionId: createdSession.id,
            studentId: p.studentId || null,
            nickname: p.nickname,
            colorPaletteId: p.colorPaletteId,
            finalScore: p.score || 0,
            finalRank: p.rank || 0,
            correctCount: p.correctCount || 0,
            wrongCount: p.wrongCount || 0,
            peekCount: 0,
            finishTimeMs: p.finishTimeMs ?? null,
            awardTitle: p.awardTitle || null,
          });

          if (p.studentId && Array.isArray(p.badges) && p.badges.length > 0) {
            const prev = badgeMap.get(p.studentId) || [];
            badgeMap.set(p.studentId, [...prev, ...p.badges]);
          }

          for (const att of p.attempts || []) {
            if (!att.selectedOption) continue;
            attemptRows.push({
              sessionId: createdSession.id,
              sessionPlayerId: dbPlayerId,
              questionId: att.questionId,
              anchorIndex: att.anchorIndex,
              wasPeeked: false,
              selectedOption: att.selectedOption,
              isCorrect: Boolean(att.isCorrect),
              pointsAwarded: Number(att.pointsAwarded || 0),
              answeredAt: att.answeredAt || new Date(),
            });
          }
        }

        if (playerRows.length > 0) {
          await tx.sessionPlayer.createMany({ data: playerRows });
        }
        if (attemptRows.length > 0) {
          await tx.explorationAttempt.createMany({ data: attemptRows });
        }
        await awardStudentBadgesBatch(tx, badgeMap);

        return { sessionId: createdSession.id, playerIdMap };
      },
      { timeout: 20_000, maxWait: 10_000 }
    );

    room.savedSessionId = saved.sessionId;
    room.savedPlayerIdMap = saved.playerIdMap;
    return saved.sessionId;
  } catch (err) {
    room.sessionSaved = false;
    throw err;
  }
}

// Menyusun analitik khusus untuk sesi Mode Eksplorasi 2D
function buildExplorationAnalytics(session) {
  const questions = session.quiz?.questions || [];
  const attempts = session.explorationAttempts || [];
  const attemptsByQuestion = new Map();

  for (const att of attempts) {
    if (!attemptsByQuestion.has(att.questionId)) {
      attemptsByQuestion.set(att.questionId, []);
    }
    attemptsByQuestion.get(att.questionId).push(att);
  }

  let totalCorrectVotes = 0;
  let totalWrongVotes = 0;

  const questionAnalysis = questions.map((q, idx) => {
    const qAttempts = attemptsByQuestion.get(q.id) || [];
    const dist = { A: 0, B: 0, C: 0, D: 0 };
    let correctCount = 0;
    let answeredCount = 0;

    for (const att of qAttempts) {
      if (att.selectedOption && dist[att.selectedOption] !== undefined) {
        dist[att.selectedOption] += 1;
        answeredCount += 1;
      }
      if (att.isCorrect) {
        correctCount += 1;
      }
    }

    const wrongCount = Math.max(0, answeredCount - correctCount);
    totalCorrectVotes += correctCount;
    totalWrongVotes += wrongCount;

    const correctPercent =
      answeredCount > 0 ? Math.round((correctCount / answeredCount) * 100) : 0;

    return {
      roundNumber: q.orderIndex || idx + 1,
      questionId: q.id,
      questionText: q.questionText,
      correctAnswer: q.correctAnswer,
      optionsJson: q.optionsJson || {},
      explanation: q.explanation || null,
      correctCount,
      fooledCount: wrongCount,
      totalVotes: answeredCount,
      correctPercent,
      fooledPercent: answeredCount > 0 ? 100 - correctPercent : 0,
      optionDistribution: dist,
      topDecoys: [],
    };
  });

  const totalAttempts = totalCorrectVotes + totalWrongVotes;
  const avgAccuracyPercent =
    totalAttempts > 0 ? Math.round((totalCorrectVotes / totalAttempts) * 100) : 0;

  const studentRecap = session.players.map((p) => {
    const totalQuestions = questions.length;
    const accuracyPercent =
      totalQuestions > 0 ? Math.round((p.correctCount / totalQuestions) * 100) : 0;

    return {
      id: p.id,
      rank: p.finalRank,
      nickname: p.nickname,
      colorPaletteId: p.colorPaletteId,
      finalScore: p.finalScore,
      correctCount: p.correctCount,
      wrongCount: p.wrongCount,
      finishTimeMs: p.finishTimeMs ?? null,
      fooledOthersCount: 0,
      fooledByCount: 0,
      avgAnswerMs: p.finishTimeMs ?? 0,
      accuracyPercent,
      awardTitle: p.awardTitle,
      mostCreativeDecoy: null,
    };
  });

  return {
    summary: {
      id: session.id,
      pin: session.pin,
      mode: "EXPLORATION",
      isSolo: session.isSolo,
      quizId: session.quizId,
      quizTitle: session.quiz?.title || "Paket Kuis Eksplorasi",
      timerEnabled: session.timerEnabled,
      status: session.status,
      startedAt: session.startedAt,
      endedAt: session.endedAt,
      playerCount: session.players.length,
      roundCount: questions.length,
      totalCorrectVotes,
      totalWrongVotes,
      totalFooledVotes: totalWrongVotes,
      avgAccuracyPercent,
    },
    questionAnalysis,
    studentRecap,
  };
}

// Mengambil dan menyusun 3 blok analitik (summary, questionAnalysis, studentRecap) untuk satu sesi
async function buildSessionAnalyticsData(sessionId, teacherId) {
  const session = await prisma.gameSession.findUnique({
    where: { id: sessionId },
    include: {
      quiz: {
        select: {
          id: true,
          title: true,
          questions: {
            orderBy: { orderIndex: "asc" },
            select: {
              id: true,
              orderIndex: true,
              questionText: true,
              correctAnswer: true,
              optionsJson: true,
              explanation: true,
            },
          },
        },
      },
      players: {
        orderBy: { finalRank: "asc" },
        include: {
          decoys: {
            select: {
              rawText: true,
              victimsCount: true,
            },
          },
        },
      },
      rounds: {
        orderBy: { roundNumber: "asc" },
        include: {
          question: {
            select: {
              id: true,
              questionText: true,
              correctAnswer: true,
              explanation: true,
            },
          },
          decoys: {
            include: {
              player: {
                select: { id: true, nickname: true },
              },
            },
          },
          votes: {
            select: { id: true },
          },
        },
      },
      explorationAttempts: true,
    },
  });

  if (!session || session.hiddenByTeacher) {
    return { errorStatus: 404, error: "Sesi permainan tidak ditemukan." };
  }

  if (session.teacherId !== teacherId) {
    return {
      errorStatus: 403,
      error: "Anda tidak memiliki izin mengakses analitik sesi ini.",
    };
  }

  if (session.mode === "EXPLORATION") {
    return { data: buildExplorationAnalytics(session) };
  }

  let totalCorrectVotes = 0;
  let totalFooledVotes = 0;

  const questionAnalysis = session.rounds.map((round) => {
    const totalVotes = Math.max(
      round.votes.length,
      round.correctCount + round.fooledCount
    );
    totalCorrectVotes += round.correctCount;
    totalFooledVotes += round.fooledCount;

    const correctPercent =
      totalVotes > 0 ? Math.round((round.correctCount / totalVotes) * 100) : 0;
    const fooledPercent =
      totalVotes > 0 ? Math.round((round.fooledCount / totalVotes) * 100) : 0;

    const decoyGroupMap = new Map();
    for (const d of round.decoys) {
      if (!d.victimsCount || d.victimsCount <= 0) continue;
      if (!decoyGroupMap.has(d.normalizedText)) {
        decoyGroupMap.set(d.normalizedText, {
          text: d.rawText,
          victimsCount: d.victimsCount,
          authors: d.player?.nickname ? [d.player.nickname] : [],
        });
      } else {
        const group = decoyGroupMap.get(d.normalizedText);
        if (d.player?.nickname && !group.authors.includes(d.player.nickname)) {
          group.authors.push(d.player.nickname);
        }
        group.victimsCount = Math.max(group.victimsCount, d.victimsCount);
      }
    }

    const topDecoys = Array.from(decoyGroupMap.values()).sort(
      (a, b) => b.victimsCount - a.victimsCount
    );

    return {
      roundNumber: round.roundNumber,
      questionId: round.questionId,
      questionText: round.question?.questionText || "-",
      correctAnswer: round.question?.correctAnswer || "-",
      explanation: round.question?.explanation || null,
      correctCount: round.correctCount,
      fooledCount: round.fooledCount,
      totalVotes,
      correctPercent,
      fooledPercent,
      topDecoys,
    };
  });

  const totalAllVotes = totalCorrectVotes + totalFooledVotes;
  const avgAccuracyPercent =
    totalAllVotes > 0
      ? Math.round((totalCorrectVotes / totalAllVotes) * 100)
      : 0;

  const studentRecap = session.players.map((p) => {
    const totalAnswered = p.correctCount + p.wrongCount;
    const accuracyPercent =
      totalAnswered > 0 ? Math.round((p.correctCount / totalAnswered) * 100) : 0;

    const bestDecoy = [...(p.decoys || [])]
      .filter((d) => d.victimsCount > 0)
      .sort((a, b) => b.victimsCount - a.victimsCount)[0];

    return {
      id: p.id,
      rank: p.finalRank,
      nickname: p.nickname,
      colorPaletteId: p.colorPaletteId,
      finalScore: p.finalScore,
      correctCount: p.correctCount,
      wrongCount: p.wrongCount,
      fooledOthersCount: p.fooledOthersCount,
      fooledByCount: p.fooledByCount,
      avgAnswerMs: p.avgAnswerMs,
      accuracyPercent,
      awardTitle: p.awardTitle,
      mostCreativeDecoy: bestDecoy
        ? {
            text: bestDecoy.rawText,
            victimsCount: bestDecoy.victimsCount,
          }
        : null,
    };
  });

  return {
    data: {
      summary: {
        id: session.id,
        pin: session.pin,
        mode: "DECEPTION",
        isSolo: false,
        quizId: session.quizId,
        quizTitle: session.quiz?.title || "Paket Kuis",
        timerEnabled: session.timerEnabled,
        status: session.status,
        startedAt: session.startedAt,
        endedAt: session.endedAt,
        playerCount: session.players.length,
        roundCount: session.rounds.length,
        totalCorrectVotes,
        totalFooledVotes,
        avgAccuracyPercent,
      },
      questionAnalysis,
      studentRecap,
    },
  };
}

// Helper filter query riwayat sesi guru (selalu mengecualikan sesi yang di-soft-delete guru)
export function buildTeacherSessionsWhere(teacherId, modeFilter) {
  return {
    teacherId,
    hiddenByTeacher: false,
    ...(modeFilter === "DECEPTION" || modeFilter === "EXPLORATION"
      ? { mode: modeFilter }
      : {}),
  };
}

// Handler GET /api/sessions — mengambil riwayat sesi permainan milik guru aktif
export async function listSessions(req, res) {
  const modeFilter = req.query?.mode;
  const whereClause = buildTeacherSessionsWhere(req.teacher.id, modeFilter);

  const rows = await prisma.gameSession.findMany({
    where: whereClause,
    orderBy: { startedAt: "desc" },
    include: {
      quiz: {
        select: {
          id: true,
          title: true,
          _count: { select: { questions: true } },
        },
      },
      rounds: {
        select: {
          correctCount: true,
          fooledCount: true,
        },
      },
      players: {
        select: {
          correctCount: true,
          wrongCount: true,
        },
      },
      _count: {
        select: { players: true, rounds: true },
      },
    },
  });

  const sessions = rows.map((row) => {
    const mode = row.mode || "DECEPTION";
    let avgAccuracyPercent = 0;
    let roundCount = row._count.rounds;

    if (mode === "EXPLORATION") {
      roundCount = row.quiz?._count?.questions || 0;
      let totalCorrect = 0;
      for (const p of row.players) {
        totalCorrect += p.correctCount || 0;
      }
      const totalPossible = row._count.players * roundCount;
      avgAccuracyPercent =
        totalPossible > 0 ? Math.round((totalCorrect / totalPossible) * 100) : 0;
    } else {
      let correctVotes = 0;
      let fooledVotes = 0;
      for (const r of row.rounds) {
        correctVotes += r.correctCount;
        fooledVotes += r.fooledCount;
      }
      const totalVotes = correctVotes + fooledVotes;
      avgAccuracyPercent =
        totalVotes > 0 ? Math.round((correctVotes / totalVotes) * 100) : 0;
    }

    return {
      id: row.id,
      pin: row.pin,
      mode,
      isSolo: Boolean(row.isSolo),
      quizId: row.quizId,
      quizTitle: row.quiz?.title || "Paket Kuis",
      timerEnabled: row.timerEnabled,
      status: row.status,
      startedAt: row.startedAt,
      endedAt: row.endedAt,
      playerCount: row._count.players,
      roundCount,
      avgAccuracyPercent,
    };
  });

  return res.status(200).json({
    success: true,
    data: { sessions },
  });
}

// Handler GET /api/sessions/:id/analytics — mengembalikan ringkasan, analisis soal, dan rekap siswa
export async function getSessionAnalytics(req, res) {
  const result = await buildSessionAnalyticsData(req.params.id, req.teacher.id);
  if (result.errorStatus) {
    return res.status(result.errorStatus).json({
      success: false,
      error: result.error,
    });
  }

  return res.status(200).json({
    success: true,
    data: result.data,
  });
}

// Handler GET /api/sessions/:id/export — mengunduh laporan Excel 2-sheet (.xlsx) sesuai mode
export async function exportSessionExcel(req, res) {
  const result = await buildSessionAnalyticsData(req.params.id, req.teacher.id);
  if (result.errorStatus) {
    return res.status(result.errorStatus).json({
      success: false,
      error: result.error,
    });
  }

  const buffer = await generateSessionReportWorkbookBuffer(result.data);
  const dateTag = new Date(result.data.summary.startedAt)
    .toISOString()
    .slice(0, 10);
  const safePin = String(result.data.summary.pin || "SESI").replace(
    /[^A-Za-z0-9]/g,
    ""
  );

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="chronica_laporan_${safePin}_${dateTag}.xlsx"`
  );
  return res.send(buffer);
}

// Handler DELETE /api/sessions/:id — soft-delete SATU riwayat sesi dari daftar guru tanpa menghapus data siswa
export async function deleteSession(req, res) {
  const sessionId = String(req.params.id || "").trim();
  if (!sessionId) {
    return res.status(400).json({
      success: false,
      error: "ID sesi tidak valid.",
    });
  }

  const session = await prisma.gameSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      pin: true,
      teacherId: true,
      hiddenByTeacher: true,
      quiz: { select: { teacherId: true } },
    },
  });

  if (!session || session.hiddenByTeacher) {
    return res.status(404).json({
      success: false,
      error: "Riwayat sesi tidak ditemukan.",
    });
  }

  const ownsSession = session.teacherId === req.teacher.id;
  const ownsQuiz = session.quiz?.teacherId === req.teacher.id;
  if (!ownsSession && !(session.teacherId === null && ownsQuiz)) {
    return res.status(403).json({
      success: false,
      error: "Anda tidak memiliki izin menghapus riwayat sesi ini.",
    });
  }

  await prisma.gameSession.update({
    where: { id: session.id },
    data: { hiddenByTeacher: true },
  });

  return res.status(200).json({
    success: true,
    data: {
      deletedId: session.id,
      pin: session.pin,
      hiddenByTeacher: true,
    },
  });
}
