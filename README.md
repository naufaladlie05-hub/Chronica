# CHRONICA — Tipu atau Tertipu!

Media pembelajaran interaktif berbasis web dengan mekanik **deception trivia multiplayer** (*Fibbage-style*) untuk kelas tatap muka maupun pameran expo. Siswa bergabung di HP lewat PIN 4 huruf atau QR Code tanpa login akun, mengarang jawaban palsu yang meyakinkan, menebak fakta sebenarnya, dan melacak miskonsepsi materi melalui analitik guru & laporan Excel.

## Tech Stack
- **Frontend:** Semantic HTML5, Tailwind CSS v3 (`public/css/input.css` -> `public/css/output.css`), Vanilla JavaScript ES6+ Modular (`type="module"`), Canvas Pixel Palette Swap (`public/assets/sprites/Redspin.png`).
- **Backend (Monolith 1 Server):** Node.js (>= 20), Express v5, Socket.IO v4, Zod, Multer, QRCode, ExcelJS & XLSX, Bcrypt, JWT HttpOnly Cookie.
- **Database:** PostgreSQL (Neon) + Prisma ORM (`prisma/schema.prisma`).

## Persiapan & Pengembangan Lokal

1. **Instal dependensi & bangun aset:**
   ```bash
   npm install
   npm run build
   ```
2. **Konfigurasi environment:**
   Salin `.env.example` menjadi `.env` lalu isi `DATABASE_URL`, `JWT_SECRET` (minimal 32 karakter), dan `BASE_URL` (misal `http://localhost:3000`).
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
5. **Jalankan unit test Game Engine:**
   ```bash
   npm run test:game
   ```

## Panduan Demo Pameran (Expo) via Cloudflare Quick Tunnel

Agar pengunjung pameran dapat memindai QR Code dari HP mereka menggunakan internet seluler menuju laptop lokal:

1. Pastikan `.env` memiliki `PORT=3000` dan jalankan server dengan `npm start`.
2. Di terminal lain, jalankan:
   ```bash
   cloudflared tunnel --url http://localhost:3000
   ```
3. Salin URL HTTPS acak yang muncul (misal `https://xxxx-yyyy.trycloudflare.com`), perbarui `BASE_URL` di `.env` jika perlu agar QR Code memakai domain publik tersebut, lalu restart server `npm start`.
4. Buka laptop di layar proyektor menggunakan URL tunnel atau `http://localhost:3000`, login ke Dashboard, lalu mulai Lobby.

## Panduan Deploy Produksi (Render + Neon PostgreSQL)

1. Siapkan database PostgreSQL aktif di **Neon** dan pastikan sudah di-push & seed (`npm run db:push` & `npm run db:seed`).
2. Hubungkan repositori ke **Render** sebagai **Web Service** (Build Command: `npm install && npm run build`, Start Command: `npm start`).
3. Isi Environment Variables di dashboard Render:
   - `NODE_ENV=production`
   - `DATABASE_URL` (connection string Neon `?sslmode=require`)
   - `JWT_SECRET` (string acak >= 32 karakter)
   - `BASE_URL` (URL publik Render, misalnya `https://chronica-web.onrender.com`, tanpa trailing slash)
4. Render akan menjalankan `npm install && npm run build` lalu menyalakan aplikasi dengan `npm start`, serta memantau `/api/health`.

## Peta Kode Inti (Referensi Responsi)

| Komponen | Lokasi File | Fungsi Utama |
| :--- | :--- | :--- |
| **Server Monolitik** | `src/server.js` | Express + Socket.IO + static files + `/api/health` + `trust proxy` |
| **Skema Database** | `prisma/schema.prisma` | Model `Teacher`, `Quiz`, `Question`, `GameSession`, `SessionPlayer`, `RoundLog`, `DecoySubmission`, `VoteRecord` |
| **State Machine Game** | `src/game/gameEngine.js` | Normalisasi teks, pencampuran opsi anti-cheat, skor, award, dan alur reveal 3 tahap anti-spoiler (`CHOICE -> VOTERS -> VERDICT`) |
| **Socket Real-time** | `src/game/socketHandler.js` | Manajemen room, reconnect token, sekuens reveal otomatis penuh antisipasi, & penyimpanan sesi |
| **Analitik & Excel** | `src/controllers/analyticsController.js` & `src/utils/excelHelper.js` | Rekap siswa, identifikasi miskonsepsi, parsing upload Excel/CSV (`xlsx`), & export laporan 2-sheet berdesain (`exceljs`) |
| **Dual-Color Sprite** | `public/js/shared/avatarRenderer.js` | Palette swap `#AC3232` (Primer), `#F3F1D8` (Sekunder), `#BFBEAA` (Shading) pada spritesheet 8-frame `Redspin.png` |
| **UI Host & Client** | `public/js/host/hostUI.js` & `public/js/client/playUI.js` | Render DOM aman anti-XSS (`textContent`, 0 `innerHTML`), podium Fibbage bottom-to-top, auto-flip awards |
