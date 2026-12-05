import 'dart:async';
import 'dart:convert';
import 'package:http/http.dart' as http;
import '../core/constants.dart';

class ApiException implements Exception {
  final String message;
  final int statusCode;

  ApiException(this.message, [this.statusCode = 0]);

  @override
  String toString() => message;
}

class ApiService {
  String baseUrl = ChronicaConstants.defaultServerUrl;
  String? token;

  String get normalizedBaseUrl {
    var clean = baseUrl.trim();
    while (clean.endsWith('/')) {
      clean = clean.substring(0, clean.length - 1);
    }
    return clean;
  }

  Map<String, String> _headers({bool includeJson = true}) {
    final map = <String, String>{};
    if (includeJson) {
      map['Content-Type'] = 'application/json';
    }
    if (token != null && token!.isNotEmpty) {
      map['Authorization'] = 'Bearer $token';
    }
    return map;
  }

  Future<Map<String, dynamic>> _request(
    String method,
    String path, {
    Map<String, dynamic>? body,
    Duration timeout = const Duration(seconds: 20),
  }) async {
    final uri = Uri.parse('$normalizedBaseUrl$path');
    late http.Response res;

    try {
      if (method == 'GET') {
        res = await http
            .get(uri, headers: _headers(includeJson: false))
            .timeout(timeout);
      } else if (method == 'POST') {
        res = await http
            .post(
              uri,
              headers: _headers(),
              body: jsonEncode(body ?? <String, dynamic>{}),
            )
            .timeout(timeout);
      } else if (method == 'PUT') {
        res = await http
            .put(
              uri,
              headers: _headers(),
              body: jsonEncode(body ?? <String, dynamic>{}),
            )
            .timeout(timeout);
      } else if (method == 'PATCH') {
        res = await http
            .patch(
              uri,
              headers: _headers(),
              body: jsonEncode(body ?? <String, dynamic>{}),
            )
            .timeout(timeout);
      } else if (method == 'DELETE') {
        res = await http
            .delete(uri, headers: _headers(includeJson: false))
            .timeout(timeout);
      } else {
        throw ApiException('Metode HTTP tidak didukung.');
      }
    } on TimeoutException {
      throw ApiException(
        'Waktu tunggu ke server habis. Pastikan koneksi internet Anda stabil lalu coba lagi.',
      );
    } catch (_) {
      throw ApiException(
        'Tidak dapat terhubung ke server CHRONICA. Periksa koneksi internet Anda lalu coba kembali.',
      );
    }

    Map<String, dynamic>? parsed;
    try {
      final raw = jsonDecode(res.body);
      if (raw is Map<String, dynamic>) parsed = raw;
    } catch (_) {
      parsed = null;
    }

    if (res.statusCode < 200 ||
        res.statusCode >= 300 ||
        parsed?['success'] != true) {
      final errMsg =
          parsed?['error']?.toString() ??
          'Permintaan gagal dengan status ${res.statusCode}.';
      throw ApiException(errMsg, res.statusCode);
    }

    final data = parsed?['data'];
    if (data is Map<String, dynamic>) return data;
    return <String, dynamic>{};
  }

  Future<Map<String, dynamic>> registerStudent({
    required String name,
    required String email,
    required String password,
    String? primaryColor,
    String? secondaryColor,
  }) {
    return _request(
      'POST',
      '/api/students/register',
      body: {
        'name': name.trim(),
        'email': email.trim(),
        'password': password,
        'primaryColor': ?primaryColor,
        'secondaryColor': ?secondaryColor,
      },
    );
  }

  Future<Map<String, dynamic>> loginStudent({
    required String email,
    required String password,
  }) {
    return _request(
      'POST',
      '/api/students/login',
      body: {'email': email.trim(), 'password': password},
    );
  }

  Future<Map<String, dynamic>> getStudentMe() {
    return _request('GET', '/api/students/me');
  }

  Future<Map<String, dynamic>> updateStudentProfile({
    String? name,
    String? email,
    String? primaryColor,
    String? secondaryColor,
    String? currentPassword,
    String? newPassword,
  }) {
    return _request(
      'PATCH',
      '/api/students/profile',
      body: {
        if (name != null && name.trim().isNotEmpty) 'name': name.trim(),
        if (email != null && email.trim().isNotEmpty) 'email': email.trim(),
        'primaryColor': ?primaryColor,
        'secondaryColor': ?secondaryColor,
        if (currentPassword != null && currentPassword.isNotEmpty)
          'currentPassword': currentPassword,
        if (newPassword != null && newPassword.isNotEmpty)
          'newPassword': newPassword,
      },
    );
  }

  Future<List<Map<String, dynamic>>> getStudentHistory() async {
    final data = await _request('GET', '/api/students/history');
    final list = data['history'];
    if (list is List) {
      return list.whereType<Map<String, dynamic>>().toList();
    }
    return [];
  }

  Future<Map<String, dynamic>> deleteStudentHistoryItem(
    String sessionPlayerId,
  ) {
    final safeId = Uri.encodeComponent(sessionPlayerId.trim());
    return _request('DELETE', '/api/students/history/$safeId');
  }

  Future<List<Map<String, dynamic>>> getStudentEvaluations() async {
    final data = await _request('GET', '/api/students/evaluations');
    final list = data['evaluations'];
    if (list is List) {
      return list.whereType<Map<String, dynamic>>().toList();
    }
    return [];
  }

  Future<List<Map<String, dynamic>>> listSoloQuizzes() async {
    final data = await _request('GET', '/api/students/solo/quizzes');
    final list = data['quizzes'];
    if (list is List) {
      return list.whereType<Map<String, dynamic>>().toList();
    }
    return [];
  }

  Future<Map<String, dynamic>> startSoloExploration({
    required String quizId,
    int durationSec = 600,
  }) {
    return _request(
      'POST',
      '/api/students/solo/start',
      body: {'quizId': quizId, 'durationSec': durationSec},
    );
  }

  Future<Map<String, dynamic>> completeSoloExploration({
    required String quizId,
    required String nickname,
    required int durationSec,
    int? finishTimeMs,
    required List<Map<String, dynamic>> attempts,
  }) {
    return _request(
      'POST',
      '/api/students/solo/complete',
      body: {
        'quizId': quizId,
        'nickname': nickname.trim(),
        'durationSec': durationSec,
        'finishTimeMs': ?finishTimeMs,
        'attempts': attempts,
      },
    );
  }

  Future<Map<String, dynamic>> createSoloAiQuiz({
    required String title,
    required String notes,
    required int count,
    int durationSec = 600,
  }) {
    return _request(
      'POST',
      '/api/students/solo-ai-quiz',
      timeout: const Duration(seconds: 45),
      body: {
        'title': title.trim(),
        'notes': notes.trim(),
        'count': count,
        'durationSec': durationSec,
      },
    );
  }

  Future<Map<String, dynamic>> getRoomInfo(String pin) {
    final cleanPin = Uri.encodeComponent(pin.trim().toUpperCase());
    return _request('GET', '/api/rooms/$cleanPin/info');
  }

  Future<Map<String, dynamic>> evaluateSession({
    required String sessionId,
    required String sessionPlayerId,
  }) {
    return _request(
      'POST',
      '/api/ai/evaluate-session',
      timeout: const Duration(seconds: 45),
      body: {
        'sessionId': sessionId,
        'sessionPlayerId': sessionPlayerId,
      },
    );
  }
}
