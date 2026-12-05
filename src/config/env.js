import dotenv from "dotenv";

dotenv.config();

// Konfigurasi environment terpusat agar mudah diaudit saat startup
export const env = {
  PORT: Number(process.env.PORT) || 3000,
  NODE_ENV: process.env.NODE_ENV || "development",
  DATABASE_URL: process.env.DATABASE_URL || "",
  JWT_SECRET: process.env.JWT_SECRET || "chronica-dev-secret-ganti-di-production",
  BASE_URL: process.env.BASE_URL || "http://localhost:3000",
  CLIENT_URL: process.env.CLIENT_URL || "",
  GEMINI_API_KEY: process.env.GEMINI_API_KEY || "",
  GEMINI_MODEL: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
};

// Memvalidasi variabel environment wajib sebelum server menerima trafik
export function validateEnv() {
  const isProd = env.NODE_ENV === "production";

  if (!env.DATABASE_URL) {
    if (isProd) {
      throw new Error("DATABASE_URL wajib diisi pada mode production.");
    }
    console.warn(
      "[Env] Peringatan: DATABASE_URL belum diisi di .env. Salin .env.example ke .env untuk menghubungkan Neon PostgreSQL."
    );
  }

  if (isProd && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)) {
    throw new Error(
      "JWT_SECRET wajib diisi minimal 32 karakter pada mode production."
    );
  }
}
