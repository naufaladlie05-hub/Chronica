import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { prisma } from "../config/db.js";

// Nama cookie HTTP-only untuk menyimpan token JWT sesi guru & siswa
export const AUTH_COOKIE_NAME = "chronica_token";
export const STUDENT_COOKIE_NAME = "chronica_student_token";

// Mengekstrak Bearer token dari header Authorization jika ada
export function extractBearerToken(req) {
  const authHeader = req.headers?.authorization || "";
  if (typeof authHeader === "string" && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    return token || null;
  }
  return null;
}

// Memverifikasi token JWT siswa secara aman (dipakai di HTTP maupun Socket.IO)
export function verifyStudentToken(token) {
  if (!token || typeof token !== "string") return null;
  try {
    const payload = jwt.verify(token, env.JWT_SECRET);
    if (!payload?.studentId || payload?.role !== "student") {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

// Middleware untuk memastikan request berasal dari akun guru yang sudah login (Cookie atau Bearer)
export async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME] || extractBearerToken(req);
    if (!token) {
      return res.status(401).json({
        success: false,
        error: "Sesi login tidak ditemukan. Silakan login terlebih dahulu.",
      });
    }

    const payload = jwt.verify(token, env.JWT_SECRET);
    if (!payload?.teacherId) {
      return res.status(401).json({
        success: false,
        error: "Token akun guru tidak valid.",
      });
    }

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

// Middleware untuk memastikan request berasal dari akun siswa yang sudah login (Bearer JWT / Cookie)
export async function requireStudentAuth(req, res, next) {
  try {
    const token = extractBearerToken(req) || req.cookies?.[STUDENT_COOKIE_NAME];
    if (!token) {
      return res.status(401).json({
        success: false,
        error: "Sesi login siswa tidak ditemukan. Silakan login terlebih dahulu.",
      });
    }

    const payload = verifyStudentToken(token);
    if (!payload) {
      return res.status(401).json({
        success: false,
        error: "Token akun siswa tidak valid atau telah kedaluwarsa.",
      });
    }

    const student = await prisma.student.findUnique({
      where: { id: payload.studentId },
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

    if (!student) {
      return res.status(401).json({
        success: false,
        error: "Akun siswa tidak ditemukan. Silakan login kembali.",
      });
    }

    req.student = student;
    return next();
  } catch {
    return res.status(401).json({
      success: false,
      error: "Sesi login siswa tidak valid atau telah kedaluwarsa.",
    });
  }
}

// Middleware opsional: membaca akun siswa jika Bearer token dikirim, tanpa menolak guest
export async function optionalStudentAuth(req, _res, next) {
  req.student = null;
  try {
    const token = extractBearerToken(req) || req.cookies?.[STUDENT_COOKIE_NAME];
    const payload = verifyStudentToken(token);
    if (!payload) {
      return next();
    }

    const student = await prisma.student.findUnique({
      where: { id: payload.studentId },
      select: {
        id: true,
        name: true,
        email: true,
        primaryColor: true,
        secondaryColor: true,
        badgesJson: true,
      },
    });

    if (student) {
      req.student = student;
    }
  } catch {
    req.student = null;
  }
  return next();
}
