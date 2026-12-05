import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../config/db.js";
import { env } from "../config/env.js";
import {
  BADGE_LABELS,
  BASE_CORRECT_POINTS,
  DEFAULT_EXPLORE_DURATION_SEC,
  MAX_EXPLORE_QUESTIONS,
  MAX_SPEED_BONUS,
  buildShuffledSoloChests,
  evaluateExploreBadges,
} from "../game/exploreEngine.js";
import {
  DEFAULT_COLOR_PALETTE_ID,
  parseColorPaletteInput,
} from "../game/roomManager.js";
import { generateSoloQuizFromNotes } from "../services/aiService.js";
import { awardStudentBadgesBatch } from "./analyticsController.js";

const BCRYPT_SALT_ROUNDS = 10;
const STUDENT_TOKEN_EXPIRY = "7d";

const studentRegisterSchema = z.object({
  name: z
    .string({ error: "Nama lengkap wajib diisi." })
    .trim()
    .min(2, "Nama minimal 2 karakter.")
    .max(50, "Nama maksimal 50 karakter."),
  email: z
    .string({ error: "Email wajib diisi." })
    .trim()
    .toLowerCase()
    .email("Format email tidak valid."),
  password: z
    .string({ error: "Kata sandi wajib diisi." })
    .min(6, "Kata sandi siswa minimal 6 karakter."),
  primaryColor: z.string().optional(),
  secondaryColor: z.string().optional(),
});

const studentLoginSchema = z.object({
  email: z
    .string({ error: "Email wajib diisi." })
    .trim()
    .toLowerCase()
    .email("Format email tidak valid."),
  password: z
    .string({ error: "Kata sandi wajib diisi." })
    .min(1, "Kata sandi wajib diisi."),
});

const updateProfileSchema = z
  .object({
    name: z
      .string({ error: "Nama wajib diisi." })
      .trim()
      .min(2, "Nama minimal 2 karakter.")
      .max(50, "Nama maksimal 50 karakter.")
      .optional(),
    email: z
      .string({ error: "Email tidak valid." })
      .trim()
      .toLowerCase()
      .email("Format email tidak valid.")
      .optional(),
    primaryColor: z.string().optional(),
    secondaryColor: z.string().optional(),
    currentPassword: z.string().optional().default(""),
    newPassword: z.string().optional().default(""),
  })
  .superRefine((data, ctx) => {
    if (data.newPassword && data.newPassword.length > 0) {
      if (!data.currentPassword || data.currentPassword.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["currentPassword"],
          message: "Kata sandi saat ini wajib diisi untuk mengganti kata sandi.",
        });
      }
      if (data.newPassword.length < 6) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["newPassword"],
          message: "Kata sandi baru minimal 6 karakter.",
        });
      }
    }
  });

const startSoloSchema = z.object({
  quizId: z.string({ error: "quizId wajib diisi." }).trim().min(1),
  durationSec: z.coerce.number().int().min(0).max(3600).optional(),
});

const completeSoloSchema = z.object({
  quizId: z.string({ error: "quizId wajib diisi." }).trim().min(1),
  nickname: z.string().trim().min(1).max(24).optional(),
  durationSec: z.coerce
    .number()
    .int()
    .min(0)
    .max(3600)
    .optional()
    .default(DEFAULT_EXPLORE_DURATION_SEC),
  finishTimeMs: z.coerce
    .number()
    .int()
    .min(0)
    .max(7_200_000)
    .nullable()
    .optional(),
  attempts: z
    .array(
      z.object({
        questionId: z.string().trim().min(1),
        anchorIndex: z.coerce.number().int().min(0).max(34),
        selectedOption: z.enum(["A", "B", "C", "D"]),
        remainingMs: z.coerce
          .number()
          .int()
          .min(0)
          .max(3_600_000)
          .optional()
          .default(0),
        answeredAtMs: z.coerce.number().int().min(0).optional(),
      })
    )
    .max(MAX_EXPLORE_QUESTIONS)
    .default([]),
});

const soloAiQuizSchema = z.object({
  title: z
    .string({ error: "Judul topik wajib diisi." })
    .trim()
    .min(3, "Judul topik minimal 3 karakter.")
    .max(100, "Judul topik maksimal 100 karakter."),
  notes: z
    .string({ error: "Catatan materi wajib diisi." })
    .trim()
    .min(30, "Catatan materi minimal 30 karakter agar AI dapat membuat soal.")
    .max(4000, "Catatan materi maksimal 4.000 karakter."),
  count: z.coerce
    .number({ error: "Jumlah soal wajib berupa angka." })
    .int()
    .min(3, "Jumlah soal minimal 3 butir.")
    .max(10, "Jumlah soal maksimal 10 butir.")
    .optional()
    .default(5),
  durationSec: z.number().int().min(60).max(3600).optional(),
});

function signStudentJwt(student) {
  return jwt.sign(
    { studentId: student.id, email: student.email, role: "student" },
    env.JWT_SECRET,
    { expiresIn: STUDENT_TOKEN_EXPIRY }
  );
}

function formatStudentPublic(student) {
  const badges = Array.isArray(student.badgesJson) ? student.badgesJson : [];
  return {
    id: student.id,
    name: student.name,
    email: student.email,
    primaryColor: student.primaryColor,
    secondaryColor: student.secondaryColor,
    colorPaletteId: `${student.primaryColor}|${student.secondaryColor}`,
    badges,
    createdAt: student.createdAt,
  };
}

// POST /api/students/register
export async function registerStudent(req, res) {
  const parsed = studentRegisterSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      success: false,
      error: firstIssue?.message || "Data pendaftaran siswa tidak valid.",
    });
  }

  const { name, email, password, primaryColor, secondaryColor } = parsed.data;
  const existing = await prisma.student.findUnique({ where: { email } });
  if (existing) {
    return res.status(409).json({
      success: false,
      error: "Email ini sudah terdaftar. Silakan masuk atau gunakan email lain.",
    });
  }

  const parsedPalette =
    primaryColor && secondaryColor
      ? parseColorPaletteInput({ primaryColor, secondaryColor })
      : parseColorPaletteInput(DEFAULT_COLOR_PALETTE_ID);

  const safePalette = parsedPalette || parseColorPaletteInput(DEFAULT_COLOR_PALETTE_ID);
  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

  const created = await prisma.student.create({
    data: {
      name,
      email,
      passwordHash,
      primaryColor: safePalette.primaryColor,
      secondaryColor: safePalette.secondaryColor,
      badgesJson: [],
    },
    select: {
      id: true,
      name: true,
      email: true,
      primaryColor: true,
      secondaryColor: true,
      badgesJson: true,
      createdAt: true,
    },
  });

  const token = signStudentJwt(created);
  return res.status(201).json({
    success: true,
    data: {
      token,
      student: formatStudentPublic(created),
    },
  });
}

// POST /api/students/login
export async function loginStudent(req, res) {
  const parsed = studentLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      success: false,
      error: firstIssue?.message || "Email dan kata sandi wajib diisi.",
    });
  }

  const { email, password } = parsed.data;
  const record = await prisma.student.findUnique({ where: { email } });
  if (!record) {
    return res.status(401).json({
      success: false,
      error: "Email atau kata sandi salah.",
    });
  }

  const valid = await bcrypt.compare(password, record.passwordHash);
  if (!valid) {
    return res.status(401).json({
      success: false,
      error: "Email atau kata sandi salah.",
    });
  }

  const token = signStudentJwt(record);
  return res.status(200).json({
    success: true,
    data: {
      token,
      student: formatStudentPublic(record),
    },
  });
}

export function buildStudentHistoryWhere(studentId) {
  return { studentId, hiddenByStudent: false };
}

export function buildStudentEvaluationsWhere(studentId) {
  return { studentId, hiddenByStudent: false };
}

// GET /api/students/me
export async function getStudentMe(req, res) {
  const agg = await prisma.sessionPlayer.aggregate({
    where: buildStudentHistoryWhere(req.student.id),
    _count: { _all: true },
    _max: { finalScore: true },
  });

  return res.status(200).json({
    success: true,
    data: {
      student: formatStudentPublic(req.student),
      summary: {
        totalSessions: agg._count?._all || 0,
        highestScore: agg._max?.finalScore || 0,
      },
    },
  });
}

// PUT / PATCH /api/students/profile
export async function updateStudentProfile(req, res) {
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      success: false,
      error: firstIssue?.message || "Data pembaruan profil tidak valid.",
    });
  }

  const currentRecord = await prisma.student.findUnique({
    where: { id: req.student.id },
  });
  if (!currentRecord) {
    return res.status(404).json({
      success: false,
      error: "Akun siswa tidak ditemukan.",
    });
  }

  const {
    name,
    email,
    primaryColor,
    secondaryColor,
    currentPassword,
    newPassword,
  } = parsed.data;
  const updateData = {};

  if (name) {
    updateData.name = name;
  }

  if (email && email !== currentRecord.email) {
    const existingOwner = await prisma.student.findUnique({ where: { email } });
    if (existingOwner && existingOwner.id !== currentRecord.id) {
      return res.status(409).json({
        success: false,
        error: "Email ini sudah terdaftar pada akun siswa lain.",
      });
    }
    updateData.email = email;
  }

  if (newPassword && newPassword.length > 0) {
    const validCurrent = await bcrypt.compare(
      currentPassword,
      currentRecord.passwordHash
    );
    if (!validCurrent) {
      return res.status(400).json({
        success: false,
        error: "Kata sandi saat ini tidak sesuai.",
      });
    }
    updateData.passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
  }

  if (primaryColor || secondaryColor) {
    const candidate = parseColorPaletteInput({
      primaryColor: primaryColor || currentRecord.primaryColor,
      secondaryColor: secondaryColor || currentRecord.secondaryColor,
    });
    if (!candidate) {
      return res.status(400).json({
        success: false,
        error: "Kombinasi warna karakter 8x8 tidak valid.",
      });
    }
    updateData.primaryColor = candidate.primaryColor;
    updateData.secondaryColor = candidate.secondaryColor;
  }

  const updated = await prisma.student.update({
    where: { id: req.student.id },
    data: updateData,
    select: {
      id: true,
      name: true,
      email: true,
      primaryColor: true,
      secondaryColor: true,
      badgesJson: true,
      createdAt: true,
    },
  });

  const token = signStudentJwt(updated);

  return res.status(200).json({
    success: true,
    data: {
      token,
      student: formatStudentPublic(updated),
    },
  });
}

// GET /api/students/history
export async function getStudentHistory(req, res) {
  const rows = await prisma.sessionPlayer.findMany({
    where: buildStudentHistoryWhere(req.student.id),
    orderBy: { session: { startedAt: "desc" } },
    take: 50,
    include: {
      session: {
        select: {
          id: true,
          pin: true,
          mode: true,
          isSolo: true,
          startedAt: true,
          endedAt: true,
          quiz: {
            select: {
              id: true,
              title: true,
            },
          },
        },
      },
      aiEvaluation: {
        select: {
          id: true,
          resultJson: true,
          createdAt: true,
        },
      },
    },
  });

  const history = rows.map((row) => {
    const totalAnswered = row.correctCount + row.wrongCount;
    const accuracyPercent =
      totalAnswered > 0 ? Math.round((row.correctCount / totalAnswered) * 100) : 0;

    return {
      sessionPlayerId: row.id,
      sessionId: row.sessionId,
      pin: row.session?.pin || "-",
      mode: row.session?.mode || "DECEPTION",
      isSolo: Boolean(row.session?.isSolo),
      quizTitle: row.session?.quiz?.title || "Paket Kuis",
      startedAt: row.session?.startedAt,
      endedAt: row.session?.endedAt,
      nickname: row.nickname,
      finalScore: row.finalScore,
      finalRank: row.finalRank,
      correctCount: row.correctCount,
      wrongCount: row.wrongCount,
      fooledOthersCount: row.fooledOthersCount,
      fooledByCount: row.fooledByCount,
      finishTimeMs: row.finishTimeMs,
      accuracyPercent,
      awardTitle: row.awardTitle,
      hasAiEvaluation: Boolean(row.aiEvaluation),
      aiEvaluation: row.aiEvaluation?.resultJson || null,
    };
  });

  return res.status(200).json({
    success: true,
    data: { history },
  });
}

// GET /api/students/evaluations
export async function getStudentEvaluations(req, res) {
  const rows = await prisma.aiEvaluation.findMany({
    where: buildStudentEvaluationsWhere(req.student.id),
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      session: {
        select: {
          id: true,
          pin: true,
          mode: true,
          isSolo: true,
          startedAt: true,
          quiz: { select: { title: true } },
        },
      },
      player: {
        select: {
          finalScore: true,
          finalRank: true,
          correctCount: true,
          wrongCount: true,
        },
      },
    },
  });

  const evaluations = rows.map((row) => ({
    id: row.id,
    sessionId: row.sessionId,
    sessionPlayerId: row.sessionPlayerId,
    mode: row.mode,
    isSolo: Boolean(row.session?.isSolo),
    quizTitle: row.session?.quiz?.title || "Paket Kuis",
    pin: row.session?.pin || "-",
    startedAt: row.session?.startedAt,
    finalScore: row.player?.finalScore ?? 0,
    finalRank: row.player?.finalRank ?? 0,
    result: row.resultJson,
    createdAt: row.createdAt,
  }));

  return res.status(200).json({
    success: true,
    data: { evaluations },
  });
}

// DELETE /api/students/history/:id — soft-delete SATU riwayat sesi di HP siswa (tidak mengubah data guru/sesi)
export async function deleteStudentHistoryItem(req, res) {
  const sessionPlayerId = String(req.params.id || "").trim();
  if (!sessionPlayerId) {
    return res.status(400).json({
      success: false,
      error: "ID riwayat sesi tidak valid.",
    });
  }

  const record = await prisma.sessionPlayer.findUnique({
    where: { id: sessionPlayerId },
    select: {
      id: true,
      studentId: true,
      hiddenByStudent: true,
    },
  });

  if (!record || record.hiddenByStudent) {
    return res.status(404).json({
      success: false,
      error: "Riwayat sesi tidak ditemukan.",
    });
  }

  if (record.studentId !== req.student.id) {
    return res.status(403).json({
      success: false,
      error: "Anda tidak memiliki izin menghapus riwayat sesi ini.",
    });
  }

  await prisma.$transaction([
    prisma.sessionPlayer.update({
      where: { id: record.id },
      data: { hiddenByStudent: true },
    }),
    prisma.aiEvaluation.updateMany({
      where: {
        sessionPlayerId: record.id,
        studentId: req.student.id,
      },
      data: { hiddenByStudent: true },
    }),
  ]);

  return res.status(200).json({
    success: true,
    data: {
      deletedId: record.id,
      hiddenByStudent: true,
    },
  });
}

// GET /api/students/solo/quizzes
export async function listSoloQuizzes(_req, res) {
  const rows = await prisma.quiz.findMany({
    where: {
      isTemplate: true,
      mode: "EXPLORATION",
    },
    orderBy: { createdAt: "asc" },
    include: {
      _count: { select: { questions: true } },
    },
  });

  const quizzes = rows.map((q) => ({
    id: q.id,
    title: q.title,
    description: q.description,
    mode: q.mode,
    questionCount: q._count?.questions ?? 0,
  }));

  return res.status(200).json({
    success: true,
    data: { quizzes },
  });
}

// POST /api/students/solo/start
export async function startSoloExploration(req, res) {
  const parsed = startSoloSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      success: false,
      error: firstIssue?.message || "Parameter Solo Exploration tidak valid.",
    });
  }

  const { quizId, durationSec } = parsed.data;
  const quiz = await prisma.quiz.findFirst({
    where: {
      id: quizId,
      isTemplate: true,
      mode: "EXPLORATION",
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
    return res.status(404).json({
      success: false,
      error: "Paket soal Eksplorasi template tidak ditemukan.",
    });
  }

  const safeDuration =
    durationSec === 0
      ? 0
      : Math.max(60, Math.min(3600, durationSec || DEFAULT_EXPLORE_DURATION_SEC));
  const chests = buildShuffledSoloChests(quiz.questions);

  return res.status(201).json({
    success: true,
    data: {
      pin: "SOLO",
      isSolo: true,
      quizId: quiz.id,
      quizTitle: quiz.title,
      totalQuestions: chests.length,
      durationSec: safeDuration,
      chests,
    },
  });
}

// POST /api/students/solo-ai-quiz — membuat kuis PG pribadi dari catatan siswa (maks 10 soal) untuk dimainkan lokal di HP
export async function createSoloAiQuiz(req, res) {
  const parsed = soloAiQuizSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      success: false,
      error: firstIssue?.message || "Parameter catatan Solo AI tidak valid.",
    });
  }

  const { title, notes, count, durationSec } = parsed.data;

  try {
    const draft = await generateSoloQuizFromNotes({ title, notes, count });

    // Disimpan dengan isTemplate: false dan teacherId: null agar tidak muncul di pustaka kuis guru
    const createdQuiz = await prisma.quiz.create({
      data: {
        title: draft.title,
        description: draft.description,
        mode: "EXPLORATION",
        isTemplate: false,
        teacherId: null,
        questions: {
          create: draft.questions.map((q, idx) => ({
            orderIndex: q.orderIndex || idx + 1,
            questionText: q.questionText,
            correctAnswer: q.correctAnswer,
            optionsJson: q.optionsJson,
            explanation: q.explanation || null,
          })),
        },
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

    const safeDuration =
      durationSec === 0
        ? 0
        : Math.max(60, Math.min(3600, durationSec || DEFAULT_EXPLORE_DURATION_SEC));
    const chests = buildShuffledSoloChests(createdQuiz.questions);

    return res.status(201).json({
      success: true,
      data: {
        pin: "SOLO",
        isSolo: true,
        quizId: createdQuiz.id,
        quizTitle: createdQuiz.title,
        totalQuestions: chests.length,
        durationSec: safeDuration,
        chests,
      },
    });
  } catch (err) {
    const status = err.status && err.status >= 400 && err.status < 600 ? err.status : 500;
    const message =
      status < 500 && err.message
        ? err.message
        : "Gagal menyusun soal latihan dari catatan Anda.";
    return res.status(status).json({
      success: false,
      error: message,
    });
  }
}

// POST /api/students/solo/complete — menyimpan hasil Solo Exploration lokal HP ke DB & hitung lencana
export async function completeSoloExploration(req, res) {
  const parsed = completeSoloSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      success: false,
      error: firstIssue?.message || "Data hasil Solo Exploration tidak valid.",
    });
  }

  const { quizId, nickname, durationSec, finishTimeMs, attempts } = parsed.data;
  const student = req.student;

  const quiz = await prisma.quiz.findFirst({
    where: {
      id: quizId,
      mode: "EXPLORATION",
      OR: [{ isTemplate: true }, { teacherId: null }],
    },
    include: {
      questions: {
        orderBy: { orderIndex: "asc" },
        select: {
          id: true,
          correctAnswer: true,
        },
      },
    },
  });

  if (!quiz || quiz.questions.length === 0) {
    return res.status(404).json({
      success: false,
      error: "Paket soal Solo Exploration tidak ditemukan.",
    });
  }

  const questionById = new Map(quiz.questions.map((q) => [q.id, q]));
  const totalQuestions = Math.min(MAX_EXPLORE_QUESTIONS, quiz.questions.length);
  const seenQuestionIds = new Set();
  const safeDurationSec =
    durationSec === 0 ? 0 : Math.max(60, Math.min(3600, durationSec));
  const totalDurationMs = Math.max(1000, safeDurationSec * 1000);

  let score = 0;
  let correctCount = 0;
  let wrongCount = 0;
  const normalizedAttempts = [];

  for (const att of attempts) {
    if (seenQuestionIds.has(att.questionId)) continue;
    const q = questionById.get(att.questionId);
    if (!q) continue;
    seenQuestionIds.add(att.questionId);

    const correctKey = String(q.correctAnswer || "").trim().toUpperCase();
    const isCorrect = att.selectedOption === correctKey;
    let pointsAwarded = 0;

    if (isCorrect) {
      let speedBonus = 0;
      if (safeDurationSec > 0) {
        const clampedRemaining = Math.max(
          0,
          Math.min(totalDurationMs, Number(att.remainingMs) || 0)
        );
        speedBonus = Math.round((clampedRemaining / totalDurationMs) * MAX_SPEED_BONUS);
      }
      pointsAwarded = BASE_CORRECT_POINTS + speedBonus;
      score += pointsAwarded;
      correctCount += 1;
    } else {
      wrongCount += 1;
    }

    normalizedAttempts.push({
      questionId: q.id,
      anchorIndex: att.anchorIndex,
      selectedOption: att.selectedOption,
      isCorrect,
      pointsAwarded,
      answeredAt: att.answeredAtMs ? new Date(att.answeredAtMs) : new Date(),
    });
  }

  const solvedCount = normalizedAttempts.length;
  const safeFinishTimeMs =
    finishTimeMs !== undefined && finishTimeMs !== null
      ? Math.max(0, finishTimeMs)
      : null;

  const badges = evaluateExploreBadges({
    rank: 1,
    score,
    correctCount,
    totalQuestions,
    solvedCount,
    finishTimeMs: safeFinishTimeMs,
    durationSec: safeDurationSec,
    totalPlayers: 1,
  });
  const awardTitle = badges[0] ? BADGE_LABELS[badges[0]] || badges[0] : null;
  const displayNickname = (nickname || student.name || "Penjelajah").slice(0, 24);
  const colorPaletteId = `${student.primaryColor || "#AC3232"}|${
    student.secondaryColor || "#F3F1D8"
  }`;

  const now = new Date();
  const startedAt =
    safeFinishTimeMs !== null ? new Date(now.getTime() - safeFinishTimeMs) : now;

  try {
    const saved = await prisma.$transaction(
      async (tx) => {
        const createdSession = await tx.gameSession.create({
          data: {
            pin: "SOLO",
            quizId: quiz.id,
            teacherId: null,
            mode: "EXPLORATION",
            isSolo: true,
            timerEnabled: safeDurationSec > 0,
            explorationConfig: {
              durationSec: safeDurationSec,
              localSolo: true,
            },
            status: "COMPLETED",
            startedAt,
            endedAt: now,
          },
        });

        const createdPlayer = await tx.sessionPlayer.create({
          data: {
            sessionId: createdSession.id,
            studentId: student.id,
            nickname: displayNickname,
            colorPaletteId,
            finalScore: score,
            finalRank: 1,
            correctCount,
            wrongCount,
            peekCount: 0,
            finishTimeMs: safeFinishTimeMs,
            awardTitle,
          },
        });

        if (normalizedAttempts.length > 0) {
          await tx.explorationAttempt.createMany({
            data: normalizedAttempts.map((a) => ({
              sessionId: createdSession.id,
              sessionPlayerId: createdPlayer.id,
              questionId: a.questionId,
              anchorIndex: a.anchorIndex,
              wasPeeked: false,
              selectedOption: a.selectedOption,
              isCorrect: a.isCorrect,
              pointsAwarded: a.pointsAwarded,
              answeredAt: a.answeredAt,
            })),
          });
        }

        if (badges.length > 0) {
          await awardStudentBadgesBatch(tx, new Map([[student.id, badges]]));
        }

        return {
          sessionId: createdSession.id,
          sessionPlayerId: createdPlayer.id,
        };
      },
      { timeout: 20_000, maxWait: 10_000 }
    );

    return res.status(201).json({
      success: true,
      data: {
        sessionId: saved.sessionId,
        sessionPlayerId: saved.sessionPlayerId,
        quizTitle: quiz.title,
        totalQuestions,
        personalFinal: {
          rank: 1,
          nickname: displayNickname,
          score,
          correctCount,
          wrongCount,
          solvedCount,
          totalQuestions,
          finishTimeMs: safeFinishTimeMs,
          awardTitle,
          badges,
        },
        newBadges: badges,
      },
    });
  } catch (err) {
    console.error("[CHRONICA] Gagal menyimpan hasil Solo Exploration:", err);
    return res.status(500).json({
      success: false,
      error: "Gagal menyimpan riwayat latihan Solo ke server.",
    });
  }
}
