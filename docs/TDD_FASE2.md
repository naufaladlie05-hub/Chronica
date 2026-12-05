# **Technical Design Document (TDD): CHRONICA — Fase 2 (Monorepo Terpadu: Web, Flutter App, Unity 2022.3.62f3 WebGL, & Gemini AI)**

**Versi Dokumen:** 2.0 (docs/TDD\_FASE2.md)  
**Basis Kode:** Ekspansi langsung di atas repo Fase 1 (D:\\SPECIAL EXPO\\CHRONICA) tanpa memecah backend/database  
**Prinsip Kunci:** *Zero-breaking change* terhadap Web Fase 1, **0% AI-generated art** (seluruh aset visual & audio dari aset asli CHRONICA, *screenshot* aplikasi, atau sumber web berlisensi CC0/bebas pakai dengan atribusi penuh), dan kode tetap modular agar mudah dijelaskan saat *responsi*.

## **1\. Arsitektur Monorepo & Proteksi Deployment**

Seluruh komponen berbagi satu repository. Deploy Web di **Render** tetap membaca package.json di root sehingga folder mobile\_app/ dan unity\_exploration/ tidak akan mengganggu server produksi.

Plaintext  
D:\\SPECIAL EXPO\\CHRONICA\\  
├── src/                                  \# Backend Express \+ Socket.IO (Fase 1 \+ Ekspansi Fase 2\)  
│   ├── routes/  
│   │   ├── studentRoutes.js              \# BARU: Auth, Profil, Riwayat, Solo, Evaluasi Siswa  
│   │   └── aiRoutes.js                   \# BARU: Evaluasi AI Siswa & Generator Soal AI Guru  
│   ├── controllers/  
│   │   ├── studentController.js          \# BARU  
│   │   └── aiController.js               \# BARU  
│   ├── services/  
│   │   └── aiService.js                  \# BARU: Wrapper Gemini API \+ Guardrails \+ Cache  
│   └── game/  
│       ├── exploreEngine.js              \# BARU: State machine peta, peti fixed-but-random, penalti intip  
│       └── exploreSocketHandler.js       \# BARU: Real-time posisi, peti, spectate guru  
├── public/                               \# Web Frontend (Fase 1 \+ Update Fase 2\)  
│   ├── host-explore.html                 \# BARU: Layar proyektor Guru (Unity WebGL Host/Spectate)  
│   ├── explore-webgl/                    \# BARU: Hasil build Unity WebGL (Compression: Disabled)  
│   └── js/host/hostExplore.js            \# BARU: Bridge JS \<-\> Unity untuk kontrol & spectate guru  
├── prisma/  
│   ├── schema.prisma                     \# DIPERLUAS (backward-compatible)  
│   └── seed.js                           \# DIPERLUAS (+2 template paket soal Eksplorasi PG)  
├── docs/  
│   ├── PRD.md, TDD.md                    \# Dokumen Fase 1 (arsip utuh)  
│   ├── PRD\_FASE2.md, TDD\_FASE2.md        \# Dokumen Fase 2  
│   └── CREDITS.md                        \# BARU: Daftar atribusi seluruh aset pihak ketiga  
├── mobile\_app/                           \# BARU: Aplikasi Android Flutter \+ Dart  
│   └── assets/  
│       ├── sprites/Redspin.png           \# Salinan aset karakter dual-color  
│       └── unity\_webgl/                  \# Salinan build Unity WebGL lokal (offline di dalam APK)  
└── unity\_exploration/                    \# BARU: Proyek Unity 2D (2022.3.62f3 LTS)

### **Aturan Wajib .gitignore (Tambahan Fase 2\)**

Tambahkan baris berikut agar repository GitHub tetap ringan dan cepat saat di-push maupun di-deploy ke Render:

Cuplikan kode  
\# Flutter Build & Cache  
mobile\_app/build/  
mobile\_app/.dart\_tool/  
mobile\_app/.flutter-plugins\*  
mobile\_app/android/.gradle/

\# Unity 2022.3 Cache & Build Temp  
unity\_exploration/Library/  
unity\_exploration/Temp/  
unity\_exploration/Obj/  
unity\_exploration/Build/  
unity\_exploration/Builds/  
unity\_exploration/Logs/  
unity\_exploration/UserSettings/

*(Catatan: hasil build WebGL final yang sudah bersih di public/explore-webgl/ dan mobile\_app/assets/unity\_webgl/ tetap dikelola rapi; ukuran build dijaga ringkas \< 25 MB dengan kompresi tekstur pixel art Point / No Filter).*

## **2\. Ekstensi Skema Database (prisma/schema.prisma)**

Semua perubahan bersifat **aditif** (menggunakan @default atau opsional ?) sehingga data Fase 1 di Neon PostgreSQL tidak terhapus saat menjalankan npm run db:push.

Cuplikan kode  
enum GameMode {  
  DECEPTION    // Mode Tipu-Tipu (Fase 1\)  
  EXPLORATION  // Mode Eksplorasi 2D PG (Fase 2\)  
}

model Student {  
  id             String          @id @default(cuid())  
  name           String  
  email          String          @unique  
  passwordHash   String  
  primaryColor   String          @default("\#AC3232")  
  secondaryColor String          @default("\#F3F1D8")  
  badgesJson     Json            @default("\[\]") // Contoh: \["RAJA\_TIPU", "PENJELAJAH\_KILAT"\]  
  createdAt      DateTime        @default(now())  
  sessions       SessionPlayer\[\]  
  evaluations    AiEvaluation\[\]  
}

// \--- Perubahan pada Model Existing \---  
// 1\. Model Quiz: tambah kolom \`mode GameMode @default(DECEPTION)\`  
// 2\. Model Question: tambah kolom \`optionsJson Json?\`  
//    Format untuk EXPLORATION: {"A": "...", "B": "...", "C": "...", "D": "..."}  
//    (Kolom \`correctAnswer\` tetap dipakai: isi teks untuk DECEPTION, isi "A"/"B"/"C"/"D" untuk EXPLORATION)  
// 3\. Model GameSession: tambah kolom:  
//    \`mode GameMode @default(DECEPTION)\`  
//    \`isSolo Boolean @default(false)\`  
//    \`explorationConfig Json?\` (durasi timer global, seed/daftar anchor peti aktif)  
// 4\. Model SessionPlayer: tambah kolom:  
//    \`studentId String?\` \+ relasi \`student Student? @relation(fields: \[studentId\], references: \[id\])\`  
//    \`peekCount Int @default(0)\`  
//    \`finishTimeMs Int?\`

model ExplorationAttempt {  
  id              String        @id @default(cuid())  
  sessionId       String  
  sessionPlayerId String  
  questionId      String  
  anchorIndex     Int           // Indeks titik jangkar peti di peta (0..34)  
  wasPeeked       Boolean       @default(false) // true jika pernah buka \-\> tutup \-\> buka lagi  
  selectedOption  String?       // "A" \| "B" \| "C" \| "D"  
  isCorrect       Boolean       @default(false)  
  pointsAwarded   Int           @default(0)  
  answeredAt      DateTime      @default(now())

  session         GameSession   @relation(fields: \[sessionId\], references: \[id\], onDelete: Cascade)  
  player          SessionPlayer @relation(fields: \[sessionPlayerId\], references: \[id\], onDelete: Cascade)

  @@unique(\[sessionPlayerId, questionId\]) // Menjamin aturan keras 1x jawab per peti per siswa  
}

model AiEvaluation {  
  id              String        @id @default(cuid())  
  sessionId       String  
  sessionPlayerId String        @unique // Cache keras: 1x generate per pemain per sesi  
  studentId       String?       // Diisi jika siswa Login agar tersimpan di Catatan Belajar  
  mode            GameMode  
  resultJson      Json          // { ringkasan\_performa, topik\_perlu\_diperkuat\[\], materi\_ringkas }  
  createdAt       DateTime      @default(now())

  student         Student?      @relation(fields: \[studentId\], references: \[id\], onDelete: SetNull)  
}

## **3\. Kontrak REST API Baru & Pembaruan Endpoint**

Seluruh endpoint tetap menggunakan validasi **Zod** dan format respons standar { success, data, error }. Untuk Flutter Mobile, autentikasi mendukung **Authorization: Bearer \<token\>** di samping *HttpOnly Cookie* milik Web.

| Kategori | Method & Endpoint | Akses | Fungsi Utama |
| :---- | :---- | :---- | :---- |
| **Akun Siswa** | POST /api/students/register & /login | Publik | Daftar & masuk akun siswa (bcrypt \+ JWT 7 hari). |
| **Akun Siswa** | GET /api/students/me & PUT /api/students/profile | Student JWT | Ambil profil, ubah nama, simpan warna 8×8 permanen, ambil lencana. |
| **Akun Siswa** | GET /api/students/history & /evaluations | Student JWT | Daftar riwayat sesi (Tipu-Tipu & Eksplorasi) \+ arsip Catatan Belajar AI. |
| **Solo Mode** | GET /api/students/solo/quizzes & POST /api/students/solo/start | Student JWT | Ambil daftar paket template PG bawaan & mulai sesi Eksplorasi Mandiri. |
| **Deteksi PIN** | GET /api/rooms/:pin/info | Publik | Cek PIN 4 huruf → mengembalikan { mode: "DECEPTION" \| "EXPLORATION", quizTitle, status } agar Flutter otomatis mengarahkan ke layar mode yang tepat. |
| **Kuis PG** | GET /api/quizzes/template/exploration | Teacher JWT | Unduh template .xlsx Eksplorasi PG (no, pertanyaan, opsi\_a..d, kunci\_jawaban, pembahasan, maks 25 soal). |
| **AI Siswa** | POST /api/ai/evaluate-session | Publik / Student | Menerima { sessionId, sessionPlayerId }. Cek tabel AiEvaluation dulu (cache hit → langsung return). Jika belum ada, panggil Gemini lalu simpan. |
| **AI Guru** | POST /api/ai/generate-quiz | Teacher JWT | Menerima { mode, topic, level, count, difficulty }. Rate-limit **10x/jam/guru**. Mengembalikan draf JSON siap edit di modal. |
| **Export Excel** | GET /api/sessions/:id/export | Teacher JWT | Otomatis cabang berdasarkan session.mode: layout *Tipu-Tipu* (eksisting) atau layout *Eksplorasi PG* (Rekap\_Siswa \+ Analisis\_Soal dengan distribusi A/B/C/D & jumlah intip). |

## **4\. Kontrak Socket.IO Real-Time Mode Eksplorasi**

Menggunakan prefix explore:\* agar tidak bentrok dengan event Fase 1\. Seluruh kalkulasi skor, validasi penalti, dan status peti dikontrol penuh oleh server (*server-authoritative*).

### **4.1 Alur State Machine Peti (*Anti-Exploit Penalti Intip*)**

Setiap pasangan (playerId, chestId) memiliki status di memori server:

> 1. UNOPENED → Siswa menekan Interaksi (explore:chest-open) → status menjadi **OPENING\_FIRST**. Server mengirim teks soal \+ 4 opsi (tanpa correctAnswer dan tanpa explanation\!).  
> 2. **Cabang A (Langsung Jawab):** Siswa kirim explore:chest-answer saat status OPENING\_FIRST → **tanpa penalti**.  
   * Jika benar: points \= 1000 \+ Math.round((remainingMs / totalDurationMs) \* 300\)  
   * Jika salah: points \= 0  
   * Status berubah permanen menjadi **ANSWERED**. Server balas { isCorrect, correctOption, explanation, pointsAwarded, wasPenalized: false }.  
> 3. **Cabang B (Keluar / Menunda):** Siswa klik *Tutup* tanpa menjawab (explore:chest-close) saat status OPENING\_FIRST → status berubah menjadi **PEEKED** (di peta siswa muncul ikon \! kuning di atas peti, peekCount++).  
> 4. **Kembali ke Peti PEEKED:** Jika siswa membuka lagi peti berstatus PEEKED lalu mengirim jawaban benar, server menerapkan **potongan penalti 30%**: points \= Math.round(rawPoints \* 0.7) dengan wasPenalized: true, lalu mengunci peti menjadi **ANSWERED**.

### **4.2 Daftar Event Socket.IO (explore:\*)**

| Arah | Nama Event | Payload Ringkas & Catatan Teknis |
| :---- | :---- | :---- |
| Host → Server | explore:host-create | { quizId, durationSec } → Server pilih acak $N$ anchor dari 35 titik tetap (Fixed-but-Random) & buat PIN 4 huruf. |
| Client → Server | explore:join | { pin, nickname, primaryColor, secondaryColor, studentToken? } |
| Host → Server | explore:start | Mulai timer global, kirim peta peti { chests: \[{ chestId, anchorIndex }\], durationSec } ke semua pemain & host. |
| Client → Server | explore:move | { x, y, dir, animState } — di-*throttle* maksimal **12–15 Hz** (setiap \~75ms) agar trafik ringan. |
| Server → Room | explore:world-tick | Broadcast posisi gabungan seluruh pemain tiap \~80ms (Unity melakukan *linear interpolation / Lerp* agar gerak tetap mulus 60 FPS). |
| Client → Server | explore:chest-open | { chestId } → Server kirim payload soal PG tanpa kunci jawaban. |
| Client → Server | explore:chest-close | { chestId } → Jika belum dijawab, ubah status ke PEEKED. |
| Client → Server | explore:chest-answer | { chestId, selectedOption } → Validasi 1x jawab, hitung skor/penalti, kirim pembahasan instan \+ update progres live ke Host. |
| Server → Host | explore:progress-update | Update panel daftar siswa live di proyektor (solvedCount/total, score, peekCount, posisi terakhir untuk fitur Spectate). |
| Host/Timer → Room | explore:end | Simpan GameSession, SessionPlayer, ExplorationAttempt, hitung lencana baru akun siswa, tampilkan Podium \+ tombol Evaluasi AI. |

## **5\. Arsitektur Aplikasi Mobile Android (mobile\_app/ — Flutter \+ Dart)**

### **5.1 Dependensi Utama (pubspec.yaml)**

* http atau dio — komunikasi REST API ke backend Express.  
* socket\_io\_client — koneksi real-time untuk Mode Tipu-Tipu & penghubung sinyal ke Unity WebGL.  
* flutter\_inappwebview — menjalankan Unity WebGL lokal lewat **InAppLocalhostServer** (port lokal otomatis misal http\://localhost:8080, menghindari error CORS file:// di WebView Android).  
* flutter\_secure\_storage — menyimpan JWT token akun siswa & preferensi warna karakter secara aman.  
* provider — *state management* ringan yang sangat mudah dijelaskan saat *responsi*.  
* mobile\_scanner — pemindai QR Code lobby proyektor.  
* image — utilitas manipulasi piksel untuk **Dual-Color Palette Swap** (mengganti \#AC3232, \#F3F1D8, \#BFBEAA pada Redspin.png Frame 1 lalu di-cache menjadi Uint8List untuk Image.memory).

### **5.2 Struktur Folder & Layar (mobile\_app/lib/)**

Plaintext  
mobile\_app/lib/  
├── main.dart  
├── core/  
│   ├── theme.dart             \# Warna, border tebal 2.5px, shadow pixel art identik DESIGN\_SYSTEM.md  
│   ├── constants.dart         \# BASE\_URL server (bisa diganti cepat di pengaturan debug/Expo)  
│   └── avatar\_swapper.dart    \# Palette swap 8 Primer × 8 Sekunder (cache memori)  
├── services/  
│   ├── api\_service.dart       \# REST client \+ auto attach Bearer JWT  
│   └── socket\_service.dart    \# Singleton Socket.IO untuk Mode Tipu-Tipu & Eksplorasi  
├── providers/  
│   ├── auth\_provider.dart     \# State Login vs Guest, profil warna, badges  
│   └── game\_provider.dart     \# State aktif Mode Tipu-Tipu (Native UI)  
└── screens/  
    ├── splash\_screen.dart  
    ├── auth/ (login\_screen.dart, register\_screen.dart)  
    ├── home/ (home\_shell.dart, join\_tab.dart, history\_tab.dart, profile\_tab.dart, credits\_screen.dart)  
    ├── deception/             \# UI Native penuh Mode Tipu-Tipu (Lobby, Input, Voting, Reveal, Podium)  
    ├── exploration/  
    │   └── explore\_webview\_screen.dart  \# InAppLocalhostServer \+ InAppWebView \+ Overlay Evaluasi AI  
    └── shared/  
        └── ai\_evaluation\_modal.dart     \# Tampilan terstruktur hasil Evaluasi AI (dipakai di kedua mode)

### **5.3 Jembatan Komunikasi Flutter ↔ InAppWebView ↔ Unity WebGL**

> 1. Saat siswa masuk Mode Eksplorasi (Lobby PIN atau Solo), ExploreWebviewScreen menyalakan InAppLocalhostServer yang menyajikan folder assets/unity\_webgl/.  
> 2. Setelah halaman WebGL siap, Flutter mengirim konfigurasi sesi ke JavaScript bridge:  
>    { role: "PLAYER", serverUrl, pin, nickname, primaryColor, secondaryColor, studentToken, isSolo, quizId }.  
> 3. Game Unity langsung terhubung ke Socket.IO (via JS wrapper di index.html WebGL) untuk sinkronisasi real-time.  
> 4. Ketika sesi selesai atau siswa menekan *Keluar*, Unity memanggil window.flutter\_inappwebview.callHandler('onExploreFinished', payload) → Flutter menutup WebView, menampilkan layar Podium Native dengan tombol **"Lihat Evaluasi AI"**, dan menyegarkan tab Riwayat & Badges.

## **6\. Arsitektur Game 2D Eksplorasi (unity\_exploration/ — Unity 2022.3.62f3 LTS)**

### **6.1 Pengaturan Build & Rendering (Wajib untuk WebGL Lokal & Web)**

* **Unity Version:** 2022.3.62f3 LTS (2D Built-in Render Pipeline atau 2D URP ringan).  
* **Player Settings → WebGL → Publishing Settings:**  
  * **Compression Format:** **Disabled** *(wajib agar berjalan mulus di InAppLocalhostServer Flutter tanpa error gzip/brotli header)*.  
  * **Decompression Fallback:** Off (tidak dibutuhkan jika Disabled).  
  * **Data Caching:** Enabled.  
* **Import Settings Sprite Pixel Art:** Filter Mode \= Point (no filter), Compression \= None, Pixels Per Unit \= 32 (atau 64 sesuai ukuran karakter 64×64).

### **6.2 Struktur Scene & Sistem Skrip C\#**

Satu scene utama (ExplorationScene.unity) melayani **dua peran** sekaligus (berdasarkan payload role saat inisialisasi):

* **TilemapGrid:** 3 layer (Ground, Walls\_Collision dengan TilemapCollider2D, dan Props\_Overlay). Seluruh tileset diberi penyesuaian *color tint* halus agar senada dengan nuansa langit pink pastel, hutan toska, dan batu ungu dari herobgslot.  
* **ChestAnchors (35 Empty GameObjects):** Titik tetap yang diletakkan manual di jalan/ruangan aman. Skrip ChestManager.cs hanya mengaktifkan prefab peti di indeks yang dikirim server (Fixed-but-Random).  
* **DualColorShader.shader (atau PaletteSwap.cs):** Shader 2D ringan (lebih hemat CPU HP dibanding iterasi CPU per frame) yang mengganti warna \#AC3232, \#F3F1D8, \#BFBEAA pada keempat spritesheet (Redfront, Redback, Redleft, Redright) secara real-time untuk pemain lokal maupun semua pemain lain.  
* **PlayerController.cs:** Membaca input **Virtual Joystick** (khusus role \== "PLAYER") dan keyboard WASD/Panah, menggerakkan Rigidbody2D, mengganti animasi 4 arah, serta mendeteksi peti terdekat lewat Physics2D.OverlapCircle.  
* **HostCameraController.cs (khusus role \== "HOST" di Laptop Web):**  
  * Menyembunyikan Virtual Joystick & tombol interaksi peti.  
  * Mode **Free Roam:** gerak bebas dengan WASD / Arrow Keys \+ Scroll Wheel untuk Zoom In/Out.  
  * Mode **Spectate:** saat guru klik nama siswa di panel HTML samping (host-explore.html), JS memanggil unityInstance.SendMessage("HostCamera", "FollowPlayer", playerId) → kamera mengunci dan mengikuti avatar siswa tersebut dengan *SmoothDamp*; klik tombol *"Mode Bebas"* memanggil ClearFollow().  
* **Plugins/WebGL/ChronicaBridge.jslib:** Penghubung resmi dua arah antara C\# Unity dan JavaScript (mengirim OnMove, OnOpenChest, OnCloseChest, OnSubmitAnswer, OnExit ke JS; menerima InitSession, OnWorldTick, OnChestQuestion, OnChestResult, OnSessionEnded dari JS).

## **7\. Implementasi Gemini API Terkendali (src/services/aiService.js)**

Menggunakan SDK resmi **@google/genai** dengan konfigurasi dari .env (GEMINI\_API\_KEY, GEMINI\_MODEL=gemini-3.5-flash-lite).

### **7.1 Konfigurasi Pagar Pembatas (*Guardrails & Token Budget*)**

| Parameter | Evaluasi Siswa (evaluate-session) | Generator Soal Guru (generate-quiz) |
| :---- | :---- | :---- |
| **responseMimeType** | "application/json" | "application/json" |
| **responseSchema** | Wajib: ringkasan\_performa, topik\_perlu\_diperkuat\[\], materi\_ringkas | Wajib: title, questions\[\] (sesuai mode DECEPTION atau EXPLORATION) |
| **temperature** | 0.3 (stabil, suportif, faktual) | 0.4 (faktual, variasi pengecoh baik) |
| **maxOutputTokens** | 450 (cukup padat, anti bertele-tele) | 120 \* count \+ 200 (maks 3200 untuk 25 soal) |
| **System Instruction** | *"Anda adalah evaluator pendidikan CHRONICA. Hanya bahas materi dari daftar soal yang diberikan. Dilarang membahas topik luar, dilarang memberi basa-basi pembuka/penutup, jawab dalam Bahasa Indonesia ringkas untuk siswa SMA/Mahasiswa."* | *"Anda adalah pembuat soal pendidikan CHRONICA. Buat tepat N soal akurat dan edukatif dalam Bahasa Indonesia. Jika topik tidak pantas/non-edukatif, kembalikan rejected: true."* |
| **Anti-Boros & Keamanan** | Cache permanen di tabel AiEvaluation (1x/sesi/pemain). Jika 100% benar, kirim payload ringkas agar token input sangat kecil. | express-rate-limit: maks **10 request / jam / akun guru**. Output divalidasi ulang dengan **Zod** sebelum dikirim ke UI. |

## **8\. Kebijakan Aset Non-AI & Kredit Pihak Ketiga**

Sesuai ketetapan proyek, **seluruh aset visual & audio DILARANG menggunakan AI-generated art**.

### **8.1 Penggantian 2 Gambar Placeholder Landing Page (public/index.html)**

Kedua gambar *placeholder* pada seksi *"Siap dalam 3 Langkah"* (foto stok ber-watermark & gambar 3D anak TK) diganti dengan aset asli/lisensi sah:

* **Slot Gambar 1:** *Screenshot* asli berkualitas tajam dari tampilan **Lobby / Gameplay CHRONICA Web** (dibingkai rapi seperti mockup perangkat di CSS), **atau** foto mahasiswa/pelajar asli bebas royalti (lisensi CC0 / Unsplash License tanpa watermark) dari **Unsplash / Pexels** yang dicari langsung saat implementasi.  
* **Slot Gambar 2:** *Screenshot* asli tampilan **Aplikasi Mobile / Peta Eksplorasi 2D CHRONICA** (atau aset pixel art CC0 resmi dari **Kenney.nl / OpenGameArt.org**).

### **8.2 Sumber Aset Unity 2D & Audio (CC0 / CC-BY)**

* **Karakter & Bayangan:** Aset orisinal tim CHRONICA (Redspin.png, Redfront, Redback, Redleft, Redright, Shadow).  
* **Tileset Map & Sprite Peti:** Aset pixel art top-down berlisensi **CC0** dari [Kenney.nl](https://kenney.nl/assets) (misal seri *Tiny Town* / *Tiny Dungeon* / *1-Bit / RPG Urban Pack* yang di-*recolor* di Unity agar selaras palet herobgslot) atau [OpenGameArt.org](https://opengameart.org/).  
* **BGM & SFX Retro:** Musik *chiptune* & efek suara (buka peti, benar, salah, selesai) berlisensi **CC0 / CC-BY 4.0** dari [OpenGameArt.org](https://opengameart.org/) atau [Mixkit](https://mixkit.co/free-sound-effects/game/).  
* **Atribusi Wajib (docs/CREDITS.md \+ UI Credits):** Setiap aset pihak ketiga wajib dicatat nama pembuat, judul karya, tautan sumber, dan jenis lisensinya di docs/CREDITS.md, lalu ditampilkan di **Modal Kredit Aset** pada footer Web dan menu Profil Aplikasi Flutter.

## **9\. Roadmap Implementasi Bertahap (Siap Eksekusi Antigravity)**

Agar pengerjaan tetap aman, mudah dites di setiap langkah, dan tidak pernah merusak Web Fase 1, eksekusi Fase 2 dibagi menjadi **5 tahap berurutan** (melanjutkan Tahap 6 yang sudah selesai):

* **Tahap 7 — Pondasi Backend Fase 2 & Dual-Mode Web Dashboard:**  
  Perbarui prisma/schema.prisma, tambah seed template PG, bangun API Akun Siswa, API AI Gemini (Evaluasi \+ Generator Soal) dengan guardrails, update Dashboard Guru (Dual-Mode Paket Soal, Upload/Edit PG, Export Excel PG), serta perbarui Landing Page Web (Banner Download APK, ganti 2 gambar placeholder dengan aset web non-AI, & Modal Kredit Aset).  
* **Tahap 8 — Engine & Socket.IO Mode Eksplorasi \+ Halaman Host Proyektor:**  
  Implementasi exploreEngine.js (termasuk unit test otomatis untuk *Fixed-but-Random* 25 peti & penalti intip 30%), exploreSocketHandler.js, dan halaman public/host-explore.html (panel progres live \+ kontrol Spectate/Free Roam).  
* **Tahap 9 — Pembangunan Game 2D Eksplorasi di Unity 2022.3.62f3:**  
  Setup proyek unity\_exploration/, pasang tileset CC0 \+ palet warna herobgslot \+ 35 anchor peti \+ karakter 4 arah dual-color \+ BGM/SFX \+ ChronicaBridge.jslib, lalu build WebGL (Compression: Disabled) ke public/explore-webgl/ dan tes langsung di browser laptop.  
* **Tahap 10 — Pembangunan Aplikasi Android Flutter (mobile\_app/):**  
  Bangun seluruh UI Native Flutter (Auth/Guest, 5 Benefit Akun, Editor Warna 8×8, Client Native Mode Tipu-Tipu, ExploreWebviewScreen dengan Unity WebGL lokal offline, Evaluasi AI, & Layar Kredit), lalu uji sinkronisasi silang antara Laptop (Host) dan HP (APK).  
* **Tahap 11 — Build APK Release, Hosting GitHub Releases, & Pengujian Prodmed:**  
  Compile flutter build apk \--release, unggah chronica-app.apk ke **GitHub Releases**, sambungkan link download di Landing Page Web, lalu jalankan uji kelayakan internal (kesiapan instrumen Usability Testing: TSR, SEQ, SUS, PHEG).

## **10\. Referensi Resmi**

* **Prisma ORM Docs — Schema Migration & db push:** [https\://www\.prisma.io/docs/orm/prisma-schema/overview](https://www.prisma.io/docs/orm/prisma-schema/overview)  
* **Google AI for Developers — Gemini API Structured Outputs (JSON) & SDK @google/genai:** [https\://ai.google.dev/gemini-api/docs/structured-output](https://ai.google.dev/gemini-api/docs/structured-output)  
* **Unity Manual (2022.3 LTS) — WebGL Build Settings & JavaScript Interaction (jslib / SendMessage):** [https\://docs.unity3d.com/2022.3/Documentation/Manual/webgl-interactingwithbrowserscripting.html](https://docs.unity3d.com/2022.3/Documentation/Manual/webgl-interactingwithbrowserscripting.html)  
* **Unity Manual (2022.3 LTS) — 2D Tilemap & Physics2D:** [https\://docs.unity3d.com/2022.3/Documentation/Manual/class-Tilemap.html](https://docs.unity3d.com/2022.3/Documentation/Manual/class-Tilemap.html)  
* **Package flutter\_inappwebview (InAppLocalhostServer untuk WebGL Lokal Offline):** [https\://pub.dev/packages/flutter\_inappwebview](https://pub.dev/packages/flutter_inappwebview)  
* **Package socket\_io\_client (Flutter/Dart):** [https\://pub.dev/packages/socket\_io\_client](https://pub.dev/packages/socket_io_client)  
* **Flutter Official Docs — Build & Release Android APK:** [https\://docs.flutter.dev/deployment/android](https://docs.flutter.dev/deployment/android)  
* **Kenney.nl (Aset Pixel Art CC0 Gratis):** [https\://kenney.nl/assets](https://kenney.nl/assets)  
* **OpenGameArt.org (Aset Game & Audio CC0 / CC-BY):** [https\://opengameart.org/](https://opengameart.org/)  
* **Unsplash License (Foto Bebas Royalti Non-AI untuk Web):** [https\://unsplash.com/license](https://unsplash.com/license)