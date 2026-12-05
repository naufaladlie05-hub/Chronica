import { z } from "zod";
import { prisma } from "../config/db.js";
import {
  generateExplorationTemplateWorkbookBuffer,
  generateTemplateWorkbookBuffer,
  parseExplorationQuizFileBuffer,
  parseQuizFileBuffer,
} from "../utils/excelHelper.js";

const QUESTION_SELECT = {
  id: true,
  orderIndex: true,
  questionText: true,
  correctAnswer: true,
  optionsJson: true,
  explanation: true,
};

// Skema validasi metadata paket soal yang diunggah guru
const uploadMetadataSchema = z.object({
  title: z
    .string({ error: "Judul paket soal wajib diisi." })
    .trim()
    .min(3, "Judul paket soal minimal 3 karakter.")
    .max(120, "Judul paket soal maksimal 120 karakter."),
  description: z
    .string()
    .trim()
    .max(300, "Deskripsi singkat maksimal 300 karakter.")
    .optional()
    .default(""),
  mode: z.enum(["DECEPTION", "EXPLORATION"]).optional().default("DECEPTION"),
});

// Skema validasi tiap butir soal Mode Tipu-Tipu
const deceptionQuestionSchema = z.object({
  id: z.string().trim().min(1).optional(),
  questionText: z
    .string({ error: "Teks pertanyaan wajib diisi." })
    .trim()
    .min(1, "Teks pertanyaan wajib diisi.")
    .max(500, "Panjang pertanyaan maksimal 500 karakter."),
  correctAnswer: z
    .string({ error: "Jawaban benar wajib diisi." })
    .trim()
    .min(1, "Jawaban benar wajib diisi.")
    .max(80, "Panjang jawaban benar maksimal 80 karakter."),
  explanation: z
    .string()
    .trim()
    .max(500, "Panjang pembahasan maksimal 500 karakter.")
    .nullable()
    .optional()
    .default(""),
});

// Skema validasi tiap butir soal Mode Eksplorasi PG (A-D)
const explorationQuestionSchema = z.object({
  id: z.string().trim().min(1).optional(),
  questionText: z
    .string({ error: "Teks pertanyaan wajib diisi." })
    .trim()
    .min(1, "Teks pertanyaan wajib diisi.")
    .max(500, "Panjang pertanyaan maksimal 500 karakter."),
  optionsJson: z.object({
    A: z.string().trim().min(1, "Opsi A wajib diisi.").max(200),
    B: z.string().trim().min(1, "Opsi B wajib diisi.").max(200),
    C: z.string().trim().min(1, "Opsi C wajib diisi.").max(200),
    D: z.string().trim().min(1, "Opsi D wajib diisi.").max(200),
  }),
  correctAnswer: z.enum(["A", "B", "C", "D"], {
    error: "Kunci jawaban Eksplorasi harus berupa huruf A, B, C, atau D.",
  }),
  explanation: z
    .string()
    .trim()
    .max(500, "Panjang pembahasan maksimal 500 karakter.")
    .nullable()
    .optional()
    .default(""),
});

function validateQuestionsByMode(mode, rawQuestions) {
  if (mode === "EXPLORATION") {
    return z
      .array(explorationQuestionSchema, { error: "Daftar soal wajib berupa array." })
      .min(1, "Minimal harus ada 1 butir soal.")
      .max(25, "Mode Eksplorasi mendukung maksimal 25 butir soal per paket.")
      .safeParse(rawQuestions);
  }
  return z
    .array(deceptionQuestionSchema, { error: "Daftar soal wajib berupa array." })
    .min(1, "Minimal harus ada 1 butir soal.")
    .max(25, "Jumlah soal maksimal 25 butir per paket.")
    .safeParse(rawQuestions);
}

// Helper untuk menyeragamkan format JSON paket soal yang dikirim ke frontend
function formatQuizResponse(row) {
  return {
    id: row.id,
    title: row.title,
    description: row.description,
    mode: row.mode || "DECEPTION",
    isTemplate: row.isTemplate,
    createdAt: row.createdAt,
    questionCount: row._count?.questions ?? row.questions?.length ?? 0,
    sessionCount: row._count?.sessions ?? 0,
    questions: row.questions || [],
  };
}

// Handler GET /api/quizzes — mengambil daftar paket template bawaan dan paket milik guru aktif
export async function listQuizzes(req, res) {
  const modeFilter = req.query?.mode;
  const whereClause = {
    OR: [{ isTemplate: true }, { teacherId: req.teacher.id }],
    ...(modeFilter === "DECEPTION" || modeFilter === "EXPLORATION"
      ? { mode: modeFilter }
      : {}),
  };

  const rows = await prisma.quiz.findMany({
    where: whereClause,
    orderBy: [{ isTemplate: "desc" }, { createdAt: "desc" }],
    include: {
      questions: {
        orderBy: { orderIndex: "asc" },
        select: QUESTION_SELECT,
      },
      _count: {
        select: {
          questions: true,
          sessions: true,
        },
      },
    },
  });

  return res.status(200).json({
    success: true,
    data: { quizzes: rows.map(formatQuizResponse) },
  });
}

// Handler GET /api/quizzes/template-download — mengunduh template Excel Mode Tipu-Tipu
export async function downloadTemplate(_req, res) {
  const buffer = await generateTemplateWorkbookBuffer();

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader(
    "Content-Disposition",
    'attachment; filename="template_soal_chronica.xlsx"'
  );
  return res.send(buffer);
}

// Handler GET /api/quizzes/template/exploration — mengunduh template Excel Mode Eksplorasi PG (A-D)
export async function downloadExplorationTemplate(_req, res) {
  const buffer = await generateExplorationTemplateWorkbookBuffer();

  res.setHeader(
    "Content-Type",
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
  );
  res.setHeader(
    "Content-Disposition",
    'attachment; filename="template_eksplorasi_pg_chronica.xlsx"'
  );
  return res.send(buffer);
}

// Handler POST /api/quizzes — menyimpan paket soal baru dari JSON (hasil Generator AI / editor)
export async function createQuiz(req, res) {
  const parsedMeta = uploadMetadataSchema.safeParse(req.body);
  if (!parsedMeta.success) {
    const firstIssue = parsedMeta.error.issues[0];
    return res.status(400).json({
      success: false,
      error: firstIssue?.message || "Metadata paket soal tidak valid.",
    });
  }

  const { title, description, mode } = parsedMeta.data;
  const parsedQuestions = validateQuestionsByMode(mode, req.body?.questions);
  if (!parsedQuestions.success) {
    const firstIssue = parsedQuestions.error.issues[0];
    return res.status(400).json({
      success: false,
      error: firstIssue?.message || "Daftar soal tidak valid.",
    });
  }

  const created = await prisma.quiz.create({
    data: {
      title,
      description: description || null,
      mode,
      isTemplate: false,
      teacherId: req.teacher.id,
      questions: {
        create: parsedQuestions.data.map((q, idx) => ({
          orderIndex: idx + 1,
          questionText: q.questionText,
          correctAnswer: q.correctAnswer,
          optionsJson: mode === "EXPLORATION" ? q.optionsJson : null,
          explanation: q.explanation ? q.explanation : null,
        })),
      },
    },
    include: {
      questions: {
        orderBy: { orderIndex: "asc" },
        select: QUESTION_SELECT,
      },
      _count: {
        select: { questions: true, sessions: true },
      },
    },
  });

  return res.status(201).json({
    success: true,
    data: { quiz: formatQuizResponse(created) },
  });
}

// Handler POST /api/quizzes/upload — mem-parse file .xlsx/.csv sesuai mode dan menyimpannya ke database
export async function uploadQuiz(req, res) {
  if (!req.file) {
    return res.status(400).json({
      success: false,
      error: "File soal (.xlsx atau .csv) wajib dilampirkan.",
    });
  }

  const parsedMeta = uploadMetadataSchema.safeParse(req.body);
  if (!parsedMeta.success) {
    const firstIssue = parsedMeta.error.issues[0];
    return res.status(400).json({
      success: false,
      error: firstIssue?.message || "Metadata paket soal tidak valid.",
    });
  }

  const { title, description, mode } = parsedMeta.data;

  let parsedQuestions;
  try {
    parsedQuestions =
      mode === "EXPLORATION"
        ? await parseExplorationQuizFileBuffer(req.file.buffer, req.file.originalname)
        : await parseQuizFileBuffer(req.file.buffer, req.file.originalname);
  } catch (err) {
    return res.status(400).json({
      success: false,
      error: err.message || "Gagal membaca isi file soal.",
    });
  }

  const created = await prisma.quiz.create({
    data: {
      title,
      description: description || null,
      mode,
      isTemplate: false,
      teacherId: req.teacher.id,
      questions: {
        create: parsedQuestions,
      },
    },
    include: {
      questions: {
        orderBy: { orderIndex: "asc" },
        select: QUESTION_SELECT,
      },
      _count: {
        select: {
          questions: true,
          sessions: true,
        },
      },
    },
  });

  return res.status(201).json({
    success: true,
    data: { quiz: formatQuizResponse(created) },
  });
}

// Handler PUT /api/quizzes/:id — memperbarui judul, deskripsi, dan daftar soal paket kustom milik guru
export async function updateQuiz(req, res) {
  const { id } = req.params;

  const existingQuiz = await prisma.quiz.findUnique({
    where: { id },
    include: {
      questions: {
        select: {
          id: true,
          _count: { select: { roundLogs: true, explorationAttempts: true } },
        },
      },
    },
  });

  if (!existingQuiz) {
    return res.status(404).json({
      success: false,
      error: "Paket soal tidak ditemukan.",
    });
  }

  if (existingQuiz.isTemplate) {
    return res.status(403).json({
      success: false,
      error:
        "Paket soal template bawaan sistem tidak dapat diedit langsung. Gunakan fitur Duplikat & Edit.",
    });
  }

  if (existingQuiz.teacherId !== req.teacher.id) {
    return res.status(403).json({
      success: false,
      error: "Anda tidak memiliki izin mengedit paket soal ini.",
    });
  }

  const metaParsed = uploadMetadataSchema
    .omit({ mode: true })
    .extend({
      description: z
        .string()
        .trim()
        .max(300, "Deskripsi singkat maksimal 300 karakter.")
        .nullable()
        .optional()
        .default(""),
    })
    .safeParse(req.body);

  if (!metaParsed.success) {
    const firstIssue = metaParsed.error.issues[0];
    return res.status(400).json({
      success: false,
      error: firstIssue?.message || "Metadata paket soal tidak valid.",
    });
  }

  const quizMode = existingQuiz.mode || "DECEPTION";
  const questionsParsed = validateQuestionsByMode(quizMode, req.body?.questions);
  if (!questionsParsed.success) {
    const firstIssue = questionsParsed.error.issues[0];
    return res.status(400).json({
      success: false,
      error: firstIssue?.message || "Data perubahan paket soal tidak valid.",
    });
  }

  const { title, description } = metaParsed.data;
  const questions = questionsParsed.data;
  const existingMap = new Map(existingQuiz.questions.map((q) => [q.id, q]));

  const retainedIds = new Set(
    questions
      .map((item) => item.id)
      .filter((itemId) => itemId && existingMap.has(itemId))
  );

  const questionsToDelete = existingQuiz.questions.filter(
    (q) => !retainedIds.has(q.id)
  );

  const lockedQuestion = questionsToDelete.find(
    (q) => q._count.roundLogs > 0 || q._count.explorationAttempts > 0
  );
  if (lockedQuestion) {
    return res.status(409).json({
      success: false,
      error:
        "Butir soal yang sudah memiliki riwayat sesi permainan tidak dapat dihapus. Gunakan fitur Duplikat & Edit untuk membuat versi baru.",
    });
  }

  const updated = await prisma.$transaction(async (tx) => {
    if (questionsToDelete.length > 0) {
      await tx.question.deleteMany({
        where: {
          id: { in: questionsToDelete.map((q) => q.id) },
          quizId: existingQuiz.id,
        },
      });
    }

    await tx.quiz.update({
      where: { id: existingQuiz.id },
      data: {
        title,
        description: description ? description : null,
      },
    });

    for (let index = 0; index < questions.length; index += 1) {
      const item = questions[index];
      const orderIndex = index + 1;
      const payload = {
        orderIndex,
        questionText: item.questionText,
        correctAnswer: item.correctAnswer,
        optionsJson: quizMode === "EXPLORATION" ? item.optionsJson : null,
        explanation: item.explanation ? item.explanation : null,
      };

      if (item.id && existingMap.has(item.id)) {
        await tx.question.update({
          where: { id: item.id },
          data: payload,
        });
      } else {
        await tx.question.create({
          data: {
            quizId: existingQuiz.id,
            ...payload,
          },
        });
      }
    }

    return tx.quiz.findUnique({
      where: { id: existingQuiz.id },
      include: {
        questions: {
          orderBy: { orderIndex: "asc" },
          select: QUESTION_SELECT,
        },
        _count: {
          select: {
            questions: true,
            sessions: true,
          },
        },
      },
    });
  });

  return res.status(200).json({
    success: true,
    data: { quiz: formatQuizResponse(updated) },
  });
}

// Handler POST /api/quizzes/:id/duplicate — menyalin template bawaan/kuis menjadi paket kustom milik guru
export async function duplicateQuiz(req, res) {
  const { id } = req.params;

  const source = await prisma.quiz.findUnique({
    where: { id },
    include: {
      questions: {
        orderBy: { orderIndex: "asc" },
        select: {
          questionText: true,
          correctAnswer: true,
          optionsJson: true,
          explanation: true,
        },
      },
    },
  });

  if (!source) {
    return res.status(404).json({
      success: false,
      error: "Paket soal sumber tidak ditemukan.",
    });
  }

  if (!source.isTemplate && source.teacherId !== req.teacher.id) {
    return res.status(403).json({
      success: false,
      error: "Anda tidak memiliki izin menduplikasi paket soal ini.",
    });
  }

  if (!source.questions.length) {
    return res.status(400).json({
      success: false,
      error: "Paket soal sumber tidak memiliki butir pertanyaan.",
    });
  }

  const suffix = " (Salinan)";
  const maxBaseLen = 120 - suffix.length;
  const copyTitle = `${source.title.slice(0, maxBaseLen)}${suffix}`;

  const duplicated = await prisma.quiz.create({
    data: {
      title: copyTitle,
      description: source.description,
      mode: source.mode || "DECEPTION",
      isTemplate: false,
      teacherId: req.teacher.id,
      questions: {
        create: source.questions.map((q, index) => ({
          orderIndex: index + 1,
          questionText: q.questionText,
          correctAnswer: q.correctAnswer,
          optionsJson: q.optionsJson ?? undefined,
          explanation: q.explanation,
        })),
      },
    },
    include: {
      questions: {
        orderBy: { orderIndex: "asc" },
        select: QUESTION_SELECT,
      },
      _count: {
        select: {
          questions: true,
          sessions: true,
        },
      },
    },
  });

  return res.status(201).json({
    success: true,
    data: { quiz: formatQuizResponse(duplicated) },
  });
}

// Handler DELETE /api/quizzes/:id — menghapus paket soal kustom milik guru sendiri
export async function deleteQuiz(req, res) {
  const { id } = req.params;

  const quiz = await prisma.quiz.findUnique({
    where: { id },
    include: {
      _count: { select: { sessions: true } },
    },
  });

  if (!quiz) {
    return res.status(404).json({
      success: false,
      error: "Paket soal tidak ditemukan.",
    });
  }

  if (quiz.isTemplate) {
    return res.status(403).json({
      success: false,
      error: "Paket soal template bawaan sistem tidak dapat dihapus.",
    });
  }

  if (quiz.teacherId !== req.teacher.id) {
    return res.status(403).json({
      success: false,
      error: "Anda tidak memiliki izin menghapus paket soal ini.",
    });
  }

  if (quiz._count.sessions > 0) {
    return res.status(409).json({
      success: false,
      error:
        "Paket soal ini sudah pernah dipakai pada sesi permainan sehingga tidak dapat dihapus.",
    });
  }

  await prisma.quiz.delete({ where: { id: quiz.id } });

  return res.status(200).json({
    success: true,
    data: { deletedId: quiz.id },
  });
}
