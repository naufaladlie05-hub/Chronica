import 'package:flutter/material.dart';
import 'package:provider/provider.dart';
import '../../core/avatar_swapper.dart';
import '../../core/constants.dart';
import '../../core/theme.dart';
import '../../providers/auth_provider.dart';
import '../../providers/theme_provider.dart';
import '../auth/login_screen.dart';
import 'edit_profile_screen.dart';

class ProfileTab extends StatelessWidget {
  const ProfileTab({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = context.watch<AuthProvider>();
    final themeProv = context.watch<ThemeProvider>();
    final p = ChronicaPalette.of(context);

    final earnedBadges =
        (auth.student?['badges'] as List?)
            ?.map((e) => e.toString())
            .toSet() ??
        <String>{};

    final totalSessions = (auth.summary['totalSessions'] as num?)?.toInt() ?? 0;
    final highestScore = (auth.summary['highestScore'] as num?)?.toInt() ?? 0;

    return ListView(
      padding: const EdgeInsets.fromLTRB(18, 18, 18, 28),
      children: [
        ChronicaCard(
          color: p.card,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Container(
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: p.cardMuted,
                      borderRadius: BorderRadius.circular(14),
                      border: Border.all(color: p.border, width: 2),
                    ),
                    child: ChronicaAvatar(
                      primaryColor: auth.primaryColor,
                      secondaryColor: auth.secondaryColor,
                      size: 68,
                    ),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        ChronicaBadgePill(
                          text: auth.isLoggedIn ? 'AKUN SISWA' : 'MODE TAMU',
                          backgroundColor: auth.isLoggedIn
                              ? ChronicaColors.mintCta
                              : ChronicaColors.yellow,
                          textColor: auth.isLoggedIn
                              ? ChronicaColors.creamSoft
                              : ChronicaColors.navy,
                        ),
                        const SizedBox(height: 6),
                        Text(
                          auth.displayName.isNotEmpty
                              ? auth.displayName
                              : 'Tamu CHRONICA',
                          style: TextStyle(
                            fontSize: 19,
                            fontWeight: FontWeight.w700,
                            color: p.textPrimary,
                          ),
                        ),
                        Text(
                          auth.student?['email']?.toString() ??
                              'Masuk untuk menyinkronkan progres & lencana.',
                          style: TextStyle(
                            fontSize: 12.5,
                            color: p.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
              if (auth.isLoggedIn) ...[
                const SizedBox(height: 14),
                ChronicaButton(
                  label: 'Edit Profil & Kata Sandi',
                  backgroundColor: p.yellowBg,
                  foregroundColor: p.yellowFg,
                  icon: Icons.edit_outlined,
                  fontSize: 13.5,
                  onPressed: () {
                    Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (_) => const EditProfileScreen(),
                      ),
                    );
                  },
                ),
              ],
            ],
          ),
        ),
        if (auth.isLoggedIn) ...[
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: ChronicaCard(
                  color: p.statSessionBg,
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    children: [
                      Text(
                        '$totalSessions',
                        style: ChronicaTheme.pixelStyle(
                          size: 28,
                          color: p.statSessionValue,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        'Total Sesi',
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: p.textPrimary,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: ChronicaCard(
                  color: p.statScoreBg,
                  padding: const EdgeInsets.all(14),
                  child: Column(
                    children: [
                      Text(
                        '$highestScore',
                        style: ChronicaTheme.pixelStyle(
                          size: 28,
                          color: p.statScoreValue,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        'Skor Tertinggi',
                        style: TextStyle(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: p.textPrimary,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ),
        ],
        const SizedBox(height: 16),
        ChronicaCard(
          color: p.card,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'KOLEKSI LENCANA (BADGES)',
                style: ChronicaTheme.pixelStyle(size: 16, color: p.textPrimary),
              ),
              const SizedBox(height: 10),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: ChronicaConstants.badgeCatalog.map((meta) {
                  final unlocked = earnedBadges.contains(meta.key);
                  return Tooltip(
                    message: meta.description,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        color: unlocked ? ChronicaColors.yellow : p.cardMuted,
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(
                          color: unlocked ? ChronicaColors.navy : p.border,
                          width: unlocked ? 2 : 1.5,
                        ),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            unlocked ? Icons.emoji_events : Icons.lock_outline,
                            size: 16,
                            color: unlocked
                                ? ChronicaColors.navy
                                : p.textSecondary,
                          ),
                          const SizedBox(width: 6),
                          Text(
                            meta.title,
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                              color: unlocked
                                  ? ChronicaColors.navy
                                  : p.textSecondary,
                            ),
                          ),
                        ],
                      ),
                    ),
                  );
                }).toList(),
              ),
            ],
          ),
        ),
        const SizedBox(height: 16),
        ChronicaCard(
          color: p.card,
          padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
          child: SwitchListTile.adaptive(
            contentPadding: EdgeInsets.zero,
            secondary: Icon(
              themeProv.isDark
                  ? Icons.dark_mode_rounded
                  : Icons.light_mode_rounded,
              color: themeProv.isDark ? ChronicaColors.yellow : p.textPrimary,
            ),
            title: Text(
              'Mode Gelap (Dark Mode)',
              style: TextStyle(
                fontWeight: FontWeight.w700,
                color: p.textPrimary,
              ),
            ),
            subtitle: Text(
              themeProv.isDark
                  ? 'Tampilan gelap nyaman di mata aktif'
                  : 'Tampilan krem terang khas CHRONICA aktif',
              style: TextStyle(fontSize: 12, color: p.textSecondary),
            ),
            value: themeProv.isDark,
            activeTrackColor: ChronicaColors.coralCta,
            onChanged: (val) => themeProv.setDarkMode(val),
          ),
        ),
        const SizedBox(height: 18),
        if (auth.isLoggedIn)
          ChronicaButton(
            label: 'Keluar Akun (Logout)',
            backgroundColor: p.dangerBg,
            foregroundColor: ChronicaColors.creamSoft,
            icon: Icons.logout,
            onPressed: () async {
              await auth.logout();
              if (!context.mounted) return;
              Navigator.of(context).pushAndRemoveUntil(
                MaterialPageRoute<void>(builder: (_) => const LoginScreen()),
                (_) => false,
              );
            },
          )
        else
          ChronicaButton(
            label: 'Masuk / Daftar Akun Siswa',
            icon: Icons.login,
            onPressed: () {
              Navigator.of(context).pushAndRemoveUntil(
                MaterialPageRoute<void>(builder: (_) => const LoginScreen()),
                (_) => false,
              );
            },
          ),
      ],
    );
  }
}
