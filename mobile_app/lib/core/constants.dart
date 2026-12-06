class SwatchColor {
  final String hex;
  final String label;

  const SwatchColor(this.hex, this.label);
}

class BadgeMeta {
  final String key;
  final String title;
  final String description;
  final String mode;

  const BadgeMeta({
    required this.key,
    required this.title,
    required this.description,
    required this.mode,
  });
}

class ChronicaConstants {
  static const String defaultServerUrl = String.fromEnvironment(
    'SERVER_URL',
    defaultValue: 'https://chronica-production.up.railway.app',
  );
  static const String defaultPalettePrimary = '#AC3232';
  static const String defaultPaletteSecondary = '#F3F1D8';

  static const String storageThemeMode = 'chronica_theme_mode';
  static const String storageStudentToken = 'chronica_student_token';
  static const String storageStudentCache = 'chronica_student_cache';
  static const String storageGuestNickname = 'chronica_guest_nickname';
  static const String storageGuestPrimary = 'chronica_guest_primary';
  static const String storageGuestSecondary = 'chronica_guest_secondary';

  // Sinkron 1:1 dengan PRIMARY_COLOR_HEXES di src/game/roomManager.js
  static const List<SwatchColor> primaryColors = [
    SwatchColor('#AC3232', 'Merah Marun'),
    SwatchColor('#3B6EF6', 'Biru Laut'),
    SwatchColor('#22B573', 'Hijau Zamrud'),
    SwatchColor('#F4C430', 'Kuning Emas'),
    SwatchColor('#8B5CF6', 'Ungu Violet'),
    SwatchColor('#F97316', 'Oranye'),
    SwatchColor('#F06292', 'Pink Coral'),
    SwatchColor('#2B2D42', 'Hitam Slate'),
  ];

  // Sinkron 1:1 dengan SECONDARY_COLOR_HEXES di src/game/roomManager.js
  static const List<SwatchColor> secondaryColors = [
    SwatchColor('#F3F1D8', 'Krem Klasik'),
    SwatchColor('#F8FAFC', 'Putih Salju'),
    SwatchColor('#BBF7D0', 'Mint Muda'),
    SwatchColor('#BAE6FD', 'Biru Langit'),
    SwatchColor('#FBCFE8', 'Pink Pastel'),
    SwatchColor('#FEF08A', 'Kuning Mentega'),
    SwatchColor('#DDD6FE', 'Lavender Muda'),
    SwatchColor('#D6D3D1', 'Abu Hangat'),
  ];

  static const List<BadgeMeta> badgeCatalog = [
    BadgeMeta(
      key: 'JUARA_TIPU',
      title: 'Juara Tipu-Tipu',
      description: 'Meraih peringkat #1 pada sesi Mode Tipu-Tipu.',
      mode: 'DECEPTION',
    ),
    BadgeMeta(
      key: 'RAJA_TIPU',
      title: 'Raja Tipu',
      description: 'Menjebak pemain terbanyak lewat jawaban palsu.',
      mode: 'DECEPTION',
    ),
    BadgeMeta(
      key: 'DETEKTIF_SEJATI',
      title: 'Detektif Sejati',
      description: 'Tebakan jawaban asli terbanyak di kelas.',
      mode: 'DECEPTION',
    ),
    BadgeMeta(
      key: 'SI_KILAT',
      title: 'Si Kilat',
      description: 'Menjawab benar paling cepat rata-rata ronde.',
      mode: 'DECEPTION',
    ),
    BadgeMeta(
      key: 'JUARA_EKSPLORASI',
      title: 'Juara Eksplorasi',
      description: 'Meraih skor tertinggi berburu peti 2D.',
      mode: 'EXPLORATION',
    ),
    BadgeMeta(
      key: 'NILAI_SEMPURNA',
      title: 'Nilai Sempurna',
      description: 'Menjawab benar 100% seluruh peti soal.',
      mode: 'EXPLORATION',
    ),
    BadgeMeta(
      key: 'PENJELAJAH_KILAT',
      title: 'Penjelajah Kilat',
      description: 'Menuntaskan seluruh peti <= 50% durasi sesi.',
      mode: 'EXPLORATION',
    ),
    BadgeMeta(
      key: 'PENJELAJAH_TUNTAS',
      title: 'Penjelajah Tuntas',
      description: 'Menyelesaikan 100% peti dalam satu eksplorasi.',
      mode: 'EXPLORATION',
    ),
  ];

  static BadgeMeta? findBadge(String key) {
    for (final b in badgeCatalog) {
      if (b.key == key) return b;
    }
    return null;
  }
}
