import { GoogleGenAI, Type } from "@google/genai";
import { z } from "zod";
import { env } from "../config/env.js";

// Skema Zod untuk memvalidasi ulang JSON keluaran Gemini pada Evaluasi Siswa
const evaluationResultSchema = z.object({
  ringkasan_performa: z.string().trim().min(5).max(600),
  topik_perlu_diperkuat: z.array(z.string().trim().min(2).max(160)).max(3),
  materi_ringkas: z.string().trim().min(10).max(1500),
});

// Skema Zod untuk memvalidasi ulang draf soal Mode Tipu-Tipu dari Gemini
const deceptionDraftSchema = z.object({
  rejected: z.boolean().optional().default(false),
  rejectionReason: z.string().optional().default(""),
  title: z.string().trim().min(3).max(120).optional().default(""),
  description: z.string().trim().max(300).optional().default(""),
  questions: z
    .array(
      z.object({
        questionText: z.string().trim().min(3).max(500),
        correctAnswer: z.string().trim().min(1).max(80),
        explanation: z.string().trim().max(500).optional().default(""),
      })
    )
    .optional()
    .default([]),
});

// Skema Zod untuk memvalidasi ulang draf soal Mode Eksplorasi PG A-D dari Gemini
const explorationDraftSchema = z.object({
  rejected: z.boolean().optional().default(false),
  rejectionReason: z.string().optional().default(""),
  title: z.string().trim().min(3).max(120).optional().default(""),
  description: z.string().trim().max(300).optional().default(""),
  questions: z
    .array(
      z.object({
        questionText: z.string().trim().min(3).max(500),
        options: z.object({
          A: z.string().trim().min(1).max(200),
          B: z.string().trim().min(1).max(200),
          C: z.string().trim().min(1).max(200),
          D: z.string().trim().min(1).max(200),
        }),
        correctOption: z.enum(["A", "B", "C", "D"]),
        explanation: z.string().trim().max(500).optional().default(""),
      })
    )
    .optional()
    .default([]),
});

// Membuat client Gemini secara lazy agar server tetap hidup walau GEMINI_API_KEY belum diisi
function getGeminiClient() {
  const apiKey = String(env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    const err = new Error("GEMINI_API_KEY belum dikonfigurasi di .env");
    err.status = 503;
    throw err;
  }
  return new GoogleGenAI({ apiKey });
}

function getModelName() {
  return (
    String(env.GEMINI_MODEL || "gemini-3.5-flash-lite").trim() ||
    "gemini-3.5-flash-lite"
  );
}

// Mengecek apakah error Gemini bersifat sementara (503, 429, atau jaringan) sehingga layak di-retry
function isRetryableGeminiError(err) {
  const rawMsg = String(err?.message || "");
  let code = Number(err?.status || err?.statusCode || 0);

  if (!code) {
    try {
      const jsonStart = rawMsg.indexOf("{");
      if (jsonStart !== -1) {
        const parsed = JSON.parse(rawMsg.slice(jsonStart));
        if (parsed?.error?.code) {
          code = Number(parsed.error.code);
        }
      }
    } catch {
      // Abaikan jika bukan JSON
    }
  }

  // Jangan retry untuk error permanen klien (400, 401, 403, 404)
  if ([400, 401, 403, 404].includes(code)) {
    return false;
  }

  if (code === 503 || code === 429) {
    return true;
  }

  const lower = rawMsg.toLowerCase();
  return (
    lower.includes("503") ||
    lower.includes("429") ||
    lower.includes("unavailable") ||
    lower.includes("overloaded") ||
    lower.includes("resource_exhausted") ||
    lower.includes("fetch failed") ||
    lower.includes("etimedout") ||
    lower.includes("econnreset")
  );
}

// Menjalankan pemanggilan Gemini dengan auto-retry exponential backoff (maks 3 percobaan: 1.5s -> 3s)
async function callGeminiWithRetry(
  operationFn,
  { maxAttempts = 3, baseDelayMs = 1500 } = {}
) {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await operationFn();
    } catch (err) {
      lastError = err;
      const shouldRetry =
        attempt < maxAttempts && isRetryableGeminiError(err);
      if (!shouldRetry) {
        throw formatGeminiApiError(err);
      }

      const delayMs = baseDelayMs * Math.pow(2, attempt - 1);
      console.warn(
        `[CHRONICA AI] Percobaan ${attempt}/${maxAttempts} gagal sementara, mengulang dalam ${delayMs}ms...`
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw formatGeminiApiError(lastError);
}

// Mengubah error mentah dari SDK Google GenAI (termasuk string JSON) menjadi pesan ramah Bahasa Indonesia
function formatGeminiApiError(err) {
  console.error("[CHRONICA AI Error]", err?.status || err?.statusCode || "", err?.message || err);

  if (
    err?.status &&
    err.status >= 400 &&
    err.status < 600 &&
    !String(err.message || "").includes("{")
  ) {
    return err;
  }

  const rawMsg = String(err?.message || "");
  let code = Number(err?.status || err?.statusCode || 0);
  let apiMessage = rawMsg;

  try {
    const jsonStart = rawMsg.indexOf("{");
    if (jsonStart !== -1) {
      const parsed = JSON.parse(rawMsg.slice(jsonStart));
      if (parsed?.error) {
        code = Number(parsed.error.code || code);
        apiMessage = String(parsed.error.message || apiMessage);
      }
    }
  } catch {
    // Gunakan pesan asli bila bukan JSON
  }

  const lower = apiMessage.toLowerCase();
  let friendlyMessage = "Layanan Gemini AI sedang tidak dapat diakses. Silakan coba beberapa saat lagi.";
  let httpStatus = 502;

  if (code === 401 || code === 403 || lower.includes("api key") || lower.includes("permission")) {
    friendlyMessage = "GEMINI_API_KEY tidak valid atau belum memiliki izin akses model Gemini.";
    httpStatus = 503;
  } else if (code === 404 || lower.includes("no longer available") || lower.includes("not found")) {
    friendlyMessage = `Model Gemini (${getModelName()}) tidak tersedia. Perbarui GEMINI_MODEL di .env (misal gemini-3.5-flash-lite).`;
    httpStatus = 502;
  } else if (code === 429 || lower.includes("quota") || lower.includes("rate limit") || lower.includes("resource_exhausted")) {
    friendlyMessage = "Kuota atau batas permintaan Gemini AI sementara penuh. Tunggu beberapa saat lalu coba kembali.";
    httpStatus = 429;
  } else if (code === 503 || lower.includes("unavailable") || lower.includes("overloaded")) {
    friendlyMessage = "Server Gemini AI sedang sibuk sementara. Silakan coba beberapa saat lagi.";
    httpStatus = 503;
  } else if (code === 400 || lower.includes("invalid argument")) {
    friendlyMessage = "Permintaan tidak dapat diproses oleh layanan AI. Periksa topik atau data soal Anda.";
    httpStatus = 400;
  } else if (lower.includes("fetch failed") || lower.includes("etimedout") || lower.includes("econnreset")) {
    friendlyMessage = "Gagal terhubung ke server Gemini AI. Periksa koneksi internet server.";
    httpStatus = 502;
  }

  const wrapped = new Error(friendlyMessage);
  wrapped.status = httpStatus;
  return wrapped;
}

function safeParseJsonResponse(rawText) {
  try {
    const cleaned = String(rawText || "")
      .trim()
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```$/i, "")
      .trim();
    return JSON.parse(cleaned);
  } catch {
    const err = new Error("Respons AI tidak berupa JSON yang valid. Silakan coba ulangi.");
    err.status = 502;
    throw err;
  }
}

// 1. Evaluasi & Ringkasan Materi Pasca-Main untuk Siswa (berlaku DECEPTION & EXPLORATION)
export async function generateStudentEvaluation({
  quizTitle,
  mode,
  nickname,
  stats,
  wrongItems = [],
  sampleTopics = [],
}) {
  const ai = getGeminiClient();

  const compactContext = {
    kuis: String(quizTitle || "Kuis CHRONICA").slice(0, 120),
    mode: mode === "EXPLORATION" ? "Mode Eksplorasi 2D (PG)" : "Mode Tipu-Tipu",
    siswa: String(nickname || "Siswa").slice(0, 32),
    statistik: {
      benar: Number(stats?.correctCount || 0),
      salah: Number(stats?.wrongCount || 0),
      skor: Number(stats?.finalScore || 0),
      akurasi_persen: Number(stats?.accuracyPercent || 0),
    },
    // Jika 100% benar, kirim ringkasan topik saja agar sangat hemat token
    ...(wrongItems.length === 0
      ? { catatan: "Siswa menjawab semua soal dengan benar.", topik_dikuasai: sampleTopics.slice(0, 3) }
      : {
          soal_perlu_diperkuat: wrongItems.slice(0, 8).map((item) => ({
            pertanyaan: String(item.questionText || "").slice(0, 180),
            jawaban_siswa: String(item.studentAnswer || "-").slice(0, 80),
            jawaban_benar: String(item.correctAnswer || "-").slice(0, 80),
          })),
        }),
  };

  const response = await callGeminiWithRetry(() =>
    ai.models.generateContent({
      model: getModelName(),
      contents: JSON.stringify(compactContext),
      config: {
        systemInstruction:
          "Anda adalah evaluator pendidikan CHRONICA. Hanya bahas materi dari daftar soal yang diberikan. Dilarang membahas topik luar, dilarang memberi basa-basi pembuka/penutup, jawab dalam Bahasa Indonesia ringkas untuk siswa SMA/Mahasiswa.",
        temperature: 0.3,
        maxOutputTokens: 450,
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            ringkasan_performa: {
              type: Type.STRING,
              description: "Apresiasi singkat dan skor akurasi maksimal 2 kalimat.",
            },
            topik_perlu_diperkuat: {
              type: Type.ARRAY,
              description: "Maksimal 3 poin konsep spesifik yang perlu diperkuat.",
              items: { type: Type.STRING },
            },
            materi_ringkas: {
              type: Type.STRING,
              description:
                "Penjelasan ulang ringkas (maksimal 120 kata) beserta 1 tips cepat mengingatnya.",
            },
          },
          required: [
            "ringkasan_performa",
            "topik_perlu_diperkuat",
            "materi_ringkas",
          ],
        },
      },
    })
  );

  const parsedJson = safeParseJsonResponse(response.text);
  const validated = evaluationResultSchema.safeParse(parsedJson);
  if (!validated.success) {
    const err = new Error("Format respons evaluasi AI tidak sesuai skema.");
    err.status = 502;
    throw err;
  }

  return validated.data;
}

// 2. Generator Soal AI untuk Guru (DECEPTION atau EXPLORATION, 5-25 soal)
export async function generateQuizDraft({
  mode,
  topic,
  level,
  count,
  difficulty,
}) {
  const ai = getGeminiClient();
  const isExploration = mode === "EXPLORATION";
  const maxOutputTokens = Math.min(3200, 120 * count + 200);

  const promptPayload = {
    mode: isExploration ? "EXPLORATION (Pilihan Ganda A-D)" : "DECEPTION (Isian Singkat <= 80 karakter)",
    topik: topic,
    jenjang: level,
    jumlah_soal: count,
    tingkat_kesulitan: difficulty,
    aturan: isExploration
      ? "Setiap soal wajib memiliki tepat 4 opsi A, B, C, D, kunci_jawaban huruf A/B/C/D, dan pembahasan singkat."
      : "Setiap soal berupa fakta/konsep padat dengan correctAnswer singkat (1-4 kata, maksimal 80 karakter) agar cocok untuk permainan tipu-tipu.",
  };

  const responseSchema = isExploration
    ? {
        type: Type.OBJECT,
        properties: {
          rejected: { type: Type.BOOLEAN },
          rejectionReason: { type: Type.STRING },
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                questionText: { type: Type.STRING },
                options: {
                  type: Type.OBJECT,
                  properties: {
                    A: { type: Type.STRING },
                    B: { type: Type.STRING },
                    C: { type: Type.STRING },
                    D: { type: Type.STRING },
                  },
                  required: ["A", "B", "C", "D"],
                },
                correctOption: { type: Type.STRING },
                explanation: { type: Type.STRING },
              },
              required: ["questionText", "options", "correctOption", "explanation"],
            },
          },
        },
        required: ["rejected", "title", "questions"],
      }
    : {
        type: Type.OBJECT,
        properties: {
          rejected: { type: Type.BOOLEAN },
          rejectionReason: { type: Type.STRING },
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                questionText: { type: Type.STRING },
                correctAnswer: { type: Type.STRING },
                explanation: { type: Type.STRING },
              },
              required: ["questionText", "correctAnswer", "explanation"],
            },
          },
        },
        required: ["rejected", "title", "questions"],
      };

  const response = await callGeminiWithRetry(() =>
    ai.models.generateContent({
      model: getModelName(),
      contents: JSON.stringify(promptPayload),
      config: {
        systemInstruction: `Anda adalah pembuat soal pendidikan CHRONICA. Buat tepat ${count} soal akurat dan edukatif dalam Bahasa Indonesia. Jika topik tidak pantas/non-edukatif, kembalikan rejected: true beserta rejectionReason.`,
        temperature: 0.4,
        maxOutputTokens,
        responseMimeType: "application/json",
        responseSchema,
      },
    })
  );

  const rawJson = safeParseJsonResponse(response.text);
  if (rawJson?.rejected) {
    const err = new Error(
      rawJson.rejectionReason ||
        "Topik tidak memenuhi standar konten edukatif CHRONICA."
    );
    err.status = 400;
    throw err;
  }

  // Sanitasi panjang string sebelum validasi Zod final
  if (Array.isArray(rawJson?.questions)) {
    rawJson.questions = rawJson.questions.slice(0, count).map((q) => {
      if (isExploration) {
        const opts = q.options || {};
        return {
          questionText: String(q.questionText || "").trim().slice(0, 500),
          options: {
            A: String(opts.A || "").trim().slice(0, 200),
            B: String(opts.B || "").trim().slice(0, 200),
            C: String(opts.C || "").trim().slice(0, 200),
            D: String(opts.D || "").trim().slice(0, 200),
          },
          correctOption: String(q.correctOption || "A").trim().toUpperCase(),
          explanation: String(q.explanation || "").trim().slice(0, 500),
        };
      }
      return {
        questionText: String(q.questionText || "").trim().slice(0, 500),
        correctAnswer: String(q.correctAnswer || "").trim().slice(0, 80),
        explanation: String(q.explanation || "").trim().slice(0, 500),
      };
    });
  }

  const validator = isExploration ? explorationDraftSchema : deceptionDraftSchema;
  const validated = validator.safeParse({
    ...rawJson,
    title: String(rawJson?.title || topic).trim().slice(0, 120),
    description: String(rawJson?.description || `Paket AI: ${topic}`)
      .trim()
      .slice(0, 300),
  });

  if (!validated.success || validated.data.questions.length === 0) {
    const err = new Error(
      "Hasil draf soal AI tidak lengkap atau tidak sesuai format CHRONICA. Silakan coba lagi."
    );
    err.status = 502;
    throw err;
  }

  return {
    mode,
    title: validated.data.title,
    description: validated.data.description,
    questions: validated.data.questions.map((q, idx) =>
      isExploration
        ? {
            orderIndex: idx + 1,
            questionText: q.questionText,
            optionsJson: q.options,
            correctAnswer: q.correctOption,
            explanation: q.explanation,
          }
        : {
            orderIndex: idx + 1,
            questionText: q.questionText,
            correctAnswer: q.correctAnswer,
            explanation: q.explanation,
          }
    ),
  };
}

// Mem-parse & memvalidasi draf soal PG A-D Solo dari catatan siswa (maks. 10 soal)
export function parseSoloNotesAiResponse(
  rawText,
  { fallbackTitle = "Latihan Mandiri", maxCount = 10 } = {}
) {
  const effectiveMax = Math.min(10, Math.max(3, Number(maxCount) || 5));
  const rawJson = safeParseJsonResponse(rawText);

  if (rawJson?.rejected) {
    const err = new Error(
      rawJson.rejectionReason ||
        "Catatan materi tidak sesuai untuk dijadikan soal latihan."
    );
    err.status = 400;
    throw err;
  }

  if (Array.isArray(rawJson?.questions)) {
    rawJson.questions = rawJson.questions.slice(0, effectiveMax).map((q) => {
      const opts = q?.options || {};
      return {
        questionText: String(q?.questionText || "").trim().slice(0, 500),
        options: {
          A: String(opts.A || "").trim().slice(0, 200),
          B: String(opts.B || "").trim().slice(0, 200),
          C: String(opts.C || "").trim().slice(0, 200),
          D: String(opts.D || "").trim().slice(0, 200),
        },
        correctOption: String(q?.correctOption || "A").trim().toUpperCase(),
        explanation: String(q?.explanation || "").trim().slice(0, 500),
      };
    });
  }

  const safeTitleBase = String(fallbackTitle || "Latihan Mandiri").trim();
  const safeTitle =
    safeTitleBase.length >= 3 ? safeTitleBase.slice(0, 120) : "Latihan Mandiri";

  const validated = explorationDraftSchema.safeParse({
    ...rawJson,
    title: String(rawJson?.title || safeTitle).trim().slice(0, 120) || safeTitle,
    description: String(rawJson?.description || `Latihan Mandiri AI: ${safeTitle}`)
      .trim()
      .slice(0, 300),
  });

  if (
    !validated.success ||
    validated.data.questions.length === 0 ||
    validated.data.questions.length > 10
  ) {
    const err = new Error(
      "Hasil soal dari catatan Anda tidak lengkap atau tidak sesuai format. Pastikan catatan berisi materi belajar yang jelas."
    );
    err.status = 502;
    throw err;
  }

  return {
    title: validated.data.title,
    description: validated.data.description,
    questions: validated.data.questions.map((q, idx) => ({
      orderIndex: idx + 1,
      questionText: q.questionText,
      optionsJson: q.options,
      correctAnswer: q.correctOption,
      explanation: q.explanation,
    })),
  };
}

// 3. Generator Soal Eksplorasi Mandiri (Solo) dari Catatan Siswa (3-10 soal PG A-D)
export async function generateSoloQuizFromNotes({ title, notes, count = 5 }) {
  const ai = getGeminiClient();
  const safeCount = Math.min(10, Math.max(3, Number(count) || 5));

  const promptPayload = {
    judul_topik: String(title || "Latihan Mandiri").trim().slice(0, 100),
    jumlah_soal: safeCount,
    catatan_materi: String(notes || "").trim().slice(0, 4000),
    aturan:
      "Buat soal pilihan ganda A-D yang 100% akurat berdasarkan catatan materi di atas, lengkap dengan pembahasan singkat pada explanation.",
  };

  const responseSchema = {
    type: Type.OBJECT,
    properties: {
      rejected: { type: Type.BOOLEAN },
      rejectionReason: { type: Type.STRING },
      title: { type: Type.STRING },
      description: { type: Type.STRING },
      questions: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            questionText: { type: Type.STRING },
            options: {
              type: Type.OBJECT,
              properties: {
                A: { type: Type.STRING },
                B: { type: Type.STRING },
                C: { type: Type.STRING },
                D: { type: Type.STRING },
              },
              required: ["A", "B", "C", "D"],
            },
            correctOption: { type: Type.STRING },
            explanation: { type: Type.STRING },
          },
          required: ["questionText", "options", "correctOption", "explanation"],
        },
      },
    },
    required: ["rejected", "title", "questions"],
  };

  const response = await callGeminiWithRetry(() =>
    ai.models.generateContent({
      model: getModelName(),
      contents: JSON.stringify(promptPayload),
      config: {
        systemInstruction: `Anda adalah asisten belajar CHRONICA untuk siswa. Ubah catatan materi siswa menjadi tepat ${safeCount} soal pilihan ganda (A, B, C, D) dalam Bahasa Indonesia beserta pembahasan singkat. Jangan mengarang di luar konteks catatan. Jika catatan bukan materi pelajaran atau tidak pantas, kembalikan rejected: true beserta rejectionReason.`,
        temperature: 0.35,
        maxOutputTokens: Math.min(2600, 200 * safeCount + 250),
        responseMimeType: "application/json",
        responseSchema,
      },
    })
  );

  return parseSoloNotesAiResponse(response.text, {
    fallbackTitle: title,
    maxCount: safeCount,
  });
}
