import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { Server } from "socket.io";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { env, validateEnv } from "./config/env.js";
import { checkDatabaseConnection, prisma } from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import quizRoutes from "./routes/quizRoutes.js";
import analyticsRoutes from "./routes/analyticsRoutes.js";
import { saveCompletedSession } from "./controllers/analyticsController.js";
import { registerSocketHandlers } from "./game/socketHandler.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.resolve(__dirname, "../public");

// Validasi konfigurasi environment saat aplikasi dimulai
validateEnv();

const app = express();
app.set("trust proxy", 1);
const httpServer = http.createServer(app);

// Inisialisasi Socket.IO dalam server HTTP yang sama dengan Express
const io = new Server(httpServer, {
  cors: {
    origin: env.NODE_ENV === "production" ? env.BASE_URL : true,
    credentials: true,
  },
});

// Middleware keamanan dan parser request HTTP
// Catatan: contentSecurityPolicy dinonaktifkan sementara agar Google Fonts dan script modular frontend
// berjalan mulus, dan akan dikonfigurasi final di Tahap 6.
app.use(
  helmet({
    contentSecurityPolicy: false,
  })
);
app.use(
  cors({
    origin: env.NODE_ENV === "production" ? env.BASE_URL : true,
    credentials: true,
  })
);
app.use(cookieParser());
app.use(express.json({ limit: "1mb" }));
app.use(express.urlencoded({ extended: true }));

// Menyajikan seluruh file frontend statis dari folder public/
app.use(express.static(publicDir));

// Endpoint kesehatan server dan cek koneksi PostgreSQL
app.get("/api/health", async (_req, res) => {
  const database = await checkDatabaseConnection();
  return res.json({
    success: true,
    data: {
      status: "ok",
      app: "CHRONICA",
      stage: 6,
      environment: env.NODE_ENV,
      database,
      timestamp: new Date().toISOString(),
    },
  });
});

// Rute REST API Autentikasi Guru, Manajemen Paket Kuis, & Analitik Sesi
app.use("/api/auth", authRoutes);
app.use("/api/quizzes", quizRoutes);
app.use("/api/sessions", analyticsRoutes);

// Handler 404 khusus endpoint /api agar selalu mengembalikan JSON konsisten
app.use("/api", (_req, res) => {
  return res.status(404).json({
    success: false,
    error: "Endpoint API tidak ditemukan.",
  });
});

// Global error handler agar error tak terduga tidak membocorkan stack trace ke client
app.use((err, req, res, next) => {
  console.error("[CHRONICA] Error server:", err);
  if (req.path.startsWith("/api")) {
    return res.status(err.status || 500).json({
      success: false,
      error: "Terjadi kesalahan internal pada server.",
    });
  }
  return next(err);
});

// Mendaftarkan seluruh listener & emitter Socket.IO real-time gameplay + simpan sesi ke DB
registerSocketHandlers(io, {
  onSessionFinished: saveCompletedSession,
});

// Menjalankan server HTTP + Socket.IO pada port konfigurasi
const server = httpServer.listen(env.PORT, () => {
  console.log(`[CHRONICA] Server Tahap 6 (Siap Produksi) berjalan di http://localhost:${env.PORT}`);
});

// Menutup koneksi HTTP dan Prisma secara bersih saat proses dihentikan
async function gracefulShutdown(signal) {
  console.log(`[CHRONICA] Menerima sinyal ${signal}, menutup server...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
