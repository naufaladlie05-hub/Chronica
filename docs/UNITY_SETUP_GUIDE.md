# Panduan Setup & Build WebGL Unity 2022.3.62f3 — CHRONICA (Tahap 9)

Seluruh skrip C#, bridge JavaScript (`ChronicaBridge.jslib`), WebGL Template (`ChronicaExplore`), dan skrip Auto-Builder Editor sudah disiapkan di `unity_exploration/`. Ikuti langkah singkat berikut di Unity Editor:

## Prasyarat
- **Unity `2022.3.62f3 LTS`** dengan modul **WebGL Build Support** terinstal via Unity Hub.
- Folder proyek yang dibuka: `D:\SPECIAL EXPO\CHRONICA\unity_exploration`.

---

## Langkah Klik di Unity Editor

1. **Buka Proyek di Unity Hub**
   - Buka `unity_exploration/` menggunakan Unity `2022.3.62f3` dan tunggu proses kompilasi skrip selesai tanpa error di tab **Console**.

2. **Jalankan Auto-Setup Scene & Aset (1 Klik)**
   - Di menu bar paling atas Unity Editor, klik:
     **`CHRONICA` -> `1. Setup & Build Exploration Scene`**
   - Skrip otomatis akan:
     - Mengatur import 5 spritesheet (`Redfront`, `Redback`, `Redleft`, `Redright`, `Shadow`) ke `Point`, `Uncompressed`, `Read/Write Enabled`, dan slice `64×64` otomatis.
     - Membuat tekstur peta pixel-art prosedural palet `herobgslot`, sprite peti 4 status, dan UI panel di `Assets/GeneratedSprites/`.
     - Menyusun scene lengkap `Assets/Scenes/ExplorationScene.unity` beserta 35 `ChestAnchors`, `LocalPlayer`, `RemotePlayerAvatar` prefab, `HostCamera`, `VirtualJoystick`, Modal PG A–D, dan `AudioManager`.
     - Mengatur `PlayerSettings.WebGL` (`Compression Format: Disabled`, `Decompression Fallback: Off`, `WebGL Template: ChronicaExplore`).

3. **(Opsional) Uji Langsung di Unity Editor**
   - Tekan tombol **Play** di Unity Editor.
   - Mode Demo Lokal otomatis aktif: gerakkan karakter dengan **WASD / Arrow** atau **Virtual Joystick**, dekati peti lalu tekan **`E`** / **`Buka Peti`**, uji tutup peti (**penalti -30%**) dan jawab PG A–D.

4. **Build WebGL ke Web CHRONICA (1 Klik)**
   - Di menu bar paling atas Unity Editor, klik:
     **`CHRONICA` -> `2. Build WebGL ke Public CHRONICA`**
   - Hasil build otomatis masuk ke `D:\SPECIAL EXPO\CHRONICA\public\explore-webgl\`.

5. **Verifikasi di Browser**
   - Pastikan server Node berjalan (`npm run dev`).
   - Buka `http://localhost:3000/host-explore.html`, pilih paket soal **Mode Eksplorasi**, buka lobby, klik **`+ Tambah Bot Uji`**, lalu **`Mulai Eksplorasi! ->`**.
   - Layar proyektor otomatis mendeteksi `/explore-webgl/index.html` dan menampilkan **Unity WebGL** beserta tombol **Mode Spectate** & **Roaming Bebas (WASD)**!

---

> **Catatan untuk Tahap 10 (Flutter APK):** Salin isi folder `public/explore-webgl/` ke `mobile_app/assets/unity_webgl/` saat membangun aplikasi Android agar peta 2D berjalan offline di dalam APK.
