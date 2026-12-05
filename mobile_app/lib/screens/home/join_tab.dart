import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:provider/provider.dart';
import '../../core/avatar_swapper.dart';
import '../../core/theme.dart';
import '../../providers/auth_provider.dart';
import '../../providers/game_provider.dart';
import '../auth/login_screen.dart';
import '../deception/deception_game_screen.dart';
import '../exploration/explore_webview_screen.dart';
import 'qr_scanner_screen.dart';

class JoinTab extends StatefulWidget {
  const JoinTab({super.key});

  @override
  State<JoinTab> createState() => _JoinTabState();
}

class _JoinTabState extends State<JoinTab> {
  final _pinCtrl = TextEditingController();
  final _nameCtrl = TextEditingController();
  bool _joining = false;
  bool _startingSolo = false;
  int _soloTabIndex = 0; // 0 = Paket Soal Tersedia, 1 = Dari Catatan Sendiri (AI)
  String? _selectedSoloQuizId;
  String? _errorMsg;

  final _aiTitleCtrl = TextEditingController();
  final _aiNotesCtrl = TextEditingController();
  int _aiQuestionCount = 5;
  int _aiNotesLength = 0;

  @override
  void initState() {
    super.initState();
    final auth = context.read<AuthProvider>();
    _nameCtrl.text = auth.displayName;
  }

  @override
  void dispose() {
    _pinCtrl.dispose();
    _nameCtrl.dispose();
    _aiTitleCtrl.dispose();
    _aiNotesCtrl.dispose();
    super.dispose();
  }

  Future<void> _scanQr() async {
    final pin = await Navigator.of(context).push<String>(
      MaterialPageRoute<String>(builder: (_) => const QrScannerScreen()),
    );
    if (pin != null && pin.isNotEmpty && mounted) {
      final cleanPin = pin.trim().toUpperCase();
      setState(() {
        _pinCtrl.text = cleanPin;
        _errorMsg = null;
      });
    }
  }

  Future<void> _joinByPin() async {
    final pin = _pinCtrl.text.trim().toUpperCase();
    final nickname = _nameCtrl.text.trim();

    if (!RegExp(r'^[A-Z0-9]{4}$').hasMatch(pin)) {
      setState(() => _errorMsg = 'Kode PIN harus berupa 4 huruf/angka.');
      return;
    }
    if (nickname.isEmpty || nickname.length > 24) {
      setState(() => _errorMsg = 'Nama panggilan wajib diisi (maks. 24 huruf).');
      return;
    }

    setState(() {
      _joining = true;
      _errorMsg = null;
    });

    final auth = context.read<AuthProvider>();
    final game = context.read<GameProvider>();
    if (!auth.isLoggedIn) {
      await auth.saveGuestNickname(nickname);
    }

    try {
      final info = await auth.api.getRoomInfo(pin);
      final mode = info['mode']?.toString().toUpperCase() ?? 'DECEPTION';
      final status = info['status']?.toString().toUpperCase() ?? 'LOBBY';
      final quizTitle = info['quizTitle']?.toString() ?? 'CHRONICA';
      if (!mounted) return;

      if (mode == 'EXPLORATION') {
        await Navigator.of(context).push<void>(
          MaterialPageRoute<void>(
            builder: (_) => ExploreWebviewScreen(
              pin: pin,
              nickname: nickname,
              quizTitle: quizTitle,
              isSolo: false,
            ),
          ),
        );
      } else {
        if (status != 'LOBBY') {
          setState(() {
            _errorMsg =
                'Lobby Tipu-Tipu dengan PIN $pin sudah dimulai atau ditutup.';
          });
          return;
        }
        await game.joinDeceptionRoom(
          serverUrl: auth.serverUrl,
          roomPin: pin,
          playerNickname: nickname,
          primaryHex: auth.primaryColor,
          secondaryHex: auth.secondaryColor,
          studentToken: auth.studentToken,
        );
        if (!mounted) return;
        await Navigator.of(context).push<void>(
          MaterialPageRoute<void>(
            builder: (_) => const DeceptionGameScreen(),
          ),
        );
        if (mounted && auth.isLoggedIn) {
          auth.refreshHistoryAndEvaluations().catchError((_) {});
          auth.refreshMe().catchError((_) {});
        }
      }
    } catch (err) {
      if (!mounted) return;
      final cleanMsg = err.toString().replaceFirst(RegExp(r'^Exception:\s*'), '');
      setState(() => _errorMsg = cleanMsg);
    } finally {
      if (mounted) {
        setState(() => _joining = false);
      }
    }
  }

  Future<void> _startSolo() async {
    final auth = context.read<AuthProvider>();
    final quizzes = auth.soloQuizzes;
    final targetQuizId =
        _selectedSoloQuizId ??
        (quizzes.isNotEmpty ? quizzes.first['id']?.toString() : null);

    if (targetQuizId == null || targetQuizId.isEmpty) {
      setState(() => _errorMsg = 'Belum ada paket soal Eksplorasi Mandiri.');
      return;
    }

    final nickname = _nameCtrl.text.trim().isNotEmpty
        ? _nameCtrl.text.trim()
        : (auth.displayName.isNotEmpty ? auth.displayName : 'Penjelajah');

    setState(() {
      _startingSolo = true;
      _errorMsg = null;
    });

    try {
      final soloData = await auth.api.startSoloExploration(
        quizId: targetQuizId,
        durationSec: 600,
      );
      if (!mounted) return;

      await Navigator.of(context).push<void>(
        MaterialPageRoute<void>(
          builder: (_) => ExploreWebviewScreen(
            pin: soloData['pin']?.toString() ?? '',
            nickname: nickname,
            quizTitle: soloData['quizTitle']?.toString() ?? 'Eksplorasi Solo',
            isSolo: true,
            quizId: soloData['quizId']?.toString() ?? targetQuizId,
            soloPayload: soloData,
          ),
        ),
      );
      if (mounted) {
        auth.refreshHistoryAndEvaluations().catchError((_) {});
        auth.refreshMe().catchError((_) {});
      }
    } catch (err) {
      if (!mounted) return;
      setState(
        () => _errorMsg =
            err.toString().replaceFirst(RegExp(r'^Exception:\s*'), ''),
      );
    } finally {
      if (mounted) {
        setState(() => _startingSolo = false);
      }
    }
  }

  Future<void> _startSoloFromNotes() async {
    final auth = context.read<AuthProvider>();
    final title = _aiTitleCtrl.text.trim();
    final notes = _aiNotesCtrl.text.trim();

    if (title.length < 3) {
      setState(() => _errorMsg = 'Judul topik catatan minimal 3 karakter.');
      return;
    }
    if (notes.length < 30) {
      setState(
        () => _errorMsg =
            'Tempel atau ketik catatan materi minimal 30 karakter agar AI dapat membuat soal yang akurat.',
      );
      return;
    }
    if (notes.length > 4000) {
      setState(() => _errorMsg = 'Catatan materi maksimal 4.000 karakter.');
      return;
    }

    final nickname = _nameCtrl.text.trim().isNotEmpty
        ? _nameCtrl.text.trim()
        : (auth.displayName.isNotEmpty ? auth.displayName : 'Penjelajah');

    setState(() {
      _startingSolo = true;
      _errorMsg = null;
    });

    try {
      final soloData = await auth.api.createSoloAiQuiz(
        title: title,
        notes: notes,
        count: _aiQuestionCount.clamp(3, 10),
        durationSec: 600,
      );
      if (!mounted) return;

      await Navigator.of(context).push<void>(
        MaterialPageRoute<void>(
          builder: (_) => ExploreWebviewScreen(
            pin: soloData['pin']?.toString() ?? '',
            nickname: nickname,
            quizTitle: soloData['quizTitle']?.toString() ?? title,
            isSolo: true,
            quizId: soloData['quizId']?.toString(),
            soloPayload: soloData,
          ),
        ),
      );
      if (mounted) {
        auth.refreshHistoryAndEvaluations().catchError((_) {});
        auth.refreshMe().catchError((_) {});
      }
    } catch (err) {
      if (!mounted) return;
      setState(
        () => _errorMsg =
            err.toString().replaceFirst(RegExp(r'^Exception:\s*'), ''),
      );
    } finally {
      if (mounted) {
        setState(() => _startingSolo = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final p = ChronicaPalette.of(context);
    final quizzes = auth.soloQuizzes;
    if (_selectedSoloQuizId == null && quizzes.isNotEmpty) {
      _selectedSoloQuizId = quizzes.first['id']?.toString();
    }

    return RefreshIndicator(
      color: p.coralButtonBg,
      onRefresh: () async {
        if (auth.isLoggedIn) {
          await auth.loadSoloQuizzes();
        }
      },
      child: ListView(
        padding: const EdgeInsets.fromLTRB(18, 18, 18, 28),
        children: [
          if (_errorMsg != null) ...[
            Container(
              padding: const EdgeInsets.all(12),
              margin: const EdgeInsets.only(bottom: 14),
              decoration: BoxDecoration(
                color: p.dangerBg.withValues(alpha: 0.14),
                borderRadius: BorderRadius.circular(14),
                border: Border.all(color: p.dangerBg, width: 2),
              ),
              child: Text(
                _errorMsg!,
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: p.dangerText,
                ),
              ),
            ),
          ],

          // 1. KARTU GABUNG ROOM VIA PIN / QR
          ChronicaCard(
            color: p.card,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Align(
                  alignment: Alignment.centerLeft,
                  child: ChronicaBadgePill(
                    text: 'DETEKSI OTOMATIS TIPU-TIPU / EKSPLORASI',
                    backgroundColor: ChronicaColors.yellow,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'GABUNG KE LOBBY KELAS',
                  style: ChronicaTheme.pixelStyle(size: 22, color: p.textPrimary),
                ),
                const SizedBox(height: 14),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: _pinCtrl,
                        textCapitalization: TextCapitalization.characters,
                        maxLength: 4,
                        inputFormatters: [
                          FilteringTextInputFormatter.allow(
                            RegExp(r'[a-zA-Z0-9]'),
                          ),
                          _UpperCaseTextFormatter(),
                        ],
                        style: ChronicaTheme.pinMonoStyle(
                          size: 26,
                          color: p.textPrimary,
                          letterSpacing: 6,
                        ),
                        decoration: const InputDecoration(
                          labelText: 'Kode PIN (4 Huruf)',
                          hintText: 'NQAM',
                          counterText: '',
                        ),
                      ),
                    ),
                    const SizedBox(width: 10),
                    ChronicaButton(
                      label: 'QR',
                      icon: Icons.qr_code_scanner,
                      backgroundColor: p.yellowBg,
                      foregroundColor: p.yellowFg,
                      onPressed: _scanQr,
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _nameCtrl,
                  maxLength: 24,
                  decoration: const InputDecoration(
                    labelText: 'Nama Panggilan di Layar Proyektor',
                    hintText: 'Contoh: Naufal',
                    counterText: '',
                    prefixIcon: Icon(Icons.person_outline),
                  ),
                ),
                const SizedBox(height: 14),
                ChronicaButton(
                  label: 'Gabung Permainan →',
                  loading: _joining,
                  onPressed: _joinByPin,
                ),
              ],
            ),
          ),

          const SizedBox(height: 16),

          // 2. EDITOR KARAKTER DUAL-COLOR 8x8
          ChronicaCard(
            color: p.card,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: p.cardMuted,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(
                          color: p.border,
                          width: 2,
                        ),
                      ),
                      child: ChronicaAvatar(
                        primaryColor: auth.primaryColor,
                        secondaryColor: auth.secondaryColor,
                        size: 70,
                      ),
                    ),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'KUSTOMISASI KARAKTER',
                            style: ChronicaTheme.pixelStyle(
                              size: 16,
                              color: p.textPrimary,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Text(
                            auth.isLoggedIn
                                ? 'Pilihan warna otomatis tersimpan ke akun siswamu (64 kombinasi).'
                                : 'Pilih warna primer & sekunder favoritmu sebelum bermain.',
                            style: TextStyle(
                              fontSize: 12.5,
                              color: p.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 14),
                DualColorPickerWidget(
                  primaryColor: auth.primaryColor,
                  secondaryColor: auth.secondaryColor,
                  onChanged: (primaryHex, secondaryHex) {
                    auth.updateColorPalette(primaryHex, secondaryHex);
                  },
                ),
              ],
            ),
          ),

          const SizedBox(height: 16),

          // 3. KARTU MODE EKSPLORASI MANDIRI (SOLO)
          ChronicaCard(
            color: p.cardMuted,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Align(
                  alignment: Alignment.centerLeft,
                  child: ChronicaBadgePill(
                    text: 'EKSPLORASI MANDIRI (SOLO)',
                    backgroundColor: ChronicaColors.mintCta,
                    textColor: ChronicaColors.creamSoft,
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  'Berlatih Sendiri di Peta 2D',
                  style: TextStyle(
                    fontSize: 18,
                    fontWeight: FontWeight.w700,
                    color: p.textPrimary,
                  ),
                ),
                const SizedBox(height: 4),
                if (auth.isLoggedIn) ...[
                  Text(
                    'Pilih paket soal tersedia atau ubah catatan belajarmu menjadi soal latihan AI (maks. 10 soal).',
                    style: TextStyle(
                      fontSize: 12.5,
                      color: p.textSecondary,
                    ),
                  ),
                  const SizedBox(height: 12),
                  // 2 Pilihan Tab Rapi: Paket Tersedia | Dari Catatan (AI)
                  Container(
                    padding: const EdgeInsets.all(4),
                    decoration: BoxDecoration(
                      color: p.surface,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: p.border, width: 1.5),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: _SoloModeTabButton(
                            label: 'Paket Tersedia',
                            selected: _soloTabIndex == 0,
                            onTap: () => setState(() => _soloTabIndex = 0),
                          ),
                        ),
                        const SizedBox(width: 4),
                        Expanded(
                          child: _SoloModeTabButton(
                            label: 'Dari Catatan (AI)',
                            selected: _soloTabIndex == 1,
                            onTap: () => setState(() => _soloTabIndex = 1),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  if (_soloTabIndex == 0) ...[
                    if (auth.loadingSolo)
                      Center(
                        child: Padding(
                          padding: const EdgeInsets.all(12),
                          child: CircularProgressIndicator(
                            color: p.coralButtonBg,
                          ),
                        ),
                      )
                    else if (quizzes.isEmpty)
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              'Belum ada paket soal solo. Tarik ke bawah untuk memuat ulang.',
                              style: TextStyle(
                                fontSize: 12.5,
                                color: p.textSecondary,
                              ),
                            ),
                          ),
                          TextButton(
                            onPressed: () => auth.loadSoloQuizzes(),
                            child: const Text('Muat'),
                          ),
                        ],
                      )
                    else ...[
                      DropdownButtonFormField<String>(
                        initialValue: _selectedSoloQuizId,
                        isExpanded: true,
                        decoration: const InputDecoration(
                          labelText: 'Pilih Paket Soal Eksplorasi',
                        ),
                        items: quizzes.map((q) {
                          final id = q['id']?.toString() ?? '';
                          final title = q['title']?.toString() ?? 'Paket Soal';
                          final cnt = (q['questionCount'] as num?)?.toInt() ?? 0;
                          return DropdownMenuItem<String>(
                            value: id,
                            child: Text(
                              '$title ($cnt soal)',
                              overflow: TextOverflow.ellipsis,
                            ),
                          );
                        }).toList(),
                        onChanged: (val) =>
                            setState(() => _selectedSoloQuizId = val),
                      ),
                      const SizedBox(height: 12),
                      ChronicaButton(
                        label: 'Mulai Eksplorasi Solo →',
                        backgroundColor: p.mintButtonBg,
                        foregroundColor: p.mintButtonFg,
                        loading: _startingSolo,
                        onPressed: _startSolo,
                      ),
                    ],
                  ] else ...[
                    TextField(
                      controller: _aiTitleCtrl,
                      maxLength: 100,
                      textInputAction: TextInputAction.next,
                      decoration: const InputDecoration(
                        labelText: 'Judul Topik Belajar',
                        hintText: 'Misal: Hukum Newton & Gerak',
                        counterText: '',
                        prefixIcon: Icon(Icons.auto_stories_outlined),
                      ),
                    ),
                    const SizedBox(height: 10),
                    TextField(
                      controller: _aiNotesCtrl,
                      minLines: 4,
                      maxLines: 7,
                      maxLength: 4000,
                      onChanged: (val) =>
                          setState(() => _aiNotesLength = val.length),
                      decoration: InputDecoration(
                        labelText: 'Tempel / Ketik Catatan Materi (min. 30 huruf)',
                        hintText:
                            'Tulis ringkasan materi, definisi, atau poin penting yang ingin diujikan...',
                        counterText: '$_aiNotesLength / 4000 karakter',
                        alignLabelWithHint: true,
                      ),
                    ),
                    const SizedBox(height: 10),
                    Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 10,
                      ),
                      decoration: BoxDecoration(
                        color: p.surface,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: p.border, width: 1.5),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                'Jumlah Soal Latihan',
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: p.textPrimary,
                                ),
                              ),
                              ChronicaBadgePill(
                                text: '$_aiQuestionCount Soal (Maks. 10)',
                                backgroundColor: p.yellowBg,
                                textColor: p.yellowFg,
                              ),
                            ],
                          ),
                          Slider(
                            value: _aiQuestionCount.toDouble(),
                            min: 3,
                            max: 10,
                            divisions: 7,
                            activeColor: p.mintButtonBg,
                            onChanged: (val) {
                              setState(() => _aiQuestionCount = val.round());
                            },
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 12),
                    ChronicaButton(
                      label: 'Buat Soal AI & Mulai Solo →',
                      icon: Icons.auto_awesome,
                      backgroundColor: p.mintButtonBg,
                      foregroundColor: p.mintButtonFg,
                      loading: _startingSolo,
                      onPressed: _startSoloFromNotes,
                    ),
                  ],
                ] else ...[
                  Text(
                    'Mode Eksplorasi Mandiri (Solo) & arsip Evaluasi Belajar AI khusus untuk akun siswa terdaftar. Yuk masuk atau daftar gratis!',
                    style: TextStyle(
                      fontSize: 13,
                      color: p.textSecondary,
                    ),
                  ),
                  const SizedBox(height: 12),
                  ChronicaButton(
                    label: 'Masuk / Daftar Akun Siswa',
                    backgroundColor: p.yellowBg,
                    foregroundColor: p.yellowFg,
                    icon: Icons.login,
                    onPressed: () {
                      Navigator.of(context).pushReplacement(
                        MaterialPageRoute<void>(
                          builder: (_) => const LoginScreen(),
                        ),
                      );
                    },
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SoloModeTabButton extends StatelessWidget {
  final String label;
  final bool selected;
  final VoidCallback onTap;

  const _SoloModeTabButton({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final p = ChronicaPalette.of(context);
    return Material(
      color: selected ? p.mintButtonBg : Colors.transparent,
      borderRadius: BorderRadius.circular(10),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(10),
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 9, horizontal: 8),
          child: Text(
            label,
            textAlign: TextAlign.center,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              fontSize: 12.5,
              fontWeight: FontWeight.w700,
              color: selected ? p.mintButtonFg : p.textSecondary,
            ),
          ),
        ),
      ),
    );
  }
}

class _UpperCaseTextFormatter extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(
    TextEditingValue oldValue,
    TextEditingValue newValue,
  ) {
    return TextEditingValue(
      text: newValue.text.toUpperCase(),
      selection: newValue.selection,
    );
  }
}
