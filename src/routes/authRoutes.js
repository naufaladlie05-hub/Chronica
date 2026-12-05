import { Router } from "express";
import rateLimit from "express-rate-limit";
import {
  getMe,
  login,
  logout,
  register,
  updateProfile,
} from "../controllers/authController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

const authLoginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    return res.status(429).json({
      success: false,
      error: "Terlalu banyak percobaan login. Silakan coba lagi dalam beberapa menit.",
    });
  },
});

const authRegisterLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    return res.status(429).json({
      success: false,
      error: "Batas pendaftaran akun tercapai. Silakan coba lagi nanti.",
    });
  },
});

// Rute publik untuk registrasi dan login guru (dilindungi rate limit)
router.post("/register", authRegisterLimiter, register);
router.post("/login", authLoginLimiter, login);

// Logout tidak wajib token valid agar cookie kedaluwarsa tetap dapat dibersihkan
router.post("/logout", logout);
router.get("/me", requireAuth, getMe);
router.patch("/profile", requireAuth, updateProfile);

export default router;
