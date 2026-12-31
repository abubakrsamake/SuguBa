import 'dart:async';
import 'package:flutter/foundation.dart' hide Category;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

const _configuredApiBaseUrl = String.fromEnvironment(
  'API_BASE_URL',
  defaultValue: '',
);

// Android emulator only. A physical Android device must receive the PC's LAN
// address at build/run time, e.g. --dart-define=API_BASE_URL=http://192.168.1.10:3000/api/v1.
String get apiBaseUrl {
  final configured = _configuredApiBaseUrl.trim();
  if (configured.isNotEmpty) return configured.replaceAll(RegExp(r'/+

final activeShopIdProvider = StateProvider<String?>((ref) => null);

final apiClientProvider = Provider<ApiClient>(
  (ref) => ApiClient(
    baseUrl: apiBaseUrl,
    activeShopId: () => ref.read(activeShopIdProvider),
  ),
);

class AuthController extends StateNotifier<AsyncValue<AuthMeResponse?>> {
  AuthController(this._client, this._ref) : super(const AsyncData(null));

  final ApiClient _client;
  final Ref _ref;

  Future<void> restore() async {
    if (await _client.readToken() == null) return;
    state = const AsyncLoading();
    state = await AsyncValue.guard(() async {
      final me = await loadMe();
      try { await PushNotificationsService.register(_client); } catch (_) { /* Retry next session. */ }
      return me;
    });
  }

  Future<void> login({
    required String identifier,
    required String password,
  }) async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(() async {
      final token = await _client.request<String>(
        method: 'POST',
        path: '/auth/login',
        data: {
          'identifier': identifier.trim(),
          'password': password,
        },
        parser: (data) =>
            (data as Map<String, dynamic>)['access_token'] as String,
      );
      await _client.saveToken(token);
      final me = await loadMe();
      try { await PushNotificationsService.register(_client); } catch (_) { /* Push must not block sign-in. */ }
      if (me.accessibleShops.isEmpty) {
        await _client.clearToken();
        throw StateError(
          'Ce compte ne dispose d’aucun accès marchand ou agent.',
        );
      }
      return me;
    });
  }

  Future<AuthMeResponse> loadMe() async {
    final me = await _client.request<AuthMeResponse>(
      path: '/auth/me',
      parser: (data) =>
          AuthMeResponse.fromJson(Map<String, dynamic>.from(data as Map)),
    );
    final current = _ref.read(activeShopIdProvider);
    _ref.read(activeShopIdProvider.notifier).state =
        current != null &&
            me.accessibleShops.any((shop) => shop.shopId == current)
        ? current
        : me.activeShopId ?? me.accessibleShops.firstOrNull?.shopId;
    return me;
  }

  Future<void> refreshProfile() async {
    final me = await loadMe();
    state = AsyncData(me);
  }

  Future<void> logout() async {
    try { await PushNotificationsService.unregister(_client); } catch (_) { /* Logout must remain available offline. */ }
    await _client.clearToken();
    _ref.read(activeShopIdProvider.notifier).state = null;
    state = const AsyncData(null);
  }
}

final authControllerProvider =
    StateNotifierProvider<AuthController, AsyncValue<AuthMeResponse?>>(
      (ref) => AuthController(ref.watch(apiClientProvider), ref),
    );

final activeShopProvider = Provider<AccessibleShop?>((ref) {
  final me = ref.watch(authControllerProvider).valueOrNull;
  final id = ref.watch(activeShopIdProvider);
  if (me == null || id == null) return null;
  for (final shop in me.accessibleShops) {
    if (shop.shopId == id) return shop;
  }
  return null;
});

final merchantProductsProvider = FutureProvider.autoDispose
    .family<({List<Product> items, int total}), int>((ref, page) {
      final shopId = ref.watch(activeShopIdProvider);
      if (shopId == null) return Future.value((items: <Product>[], total: 0));
      return ref
          .watch(apiClientProvider)
          .request(
            path: '/products/merchant',
            queryParameters: {'shopId': shopId, 'page': page, 'limit': 20},
            parser: (data) {
              final result = Map<String, dynamic>.from(data as Map);
              return (
                items: (result['items'] as List)
                    .map(
                      (item) => Product.fromJson(
                        Map<String, dynamic>.from(item as Map),
                      ),
                    )
                    .toList(),
                total: (result['total'] as num).toInt(),
              );
            },
          );
    });

final merchantOrdersProvider = FutureProvider.autoDispose<List<Order>>((
  ref,
) async {
  final shopId = ref.watch(activeShopIdProvider);
  final items = await ref
      .watch(apiClientProvider)
      .request<List<Order>>(
        path: '/orders',
        parser: (data) => ((data as Map<String, dynamic>)['items'] as List)
            .map(
              (item) => Order.fromJson(Map<String, dynamic>.from(item as Map)),
            )
            .toList(),
      );
  return items.where((order) => order.shopId == shopId).toList();
});

class TeamMember {
  const TeamMember({
    required this.id,
    required this.name,
    required this.phone,
    required this.role,
    required this.isActive,
  });

  factory TeamMember.fromJson(Map<String, dynamic> json) {
    final user = Map<String, dynamic>.from(json['user'] as Map);
    return TeamMember(
      id: json['id'] as String,
      name: user['name'] as String? ?? '',
      phone: user['phone'] as String? ?? '',
      role: json['role'] as String? ?? '',
      isActive: json['isActive'] == true,
    );
  }

  final String id;
  final String name;
  final String phone;
  final String role;
  final bool isActive;
}

final teamProvider = FutureProvider.autoDispose<List<TeamMember>>((ref) {
  final shopId = ref.watch(activeShopIdProvider);
  if (shopId == null) return Future.value(const []);
  return ref
      .watch(apiClientProvider)
      .request(
        path: '/shops/$shopId/members',
        parser: (data) => (data as List)
            .map(
              (item) =>
                  TeamMember.fromJson(Map<String, dynamic>.from(item as Map)),
            )
            .toList(),
      );
});

final realtimeMessagesClientProvider = Provider<RealtimeMessagesClient>((ref) {
  final realtime = RealtimeMessagesClient(apiBaseUrl: apiBaseUrl);
  ref.listen(authControllerProvider, (_, next) {
    if (next.valueOrNull == null) {
      realtime.disconnect();
    } else {
      unawaited(ref.read(apiClientProvider).readToken().then((token) {
        if (token != null && token.isNotEmpty) realtime.connect(token);
      }));
    }
  });
  ref.onDispose(() => unawaited(realtime.dispose()));
  return realtime;
});


final merchantCategoriesProvider = FutureProvider.autoDispose<List<Category>>((ref) {
  return ref.watch(apiClientProvider).request<List<Category>>(
    path: '/categories',
    parser: (data) => (data as List)
        .map((item) => Category.fromJson(Map<String, dynamic>.from(item as Map)))
        .toList(),
  );
});
), '');
  if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
    return 'http://10.0.2.2:3000/api/v1';
  }
  return 'http://localhost:3000/api/v1';
}

final activeShopIdProvider = StateProvider<String?>((ref) => null);

final apiClientProvider = Provider<ApiClient>(
  (ref) => ApiClient(
    baseUrl: apiBaseUrl,
    activeShopId: () => ref.read(activeShopIdProvider),
  ),
);

class AuthController extends StateNotifier<AsyncValue<AuthMeResponse?>> {
  AuthController(this._client, this._ref) : super(const AsyncData(null));

  final ApiClient _client;
  final Ref _ref;

  Future<void> restore() async {
    if (await _client.readToken() == null) return;
    state = const AsyncLoading();
    state = await AsyncValue.guard(() async {
      final me = await loadMe();
      try { await PushNotificationsService.register(_client); } catch (_) { /* Retry next session. */ }
      return me;
    });
  }

  Future<void> login({
    required String identifier,
    required String password,
  }) async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(() async {
      final token = await _client.request<String>(
        method: 'POST',
        path: '/auth/login',
        data: {
          'identifier': identifier.trim(),
          'password': password,
        },
        parser: (data) =>
            (data as Map<String, dynamic>)['access_token'] as String,
      );
      await _client.saveToken(token);
      final me = await loadMe();
      try { await PushNotificationsService.register(_client); } catch (_) { /* Push must not block sign-in. */ }
      if (me.accessibleShops.isEmpty) {
        await _client.clearToken();
        throw StateError(
          'Ce compte ne dispose d’aucun accès marchand ou agent.',
        );
      }
      return me;
    });
  }

  Future<AuthMeResponse> loadMe() async {
    final me = await _client.request<AuthMeResponse>(
      path: '/auth/me',
      parser: (data) =>
          AuthMeResponse.fromJson(Map<String, dynamic>.from(data as Map)),
    );
    final current = _ref.read(activeShopIdProvider);
    _ref.read(activeShopIdProvider.notifier).state =
        current != null &&
            me.accessibleShops.any((shop) => shop.shopId == current)
        ? current
        : me.activeShopId ?? me.accessibleShops.firstOrNull?.shopId;
    return me;
  }

  Future<void> refreshProfile() async {
    final me = await loadMe();
    state = AsyncData(me);
  }

  Future<void> logout() async {
    try { await PushNotificationsService.unregister(_client); } catch (_) { /* Logout must remain available offline. */ }
    await _client.clearToken();
    _ref.read(activeShopIdProvider.notifier).state = null;
    state = const AsyncData(null);
  }
}

final authControllerProvider =
    StateNotifierProvider<AuthController, AsyncValue<AuthMeResponse?>>(
      (ref) => AuthController(ref.watch(apiClientProvider), ref),
    );

final activeShopProvider = Provider<AccessibleShop?>((ref) {
  final me = ref.watch(authControllerProvider).valueOrNull;
  final id = ref.watch(activeShopIdProvider);
  if (me == null || id == null) return null;
  for (final shop in me.accessibleShops) {
    if (shop.shopId == id) return shop;
  }
  return null;
});

final merchantProductsProvider = FutureProvider.autoDispose
    .family<({List<Product> items, int total}), int>((ref, page) {
      final shopId = ref.watch(activeShopIdProvider);
      if (shopId == null) return Future.value((items: <Product>[], total: 0));
      return ref
          .watch(apiClientProvider)
          .request(
            path: '/products/merchant',
            queryParameters: {'shopId': shopId, 'page': page, 'limit': 20},
            parser: (data) {
              final result = Map<String, dynamic>.from(data as Map);
              return (
                items: (result['items'] as List)
                    .map(
                      (item) => Product.fromJson(
                        Map<String, dynamic>.from(item as Map),
                      ),
                    )
                    .toList(),
                total: (result['total'] as num).toInt(),
              );
            },
          );
    });

final merchantOrdersProvider = FutureProvider.autoDispose<List<Order>>((
  ref,
) async {
  final shopId = ref.watch(activeShopIdProvider);
  final items = await ref
      .watch(apiClientProvider)
      .request<List<Order>>(
        path: '/orders',
        parser: (data) => ((data as Map<String, dynamic>)['items'] as List)
            .map(
              (item) => Order.fromJson(Map<String, dynamic>.from(item as Map)),
            )
            .toList(),
      );
  return items.where((order) => order.shopId == shopId).toList();
});

class TeamMember {
  const TeamMember({
    required this.id,
    required this.name,
    required this.phone,
    required this.role,
    required this.isActive,
  });

  factory TeamMember.fromJson(Map<String, dynamic> json) {
    final user = Map<String, dynamic>.from(json['user'] as Map);
    return TeamMember(
      id: json['id'] as String,
      name: user['name'] as String? ?? '',
      phone: user['phone'] as String? ?? '',
      role: json['role'] as String? ?? '',
      isActive: json['isActive'] == true,
    );
  }

  final String id;
  final String name;
  final String phone;
  final String role;
  final bool isActive;
}

final teamProvider = FutureProvider.autoDispose<List<TeamMember>>((ref) {
  final shopId = ref.watch(activeShopIdProvider);
  if (shopId == null) return Future.value(const []);
  return ref
      .watch(apiClientProvider)
      .request(
        path: '/shops/$shopId/members',
        parser: (data) => (data as List)
            .map(
              (item) =>
                  TeamMember.fromJson(Map<String, dynamic>.from(item as Map)),
            )
            .toList(),
      );
});

final realtimeMessagesClientProvider = Provider<RealtimeMessagesClient>((ref) {
  final realtime = RealtimeMessagesClient(apiBaseUrl: apiBaseUrl);
  ref.listen(authControllerProvider, (_, next) {
    if (next.valueOrNull == null) {
      realtime.disconnect();
    } else {
      unawaited(ref.read(apiClientProvider).readToken().then((token) {
        if (token != null && token.isNotEmpty) realtime.connect(token);
      }));
    }
  });
  ref.onDispose(() => unawaited(realtime.dispose()));
  return realtime;
});


final merchantCategoriesProvider = FutureProvider.autoDispose<List<Category>>((ref) {
  return ref.watch(apiClientProvider).request<List<Category>>(
    path: '/categories',
    parser: (data) => (data as List)
        .map((item) => Category.fromJson(Map<String, dynamic>.from(item as Map)))
        .toList(),
  );
});
