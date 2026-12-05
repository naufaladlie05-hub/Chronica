import 'dart:async';
import 'package:flutter/material.dart';
import '../core/constants.dart';
import '../services/socket_service.dart';

enum DeceptionPhase {
  idle,
  lobby,
  writing,
  voting,
  revealDecoy,
  revealAnswer,
  roundRecap,
  finalPodium,
  hostClosed,
}

class GameProvider extends ChangeNotifier {
  final SocketService _socket = SocketService();

  DeceptionPhase phase = DeceptionPhase.idle;
  String pin = '';
  String quizTitle = '';
  int roundNumber = 0;
  int totalRounds = 0;
  String playerId = '';
  String sessionToken = '';
  String nickname = '';
  String primaryColor = ChronicaConstants.defaultPalettePrimary;
  String secondaryColor = ChronicaConstants.defaultPaletteSecondary;

  List<Map<String, dynamic>> lobbyPlayers = [];
  String questionText = '';
  int submittedCount = 0;
  int totalPlayers = 0;
  bool hasSubmittedDecoy = false;
  bool hasSubmittedVote = false;
  String? chosenOptionId;
  List<Map<String, dynamic>> votingOptions = [];

  Map<String, dynamic>? revealData;
  Map<String, dynamic>? recapData;
  Map<String, dynamic>? podiumData;
  String? closedMessage;
  String? errorMessage;

  int? phaseEndsAtMs;
  int remainingSeconds = 0;
  Timer? _countdownTimer;

  Future<void> joinDeceptionRoom({
    required String serverUrl,
    required String roomPin,
    required String playerNickname,
    required String primaryHex,
    required String secondaryHex,
    String? studentToken,
  }) async {
    resetState(disconnectSocket: true);

    await _socket.connect(
      serverUrl,
      listeners: {
        'room:players_updated': _onPlayersUpdated,
        'room:player_color_updated': _onColorUpdated,
        'room:reset_to_lobby': _onResetToLobby,
        'room:host_closed': _onHostClosed,
        'game:phase_writing': _onPhaseWriting,
        'game:progress_updated': _onProgressUpdated,
        'game:phase_voting': _onPhaseVoting,
        'game:reveal_decoy': _onRevealDecoy,
        'game:reveal_answer': _onRevealAnswer,
        'game:round_recap': _onRoundRecap,
        'game:final_podium': _onFinalPodium,
      },
      onDisconnect: (_) {},
    );

    final Map<String, dynamic> data;
    try {
      data = await _socket.emitWithAck('client:join_room', {
        'pin': roomPin.trim().toUpperCase(),
        'nickname': playerNickname.trim(),
        'primaryColor': primaryHex,
        'secondaryColor': secondaryHex,
        if (studentToken != null && studentToken.isNotEmpty)
          'studentToken': studentToken,
      });
    } catch (_) {
      _socket.disconnect();
      rethrow;
    }

    pin = data['pin']?.toString() ?? roomPin.toUpperCase();
    quizTitle = data['quizTitle']?.toString() ?? 'CHRONICA Tipu-Tipu';
    totalRounds = (data['totalRounds'] as num?)?.toInt() ?? 0;
    playerId = data['playerId']?.toString() ?? '';
    sessionToken = data['sessionToken']?.toString() ?? '';
    nickname = data['nickname']?.toString() ?? playerNickname.trim();
    _applyPaletteId(data['colorPaletteId']?.toString());

    final snapshot = data['lobbySnapshot'] as Map?;
    if (snapshot?['players'] is List) {
      lobbyPlayers = (snapshot!['players'] as List)
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    }

    phase = DeceptionPhase.lobby;
    notifyListeners();
  }

  Future<void> updateLobbyColor(String primaryHex, String secondaryHex) async {
    primaryColor = primaryHex.toUpperCase();
    secondaryColor = secondaryHex.toUpperCase();
    notifyListeners();
    await _socket.emitWithAck('client:update_color', {
      'pin': pin,
      'primaryColor': primaryColor,
      'secondaryColor': secondaryColor,
    });
  }

  Future<void> submitDecoy(String text) async {
    errorMessage = null;
    final res = await _socket.emitWithAck('client:submit_decoy', {
      'pin': pin,
      'text': text.trim(),
    });
    hasSubmittedDecoy = true;
    final progress = res['progress'] as Map?;
    if (progress != null) {
      submittedCount = (progress['submittedCount'] as num?)?.toInt() ?? submittedCount;
      totalPlayers = (progress['totalPlayers'] as num?)?.toInt() ?? totalPlayers;
    }
    notifyListeners();
  }

  Future<void> submitVote(String optionId) async {
    errorMessage = null;
    final res = await _socket.emitWithAck('client:submit_vote', {
      'pin': pin,
      'optionId': optionId,
    });
    hasSubmittedVote = true;
    chosenOptionId = optionId;
    final progress = res['progress'] as Map?;
    if (progress != null) {
      submittedCount = (progress['submittedCount'] as num?)?.toInt() ?? submittedCount;
      totalPlayers = (progress['totalPlayers'] as num?)?.toInt() ?? totalPlayers;
    }
    notifyListeners();
  }

  void _onPlayersUpdated(dynamic raw) {
    if (raw is! Map) return;
    if (raw['players'] is List) {
      lobbyPlayers = (raw['players'] as List)
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    }
    notifyListeners();
  }

  void _onColorUpdated(dynamic raw) {
    if (raw is! Map) return;
    if (raw['playerId']?.toString() == playerId) {
      _applyPaletteId(raw['colorPaletteId']?.toString());
    }
    notifyListeners();
  }

  void _onResetToLobby(dynamic raw) {
    _stopCountdown();
    if (raw is Map) {
      quizTitle = raw['quizTitle']?.toString() ?? quizTitle;
      totalRounds = (raw['totalRounds'] as num?)?.toInt() ?? totalRounds;
      if (raw['players'] is List) {
        lobbyPlayers = (raw['players'] as List)
            .whereType<Map>()
            .map((e) => Map<String, dynamic>.from(e))
            .toList();
      }
    }
    hasSubmittedDecoy = false;
    hasSubmittedVote = false;
    chosenOptionId = null;
    revealData = null;
    recapData = null;
    podiumData = null;
    phase = DeceptionPhase.lobby;
    notifyListeners();
  }

  void _onHostClosed(dynamic raw) {
    _stopCountdown();
    closedMessage = (raw is Map ? raw['message']?.toString() : null) ??
        'Host telah menutup lobby permainan.';
    phase = DeceptionPhase.hostClosed;
    notifyListeners();
  }

  void _onPhaseWriting(dynamic raw) {
    if (raw is! Map) return;
    roundNumber = (raw['roundNumber'] as num?)?.toInt() ?? 1;
    totalRounds = (raw['totalRounds'] as num?)?.toInt() ?? totalRounds;
    questionText = raw['questionText']?.toString() ?? '';
    totalPlayers = (raw['totalPlayers'] as num?)?.toInt() ?? lobbyPlayers.length;
    submittedCount = 0;
    hasSubmittedDecoy = false;
    hasSubmittedVote = false;
    chosenOptionId = null;
    revealData = null;
    recapData = null;
    _startCountdown((raw['phaseEndsAt'] as num?)?.toInt());
    phase = DeceptionPhase.writing;
    notifyListeners();
  }

  void _onProgressUpdated(dynamic raw) {
    if (raw is! Map) return;
    submittedCount = (raw['submittedCount'] as num?)?.toInt() ?? submittedCount;
    totalPlayers = (raw['totalPlayers'] as num?)?.toInt() ?? totalPlayers;
    notifyListeners();
  }

  void _onPhaseVoting(dynamic raw) {
    if (raw is! Map) return;
    roundNumber = (raw['roundNumber'] as num?)?.toInt() ?? roundNumber;
    totalRounds = (raw['totalRounds'] as num?)?.toInt() ?? totalRounds;
    questionText = raw['questionText']?.toString() ?? questionText;
    totalPlayers = (raw['totalPlayers'] as num?)?.toInt() ?? totalPlayers;
    submittedCount = 0;
    hasSubmittedVote = false;
    chosenOptionId = null;
    if (raw['options'] is List) {
      votingOptions = (raw['options'] as List)
          .whereType<Map>()
          .map((e) => Map<String, dynamic>.from(e))
          .toList();
    } else {
      votingOptions = [];
    }
    _startCountdown((raw['phaseEndsAt'] as num?)?.toInt());
    phase = DeceptionPhase.voting;
    notifyListeners();
  }

  void _onRevealDecoy(dynamic raw) {
    _stopCountdown();
    if (raw is Map) {
      revealData = Map<String, dynamic>.from(raw);
    }
    phase = DeceptionPhase.revealDecoy;
    notifyListeners();
  }

  void _onRevealAnswer(dynamic raw) {
    _stopCountdown();
    if (raw is Map) {
      revealData = Map<String, dynamic>.from(raw);
    }
    phase = DeceptionPhase.revealAnswer;
    notifyListeners();
  }

  void _onRoundRecap(dynamic raw) {
    _stopCountdown();
    if (raw is Map) {
      recapData = Map<String, dynamic>.from(raw);
    }
    phase = DeceptionPhase.roundRecap;
    notifyListeners();
  }

  void _onFinalPodium(dynamic raw) {
    _stopCountdown();
    if (raw is Map) {
      podiumData = Map<String, dynamic>.from(raw);
    }
    phase = DeceptionPhase.finalPodium;
    notifyListeners();
  }

  void _applyPaletteId(String? paletteId) {
    if (paletteId == null || !paletteId.contains('|')) return;
    final parts = paletteId.split('|');
    if (parts.length == 2) {
      primaryColor = parts[0].trim().toUpperCase();
      secondaryColor = parts[1].trim().toUpperCase();
    }
  }

  void _startCountdown(int? endsAtMs) {
    _stopCountdown();
    phaseEndsAtMs = endsAtMs;
    if (endsAtMs == null || endsAtMs <= 0) {
      remainingSeconds = 0;
      return;
    }

    void sync() {
      final diffMs = endsAtMs - DateTime.now().millisecondsSinceEpoch;
      final secs = diffMs > 0 ? (diffMs / 1000).ceil() : 0;
      if (secs != remainingSeconds) {
        remainingSeconds = secs;
        notifyListeners();
      }
      if (secs <= 0) {
        _stopCountdown();
      }
    }

    sync();
    _countdownTimer = Timer.periodic(
      const Duration(milliseconds: 500),
      (_) => sync(),
    );
  }

  void _stopCountdown() {
    _countdownTimer?.cancel();
    _countdownTimer = null;
    phaseEndsAtMs = null;
    remainingSeconds = 0;
  }

  void resetState({bool disconnectSocket = true, bool notify = true}) {
    _stopCountdown();
    if (disconnectSocket) {
      _socket.disconnect();
    }
    phase = DeceptionPhase.idle;
    pin = '';
    quizTitle = '';
    roundNumber = 0;
    totalRounds = 0;
    playerId = '';
    sessionToken = '';
    lobbyPlayers = [];
    questionText = '';
    submittedCount = 0;
    totalPlayers = 0;
    hasSubmittedDecoy = false;
    hasSubmittedVote = false;
    chosenOptionId = null;
    votingOptions = [];
    revealData = null;
    recapData = null;
    podiumData = null;
    closedMessage = null;
    errorMessage = null;
    if (notify) {
      notifyListeners();
    }
  }

  @override
  void dispose() {
    _stopCountdown();
    _socket.disconnect();
    super.dispose();
  }
}
