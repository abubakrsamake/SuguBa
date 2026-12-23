import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'providers.dart';
import 'screens/dashboard_screen.dart';
import 'screens/login_screen.dart';

class SugubaProApp extends ConsumerStatefulWidget {
  const SugubaProApp({super.key});

  @override
  ConsumerState<SugubaProApp> createState() => _SugubaProAppState();
}

class _SugubaProAppState extends ConsumerState<SugubaProApp> {
  @override
  void initState() {
    super.initState();
    Future.microtask(() => ref.read(authControllerProvider.notifier).restore());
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
    });
    return MaterialApp(
      title: 'SuguBa Pro',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(
        colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xFF0B6E5A)),
        useMaterial3: true,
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
