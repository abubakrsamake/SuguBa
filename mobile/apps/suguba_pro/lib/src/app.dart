import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

import 'providers.dart';
import 'screens/dashboard_screen.dart';
import 'screens/login_screen.dart';
import 'screens/orders_screen.dart';
import 'screens/messages_screen.dart';
import 'screens/products_screen.dart';

class SugubaProApp extends ConsumerStatefulWidget {
  const SugubaProApp({super.key});

  @override
  ConsumerState<SugubaProApp> createState() => _SugubaProAppState();
}

class _SugubaProAppState extends ConsumerState<SugubaProApp> {
  final GlobalKey<NavigatorState> _navigatorKey = GlobalKey<NavigatorState>();
  StreamSubscription<Map<String, String>>? _notificationSubscription;
  Map<String, String>? _pendingNotification;

  @override
  void initState() {
    super.initState();
    _notificationSubscription =
        PushNotificationsService.notificationTaps.listen(_handleNotificationTap);
    Future.microtask(() {
      _handleNotificationTap(
        PushNotificationsService.takeInitialTap() ?? const {},
      );
      ref.read(authControllerProvider.notifier).restore();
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
    final data = _pendingNotification;
    final session = ref.read(authControllerProvider).valueOrNull;
    final shopId = ref.read(activeShopIdProvider) ?? session?.activeShopId;
    if (data == null || session == null || shopId == null) return;

    final link = data['link'];
    if (link == null || link.isEmpty) return;
    final uri = Uri.tryParse('https://suguba.local$link');
    if (uri == null) return;

    final path = uri.path.replaceAll(RegExp(r'^/+|/+$'), '');
    _pendingNotification = null;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      final navigator = _navigatorKey.currentState;
      if (navigator == null) return;
      if (path == 'orders' ||
          uri.queryParameters.containsKey('orderId') ||
          uri.queryParameters.containsKey('orderGroupId')) {
        navigator.push(
          MaterialPageRoute<void>(
            builder: (_) => MerchantOrdersScreen(
              shopId: shopId,
              initialOrderId: uri.queryParameters['orderId'],
            ),
          ),
        );
      } else if (path == 'messages') {
        navigator.push(
          MaterialPageRoute<void>(
            builder: (_) => MessagesScreen(
              shopId: shopId,
              canReply: false,
              initialConversationId: uri.queryParameters['conversationId'],
            ),
          ),
        );
      } else if (path == 'products' || path.startsWith('products/')) {
        navigator.push(
          MaterialPageRoute<void>(builder: (_) => const ProductsScreen()),
        );
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authControllerProvider);
    ref.watch(realtimeMessagesClientProvider);
    ref.listen(authControllerProvider, (_, next) {
      final me = next.valueOrNull;
      if (me != null && ref.read(activeShopIdProvider) == null) {
        ref.read(activeShopIdProvider.notifier).state = me.activeShopId;
      }
      if (me != null) _openPendingNotification();
    });

    return MaterialApp(
      navigatorKey: _navigatorKey,
      title: 'SuguBa Pro',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF0B6E5A)),
        useMaterial3: true,
        visualDensity: VisualDensity.standard,
        inputDecorationTheme: const InputDecorationTheme(
          isDense: true,
          contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: 14),
          border: OutlineInputBorder(),
        ),
        dialogTheme: const DialogThemeData(
          insetPadding: EdgeInsets.symmetric(horizontal: 20, vertical: 24),
          titleTextStyle: TextStyle(fontSize: 19, fontWeight: FontWeight.w600, color: Color(0xFF17211D)),
          contentTextStyle: TextStyle(fontSize: 14, height: 1.4, color: Color(0xFF34413B)),
          actionsPadding: EdgeInsets.fromLTRB(20, 8, 20, 16),
        ),
        textButtonTheme: TextButtonThemeData(
          style: TextButton.styleFrom(
            minimumSize: const Size(64, 44),
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
            tapTargetSize: MaterialTapTargetSize.padded,
          ),
        ),
        filledButtonTheme: FilledButtonThemeData(
          style: FilledButton.styleFrom(
            minimumSize: const Size(88, 46),
            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
            tapTargetSize: MaterialTapTargetSize.padded,
          ),
        ),
      ),
      home: auth.when(
        loading: () =>
            const Scaffold(body: Center(child: CircularProgressIndicator())),
        error: (error, __) => LoginScreen(initialError: error.toString()),
        data: (me) =>
            me == null ? const LoginScreen() : const DashboardScreen(),
      ),
    );
  }
}
