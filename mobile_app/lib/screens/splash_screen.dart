import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/avatar_swapper.dart';
import '../../core/theme.dart';
import '../../providers/auth_provider.dart';
import 'auth/login_screen.dart';
import 'home/home_shell.dart';

class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key});

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen> {
  bool _retrying = false;
  bool _waitingConnectionRetry = false;

  @override
  void initState() {
    super.initState();
    _boot();
  }

  Future<void> _boot() async {
    final auth = context.read<AuthProvider>();
    await auth.initialize();
    await Future<void>.delayed(const Duration(milliseconds: 550));
    if (!mounted) return;

    if (auth.hasStoredToken && auth.connectionError != null) {
      setState(() => _waitingConnectionRetry = true);
      return;
    }

    final Widget target =
        auth.isLoggedIn ? const HomeShell() : const LoginScreen();

    Navigator.of(context).pushReplacement(
      MaterialPageRoute<void>(builder: (_) => target),
    );
  }

  Future<void> _handleRetry() async {
    setState(() => _retrying = true);
    final auth = context.read<AuthProvider>();
    final ok = await auth.retryConnection();
    if (!mounted) return;
    setState(() => _retrying = false);

    if (ok && auth.isLoggedIn) {
      Navigator.of(context).pushReplacement(
        MaterialPageRoute<void>(builder: (_) => const HomeShell()),
      );
    } else if (!auth.hasStoredToken) {
      Navigator.of(context).pushReplacement(
        MaterialPageRoute<void>(builder: (_) => const LoginScreen()),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final p = ChronicaPalette.of(context);
    return Scaffold(
      backgroundColor: p.bg,
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ChronicaCard(
                color: p.card,
                padding: const EdgeInsets.all(20),
                child: ChronicaAvatar(
                  primaryColor: auth.primaryColor,
                  secondaryColor: auth.secondaryColor,
                  size: 88,
                ),
              ),
              const SizedBox(height: 20),
              Text(
                'CHRONICA',
                style: ChronicaTheme.pixelStyle(
                  size: 38,
                  color: p.textPrimary,
                  letterSpacing: 2,
                ),
              ),
              const SizedBox(height: 6),
              Text(
                'Belajar Lewat Tipu-Tipu & Eksplorasi 2D',
                style: TextStyle(
                  fontSize: 13.5,
                  fontWeight: FontWeight.w600,
                  color: p.textSecondary,
                ),
              ),
              const SizedBox(height: 24),
              if (_waitingConnectionRetry)
                ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 360),
                  child: ChronicaCard(
                    color: p.card,
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Row(
                          children: [
                            Icon(Icons.cloud_off_rounded, color: p.coralText),
                            const SizedBox(width: 8),
                            Expanded(
                              child: Text(
                                'Gagal terhubung ke server',
                                style: TextStyle(
                                  fontWeight: FontWeight.w800,
                                  color: p.textPrimary,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 8),
                        Text(
                          auth.connectionError ??
                              'Sesi login Anda tetap aman. Coba hubungkan ulang jika server baru saja aktif.',
                          style: TextStyle(
                            fontSize: 12.5,
                            color: p.textSecondary,
                          ),
                        ),
                        const SizedBox(height: 14),
                        ChronicaButton(
                          label: _retrying ? 'Menghubungkan...' : 'Coba Lagi',
                          icon: Icons.refresh,
                          onPressed: _retrying ? null : _handleRetry,
                        ),
                        if (auth.isLoggedIn) ...[
                          const SizedBox(height: 8),
                          ChronicaButton(
                            label: 'Masuk ke Beranda',
                            backgroundColor: p.cardMuted,
                            foregroundColor: p.textPrimary,
                            onPressed: () {
                              Navigator.of(context).pushReplacement(
                                MaterialPageRoute<void>(
                                  builder: (_) => const HomeShell(),
                                ),
                              );
                            },
                          ),
                        ],
                      ],
                    ),
                  ),
                )
              else
                const SizedBox(
                  width: 28,
                  height: 28,
                  child: CircularProgressIndicator(
                    strokeWidth: 3,
                    color: ChronicaColors.coral,
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}
