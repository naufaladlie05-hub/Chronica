import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../core/constants.dart';
import '../services/api_service.dart';

class AuthProvider extends ChangeNotifier {
  final FlutterSecureStorage _storage = const FlutterSecureStorage();
  final ApiService api = ApiService();

  bool initialized = false;
  bool isGuest = false;
  String? studentToken;
  Map<String, dynamic>? student;
  Map<String, dynamic> summary = const {};
  String? connectionError;

  String guestNickname = '';
  String primaryColor = ChronicaConstants.defaultPalettePrimary;
  String secondaryColor = ChronicaConstants.defaultPaletteSecondary;

  List<Map<String, dynamic>> history = [];
  List<Map<String, dynamic>> evaluations = [];
  List<Map<String, dynamic>> soloQuizzes = [];

  bool loadingHistory = false;
  bool loadingSolo = false;

  bool get isLoggedIn => studentToken != null && student != null;
  bool get hasStoredToken => studentToken != null && studentToken!.isNotEmpty;
  String get displayName =>
      student?['name']?.toString() ??
      (guestNickname.isNotEmpty ? guestNickname : '');

  String get serverUrl => api.normalizedBaseUrl;

  Future<void> _saveStudentCache() async {
    if (student == null) return;
    try {
      await _storage.write(
        key: ChronicaConstants.storageStudentCache,
        value: jsonEncode({'student': student, 'summary': summary}),
      );
    } catch (_) {}
  }

  Future<void> _loadStudentCache() async {
    try {
      final raw = await _storage.read(
        key: ChronicaConstants.storageStudentCache,
      );
      if (raw == null || raw.isEmpty) return;
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic>) {
        if (decoded['student'] is Map) {
          student = Map<String, dynamic>.from(decoded['student'] as Map);
          primaryColor =
              student?['primaryColor']?.toString() ?? primaryColor;
          secondaryColor =
              student?['secondaryColor']?.toString() ?? secondaryColor;
        }
        if (decoded['summary'] is Map) {
          summary = Map<String, dynamic>.from(decoded['summary'] as Map);
        }
      }
    } catch (_) {}
  }

  Future<void> initialize() async {
    api.baseUrl = ChronicaConstants.defaultServerUrl;
    connectionError = null;

    try {
      guestNickname =
          (await _storage.read(key: ChronicaConstants.storageGuestNickname)) ??
          '';
      primaryColor =
          (await _storage.read(key: ChronicaConstants.storageGuestPrimary)) ??
          ChronicaConstants.defaultPalettePrimary;
      secondaryColor =
          (await _storage.read(key: ChronicaConstants.storageGuestSecondary)) ??
          ChronicaConstants.defaultPaletteSecondary;

      final savedToken = await _storage.read(
        key: ChronicaConstants.storageStudentToken,
      );
      if (savedToken != null && savedToken.isNotEmpty) {
        studentToken = savedToken;
        api.token = savedToken;
        await _loadStudentCache();
        try {
          final data = await api.getStudentMe();
          student = Map<String, dynamic>.from(data['student'] as Map);
          summary = Map<String, dynamic>.from(
            (data['summary'] as Map?) ?? const {},
          );
          primaryColor =
              student?['primaryColor']?.toString() ??
              ChronicaConstants.defaultPalettePrimary;
          secondaryColor =
              student?['secondaryColor']?.toString() ??
              ChronicaConstants.defaultPaletteSecondary;
          isGuest = false;
          connectionError = null;
          await _saveStudentCache();
        } on ApiException catch (e) {
          if (e.statusCode == 401 || e.statusCode == 403) {
            await _clearTokenOnly();
            connectionError = null;
          } else {
            connectionError = e.message;
          }
        } catch (_) {
          connectionError =
              'Tidak dapat terhubung ke server CHRONICA. Server mungkin sedang aktif kembali (cold start).';
        }
      }
    } catch (_) {
      // Aman di lingkungan widget test tanpa secure storage
    }

    initialized = true;
    notifyListeners();
  }

  Future<bool> retryConnection() async {
    if (!hasStoredToken) return false;
    try {
      final data = await api.getStudentMe();
      student = Map<String, dynamic>.from(data['student'] as Map);
      summary = Map<String, dynamic>.from((data['summary'] as Map?) ?? const {});
      primaryColor = student?['primaryColor']?.toString() ?? primaryColor;
      secondaryColor =
          student?['secondaryColor']?.toString() ?? secondaryColor;
      isGuest = false;
      connectionError = null;
      await _saveStudentCache();
      notifyListeners();
      return true;
    } on ApiException catch (e) {
      if (e.statusCode == 401 || e.statusCode == 403) {
        await _clearTokenOnly();
        connectionError = null;
      } else {
        connectionError = e.message;
      }
      notifyListeners();
      return false;
    } catch (_) {
      connectionError =
          'Masih belum dapat terhubung ke server. Pastikan koneksi stabil lalu coba lagi.';
      notifyListeners();
      return false;
    }
  }

  Future<void> login({
    required String email,
    required String password,
  }) async {
    final data = await api.loginStudent(email: email, password: password);
    await _applyAuthenticatedPayload(data);
    await refreshMe();
  }

  Future<void> register({
    required String name,
    required String email,
    required String password,
  }) async {
    final data = await api.registerStudent(
      name: name,
      email: email,
      password: password,
      primaryColor: primaryColor,
      secondaryColor: secondaryColor,
    );
    await _applyAuthenticatedPayload(data);
    await refreshMe();
  }

  Future<void> updateFullProfile({
    required String name,
    required String email,
    String? currentPassword,
    String? newPassword,
  }) async {
    final res = await api.updateStudentProfile(
      name: name,
      email: email,
      currentPassword: currentPassword,
      newPassword: newPassword,
    );
    final stu = res['student'] as Map?;
    if (stu != null) {
      student = Map<String, dynamic>.from(stu);
    }
    final refreshedToken = res['token']?.toString();
    if (refreshedToken != null && refreshedToken.isNotEmpty) {
      studentToken = refreshedToken;
      api.token = refreshedToken;
      await _storage.write(
        key: ChronicaConstants.storageStudentToken,
        value: refreshedToken,
      );
    }
    await _saveStudentCache();
    notifyListeners();
  }

  void continueAsGuest() {
    isGuest = true;
    student = null;
    studentToken = null;
    api.token = null;
    notifyListeners();
  }

  Future<void> _applyAuthenticatedPayload(Map<String, dynamic> data) async {
    final token = data['token']?.toString();
    final stu = data['student'] as Map?;
    if (token == null || stu == null) {
      throw ApiException('Data login siswa tidak lengkap.');
    }

    studentToken = token;
    api.token = token;
    student = Map<String, dynamic>.from(stu);
    isGuest = false;
    primaryColor =
        student?['primaryColor']?.toString() ??
        ChronicaConstants.defaultPalettePrimary;
    secondaryColor =
        student?['secondaryColor']?.toString() ??
        ChronicaConstants.defaultPaletteSecondary;

    await _storage.write(
      key: ChronicaConstants.storageStudentToken,
      value: token,
    );
    connectionError = null;
    await _saveStudentCache();
    notifyListeners();
  }

  Future<void> refreshMe() async {
    if (!isLoggedIn) return;
    final data = await api.getStudentMe();
    student = Map<String, dynamic>.from(data['student'] as Map);
    summary = Map<String, dynamic>.from((data['summary'] as Map?) ?? const {});
    primaryColor =
        student?['primaryColor']?.toString() ?? primaryColor;
    secondaryColor =
        student?['secondaryColor']?.toString() ?? secondaryColor;
    connectionError = null;
    await _saveStudentCache();
    notifyListeners();
  }

  Future<void> updateColorPalette(String primary, String secondary) async {
    primaryColor = primary.toUpperCase();
    secondaryColor = secondary.toUpperCase();
    try {
      await _storage.write(
        key: ChronicaConstants.storageGuestPrimary,
        value: primaryColor,
      );
      await _storage.write(
        key: ChronicaConstants.storageGuestSecondary,
        value: secondaryColor,
      );
    } catch (_) {}
    notifyListeners();

    if (isLoggedIn) {
      try {
        final res = await api.updateStudentProfile(
          primaryColor: primaryColor,
          secondaryColor: secondaryColor,
        );
        if (res['student'] is Map) {
          student = Map<String, dynamic>.from(res['student'] as Map);
          notifyListeners();
        }
      } catch (_) {
        // Warna lokal tetap berubah meski koneksi sesaat gagal
      }
    }
  }

  Future<void> saveGuestNickname(String nickname) async {
    guestNickname = nickname.trim();
    try {
      await _storage.write(
        key: ChronicaConstants.storageGuestNickname,
        value: guestNickname,
      );
    } catch (_) {}
  }

  Future<void> refreshHistoryAndEvaluations() async {
    if (!isLoggedIn) return;
    loadingHistory = true;
    notifyListeners();
    try {
      final results = await Future.wait([
        api.getStudentHistory(),
        api.getStudentEvaluations(),
      ]);
      history = results[0];
      evaluations = results[1];
    } finally {
      loadingHistory = false;
      notifyListeners();
    }
  }

  Future<void> deleteHistoryItem(String sessionPlayerId) async {
    await api.deleteStudentHistoryItem(sessionPlayerId);
    history = history
        .where((item) => item['sessionPlayerId']?.toString() != sessionPlayerId)
        .toList();
    evaluations = evaluations
        .where((ev) => ev['sessionPlayerId']?.toString() != sessionPlayerId)
        .toList();
    notifyListeners();
    refreshMe().catchError((_) {});
  }

  Future<void> loadSoloQuizzes() async {
    if (!isLoggedIn) return;
    loadingSolo = true;
    notifyListeners();
    try {
      soloQuizzes = await api.listSoloQuizzes();
    } finally {
      loadingSolo = false;
      notifyListeners();
    }
  }

  Future<void> logout() async {
    await _clearTokenOnly();
    isGuest = false;
    history = [];
    evaluations = [];
    soloQuizzes = [];
    summary = const {};
    notifyListeners();
  }

  Future<void> _clearTokenOnly() async {
    studentToken = null;
    student = null;
    connectionError = null;
    api.token = null;
    try {
      await _storage.delete(key: ChronicaConstants.storageStudentToken);
      await _storage.delete(key: ChronicaConstants.storageStudentCache);
    } catch (_) {}
  }
}
