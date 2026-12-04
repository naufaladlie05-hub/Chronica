import path from "node:path";
import multer from "multer";

// Daftar MIME type yang umum dikirim browser untuk file .xlsx dan .csv
const ALLOWED_MIME_TYPES = new Set([
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
  "application/csv",
  "application/vnd.ms-excel",
  "text/plain",
  "application/octet-stream",
]);

const ALLOWED_EXTENSIONS = new Set([".xlsx", ".csv"]);
const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // Batas maksimal 2MB di RAM

// Konfigurasi Multer memoryStorage agar file tidak ditulis ke disk server
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname || "").toLowerCase();
    const isExtValid = ALLOWED_EXTENSIONS.has(ext);
    const isMimeValid = ALLOWED_MIME_TYPES.has(file.mimetype);

    if (!isExtValid || !isMimeValid) {
      return cb(
        new Error("Format file tidak didukung. Unggah file .xlsx atau .csv.")
      );
    }
    return cb(null, true);
  },
});

// Middleware pembungkus Multer agar error ukuran/format langsung dibalas JSON 400
export function uploadQuizFile(req, res, next) {
  upload.single("file")(req, res, (err) => {
    if (!err) {
      return next();
    }

    if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
      return res.status(400).json({
        success: false,
        error: "Ukuran file melebihi batas maksimal 2MB.",
      });
    }

    return res.status(400).json({
      success: false,
      error: err.message || "Gagal memproses file unggahan.",
    });
  });
}
