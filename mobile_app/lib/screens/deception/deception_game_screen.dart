import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/avatar_swapper.dart';
import '../../core/theme.dart';
import '../../providers/auth_provider.dart';
import '../../providers/game_provider.dart';
import '../shared/ai_evaluation_modal.dart';

class DeceptionGameScreen extends StatefulWidget {
  const DeceptionGameScreen({super.key});

  @override
  State<DeceptionGameScreen> createState() => _DeceptionGameScreenState();
}

class _DeceptionGameScreenState extends State<DeceptionGameScreen> {
  final _decoyCtrl = TextEditingController();
  GameProvider? _gameProvider;
  bool _submittingDecoy = false;
  bool _submittingVote = false;
  String? _inlineError;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _gameProvider = context.read<GameProvider>();
  }

  @override
  void dispose() {
    _decoyCtrl.dispose();
    if (_gameProvider != null && _gameProvider!.phase != DeceptionPhase.idle) {
      _gameProvider!.resetState(disconnectSocket: true, notify: false);
    }
    super.dispose();
  }

  Future<bool> _confirmLeave(GameProvider game) async {
    if (game.phase == DeceptionPhase.finalPodium ||
        game.phase == DeceptionPhase.hostClosed ||
        game.phase == DeceptionPhase.idle) {
      game.resetState(disconnectSocket: true);
      return true;
    }

    final shouldLeave = await showDialog<bool>(
      context: context,
      builder: (ctx) {
        final p = ChronicaPalette.of(ctx);
        return AlertDialog(
          backgroundColor: p.card,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(20),
            side: BorderSide(color: p.border, width: 2.5),
          ),
          title: Text(
            'Keluar dari Permainan?',
            style: ChronicaTheme.pixelStyle(size: 18, color: p.textPrimary),
          ),
          content: Text(
            'Kamu akan keluar dari room permainan yang sedang berjalan.',
            style: TextStyle(color: p.textSecondary),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(false),
              child: const Text('Batal'),
            ),
            ChronicaButton(
              label: 'Keluar',
              backgroundColor: p.dangerBg,
              onPressed: () => Navigator.of(ctx).pop(true),
            ),
          ],
        );
      },
    );

    if (shouldLeave == true) {
      game.resetState(disconnectSocket: true);
      return true;
    }
    return false;
  }

  Future<void> _submitDecoy(GameProvider game) async {
    final text = _decoyCtrl.text.trim();
    if (text.isEmpty) {
      setState(() => _inlineError = 'Tulis jawaban palsumu terlebih dahulu.');
      return;
    }
    setState(() {
      _submittingDecoy = true;
      _inlineError = null;
    });
    try {
      await game.submitDecoy(text);
      if (!mounted) return;
      _decoyCtrl.clear();
    } catch (err) {
      if (!mounted) return;
      setState(() => _inlineError = err.toString());
    } finally {
      if (mounted) {
        setState(() => _submittingDecoy = false);
      }
    }
  }

  Future<void> _submitVote(GameProvider game, String optionId) async {
    setState(() {
      _submittingVote = true;
      _inlineError = null;
    });
    try {
      await game.submitVote(optionId);
      if (!mounted) return;
    } catch (err) {
      if (!mounted) return;
      setState(() => _inlineError = err.toString());
    } finally {
      if (mounted) {
        setState(() => _submittingVote = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final game = context.watch<GameProvider>();
    final auth = context.read<AuthProvider>();

    final p = ChronicaPalette.of(context);
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        final ok = await _confirmLeave(game);
        if (ok && context.mounted) {
          Navigator.of(context).pop();
        }
      },
      child: Scaffold(
        backgroundColor: p.bg,
        appBar: AppBar(
          backgroundColor: p.surface,
          shape: Border(
            bottom: BorderSide(color: p.border, width: 2),
          ),
          leading: IconButton(
            icon: Icon(Icons.arrow_back, color: p.textPrimary),
            onPressed: () async {
              final ok = await _confirmLeave(game);
              if (ok && context.mounted) {
                Navigator.of(context).pop();
              }
            },
          ),
          title: Row(
            children: [
              Text(
                game.pin.isNotEmpty ? 'PIN: ${game.pin}' : 'TIPU-TIPU',
                style: ChronicaTheme.pinMonoStyle(
                  size: 18,
                  color: p.textPrimary,
                  letterSpacing: 2.5,
                ),
              ),
              const SizedBox(width: 8),
              if (game.roundNumber > 0)
                ChronicaBadgePill(
                  text: 'Ronde ${game.roundNumber}/${game.totalRounds}',
                  backgroundColor: ChronicaColors.yellow,
                ),
            ],
          ),
          actions: [
            if (game.remainingSeconds > 0)
              Padding(
                padding: const EdgeInsets.only(right: 14),
                child: Center(
                  child: ChronicaBadgePill(
                    text: '${game.remainingSeconds} dtk',
                    backgroundColor: ChronicaColors.coralCta,
                    textColor: ChronicaColors.creamSoft,
                    useMono: true,
                  ),
                ),
              ),
          ],
        ),
        body: SafeArea(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(18),
            child: _buildPhaseView(context, game, auth),
          ),
        ),
      ),
    );
  }

  Widget _buildPhaseView(
    BuildContext context,
    GameProvider game,
    AuthProvider auth,
  ) {
    switch (game.phase) {
      case DeceptionPhase.lobby:
        return _buildLobby(game, auth);
      case DeceptionPhase.writing:
        return _buildWriting(game);
      case DeceptionPhase.voting:
        return _buildVoting(game);
      case DeceptionPhase.revealDecoy:
      case DeceptionPhase.revealAnswer:
        return _buildReveal(game);
      case DeceptionPhase.roundRecap:
        return _buildRecap(game);
      case DeceptionPhase.finalPodium:
        return _buildPodium(context, game, auth);
      case DeceptionPhase.hostClosed:
        return _buildClosed(context, game);
      case DeceptionPhase.idle:
        return const Center(
          child: CircularProgressIndicator(color: ChronicaColors.coral),
        );
    }
  }

  Widget _buildLobby(GameProvider game, AuthProvider auth) {
    final p = ChronicaPalette.of(context);
    final activeCount =
        game.lobbyPlayers.where((pl) => pl['isConnected'] != false).length;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ChronicaCard(
          color: p.card,
          child: Column(
            children: [
              Text(
                game.quizTitle,
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 16,
                  fontWeight: FontWeight.w700,
                  color: p.textSecondary,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                game.pin,
                style: ChronicaTheme.pinMonoStyle(
                  size: 40,
                  color: p.coralText,
                  letterSpacing: 8,
                ),
              ),
              const SizedBox(height: 12),
              ChronicaAvatar(
                primaryColor: game.primaryColor,
                secondaryColor: game.secondaryColor,
                size: 82,
              ),
              const SizedBox(height: 8),
              Text(
                game.nickname,
                style: ChronicaTheme.pixelStyle(size: 22, color: p.textPrimary),
              ),
              const SizedBox(height: 12),
              ChronicaBadgePill(
                text: '$activeCount Pemain di Lobby • Menunggu Guru Mulai...',
                backgroundColor: ChronicaColors.yellow,
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        ChronicaCard(
          color: p.card,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'GANTI WARNA REAL-TIME',
                style: ChronicaTheme.pixelStyle(size: 15, color: p.textPrimary),
              ),
              const SizedBox(height: 10),
              DualColorPickerWidget(
                primaryColor: game.primaryColor,
                secondaryColor: game.secondaryColor,
                onChanged: (primaryHex, secondaryHex) async {
                  auth.updateColorPalette(primaryHex, secondaryHex).catchError((_) {});
                  try {
                    await game.updateLobbyColor(primaryHex, secondaryHex);
                  } catch (_) {}
                },
              ),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildWriting(GameProvider game) {
    final p = ChronicaPalette.of(context);
    if (game.hasSubmittedDecoy) {
      return ChronicaCard(
        color: p.card,
        child: Column(
          children: [
            Icon(
              Icons.check_circle,
              size: 48,
              color: p.mintText,
            ),
            const SizedBox(height: 10),
            Text(
              'JAWABAN PALSU TERKIRIM!',
              style: ChronicaTheme.pixelStyle(size: 20, color: p.textPrimary),
            ),
            const SizedBox(height: 6),
            Text(
              '${game.submittedCount}/${game.totalPlayers} Pemain Siap',
              style: TextStyle(
                fontWeight: FontWeight.w700,
                color: p.textSecondary,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Menunggu siswa lain selesai menulis kebohongan meyakinkan...',
              textAlign: TextAlign.center,
              style: TextStyle(color: p.textSecondary),
            ),
          ],
        ),
      );
    }

    return ChronicaCard(
      color: p.card,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Align(
            alignment: Alignment.centerLeft,
            child: ChronicaBadgePill(
              text: 'FASE 1 • TULIS JAWABAN PALSU',
              backgroundColor: ChronicaColors.yellow,
            ),
          ),
          const SizedBox(height: 10),
          Text(
            game.questionText,
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.w700,
              color: p.textPrimary,
            ),
          ),
          if (_inlineError != null) ...[
            const SizedBox(height: 10),
            Text(
              _inlineError!,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w700,
                color: p.dangerText,
              ),
            ),
          ],
          const SizedBox(height: 14),
          TextField(
            controller: _decoyCtrl,
            maxLength: 80,
            maxLines: 2,
            decoration: const InputDecoration(
              labelText: 'Ketik Jawaban Pengecoh (maks. 80 huruf)',
              hintText: 'Buat jawaban yang terdengar seperti jawaban asli...',
            ),
          ),
          const SizedBox(height: 12),
          ChronicaButton(
            label: 'Kirim Jawaban Palsu →',
            loading: _submittingDecoy,
            onPressed: () => _submitDecoy(game),
          ),
        ],
      ),
    );
  }

  Widget _buildVoting(GameProvider game) {
    final p = ChronicaPalette.of(context);
    if (game.hasSubmittedVote) {
      return ChronicaCard(
        color: p.card,
        child: Column(
          children: [
            Icon(
              Icons.how_to_vote_rounded,
              size: 48,
              color: p.mintText,
            ),
            const SizedBox(height: 10),
            Text(
              'PILIHAN TERKIRIM!',
              style: ChronicaTheme.pixelStyle(size: 20, color: p.textPrimary),
            ),
            const SizedBox(height: 6),
            Text(
              '${game.submittedCount}/${game.totalPlayers} Pemain Memilih',
              style: TextStyle(
                fontWeight: FontWeight.w700,
                color: p.textSecondary,
              ),
            ),
            const SizedBox(height: 8),
            Text(
              'Tahan napas! Lihat hasil tebakan di layar proyektor...',
              textAlign: TextAlign.center,
              style: TextStyle(color: p.textSecondary),
            ),
          ],
        ),
      );
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ChronicaCard(
          color: p.card,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const ChronicaBadgePill(
                text: 'FASE 2 • CARI JAWABAN ASLI!',
                backgroundColor: ChronicaColors.yellow,
              ),
              const SizedBox(height: 8),
              Text(
                game.questionText,
                style: TextStyle(
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                  color: p.textPrimary,
                ),
              ),
            ],
          ),
        ),
        if (_inlineError != null) ...[
          const SizedBox(height: 10),
          Text(
            _inlineError!,
            style: TextStyle(
              fontWeight: FontWeight.w700,
              color: p.dangerText,
            ),
          ),
        ],
        const SizedBox(height: 12),
        ...game.votingOptions.map((opt) {
          final optId = opt['optionId']?.toString() ?? '';
          final label = opt['label']?.toString() ?? '?';
          final text = opt['text']?.toString() ?? '';
          final isOwn = opt['isOwnDecoy'] == true;

          return Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: InkWell(
              onTap: (isOwn || _submittingVote)
                  ? null
                  : () => _submitVote(game, optId),
              borderRadius: BorderRadius.circular(16),
              child: Opacity(
                opacity: isOwn ? 0.55 : 1.0,
                child: ChronicaCard(
                  color: isOwn ? p.cardMuted : p.card,
                  padding: const EdgeInsets.symmetric(
                    horizontal: 14,
                    vertical: 14,
                  ),
                  child: Row(
                    children: [
                      Container(
                        width: 34,
                        height: 34,
                        alignment: Alignment.center,
                        decoration: BoxDecoration(
                          color: isOwn
                              ? ChronicaColors.slate
                              : ChronicaColors.yellow,
                          borderRadius: BorderRadius.circular(10),
                          border: Border.all(
                            color: ChronicaColors.navy,
                            width: 2,
                          ),
                        ),
                        child: Text(
                          label,
                          style: ChronicaTheme.pixelStyle(
                            size: 16,
                            color: ChronicaColors.navy,
                          ),
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Text(
                          text,
                          style: TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w700,
                            color: p.textPrimary,
                          ),
                        ),
                      ),
                      if (isOwn)
                        ChronicaBadgePill(
                          text: 'KARANGANMU',
                          backgroundColor: p.cardMuted,
                          textColor: p.textPrimary,
                        ),
                    ],
                  ),
                ),
              ),
            ),
          );
        }),
      ],
    );
  }

  Widget _buildReveal(GameProvider game) {
    final p = ChronicaPalette.of(context);
    final data = game.revealData ?? const {};
    final isAnswer = game.phase == DeceptionPhase.revealAnswer;
    final personal = data['personalOutcome'] is Map
        ? Map<String, dynamic>.from(data['personalOutcome'] as Map)
        : const <String, dynamic>{};
    final status = personal['status']?.toString() ?? 'SUSPENSE';
    final msg = personal['message']?.toString() ??
        'Perhatikan layar proyektor di depan kelas...';
    final optionText = isAnswer
        ? (data['optionText']?.toString() ?? '')
        : (data['decoyText']?.toString() ?? '');
    final explanation = data['explanation']?.toString();

    Color badgeBg = ChronicaColors.yellow;
    Color badgeFg = ChronicaColors.navy;
    if (status == 'CORRECT' || status == 'FOOLED_OTHERS') {
      badgeBg = ChronicaColors.mintCta;
      badgeFg = ChronicaColors.creamSoft;
    } else if (status == 'FOOLED' || status == 'WRONG') {
      badgeBg = ChronicaColors.danger;
      badgeFg = ChronicaColors.creamSoft;
    }

    return ChronicaCard(
      color: p.card,
      child: Column(
        children: [
          ChronicaBadgePill(
            text: isAnswer ? 'JAWABAN ASLI' : 'PENGUNGKAPAN TIPUAN',
            backgroundColor: badgeBg,
            textColor: badgeFg,
          ),
          const SizedBox(height: 12),
          if (optionText.isNotEmpty)
            Text(
              '"$optionText"',
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 20,
                fontWeight: FontWeight.w700,
                color: p.textPrimary,
              ),
            ),
          const SizedBox(height: 12),
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: p.cardMuted,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: p.border, width: 2),
            ),
            child: Text(
              msg,
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 15,
                fontWeight: FontWeight.w700,
                color: p.textPrimary,
              ),
            ),
          ),
          if (explanation != null && explanation.isNotEmpty) ...[
            const SizedBox(height: 12),
            Text(
              explanation,
              textAlign: TextAlign.center,
              style: TextStyle(
                fontSize: 13.5,
                color: p.textSecondary,
              ),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildRecap(GameProvider game) {
    final p = ChronicaPalette.of(context);
    final data = game.recapData ?? const {};
    final personal = data['personalSummary'] is Map
        ? Map<String, dynamic>.from(data['personalSummary'] as Map)
        : const <String, dynamic>{};
    final rank = (personal['rank'] as num?)?.toInt() ?? 0;
    final totalScore = (personal['totalScore'] as num?)?.toInt() ?? 0;
    final roundPoints = (personal['roundTotalPoints'] as num?)?.toInt() ?? 0;

    return ChronicaCard(
      color: p.card,
      child: Column(
        children: [
          ChronicaBadgePill(
            text: 'REKAP RONDE ${data['roundNumber'] ?? game.roundNumber}',
            backgroundColor: ChronicaColors.yellow,
          ),
          const SizedBox(height: 12),
          ChronicaAvatar(
            primaryColor: game.primaryColor,
            secondaryColor: game.secondaryColor,
            size: 74,
          ),
          const SizedBox(height: 10),
          Text(
            '$totalScore PTS',
            style: ChronicaTheme.pixelStyle(
              size: 32,
              color: p.mintText,
            ),
          ),
          Text(
            'Peringkat #$rank • Ronde ini +$roundPoints poin',
            style: TextStyle(
              fontWeight: FontWeight.w700,
              color: p.textSecondary,
            ),
          ),
          const SizedBox(height: 10),
          Text(
            'Menunggu guru melanjutkan ke ronde berikutnya...',
            style: TextStyle(fontSize: 13, color: p.textSecondary),
          ),
        ],
      ),
    );
  }

  Widget _buildPodium(
    BuildContext context,
    GameProvider game,
    AuthProvider auth,
  ) {
    final p = ChronicaPalette.of(context);
    final data = game.podiumData ?? const {};
    final personal = data['personalFinal'] is Map
        ? Map<String, dynamic>.from(data['personalFinal'] as Map)
        : const <String, dynamic>{};
    final rank = (personal['rank'] as num?)?.toInt() ?? 0;
    final score = (personal['score'] as num?)?.toInt() ?? 0;
    final title = personal['title']?.toString();
    final sessionId = data['sessionId']?.toString();
    final sessionPlayerId = data['sessionPlayerId']?.toString();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        ChronicaCard(
          color: p.card,
          child: Column(
            children: [
              const ChronicaBadgePill(
                text: 'PODIUM AKHIR TIPU-TIPU',
                backgroundColor: ChronicaColors.yellow,
              ),
              const SizedBox(height: 12),
              ChronicaAvatar(
                primaryColor: game.primaryColor,
                secondaryColor: game.secondaryColor,
                size: 86,
              ),
              const SizedBox(height: 10),
              Text(
                'PERINGKAT #$rank',
                style: ChronicaTheme.pixelStyle(
                  size: 30,
                  color: p.coralText,
                ),
              ),
              Text(
                '$score Poin',
                style: ChronicaTheme.pixelStyle(
                  size: 24,
                  color: p.mintText,
                ),
              ),
              if (title != null && title.isNotEmpty) ...[
                const SizedBox(height: 8),
                ChronicaBadgePill(
                  text: 'Gelar: $title',
                  backgroundColor: ChronicaColors.coralCta,
                  textColor: ChronicaColors.creamSoft,
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 14),
        ChronicaButton(
          label: 'Lihat Evaluasi AI',
          backgroundColor: p.yellowBg,
          foregroundColor: p.yellowFg,
          icon: Icons.auto_awesome,
          onPressed: () {
            showAiEvaluationModal(
              context,
              quizTitle: game.quizTitle,
              sessionId: sessionId,
              sessionPlayerId: sessionPlayerId,
            );
          },
        ),
        const SizedBox(height: 10),
        ChronicaButton(
          label: 'Kembali ke Beranda',
          onPressed: () {
            game.resetState(disconnectSocket: true);
            Navigator.of(context).pop();
          },
        ),
      ],
    );
  }

  Widget _buildClosed(BuildContext context, GameProvider game) {
    final p = ChronicaPalette.of(context);
    return ChronicaCard(
      color: p.card,
      child: Column(
        children: [
          Icon(
            Icons.info_outline,
            size: 46,
            color: p.coralText,
          ),
          const SizedBox(height: 10),
          Text(
            game.closedMessage ?? 'Sesi berakhir.',
            textAlign: TextAlign.center,
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w700,
              color: p.textPrimary,
            ),
          ),
          const SizedBox(height: 16),
          ChronicaButton(
            label: 'Kembali ke Beranda',
            onPressed: () {
              game.resetState(disconnectSocket: true);
              Navigator.of(context).pop();
            },
          ),
        ],
      ),
    );
  }
}
