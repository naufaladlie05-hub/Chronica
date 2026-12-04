import { prisma } from "../config/db.js";
import { generateSessionReportWorkbookBuffer } from "../utils/excelHelper.js";

// Menyimpan seluruh data sesi permainan yang baru selesai ke PostgreSQL dalam 1 transaksi atomik
export async function saveCompletedSession(room) {
  if (!room || room.sessionSaved || !room.finalSummary || !room.teacherId) {
    return null;
  }

  // Tandai lebih awal untuk mencegah duplikasi simpan jika ada pemanggilan bersamaan
  room.sessionSaved = true;

  const leaderboard = room.finalSummary.fullLeaderboard || [];
  const rounds = room.completedRounds || [];

  try {
    const savedSessionId = await prisma.$transaction(async (tx) => {
      const createdSession = await tx.gameSession.create({
        data: {
          pin: room.pin,
          quizId: room.quiz.id,
          teacherId: room.teacherId,
          timerEnabled: Boolean(room.settings?.timerEnabled),
          status: "COMPLETED",
          startedAt: room.startedAt || new Date(),
          endedAt: room.endedAt || new Date(),
        },
      });

      // Simpan setiap pemain dan petakan playerId RAM -> SessionPlayer.id di database
      const playerIdMap = new Map();
      for (const p of leaderboard) {
        const createdPlayer = await tx.sessionPlayer.create({
          data: {
            sessionId: createdSession.id,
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
          },
        });
        playerIdMap.set(p.playerId, createdPlayer.id);
      }

      // Simpan log tiap ronde beserta seluruh jawaban palsu dan rekaman voting
      for (const round of rounds) {
        const createdRound = await tx.roundLog.create({
          data: {
            sessionId: createdSession.id,
            questionId: round.questionId,
            roundNumber: round.roundNumber,
            correctCount: round.correctCount || 0,
            fooledCount: round.fooledCount || 0,
          },
        });

        const decoyRows = (round.decoys || [])
          .filter((d) => playerIdMap.has(d.playerId))
          .map((d) => ({
            roundLogId: createdRound.id,
            playerId: playerIdMap.get(d.playerId),
            rawText: d.rawText,
            normalizedText: d.normalizedText,
            wasSelected: Boolean(d.wasSelected),
            victimsCount: d.victimsCount || 0,
          }));

        if (decoyRows.length > 0) {
          await tx.decoySubmission.createMany({ data: decoyRows });
        }

        const voteRows = (round.votes || [])
          .filter((v) => playerIdMap.has(v.voterId))
          .map((v) => ({
            roundLogId: createdRound.id,
            voterId: playerIdMap.get(v.voterId),
            chosenText: v.chosenText,
            isCorrect: Boolean(v.isCorrect),
            responseTimeMs: Math.max(0, Number(v.responseTimeMs) || 0),
            pointsEarned: Number(v.pointsEarned) || 0,
          }));

        if (voteRows.length > 0) {
          await tx.voteRecord.createMany({ data: voteRows });
        }
      }

      return createdSession.id;
    });

    room.savedSessionId = savedSessionId;
    return savedSessionId;
  } catch (err) {
    room.sessionSaved = false;
    throw err;
  }
}

// Mengambil dan menyusun 3 blok analitik (summary, questionAnalysis, studentRecap) untuk satu sesi
async function buildSessionAnalyticsData(sessionId, teacherId) {
  const session = await prisma.gameSession.findUnique({
    where: { id: sessionId },
    include: {
      quiz: {
        select: { id: true, title: true },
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
    },
  });

  if (!session) {
    return { errorStatus: 404, error: "Sesi permainan tidak ditemukan." };
  }

  if (session.teacherId !== teacherId) {
    return {
      errorStatus: 403,
      error: "Anda tidak memiliki izin mengakses analitik sesi ini.",
    };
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

    // Kelompokkan jawaban palsu identik yang memakan korban untuk memetakan miskonsepsi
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

// Handler GET /api/sessions — mengambil riwayat sesi permainan milik guru aktif
export async function listSessions(req, res) {
  const rows = await prisma.gameSession.findMany({
    where: { teacherId: req.teacher.id },
    orderBy: { startedAt: "desc" },
    include: {
      quiz: {
        select: { id: true, title: true },
      },
      rounds: {
        select: {
          correctCount: true,
          fooledCount: true,
        },
      },
      _count: {
        select: { players: true, rounds: true },
      },
    },
  });

  const sessions = rows.map((row) => {
    let correctVotes = 0;
    let fooledVotes = 0;
    for (const r of row.rounds) {
      correctVotes += r.correctCount;
      fooledVotes += r.fooledCount;
    }
    const totalVotes = correctVotes + fooledVotes;
    const avgAccuracyPercent =
      totalVotes > 0 ? Math.round((correctVotes / totalVotes) * 100) : 0;

    return {
      id: row.id,
      pin: row.pin,
      quizId: row.quizId,
      quizTitle: row.quiz?.title || "Paket Kuis",
      timerEnabled: row.timerEnabled,
      status: row.status,
      startedAt: row.startedAt,
      endedAt: row.endedAt,
      playerCount: row._count.players,
      roundCount: row._count.rounds,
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

// Handler GET /api/sessions/:id/export — mengunduh laporan Excel 2-sheet (.xlsx)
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
