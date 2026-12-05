import { z } from "zod";
import { prisma } from "../config/db.js";
import {
  generateQuizDraft,
  generateStudentEvaluation,
} from "../services/aiService.js";

const evaluateSessionSchema = z.object({
  sessionId: z.string({ error: "sessionId wajib diisi." }).trim().min(1),
  sessionPlayerId: z
    .string({ error: "sessionPlayerId wajib diisi." })
    .trim()
    .min(1),
});

const generateQuizSchema = z.object({
  mode: z.enum(["DECEPTION", "EXPLORATION"]),
  topic: z
    .string({ error: "Topik materi wajib diisi." })
    .trim()
    .min(3, "Topik materi minimal 3 karakter.")
    .max(120, "Topik materi maksimal 120 karakter."),
  level: z.enum(["SMA", "Mahasiswa"]).optional().default("SMA"),
  count: z.coerce
    .number({ error: "Jumlah soal wajib berupa angka." })
    .int()
    .min(5, "Jumlah soal minimal 5 butir.")
    .max(25, "Jumlah soal maksimal 25 butir."),
  difficulty: z.enum(["Mudah", "Sedang", "Sulit"]).optional().default("Sedang"),
});

// POST /api/ai/evaluate-session
export async function evaluateSession(req, res) {
  const parsed = evaluateSessionSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      success: false,
      error: firstIssue?.message || "Data permintaan evaluasi AI tidak valid.",
    });
  }

  const { sessionId, sessionPlayerId } = parsed.data;

  // 1. Muat detail performa pemain lebih dulu untuk verifikasi kepemilikan (anti-IDOR)
  const player = await prisma.sessionPlayer.findUnique({
    where: { id: sessionPlayerId },
    include: {
      session: {
        include: {
          quiz: { select: { id: true, title: true } },
        },
      },
      votes: {
        include: {
          roundLog: {
            include: {
              question: {
                select: {
                  questionText: true,
                  correctAnswer: true,
                },
              },
            },
          },
        },
      },
      explorationAttempts: {
        include: {
          question: {
            select: {
              questionText: true,
              correctAnswer: true,
              optionsJson: true,
            },
          },
        },
      },
    },
  });

  if (!player || player.sessionId !== sessionId) {
    return res.status(404).json({
      success: false,
      error: "Data pemain pada sesi tersebut tidak ditemukan.",
    });
  }

  // Jika record pemain terhubung ke akun siswa, wajib cocok dengan token pemanggil
  if (player.studentId && req.student?.id !== player.studentId) {
    return res.status(403).json({
      success: false,
      error: "Anda tidak memiliki akses ke evaluasi sesi milik pemain lain.",
    });
  }

  // 2. Cek cache permanen di tabel AiEvaluation (1x generate per pemain per sesi)
  const existing = await prisma.aiEvaluation.findUnique({
    where: { sessionPlayerId },
  });

  if (existing) {
    if (existing.sessionId !== sessionId) {
      return res.status(400).json({
        success: false,
        error: "sessionPlayerId tidak cocok dengan sessionId yang diberikan.",
      });
    }

    return res.status(200).json({
      success: true,
      data: {
        cached: true,
        mode: existing.mode,
        sessionId: existing.sessionId,
        sessionPlayerId: existing.sessionPlayerId,
        evaluation: existing.resultJson,
      },
    });
  }

  // Untuk pemain tamu (tanpa akun), cegah generate baru pada sesi lama (> 2 jam)
  if (!player.studentId && player.session?.endedAt) {
    const elapsedSinceEndMs = Date.now() - new Date(player.session.endedAt).getTime();
    if (elapsedSinceEndMs > 2 * 60 * 60 * 1000) {
      return res.status(403).json({
        success: false,
        error: "Sesi tamu telah berakhir terlalu lama untuk membuat evaluasi AI baru.",
      });
    }
  }

  const mode = player.session?.mode || "DECEPTION";
  const quizTitle = player.session?.quiz?.title || "Kuis CHRONICA";

  let wrongItems = [];
  let sampleTopics = [];

  if (mode === "EXPLORATION") {
    sampleTopics = player.explorationAttempts
      .map((a) => a.question?.questionText)
      .filter(Boolean);

    wrongItems = player.explorationAttempts
      .filter((a) => !a.isCorrect && a.question)
      .map((a) => {
        const opts = a.question.optionsJson || {};
        const studentChoiceText = a.selectedOption
          ? `${a.selectedOption}. ${opts[a.selectedOption] || ""}`
          : "Tidak dijawab";
        const correctKey = a.question.correctAnswer;
        const correctText = `${correctKey}. ${opts[correctKey] || ""}`;
        return {
          questionText: a.question.questionText,
          studentAnswer: studentChoiceText,
          correctAnswer: correctText,
        };
      });
  } else {
    sampleTopics = player.votes
      .map((v) => v.roundLog?.question?.questionText)
      .filter(Boolean);

    wrongItems = player.votes
      .filter((v) => !v.isCorrect && v.roundLog?.question)
      .map((v) => ({
        questionText: v.roundLog.question.questionText,
        studentAnswer: v.chosenText,
        correctAnswer: v.roundLog.question.correctAnswer,
      }));
  }

  const totalAnswered = player.correctCount + player.wrongCount;
  const accuracyPercent =
    totalAnswered > 0 ? Math.round((player.correctCount / totalAnswered) * 100) : 0;

  try {
    const evaluation = await generateStudentEvaluation({
      quizTitle,
      mode,
      nickname: player.nickname,
      stats: {
        correctCount: player.correctCount,
        wrongCount: player.wrongCount,
        finalScore: player.finalScore,
        accuracyPercent,
      },
      wrongItems,
      sampleTopics,
    });

    // Jangan pernah mengklaim data tamu ke akun siswa lain yang kebetulan login
    const linkedStudentId = player.studentId || null;

    await prisma.aiEvaluation.create({
      data: {
        sessionId: player.sessionId,
        sessionPlayerId: player.id,
        studentId: linkedStudentId,
        mode,
        resultJson: evaluation,
      },
    });

    return res.status(200).json({
      success: true,
      data: {
        cached: false,
        mode,
        sessionId: player.sessionId,
        sessionPlayerId: player.id,
        evaluation,
      },
    });
  } catch (err) {
    if (err?.code === "P2002") {
      const raced = await prisma.aiEvaluation.findUnique({
        where: { sessionPlayerId: player.id },
      });
      if (raced && raced.sessionId === player.sessionId) {
        return res.status(200).json({
          success: true,
          data: {
            cached: true,
            mode: raced.mode,
            sessionId: raced.sessionId,
            sessionPlayerId: raced.sessionPlayerId,
            evaluation: raced.resultJson,
          },
        });
      }
    }

    const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
    const message =
      status < 500 && err.message
        ? err.message
        : "Gagal membuat evaluasi AI. Silakan coba kembali.";
    return res.status(status).json({
      success: false,
      error: message,
    });
  }
}

// POST /api/ai/generate-quiz
export async function generateQuizByAi(req, res) {
  const parsed = generateQuizSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      success: false,
      error: firstIssue?.message || "Parameter generator soal AI tidak valid.",
    });
  }

  try {
    const draft = await generateQuizDraft(parsed.data);
    return res.status(200).json({
      success: true,
      data: { draft },
    });
  } catch (err) {
    const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
    const message =
      status < 500 && err.message
        ? err.message
        : "Gagal membuat draf soal dengan AI.";
    return res.status(status).json({
      success: false,
      error: message,
    });
  }
}
