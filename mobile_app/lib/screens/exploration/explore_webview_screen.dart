import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_inappwebview/flutter_inappwebview.dart';
import 'package:provider/provider.dart';
import '../../core/avatar_swapper.dart';
import '../../core/theme.dart';
import '../../providers/auth_provider.dart';
import '../shared/ai_evaluation_modal.dart';

class ExploreWebviewScreen extends StatefulWidget {
  final String pin;
  final String nickname;
  final String quizTitle;
  final bool isSolo;
  final String? quizId;
  final Map<String, dynamic>? soloPayload;

  const ExploreWebviewScreen({
    super.key,
    required this.pin,
    required this.nickname,
    required this.quizTitle,
    required this.isSolo,
    this.quizId,
    this.soloPayload,
  });

  @override
  State<ExploreWebviewScreen> createState() => _ExploreWebviewScreenState();
}

class _ExploreWebviewScreenState extends State<ExploreWebviewScreen> {
  InAppLocalhostServer? _localhostServer;
  int _port = 8089;
  bool _serverReady = false;
  bool _unityInjected = false;
  bool _savingSoloResult = false;
  late bool _waitingInLobby;
  String? _serverError;
  Map<String, dynamic>? _finishedSummary;

  @override
  void initState() {
    super.initState();
    _waitingInLobby = !widget.isSolo;
    _enterLandscapeMode();
    _startLocalhost();
  }

  @override
  void dispose() {
    _restorePortraitMode();
    _stopLocalhost();
    super.dispose();
  }

  Future<void> _enterLandscapeMode() async {
    await SystemChrome.setPreferredOrientations([
      DeviceOrientation.landscapeLeft,
      DeviceOrientation.landscapeRight,
    ]);
    await SystemChrome.setEnabledSystemUIMode(SystemUiMode.immersiveSticky);
  }

  Future<void> _restorePortraitMode() async {
    await SystemChrome.setPreferredOrientations([
      DeviceOrientation.portraitUp,
    ]);
    await SystemChrome.setEnabledSystemUIMode(SystemUiMode.edgeToEdge);
  }

  Future<void> _startLocalhost() async {
    for (int candidate = 8089; candidate <= 8096; candidate++) {
      final server = InAppLocalhostServer(
        documentRoot: 'assets/unity_webgl',
        port: candidate,
      );
      try {
        await server.start();
        if (!mounted) {
          await server.close();
          return;
        }
        setState(() {
          _localhostServer = server;
          _port = candidate;
          _serverReady = true;
          _serverError = null;
        });
        return;
      } catch (_) {
        try {
          await server.close();
        } catch (_) {}
      }
    }

    if (mounted) {
      setState(() {
        _serverError =
            'Gagal menyalakan server lokal WebGL di perangkat. Tutup aplikasi lain lalu coba kembali.';
      });
    }
  }

  Future<void> _stopLocalhost() async {
    final server = _localhostServer;
    _localhostServer = null;
    if (server != null && server.isRunning()) {
      try {
        await server.close();
      } catch (_) {}
    }
  }

  Future<void> _injectSessionPayload(InAppWebViewController controller) async {
    if (_unityInjected || !mounted) return;
    _unityInjected = true;

    final auth = context.read<AuthProvider>();
    final payload = <String, dynamic>{
      'role': 'PLAYER',
      'serverUrl': auth.serverUrl,
      'pin': widget.pin,
      'nickname': widget.nickname,
      'primaryColor': auth.primaryColor,
      'secondaryColor': auth.secondaryColor,
      'studentToken': auth.studentToken ?? '',
      'isSolo': widget.isSolo,
      'quizId': widget.quizId ?? '',
      if (widget.isSolo && widget.soloPayload != null) ...{
        'durationSec': widget.soloPayload!['durationSec'] ?? 600,
        'chests': widget.soloPayload!['chests'] ?? const <dynamic>[],
      },
    };

    final encoded = jsonEncode(payload);
    await controller.evaluateJavascript(
      source: 'window.initChronicaExplore && window.initChronicaExplore($encoded);',
    );
  }

  void _handleExploreStateChanged(dynamic rawArgs) {
    Map<String, dynamic> info = <String, dynamic>{};
    if (rawArgs is List && rawArgs.isNotEmpty && rawArgs.first is Map) {
      info = Map<String, dynamic>.from(rawArgs.first as Map);
    } else if (rawArgs is Map) {
      info = Map<String, dynamic>.from(rawArgs);
    }

    final stateName = info['state']?.toString().toUpperCase() ?? '';
    if (!mounted) return;

    if (stateName == 'WAITING_LOBBY') {
      setState(() {
        _waitingInLobby = true;
        _serverError = null;
      });
    } else if (stateName == 'PLAYING') {
      setState(() {
        _waitingInLobby = false;
        _serverError = null;
      });
    } else if (stateName == 'ERROR') {
      setState(() {
        _waitingInLobby = false;
        _serverError = info['message']?.toString() ??
            'Gagal bergabung ke sesi eksplorasi.';
      });
    }
  }

  Future<bool> _confirmExit() async {
    if (_finishedSummary != null || _waitingInLobby || _serverError != null) {
      await _stopLocalhost();
      await _restorePortraitMode();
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
            'Keluar Mode Eksplorasi?',
            style: ChronicaTheme.pixelStyle(size: 18, color: p.textPrimary),
          ),
          content: Text(
            'Jika keluar sekarang, progres peti pada sesi eksplorasi ini akan berhenti.',
            style: TextStyle(color: p.textSecondary),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(ctx).pop(false),
              child: const Text('Lanjut Bermain'),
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
      await _stopLocalhost();
      await _restorePortraitMode();
      return true;
    }
    return false;
  }

  Future<void> _handleExploreFinished(dynamic rawArgs) async {
    Map<String, dynamic> summary = <String, dynamic>{};
    if (rawArgs is List && rawArgs.isNotEmpty && rawArgs.first is Map) {
      summary = Map<String, dynamic>.from(rawArgs.first as Map);
    } else if (rawArgs is Map) {
      summary = Map<String, dynamic>.from(rawArgs);
    }

    await _stopLocalhost();
    if (!mounted) return;

    final auth = context.read<AuthProvider>();

    if (summary['exitedEarly'] == true && summary['personalFinal'] == null) {
      await _restorePortraitMode();
      if (mounted) {
        Navigator.of(context).pop();
      }
      return;
    }

    if (widget.isSolo && summary['localSoloComplete'] == true && auth.isLoggedIn) {
      setState(() => _savingSoloResult = true);
      try {
        final attemptsRaw = summary['attempts'];
        final attemptsList = attemptsRaw is List
            ? attemptsRaw
                .whereType<Map>()
                .map((e) => Map<String, dynamic>.from(e))
                .toList()
            : <Map<String, dynamic>>[];

        final saved = await auth.api.completeSoloExploration(
          quizId: summary['quizId']?.toString() ?? widget.quizId ?? '',
          nickname: summary['nickname']?.toString() ?? widget.nickname,
          durationSec: (summary['durationSec'] as num?)?.toInt() ?? 600,
          finishTimeMs: (summary['finishTimeMs'] as num?)?.toInt(),
          attempts: attemptsList,
        );

        summary = {
          ...summary,
          'sessionId': saved['sessionId'],
          'sessionPlayerId': saved['sessionPlayerId'],
          if (saved['personalFinal'] is Map)
            'personalFinal': saved['personalFinal'],
          if (saved['totalQuestions'] != null)
            'totalQuestions': saved['totalQuestions'],
        };
      } catch (_) {
        summary = {
          ...summary,
          'saveWarning':
              'Skor latihan selesai, namun riwayat gagal disinkronkan ke server.',
        };
      }
    }

    if (auth.isLoggedIn) {
      auth.refreshMe().catchError((_) {});
      auth.refreshHistoryAndEvaluations().catchError((_) {});
    }

    if (mounted) {
      setState(() {
        _savingSoloResult = false;
        _waitingInLobby = false;
        _finishedSummary = summary;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) async {
        if (didPop) return;
        final ok = await _confirmExit();
        if (ok && context.mounted) {
          Navigator.of(context).pop();
        }
      },
      child: Scaffold(
        backgroundColor: ChronicaColors.navy,
        body: _savingSoloResult
            ? _buildLoadingView(message: 'MENYIMPAN HASIL EKSPLORASI...')
            : _finishedSummary != null
                ? _buildPodiumView(context, auth, _finishedSummary!)
                : _serverError != null
                    ? _buildErrorView()
                    : !_serverReady
                        ? _buildLoadingView()
                        : Stack(
                            fit: StackFit.expand,
                            children: [
                              ColoredBox(
                                color: ChronicaColors.navy,
                                child: SafeArea(
                                  left: true,
                                  top: true,
                                  right: true,
                                  bottom: true,
                                  child: InAppWebView(
                                    initialUrlRequest: URLRequest(
                                      url: WebUri('http://localhost:$_port/index.html'),
                                    ),
                                    initialSettings: InAppWebViewSettings(
                                      javaScriptEnabled: true,
                                      mediaPlaybackRequiresUserGesture: false,
                                      domStorageEnabled: true,
                                      allowFileAccess: false,
                                      transparentBackground: false,
                                      useHybridComposition: true,
                                    ),
                                    onWebViewCreated: (controller) {
                                      controller.addJavaScriptHandler(
                                        handlerName: 'onUnityReady',
                                        callback: (_) {
                                          _injectSessionPayload(controller);
                                          return <String, dynamic>{'ok': true};
                                        },
                                      );
                                      controller.addJavaScriptHandler(
                                        handlerName: 'onExploreStateChanged',
                                        callback: (args) {
                                          _handleExploreStateChanged(args);
                                          return <String, dynamic>{'ok': true};
                                        },
                                      );
                                      controller.addJavaScriptHandler(
                                        handlerName: 'onExploreFinished',
                                        callback: (args) {
                                          _handleExploreFinished(args);
                                          return <String, dynamic>{'ok': true};
                                        },
                                      );
                                    },
                                    onReceivedError: (controller, request, error) {
                                      if (request.isForMainFrame != false && mounted) {
                                        setState(() {
                                          _waitingInLobby = false;
                                          _serverError =
                                              'Gagal memuat peta 2D (${error.description}).';
                                        });
                                      }
                                    },
                                    onRenderProcessGone: (controller, detail) {
                                      if (mounted) {
                                        setState(() {
                                          _waitingInLobby = false;
                                          _serverError =
                                              'Tampilan WebGL terhenti oleh sistem perangkat. Silakan coba masuk kembali.';
                                        });
                                      }
                                    },
                                  ),
                                ),
                              ),
                              if (_waitingInLobby)
                                _buildWaitingLobbyOverlay(context, auth),
                            ],
                          ),
      ),
    );
  }

  Widget _buildWaitingLobbyOverlay(BuildContext context, AuthProvider auth) {
    final p = ChronicaPalette.of(context);
    return Container(
      color: p.bg,
      padding: const EdgeInsets.symmetric(horizontal: 28, vertical: 18),
      child: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 680),
            child: ChronicaCard(
              color: p.card,
              padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 20),
              child: Row(
                children: [
                  Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Container(
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: p.cardMuted,
                          borderRadius: BorderRadius.circular(16),
                          border: Border.all(
                            color: p.border,
                            width: 2,
                          ),
                        ),
                        child: ChronicaAvatar(
                          primaryColor: auth.primaryColor,
                          secondaryColor: auth.secondaryColor,
                          size: 86,
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        widget.nickname,
                        style: ChronicaTheme.pixelStyle(
                          size: 18,
                          color: p.textPrimary,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(width: 24),
                  Expanded(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            ChronicaBadgePill(
                              text: 'PIN: ${widget.pin}',
                              backgroundColor: ChronicaColors.yellow,
                              useMono: true,
                            ),
                            const SizedBox(width: 8),
                            const ChronicaBadgePill(
                              text: 'LOBBY EKSPLORASI 2D',
                              backgroundColor: ChronicaColors.mintCta,
                              textColor: ChronicaColors.creamSoft,
                            ),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Text(
                          widget.quizTitle,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: TextStyle(
                            fontSize: 18,
                            fontWeight: FontWeight.w700,
                            color: p.textPrimary,
                          ),
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            SizedBox(
                              width: 18,
                              height: 18,
                              child: CircularProgressIndicator(
                                strokeWidth: 2.5,
                                color: p.coralButtonBg,
                              ),
                            ),
                            const SizedBox(width: 10),
                            Expanded(
                              child: Text(
                                'Menunggu guru memulai eksplorasi...',
                                style: TextStyle(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w700,
                                  color: p.textSecondary,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 14),
                        Align(
                          alignment: Alignment.centerLeft,
                          child: ChronicaButton(
                            label: 'Keluar Lobby',
                            backgroundColor: p.cardMuted,
                            foregroundColor: p.textPrimary,
                            fontSize: 13,
                            onPressed: () async {
                              await _stopLocalhost();
                              await _restorePortraitMode();
                              if (context.mounted) {
                                Navigator.of(context).pop();
                              }
                            },
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildLoadingView({String message = 'MENYIAPKAN PETA 2D...'}) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const CircularProgressIndicator(color: ChronicaColors.yellow),
          const SizedBox(height: 14),
          Text(
            message,
            style: ChronicaTheme.pixelStyle(
              size: 18,
              color: ChronicaColors.creamSoft,
            ),
          ),
        ],
      ),
    );
  }

  Widget _buildErrorView() {
    final p = ChronicaPalette.of(context);
    return Center(
      child: Padding(
        padding: const EdgeInsets.all(24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 460),
          child: ChronicaCard(
            color: p.card,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(
                  Icons.error_outline,
                  color: p.dangerText,
                  size: 42,
                ),
                const SizedBox(height: 10),
                Text(
                  _serverError ?? 'Gagal membuka Mode Eksplorasi.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: p.textPrimary),
                ),
                const SizedBox(height: 14),
                ChronicaButton(
                  label: 'Kembali',
                  onPressed: () async {
                    await _stopLocalhost();
                    await _restorePortraitMode();
                    if (mounted) Navigator.of(context).pop();
                  },
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildPodiumView(
    BuildContext context,
    AuthProvider auth,
    Map<String, dynamic> summary,
  ) {
    final p = ChronicaPalette.of(context);
    final personal = summary['personalFinal'] is Map
        ? Map<String, dynamic>.from(summary['personalFinal'] as Map)
        : const <String, dynamic>{};
    final rank = (personal['rank'] as num?)?.toInt() ?? 1;
    final score = (personal['score'] as num?)?.toInt() ?? 0;
    final correctCount = (personal['correctCount'] as num?)?.toInt() ?? 0;
    final totalQuestions =
        (personal['totalQuestions'] as num?)?.toInt() ??
        (summary['totalQuestions'] as num?)?.toInt() ??
        0;
    final awardTitle = personal['awardTitle']?.toString();
    final sessionId = summary['sessionId']?.toString();
    final sessionPlayerId = summary['sessionPlayerId']?.toString();
    final saveWarning = summary['saveWarning']?.toString();
    final closedMsg = summary['endedByHost'] == true
        ? (summary['message']?.toString() ?? 'Sesi ditutup oleh guru.')
        : null;

    return Container(
      color: p.bg,
      width: double.infinity,
      child: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 680),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  ChronicaCard(
                    color: p.card,
                    child: Column(
                      children: [
                        ChronicaBadgePill(
                          text: widget.isSolo
                              ? 'SELESAI • EKSPLORASI SOLO'
                              : 'PODIUM AKHIR EKSPLORASI 2D',
                          backgroundColor: ChronicaColors.yellow,
                        ),
                        const SizedBox(height: 12),
                        ChronicaAvatar(
                          primaryColor: auth.primaryColor,
                          secondaryColor: auth.secondaryColor,
                          size: 76,
                        ),
                        const SizedBox(height: 10),
                        if (closedMsg != null && personal.isEmpty)
                          Text(
                            closedMsg,
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w700,
                              color: p.textPrimary,
                            ),
                          )
                        else ...[
                          if (!widget.isSolo)
                            Text(
                              'PERINGKAT #$rank',
                              style: ChronicaTheme.pixelStyle(
                                size: 28,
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
                          const SizedBox(height: 4),
                          Text(
                            'Benar $correctCount dari $totalQuestions soal',
                            style: TextStyle(
                              fontSize: 13.5,
                              fontWeight: FontWeight.w600,
                              color: p.textSecondary,
                            ),
                          ),
                          if (saveWarning != null && saveWarning.isNotEmpty) ...[
                            const SizedBox(height: 8),
                            Text(
                              saveWarning,
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                fontSize: 12,
                                color: p.dangerText,
                              ),
                            ),
                          ],
                          if (awardTitle != null && awardTitle.isNotEmpty) ...[
                            const SizedBox(height: 10),
                            ChronicaBadgePill(
                              text: 'Lencana: $awardTitle',
                              backgroundColor: ChronicaColors.coralCta,
                              textColor: ChronicaColors.creamSoft,
                            ),
                          ],
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  Row(
                    children: [
                      if (sessionId != null &&
                          sessionId.isNotEmpty &&
                          sessionPlayerId != null &&
                          sessionPlayerId.isNotEmpty) ...[
                        Expanded(
                          child: ChronicaButton(
                            label: 'Lihat Evaluasi AI',
                            backgroundColor: p.yellowBg,
                            foregroundColor: p.yellowFg,
                            icon: Icons.auto_awesome,
                            onPressed: () {
                              showAiEvaluationModal(
                                context,
                                quizTitle: widget.quizTitle,
                                sessionId: sessionId,
                                sessionPlayerId: sessionPlayerId,
                              );
                            },
                          ),
                        ),
                        const SizedBox(width: 12),
                      ],
                      Expanded(
                        child: ChronicaButton(
                          label: 'Kembali ke Beranda',
                          onPressed: () async {
                            await _stopLocalhost();
                            await _restorePortraitMode();
                            if (context.mounted) {
                              Navigator.of(context).pop();
                            }
                          },
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
