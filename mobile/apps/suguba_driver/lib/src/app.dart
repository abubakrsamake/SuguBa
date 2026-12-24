import 'dart:async';

// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';
import 'providers.dart';
import 'screens/driver_dashboard_screen.dart';
import 'screens/login_screen.dart';
import 'screens/driver_messages_screen.dart';

class SugubaDriverApp extends ConsumerStatefulWidget {
  const SugubaDriverApp({super.key});
  @override
  ConsumerState<SugubaDriverApp> createState() => _SugubaDriverAppState();
}
class _SugubaDriverAppState extends ConsumerState<SugubaDriverApp> {
  final GlobalKey<NavigatorState> _navigatorKey = GlobalKey<NavigatorState>();
  StreamSubscription<Map<String, String>>? _notificationSubscription;
  Map<String, String>? _pendingNotification;

  @override
  void initState() {
    super.initState();
    _notificationSubscription = PushNotificationsService.notificationTaps.listen(_handleNotificationTap);
    Future.microtask(() {
      _handleNotificationTap(PushNotificationsService.takeInitialTap() ?? const {});
      ref.read(driverAuthProvider.notifier).restore();
    });
  }

  @override
  void dispose() {
    _notificationSubscription?.cancel();
    super.dispose();
  }

  void _handleNotificationTap(Map<String, String> data) {
    if (data.isEmpty) return;
    _pendingNotification = data;
    _openPendingNotification();
  }

  void _openPendingNotification() {
    if (_pendingNotification == null || ref.read(driverAuthProvider).valueOrNull == null) return;
    final link = _pendingNotification!['link'];
    if (link == null) return;
    final uri = Uri.tryParse('https://suguba.local$link');
    final conversation = uri?.queryParameters['conversationId'];
    final orderId = conversation != null && conversation.startsWith('order:')
        ? conversation.substring('order:'.length)
        : uri?.queryParameters['orderId'];
    if (orderId == null || orderId.isEmpty) return;
    _pendingNotification = null;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _navigatorKey.currentState?.push(MaterialPageRoute<void>(
        builder: (_) => DriverMessagesScreen(initialOrderId: orderId),
      ));
    });
  }
  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(driverAuthProvider);
    ref.listen(driverAuthProvider, (_, next) { if (next.valueOrNull != null) _openPendingNotification(); });
    ref.watch(driverRealtimeMessagesClientProvider);
    return MaterialApp(navigatorKey: _navigatorKey, title: 'SuguBa Livreur', debugShowCheckedModeBanner: false,
      theme: ThemeData(colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF183C34),
        primary: const Color(0xFF183C34), secondary: const Color(0xFFC49A55)),
        scaffoldBackgroundColor: const Color(0xFFF5F4EF), useMaterial3: true),
      home: auth.when(loading: () => const Scaffold(body: Center(child: CircularProgressIndicator())),
        error: (error, _) => LoginScreen(initialError: error.toString()),
        data: (session) => session == null ? const LoginScreen() : const DriverDashboardScreen()));
  }
}
