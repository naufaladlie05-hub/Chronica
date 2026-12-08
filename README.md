# CHRONICA — Aplikasi Kuis Pembelajaran Multiplayer Lintas Perangkat

- **Aplikasi Web:** https://chronica-production.up.railway.app
- **Aplikasi Android (APK):** https://github.com/naufaladlie05-hub/Chronica/releases/latest/download/chronica-app.apk

## Latar Belakang dan Tujuan

Di banyak kelas, kuis digital masih bertumpu pada pola pilihan ganda cepat-tepat. Format seperti ini memang praktis, tetapi siswa kerap hanya menebak opsi yang terasa familier tanpa benar-benar menguji pemahamannya terhadap materi. Di sisi lain, guru tidak selalu punya gambaran yang jelas tentang bagian materi mana yang paling sering disalahpahami oleh kelas.

CHRONICA dikembangkan untuk menghadirkan pengalaman evaluasi kelas yang lebih aktif dalam satu platform lintas perangkat (web dan Android). Alih-alih terpaku pada satu format kuis saja, CHRONICA menyediakan dua pendekatan permainan:

- Mengajak siswa berpikir lebih teliti melalui **Mode Tipu-Tipu**, di mana peserta perlu memahami konteks pertanyaan agar bisa menyusun jawaban pengecoh yang masuk akal sekaligus membedakan jawaban asli dari jawaban keliru milik temannya.
- Menyediakan variasi latihan pilihan ganda yang lebih interaktif melalui **Mode Eksplorasi 2D**, sehingga siswa dapat belajar sambil menjelajahi peta dan guru tetap bisa memantau perkembangan kelas secara langsung.

Secara praktis, proyek ini bertujuan memudahkan guru menyiapkan materi soal, membuka sesi kelas secara cepat tanpa proses instalasi rumit di perangkat siswa, serta memperoleh rekap hasil belajar yang siap ditinjau dan diekspor setelah sesi berakhir.

## Mode Permainan dan Peran Pengguna

### Mode Permainan

1. **Mode Tipu-Tipu (*Deception Trivia*)**  
   Guru menampilkan pertanyaan di layar kelas, lalu setiap siswa mengetikkan jawaban pengecoh dari perangkat masing-masing. Setelah itu, seluruh peserta memilih satu jawaban yang mereka yakini benar dari kumpulan opsi yang tampil. Saat hasil dibuka, guru dan siswa dapat langsung melihat jawaban asli, pengecoh yang paling banyak dipilih, dan pembahasan materinya sebagai bahan diskusi kelas.

2. **Mode Eksplorasi 2D**  
   Siswa menggerakkan karakter di peta 2D untuk mencari peti berisi soal pilihan ganda dan mengumpulkan poin. Selama sesi berlangsung, layar host guru menampilkan peta permainan secara langsung sehingga guru dapat memantau aktivitas dan perolehan skor siswa. Di aplikasi Android, mode ini juga dapat dimainkan secara mandiri (*solo*) untuk latihan di luar jam kelas.

### Peran Pengguna

- **Guru (Web Desktop)**  
  Guru mengelola seluruh persiapan dan jalannya kelas dari browser:
  - Menyusun paket soal menggunakan template bawaan, mengimpor soal dari file Excel maupun CSV, mengedit dan menduplikasi paket, atau memanfaatkan bantuan opsional Gemini API untuk membuat draf soal berdasarkan topik materi.
  - Membuka lobby kelas dengan kode PIN dan QR Code agar siswa dapat bergabung dengan cepat.
  - Memandu jalannya permainan di layar proyektor dan meninjau hasil sesi kelas melalui dashboard analitik, termasuk mengekspor rekap laporan ke format Excel.

- **Siswa (Web Browser & Aplikasi Android)**  
  Siswa dapat mengikuti sesi kelas lewat browser ponsel maupun aplikasi Android:
  - Bergabung ke lobby menggunakan kode PIN atau pemindai QR Code, baik sebagai tamu tanpa pendaftaran maupun memakai akun siswa.
  - Mengatur tampilan warna karakter sesuai keinginan sebelum permainan dimulai.
  - Dengan akun siswa di aplikasi Android, pengguna dapat menyimpan riwayat sesi, mengumpulkan lencana pencapaian, berlatih mandiri menggunakan paket tersedia maupun catatan belajar (bila integrasi Gemini API aktif), serta membaca ringkasan evaluasi belajar seusai sesi.

## Gambaran Umum Arsitektur

Seluruh komponen CHRONICA berada dalam satu repositori terpadu yang terhubung ke satu server dan satu basis data:

- **Antarmuka Web (`public/`):** Dibangun dengan HTML, Tailwind CSS v3, dan JavaScript modular untuk dashboard guru, layar host proyektor, klien siswa di browser, serta tampilan peta WebGL pada Mode Eksplorasi 2D.
- **Aplikasi Android (`mobile_app/`):** Dikembangkan menggunakan Flutter sebagai klien mobile siswa yang mendukung pemindaian QR Code, permainan Mode Tipu-Tipu, Mode Eksplorasi 2D berbasis WebGL lokal di dalam aplikasi, profil siswa, dan latihan mandiri.
- **Backend Server (`src/`):** Server monolitik berbasis Node.js dengan Express 5 dan Socket.IO 4 yang menangani autentikasi, REST API manajemen kuis dan analitik, sinkronisasi status permainan secara real-time, pemrosesan impor/ekspor Excel, serta penghubung opsional ke Google Gemini API.
- **Basis Data (`prisma/`):** Menggunakan PostgreSQL (Neon) melalui Prisma ORM untuk menyimpan data akun guru dan siswa, paket beserta butir soal, dan catatan hasil sesi permainan.

## Panduan Instalasi dan Deployment

### Prasyarat

- Node.js versi 20 ke atas
- Database PostgreSQL (lokal atau Neon)
- Flutter SDK (opsional, jika ingin membangun ulang aplikasi Android)

### Menjalankan di Lingkungan Lokal

1. Instal dependensi dan bangun aset awal:
   ```bash
   npm install
   npm run build
   ```
2. Salin `.env.example` menjadi `.env`, lalu isi konfigurasi berikut:
   - `PORT` (default `3000`)
   - `NODE_ENV` (`development` atau `production`)
   - `DATABASE_URL` (connection string PostgreSQL / Neon)
   - `JWT_SECRET` (string acak minimal 32 karakter)
   - `BASE_URL` (misalnya `http://localhost:3000`, tanpa garis miring di akhir)
   - `GEMINI_API_KEY` dan `GEMINI_MODEL` *(opsional, untuk mengaktifkan fitur bantuan penyusunan soal dan ringkasan evaluasi belajar)*
3. Sinkronkan skema database, isi data awal, lalu jalankan server:
   ```bash
   npm run db:push
   npm run db:seed
   npm run dev
   ```
   Aplikasi web dapat diakses melalui `http://localhost:3000`.
4. Untuk menjalankan pengujian unit logika permainan:
   ```bash
   npm run test:game
   npm run test:explore
   ```
5. Untuk membangun aplikasi Android secara lokal:
   ```bash
   cd mobile_app
   flutter pub get
   flutter build apk --release --dart-define=SERVER_URL=https://chronica-production.up.railway.app
   ```

### Deployment Produksi (Railway + Neon)

1. Siapkan database PostgreSQL aktif di **Neon**, lalu jalankan `npm run db:push` dan `npm run db:seed` menggunakan `DATABASE_URL` produksi.
2. Hubungkan repositori GitHub ke layanan Web Service di **Railway** dengan konfigurasi:
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
3. Tambahkan environment variables di dashboard Railway sesuai `.env.example`: `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `BASE_URL` (alamat publik Railway tanpa garis miring di akhir), serta opsional `GEMINI_API_KEY` dan `GEMINI_MODEL`.

## Tim Pengembang

| Nama | Peran |
| :--- | :--- |
| Naufal Adlie Fachrizal | Lead Developer & Game Designer |
| Hamzah Daffa Muttaqin | Research |
| Anandita Hamdan | Character Artist & UI Designer |
