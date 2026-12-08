import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { Server } from "socket.io";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import rateLimit from "express-rate-limit";
import { env, validateEnv } from "./config/env.js";
import { checkDatabaseConnection, prisma } from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import quizRoutes from "./routes/quizRoutes.js";
import analyticsRoutes from "./routes/analyticsRoutes.js";
import studentRoutes from "./routes/studentRoutes.js";
import aiRoutes from "./routes/aiRoutes.js";
import {
  saveCompletedExploreSession,
  saveCompletedSession,
} from "./controllers/analyticsController.js";
import { registerSocketHandlers } from "./game/socketHandler.js";
import { registerExploreSocketHandlers } from "./game/exploreSocketHandler.js";
import {
  clearAllRooms,
  getRoom,
  setExternalPinChecker,
  startRoomSweeper,
  stopRoomSweeper,
} from "./game/roomManager.js";
import {
  clearAllExploreRooms,
  getExploreRoom,
  hasExploreRoom,
  startExploreRoomSweeper,
  stopExploreRoomSweeper,
} from "./game/exploreEngine.js";
import { refreshBannedWordsCache } from "./game/profanityFilter.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const publicDir = path.resolve(__dirname, "../public");

// Validasi konfigurasi environment saat aplikasi dimulai
validateEnv();

const app = express();
app.set("trust proxy", 1);
const httpServer = http.createServer(app);

// Menentukan origin CORS aman untuk produksi HTTPS (Render + localhost WebView Android)
function buildCorsOriginConfig() {
  if (env.NODE_ENV !== "production") {
    return true;
  }

  const allowedOrigins = new Set(
    [env.BASE_URL, env.CLIENT_URL]
      .flatMap((raw) => String(raw || "").split(","))
      .map((item) => item.trim().replace(/\/+$/, ""))
      .filter(Boolean)
  );
  const localWebviewOriginRe = /^http:\/\/(localhost|127\.0\.0\.1):(8089|809[0-6])$/;

  return (reqOrigin, callback) => {
    if (!reqOrigin) {
      return callback(null, true);
    }
    const cleanOrigin = String(reqOrigin).trim().replace(/\/+$/, "");
    if (allowedOrigins.has(cleanOrigin) || localWebviewOriginRe.test(cleanOrigin)) {
      return callback(null, true);
    }
    return callback(null, false);
  };
}

const corsOrigin = buildCorsOriginConfig();

// Inisialisasi Socket.IO dalam server HTTP yang sama dengan Express
const io = new Server(httpServer, {
  cors: {
    origin: corsOrigin,
    credentials: true,
  },
});

// Middleware keamanan dan parser request HTTP
app.use(
  helmet({
    contentSecurityPolicy: false,
  })
);
app.use(
  cors({
    origin: corsOrigin,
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
      stage: 11,
      environment: env.NODE_ENV,
      database,
      aiConfigured: Boolean(env.GEMINI_API_KEY?.trim()),
      timestamp: new Date().toISOString(),
    },
  });
});

const roomInfoLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, res) => {
    return res.status(429).json({
      success: false,
      error: "Terlalu banyak percobaan cek PIN. Tunggu sebentar lalu coba kembali.",
    });
  },
});

// Endpoint deteksi mode lobby berdasarkan PIN 4 huruf (digunakan Flutter Mobile & Web)
app.get("/api/rooms/:pin/info", roomInfoLimiter, (req, res) => {
  const pin = String(req.params.pin || "").trim().toUpperCase();
  if (!/^[A-Z0-9]{4}$/.test(pin)) {
    return res.status(400).json({
      success: false,
      error: "PIN lobby harus berupa 4 huruf/angka.",
    });
  }

  const deceptionRoom = getRoom(pin);
  if (deceptionRoom) {
    return res.status(200).json({
      success: true,
      data: {
        pin: deceptionRoom.pin,
        mode: "DECEPTION",
        quizTitle: deceptionRoom.quiz?.title || "Paket Kuis",
        status: deceptionRoom.phase,
      },
    });
  }

  const exploreRoom = getExploreRoom(pin);
  if (exploreRoom) {
    return res.status(200).json({
      success: true,
      data: {
        pin: exploreRoom.pin,
        mode: "EXPLORATION",
        quizTitle: exploreRoom.quiz?.title || "Paket Eksplorasi",
        status: exploreRoom.phase,
      },
    });
  }

  return res.status(404).json({
    success: false,
    error: "Lobby dengan PIN tersebut tidak ditemukan.",
  });
});

// Rute REST API Guru, Paket Kuis, Analitik, Akun Siswa, & AI Gemini
app.use("/api/auth", authRoutes);
app.use("/api/quizzes", quizRoutes);
app.use("/api/sessions", analyticsRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/ai", aiRoutes);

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

// Hubungkan pemeriksa PIN lintas mode & nyalakan TTL sweeper room
setExternalPinChecker(hasExploreRoom);
startRoomSweeper();
startExploreRoomSweeper();
refreshBannedWordsCache().catch(() => {});

// Mendaftarkan seluruh listener Socket.IO Mode Tipu-Tipu (Fase 1) & Mode Eksplorasi 2D (Fase 2)
registerSocketHandlers(io, {
  onSessionFinished: saveCompletedSession,
});
registerExploreSocketHandlers(io, {
  onExploreSessionFinished: saveCompletedExploreSession,
});

// Menjalankan server HTTP + Socket.IO pada port konfigurasi
const server = httpServer.listen(env.PORT, () => {
  console.log(
    `[CHRONICA] Server Tahap 11 berjalan di http://localhost:${env.PORT}`
  );
});

// Menutup koneksi HTTP, Socket.IO, timer sweeper, dan Prisma secara bersih saat proses dihentikan
async function gracefulShutdown(signal) {
  console.log(`[CHRONICA] Menerima sinyal ${signal}, menutup server...`);
  stopRoomSweeper();
  stopExploreRoomSweeper();
  clearAllRooms();
  clearAllExploreRooms();

  const forceExitTimer = setTimeout(() => {
    process.exit(0);
  }, 5000);
  if (typeof forceExitTimer.unref === "function") {
    forceExitTimer.unref();
  }

  io.close();
  server.close(async () => {
    try {
      await prisma.$disconnect();
    } finally {
      process.exit(0);
    }
  });
}

process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
