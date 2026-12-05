import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { prisma } from "../config/db.js";
import { env } from "../config/env.js";
import { AUTH_COOKIE_NAME } from "../middleware/authMiddleware.js";

const BCRYPT_SALT_ROUNDS = 10;

// Skema validasi input registrasi guru (minimal 8 karakter kombinasi huruf & angka)
const registerSchema = z
  .object({
    fullName: z
      .string({ error: "Nama lengkap wajib diisi." })
      .trim()
      .min(2, "Nama lengkap minimal 2 karakter.")
      .max(100, "Nama lengkap maksimal 100 karakter."),
    email: z
      .string({ error: "Email wajib diisi." })
      .trim()
      .toLowerCase()
      .email("Format email tidak valid."),
    password: z
      .string({ error: "Kata sandi wajib diisi." })
      .min(8, "Kata sandi minimal 8 karakter.")
      .regex(/[A-Za-z]/, "Kata sandi harus mengandung minimal 1 huruf.")
      .regex(/[0-9]/, "Kata sandi harus mengandung minimal 1 angka."),
    confirmPassword: z.string({ error: "Konfirmasi kata sandi wajib diisi." }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Konfirmasi kata sandi tidak cocok.",
    path: ["confirmPassword"],
  });

// Skema validasi input login guru
const loginSchema = z.object({
  email: z
    .string({ error: "Email wajib diisi." })
    .trim()
    .toLowerCase()
    .email("Format email tidak valid."),
  password: z
    .string({ error: "Kata sandi wajib diisi." })
    .min(1, "Kata sandi wajib diisi."),
  rememberMe: z.boolean().optional().default(false),
});

// Skema validasi pembaruan profil guru (nama, email, & opsional ganti kata sandi)
const updateTeacherProfileSchema = z
  .object({
    fullName: z
      .string({ error: "Nama lengkap wajib diisi." })
      .trim()
      .min(2, "Nama lengkap minimal 2 karakter.")
      .max(100, "Nama lengkap maksimal 100 karakter."),
    email: z
      .string({ error: "Email wajib diisi." })
      .trim()
      .toLowerCase()
      .email("Format email tidak valid."),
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

// Membuat token JWT dan menyimpannya pada cookie HTTP-only yang aman
function setAuthCookie(res, teacher, rememberMe = false) {
  const expiresIn = rememberMe ? "30d" : "1d";
  const maxAge = rememberMe
    ? 30 * 24 * 60 * 60 * 1000
    : 24 * 60 * 60 * 1000;

  const token = jwt.sign(
    { teacherId: teacher.id, email: teacher.email },
    env.JWT_SECRET,
    { expiresIn }
  );

  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
    maxAge,
  });
}

// Handler POST /api/auth/register — mendaftarkan akun guru baru
export async function register(req, res) {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      success: false,
      error: firstIssue?.message || "Data pendaftaran tidak valid.",
    });
  }

  const { fullName, email, password } = parsed.data;

  const existing = await prisma.teacher.findUnique({ where: { email } });
  if (existing) {
    return res.status(409).json({
      success: false,
      error: "Email ini sudah terdaftar. Silakan login atau gunakan email lain.",
    });
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
  const teacher = await prisma.teacher.create({
    data: { fullName, email, passwordHash },
    select: { id: true, fullName: true, email: true, createdAt: true },
  });

  setAuthCookie(res, teacher, false);

  return res.status(201).json({
    success: true,
    data: { teacher },
  });
}

// Handler POST /api/auth/login — memverifikasi kredensial guru dan menerbitkan JWT cookie
export async function login(req, res) {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      success: false,
      error: firstIssue?.message || "Email dan kata sandi wajib diisi.",
    });
  }

  const { email, password, rememberMe } = parsed.data;

  const teacherRecord = await prisma.teacher.findUnique({ where: { email } });
  if (!teacherRecord) {
    return res.status(401).json({
      success: false,
      error: "Email atau kata sandi salah.",
    });
  }

  const isPasswordValid = await bcrypt.compare(
    password,
    teacherRecord.passwordHash
  );
  if (!isPasswordValid) {
    return res.status(401).json({
      success: false,
      error: "Email atau kata sandi salah.",
    });
  }

  const teacher = {
    id: teacherRecord.id,
    fullName: teacherRecord.fullName,
    email: teacherRecord.email,
    createdAt: teacherRecord.createdAt,
  };

  setAuthCookie(res, teacher, rememberMe);

  return res.status(200).json({
    success: true,
    data: { teacher },
  });
}

// Handler POST /api/auth/logout — menghapus cookie sesi guru
export async function logout(_req, res) {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: env.NODE_ENV === "production",
    path: "/",
  });

  return res.status(200).json({
    success: true,
    data: { message: "Berhasil keluar dari akun." },
  });
}

// Handler GET /api/auth/me — mengembalikan profil guru yang sedang login
export async function getMe(req, res) {
  return res.status(200).json({
    success: true,
    data: { teacher: req.teacher },
  });
}

// Handler PATCH /api/auth/profile — memperbarui nama, email, & kata sandi guru
export async function updateProfile(req, res) {
  const parsed = updateTeacherProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    return res.status(400).json({
      success: false,
      error: firstIssue?.message || "Data profil guru tidak valid.",
    });
  }

  const { fullName, email, currentPassword, newPassword } = parsed.data;
  const teacherRecord = await prisma.teacher.findUnique({
    where: { id: req.teacher.id },
  });

  if (!teacherRecord) {
    return res.status(404).json({
      success: false,
      error: "Akun guru tidak ditemukan.",
    });
  }

  if (email !== teacherRecord.email) {
    const emailOwner = await prisma.teacher.findUnique({ where: { email } });
    if (emailOwner && emailOwner.id !== teacherRecord.id) {
      return res.status(409).json({
        success: false,
        error: "Email ini sudah dipakai oleh akun guru lain.",
      });
    }
  }

  const updateData = { fullName, email };
  if (newPassword && newPassword.length > 0) {
    const isCurrentValid = await bcrypt.compare(
      currentPassword,
      teacherRecord.passwordHash
    );
    if (!isCurrentValid) {
      return res.status(400).json({
        success: false,
        error: "Kata sandi saat ini tidak sesuai.",
      });
    }
    updateData.passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
  }

  const updated = await prisma.teacher.update({
    where: { id: teacherRecord.id },
    data: updateData,
    select: { id: true, fullName: true, email: true, createdAt: true },
  });

  setAuthCookie(res, updated, false);

  return res.status(200).json({
    success: true,
    data: { teacher: updated },
  });
}
