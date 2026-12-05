import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../core/constants.dart';

class ThemeProvider extends ChangeNotifier {
  final FlutterSecureStorage _storage = const FlutterSecureStorage();
  ThemeMode _themeMode = ThemeMode.light;
  bool _initialized = false;

  ThemeMode get themeMode => _themeMode;
  bool get isDark => _themeMode == ThemeMode.dark;
  bool get initialized => _initialized;

  Future<void> initialize() async {
    try {
      final saved = await _storage.read(key: ChronicaConstants.storageThemeMode);
      _themeMode = saved == 'dark' ? ThemeMode.dark : ThemeMode.light;
    } catch (_) {
      _themeMode = ThemeMode.light;
    }
    _initialized = true;
    notifyListeners();
  }

  Future<void> setDarkMode(bool enabled) async {
    final next = enabled ? ThemeMode.dark : ThemeMode.light;
    if (_themeMode == next) return;
    _themeMode = next;
    notifyListeners();
    try {
      await _storage.write(
        key: ChronicaConstants.storageThemeMode,
        value: enabled ? 'dark' : 'light',
      );
    } catch (_) {
      // Abaikan jika secure storage gagal di lingkungan pengujian
    }
  }

  Future<void> toggle() => setDarkMode(!isDark);
}
