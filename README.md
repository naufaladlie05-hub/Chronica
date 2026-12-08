# CHRONICA — Tipu atau Tertipu!

Media pembelajaran interaktif berbasis web dan mobile Android dengan dua mode permainan: **Tipu-Tipu (*Deception Trivia Multiplayer*)** dan **Eksplorasi 2D (*WebGL Treasure Exploration*)**. Siswa dapat bergabung melalui web browser atau aplikasi Android (`mobile_app/`) lewat PIN 4 huruf atau QR Code, menebak fakta vs. jawaban pengecoh, menjelajahi peta 2D interaktif, menerima **Evaluasi Belajar AI**, serta membantu guru memantau miskonsepsi materi melalui analitik dashboard & laporan Excel.

## Tech Stack
- **Web Frontend:** Semantic HTML5, Tailwind CSS v3 (`public/css/input.css` -> `public/css/output.css`), Vanilla JavaScript ES6+ Modular (`type="module"`), Canvas Pixel Palette Swap (`public/assets/sprites/Redspin.png`), serta build **Mode Eksplorasi WebGL** (`public/explore-webgl/`).
- **Mobile App (Android):** Flutter (`mobile_app/`) dengan Provider, Socket.IO Client, QR Scanner (`mobile_scanner`), InAppWebView lokal untuk Mode Eksplorasi (`mobile_app/assets/unity_webgl/`), dan modal Evaluasi AI.
- **Backend (Monolith 1 Server):** Node.js (>= 20), Express v5, Socket.IO v4, Zod, Multer, QRCode, ExcelJS, Bcrypt, JWT HttpOnly Cookie, Rate Limit, serta Google GenAI SDK (`@google/genai`) untuk evaluasi AI.
- **Database:** PostgreSQL (Neon) + Prisma ORM (`prisma/schema.prisma`).

## Persiapan & Pengembangan Lokal

1. **Instal dependensi & bangun aset:**
   ```bash
   npm install
   npm run build
   ```
2. **Konfigurasi environment:**
   Salin `.env.example` menjadi `.env` lalu isi `DATABASE_URL`, `JWT_SECRET` (minimal 32 karakter), dan `BASE_URL` (misal `http://localhost:3000`). Opsional: isi `GEMINI_API_KEY` dan `GEMINI_MODEL` untuk mengaktifkan fitur Evaluasi AI.
3. **Sinkronisasi skema database & isi template soal bawaan:**
   ```bash
   npm run db:push
   npm run db:seed
   ```
4. **Jalankan server pengembangan:**
   ```bash
   npm run dev
   ```
   Buka `http://localhost:3000` di browser desktop. Cek kesehatan server di `http://localhost:3000/api/health`.
5. **Jalankan unit test Game Engine (Deception & Eksplorasi):**
   ```bash
   npm run test:game
   npm run test:explore
   ```
6. **Build aplikasi Android (opsional):**
   ```bash
   cd mobile_app
   flutter pub get
   flutter build apk --release
   ```

## Panduan Demo Pameran via Cloudflare Quick Tunnel

Agar pengunjung dapat memindai QR Code dari HP mereka menggunakan internet seluler menuju laptop lokal:

1. Pastikan `.env` memiliki `PORT=3000` dan jalankan server dengan `npm start`.
2. Di terminal lain, jalankan:
   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```
3. Salin URL HTTPS acak yang muncul (misal `https://xxxx-yyyy.trycloudflare.com`), perbarui `BASE_URL` di `.env` jika perlu agar QR Code memakai domain publik tersebut, lalu restart server `npm start`.
4. Buka laptop di layar proyektor menggunakan URL tunnel atau `http://localhost:3000`, login ke Dashboard, lalu mulai Lobby.

## Panduan Deploy Produksi (Railway + Neon PostgreSQL)

1. Siapkan database PostgreSQL aktif di **Neon** dan pastikan sudah di-push & seed (`npm run db:push` & `npm run db:seed`).
2. Hubungkan repositori ke **Railway** sebagai Web Service (Build Command: `npm install && npm run build`, Start Command: `npm start`).
3. Isi Environment Variables di dashboard Railway:
   - `NODE_ENV=production`
   - `DATABASE_URL` (connection string Neon `?sslmode=require`)
   - `JWT_SECRET` (string acak >= 32 karakter)
   - `BASE_URL` (URL publik Railway, misalnya `https://chronica-production.up.railway.app`, tanpa trailing slash)
   - `GEMINI_API_KEY` *(opsional — kunci API untuk fitur Evaluasi AI)*
   - `GEMINI_MODEL` *(opsional — nama model Gemini, default sesuai `.env.example`)*
4. Railway akan menjalankan `npm install && npm run build` lalu menyalakan aplikasi dengan `npm start`, serta memantau `/api/health`.

## Peta Kode Inti

| Komponen | Lokasi File | Fungsi Utama |
| :--- | :--- | :--- |
| **Server Monolitik** | `src/server.js` | Express + Socket.IO + static files + `/api/health` + `trust proxy` |
| **Skema Database** | `prisma/schema.prisma` | Model `Teacher`, `Student`, `Quiz`, `Question`, `GameSession`, `SessionPlayer`, `RoundLog`, `DecoySubmission`, `VoteRecord`, `ExploreSession`, `BannedWord` |
| **Mode Tipu-Tipu & Filter** | `src/game/gameEngine.js`, `src/game/decoySelector.js`, `src/game/profanityFilter.js` | Normalisasi teks, fair decoy rotation, filter kata terlarang (`BannedWord`), skor, award, & reveal 3 tahap (`CHOICE -> VOTERS -> VERDICT`) |
| **Mode Eksplorasi 2D** | `src/game/exploreEngine.js`, `src/game/exploreSocketHandler.js`, `public/explore-webgl/` | State machine peti & pergerakan multiplayer/solo, sinkronisasi real-time, serta host spectator WebGL |
| **Socket Real-time** | `src/game/socketHandler.js` & `src/game/roomManager.js` | Manajemen room, batas kapasitas pemain, idle cleanup 30 menit, reconnect token, & penyimpanan sesi |
| **Evaluasi AI** | `src/services/aiService.js` & `src/controllers/aiController.js` | Evaluasi belajar personal otomatis berbasis riwayat jawaban & miskonsepsi |
| **Analitik & Excel** | `src/controllers/analyticsController.js` & `src/utils/excelHelper.js` | Rekap siswa, identifikasi miskonsepsi, parsing upload Excel/CSV, & export laporan 2-sheet berdesain (`exceljs`) |
| **Dual-Color Sprite** | `public/js/shared/avatarRenderer.js` | Palette swap `#AC3232` (Primer), `#F3F1D8` (Sekunder), `#BFBEAA` (Shading) pada spritesheet 8-frame `Redspin.png` |
| **UI Host & Client Web** | `public/js/host/hostUI.js`, `public/js/host/hostExplore.js`, `public/js/client/playUI.js` | Render DOM aman anti-XSS (`textContent`, 0 `innerHTML`), podium Fibbage bottom-to-top, auto-flip awards |
| **Aplikasi Android** | `mobile_app/lib/` & `mobile_app/assets/unity_webgl/` | Klien Flutter Android untuk Mode Tipu-Tipu, Mode Eksplorasi WebGL offline/online, QR Join, & Evaluasi AI |
