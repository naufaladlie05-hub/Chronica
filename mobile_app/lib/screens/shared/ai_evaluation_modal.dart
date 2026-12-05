import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/theme.dart';
import '../../providers/auth_provider.dart';

Future<void> showAiEvaluationModal(
  BuildContext context, {
  required String quizTitle,
  String? sessionId,
  String? sessionPlayerId,
  Map<String, dynamic>? preloadedEvaluation,
}) {
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (ctx) => DraggableScrollableSheet(
      initialChildSize: 0.78,
      minChildSize: 0.5,
      maxChildSize: 0.94,
      builder: (_, scrollController) => _AiEvaluationSheetContent(
        scrollController: scrollController,
        quizTitle: quizTitle,
        sessionId: sessionId,
        sessionPlayerId: sessionPlayerId,
        preloadedEvaluation: preloadedEvaluation,
      ),
    ),
  );
}

class _AiEvaluationSheetContent extends StatefulWidget {
  final ScrollController scrollController;
  final String quizTitle;
  final String? sessionId;
  final String? sessionPlayerId;
  final Map<String, dynamic>? preloadedEvaluation;

  const _AiEvaluationSheetContent({
    required this.scrollController,
    required this.quizTitle,
    this.sessionId,
    this.sessionPlayerId,
    this.preloadedEvaluation,
  });

  @override
  State<_AiEvaluationSheetContent> createState() =>
      _AiEvaluationSheetContentState();
}

class _AiEvaluationSheetContentState extends State<_AiEvaluationSheetContent> {
  Map<String, dynamic>? _evaluation;
  bool _cached = false;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    if (widget.preloadedEvaluation != null) {
      _evaluation = widget.preloadedEvaluation;
      _cached = true;
      _loading = false;
    } else {
      _fetchEvaluation();
    }
  }

  Future<void> _fetchEvaluation() async {
    if (widget.sessionId == null ||
        widget.sessionId!.isEmpty ||
        widget.sessionPlayerId == null ||
        widget.sessionPlayerId!.isEmpty) {
      setState(() {
        _loading = false;
        _error =
            'Data sesi belum tersimpan untuk evaluasi AI. Pastikan sesi selesai dan server terhubung.';
      });
      return;
    }

    setState(() {
      _loading = true;
      _error = null;
    });

    try {
      final auth = context.read<AuthProvider>();
      final res = await auth.api.evaluateSession(
        sessionId: widget.sessionId!,
        sessionPlayerId: widget.sessionPlayerId!,
      );
      if (!mounted) return;
      setState(() {
        _cached = res['cached'] == true;
        _evaluation = res['evaluation'] is Map
            ? Map<String, dynamic>.from(res['evaluation'] as Map)
            : null;
        _loading = false;
      });
      if (auth.isLoggedIn) {
        unawaitedRefresh(auth);
      }
    } catch (err) {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _error = err.toString();
      });
    }
  }

  void unawaitedRefresh(AuthProvider auth) {
    auth.refreshHistoryAndEvaluations().catchError((_) {});
  }

  @override
  Widget build(BuildContext context) {
    final p = ChronicaPalette.of(context);
    return Container(
      decoration: BoxDecoration(
        color: p.bg,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
        border: Border(
          top: BorderSide(color: p.border, width: 3),
          left: BorderSide(color: p.border, width: 3),
          right: BorderSide(color: p.border, width: 3),
        ),
      ),
      child: Column(
        children: [
          const SizedBox(height: 10),
          Container(
            width: 48,
            height: 5,
            decoration: BoxDecoration(
              color: p.textSecondary.withValues(alpha: 0.35),
              borderRadius: BorderRadius.circular(99),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(20, 14, 14, 10),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      ChronicaBadgePill(
                        text: _cached
                            ? 'ARSIP EVALUASI AI'
                            : 'EVALUASI PEMBELAJARAN AI',
                        backgroundColor: ChronicaColors.yellow,
                      ),
                      const SizedBox(height: 6),
                      Text(
                        widget.quizTitle,
                        style: TextStyle(
                          fontSize: 18,
                          fontWeight: FontWeight.w700,
                          color: p.textPrimary,
                        ),
                      ),
                    ],
                  ),
                ),
                IconButton(
                  onPressed: () => Navigator.of(context).pop(),
                  icon: Icon(Icons.close, color: p.textPrimary),
                ),
              ],
            ),
          ),
          Divider(color: p.border.withValues(alpha: 0.3), height: 1),
          Expanded(
            child: _loading
                ? Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          CircularProgressIndicator(color: p.coralButtonBg),
                          const SizedBox(height: 14),
                          Text(
                            'Menyusun evaluasi belajar personal...',
                            style: TextStyle(
                              fontWeight: FontWeight.w700,
                              color: p.textPrimary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  )
                : _error != null
                    ? Center(
                        child: Padding(
                          padding: const EdgeInsets.all(24),
                          child: ChronicaCard(
                            color: p.card,
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(
                                  Icons.warning_amber_rounded,
                                  color: p.coralText,
                                  size: 40,
                                ),
                                const SizedBox(height: 10),
                                Text(
                                  _error!,
                                  textAlign: TextAlign.center,
                                  style: TextStyle(
                                    color: p.textPrimary,
                                  ),
                                ),
                                const SizedBox(height: 14),
                                ChronicaButton(
                                  label: 'Coba Lagi',
                                  onPressed: _fetchEvaluation,
                                ),
                              ],
                            ),
                          ),
                        ),
                      )
                    : _buildBody(context),
          ),
        ],
      ),
    );
  }

  Widget _buildBody(BuildContext context) {
    final p = ChronicaPalette.of(context);
    final eval = _evaluation ?? const {};
    final summary = eval['ringkasan_performa']?.toString() ?? '-';
    final topics = (eval['topik_perlu_diperkuat'] as List?)
            ?.map((e) => e.toString())
            .toList() ??
        const <String>[];
    final briefMaterial = eval['materi_ringkas']?.toString() ?? '-';

    return ListView(
      controller: widget.scrollController,
      padding: const EdgeInsets.all(20),
      children: [
        ChronicaCard(
          color: p.card,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'RINGKASAN PERFORMA',
                style: ChronicaTheme.pixelStyle(
                  size: 14,
                  color: p.coralText,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                summary,
                style: TextStyle(
                  fontSize: 14.5,
                  height: 1.5,
                  color: p.textPrimary,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        ChronicaCard(
          color: p.aiWeakBg,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'TOPIK PERLU DIPERKUAT',
                style: ChronicaTheme.pixelStyle(
                  size: 14,
                  color: p.textPrimary,
                ),
              ),
              const SizedBox(height: 10),
              if (topics.isEmpty)
                Text(
                  'Pertahankan konsistensimu! Tidak ada topik lemah yang menonjol.',
                  style: TextStyle(fontSize: 14, color: p.textPrimary),
                )
              else
                ...topics.map(
                  (t) => Padding(
                    padding: const EdgeInsets.only(bottom: 6),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '• ',
                          style: TextStyle(
                            fontWeight: FontWeight.w900,
                            color: p.coralText,
                          ),
                        ),
                        Expanded(
                          child: Text(
                            t,
                            style: TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w600,
                              color: p.textPrimary,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
            ],
          ),
        ),
        const SizedBox(height: 14),
        ChronicaCard(
          color: p.cardMuted,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'MATERI RINGKAS PENGAYAAN',
                style: ChronicaTheme.pixelStyle(
                  size: 14,
                  color: p.mintText,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                briefMaterial,
                style: TextStyle(
                  fontSize: 14.5,
                  height: 1.55,
                  color: p.textPrimary,
                ),
              ),
            ],
          ),
        ),
      ],
    );
  }
}
