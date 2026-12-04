import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { prisma } from "../config/db.js";

// Nama cookie HTTP-only untuk menyimpan token JWT sesi guru
export const AUTH_COOKIE_NAME = "chronica_token";

// Middleware untuk memastikan request berasal dari akun guru yang sudah login
export async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token) {
      return res.status(401).json({
        success: false,
        error: "Sesi login tidak ditemukan. Silakan login terlebih dahulu.",
      });
    }

    const payload = jwt.verify(token, env.JWT_SECRET);
    const teacher = await prisma.teacher.findUnique({
      where: { id: payload.teacherId },
      select: {
        id: true,
        fullName: true,
        email: true,
        createdAt: true,
      },
    });

    if (!teacher) {
      return res.status(401).json({
        success: false,
        error: "Akun guru tidak ditemukan. Silakan login kembali.",
      });
    }

    req.teacher = teacher;
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      error: "Sesi login tidak valid atau telah kedaluwarsa. Silakan login kembali.",
    });
  }
}
