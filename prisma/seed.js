import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Daftar paket kuis template bawaan sistem (tanpa pemilik guru / teacherId: null)
const TEMPLATE_QUIZZES = [
  {
    title: "Sejarah Indonesia",
    description:
      "Paket soal template bawaan mengenai peristiwa penting kemerdekaan dan sejarah Nusantara.",
    questions: [
      {
        orderIndex: 1,
        questionText:
          "Tokoh yang mengetik teks proklamasi kemerdekaan Indonesia adalah...",
        correctAnswer: "Sayuti Melik",
        explanation:
          "Sayuti Melik mengetik naskah proklamasi di rumah Laksamana Maeda pada 17 Agustus 1945.",
      },
      {
        orderIndex: 2,
        questionText:
          "Peristiwa penculikan Soekarno dan Hatta oleh golongan muda ke luar Jakarta pada 16 Agustus 1945 dikenal dengan peristiwa...",
        correctAnswer: "Rengasdengklok",
        explanation:
          "Golongan muda membawa Soekarno dan Hatta ke Rengasdengklok agar segera memproklamasikan kemerdekaan tanpa pengaruh Jepang.",
      },
      {
        orderIndex: 3,
        questionText:
          "Organisasi pergerakan nasional modern pertama di Indonesia yang berdiri pada 20 Mei 1908 adalah...",
        correctAnswer: "Budi Utomo",
        explanation:
          "Budi Utomo didirikan oleh dr. Soetomo dan para mahasiswa STOVIA; tanggal berdirinya diperingati sebagai Hari Kebangkitan Nasional.",
      },
      {
        orderIndex: 4,
        questionText:
          "Kerajaan maritim besar di Nusantara yang berpusat di Sumatra dan dikenal sebagai pusat pembelajaran agama Buddha adalah...",
        correctAnswer: "Sriwijaya",
        explanation:
          "Kerajaan Sriwijaya menguasai jalur perdagangan Selat Malaka sejak abad ke-7 Masehi.",
      },
      {
        orderIndex: 5,
        questionText:
          "Konferensi internasional tahun 1955 yang diselenggarakan di Kota Bandung dan dihadiri negara-negara Asia dan Afrika disebut...",
        correctAnswer: "Konferensi Asia Afrika",
        explanation:
          "Konferensi Asia Afrika (KAA) berlangsung di Gedung Merdeka Bandung pada 18-24 April 1955 dan melahirkan Dasasila Bandung.",
      },
    ],
  },
  {
    title: "Pengetahuan Umum & Multimedia",
    description:
      "Paket soal pengantar tentang multimedia, teknologi digital, dan pengetahuan umum untuk pemanasan kelas.",
    questions: [
      {
        orderIndex: 1,
        questionText:
          "Model warna aditif yang memadukan cahaya Merah, Hijau, dan Biru pada layar monitor disebut...",
        correctAnswer: "RGB",
        explanation:
          "RGB merupakan singkatan dari Red, Green, dan Blue yang menjadi standar tampilan layar digital.",
      },
      {
        orderIndex: 2,
        questionText:
          "Satuan elemen gambar terkecil berbentuk titik persegi pada grafik raster atau pixel art adalah...",
        correctAnswer: "Pixel",
        explanation:
          "Pixel (Picture Element) adalah unit terkecil penyusun citra digital berbasis raster.",
      },
      {
        orderIndex: 3,
        questionText:
          "Planet terbesar di tata surya kita yang memiliki bintik merah raksasa bernama Great Red Spot adalah...",
        correctAnswer: "Jupiter",
        explanation:
          "Jupiter adalah planet gas raksasa dengan diameter terbesar di tata surya.",
      },
      {
        orderIndex: 4,
        questionText:
          "Protokol komunikasi real-time dua arah (full-duplex) di web yang digunakan untuk game multiplayer seperti CHRONICA adalah...",
        correctAnswer: "WebSocket",
        explanation:
          "WebSocket memungkinkan server dan client saling mengirim pesan secara instan tanpa harus polling berulang.",
      },
      {
        orderIndex: 5,
        questionText:
          "Nama alat musik tradisional Jawa Barat berbahan bambu yang dimainkan dengan cara digoyangkan adalah...",
        correctAnswer: "Angklung",
        explanation:
          "Angklung berasal dari Jawa Barat dan telah diakui UNESCO sebagai Warisan Budaya Takbenda.",
      },
    ],
  },
];

// Mengisi database dengan paket soal template secara idempoten (aman dijalankan berulang)
async function seedTemplateQuizzes() {
  for (const quizData of TEMPLATE_QUIZZES) {
    const existing = await prisma.quiz.findFirst({
      where: {
        title: quizData.title,
        isTemplate: true,
      },
    });

    if (existing) {
      console.log(`[Seed] Template "${quizData.title}" sudah ada, dilewati.`);
      continue;
    }

    const created = await prisma.quiz.create({
      data: {
        title: quizData.title,
        description: quizData.description,
        isTemplate: true,
        teacherId: null,
        questions: {
          create: quizData.questions,
        },
      },
    });

    console.log(
      `[Seed] Berhasil membuat template "${created.title}" dengan ${quizData.questions.length} soal.`
    );
  }
}

async function main() {
  console.log("[Seed] Memulai pengisian data template CHRONICA...");
  await seedTemplateQuizzes();
  console.log("[Seed] Selesai.");
}

main()
  .catch((err) => {
    console.error("[Seed] Gagal menjalankan seed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
