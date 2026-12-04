import { Router } from "express";
import {
  getMe,
  login,
  logout,
  register,
} from "../controllers/authController.js";
import { requireAuth } from "../middleware/authMiddleware.js";

const router = Router();

// Rute publik untuk registrasi dan login guru
router.post("/register", register);
router.post("/login", login);

// Rute terproteksi JWT cookie untuk logout dan cek profil aktif
router.post("/logout", requireAuth, logout);
router.get("/me", requireAuth, getMe);

export default router;
