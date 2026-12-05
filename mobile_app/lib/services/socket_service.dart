import 'dart:async';
import 'package:socket_io_client/socket_io_client.dart' as io;

class SocketExceptionMessage implements Exception {
  final String message;
  final String? code;

  SocketExceptionMessage(this.message, [this.code]);

  @override
  String toString() => message;
}

class SocketService {
  io.Socket? _socket;

  bool get isConnected => _socket?.connected == true;

  Future<void> connect(
    String serverUrl, {
    required Map<String, void Function(dynamic data)> listeners,
    void Function()? onConnect,
    void Function(String reason)? onDisconnect,
    void Function(dynamic err)? onError,
  }) async {
    disconnect();

    var cleanUrl = serverUrl.trim();
    while (cleanUrl.endsWith('/')) {
      cleanUrl = cleanUrl.substring(0, cleanUrl.length - 1);
    }

    final socket = io.io(
      cleanUrl,
      io.OptionBuilder()
          .setTransports(['websocket', 'polling'])
          .disableAutoConnect()
          .enableForceNew()
          .setTimeout(10000)
          .build(),
    );

    _socket = socket;

    for (final entry in listeners.entries) {
      socket.on(entry.key, entry.value);
    }

    final completer = Completer<void>();

    socket.onConnect((_) {
      onConnect?.call();
      if (!completer.isCompleted) completer.complete();
    });

    socket.onConnectError((err) {
      onError?.call(err);
      disconnect();
      if (!completer.isCompleted) {
        completer.completeError(
          SocketExceptionMessage(
            'Gagal terhubung ke server permainan ($cleanUrl).',
          ),
        );
      }
    });

    socket.onDisconnect((reason) {
      onDisconnect?.call(reason?.toString() ?? 'disconnected');
    });

    socket.connect();

    await completer.future.timeout(
      const Duration(seconds: 10),
      onTimeout: () {
        disconnect();
        if (!completer.isCompleted) {
          throw SocketExceptionMessage(
            'Waktu sambungan Socket.IO ke $cleanUrl habis.',
          );
        }
      },
    );
  }

  Future<Map<String, dynamic>> emitWithAck(
    String event,
    Map<String, dynamic> payload,
  ) {
    final socket = _socket;
    if (socket == null || !socket.connected) {
      return Future.error(
        SocketExceptionMessage('Koneksi ke server sedang terputus.'),
      );
    }

    final completer = Completer<Map<String, dynamic>>();
    socket.emitWithAck(
      event,
      payload,
      ack: (dynamic response) {
        if (completer.isCompleted) return;
        if (response is! Map) {
          completer.completeError(
            SocketExceptionMessage('Respons server tidak valid.'),
          );
          return;
        }
        final map = Map<String, dynamic>.from(response);
        if (map['ok'] != true) {
          completer.completeError(
            SocketExceptionMessage(
              map['message']?.toString() ?? 'Permintaan ditolak oleh server.',
              map['code']?.toString(),
            ),
          );
          return;
        }
        final data = map['data'];
        if (data is Map) {
          completer.complete(Map<String, dynamic>.from(data));
        } else {
          completer.complete(map);
        }
      },
    );

    return completer.future.timeout(
      const Duration(seconds: 12),
      onTimeout: () => throw SocketExceptionMessage(
        'Server tidak merespons dalam waktu yang ditentukan.',
      ),
    );
  }

  void disconnect() {
    final socket = _socket;
    _socket = null;
    if (socket != null) {
      socket.clearListeners();
      socket.disconnect();
      socket.dispose();
    }
  }
}
