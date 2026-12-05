import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import '../../core/theme.dart';

class QrScannerScreen extends StatefulWidget {
  const QrScannerScreen({super.key});

  @override
  State<QrScannerScreen> createState() => _QrScannerScreenState();
}

class _QrScannerScreenState extends State<QrScannerScreen> {
  final MobileScannerController _controller = MobileScannerController();
  bool _handled = false;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  String? _extractPin(String rawValue) {
    final trimmed = rawValue.trim();
    if (trimmed.isEmpty) return null;

    final uri = Uri.tryParse(trimmed);
    if (uri != null && uri.queryParameters.containsKey('pin')) {
      final candidate =
          (uri.queryParameters['pin'] ?? '').trim().toUpperCase();
      if (RegExp(r'^[A-Z0-9]{4}$').hasMatch(candidate)) {
        return candidate;
      }
    }

    final match = RegExp(r'\b([A-Za-z0-9]{4})\b').firstMatch(trimmed);
    if (match != null) {
      return match.group(1)!.toUpperCase();
    }
    return null;
  }

  void _onDetect(BarcodeCapture capture) {
    if (_handled) return;
    for (final barcode in capture.barcodes) {
      final val = barcode.rawValue;
      if (val == null) continue;
      final pin = _extractPin(val);
      if (pin != null) {
        _handled = true;
        Navigator.of(context).pop(pin);
        return;
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ChronicaColors.navy,
      appBar: AppBar(
        backgroundColor: ChronicaColors.navy,
        foregroundColor: ChronicaColors.creamSoft,
        title: Text(
          'PINDAI QR LOBBY',
          style: ChronicaTheme.pixelStyle(
            size: 20,
            color: ChronicaColors.yellow,
          ),
        ),
      ),
      body: Stack(
        children: [
          MobileScanner(controller: _controller, onDetect: _onDetect),
          Center(
            child: Container(
              width: 240,
              height: 240,
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(20),
                border: Border.all(color: ChronicaColors.yellow, width: 4),
              ),
            ),
          ),
          Positioned(
            left: 20,
            right: 20,
            bottom: 32,
            child: ChronicaCard(
              color: ChronicaColors.creamSoft,
              padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
              child: const Text(
                'Arahkan kamera ke QR Code di layar proyektor guru untuk mengisi PIN otomatis.',
                textAlign: TextAlign.center,
                style: TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                  color: ChronicaColors.navy,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}
