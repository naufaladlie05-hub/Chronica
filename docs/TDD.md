# **Technical Design Document (TDD): CHRONICA (Fase 1 — Web Platform)**

**Versi Dokumen:** 1.0  
**Referensi Produk:** PRD CHRONICA v1.0  
**Target Eksekusi:** Antigravity (AI Coding Agent) & Evaluasi Mata Kuliah *Desain dan Pemrograman Web*  
**Arsitektur:** Monolithic Full-Stack JavaScript (1 Server Express melayani Frontend Statis \+ REST API \+ Socket.IO Real-Time)

## **1\. Arsitektur Sistem & Tech Stack**

Seluruh aplikasi berjalan dalam **satu repository dan satu proses Node.js** untuk menghilangkan masalah CORS, menyederhanakan deployment gratis di Render, dan menjaga kode tetap mudah dipahami saat responsi.

Plaintext  
\[Desktop Host Browser\] ──┐  
                         ├── HTTP (HTML/CSS/JS \+ REST API) ──► \[Express.js Server\] ──► \[Prisma ORM\] ──► \[PostgreSQL (Neon)\]  
\[Mobile Client Browser\] ─┘── WebSocket (Socket.IO) ──────────► \[In-Memory Game Engine\]

### **Daftar Teknologi & Dependensi (package.json)**

* **Runtime:** Node.js (v20 LTS)  
* **Frontend:** Semantic HTML5, Tailwind CSS (CLI build ke public/css/output.css), Vanilla JavaScript ES6+ (type="module")  
* **Backend & Real-Time:** express, socket.io, cors, helmet, cookie-parser, dotenv  
* **Database & ORM:** PostgreSQL (Neon Free Tier) \+ prisma & @prisma/client  
* **Autentikasi:** bcrypt (hash password), jsonwebtoken (JWT di HTTP-only cookie)  
* **File Excel/CSV & QR:** multer (memoryStorage), xlsx (SheetJS untuk parse upload & generate export .xlsx), qrcode (generate QR Code lobby)  
* **Validasi Input:** zod (validasi payload REST API & struktur Excel)

## **2\. Struktur Direktori Proyek**

Struktur ini memisahkan tanggung jawab per file agar modular, bersih, dan mudah ditelusuri:

Plaintext  
chronica-web/  
├── prisma/  
│   ├── schema.prisma              \# Definisi tabel database PostgreSQL  
│   └── seed.js                    \# Data awal paket soal template bawaan (misal: Sejarah Indonesia)  
├── src/  
│   ├── server.js                  \# Entry point: inisialisasi HTTP server, Express, & Socket.IO  
│   ├── config/  
│   │   ├── db.js                  \# Singleton PrismaClient  
│   │   └── env.js                 \# Validasi environment variables  
│   ├── middleware/  
│   │   ├── authMiddleware.js      \# Verifikasi JWT cookie untuk rute guru  
│   │   └── uploadMiddleware.js    \# Konfigurasi Multer (.xlsx/.csv, maks 2MB)  
│   ├── routes/  
│   │   ├── authRoutes.js          \# /api/auth/\*  
│   │   ├── quizRoutes.js          \# /api/quizzes/\*  
│   │   └── analyticsRoutes.js     \# /api/sessions/\*  
│   ├── controllers/  
│   │   ├── authController.js      \# Register, Login, Logout, Get Me  
│   │   ├── quizController.js      \# List kuis, download template, parse upload Excel/CSV, edit, duplikat, hapus kuis  
│   │   └── analyticsController.js \# Riwayat sesi, detail analitik soal/siswa, export Excel 2-sheet  
│   ├── game/  
│   │   ├── roomManager.js         \# Map\<PIN, RoomState\> di RAM \+ generator PIN 4 huruf  
│   │   ├── gameEngine.js          \# State machine (Lobby → Writing → Voting → Reveal → Recap → Podium)  
│   │   ├── decoySelector.js       \# Algoritma normalisasi, merge, Top-3 \+ 2 Random \+ Fisher-Yates  
│   │   ├── scoringEngine.js       \# Kalkulasi poin base, bonus kecepatan, tipu, & julukan/penghargaan  
│   │   └── socketHandler.js       \# Registrasi seluruh listener & emitter Socket.IO  
│   └── utils/  
│       └── excelHelper.js         \# Helper SheetJS (baca & tulis workbook .xlsx/.csv)  
├── public/                        \# File Frontend Statis (disajikan Express)  
│   ├── index.html                 \# Landing Page adaptif (Desktop vs Mobile)  
│   ├── login.html                 \# Halaman Login Guru  
│   ├── register.html              \# Halaman Daftar Akun Guru  
│   ├── dashboard.html             \# Dashboard Guru (Daftar Kuis, Upload Excel, Riwayat & Analitik)  
│   ├── host.html                  \# Layar Proyektor Host (Lobby, Soal, Voting, Reveal, Recap, Podium)  
│   ├── play.html                  \# Layar Mobile Client Siswa (Join, Warna Karakter, Main, Hasil)  
│   ├── assets/  
│   │   ├── sprites/Redspin.png          \# 1 file spritesheet karakter pixel (512x64, 8 frame)  
│   │   └── bg/hero-pixel.png            \# Aset latar belakang pixel art  
│   ├── css/  
│   │   ├── input.css              \# Tailwind directives \+ konfigurasi font pixel & pixelated rendering  
│   │   └── output.css             \# Hasil kompilasi Tailwind CSS  
│   └── js/  
│       ├── shared/  
│       │   ├── api.js             \# Wrapper Fetch API (cek response.ok, JSON handling)  
│       │   ├── avatarRenderer.js  \# Palette swap 1 sprite pixel via Offscreen/HTML5 Canvas  
│       │   └── domUtils.js        \# Helper DOM aman anti-XSS (textContent, createElement)  
│       ├── auth.js                \# Logika halaman login & register  
│       ├── dashboard.js           \# Logika dashboard guru, drag-drop upload, & tabel analitik  
│       ├── host/  
│       │   ├── hostMain.js        \# Entry point halaman Host  
│       │   ├── hostSocket.js      \# Handler event Socket.IO sisi Host  
│       │   └── hostUI.js          \# Render tiap fase layar proyektor \+ podium auto-slide 5 detik  
│       └── client/  
│           ├── playMain.js        \# Entry point halaman Mobile Siswa \+ auto-reconnect localStorage  
│           ├── playSocket.js      \# Handler event Socket.IO sisi Client  
│           └── playUI.js          \# Render tiap fase layar HP (warna, input palsu, voting, status)  
├── .env.example  
├── .gitignore  
├── package.json  
└── tailwind.config.js

## **3\. Desain Database (Prisma Schema — PostgreSQL)**

Data permainan aktif berjalan di RAM (roomManager.js) agar latensi rendah, lalu disimpan ke PostgreSQL dalam satu transaksi (prisma.\$transaction) saat sesi selesai agar analitik guru dan export Excel selalu akurat.

Cuplikan kode  
// prisma/schema.prisma  
generator client {  
  provider \= "prisma-client-js"  
}

datasource db {  
  provider \= "postgresql"  
  url      \= env("DATABASE\_URL")  
}

model Teacher {  
  id           String        @id @default(cuid())  
  fullName     String  
  email        String        @unique  
  passwordHash String  
  createdAt    DateTime      @default(now())  
  quizzes      Quiz\[\]  
  sessions     GameSession\[\]  
}

model Quiz {  
  id          String        @id @default(cuid())  
  title       String  
  description String?  
  isTemplate  Boolean       @default(false) // true \= paket soal bawaan sistem  
  teacherId   String?                       // null jika template bawaan  
  teacher     Teacher?      @relation(fields: \[teacherId\], references: \[id\], onDelete: Cascade)  
  questions   Question\[\]  
  sessions    GameSession\[\]  
  createdAt   DateTime      @default(now())  
}

model Question {  
  id            String     @id @default(cuid())  
  quizId        String  
  quiz          Quiz       @relation(fields: \[quizId\], references: \[id\], onDelete: Cascade)  
  orderIndex    Int  
  questionText  String  
  correctAnswer String  
  explanation   String?  
  roundLogs     RoundLog\[\]  
}

model GameSession {  
  id            String          @id @default(cuid())  
  pin           String  
  quizId        String  
  quiz          Quiz            @relation(fields: \[quizId\], references: \[id\], onDelete: Restrict)  
  teacherId     String  
  teacher       Teacher         @relation(fields: \[teacherId\], references: \[id\], onDelete: Cascade)  
  timerEnabled  Boolean         @default(true)  
  status        String          @default("COMPLETED") // COMPLETED \| ABORTED  
  startedAt     DateTime        @default(now())  
  endedAt       DateTime?  
  players       SessionPlayer\[\]  
  rounds        RoundLog\[\]  
}

model SessionPlayer {  
  id               String            @id @default(cuid())  
  sessionId        String  
  session          GameSession       @relation(fields: \[sessionId\], references: \[id\], onDelete: Cascade)  
  nickname         String  
  colorPaletteId   String  
  finalScore       Int               @default(0)  
  finalRank        Int               @default(0)  
  correctCount     Int               @default(0)  
  wrongCount       Int               @default(0)  
  fooledOthersCount Int              @default(0) // Berapa kali berhasil menipu pemain lain  
  fooledByCount    Int               @default(0) // Berapa kali tertipu jawaban palsu  
  avgAnswerMs      Int               @default(0) // Rata-rata kecepatan tebak benar (ms)  
  awardTitle       String?                       // Julukan akhir (misal: Raja Tipu)  
  decoys           DecoySubmission\[\]  
  votes            VoteRecord\[\]  
}

model RoundLog {  
  id           String            @id @default(cuid())  
  sessionId    String  
  session      GameSession       @relation(fields: \[sessionId\], references: \[id\], onDelete: Cascade)  
  questionId   String  
  question     Question          @relation(fields: \[questionId\], references: \[id\], onDelete: Restrict)  
  roundNumber  Int  
  correctCount Int               @default(0)  
  fooledCount  Int               @default(0)  
  decoys       DecoySubmission\[\]  
  votes        VoteRecord\[\]  
}

model DecoySubmission {  
  id             String        @id @default(cuid())  
  roundLogId     String  
  roundLog       RoundLog      @relation(fields: \[roundLogId\], references: \[id\], onDelete: Cascade)  
  playerId       String  
  player         SessionPlayer @relation(fields: \[playerId\], references: \[id\], onDelete: Cascade)  
  rawText        String        // Teks asli ketikan siswa  
  normalizedText String        // Teks hasil normalisasi untuk grouping  
  wasSelected    Boolean       @default(false) // Masuk 5 besar yang ditampilkan atau tidak  
  victimsCount   Int           @default(0)     // Jumlah pemain yang terkecoh jawaban ini  
}

model VoteRecord {  
  id             String        @id @default(cuid())  
  roundLogId     String  
  roundLog       RoundLog      @relation(fields: \[roundLogId\], references: \[id\], onDelete: Cascade)  
  voterId        String  
  voter          SessionPlayer @relation(fields: \[voterId\], references: \[id\], onDelete: Cascade)  
  chosenText     String  
  isCorrect      Boolean  
  responseTimeMs Int  
  pointsEarned   Int  
}

## **4\. State Machine & Manajemen Room (In-Memory)**

Setiap lobby aktif disimpan di roomManager.js dalam Map\<string, RoomState\> dengan key berupa PIN 4 huruf kapital (tanpa huruf ambigu seperti I, O, L agar mudah dibaca di proyektor).

### **Alur Transisi State**

Plaintext  
LOBBY ──(min 2 player & Host klik Next)──► WRITING\_DECOY  
                                                │  
                  (min 2 submit & Host klik Next / Timer habis)  
                                                ▼  
                                             VOTING  
                                                │  
                   (min 2 vote & Host klik Next / Timer habis)  
                                                ▼  
                                     REVEALING\_DECOY (loop)  
                                     \[tiap decoy berpemilih\]  
                                                │  
                                  (semua decoy berpemilih habis)  
                                                ▼  
                                       REVEALING\_ANSWER  
                                                │  
                      ┌─────────────────────────┴─────────────────────────┐  
              (Soal 1 s.d. N-1)                                    (Soal Terakhir)  
                      ▼                                                   ▼  
                 ROUND\_RECAP ──(Host klik Next)──► WRITING\_DECOY     FINAL\_PODIUM  
                                                   (Ronde berikutnya)  (Simpan DB)

### **Struktur RoomState Inti**

JavaScript  
const roomState \= {  
  pin: "NQAM",  
  hostSocketId: "socket\_xyz",  
  teacherId: "clx...",  
  quiz: { id: "...", title: "...", questions: \[ /\* array soal \*/ \] },  
  settings: {  
    timerEnabled: true,  
    writingDurationSec: 45,  
    votingDurationSec: 30,  
  },  
  phase: "LOBBY", // LOBBY \| WRITING\_DECOY \| VOTING \| REVEALING\_DECOY \| REVEALING\_ANSWER \| ROUND\_RECAP \| FINAL\_PODIUM  
  currentRoundIndex: 0,  
  phaseStartedAt: null,  
  phaseTimerHandle: null, // setTimeout reference (di-clear saat Host bypass)  
  players: new Map(), // key: playerId \-\> { playerId, sessionToken, socketId, nickname, colorPaletteId, isConnected, score, stats }  
  currentRound: {  
    decoys: new Map(),     // key: playerId \-\> { rawText, normalizedText, submittedAt }  
    displayOptions: \[\],    // Maks 6 opsi: { optionId, label: 'A'..'F', text, isReal, authorIds: \[\] }  
    votes: new Map(),      // key: playerId \-\> { optionId, responseTimeMs, pointsEarned }  
    revealQueue: \[\],       // Array optionId decoy yang memiliki \>= 1 pemilih  
    revealCursor: 0,       // Indeks aktif saat looping reveal decoy  
    revealSubStage: null,  // CHOICE | VOTERS | VERDICT | ANTICIPATION | REVEALED  
  },  
  revealTimerHandle: null, // setTimeout reference untuk sekuens reveal otomatis  
  revealGeneration: 0,     // Penjaga race condition saat skip_reveal / play_again  
  completedRounds: \[\],     // Snapshot hasil tiap ronde untuk batch-insert ke DB saat FINAL\_PODIUM  
};

### **Aturan Timer & Bypass**

* Jika timerEnabled \=== true, server menjalankan setTimeout sesuai durasi fase dan mengirim phaseEndsAt (timestamp UTC) ke semua client agar countdown di Host dan HP sinkron.  
* Host dapat menekan Next \> kapan saja selama syarat minimum (**≥ 2 pemain sudah submit/vote**) terpenuhi; server langsung memanggil clearTimeout(room.phaseTimerHandle) dan memindahkan fase.  
* Jika timerEnabled \=== false, perpindahan fase 100% menunggu aksi tombol Next \> dari Host.

### **Mekanisme Disconnect & Reconnect**

* Saat join pertama kali, server mengembalikan { playerId, sessionToken, pin } yang disimpan di localStorage HP siswa.  
* Jika koneksi putus (disconnect event), pemain **tidak dihapus** jika fase bukan LOBBY—statusnya diubah menjadi isConnected: false.  
* Saat siswa membuka ulang play.html, client otomatis mengirim client:reconnect dengan { pin, sessionToken }. Server memverifikasi token, memperbarui socketId, dan langsung mengirim state fase yang sedang berlangsung saat itu. Ronde yang terlewat otomatis bernilai \+0.

## **5\. Algoritma Inti (Siap Implementasi)**

### **5.1 Normalisasi Teks & Anti-Jawaban Asli (decoySelector.js)**

JavaScript  
export function normalizeAnswer(text) {  
  return String(text \|\| "")  
    .trim()  
    .replace(/\\s+/g, " ")  
    .toLowerCase();  
}

* Saat siswa mengirim jawaban palsu, jika normalizeAnswer(input) \=== normalizeAnswer(question.correctAnswer), server langsung mengembalikan ack error { ok: false, code: "MATCHES\_REAL\_ANSWER", message: "Itu jawaban aslinya\! Buat jawaban palsu lain." }.

### **5.2 Penggabungan & Seleksi Maksimal 6 Opsi (decoySelector.js)**

JavaScript  
export function buildDisplayOptions(decoyEntries, correctAnswer) {  
  // 1\. Gabungkan jawaban palsu yang identik secara normalisasi  
  const groupMap \= new Map();  
  for (const entry of decoyEntries) {  
    if (\!groupMap.has(entry.normalizedText)) {  
      groupMap.set(entry.normalizedText, {  
        text: entry.rawText.trim(),  
        normalizedText: entry.normalizedText,  
        authorIds: \[entry.playerId\],  
        count: 1,  
      });  
    } else {  
      const group \= groupMap.get(entry.normalizedText);  
      group.authorIds.push(entry.playerId);  
      group.count \+= 1;  
    }  
  }

  const groups \= Array.from(groupMap.values());  
  let selectedDecoys \= \[\];

  if (groups.length \<= 5) {  
    selectedDecoys \= groups;  
  } else {  
    // 2\. Acak dulu untuk tie-breaking yang adil pada frekuensi yang sama, lalu urutkan menurun  
    const shuffled \= fisherYatesShuffle(\[...groups\]);  
    shuffled.sort((a, b) \=\> b.count \- a.count);

    // 3 Terpopuler  
    const top3 \= shuffled.slice(0, 3);  
    // 2 Acak Murni dari sisa kelompok  
    const remaining \= fisherYatesShuffle(shuffled.slice(3));  
    const random2 \= remaining.slice(0, 2);

    selectedDecoys \= \[...top3, ...random2\];  
  }

  // 3\. Gabungkan dengan 1 jawaban asli & acak posisi akhir (maks 6 opsi: A-F)  
  const combined \= \[  
    ...selectedDecoys.map((d, idx) \=\> ({  
      optionId: \`decoy\_\${idx}\`,  
      text: d.text,  
      isReal: false,  
      authorIds: d.authorIds,  
    })),  
    {  
      optionId: "real\_answer",  
      text: correctAnswer,  
      isReal: true,  
      authorIds: \[\],  
    },  
  \];

  const finalOptions \= fisherYatesShuffle(combined);  
  const labels \= \["A", "B", "C", "D", "E", "F"\];  
  return finalOptions.map((opt, idx) \=\> ({ ...opt, label: labels\[idx\] }));  
}

### **5.3 Perhitungan Poin & Bonus Kecepatan (scoringEngine.js)**

* **Menebak Jawaban Asli (isReal \=== true):**  
  * Base: \+600.  
  * **Jika Timer ON:** speedBonus \= Math.round(400 \* Math.max(0, 1 \- responseTimeMs / (votingDurationSec \* 1000))) (rentang 0..400).  
  * **Jika Timer OFF:** Urutkan semua penjawab benar berdasarkan responseTimeMs tercepat (rank 0..k-1). speedBonus \= k \=== 1 ? 400 : Math.round(400 \- (rank / (k \- 1)) \* 300\) (tercepat \+400, paling lambat \+100).  
* **Berhasil Menipu Pemain Lain:**  
  * Untuk setiap opsi decoy dengan jumlah pemilih V \>= 1, setiap pemain dalam authorIds menerima \+500 \* V.  
* **Memilih Jawaban Palsu / Tidak Memilih:** \+0.

### **5.4 Penghargaan Spesial & Julukan Akhir (scoringEngine.js)**

Dihitung otomatis saat masuk fase FINAL\_PODIUM:

* **Raja Tipu (Paling Banyak Nipu):** Pemain dengan fooledOthersCount tertinggi (minimal \> 0).  
* **Korban Hoaks (Paling Banyak Tertipu):** Pemain dengan fooledByCount tertinggi (minimal \> 0).  
* **Detektif Sejati (Akurasi Tertinggi):** Pemain dengan correctCount tertinggi (tie-breaker: avgAnswerMs tercepat).  
* **Si Kilat (Respon Tercepat):** Pemain dengan avgAnswerMs terendah di antara pemain yang minimal menjawab benar 1 kali.  
* **Karangan Terbaik (Best Lie):** Teks jawaban palsu dari completedRounds dengan victimsCount tertinggi (minimal \> 0), beserta nama pembuatnya.  
* Pemain Top 3 yang tidak memegang penghargaan utama tetap mendapatkan julukan kontekstual (misal: *"Strategis Andal"*, *"Pemburu Poin"*, *"Penantang Tangguh"*).

## **6\. Kontrak REST API (Express.js)**

Semua response menggunakan format JSON konsisten: { "success": true, "data": ... } atau { "success": false, "error": "Pesan error" }.

| Method | Endpoint | Auth | Deskripsi & Payload |
| :---- | :---- | :---- | :---- |
| POST | /api/auth/register | Publik | Body: { fullName, email, password, confirmPassword }. Validasi min 8 karakter huruf+angka, hash bcrypt, set JWT cookie. |
| POST | /api/auth/login | Publik | Body: { email, password, rememberMe }. Verifikasi bcrypt, set HTTP-only JWT cookie. |
| POST | /api/auth/logout | Guru | Hapus JWT cookie. |
| GET | /api/auth/me | Guru | Kembalikan profil guru aktif (id, fullName, email). |
| GET | /api/quizzes | Guru | Ambil daftar paket soal template bawaan (isTemplate: true) \+ paket soal milik guru. |
| GET | /api/quizzes/template-download | Guru | Unduh file .xlsx template resmi dengan header no, pertanyaan, jawaban\_benar, pembahasan \+ 2 baris contoh. |
| POST | /api/quizzes/upload | Guru | multipart/form-data (title, file .xlsx/.csv). Validasi header & baris teks via SheetJS, simpan ke DB, kembalikan pratinjau soal. |
| PUT | /api/quizzes/:id | Guru | Perbarui title, description, dan daftar questions pada paket soal kustom milik guru (bukan template bawaan) menggunakan prisma.\$transaction (min 1 soal, pertanyaan maks 500 char, jawaban benar maks 80 char). |
| POST | /api/quizzes/:id/duplicate | Guru | Duplikasi paket template bawaan (atau paket milik guru) menjadi paket soal kustom baru milik guru aktif dan kembalikan data kuis baru. |
| DELETE | /api/quizzes/:id | Guru | Hapus paket soal kustom milik guru sendiri (tidak bisa menghapus template bawaan). |
| GET | /api/sessions | Guru | Ambil daftar riwayat sesi game guru (Tanggal, Nama Kuis, PIN, Jumlah Pemain, Rata-rata Akurasi). |
| GET | /api/sessions/:id/analytics | Guru | Kembalikan 3 blok data: ringkasan sesi, analisis per soal (akurasi & top decoy), dan rekap per siswa (poin, benar/salah, nipu, decoy paling kreatif). |
| GET | /api/sessions/:id/export | Guru | Generate & unduh file .xlsx 2 sheet (Rekap\_Siswa dan Analisis\_Soal) dengan Content-Disposition: attachment. |

## **7\. Kontrak Event Real-Time (Socket.IO)**

### **Event dari Host (Desktop) → Server**

| Event | Payload | Aksi Server |
| :---- | :---- | :---- |
| host:create\_room | { quizId, timerEnabled, writingDurationSec, votingDurationSec } | Verifikasi JWT cookie pada handshake, buat PIN 4 huruf \+ QR DataURL, join socket ke room PIN, balas { pin, qrDataUrl }. |
| host:start\_game | { pin } | Validasi pemain aktif ≥ 2, ubah fase ke WRITING\_DECOY, mulai timer (jika aktif), broadcast soal ronde 1\. |
| host:next\_step | { pin } | Tombol universal Next \> Host. Validasi syarat minimum (≥ 2 submit/vote di fase input/voting), clear timer (bypass), dan lanjut ke fase berikutnya (saat keluar dari Voting langsung memicu sekuens reveal otomatis). |
| host:skip\_reveal | { pin } | Memotong sekuens reveal otomatis dan langsung masuk ke ROUND\_RECAP atau FINAL\_PODIUM. |
| host:play\_again | { pin } | Reset skor, timer reveal, & ronde di room yang sama, kembali ke fase LOBBY dengan pemain yang masih terhubung. |

### **Event dari Client (HP) → Server**

| Event | Payload | Aksi Server |
| :---- | :---- | :---- |
| client:join\_room | { pin, nickname, colorPaletteId } | Validasi PIN & nama unik (trim), buat playerId & sessionToken, simpan ke room.players, balas token ke client, broadcast room:players\_updated. |
| client:reconnect | { pin, sessionToken } | Pulihkan sesi pemain yang disconnect/refresh, kembalikan snapshot fase aktif ke client. |
| client:update\_color | { pin, colorPaletteId } atau { pin, primaryColor, secondaryColor } | Ubah kombinasi warna primer & sekunder karakter di room.players (format "#PRIMER\|#SEKUNDER"), langsung broadcast room:player\_color\_updated ke Host & Lobby. |
| client:submit\_decoy | { pin, text } | Validasi 1x submit, panjang 1–80 char, tolak jika sama dengan jawaban asli. Simpan decoy, broadcast progres X/N ke Host & semua Client. |
| client:submit\_vote | { pin, optionId } | Validasi 1x vote & bukan decoy milik sendiri. Catat responseTimeMs, broadcast progres X/N. |

### **Event dari Server → Host & Client**

| Event | Target | Payload Utama |
| :---- | :---- | :---- |
| room:players\_updated | Host & Client | { players: \[{ playerId, nickname, colorPaletteId, isConnected }\], canStart } |
| room:player\_color\_updated | Host & Client | { playerId, colorPaletteId } |
| game:phase\_writing | Host & Client | { roundNumber, totalRounds, questionText, phaseEndsAt, totalPlayers } |
| game:progress\_updated | Host & Client | { submittedCount, totalPlayers, canHostAdvance } |
| game:phase\_voting | Host & Client | { roundNumber, questionText, options: \[{ optionId, label, text, isOwnDecoy }\], phaseEndsAt } *(Catatan: field isOwnDecoy dipersonalisasi per socket client agar tombol opsi miliknya di-disable; isReal TIDAK pernah dikirim ke client di fase ini\!)* |
| game:reveal\_decoy | Host & Client | { stage: "CHOICE"\|"VOTERS"\|"VERDICT", decoyText, victims: \[...\], authors: \[...\], pointsPerAuthor, personalOutcome } *(CHOICE & VOTERS merahasiakan authors; VERDICT baru mengirim vonis FOOLED merah \+0 / DECEIVER hijau \+poin)* |
| game:reveal\_answer | Host & Client | { stage: "CHOICE"\|"VOTERS"\|"VERDICT", label, optionText, correctAnswer, explanation, voters: \[...\], winners: \[...\], nobodyChose: boolean, personalOutcome } *(CHOICE & VOTERS identik anti-spoiler dengan reveal decoy dan mengirim correctAnswer=null; VERDICT baru membuka badge hijau & poin)* |
| game:round\_recap | Host & Client | { roundNumber, leaderboard: \[...\], personalSummary } |
| game:final\_podium | Host & Client | { top3: \[...\], specialAwards: \[...\], bestLie, fullLeaderboard: \[...\], personalFinal, personalAwards } |

## **8\. Arsitektur Frontend, Aset Karakter, & Aksesibilitas**

### **8.1 Teknik Dual-Color Swap 1 File Spritesheet Karakter (avatarRenderer.js)**

Karena seluruh pemain menggunakan **1 file spritesheet pixel** (`Redspin.png`, ukuran 512×64 px, tepat 8 frame masing-masing 64×64 px), perubahan warna dilakukan secara akurat menggunakan **HTML5 Canvas Pixel Palette Swap**:

* Sediakan **8 Warna Primer** (badan atas) × **8 Warna Sekunder** (perut & kaki) = **64 kombinasi** yang disimpan dalam string `"#PRIMER|#SEKUNDER"` pada `colorPaletteId` agar skema database `SessionPlayer` tetap utuh.  
* Pada `ImageData` dengan toleransi RGB tipis (±8): piksel `#AC3232` diganti **Warna Primer**, piksel `#F3F1D8` diganti **Warna Sekunder**, piksel `#BFBEAA` diganti versi ~20% lebih gelap dari Warna Sekunder untuk shading, sedangkan `#FFFFFF`, `#000000`, `#010501`, dan `#17181C` tetap utuh.  
* Frame ke-1 (`x: 0, y: 0, w: 64, h: 64`) dipakai untuk ikon diam, sementara seluruh 8 frame 512×64 dipakai untuk animasi selebrasi/spin (`steps(8, end)`).  
* Semua elemen karakter menggunakan class pixelated (image-rendering: pixelated;) sehingga tetap tajam tanpa blur di proyektor maupun HP.

### **8.2 Keamanan DOM & Responsivitas**

* **Strict Anti-XSS:** Semua teks dinamis (nama pemain, teks soal, jawaban palsu) **wajib** dipasang menggunakan element.textContent, **dilarang keras** menggunakan innerHTML untuk data input pengguna.  
* **Adaptif Desktop vs Mobile (index.html):** Menggunakan utility responsif Tailwind (hidden lg:flex dan flex lg:hidden) agar pengunjung Mobile langsung melihat form **Enter Game PIN** & tombol **Scan QR**, sementara Desktop langsung melihat kartu **Buat / Host Lobby** dan **Soal Kustom**.  
* **Semantic HTML & Lighthouse:** Seluruh halaman menggunakan \<header\>, \<nav\>, \<main\>, \<section\>, \<footer\>, label form yang terhubung (for/id), atribut alt pada gambar, serta aria-live="polite" pada counter progres dan notifikasi skor.  
* **Ending Ala Fibbage (Host):** Pada hostUI.js, layar FINAL\_PODIUM memutar intro tumpukan peringkat bottom-to-top + Spotlight Juara #1 (avatar spin 8 frame), lalu menampilkan 2 panel stabil: Daftar Peringkat Lengkap (`#1..#N`) dan Kartu Gelar Auto-Flip otomatis tiap ~4 detik tanpa tombol jeda.

## **9\. Strategi Keamanan & Penanganan Error**

* **Proteksi Cheat di Client:** Payload game:phase\_voting **tidak pernah** menyertakan properti isReal atau correctAnswer agar siswa tidak bisa mengintip jawaban lewat Chrome DevTools (tab Network).  
* **Keamanan File Upload:** multer membatasi ukuran maksimal **2MB** di memori (tidak menulis file mentah ke disk server) dan hanya menerima MIME/ekstensi .xlsx dan .csv.  
* **Keamanan Auth:** Password di-hash dengan bcrypt (cost factor 10); JWT disimpan dalam cookie berbendera httpOnly: true, sameSite: 'lax', secure: true (saat production).  
* **Graceful Error State:** Setiap halaman memiliki komponen banner error, loading state, dan empty state yang informatif jika jaringan terputus atau file Excel tidak sesuai template.

## **10\. Strategi Deployment Gratis & Mode Expo**

### **Environment Variables (.env)**

Cuplikan kode  
PORT=3000  
NODE\_ENV=production  
DATABASE\_URL="postgresql://user:pass@ep-xxxx.neon.tech/chronica?sslmode=require"  
JWT\_SECRET="ganti\_dengan\_random\_string\_minimal\_32\_karakter"  
BASE\_URL="https\://chronica-web.onrender.com"

### **Jalur 1 — Online Harian & Demo Dosen (100% Gratis: Render \+ Neon)**

> 1. Buat database PostgreSQL gratis di **Neon** dan salin DATABASE\_URL.  
> 2. Push kode ke repository **GitHub** (pastikan .env masuk .gitignore).  
> 3. Buat **Web Service (Free)** di **Render** yang terhubung ke repo GitHub:  
   * **Build Command:** npm install && npx prisma generate && npx prisma migrate deploy && npm run build:css  
   * **Start Command:** npm start  
> 4. Masukkan seluruh variabel .env pada tab *Environment* di Render.

### **Jalur 2 — Cadangan Performa Penuh Saat Expo (PC Sendiri Jadi Server, 100% Gratis)**

> 1. Jalankan server secara lokal di PC (npm start pada localhost:3000).  
> 2. Jalankan perintah berikut di terminal:  
>    Bash  
>    cloudflared tunnel \--url http\://localhost:3000

> 3. Salin URL publik \[https\://xxxx.trycloudflare.com\](https\://xxxx.trycloudflare.com) yang muncul, set ke BASE\_URL (atau biarkan aplikasi mendeteksi window.location.origin secara otomatis untuk QR Code). Pengunjung Expo langsung bisa scan QR dari jaringan seluler masing-masing dengan latensi super rendah.

## **11\. Urutan Eksekusi Implementasi untuk Antigravity (Build Order)**

Instruksikan Antigravity untuk mengeksekusi proyek secara bertahap agar tiap modul bisa diuji sebelum lanjut ke tahap berikutnya:

> 1. **Tahap 1 — Fondasi & Database:** Inisialisasi package.json, Tailwind CSS, Prisma Schema, koneksi Neon PostgreSQL, dan prisma/seed.js (minimal 1 paket kuis template Sejarah Indonesia dengan 5 soal).  
> 2. **Tahap 2 — Autentikasi & Manajemen Kuis Excel:** Implementasi authController, quizController, excelHelper.js, serta halaman index.html, login.html, register.html, dan tab Kuis pada dashboard.html (termasuk download template, drag-drop upload .xlsx/.csv, serta fitur Edit Paket Soal & Duplikat-Edit Template di modal pratinjau).  
> 3. **Tahap 3 — Game Engine & Unit Logic:** Implementasi roomManager.js, decoySelector.js, scoringEngine.js, dan gameEngine.js. Uji algoritma Top-3 \+ 2 Random, anti-jawaban asli, dan perhitungan poin secara terpisah.  
> 4. **Tahap 4 — Real-Time Socket.IO & Halaman Main:** Implementasi socketHandler.js, avatarRenderer.js (palette swap), host.html \+ hostUI.js, dan play.html \+ playUI.js (termasuk QR Code, animasi gugur/berhasil sederhana, timer \+ bypass, auto-reconnect, dan podium auto-slide 5 detik).  
> 5. **Tahap 5 — Analitik Guru & Export Excel:** Implementasi analyticsController.js (simpan sesi ke DB saat FINAL\_PODIUM), tampilan tabel analitik di dashboard.html, dan fitur export .xlsx 2 sheet (Rekap\_Siswa & Analisis\_Soal).  
> 6. **Tahap 6 — Polish Visual & Audit:** Penyesuaian akhir warna/tipografi sesuai demo figma chronica.pdf, audit Google Lighthouse (Accessibility, Best Practices, SEO), uji simulasi banyak tab/perangkat, lalu deploy ke Render.

## **12\. Peta Cepat untuk Responsi Dosen (Ringkasan Alur Kode)**

Jika dosen bertanya bagian kode tertentu saat demo/responsi, acuan cepatnya adalah:

* **Tampilan & Aksesibilitas:** Semua file di public/\*.html (Semantic HTML5) dan public/css/input.css (Tailwind).  
* **Interaksi Browser & Keamanan Teks:** public/js/shared/api.js (Fetch API) dan domUtils.js (pakai textContent, bukan innerHTML).  
* **API & Login Aman:** src/controllers/authController.js (bcrypt \+ JWT) dan src/middleware/authMiddleware.js.  
* **Logika Game & Real-Time:** src/game/socketHandler.js (pintu masuk WebSocket), decoySelector.js (algoritma penggabungan & acak maks 6 opsi), dan scoringEngine.js (hitung poin \+ bonus kecepatan).  
* **Database & Laporan Excel:** prisma/schema.prisma (struktur tabel PostgreSQL) dan src/controllers/analyticsController.js \+ excelHelper.js (SheetJS export .xlsx).

## **13\. Referensi Teknis Resmi**

* **Express.js Documentation:** [https\://expressjs.com/](https://expressjs.com/)  
* **Socket.IO v4 Server & Client API:** [https\://socket.io/docs/v4/](https://socket.io/docs/v4/)  
* **Prisma ORM with PostgreSQL:** [https\://www\.prisma.io/docs/orm/overview/databases/postgresql](https://www.prisma.io/docs/orm/overview/databases/postgresql)  
* **SheetJS (xlsx) Node.js Documentation:** [https\://docs.sheetjs.com/docs/getting-started/installation/nodejs](https://docs.sheetjs.com/docs/getting-started/installation/nodejs)  
* **Tailwind CSS CLI Installation:** [https\://tailwindcss.com/docs/installation](https://tailwindcss.com/docs/installation)  
* **MDN Canvas ImageData (untuk Palette Swap Sprite):** [https\://developer.mozilla.org/en-US/docs/Web/API/Canvas\_API/Tutorial/Pixel\_manipulation\_with\_canvas](https://developer.mozilla.org/en-US/docs/Web/API/Canvas_API/Tutorial/Pixel_manipulation_with_canvas)  
* **Render Deploy Node/Express:** [https\://render.com/docs/deploy-node-express-app](https://render.com/docs/deploy-node-express-app)  
* **Neon Serverless PostgreSQL:** [https\://neon.tech/docs/introduction](https://neon.tech/docs/introduction)  
* **Cloudflare Quick Tunnels (cloudflared):** [https\://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/)

PRD dan TDD untuk **CHRONICA Fase 1 (Web Platform)** sudah lengkap dan siap langsung kamu salin/berikan ke Antigravity. Apakah kamu ingin aku buatkan **file template Excel/CSV contoh** atau **prompt khusus siap tempel untuk Antigravity** agar eksekusinya mengikuti PRD & TDD ini secara disiplin, atau mau langsung kita lanjut ke diskusi **Fase 2 (Mode Eksplorasi mirip Zep Quiz untuk Produksi Multimedia Interaktif)**?