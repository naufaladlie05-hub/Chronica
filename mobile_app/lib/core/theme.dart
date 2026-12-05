import 'package:flutter/material.dart';

class ChronicaColors {
  static const Color cream = Color(0xFFFAF6F4);
  static const Color creamSoft = Color(0xFFFFFCF9);
  static const Color surfaceMuted = Color(0xFFF3ECE9);
  static const Color navy = Color(0xFF1E1B2E);
  static const Color coral = Color(0xFFF27D89);
  static const Color coralCta = Color(0xFFD94B5C);
  static const Color coralHover = Color(0xFFE16673);
  static const Color yellow = Color(0xFFFCD34D);
  static const Color mint = Color(0xFF22B573);
  static const Color mintCta = Color(0xFF157A4B);
  static const Color slate = Color(0xFF6B909B);
  static const Color danger = Color(0xFFDC2626);
  static const Color textPrimary = Color(0xFF1E1B2E);
  static const Color textSecondary = Color(0xFF52506B);
  static const Color borderSubtle = Color(0xFFE2D9D5);

  // Palet Dark Mode
  static const Color darkBg = Color(0xFF12101B);
  static const Color darkSurface = Color(0xFF1A1726);
  static const Color darkCard = Color(0xFF221F33);
  static const Color darkCardMuted = Color(0xFF2B2740);
  static const Color darkBorder = Color(0xFF534D73);
  static const Color darkShadow = Color(0xFF07060C);
  static const Color darkTextPrimary = Color(0xFFFAF6F4);
  static const Color darkTextSecondary = Color(0xFFC4C0D4);
}

class ChronicaPalette {
  final bool isDark;
  final Color bg;
  final Color surface;
  final Color card;
  final Color cardMuted;
  final Color textPrimary;
  final Color textSecondary;
  final Color border;
  final Color shadow;
  final Color coralText;
  final Color coralButtonBg;
  final Color coralButtonFg;
  final Color mintText;
  final Color mintButtonBg;
  final Color mintButtonFg;
  final Color yellowBg;
  final Color yellowFg;
  final Color dangerBg;
  final Color dangerText;
  final Color statSessionBg;
  final Color statSessionValue;
  final Color statScoreBg;
  final Color statScoreValue;
  final Color aiWeakBg;

  const ChronicaPalette({
    required this.isDark,
    required this.bg,
    required this.surface,
    required this.card,
    required this.cardMuted,
    required this.textPrimary,
    required this.textSecondary,
    required this.border,
    required this.shadow,
    required this.coralText,
    required this.coralButtonBg,
    required this.coralButtonFg,
    required this.mintText,
    required this.mintButtonBg,
    required this.mintButtonFg,
    required this.yellowBg,
    required this.yellowFg,
    required this.dangerBg,
    required this.dangerText,
    required this.statSessionBg,
    required this.statSessionValue,
    required this.statScoreBg,
    required this.statScoreValue,
    required this.aiWeakBg,
  });

  static const ChronicaPalette light = ChronicaPalette(
    isDark: false,
    bg: ChronicaColors.cream,
    surface: ChronicaColors.creamSoft,
    card: ChronicaColors.creamSoft,
    cardMuted: ChronicaColors.surfaceMuted,
    textPrimary: ChronicaColors.textPrimary,
    textSecondary: ChronicaColors.textSecondary,
    border: ChronicaColors.navy,
    shadow: ChronicaColors.navy,
    coralText: Color(0xFFC83E4F),
    coralButtonBg: ChronicaColors.coralCta,
    coralButtonFg: ChronicaColors.creamSoft,
    mintText: ChronicaColors.mintCta,
    mintButtonBg: ChronicaColors.mintCta,
    mintButtonFg: ChronicaColors.creamSoft,
    yellowBg: ChronicaColors.yellow,
    yellowFg: ChronicaColors.navy,
    dangerBg: ChronicaColors.danger,
    dangerText: Color(0xFFB91C1C),
    statSessionBg: Color(0xFFFFF7D6),
    statSessionValue: ChronicaColors.navy,
    statScoreBg: Color(0xFFE6FAF0),
    statScoreValue: ChronicaColors.mintCta,
    aiWeakBg: Color(0xFFFFF4C7),
  );

  static const ChronicaPalette dark = ChronicaPalette(
    isDark: true,
    bg: ChronicaColors.darkBg,
    surface: ChronicaColors.darkSurface,
    card: ChronicaColors.darkCard,
    cardMuted: ChronicaColors.darkCardMuted,
    textPrimary: ChronicaColors.darkTextPrimary,
    textSecondary: ChronicaColors.darkTextSecondary,
    border: ChronicaColors.darkBorder,
    shadow: ChronicaColors.darkShadow,
    coralText: Color(0xFFFF8C97),
    coralButtonBg: ChronicaColors.coralCta,
    coralButtonFg: ChronicaColors.creamSoft,
    mintText: Color(0xFF4ADE80),
    mintButtonBg: ChronicaColors.mintCta,
    mintButtonFg: ChronicaColors.creamSoft,
    yellowBg: ChronicaColors.yellow,
    yellowFg: ChronicaColors.navy,
    dangerBg: ChronicaColors.danger,
    dangerText: Color(0xFFFCA5A5),
    statSessionBg: ChronicaColors.darkCard,
    statSessionValue: ChronicaColors.yellow,
    statScoreBg: ChronicaColors.darkCard,
    statScoreValue: Color(0xFF4ADE80),
    aiWeakBg: Color(0xFF2B253A),
  );

  static ChronicaPalette of(BuildContext context) {
    return Theme.of(context).brightness == Brightness.dark ? dark : light;
  }
}

class ChronicaTheme {
  static TextStyle pixelStyle({
    double size = 20,
    Color? color,
    FontWeight weight = FontWeight.w700,
    double? letterSpacing,
  }) {
    return TextStyle(
      fontFamily: 'ChakraPetch',
      fontSize: size,
      fontWeight: weight,
      color: color,
      letterSpacing: letterSpacing ?? 0.5,
    );
  }

  static TextStyle pinMonoStyle({
    double size = 24,
    Color? color,
    double letterSpacing = 5,
  }) {
    return TextStyle(
      fontFamily: 'JetBrainsMono',
      fontSize: size,
      fontWeight: FontWeight.w800,
      color: color,
      letterSpacing: letterSpacing,
    );
  }

  static ThemeData build() => buildLight();

  static ThemeData buildLight() {
    final base = ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      fontFamily: 'Inter',
      scaffoldBackgroundColor: ChronicaColors.cream,
      colorScheme: const ColorScheme.light(
        primary: ChronicaColors.coralCta,
        onPrimary: ChronicaColors.creamSoft,
        secondary: ChronicaColors.yellow,
        onSecondary: ChronicaColors.navy,
        surface: ChronicaColors.creamSoft,
        onSurface: ChronicaColors.textPrimary,
        error: ChronicaColors.danger,
      ),
    );

    return base.copyWith(
      textTheme: base.textTheme.apply(
        bodyColor: ChronicaColors.textPrimary,
        displayColor: ChronicaColors.textPrimary,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: ChronicaColors.creamSoft,
        foregroundColor: ChronicaColors.navy,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: ChronicaColors.creamSoft,
        labelStyle: const TextStyle(color: ChronicaColors.textSecondary),
        hintStyle: TextStyle(
          color: ChronicaColors.textSecondary.withValues(alpha: 0.65),
        ),
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: ChronicaColors.navy, width: 2),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: ChronicaColors.navy, width: 2),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: ChronicaColors.coralCta, width: 2.5),
        ),
      ),
    );
  }

  static ThemeData buildDark() {
    final base = ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      fontFamily: 'Inter',
      scaffoldBackgroundColor: ChronicaColors.darkBg,
      colorScheme: const ColorScheme.dark(
        primary: ChronicaColors.coralCta,
        onPrimary: ChronicaColors.creamSoft,
        secondary: ChronicaColors.yellow,
        onSecondary: ChronicaColors.navy,
        surface: ChronicaColors.darkCard,
        onSurface: ChronicaColors.darkTextPrimary,
        error: Color(0xFFFCA5A5),
      ),
    );

    return base.copyWith(
      textTheme: base.textTheme.apply(
        bodyColor: ChronicaColors.darkTextPrimary,
        displayColor: ChronicaColors.darkTextPrimary,
      ),
      appBarTheme: const AppBarTheme(
        backgroundColor: ChronicaColors.darkSurface,
        foregroundColor: ChronicaColors.darkTextPrimary,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: ChronicaColors.darkSurface,
        labelStyle: const TextStyle(color: ChronicaColors.darkTextSecondary),
        hintStyle: TextStyle(
          color: ChronicaColors.darkTextSecondary.withValues(alpha: 0.65),
        ),
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: ChronicaColors.darkBorder, width: 2),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: ChronicaColors.darkBorder, width: 2),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: const BorderSide(color: ChronicaColors.coral, width: 2.5),
        ),
      ),
    );
  }
}

class ChronicaCard extends StatelessWidget {
  final Widget child;
  final Color? color;
  final EdgeInsetsGeometry padding;
  final double borderWidth;
  final double shadowOffset;
  final double radius;

  const ChronicaCard({
    super.key,
    required this.child,
    this.color,
    this.padding = const EdgeInsets.all(16),
    this.borderWidth = 2.5,
    this.shadowOffset = 4,
    this.radius = 20,
  });

  @override
  Widget build(BuildContext context) {
    final palette = ChronicaPalette.of(context);
    return Container(
      padding: padding,
      decoration: BoxDecoration(
        color: color ?? palette.card,
        borderRadius: BorderRadius.circular(radius),
        border: Border.all(color: palette.border, width: borderWidth),
        boxShadow: [
          BoxShadow(
            color: palette.shadow,
            offset: Offset(shadowOffset, shadowOffset),
            blurRadius: 0,
          ),
        ],
      ),
      child: child,
    );
  }
}

class ChronicaButton extends StatelessWidget {
  final String label;
  final VoidCallback? onPressed;
  final Color? backgroundColor;
  final Color? foregroundColor;
  final IconData? icon;
  final bool loading;
  final double fontSize;

  const ChronicaButton({
    super.key,
    required this.label,
    required this.onPressed,
    this.backgroundColor,
    this.foregroundColor,
    this.icon,
    this.loading = false,
    this.fontSize = 15,
  });

  @override
  Widget build(BuildContext context) {
    final palette = ChronicaPalette.of(context);
    final bg = backgroundColor ?? palette.coralButtonBg;
    final fg = foregroundColor ?? palette.coralButtonFg;
    final bool enabled = onPressed != null && !loading;

    return Material(
      color: Colors.transparent,
      child: InkWell(
        onTap: enabled ? onPressed : null,
        borderRadius: BorderRadius.circular(14),
        child: Opacity(
          opacity: enabled ? 1.0 : 0.6,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 13),
            decoration: BoxDecoration(
              color: bg,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: palette.border, width: 2),
              boxShadow: [
                BoxShadow(
                  color: palette.shadow,
                  offset: const Offset(3, 3),
                  blurRadius: 0,
                ),
              ],
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              mainAxisSize: MainAxisSize.min,
              children: [
                if (loading) ...[
                  SizedBox(
                    width: 16,
                    height: 16,
                    child: CircularProgressIndicator(
                      strokeWidth: 2.2,
                      color: fg,
                    ),
                  ),
                  const SizedBox(width: 8),
                ] else if (icon != null) ...[
                  Icon(icon, size: 18, color: fg),
                  const SizedBox(width: 8),
                ],
                Flexible(
                  child: Text(
                    label,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontWeight: FontWeight.w700,
                      fontSize: fontSize,
                      color: fg,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class ChronicaBadgePill extends StatelessWidget {
  final String text;
  final Color backgroundColor;
  final Color textColor;
  final bool useMono;

  const ChronicaBadgePill({
    super.key,
    required this.text,
    this.backgroundColor = ChronicaColors.yellow,
    this.textColor = ChronicaColors.navy,
    this.useMono = false,
  });

  @override
  Widget build(BuildContext context) {
    final palette = ChronicaPalette.of(context);
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: backgroundColor,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(
          color: palette.isDark ? ChronicaColors.navy : palette.border,
          width: 1.5,
        ),
      ),
      child: Text(
        text,
        style: useMono
            ? ChronicaTheme.pinMonoStyle(
                size: 12,
                color: textColor,
                letterSpacing: 1.4,
              )
            : ChronicaTheme.pixelStyle(size: 11.5, color: textColor),
      ),
    );
  }
}
