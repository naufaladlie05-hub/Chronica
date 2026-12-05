# Kredit & Atribusi Aset CHRONICA

Dokumen ini mencatat seluruh aset orisinal CHRONICA, font, pustaka perangkat lunak open-source, serta aset pihak ketiga berlisensi sah (non-AI) yang digunakan di Web Platform, Aplikasi Mobile Android, dan Mode Eksplorasi 2D.

> **Kebijakan Aset CHRONICA:** 0% AI-generated art. Seluruh aset visual dan audio berasal dari karya tim CHRONICA atau sumber berlisensi terbuka (CC0 / CC-BY / OFL / MIT / Apache-2.0) dengan atribusi penuh.

---

## 1. Aset Visual Orisinal Tim CHRONICA

- **Latar Hero & Identitas Visual (`public/assets/bg/hero-pixel.png`)** — Karya tim desain CHRONICA (Prodi Pendidikan Multimedia UPI).
- **Spritesheet Karakter Dual-Color (`Redspin.png`, `Redfront.png`, `Redback.png`, `Redleft.png`, `Redright.png`, `Shadow.png`)** — Aset karakter pixel art orisinal CHRONICA dengan sistem *Dual-Color Palette Swap* (8 warna primer × 8 warna sekunder).
- **Ikon Antarmuka (`icon-ready-play.svg`, `icon-write-decoy.svg`, `icon-choose-answer.svg`, `icon-collect-points.svg`)** — Ikon vektor orisinal CHRONICA.
- **Komposisi Mockup Gameplay di Landing Page** — Dibangun murni menggunakan HTML/CSS dan aset sprite orisinal CHRONICA (menggantikan gambar placeholder lama).

## 2. Tipografi (Google Fonts — SIL Open Font License 1.1)

- **Inter (`Inter-Regular.ttf`, `Inter-Bold.ttf` di Web & `unity_exploration/Assets/Fonts/`)** — Rasmus Andersson ([Google Fonts](https://fonts.google.com/specimen/Inter)), Lisensi SIL OFL 1.1.
- **Chakra Petch (`ChakraPetch-Bold.ttf` di Web, Unity, & Flutter)** — Cadson Demak ([Google Fonts](https://fonts.google.com/specimen/Chakra+Petch)), Lisensi SIL OFL 1.1.
- **JetBrains Mono (`JetBrainsMono-ExtraBold.ttf` untuk Kode PIN & Timer)** — JetBrains ([Google Fonts](https://fonts.google.com/specimen/JetBrains+Mono)), Lisensi SIL OFL 1.1.
- **Roboto Condensed** — Christian Robertson ([Google Fonts](https://fonts.google.com/specimen/Roboto+Condensed)), Lisensi Apache-2.0.

## 3. Aset Mode Eksplorasi 2D & Audio (0% AI-Generated)

- **Tileset Peta, Pagar Pembatas, Prop Lingkungan, Efek Ambient (*Lantern Glow*, *Water Shimmer*, Partikel Pixel), Sprite Peti 4 Status, & UI Panel (`unity_exploration/Assets/GeneratedSprites/`):** Dibuat secara **prosedural kode C#** di [`ChronicaSceneBuilder.cs`](../unity_exploration/Assets/Editor/ChronicaSceneBuilder.cs) menggunakan palet warna orisinal `herobgslot` dan `DESIGN_SYSTEM.md` (0% AI-generated art).
- **BGM Chiptune & SFX (`unity_exploration/Assets/Scripts/AudioManager.cs`):** Sintesis gelombang suara **prosedural kode C#** (`AudioClip.Create`) tanpa file audio eksternal berhak cipta.
- **Opsional Aset Tambahan CC0/CC-BY:** Jika tim menambahkan tileset/audio tambahan di masa mendatang, gunakan sumber berlisensi **CC0 / CC-BY** ([Kenney.nl](https://kenney.nl/assets), [OpenGameArt.org](https://opengameart.org/), [Mixkit](https://mixkit.co/free-sound-effects/game/)) dan catat nama kreatornya di sini.

## 4. Pustaka Open-Source Utama

- **Backend & Real-Time:** Express.js (MIT), Socket.IO (MIT), Prisma ORM (Apache-2.0), Zod (MIT), bcrypt (MIT), jsonwebtoken (MIT), ExcelJS (MIT), SheetJS/xlsx (Apache-2.0), node-qrcode (MIT), express-rate-limit (MIT), `@google/genai` (Apache-2.0).
- **Frontend Web:** Tailwind CSS (MIT).
- **Mobile & Game Engine (Fase 2):** Flutter & Dart SDK (BSD-3-Clause), `socket_io_client` (MIT), `flutter_inappwebview` (Apache-2.0), `flutter_secure_storage` (BSD-3-Clause), `provider` (MIT), `mobile_scanner` (BSD-3-Clause), `image` (MIT), Unity 2022.3 LTS WebGL Runtime.
