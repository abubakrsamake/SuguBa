import 'dart:async';
import 'dart:io';

import 'package:firebase_messaging/firebase_messaging.dart';

import 'api_client.dart';

/// Registers the current installation's FCM token against the authenticated user.
/// The token is sent only over the authenticated API and is never logged.
class PushNotificationsService {
  PushNotificationsService._();

  static StreamSubscription<String>? _refreshSubscription;
  static StreamSubscription<RemoteMessage>? _openedSubscription;
  static final StreamController<Map<String, String>> _tapController =
      StreamController<Map<String, String>>.broadcast();
  static Map<String, String>? _initialTap;
  static bool _tapHandlingInitialized = false;

  static Stream<Map<String, String>> get notificationTaps => _tapController.stream;

  static Future<void> initializeTapHandling() async {
    if (_tapHandlingInitialized) return;
    _tapHandlingInitialized = true;
    final messaging = FirebaseMessaging.instance;
    final initial = await messaging.getInitialMessage();
    if (initial != null) _publishTap(initial);
    _openedSubscription = FirebaseMessaging.onMessageOpenedApp.listen(_publishTap);
  }

  static Map<String, String>? takeInitialTap() {
    final value = _initialTap;
    _initialTap = null;
    return value;
  }

  static void _publishTap(RemoteMessage message) {
    final data = message.data.map((key, value) => MapEntry(key, value.toString()));
    if (data.isEmpty) return;
    _initialTap = data;
    _tapController.add(data);
  }

  static Future<void> register(ApiClient client) async {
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
    }
  }
}
