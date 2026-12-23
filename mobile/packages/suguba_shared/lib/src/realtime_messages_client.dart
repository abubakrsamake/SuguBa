import 'dart:async';

import 'package:socket_io_client/socket_io_client.dart' as io;

/// Authenticated realtime channel shared by the client, merchant and driver apps.
/// REST remains the source of truth; this channel only signals that data changed.
class RealtimeMessagesClient {
  RealtimeMessagesClient({required String apiBaseUrl})
      : _socketOrigin = Uri.parse(apiBaseUrl).origin;

  final String _socketOrigin;
  io.Socket? _socket;
  final StreamController<Map<String, dynamic>> _messages =
      StreamController<Map<String, dynamic>>.broadcast();
  final StreamController<Map<String, dynamic>> _readReceipts =
      StreamController<Map<String, dynamic>>.broadcast();
  final StreamController<Map<String, dynamic>> _presence =
      StreamController<Map<String, dynamic>>.broadcast();
  final StreamController<Map<String, dynamic>> _typing =
      StreamController<Map<String, dynamic>>.broadcast();

  Stream<Map<String, dynamic>> get messages => _messages.stream;
  Stream<Map<String, dynamic>> get readReceipts => _readReceipts.stream;
  Stream<Map<String, dynamic>> get presence => _presence.stream;
  Stream<Map<String, dynamic>> get typing => _typing.stream;

  bool get connected => _socket?.connected ?? false;

  void connect(String token) {
    if (token.isEmpty) return;
    disconnect();
    final socket = io.io(
      '$_socketOrigin/messages',
      io.OptionBuilder()
          .setTransports(['websocket', 'polling'])
          .setAuth({'token': token})
          .enableReconnection()
          .setReconnectionAttempts(0)
          .setReconnectionDelay(500)
          .setReconnectionDelayMax(5000)
          .disableAutoConnect()
          .build(),
    );
    socket.on('message:new', (dynamic payload) {
      if (payload is Map) {
        _messages.add(Map<String, dynamic>.from(payload));
      }
    });
    socket.on('typing:update', (dynamic payload) {
      if (payload is Map) _typing.add(Map<String, dynamic>.from(payload));
    });
    socket.on('presence:update', (dynamic payload) {
      if (payload is Map) _presence.add(Map<String, dynamic>.from(payload));
    });
    socket.on('conversation:read', (dynamic payload) {
      if (payload is Map) {
        _readReceipts.add(Map<String, dynamic>.from(payload));
      }
    });
    _socket = socket;
    socket.connect();
  }

  void setTyping({required String kind, required String referenceId, required bool typing}) {
    final event = typing ? 'typing:start' : 'typing:stop';
    final payload = kind == 'ORDER'
        ? {'orderId': referenceId}
        : {'conversationId': referenceId};
    _socket?.emit(event, {...payload, 'kind': kind});
  }

  void disconnect() {
    _socket?.disconnect();
    _socket?.dispose();
    _socket = null;
  }

  Future<void> dispose() async {
    disconnect();
    await _messages.close();
    await _readReceipts.close();
    await _presence.close();
    await _typing.close();
  }
}
