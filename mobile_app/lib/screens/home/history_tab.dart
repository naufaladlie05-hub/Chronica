import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/theme.dart';
import '../../providers/auth_provider.dart';
import '../auth/login_screen.dart';
import '../shared/ai_evaluation_modal.dart';

class HistoryTab extends StatelessWidget {
  const HistoryTab({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final p = ChronicaPalette.of(context);

    if (!auth.isLoggedIn) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: ChronicaCard(
            color: p.card,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  Icons.history_edu,
                  size: 46,
                  color: p.coralText,
                ),
                const SizedBox(height: 12),
                Text(
                  'RIWAYAT & CATATAN AI',
                  style: ChronicaTheme.pixelStyle(size: 20, color: p.textPrimary),
                ),
                const SizedBox(height: 6),
                Text(
                  'Masuk dengan akun siswa untuk menyimpan riwayat seluruh permainan Tipu-Tipu, Eksplorasi 2D, dan Catatan Belajar AI pribadi.',
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontSize: 13,
                    color: p.textSecondary,
                  ),
                ),
                const SizedBox(height: 16),
                ChronicaButton(
                  label: 'Masuk Akun Siswa',
                  onPressed: () {
                    Navigator.of(context).pushReplacement(
                      MaterialPageRoute<void>(
                        builder: (_) => const LoginScreen(),
                      ),
                    );
                  },
                ),
              ],
            ),
          ),
        ),
      );
    }

    return DefaultTabController(
      length: 2,
      child: Column(
        children: [
          Container(
            color: p.surface,
            child: TabBar(
              labelColor: p.textPrimary,
              unselectedLabelColor: p.textSecondary,
              indicatorColor: ChronicaColors.coralCta,
              indicatorWeight: 3,
              labelStyle: ChronicaTheme.pixelStyle(size: 14),
              tabs: const [
                Tab(text: 'Riwayat Sesi'),
                Tab(text: 'Catatan Belajar AI'),
              ],
            ),
          ),
          Expanded(
            child: TabBarView(
              children: [
                _SessionsHistoryList(auth: auth),
                _SavedAiEvaluationsList(auth: auth),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _SessionsHistoryList extends StatelessWidget {
  final AuthProvider auth;

  const _SessionsHistoryList({required this.auth});

  Future<void> _confirmAndDelete(
    BuildContext context, {
    required String sessionPlayerId,
    required String quizTitle,
    required String pin,
  }) async {
    final p = ChronicaPalette.of(context);
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogCtx) => AlertDialog(
        backgroundColor: p.card,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(18),
          side: BorderSide(color: p.border, width: 2.5),
        ),
        title: Text(
          'Hapus Riwayat Sesi?',
          style: TextStyle(
            fontWeight: FontWeight.w800,
            color: p.textPrimary,
          ),
        ),
        content: Text(
          'Riwayat sesi "$quizTitle" (PIN $pin) akan dihapus dari daftar HP Anda. Data nilai di akun guru tetap aman.',
          style: TextStyle(fontSize: 13.5, color: p.textSecondary),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogCtx).pop(false),
            child: Text(
              'Batal',
              style: TextStyle(
                fontWeight: FontWeight.w700,
                color: p.textSecondary,
              ),
            ),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: p.dangerBg,
              foregroundColor: ChronicaColors.creamSoft,
            ),
            onPressed: () => Navigator.of(dialogCtx).pop(true),
            child: const Text(
              'Ya, Hapus',
              style: TextStyle(fontWeight: FontWeight.w700),
            ),
          ),
        ],
      ),
    );

    if (confirmed != true || !context.mounted) return;

    try {
      await auth.deleteHistoryItem(sessionPlayerId);
      if (!context.mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Riwayat "$quizTitle" berhasil dihapus.')),
      );
    } catch (err) {
      if (!context.mounted) return;
      final msg = err.toString().replaceFirst(RegExp(r'^Exception:\s*'), '');
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text('Gagal menghapus: $msg')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final p = ChronicaPalette.of(context);
    if (auth.loadingHistory && auth.history.isEmpty) {
      return Center(
        child: CircularProgressIndicator(color: p.coralButtonBg),
      );
    }

    return RefreshIndicator(
      color: p.coralButtonBg,
      onRefresh: () => auth.refreshHistoryAndEvaluations(),
      child: auth.history.isEmpty
          ? ListView(
              padding: const EdgeInsets.all(24),
              children: [
                ChronicaCard(
                  color: p.card,
                  child: Text(
                    'Belum ada riwayat sesi permainan. Gabung ke lobby kelas atau coba Mode Eksplorasi Solo di tab Gabung!',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: p.textSecondary),
                  ),
                ),
              ],
            )
          : ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: auth.history.length,
              separatorBuilder: (_, _) => const SizedBox(height: 12),
              itemBuilder: (context, index) {
                final item = auth.history[index];
                final mode = item['mode']?.toString() ?? 'DECEPTION';
                final isExplore = mode == 'EXPLORATION';
                final isSolo = item['isSolo'] == true;
                final quizTitle = item['quizTitle']?.toString() ?? 'Kuis';
                final pin = item['pin']?.toString() ?? '-';
                final score = (item['finalScore'] as num?)?.toInt() ?? 0;
                final rank = (item['finalRank'] as num?)?.toInt() ?? 0;
                final acc = (item['accuracyPercent'] as num?)?.toInt() ?? 0;
                final hasAi = item['hasAiEvaluation'] == true;
                final sessionId = item['sessionId']?.toString();
                final sessionPlayerId = item['sessionPlayerId']?.toString();
                final aiEval = item['aiEvaluation'] is Map
                    ? Map<String, dynamic>.from(item['aiEvaluation'] as Map)
                    : null;

                return ChronicaCard(
                  color: p.card,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          ChronicaBadgePill(
                            text: isExplore
                                ? (isSolo ? 'SOLO EKSPLORASI' : 'EKSPLORASI 2D')
                                : 'TIPU-TIPU',
                            backgroundColor: isExplore
                                ? ChronicaColors.mintCta
                                : ChronicaColors.coralCta,
                            textColor: ChronicaColors.creamSoft,
                          ),
                          ChronicaBadgePill(
                            text: 'PIN: $pin',
                            backgroundColor: ChronicaColors.yellow,
                            useMono: true,
                          ),
                          if (rank > 0)
                            ChronicaBadgePill(
                              text: 'PERINGKAT #$rank',
                              backgroundColor: p.cardMuted,
                              textColor: p.textPrimary,
                            ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      Text(
                        quizTitle,
                        style: TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w700,
                          color: p.textPrimary,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        'Skor: $score pts • Akurasi: $acc%',
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: p.textSecondary,
                        ),
                      ),
                      const SizedBox(height: 10),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          if (sessionPlayerId != null &&
                              sessionPlayerId.isNotEmpty)
                            IconButton(
                              tooltip: 'Hapus Riwayat',
                              onPressed: () => _confirmAndDelete(
                                context,
                                sessionPlayerId: sessionPlayerId,
                                quizTitle: quizTitle,
                                pin: pin,
                              ),
                              icon: Icon(
                                Icons.delete_outline,
                                color: p.dangerText,
                              ),
                            )
                          else
                            const SizedBox.shrink(),
                          ChronicaButton(
                            label: hasAi
                                ? 'Buka Catatan AI'
                                : 'Lihat Evaluasi AI',
                            backgroundColor: hasAi
                                ? p.mintButtonBg
                                : p.yellowBg,
                            foregroundColor: hasAi
                                ? p.mintButtonFg
                                : p.yellowFg,
                            icon: Icons.auto_awesome,
                            fontSize: 13,
                            onPressed: () {
                              showAiEvaluationModal(
                                context,
                                quizTitle: quizTitle,
                                sessionId: sessionId,
                                sessionPlayerId: sessionPlayerId,
                                preloadedEvaluation: aiEval,
                              );
                            },
                          ),
                        ],
                      ),
                    ],
                  ),
                );
              },
            ),
    );
  }
}

class _SavedAiEvaluationsList extends StatelessWidget {
  final AuthProvider auth;

  const _SavedAiEvaluationsList({required this.auth});

  @override
  Widget build(BuildContext context) {
    final p = ChronicaPalette.of(context);
    if (auth.loadingHistory && auth.evaluations.isEmpty) {
      return Center(
        child: CircularProgressIndicator(color: p.coralButtonBg),
      );
    }

    return RefreshIndicator(
      color: p.coralButtonBg,
      onRefresh: () => auth.refreshHistoryAndEvaluations(),
      child: auth.evaluations.isEmpty
          ? ListView(
              padding: const EdgeInsets.all(24),
              children: [
                ChronicaCard(
                  color: p.card,
                  child: Text(
                    'Belum ada Catatan Belajar AI tersimpan. Klik "Lihat Evaluasi AI" setelah bermain untuk menyimpannya di sini.',
                    textAlign: TextAlign.center,
                    style: TextStyle(color: p.textSecondary),
                  ),
                ),
              ],
            )
          : ListView.separated(
              padding: const EdgeInsets.all(16),
              itemCount: auth.evaluations.length,
              separatorBuilder: (_, _) => const SizedBox(height: 12),
              itemBuilder: (context, index) {
                final ev = auth.evaluations[index];
                final quizTitle = ev['quizTitle']?.toString() ?? 'Kuis';
                final result = ev['result'] is Map
                    ? Map<String, dynamic>.from(ev['result'] as Map)
                    : <String, dynamic>{};
                final summary =
                    result['ringkasan_performa']?.toString() ?? '-';

                return GestureDetector(
                  onTap: () {
                    showAiEvaluationModal(
                      context,
                      quizTitle: quizTitle,
                      preloadedEvaluation: result,
                    );
                  },
                  child: ChronicaCard(
                    color: p.card,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            ChronicaBadgePill(
                              text: ev['mode']?.toString() == 'EXPLORATION'
                                  ? 'EKSPLORASI 2D'
                                  : 'TIPU-TIPU',
                              backgroundColor: ChronicaColors.yellow,
                            ),
                            Text(
                              'PIN ${ev['pin'] ?? '-'}',
                              style: ChronicaTheme.pinMonoStyle(
                                size: 13,
                                color: p.textPrimary,
                                letterSpacing: 1.5,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          quizTitle,
                          style: TextStyle(
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                            color: p.textPrimary,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Text(
                          summary,
                          maxLines: 3,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 13,
                            color: p.textSecondary,
                          ),
                        ),
                        const SizedBox(height: 8),
                        Text(
                          'Ketuk untuk baca materi ringkas →',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: p.coralText,
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
    );
  }
}
