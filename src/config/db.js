import { PrismaClient } from "@prisma/client";

// Menyimpan instance Prisma di globalThis agar tidak terjadi kebocoran koneksi saat mode dev watch
const globalForPrisma = globalThis;

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}

// Mengecek koneksi database PostgreSQL secara aman tanpa membocorkan kredensial
export async function checkDatabaseConnection() {
  if (!process.env.DATABASE_URL) {
    return { connected: false, reason: "DATABASE_URL belum dikonfigurasi" };
  }

  try {
    await prisma.$queryRaw`SELECT 1`;
    return { connected: true };
  } catch (error) {
    return {
      connected: false,
      reason: error?.code ? `Kode error database: ${error.code}` : "Koneksi database gagal",
    };
  }
}
