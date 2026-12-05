import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/avatar_swapper.dart';
import '../../core/theme.dart';
import '../../providers/auth_provider.dart';
import 'history_tab.dart';
import 'join_tab.dart';
import 'profile_tab.dart';

class HomeShell extends StatefulWidget {
  const HomeShell({super.key});

  @override
  State<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends State<HomeShell> {
  int _tabIndex = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final auth = context.read<AuthProvider>();
      if (auth.isLoggedIn) {
        auth.loadSoloQuizzes().catchError((_) {});
        auth.refreshHistoryAndEvaluations().catchError((_) {});
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final p = ChronicaPalette.of(context);

    final tabs = [
      const JoinTab(),
      const HistoryTab(),
      const ProfileTab(),
    ];

    return Scaffold(
      backgroundColor: p.bg,
      appBar: AppBar(
        backgroundColor: p.surface,
        shape: Border(
          bottom: BorderSide(color: p.border, width: 2),
        ),
        title: Row(
          children: [
            ChronicaAvatar(
              primaryColor: auth.primaryColor,
              secondaryColor: auth.secondaryColor,
              size: 32,
            ),
            const SizedBox(width: 10),
            Text(
              'CHRONICA',
              style: ChronicaTheme.pixelStyle(size: 22, color: p.textPrimary),
            ),
            const SizedBox(width: 8),
            ChronicaBadgePill(
              text: auth.isLoggedIn ? 'SISWA' : 'TAMU',
              backgroundColor:
                  auth.isLoggedIn ? ChronicaColors.mintCta : ChronicaColors.yellow,
              textColor:
                  auth.isLoggedIn ? ChronicaColors.creamSoft : ChronicaColors.navy,
            ),
          ],
        ),
      ),
      body: Column(
        children: [
          if (auth.hasStoredToken && auth.connectionError != null)
            Container(
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
              decoration: BoxDecoration(
                color: p.aiWeakBg,
                border: Border(bottom: BorderSide(color: p.border, width: 1.5)),
              ),
              child: Row(
                children: [
                  Icon(Icons.wifi_off_rounded, size: 18, color: p.coralText),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'Belum tersambung ke server. Sesi akun tetap tersimpan.',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: p.textPrimary,
                      ),
                    ),
                  ),
                  TextButton(
                    onPressed: () {
                      auth.retryConnection().then((ok) {
                        if (ok && mounted) {
                          auth.loadSoloQuizzes().catchError((_) {});
                          auth.refreshHistoryAndEvaluations().catchError((_) {});
                        }
                      });
                    },
                    child: const Text('Coba Lagi'),
                  ),
                ],
              ),
            ),
          Expanded(child: IndexedStack(index: _tabIndex, children: tabs)),
        ],
      ),
      bottomNavigationBar: Container(
        decoration: BoxDecoration(
          color: p.surface,
          border: Border(top: BorderSide(color: p.border, width: 2.5)),
        ),
        child: NavigationBarTheme(
          data: NavigationBarThemeData(
            labelTextStyle: WidgetStateProperty.resolveWith((states) {
              return TextStyle(
                fontSize: 12,
                fontWeight: states.contains(WidgetState.selected)
                    ? FontWeight.w700
                    : FontWeight.w500,
                color: p.textPrimary,
              );
            }),
          ),
          child: NavigationBar(
            selectedIndex: _tabIndex,
            backgroundColor: p.surface,
            indicatorColor: ChronicaColors.yellow,
            onDestinationSelected: (idx) {
              setState(() => _tabIndex = idx);
              if (idx == 1 && auth.isLoggedIn) {
                auth.refreshHistoryAndEvaluations().catchError((_) {});
              } else if (idx == 2 && auth.isLoggedIn) {
                auth.refreshMe().catchError((_) {});
              }
            },
            destinations: [
              NavigationDestination(
                icon: Icon(Icons.sports_esports_outlined, color: p.textSecondary),
                selectedIcon:
                    const Icon(Icons.sports_esports, color: ChronicaColors.navy),
                label: 'Gabung',
              ),
              NavigationDestination(
                icon: Icon(Icons.history_edu_outlined, color: p.textSecondary),
                selectedIcon:
                    const Icon(Icons.history_edu, color: ChronicaColors.navy),
                label: 'Riwayat',
              ),
              NavigationDestination(
                icon: Icon(Icons.badge_outlined, color: p.textSecondary),
                selectedIcon:
                    const Icon(Icons.badge, color: ChronicaColors.navy),
                label: 'Profil',
              ),
            ],
          ),
        ),
      ),
    );
  }
}
