import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  completeSoloExploration,
  createSoloAiQuiz,
  deleteStudentHistoryItem,
  getStudentEvaluations,
  getStudentHistory,
  getStudentMe,
  listSoloQuizzes,
  loginStudent,
  registerStudent,
  startSoloExploration,
  updateStudentProfile,
} from "../controllers/studentController.js";
import { requireStudentAuth } from "../middleware/authMiddleware.js";

const router = Router();

// Rate-limit hemat kuota untuk Solo AI dari catatan siswa: maks 5x / jam per siswa
const soloAiLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.student?.id || req.ip,
  validate: { keyGeneratorIpFallback: false },
  handler: (_req, res) => {
    return res.status(429).json({
      success: false,
      error:
        "Batas pembuatan soal latihan AI dari catatan (5x/jam) telah tercapai. Coba lagi nanti atau pilih paket soal tersedia.",
    });
  },
});

const studentLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    return res.status(429).json({
      success: false,
      error: "Terlalu banyak percobaan login siswa. Silakan coba lagi nanti.",
    });
  },
});

const studentRegisterLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    return res.status(429).json({
      success: false,
      error: "Batas pendaftaran akun siswa tercapai. Silakan coba lagi nanti.",
    });
  },
});

const soloActionLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => req.student?.id || req.ip,
  validate: { keyGeneratorIpFallback: false },
  handler: (_req, res) => {
    return res.status(429).json({
      success: false,
      error: "Terlalu banyak sesi latihan Solo dalam 1 jam. Istirahat sejenak dan coba lagi nanti.",
    });
  },
});

// Endpoint publik akun siswa
router.post("/register", studentRegisterLimiter, registerStudent);
router.post("/login", studentLoginLimiter, loginStudent);

// Endpoint terproteksi akun siswa (Bearer JWT / Cookie)
router.use(requireStudentAuth);

router.get("/me", getStudentMe);
router.put("/profile", updateStudentProfile);
router.patch("/profile", updateStudentProfile);
router.get("/history", getStudentHistory);
router.delete("/history/:id", deleteStudentHistoryItem);
router.get("/evaluations", getStudentEvaluations);
router.get("/solo/quizzes", listSoloQuizzes);
router.post("/solo/start", soloActionLimiter, startSoloExploration);
router.post("/solo/complete", soloActionLimiter, completeSoloExploration);
router.post("/solo-ai-quiz", soloAiLimiter, createSoloAiQuiz);

export default router;
