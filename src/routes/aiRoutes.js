import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  evaluateSession,
  generateQuizByAi,
} from "../controllers/aiController.js";
import {
  optionalStudentAuth,
  requireAuth,
} from "../middleware/authMiddleware.js";

const router = Router();

// Rate-limit ketat untuk Generator Soal AI Guru: maksimal 10 request / jam / guru
const teacherQuizAiLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.teacher?.id || req.ip,
  validate: { keyGeneratorIpFallback: false },
  handler: (_req, res) => {
    return res.status(429).json({
      success: false,
      error:
        "Batas penggunaan Generator Soal AI (10x/jam per guru) telah tercapai. Silakan coba lagi nanti.",
    });
  },
});

// Rate-limit ketat untuk Evaluasi AI Siswa: maksimal 20 request / jam
const evaluateAiLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.student?.id || req.ip,
  validate: { keyGeneratorIpFallback: false },
  handler: (_req, res) => {
    return res.status(429).json({
      success: false,
      error: "Batas permintaan evaluasi AI (20x/jam) telah tercapai. Silakan coba lagi nanti.",
    });
  },
});

// Fitur 1: Evaluasi & Ringkasan Materi Pasca-Main untuk Siswa (Publik / Student JWT opsional + Rate Limit)
router.post("/evaluate-session", optionalStudentAuth, evaluateAiLimiter, evaluateSession);

// Fitur 2: Generator Soal AI untuk Guru (Wajib Login Guru + Rate Limit 10x/jam)
router.post("/generate-quiz", requireAuth, teacherQuizAiLimiter, generateQuizByAi);

export default router;
