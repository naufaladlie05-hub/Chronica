import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show rootBundle;
import 'package:image/image.dart' as img;
import 'constants.dart';
import 'theme.dart';

class AvatarSwapperService {
  static const List<int> _srcPrimary = [172, 50, 50]; // #AC3232
  static const List<int> _srcSecondary = [243, 241, 216]; // #F3F1D8
  static const List<int> _srcShadow = [191, 190, 170]; // #BFBEAA

  static img.Image? _baseFrameZero;
  static final Map<String, Uint8List> _pngCache = {};

  static Future<img.Image?> _ensureBaseFrameZero() async {
    if (_baseFrameZero != null) return _baseFrameZero;
    final data = await rootBundle.load('assets/sprites/Redspin.png');
    final decoded = img.decodeImage(data.buffer.asUint8List());
    if (decoded == null) return null;

    // Deteksi ukuran frame otomatis (persegi = height x height)
    final int frameSize = decoded.height > 0 ? decoded.height : 64;
    _baseFrameZero = img.copyCrop(
      decoded,
      x: 0,
      y: 0,
      width: frameSize,
      height: frameSize,
    );
    return _baseFrameZero;
  }

  static Future<Uint8List?> renderAvatarPng({
    required String primaryHex,
    required String secondaryHex,
  }) async {
    final pHex = primaryHex.trim().toUpperCase();
    final sHex = secondaryHex.trim().toUpperCase();
    final cacheKey = '$pHex|$sHex';
    if (_pngCache.containsKey(cacheKey)) {
      return _pngCache[cacheKey];
    }

    final baseFrame = await _ensureBaseFrameZero();
    if (baseFrame == null) return null;

    final frame = baseFrame.clone();
    final targetPrimary = _hexToRgb(pHex, _srcPrimary);
    final targetSecondary = _hexToRgb(sHex, _srcSecondary);
    final targetShadow = [
      (targetSecondary[0] * 0.8).round().clamp(0, 255),
      (targetSecondary[1] * 0.8).round().clamp(0, 255),
      (targetSecondary[2] * 0.8).round().clamp(0, 255),
    ];

    for (final pixel in frame) {
      if (pixel.a < 128) continue;
      final r = pixel.r.toInt();
      final g = pixel.g.toInt();
      final b = pixel.b.toInt();

      if (_isClose(r, g, b, _srcPrimary)) {
        pixel.r = targetPrimary[0];
        pixel.g = targetPrimary[1];
        pixel.b = targetPrimary[2];
      } else if (_isClose(r, g, b, _srcSecondary)) {
        pixel.r = targetSecondary[0];
        pixel.g = targetSecondary[1];
        pixel.b = targetSecondary[2];
      } else if (_isClose(r, g, b, _srcShadow)) {
        pixel.r = targetShadow[0];
        pixel.g = targetShadow[1];
        pixel.b = targetShadow[2];
      }
    }

    final pngBytes = Uint8List.fromList(img.encodePng(frame));
    _pngCache[cacheKey] = pngBytes;
    return pngBytes;
  }

  static bool _isClose(int r, int g, int b, List<int> target) {
    return (r - target[0]).abs() <= 10 &&
        (g - target[1]).abs() <= 10 &&
        (b - target[2]).abs() <= 10;
  }

  static List<int> _hexToRgb(String hex, List<int> fallback) {
    final clean = hex.replaceAll('#', '');
    if (clean.length != 6) return fallback;
    try {
      return [
        int.parse(clean.substring(0, 2), radix: 16),
        int.parse(clean.substring(2, 4), radix: 16),
        int.parse(clean.substring(4, 6), radix: 16),
      ];
    } catch (_) {
      return fallback;
    }
  }

  static Color parseColor(String hex, {Color fallback = ChronicaColors.coral}) {
    final clean = hex.replaceAll('#', '').trim();
    if (clean.length != 6) return fallback;
    final val = int.tryParse('FF$clean', radix: 16);
    return val != null ? Color(val) : fallback;
  }
}

class ChronicaAvatar extends StatefulWidget {
  final String primaryColor;
  final String secondaryColor;
  final double size;

  const ChronicaAvatar({
    super.key,
    required this.primaryColor,
    required this.secondaryColor,
    this.size = 64,
  });

  @override
  State<ChronicaAvatar> createState() => _ChronicaAvatarState();
}

class _ChronicaAvatarState extends State<ChronicaAvatar> {
  Future<Uint8List?>? _avatarFuture;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void didUpdateWidget(covariant ChronicaAvatar oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.primaryColor != widget.primaryColor ||
        oldWidget.secondaryColor != widget.secondaryColor) {
      _load();
    }
  }

  void _load() {
    _avatarFuture = AvatarSwapperService.renderAvatarPng(
      primaryHex: widget.primaryColor,
      secondaryHex: widget.secondaryColor,
    );
  }

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: widget.size,
      height: widget.size,
      child: FutureBuilder<Uint8List?>(
        future: _avatarFuture,
        builder: (context, snapshot) {
          final bytes = snapshot.data;
          if (bytes == null) {
            return Container(
              decoration: BoxDecoration(
                color: AvatarSwapperService.parseColor(widget.primaryColor),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: ChronicaColors.navy, width: 2),
              ),
            );
          }
          return Image.memory(
            bytes,
            width: widget.size,
            height: widget.size,
            filterQuality: FilterQuality.none,
            fit: BoxFit.contain,
            gaplessPlayback: true,
          );
        },
      ),
    );
  }
}

class DualColorPickerWidget extends StatelessWidget {
  final String primaryColor;
  final String secondaryColor;
  final void Function(String primaryHex, String secondaryHex) onChanged;

  const DualColorPickerWidget({
    super.key,
    required this.primaryColor,
    required this.secondaryColor,
    required this.onChanged,
  });

  @override
  Widget build(BuildContext context) {
    final p = ChronicaPalette.of(context);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          'WARNA PRIMER (BADAN ATAS)',
          style: ChronicaTheme.pixelStyle(size: 12, color: p.textPrimary),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: ChronicaConstants.primaryColors.map((swatch) {
            final selected =
                swatch.hex.toUpperCase() == primaryColor.trim().toUpperCase();
            return _SwatchTile(
              hex: swatch.hex,
              tooltip: swatch.label,
              selected: selected,
              onTap: () => onChanged(swatch.hex, secondaryColor),
            );
          }).toList(),
        ),
        const SizedBox(height: 14),
        Text(
          'WARNA SEKUNDER (PERUT & KAKI)',
          style: ChronicaTheme.pixelStyle(size: 12, color: p.textPrimary),
        ),
        const SizedBox(height: 8),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: ChronicaConstants.secondaryColors.map((swatch) {
            final selected =
                swatch.hex.toUpperCase() == secondaryColor.trim().toUpperCase();
            return _SwatchTile(
              hex: swatch.hex,
              tooltip: swatch.label,
              selected: selected,
              onTap: () => onChanged(primaryColor, swatch.hex),
            );
          }).toList(),
        ),
      ],
    );
  }
}

class _SwatchTile extends StatelessWidget {
  final String hex;
  final String tooltip;
  final bool selected;
  final VoidCallback onTap;

  const _SwatchTile({
    required this.hex,
    required this.tooltip,
    required this.selected,
    required this.onTap,
  });

  @override
  Widget build(BuildContext context) {
    final color = AvatarSwapperService.parseColor(hex);
    return Tooltip(
      message: tooltip,
      child: GestureDetector(
        onTap: onTap,
        child: Container(
          width: 34,
          height: 34,
          decoration: BoxDecoration(
            color: color,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(
              color: selected ? ChronicaColors.coral : ChronicaColors.navy,
              width: selected ? 3 : 2,
            ),
            boxShadow: selected
                ? const [
                    BoxShadow(
                      color: ChronicaColors.navy,
                      offset: Offset(2, 2),
                      blurRadius: 0,
                    ),
                  ]
                : null,
          ),
          child: selected
              ? Icon(
                  Icons.check,
                  size: 18,
                  color: color.computeLuminance() > 0.55
                      ? ChronicaColors.navy
                      : Colors.white,
                )
              : null,
        ),
      ),
    );
  }
}
