# CHRONICA — Design System

**Sumber Desain:** `design/Chronica.figcraft` (4 Halaman Terstruktur: `00. Design System & Components`, `01. Public & Auth`, `02. Core Gameplay (Host & Player)`, `03. Archive & Drafts`)  
**Tema Visual:** Pixel Art Pastel-Retro  
**Target Platform:** Web Responsif Adaptif — Desktop/Proyektor (`1440×900`, `≥1024px`) & Mobile Smartphone (`390×844`, `360px–480px`)  
**Konvensi Penamaan Frame:** `[Role] / [Nomor] - [Nama Layar]` (contoh: `Host / 01 - Lobby`, `Player / 03 - Voting (6 Opsi A-F)`, `Guru / 01 - Login`)

---

## 1. Palet Warna (Color Tokens)

### 1.1 Warna Utama & Aksen (Brand & Accent)

| Token | Hex | Penggunaan Utama |
| :--- | :--- | :--- |
| `--color-coral-primary` | `#EE8D96` | Aksen utama, navbar, panel hero soal, footer game, tombol primer, teks opsi jawaban, judul hasil akhir |
| `--color-coral-hover` | `#F15F6C` | State hover/pressed tombol primer (`Lobby Button`, `next-button`, `btn-main-lagi`, `btn-kembali`, `next-mobile`) |
| `--color-teal-slate` | `#7AA4AD` | Border kartu soal/jawaban (`2px`), label huruf opsi (`A`–`F`), tombol sekunder (`Beranda`), badge peringkat `#2`/`#3` |
| `--color-yellow-accent` | `#FFD84D` | Aksen highlight, ikon, border penekanan |

### 1.2 Warna Latar & Permukaan (Surface & Background)

| Token | Hex | Penggunaan Utama |
| :--- | :--- | :--- |
| `--color-cream-bg` | `#FBEAD6` | Latar belakang utama layar permainan (Desktop & Mobile), tombol pill terang (`Next >`, `Kembali`, `Main Lagi`) |
| `--color-cream-soft` | `#FFF9EF` | Latar konten bersih (Landing Page, Form Login/Daftar), teks terang di atas tombol coral, tombol sekunder (`Soal Kustom`) |
| `--color-white` | `#FFFFFF` | Permukaan kartu jawaban (`A`–`F`), kartu podium, input field, kartu konten |
| `--color-navy-dark` | `#17152A` | Latar belakang layar Hasil Akhir / Podium (mode gelap), teks utama kontras tinggi, border retro mobile (`2px`–`3px`), hard drop shadow |
| `--color-surface-muted` | `#F5F0E9` | Latar permukaan sekunder / subtle container |
| `--color-neutral-hover` | `#B9B3AA` | State hover tombol sekunder (`Kustom Button`) |
| `--color-neutral-placeholder` | `#D9D9D9` | Latar kotak upload file sederhana (`Pilih file .xlsx atau .csv`) |

### 1.3 Warna Teks (Typography Colors)

| Token | Hex | Penggunaan Utama |
| :--- | :--- | :--- |
| `--color-text-primary` | `#17152A` | Teks utama (heading, pertanyaan mobile, isi kartu) |
| `--color-text-secondary` | `#6D6881` | Teks deskripsi, subjudul, label tombol sekunder, placeholder |
| `--color-text-muted` | `#444444` | Teks keterangan tambahan |
| `--color-text-on-coral` | `#FFF9EF` | Teks di atas tombol/panel `#EE8D96` atau `#F15F6C` |
| `--color-text-on-dark` | `#FBEAD6` | Teks terang di atas latar gelap `#17152A` |

### 1.4 Warna Semantik & Status Permainan (Feedback)

| Token | Hex | Penggunaan Utama |
| :--- | :--- | :--- |
| `--color-success-dark` | `#1E5F29` | Skor juara `#1`, teks badge `Jawaban BENAR!` |
| `--color-success-bright` | `#47FF4D` | Indikator sorotan jawaban benar (highlight neon pixel) |
| `--color-error-coral` | `#FF6B67` | Indikator jawaban salah / tertipu, border status error |
| `--color-error-bright` | `#FF474A` | Indikator gugur / peringatan tegas |

### 1.5 Warna Border & Garis (Strokes)

| Token | Hex | Ketebalan Umum | Penggunaan |
| :--- | :--- | :--- | :--- |
| `--border-slate` | `#7AA4AD` | `2px` (`1px` subtle) | Border kartu pertanyaan & kartu opsi jawaban Desktop (`A`–`F`), tombol `BerandaBtn` |
| `--border-navy` | `#17152A` | `3px` / `2px` / `1px` | Border tebal retro pada komponen Mobile (`Pil`, `next-mobile`, `send-button`, frame HP) |
| `--border-subtle` | `#DDD7D4` | `1.5px` | Border input form Login & Daftar Akun Guru |
| `--border-coral` | `#EE8D96` | `2px`–`3px` | Border kartu juara `#1` & kartu penghargaan spesial |
| `--border-light` | `#FFF9EF` | `2px` | Border tombol di atas latar gelap (`PlayAgainBtn`) |

### 1.6 Gradien (Gradients)

| Nama | Definisi | Penggunaan |
| :--- | :--- | :--- |
| `Hero Overlay Navy` | `linear-gradient(180deg, rgba(23,21,42,0) 0%, rgba(23,21,42,0.03) 43%, rgba(23,21,42,0.81) 74%, rgba(23,21,42,0.96) 100%)` | Overlay bawah ilustrasi pixel art pada layar Landing / Auth agar teks putih terbaca jelas |

---

## 2. Tipografi (Typography)

CHRONICA memadukan **3 keluarga font** sesuai fungsi visualnya:

1. **`Pixelify Sans`** — Identitas game pixel art: judul layar game, pertanyaan di proyektor/HP, teks jawaban, kode lobby, skor angka besar, tombol aksi game.
2. **`Inter`** — Antarmuka web modern: Landing Page, navbar, form Login & Daftar Akun Guru, deskripsi panjang agar nyaman dibaca.
3. **`Roboto Condensed`** — Label UI ringkas & meta-info: huruf opsi (`A`–`F`), status bar HP, label `MENUNGGU PEMAIN`, counter `3/3`, subjudul rekap skor & penghargaan.

### 2.1 Skala Font — `Pixelify Sans` (Game UI)

| Peran | Weight | Ukuran | Contoh Penggunaan |
| :--- | :--- | :--- | :--- |
| Display XL | Bold / Regular | `96px` | Judul Lobby (`MENUNGGU PEMAIN LAIN`), Kode Lobby (`NQAM`), Jawaban saat Reveal, Angka Skor Ronde |
| Display L | Bold | `72px` | Judul Rekap Skor Desktop (`SKOR RONDE 1:`) |
| Display M | Bold / Regular | `64px` | Judul Hasil Akhir Desktop (`HASIL PERMAINAN AKHIR:`), Instruksi Drag & Drop Soal Kustom |
| Display S | Bold / Regular | `56px` | Kode Lobby Mobile (`NQAM`), Label `DIPILIH OLEH:` Desktop |
| Question Desktop | Bold | `42px` | Teks pertanyaan pada layar proyektor (`4. Soal`, `5. Jawaban`) |
| Heading Mobile | Bold | `36px` / `32px` | Judul layar Mobile (`HASIL AKHIR`, `MENUNGGU PEMAIN`, `REKAP SKOR`), Jawaban Reveal Mobile |
| Subheading / Feedback | Regular / Bold | `32px` | Status Reveal Desktop (`Jawaban BENAR!`, `Jawaban SALAH!`, `+600`, `+800`) |
| Answer Option Desktop | Bold | `28px` | Teks opsi jawaban `A`–`F` pada layar proyektor (`line-height: 120%`), Nama pemain di Lobby |
| Input / Question Mobile | Bold | `26px` / `24px` | Input jawaban palsu Mobile (`26px`), Pertanyaan Mobile (`24px`), Tombol `Next >` Desktop (`24px`) |
| Section Label / Button | Bold | `22px` / `20px` | Label `PENGHARGAAN SPESIAL:`, Tombol `Send >` & `Podium Akhir >` (`20px`) |
| Button / Option Mobile | Bold | `18px` | Teks tombol aksi (`Main Lagi`, `Beranda`, `Kembali`, `Next >` Mobile), Teks opsi jawaban Mobile (`Pil`) |
| Body / Meta Game | Bold / Regular | `16px` / `14px` | Nama pemain Mobile, label `PERTANYAAN RONDE 1:`, `Ketik jawaban palsu:` |
| Micro Badge | Bold | `12px` | Badge `DIPILIH` pada kartu opsi jawaban Mobile |

### 2.2 Skala Font — `Inter` (Landing & Autentikasi Guru)

| Peran | Weight | Ukuran | Contoh Penggunaan |
| :--- | :--- | :--- | :--- |
| Hero Title Desktop | Bold | `72px` | `TIPU ATAU TERTIPU!` |
| Section Heading Desktop | Bold | `48px` | `Bagaimana Chronica Bekerja?`, `Siap dalam 3 Langkah` |
| Auth Split Headline | Bold | `44px` | `Siap bikin kelas lebih seru lagi?`, `Kelas seru dimulai dari kamu.` |
| Hero Title Mobile | Bold | `36px` | `TIPU ATAU TERTIPU!` (Mobile) |
| Auth Form Title | Bold | `34px` | `Selamat datang lagi!`, `Buat akun guru` |
| Section Heading Mobile | Bold | `32px` | `Bagaimana Chronica Bekerja?` (Mobile), Nomor Tim (`01`–`03` Extra Bold) |
| Card Heading | Bold | `30px` / `24px` / `22px` | `Siap main?` (`30px`), Judul Kartu Fitur (`24px` Desktop / `22px` Mobile) |
| Brand Logo | Black (`900`) | `26px` / `22px` / `20px` | `CHRONICA` (Desktop Navbar `26px`, Footer `22px`, Mobile `20px`) |
| Primary CTA Button | Extra Bold (`800`) | `19px` / `18px` | `Buat / Host Lobby`, `Soal Kustom`, `Login →`, `Buat Akun →` (`19px`); `Join game →` (`18px`) |
| Body Copy | Regular | `16px` / `15px` / `14px` | Deskripsi fitur, label form (`Semi Bold 14px`), placeholder input (`Regular 14px`) |
| Eyebrow / Overline | Extra Bold (`800`) | `14px` / `12px` | `Tentang Permainan`, `Cara Bermain`, `Tim Pembuat` (`14px`); `AKUN GURU`, `BELAJAR SAMBIL BERMAIN` (`12px`) |
| Caption / Legal | Regular | `13px` / `12px` | `Ingat saya`, `Lupa kata sandi?`, petunjuk kata sandi, copyright footer |

### 2.3 Skala Font — `Roboto Condensed` (UI Meta & Subtitle)

| Peran | Weight | Ukuran | Contoh Penggunaan |
| :--- | :--- | :--- | :--- |
| Subtitle Desktop | Bold | `30px` | Subjudul Rekap Skor & Hasil Akhir Desktop |
| Counter Number | Bold | `28px` | Counter progres pemain Desktop (`3/3`) |
| Option Letter Badge | Bold | `18px` | Huruf pilihan `A`–`F` (Desktop & Mobile) |
| Status / Sub-label | Bold / Regular | `14px` | `MENUNGGU PEMAIN`, waktu status bar (`9:41`), subjudul Mobile, keterangan poin ronde |
| Award Subtitle | Bold / Regular | `12px` | Keterangan penghargaan spesial (`Anan — Sukses mengecoh!`, `Naufal — Korban Hoaks!`) |

---

## 3. Border Radius & Elevation (Shadows)

### 3.1 Skala Border Radius

| Token | Nilai | Penggunaan Utama |
| :--- | :--- | :--- |
| `--radius-xs` | `4px`–`8px` | Elemen kecil, checkbox, indikator |
| `--radius-sm` | `10px`–`12px` | Footer panel hasil akhir (`12px`), badge kecil (`10px`), home indicator (`10px`) |
| `--radius-md` | `16px` | **Standar utama**: tombol CTA (`Lobby Button`, `Kustom Button`, `next-mobile`, `PlayAgainBtn`, `BerandaBtn`), kartu opsi Mobile (`Pil`), kartu leaderboard |
| `--radius-lg` | `20px` | Kartu pertanyaan (`Question card`), kartu opsi jawaban Desktop (`A`–`F`), panel pilihan jawaban |
| `--radius-xl` | `24px`–`28px` | Footer game Desktop (`24px`), panel Join Mobile (`24px`), Hero container Desktop (`28px`) |
| `--radius-2xl` | `32px` | Panel aksi Hero Landing Desktop (`Join game panel`) |
| `--radius-device` | `40px` | Bingkai layar Mobile (`390×844`) |
| `--radius-pill` | `999px` | Tombol pill (`next-button`, `send-button`, `btn-main-lagi`, `btn-beranda`, `btn-kembali`), `CounterPill`, badge avatar/peringkat |

### 3.2 Efek Bayangan (Shadows)

| Nama | Nilai CSS Ekuivalen | Penggunaan |
| :--- | :--- | :--- |
| `Shadow Retro Hard MD` | `0px 8px 0px 0px #17152A` | Kartu / panel bergaya retro pixel |
| `Shadow Retro Hard LG` | `0px 10px 0px 0px #17152A` | Panel hero/highlight retro pixel |
| `Shadow Soft SM` | `0px 4px 12px 0px rgba(23, 21, 42, 0.10)` | Kartu konten, dropdown, tombol melayang |
| `Shadow Soft MD` | `0px 10px 24px 0px rgba(23, 21, 42, 0.10)` | Panel aksi utama (Landing / Auth card) |
| `Shadow Soft LG` | `0px 18px 48px 0px rgba(0, 0, 0, 0.08)` | Modal / kontainer besar |

---

## 4. Grid, Spacing & Tata Letak Responsif

### 4.1 Dimensi Kanvas Standar

- **Desktop (Host / Proyektor):** `1440 × 900 px` (Landing: tinggi fleksibel `3147 px`; Auth: `1440 × 1080 px`).
  - Padding luar layar game: `32px` (layar Soal & Jawaban) atau `40px` (layar Rekap Skor & Hasil Akhir).
  - Jarak antar blok vertikal utama (`gap`): `24px`.
  - Lebar area konten efektif: `1376px` (dengan padding `32px`) atau `1360px` (dengan padding `40px`).
- **Mobile (Client / Smartphone):** `390 × 844 px` (Landing: tinggi fleksibel `3349 px`).
  - Padding horizontal konten: `16px` (layar Voting agar kartu opsi lebar & nyaman disentuh: `358px`) atau `24px` (Lobby, Soal, Reveal, Rekap Skor, Hasil Akhir: konten `342px`).
  - Posisi tombol aksi bawah standar: `y = 736px` (`next-mobile`, `next2-mobile`, `PlayAgainBtn`, `BerandaBtn`) atau `y = 747px` (`send-button` sejajar kanan `16px`).

### 4.2 Tata Letak Layar Voting (Maksimal 6 Opsi `A`–`F`)

Sesuai PRD Bagian 5.5, layar Voting mendukung hingga **6 pilihan jawaban (`A` sampai `F`)**:

- **Desktop (`5. Jawaban` & `10. Jawaban`):**
  - `Hero` (Kartu Pertanyaan): tinggi `320px`, radius `28px`, kartu dalam `1312×256px` (radius `20px`).
  - `Answers` Grid: **3 baris × 2 kolom** (`Row 1`: A–B, `Row 2`: C–D, `Row 3`: E–F).
  - Ukuran tiap kartu opsi: `680 × 98 px` (seragam di semua baris), `padding: 20px`, `gap` antar kolom & baris `16px`.
  - `Footer` (Avatar pemain, Counter `X/N`, tombol `Next >`): `1376 × 121 px`, sejajar lurus di `x = 32px`, `y = 747px` (margin bawah `32px`).
- **Mobile (`5. Jawaban` & `10. Jawaban`):**
  - `QuestionPreview`: padding horizontal `16px`, kartu `358px`.
  - `AnswersList`: 1 kolom vertikal berisi maksimal 6 komponen `Pil` (`358 × 64 px`), padding kontainer `[8px, 16px, 8px, 16px]`, jarak antar opsi (`gap`) `10px` (total tinggi `450px`, muat rapi di atas tombol `Send >` tanpa tumpang tindih).
  - Tombol `Send >`: `98 × 44 px` (pill `999px`), rata kanan dengan margin `16px` (`x = 276px`, `y = 747px`).

---

## 5. Gaya Komponen Utama (Component Styles)

| Komponen | Ukuran | Radius | Default State | Hover / Active State |
| :--- | :--- | :--- | :--- | :--- |
| **`Lobby Button`** (Desktop CTA Primer) | `446 × 62 px` | `16px` | Fill `#EE8D96`, Teks `#FFF9EF` (`Inter Extra Bold 19px`) | Fill `#F15F6C`, Teks `#FFF9EF` |
| **`Kustom Button`** (Desktop CTA Sekunder) | `446 × 62 px` | `16px` | Fill `#FFF9EF`, Teks `#6D6881` (`Inter Extra Bold 19px`) | Fill `#B9B3AA`, Teks `#6D6881` |
| **`next-button`** (Desktop Game Footer) | `110 × 49 px` | `999px` | Fill `#FBEAD6`, Teks `#EE8D96` (`Pixelify Sans Bold 24px`) | Fill `#F15F6C`, Teks `#FBEAD6` |
| **`btn-main-lagi`** (Desktop Hasil Akhir) | `150 × 42 px` | `999px` | Fill `#FBEAD6`, Teks `#EE8D96` (`Pixelify Sans Bold 18px`) | Fill `#F15F6C`, Teks `#FBEAD6` |
| **`btn-beranda`** (Desktop Hasil Akhir) | `150 × 42 px` | `999px` | Fill `#7AA4AD`, Teks `#FBEAD6` (`Pixelify Sans Bold 18px`) | Fill `#FFF9EF`, Teks `#6D6881` |
| **`btn-kembali`** (Desktop Soal Kustom) | `150 × 42 px` | `999px` | Fill `#FBEAD6`, Teks `#EE8D96` (`Pixelify Sans Bold 18px`) | Fill `#F15F6C`, Teks `#FBEAD6` |
| **`next-mobile`** (Mobile CTA Terang) | `342 × 54 px` | `16px` | Fill `#FBEAD6`, Stroke `3px #17152A`, Teks `#EE8D96` (`Pixelify Sans Bold 18px`) | Fill `#F15F6C`, Teks `#FBEAD6` |
| **`next2-mobile`** (Mobile CTA Coral) | `342 × 54 px` | `16px` | Fill `#EE8D96`, Stroke `3px #17152A`, Teks `#FBEAD6` (`Pixelify Sans Bold 18px`) | Fill `#FBEAD6`, Teks `#EE8D96` |
| **`send-button`** (Mobile Voting) | `98 × 44 px` | `999px` | Fill `#EE8D96`, Stroke `2px #17152A`, Teks `#FFF9EF` (`Pixelify Sans Bold 20px`) | Fill `#FBEAD6`, Teks `#EE8D96` |
| **`next-podium-mobile`** (Podium Akhir Mobile) | `173 × 44 px` | `999px` | Fill `#EE8D96`, Stroke `2px #17152A`, Teks `#FFF9EF` (`Pixelify Sans Bold 20px`) | Fill `#FBEAD6`, Teks `#EE8D96` |
| **`PlayAgainBtn`** (Mobile Hasil Akhir) | `163 × 54 px` | `16px` | Fill `#EE8D96`, Stroke `2px #FFF9EF`, Teks `#FFF9EF` (`Pixelify Sans Bold 16px`) | Fill `#FBEAD6`, Stroke `2px #EE8D96`, Teks `#EE8D96` |
| **`BerandaBtn`** (Mobile Hasil Akhir) | `163 × 54 px` | `16px` | Fill `#17152A`, Stroke `2px #7AA4AD`, Teks `#7AA4AD` (`Pixelify Sans Bold 16px`) | Fill `#7AA4AD`, Stroke `2px #17152A`, Teks `#17152A` |
| **`Pil`** (Kartu Opsi Jawaban Mobile) | `358 × 64 px` | `16px` | Fill `#FFFFFF`, Stroke `3px #17152A`, Badge bulat `32px` (`#FBEAD6`), Teks `#EE8D96` (`Pixelify Sans Bold 18px`) | Hover/Press: Fill `#EE8D96`, Teks `#FFF9EF`, Badge `DIPILIH`. **Disabled (Jawabanmu):** `opacity: 0.6`, Fill `#F5F0E9`, Teks `#6D6881`, Badge `JAWABANMU` |
| **`TimerBadge`** (Desktop / Mobile) | `156 × 49 px` (Desktop) / `92 × 28 px` (Mobile) | `999px` | Fill `#FFD84D`, Stroke `2px` (`1.5px` Mobile) `#17152A`, Teks `#17152A` (`Pixelify Sans Bold 24px` / `14px`) | Indikator hitung mundur aktif (`00:45` Input Palsu, `00:30` Voting); disembunyikan saat Timer OFF |
| **`PlayerCounterPill`** (Host Lobby) | `300 × 44 px` | `999px` | Fill `#FBEAD6`, Stroke `2px #17152A`, Teks `#17152A` (`Pixelify Sans Bold 20px`) | Menampilkan jumlah siswa bergabung secara real-time (`24 Pemain Bergabung`) |
| **`EmptyStateVariantNote`** (Host Reveal Benar) | `390 × 44 px` | `12px` | Fill `#FFF9EF`, Stroke `1.5px #FF6B67`, Teks `#FF6B67` (`Pixelify Sans Bold 16px`) | Menandai kondisi 0 pemilih: tampilkan badge `"Tidak ada yang memilih!"` |
| **`AccountDropdown`** (Desktop Navbar) | `220 × 54 px` | `16px` | State `Closed`: Tombol `Akun` (`Inter Bold 16px`) | State `Open`: Menu dropdown `Login` & `Buat Akun` |

---

## 6. Referensi CSS Custom Properties (Siap Pakai untuk Implementasi Web)

```css
:root {
  /* Brand & Accent */
  --chronica-coral: #EE8D96;
  --chronica-coral-hover: #F15F6C;
  --chronica-slate: #7AA4AD;
  --chronica-yellow: #FFD84D;

  /* Surfaces */
  --chronica-cream: #FBEAD6;
  --chronica-cream-soft: #FFF9EF;
  --chronica-white: #FFFFFF;
  --chronica-navy: #17152A;
  --chronica-surface-muted: #F5F0E9;

  /* Text */
  --chronica-text-primary: #17152A;
  --chronica-text-secondary: #6D6881;
  --chronica-text-muted: #444444;

  /* Semantic */
  --chronica-success: #1E5F29;
  --chronica-success-bright: #47FF4D;
  --chronica-danger: #FF6B67;
  --chronica-danger-bright: #FF474A;

  /* Borders */
  --chronica-border-subtle: #DDD7D4;

  /* Typography */
  --font-pixel: 'Pixelify Sans', monospace;
  --font-sans: 'Inter', system-ui, -apple-system, sans-serif;
  --font-condensed: 'Roboto Condensed', sans-serif;

  /* Radii */
  --radius-sm: 12px;
  --radius-md: 16px;
  --radius-lg: 20px;
  --radius-xl: 24px;
  --radius-2xl: 32px;
  --radius-pill: 999px;

  /* Shadows */
  --shadow-retro: 0 8px 0 0 #17152A;
  --shadow-soft-sm: 0 4px 12px rgba(23, 21, 42, 0.10);
  --shadow-soft-md: 0 10px 24px rgba(23, 21, 42, 0.10);
}
```
