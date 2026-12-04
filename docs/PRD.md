# **Product Requirements Document (PRD): CHRONICA (Web Platform)**

**Versi Dokumen:** 1.0 (Fase 1 — Web Multiplayer)  
**Nama Produk:** CHRONICA (*"Tipu atau Tertipu\!"*)  
**Konteks Akademik:** Tugas Mata Kuliah *Desain dan Pemrograman Web* (Prodi Pendidikan Multimedia, UPI)  
**Tim Pengembang:** Naufal Adlie Fachrizal (Programmer), Hamzah Daffa Muttaqiin (Researcher), Anandita Hamdan (Designer)  
**Target Pengguna:** Guru/Dosen (Host & Admin) serta Siswa SMA dan Mahasiswa (Pemain/Client)

## **1\. Ringkasan Eksekutif & Tujuan Produk**

**CHRONICA** adalah media pembelajaran interaktif berbasis web dengan mekanik *multiplayer deception trivia* (terinspirasi dari *Fibbage* dan *Kahoot\!*). Pemain ditantang membuat jawaban palsu yang masuk akal untuk mengecoh teman sekelasnya, lalu menebak mana jawaban yang benar di antara tumpukan jawaban palsu dan jawaban asli.

### **Tujuan Utama**

* **Pedagogis:** Melatih pemahaman konsep dan kreativitas siswa SMA/Mahasiswa sekaligus membantu guru memetakan miskonsepsi materi melalui analitik jawaban palsu yang paling banyak mengecoh.  
* **Teknis & Akademik:** Mengimplementasikan arsitektur *full-stack web* responsif, real-time, aman, dan terstruktur sesuai standar perkuliahan *Desain dan Pemrograman Web*.  
* **Skalabilitas Ruang Kelas:** Mendukung permainan serentak untuk satu kelas penuh (**20–40+ siswa**) dengan mekanisme penyaringan otomatis agar opsi jawaban tetap rapi (maksimal 6 opsi).

## **2\. Ruang Lingkup (Scope)**

### **In-Scope (Fase 1 — Web Core)**

* Landing Page adaptif (tampilan berbeda untuk Desktop vs Mobile) sesuai desain Figma.  
* Autentikasi Akun Guru (Register & Login).  
* Manajemen Paket Kuis (Template Bawaan \+ Download Template .xlsx/.csv \+ Upload Soal Kustom .xlsx/.csv berbasis teks \+ Edit Paket Soal langsung dari modal pratinjau "Lihat Soal", serta Duplikat & Edit untuk template bawaan).  
* Sistem Lobby Real-Time (PIN 4 huruf \+ QR Code) & kustomisasi warna karakter pixel art secara real-time.  
* Core Gameplay Loop (Input Jawaban Palsu → Seleksi & Pengacakan Maks. 6 Opsi → Voting → Reveal Bertahap → Rekap Skor Sementara → Podium Skor Akhir \+ Penghargaan Spesial).  
* Sistem Timer fleksibel (On/Off & Bypass oleh Host) serta sistem Reconnect pemain.  
* Dashboard Analitik Guru (Riwayat Sesi, Analisis Per Soal, Rekap Nilai & Kreativitas Siswa) \+ Export Laporan ke Excel (.xlsx).

### **Out-of-Scope (Roadmap Fase 2 — Produksi Multimedia Interaktif Pembelajaran)**

* Mode Game Eksplorasi 2D (eksplorasi peta menggunakan karakter untuk mencari soal ala *Zep Quiz* versi sederhana pada perangkat Mobile/Laptop) akan dikembangkan pada dokumen PRD & TDD terpisah setelah Fase 1 selesai.  
* Soal berbasis gambar/audio/video.  
* Aksesoris tambahan pada karakter (Fase 1 hanya mengganti warna 1 aset karakter dasar).

## **3\. Profil Pengguna (User Personas)**

* **Guru / Dosen (Host — Desktop/Laptop):** Membutuhkan akun untuk memilih/mengunggah paket soal via Excel/CSV, menampilkan layar permainan di proyektor kelas, mengontrol alur waktu (*timer/bypass*), serta mengevaluasi hasil belajar dan mengekspor nilai siswa ke Excel.  
* **Siswa SMA / Mahasiswa (Client — Smartphone):** Bermain langsung dari browser HP tanpa perlu membuat akun/login; cukup scan QR atau memasukkan PIN lobby, memilih warna karakter, mengetik jawaban palsu, memilih jawaban, dan memantau skor pribadinya secara instan.

## **4\. Identitas Visual & Desain Responsif (Mengacu pada Figma)**

Desain antarmuka wajib mengadopsi sistem visual pada demo figma chronica.pdf:

* **Tema Visual:** *Pixel Art* bergaya pastel-retro dengan latar pemandangan kota/tebing pixel.  
* **Palet Warna Utama:**  
  * Coral/Salmon Pink (aksen utama, navbar, tombol primer, kartu status)  
  * Warm Cream/Beige (latar konten bersih)  
  * Dark Navy/Slate (teks utama & kontras tinggi)  
  * Yellow Accent (ikon & highlight)  
  * Bright Green (indikator jawaban benar) & Red (indikator jawaban salah/gugur)  
* **Tipografi:** Kombinasi font *Pixel* (untuk judul skor, angka, counter X/N, dan kode lobby) dengan font *Sans-Serif* modern (untuk teks pertanyaan dan tombol agar tetap nyaman dibaca di proyektor maupun layar HP).  
* **Aset Karakter:** Menggunakan **1 file spritesheet karakter pixel (`Redspin.png`, 512×64 px, 8 frame 64×64 px)** yang sama untuk semua pemain (Frame 1 untuk ikon diam & seluruh 8 frame untuk animasi selebrasi/spin), dengan **64 kombinasi warna (8 Warna Primer × 8 Warna Sekunder)** melalui *dual-color palette swap* yang dipilih pemain di HP.  
* **Responsivitas Adaptif:**  
  * **Desktop (≥ 1024px):** Dioptimalkan untuk Guru (Dashboard, Host Lobby, Layar Proyektor Kelas).  
  * **Mobile (360px – 480px):** Dioptimalkan untuk Siswa (Input PIN cepat di atas lipatan layar, input teks & tombol pilihan besar ramah sentuhan).

## **5\. Spesifikasi Fitur & Persyaratan Fungsional**

### **5.1 Landing Page Adaptif**

* **Versi Desktop:**  
  * Navbar berisi logo **CHRONICA** dan dropdown **Akun** (Login, Buat Akun).  
  * Hero section bertajuk **"TIPU ATAU TERTIPU\!"** dengan kartu aksi **"Siap main?"** berisi tombol Buat / Host Lobby dan Soal Kustom.  
  * Seksi *Tentang Permainan* (3 kartu: Tulis Jawaban Palsu, Pilih Jawaban, Kumpulkan Poin), *Cara Bermain* (3 langkah), *Tim Pembuat*, dan *Footer*.  
* **Versi Mobile:**  
  * Hero langsung memprioritaskan form **Enter game PIN** \+ tombol **Join game →** (serta tombol pintas Scan QR) agar siswa bisa langsung masuk tanpa menavigasi menu berbelit.  
  * Seksi informasi lainnya tersusun dalam layout 1 kolom yang rapi.

### **5.2 Autentikasi Akun Guru**

* **Login Guru:** Split layout (kiri: ilustrasi pixel art & keunggulan fitur; kanan: form Email, Kata Sandi dengan toggle tampil/sembunyi, checkbox *Ingat saya*, link *Lupa kata sandi?*, tombol Login →, dan catatan bahwa murid bermain tanpa akun via PIN).  
* **Daftar Akun Guru:** Form Nama Lengkap, Email, Kata Sandi (validasi minimal 8 karakter kombinasi huruf dan angka), Konfirmasi Kata Sandi, serta checkbox persetujuan Syarat & Ketentuan.  
* **Keamanan:** Password wajib di-hash (bcrypt) dan sesi dilindungi token/session (JWT / HTTP-only Cookie).

### **5.3 Manajemen Paket Soal (Template, Upload Excel/CSV, & Edit di Modal)**

* **Upload Massal Excel/CSV sebagai Alur Utama:** Pembuatan paket soal baru dalam jumlah banyak tetap dilakukan melalui unggah file `.xlsx`/`.csv`, tanpa halaman form pembuatan soal satu per satu dari nol.  
* **Pustaka Template Bawaan:** Sistem menyediakan beberapa paket soal siap pakai (contoh: *Sejarah Indonesia* sebagaimana pada mockup Figma) yang bisa langsung dipilih guru untuk memulai lobby.  
* **Upload Soal Kustom:**  
  * Guru mengunduh file **Template Resmi (.xlsx / .csv)** yang sudah memiliki header kolom baku:

| no | pertanyaan | jawaban\_benar | pembahasan (opsional) |
| :---- | :---- | :---- | :---- |
| 1 | Tokoh yang mengetik teks proklamasi kemerdekaan Indonesia adalah... | Sayuti Melik | Sayuti Melik mengetik naskah proklamasi pada 17 Agustus 1945\. |

  * Guru mengisi soal berbasis **teks** secara manual di Excel/Spreadsheet, lalu mengunggahnya melalui area **Drag & Drop** atau tombol **Pilih File (.xlsx / .csv)**.  
  * Sistem memvalidasi struktur kolom dan memastikan tidak ada baris wajib yang kosong, lalu menampilkan pratinjau daftar soal sebelum disimpan ke akun guru.  
* **Edit Paket Soal dari Modal "Lihat Soal":**  
  * **Paket Soal Kustom (milik guru):** Guru dapat langsung menekan tombol **Edit Soal** di dalam modal pratinjau untuk mengubah judul, deskripsi, teks pertanyaan (maks. 500 karakter), jawaban benar (maks. 80 karakter), pembahasan (opsional), menambah butir soal baru (**+ Tambah Soal**), maupun menghapus butir soal (minimal tersisa 1 soal).  
  * **Template Bawaan Sistem:** Menggunakan pola **"Duplikat & Edit"** — guru menekan tombol **Duplikat & Edit** pada modal pratinjau template bawaan; saat perubahan disimpan, sistem menyalin template menjadi paket soal kustom milik guru sehingga template bawaan asli sistem tetap utuh.

### **5.4 Lobby, QR/PIN, & Kustomisasi Karakter Real-Time**

* **Inisialisasi Sesi (Host):**  
  * Guru memilih paket kuis (bawaan atau hasil upload) dan mengatur konfigurasi sesi:  
    * **Timer:** Toggle **Aktif / Nonaktif** (dengan opsi durasi default, misal 45 detik tulis palsu & 30 detik voting).  
  * Sistem menghasilkan **Kode Lobby 4 huruf unik** (contoh: NQAM) dan **QR Code** otomatis.  
* **Bergabung (Client Mobile):**  
  * Siswa scan QR (otomatis mengisi PIN) atau mengetik PIN di halaman mobile, lalu memasukkan **Nama Panggilan**.  
* **Kustomisasi Warna Karakter Real-Time:**  
  * Sambil menunggu di lobby (maupun saat form gabung), siswa dapat memilih **8 Warna Primer** (badan atas) dan **8 Warna Sekunder** (perut & kaki) untuk karakter pixel `Redspin.png` (total 64 kombinasi).  
  * Setiap perubahan warna primer maupun sekunder di HP harus langsung terbarui secara **real-time** pada daftar pemain di layar Lobby Host.  
* **Aturan Mulai Permainan:**  
  * Kapasitas mendukung skala kelas penuh (**20–40+ pemain**).  
  * Tombol **Next \> / Mulai Permainan** di Host aktif jika **minimal 2 pemain** telah bergabung.

### **5.5 Core Gameplay Loop (Alur Per Ronde)**

#### **Fase 1: Tampil Soal & Input Jawaban Palsu (WRITING\_DECOY)**

* **Layar Host (Desktop):** Menampilkan teks pertanyaan (tanpa jawaban), indikator progres jumlah pemain yang sudah mengirim (contoh: 18/30), timer hitung mundur (jika diaktifkan), dan tombol **Next \>**.  
* **Layar Client (HP):** Menampilkan soal, kolom input **Ketik jawaban palsu:** (batas 1x kirim per ronde, maksimal 80 karakter), dan tombol kirim. Setelah terkirim, muncul status **MENUNGGU PEMAIN LAIN** beserta progresnya.  
* **Validasi Input Jawaban Palsu:**  
  * Teks dinormalisasi untuk pengecekan (*trim* spasi awal/akhir, hapus spasi ganda, *case-insensitive*).  
  * Jika jawaban palsu **persis sama dengan Jawaban Asli**, sistem menolak input di HP dengan peringatan (*"Itu jawaban aslinya\! Buat jawaban palsu lain."*) sehingga siswa wajib mengetik ulang.  
* **Kontrol Host (Bypass):** Tombol Next \> aktif setelah **minimal 2 pemain** mengirim jawaban palsu. Guru dapat menekan Next \> kapan saja untuk melewati sisa timer (*bypass*), atau sistem lanjut otomatis saat timer habis (jika timer aktif dan ≥2 pemain sudah menjawab).

#### **Algoritma Penggabungan & Seleksi Opsi Jawaban (Maksimal 6 Opsi)**

Saat Fase 1 berakhir, backend memproses seluruh jawaban palsu yang masuk sebelum masuk ke Fase 2:

> 1. **Penggabungan (Merging):** Jawaban palsu yang sama persis setelah normalisasi digabung menjadi 1 entri unik dengan menyimpan frekuensi (count) dan daftar seluruh pembuatnya (authorIds: \[...\]).  
> 2. **Seleksi Maksimal 5 Jawaban Palsu:**  
   * Jika jumlah kelompok jawaban palsu unik **≤ 5**, seluruhnya ditampilkan.  
   * Jika jumlah kelompok jawaban palsu unik **\> 5** (kondisi kelas besar \>20 siswa):  
     * **3 Opsi Terpopuler:** Urutkan kelompok jawaban palsu berdasarkan frekuensi terbanyak secara menurun, lalu ambil **3 teratas**. *(Contoh: Apel=7, Pisang=6, Nanas=5, Stroberi=5, Jeruk=3, Nangka=3, Sirsak=1, Belimbing=1 → Apel(7) dan Pisang(6) pasti terpilih; posisi ke-3 dipilih secara acak antara Nanas(5) dan Stroberi(5)).*  
     * **2 Opsi Acak Murni:** Dari seluruh sisa kelompok jawaban palsu yang belum terpilih, pilih **2 opsi secara acak (uniform random)**.  
> 3. **Pengacakan (Shuffling):** Gabungkan **1 Jawaban Asli** \+ **(maks. 5\) Jawaban Palsu** (total maksimal **6 pilihan: A–F**), lalu acak urutannya menggunakan *Fisher-Yates Shuffle*.

#### **Fase 2: Memilih Jawaban (VOTING)**

* **Layar Host (Desktop):** Menampilkan teks pertanyaan, maksimal 6 kartu pilihan jawaban yang telah diacak (tanpa label asli/palsu), counter pemain yang sudah memilih (X/N), timer (jika aktif), dan tombol **Next \>**.  
* **Layar Client (HP):** Menampilkan label ronde, teks pertanyaan, daftar tombol pilihan jawaban A–F, dan tombol **Send \>**. Opsi jawaban yang merupakan karangan pemain sendiri dinonaktifkan (*disabled*) agar pemain tidak bisa memilih jawabannya sendiri.  
* **Kontrol Host:** Tombol Next \> aktif jika **minimal 2 pemain** telah memilih jawaban (guru tetap bisa melakukan bypass timer).

#### **Fase 3: Reveal Otomatis Penuh Antisipasi (REVEALING)**

Proses reveal dijalankan sebagai **sekuens otomatis bertahap** dengan jeda ketegangan ala *Fibbage* (disertai tombol opsional *Lewati Reveal >>* bagi Host jika ingin mempercepat):

> 1. **Loop Otomatis Reveal Jawaban Palsu (Hanya yang dipilih ≥1 pemain):**  
   * **Tahap A — Tampilkan Pilihan (~1,2 detik):** Layar Host menampilkan teks `"Pilihan:"` + teks jawaban yang diperiksa dan judul `"Dipilih oleh:"` (tanpa label salah/benar dan daftar pemilih belum muncul).  
   * **Tahap B — Tampilkan Pemilih (~2,0 detik):** Munculkan avatar & nama para pemain yang memilih opsi tersebut; status benar/salah tetap dirahasiakan untuk membangun ketegangan.  
   * **Tahap C — Vonis Palsu (~2,8 detik):** Baru tampilkan status merah **`TERTIPU! Ini karangan: [Avatar Spin & Nama Pembuat] (+Poin)`**, jalankan **animasi gugur/getar** pada avatar korban, dan kirim update status merah (`+0`) ke HP korban serta hijau (`+poin nipu`) ke HP pembuat tepat di momen ini.  
   * Proses lanjut otomatis ke jawaban palsu berikutnya yang memiliki pemilih sampai habis.  
> 2. **Reveal Jawaban Asli Otomatis (Identik Anti-Spoiler):**  
   * **Tahap A — Tampilkan Pilihan (~1,2 detik):** Menggunakan kartu putih & badge netral yang 100% sama dengan reveal jawaban palsu (`"PILIHAN OPSI X:"` + teks jawaban + `"Dipilih oleh..."`), tanpa layar pink maupun label `"JAWABAN SEBENARNYA"`.  
   * **Tahap B — Tampilkan Pemilih (~2,0 detik / ~1,5 detik jika 0 pemilih):** Munculkan avatar & nama para pemilih tanpa warna hijau/merah maupun skor agar siswa tetap deg-degan apakah pilihan itu benar atau jebakan; jika tidak ada yang memilih, tampilkan `"Tidak ada yang memilih opsi ini."`.  
   * **Tahap C — Vonis Jawaban Benar (~3,5 detik):** Baru ubah badge & kartu menjadi hijau **"JAWABAN BENAR\!"**:  
     * Jika ada penjawab benar: tampilkan `"Dipilih oleh:"` beserta avatar pemenang beranimasi spin/berhasil + rincian poin (Base + Bonus Kecepatan, sinkron ke HP pemenang).  
     * Jika tidak ada yang memilih: tampilkan pesan tegas **"Sayang sekali, tidak ada yang menebak jawaban ini."**.  
     * Sertakan pembahasan singkat jika tersedia, lalu setelah jeda selesai permainan otomatis masuk ke **Rekap Skor Sementara** (Soal 1 s.d. N-1) atau **Hasil Akhir** (khusus Soal Terakhir).

#### **Fase 4: Rekap Skor Sementara (ROUND\_RECAP — Soal 1 s.d. N-1)**

* **Layar Host:** Menampilkan papan peringkat sementara (peringkat, avatar, nama, total poin) dan tombol **Next \>** untuk masuk ke soal berikutnya (tidak langsung lompat otomatis agar siswa sempat melihat skor).  
* **Layar HP:** Menampilkan peringkat sementara beserta rincian performa pribadi ronde tersebut (misal: \+600 Tebakan, \+1000 Nipu\! atau Tertipu oleh ...).

#### **Fase 5: Hasil Akhir Ala Fibbage (FINAL\_PODIUM — Khusus Soal Terakhir)**

* Setelah reveal jawaban asli pada soal terakhir selesai, permainan otomatis menuju layar **Hasil Akhir** (melewati rekap sementara).  
* **Layar Host (Mode Gelap `#17152A`):**  
  * **Fase Intro Otomatis (~4–5 detik):**  
    * *Animasi Tumpukan Peringkat (Bottom-to-Top):* Bar skor pemain muncul bertumpuk dari peringkat terbawah naik ke atas hingga **#1, #2, #3, ...** tersusun rapi dengan aksen warna primer masing-masing pemain.  
    * *Spotlight Juara #1 (~3 detik):* Sorotan meriah menampilkan Juara #1 dengan avatar berputar (`Redspin.png` animasi 8 frame) dan total skornya.  
  * **Tampilan Akhir Stabil (2 Kolom Desktop, Bertumpuk Mobile — Tanpa Tombol Jeda Slide):**  
    * **Panel Daftar Peringkat Lengkap:** Seluruh pemain terurut dari `#1` ke bawah dengan badge khusus untuk **#1 (JUARA)**, #2, #3 (scrollable rapi jika pemain > 8).  
    * **Panel Kartu Gelar / Penghargaan Spesial (Auto-Flip otomatis tiap ~4 detik):** Satu kartu sorotan yang berganti otomatis menampilkan seluruh gelar:  
      * **JUARA #1:** Pemenang skor tertinggi beserta avatar spin & total poin.  
      * **RAJA TIPU (*Paling Banyak Nipu*):** Pemain dengan jumlah korban terbanyak.  
      * **KORBAN HOAKS (*Paling Banyak Tertipu*):** Pemain yang paling sering memilih jawaban palsu.  
      * **DETEKTIF SEJATI (*Akurasi Tertinggi*):** Pemain dengan jumlah tebakan benar terbanyak.  
      * **SI KILAT (*Respon Tercepat*):** Pemain dengan rata-rata waktu tebak benar tercepat.  
      * **KARANGAN TERBAIK (*Best Lie*):** Teks jawaban palsu yang paling banyak memakan korban sepanjang permainan beserta nama pembuatnya.  
  * Tombol aksi **Main Lagi** dan **Beranda** selalu tersedia jelas.  
* **Layar HP:** Menampilkan ringkasan posisi akhir pribadi, total poin, statistik menipu/tertipu, avatar spin jika meraih gelar, dan penghargaan spesial yang diraih.

### **5.6 Sistem Perhitungan Poin & Bonus Kecepatan**

| Aksi Pemain | Perolehan Poin | Keterangan |
| :---- | :---- | :---- |
| **Menebak Jawaban Asli** | **\+600** *(Base)* \+ **0 s.d. \+400** *(Bonus Kecepatan)* | Jika Timer ON: Math.round(400 \* (sisaDetik / durasiFase)). Jika Timer OFF: dihitung berdasarkan urutan kecepatan submit di antara penjawab benar (tercepat \+400, menurun proporsional minimal \+100). |
| **Berhasil Menipu Pemain Lain** | **\+500 × Jumlah Korban** | Diberikan kepada pembuat jawaban palsu. Jika jawaban palsu merupakan hasil gabungan (beberapa siswa menulis kata identik), setiap pembuat mendapatkan poin menipu tersebut. |
| **Memilih Jawaban Palsu / Tidak Menjawab** | **\+0 Poin** | Tidak ada pengurangan poin (skor tidak bisa negatif). |

### **5.7 Penanganan Disconnect & Reconnect**

* Saat pemain bergabung ke lobby, browser menyimpan sessionToken, lobbyPin, dan playerName di localStorage.  
* Jika koneksi terputus atau halaman ter-refresh, saat siswa membuka kembali alamat game/memasukkan PIN yang sama, sistem mendeteksi token sesi yang aktif dan langsung mengembalikan pemain ke layar fase yang sedang berjalan.  
* Fase atau soal yang terlewat saat pemain offline dicatat sebagai tidak menjawab (+0 poin) tanpa menghentikan atau memblokir jalannya permainan pemain lain.

### **5.8 Dashboard Guru & Analitik Pembelajaran (Export Excel)**

Menu khusus di akun Guru setelah login (mirip laporan *Quizizz/Kahoot*):

> 1. **Riwayat Sesi Permainan:** Daftar sesi yang pernah di-host (Tanggal, Nama Kuis, Kode Lobby, Jumlah Pemain, Rata-rata Akurasi Kelas).  
> 2. **Analisis Per Soal:**  
   * Menampilkan setiap pertanyaan, jawaban benar, persentase siswa benar vs terkecoh.  
   * Menampilkan daftar jawaban palsu yang berhasil mengecoh beserta jumlah korbannya (indikator miskonsepsi kelas).  
> 3. **Rekap Nilai & Kreativitas Siswa:**  
   * Tabel per siswa: Peringkat, Nama, Total Poin, Benar, Salah/Ketipu, Jumlah Menipu, Persentase Akurasi, dan **Jawaban Palsu Paling Kreatif** (jawaban palsu buatan siswa yang paling banyak menipu teman).  
> 4. **Export ke Excel (.xlsx):**  
   * Satu klik untuk mengunduh laporan lengkap dalam format .xlsx yang terdiri dari minimal 2 worksheet:  
     * **Sheet 1 (Rekap\_Siswa):** Ringkasan sesi & daftar nilai/statistik seluruh siswa.  
     * **Sheet 2 (Analisis\_Soal):** Detail akurasi per soal dan rincian jawaban palsu yang paling banyak dipilih.

## **6\. Persyaratan Non-Fungsional & Standar Perkuliahan**

* **Performa Real-Time:** Sinkronisasi perubahan warna karakter, counter submit, dan perpindahan fase antar Host dan 40+ Client berjalan dengan latensi \< 500ms.  
* **Keamanan Web:**  
  * Anti-XSS: Semua teks jawaban palsu dari siswa wajib di-render sebagai teks murni (tidak pernah dieksekusi sebagai raw HTML).  
  * Validasi sisi server (*server-side validation*) pada seluruh input API dan file unggahan .xlsx/.csv.  
* **Aksesibilitas & Audit Kualitas:** Menggunakan struktur **Semantic HTML5** (\<header\>, \<nav\>, \<main\>, \<section\>, \<footer\>) serta memenuhi standar audit **Google Lighthouse** (Accessibility, Best Practices, SEO).  
* **Integritas Kode:** Repository dikelola dengan Git & GitHub dengan pesan commit deskriptif, kode modular dan mudah dipahami.

## **7\. Kesesuaian Tech Stack dengan Materi Perkuliahan (Catatan untuk TDD)**

Berdasarkan materi di Notebook perkuliahan *Desain dan Pemrograman Web*, terdapat **dua referensi arsitektur** yang diajarkan dosen:

> 1. **Rekomendasi Utama — Stack Modul 2026 (Sangat Ideal untuk Real-Time Multiplayer):**  
   * **Frontend:** Next.js (React) \+ Tailwind CSS.  
   * **Backend & Real-Time:** Node.js \+ Express.js \+ Socket.IO (untuk sinkronisasi real-time Host–Client dan auto-reconnect).  
   * **Database:** PostgreSQL \+ Prisma ORM (Supabase / Neon).  
   * **Auth & Excel:** JWT \+ bcrypt, serta library SheetJS (xlsx) untuk parse & export Excel.  
   * **Deployment:** Vercel (Frontend) \+ Railway/Render (Backend).  
> 2. **Alternatif — Stack Praktikum Pertemuan 13 (PHP Native MVC \+ MySQL):**  
   * **Frontend:** HTML5 Semantik \+ Tailwind CSS \+ Vanilla JavaScript ES6+ Modular (Fetch API).  
   * **Backend & DB:** PHP Native (pola MVC app/Controllers, app/Models, app/Views) \+ MySQL (XAMPP).  
   * *Catatan Keterbatasan:* PHP Native tidak mendukung persistent WebSocket secara bawaan, sehingga fitur real-time perlu menggunakan *Short Polling / Server-Sent Events (SSE)* atau server WebSocket pendamping.

## **8\. Referensi Teknis Resmi**

* **Next.js Documentation:** [https\://nextjs.org/docs](https://nextjs.org/docs)  
* **Tailwind CSS Documentation:** [https\://tailwindcss.com/docs](https://tailwindcss.com/docs)  
* **Express.js Documentation:** [https\://expressjs.com/](https://expressjs.com/)  
* **Socket.IO v4 Documentation (Real-time & Reconnection):** [https\://socket.io/docs/v4/](https://socket.io/docs/v4/)  
* **Prisma ORM Documentation:** [https\://www\.prisma.io/docs](https://www.prisma.io/docs)  
* **SheetJS (xlsx — Import & Export Excel/CSV):** [https\://www\.npmjs.com/package/xlsx](https://www.npmjs.com/package/xlsx)  
* **MDN Web Docs (HTML Semantik, DOM, & Fetch API):** [https\://developer.mozilla.org/en-US/docs/Web/API/Fetch\_API](https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API)