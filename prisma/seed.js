import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Daftar paket kuis template bawaan sistem (Fase 1 DECEPTION + Fase 2 EXPLORATION)
const TEMPLATE_QUIZZES = [
  {
    title: "Sejarah Indonesia",
    mode: "DECEPTION",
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
    mode: "DECEPTION",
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
  {
    title: "Eksplorasi: Dasar Desain & Multimedia",
    mode: "EXPLORATION",
    description:
      "Paket soal Pilihan Ganda A-D untuk Mode Eksplorasi 2D seputar prinsip desain grafis, tipografi, warna, dan produksi multimedia.",
    questions: [
      {
        orderIndex: 1,
        questionText:
          "Prinsip desain yang mengatur perbedaan mencolok antara warna teks dan latar belakang agar mudah dibaca disebut...",
        optionsJson: {
          A: "Repetisi",
          B: "Kontras",
          C: "Proksimitas",
          D: "Simetri",
        },
        correctAnswer: "B",
        explanation:
          "Kontras menciptakan perbedaan visual yang jelas sehingga informasi utama langsung terbaca dan menonjol.",
      },
      {
        orderIndex: 2,
        questionText:
          "Mode warna yang paling tepat digunakan sebagai standar materi cetak (poster atau buku) adalah...",
        optionsJson: {
          A: "RGB",
          B: "HSL",
          C: "CMYK",
          D: "Grayscale",
        },
        correctAnswer: "C",
        explanation:
          "CMYK (Cyan, Magenta, Yellow, Key/Black) adalah model warna subtraktif berbasis tinta untuk keperluan percetakan.",
      },
      {
        orderIndex: 3,
        questionText:
          "Pengaturan jarak vertikal antar baris teks dalam sebuah paragraf dikenal dalam tipografi dengan istilah...",
        optionsJson: {
          A: "Kerning",
          B: "Tracking",
          C: "Leading",
          D: "Padding",
        },
        correctAnswer: "C",
        explanation:
          "Leading mengatur jarak antar garis dasar (baseline) baris teks, sedangkan kerning dan tracking mengatur jarak antar huruf.",
      },
      {
        orderIndex: 4,
        questionText:
          "Format berkas gambar yang mendukung latar belakang transparan sekaligus menjaga ketajaman piksel (lossless) untuk sprite 2D adalah...",
        optionsJson: {
          A: "JPEG",
          B: "PNG",
          C: "BMP tanpa alpha",
          D: "MP3",
        },
        correctAnswer: "B",
        explanation:
          "PNG menggunakan kompresi lossless dan mendukung kanal alpha sehingga cocok untuk sprite pixel art dengan transparansi.",
      },
      {
        orderIndex: 5,
        questionText:
          "Dalam pengembangan game pixel art, filter tekstur yang wajib dipilih agar piksel tidak tampak buram saat diperbesar adalah...",
        optionsJson: {
          A: "Trilinear Filter",
          B: "Anisotropic Filter",
          C: "Point (No Filter)",
          D: "Gaussian Blur",
        },
        correctAnswer: "C",
        explanation:
          "Point (Nearest-Neighbor) mempertahankan tepi piksel yang tajam tanpa interpolasi buram.",
      },
      {
        orderIndex: 6,
        questionText:
          "Pada model desain instruksional ASSURE, langkah huruf 'R' yang berarti melibatkan peserta didik secara aktif selama belajar adalah...",
        optionsJson: {
          A: "Require Learner Participation",
          B: "Review Software",
          C: "Render Graphics",
          D: "Record Attendance",
        },
        correctAnswer: "A",
        explanation:
          "Require Learner Participation menekankan keterlibatan aktif siswa melalui latihan, umpan balik, dan interaksi.",
      },
      {
        orderIndex: 7,
        questionText:
          "Laju pembaruan gambar sebanyak 60 kali per detik dalam animasi dan game interaktif biasa disingkat menjadi...",
        optionsJson: {
          A: "60 DPI",
          B: "60 FPS",
          C: "60 PPI",
          D: "60 Hz Audio",
        },
        correctAnswer: "B",
        explanation:
          "FPS (Frames Per Second) menunjukkan jumlah frame gambar yang ditampilkan setiap detik.",
      },
      {
        orderIndex: 8,
        questionText:
          "Sketsa visual berurutan yang menggambarkan alur adegan sebelum produksi animasi atau video dimulai disebut...",
        optionsJson: {
          A: "Sitemap",
          B: "Storyboard",
          C: "Wireframe CSS",
          D: "Spreadsheet",
        },
        correctAnswer: "B",
        explanation:
          "Storyboard memetakan visual adegan, sudut kamera, dan alur cerita secara berurutan pada tahap praproduksi.",
      },
    ],
  },
  {
    title: "Eksplorasi: Sejarah & Geografi Nusantara",
    mode: "EXPLORATION",
    description:
      "Paket soal Pilihan Ganda A-D untuk Mode Eksplorasi 2D mengenai sejarah Indonesia dan geografi kepulauan Nusantara.",
    questions: [
      {
        orderIndex: 1,
        questionText:
          "Sumpah Pemuda yang menegaskan satu tanah air, satu bangsa, dan satu bahasa Indonesia diikrarkan pada tanggal...",
        optionsJson: {
          A: "20 Mei 1908",
          B: "28 Oktober 1928",
          C: "17 Agustus 1945",
          D: "10 November 1945",
        },
        correctAnswer: "B",
        explanation:
          "Kongres Pemuda II menghasilkan ikrar Sumpah Pemuda pada 28 Oktober 1928 di Batavia.",
      },
      {
        orderIndex: 2,
        questionText:
          "Selat yang memisahkan Pulau Jawa dan Pulau Sumatra sekaligus menjadi jalur penyeberangan Merak–Bakauheni adalah...",
        optionsJson: {
          A: "Selat Malaka",
          B: "Selat Sunda",
          C: "Selat Bali",
          D: "Selat Makassar",
        },
        correctAnswer: "B",
        explanation:
          "Selat Sunda menghubungkan Laut Jawa dan Samudra Hindia serta memisahkan Jawa dan Sumatra.",
      },
      {
        orderIndex: 3,
        questionText:
          "Garis khayal pembatas persebaran fauna Indonesia bagian barat (Asiatis) dan tengah (Peralihan) dikemukakan oleh...",
        optionsJson: {
          A: "Alfred Russel Wallace",
          B: "Max Weber",
          C: "Charles Darwin",
          D: "Raffles",
        },
        correctAnswer: "A",
        explanation:
          "Garis Wallace memisahkan fauna Asiatis (Sumatra, Jawa, Kalimantan) dengan wilayah Peralihan (Sulawesi, Nusa Tenggara).",
      },
      {
        orderIndex: 4,
        questionText:
          "Kerajaan Hindu-Buddha terbesar di Jawa Timur yang mencapai puncak kejayaan pada masa Raja Hayam Wuruk dan Mahapatih Gajah Mada adalah...",
        optionsJson: {
          A: "Tarumanegara",
          B: "Kutai",
          C: "Majapahit",
          D: "Mataram Islam",
        },
        correctAnswer: "C",
        explanation:
          "Majapahit berpusat di Trowulan, Jawa Timur, dan mencapai kejayaan pada abad ke-14.",
      },
      {
        orderIndex: 5,
        questionText:
          "Pelabuhan rempah-rempah bersejarah di Kepulauan Maluku yang menjadi rebutan bangsa Eropa pada abad ke-16 berpusat di...",
        optionsJson: {
          A: "Ternate dan Tidore",
          B: "Pontianak dan Banjarmasin",
          C: "Medan dan Padang",
          D: "Kupang dan Dili",
        },
        correctAnswer: "A",
        explanation:
          "Kesultanan Ternate dan Tidore merupakan pusat perdagangan cengkih dan pala yang sangat strategis.",
      },
      {
        orderIndex: 6,
        questionText:
          "Deklarasi tahun 1957 yang menegaskan bahwa laut di antara pulau-pulau Indonesia merupakan satu kesatuan wilayah kedaulatan adalah...",
        optionsJson: {
          A: "Deklarasi Bogor",
          B: "Deklarasi Djuanda",
          C: "Perjanjian Renville",
          D: "Piagam Jakarta",
        },
        correctAnswer: "B",
        explanation:
          "Deklarasi Djuanda (13 Desember 1957) menjadi dasar pengakuan Indonesia sebagai Negara Kepulauan (Archipelagic State).",
      },
      {
        orderIndex: 7,
        questionText:
          "Pegunungan tertinggi di Indonesia yang memiliki Puncak Jaya berada di provinsi...",
        optionsJson: {
          A: "Sulawesi Tengah",
          B: "Kalimantan Timur",
          C: "Papua Tengah",
          D: "Nusa Tenggara Barat",
        },
        correctAnswer: "C",
        explanation:
          "Puncak Jaya (Carstensz Pyramid) di Pegunungan Sudirman terletak di wilayah Papua Tengah dengan ketinggian 4.884 mdpl.",
      },
      {
        orderIndex: 8,
        questionText:
          "Organisasi pendidikan yang didirikan oleh Ki Hajar Dewantara di Yogyakarta pada 3 Juli 1922 bernama...",
        optionsJson: {
          A: "Taman Siswa",
          B: "Sarekat Dagang Islam",
          C: "Indische Partij",
          D: "Perhimpunan Indonesia",
        },
        correctAnswer: "A",
        explanation:
          "Perguruan Nasional Taman Siswa memperjuangkan pendidikan yang memerdekakan rakyat Indonesia.",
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
        mode: quizData.mode,
        description: quizData.description,
        isTemplate: true,
        teacherId: null,
        questions: {
          create: quizData.questions,
        },
      },
    });

    console.log(
      `[Seed] Berhasil membuat template [${created.mode}] "${created.title}" dengan ${quizData.questions.length} soal.`
    );
  }
}

// Contoh kata dasar terlarang untuk inisialisasi tabel BannedWord (dikelola developer di Neon Console)
const INITIAL_BANNED_WORDS = [
  "anjing",
  "asu",
  "bacot",
  "bajingan",
  "bangsat",
  "bego",
  "brengsek",
  "goblok",
  "jancok",
  "kampret",
  "kontol",
  "memek",
  "ngentot",
  "tolol",
];

// Mengisi daftar kata dasar terlarang secara idempoten (aman dijalankan berulang)
async function seedBannedWords() {
  const result = await prisma.bannedWord.createMany({
    data: INITIAL_BANNED_WORDS.map((word) => ({ word })),
    skipDuplicates: true,
  });
  console.log(
    `[Seed] BannedWord selesai (${result.count} kata baru ditambahkan, duplikat dilewati).`
  );
}

async function main() {
  console.log("[Seed] Memulai pengisian data template CHRONICA...");
  await seedTemplateQuizzes();
  await seedBannedWords();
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
