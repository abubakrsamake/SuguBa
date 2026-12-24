import 'dart:async';
import 'dart:io';

import 'package:firebase_messaging/firebase_messaging.dart';

import 'api_client.dart';

/// Registers the current installation's FCM token against the authenticated user.
/// The token is sent only over the authenticated API and is never logged.
class PushNotificationsService {
  PushNotificationsService._();

  static StreamSubscription<String>? _refreshSubscription;
  static ApiClient? _client;

  static Future<void> register(ApiClient client) async {
    _client = client;
    final messaging = FirebaseMessaging.instance;
    await messaging.requestPermission(alert: true, badge: true, sound: true);
    final token = await messaging.getToken();
    if (token != null && token.isNotEmpty) {
      await _registerToken(client, token);
    }
    await _refreshSubscription?.cancel();
    _refreshSubscription = messaging.onTokenRefresh.listen((nextToken) {
      unawaited(_registerToken(client, nextToken));
    });
  }

  static Future<void> _registerToken(ApiClient client, String token) async {
    await client.request<Map<String, dynamic>>(
      method: 'POST',
      path: '/notifications/devices',
      data: {
        'token': token,
        'platform': Platform.isIOS ? 'IOS' : 'ANDROID',
      },
      parser: (data) => Map<String, dynamic>.from(data as Map),
    );
  }

  static Future<void> unregister(ApiClient client) async {
    await _refreshSubscription?.cancel();
    _refreshSubscription = null;
    try {
      final token = await FirebaseMessaging.instance.getToken();
      if (token != null && token.isNotEmpty) {
        await client.request<Map<String, dynamic>>(
          method: 'DELETE',
          path: '/notifications/devices',
          data: {'token': token},
          parser: (data) => Map<String, dynamic>.from(data as Map),
        );
      }
      await FirebaseMessaging.instance.deleteToken();
    } finally {
      _client = null;
    }
  }
}
