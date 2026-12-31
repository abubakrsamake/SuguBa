import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/foundation.dart';
import 'package:geolocator/geolocator.dart';
import 'package:path_provider/path_provider.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';
import 'delivery_proof_queue.dart';

const _configuredApiBaseUrl = String.fromEnvironment('API_BASE_URL', defaultValue: '');
String get driverApiBaseUrl {
  if (_configuredApiBaseUrl.isNotEmpty) return _configuredApiBaseUrl;
  if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) return 'http://10.0.2.2:3000/api/v1';
  return 'http://localhost:3000/api/v1';
}
final driverApiClientProvider = Provider<ApiClient>((ref) => ApiClient(baseUrl: driverApiBaseUrl));
final deliveryProofQueueProvider = Provider<DeliveryProofQueue>((ref) =>
    DeliveryProofQueue(api: ref.watch(driverApiClientProvider)));

class DriverSession {
  const DriverSession({required this.id, required this.name, required this.phone, required this.status, required this.available});
  factory DriverSession.fromResponse(Map<String, dynamic> json) {
    final user = Map<String, dynamic>.from(json['user'] as Map);
    if (user['role'] != 'DRIVER') throw StateError('Cette application est réservée aux comptes livreurs.');
    return DriverSession(id: user['id'] as String, name: user['name'] as String? ?? 'Livreur',
      phone: user['phone'] as String? ?? '', status: user['status'] as String? ?? 'PENDING',
      available: user['driverAvailable'] as bool? ?? false);
  }
  final String id, name, phone, status;
  final bool available;
}
class DriverAuthController extends StateNotifier<AsyncValue<DriverSession?>> {
  DriverAuthController(this._client) : super(const AsyncData(null));
  final ApiClient _client;
  Future<DriverSession> _loadMe() => _client.request<DriverSession>(
    path: '/auth/me', parser: (data) => DriverSession.fromResponse(Map<String, dynamic>.from(data as Map)));
  Future<void> restore() async {
    if (await _client.readToken() == null) return;
    state = const AsyncLoading();
    state = await AsyncValue.guard(() async {
      try {
        final me = await _loadMe();
        try { await PushNotificationsService.register(_client); } catch (_) { /* Retry next session. */ }
        return me;
      } on ApiException catch (error) {
        // Only an invalid/expired token should sign the driver out.
        // Network and server errors must never erase a valid saved session.
        if (error.code == ApiErrorCode.unauthorized) await _client.clearToken();
        rethrow;
      } catch (_) {
        // Keep the token for transient connectivity or parsing failures.
        rethrow;
      }
    });
  }
  Future<void> login({required String phone, required String password}) async {
    state = const AsyncLoading();
    state = await AsyncValue.guard(() async {
      final token = await _client.request<String>(method: 'POST', path: '/auth/login',
        data: {'phone': phone.trim(), 'password': password},
        parser: (data) => (data as Map<String, dynamic>)['access_token'] as String);
      await _client.saveToken(token);
      try {
        final me = await _loadMe();
        if (me.status != 'ACTIVE') throw StateError('Votre compte livreur n’est pas encore actif.');
        try { await PushNotificationsService.register(_client); } catch (_) { /* Push must not block sign-in. */ }
        return me;
      } catch (_) { await _client.clearToken(); rethrow; }
    });
  }
  Future<void> logout() async {
    try { await PushNotificationsService.unregister(_client); } catch (_) { /* Logout must remain available offline. */ }
    await _client.clearToken();
    state = const AsyncData(null);
  }
}
final driverAuthProvider = StateNotifierProvider<DriverAuthController, AsyncValue<DriverSession?>>(
  (ref) => DriverAuthController(ref.watch(driverApiClientProvider)));

class DriverDocument {
  const DriverDocument({required this.id, required this.type, required this.status,
    required this.originalName, required this.size, required this.createdAt, this.reviewNote});
  factory DriverDocument.fromJson(Map<String, dynamic> json) => DriverDocument(
    id: json['id'] as String, type: json['type'] as String? ?? 'OTHER',
    status: json['status'] as String? ?? 'PENDING',
    originalName: json['originalName'] as String? ?? 'Document',
    size: (json['size'] as num?)?.toInt() ?? 0,
    createdAt: DateTime.tryParse(json['createdAt'] as String? ?? '') ?? DateTime.now(),
    reviewNote: json['reviewNote'] as String?);
  final String id, type, status, originalName;
  final int size;
  final DateTime createdAt;
  final String? reviewNote;
}
final driverDocumentsProvider = FutureProvider.autoDispose<List<DriverDocument>>((ref) =>
  ref.watch(driverApiClientProvider).request<List<DriverDocument>>(
    path: '/drivers/me/documents',
    parser: (data) => (data as List).map((item) =>
      DriverDocument.fromJson(Map<String, dynamic>.from(item as Map))).toList()));


/// Small bounded disk queue. It preserves failed uploads across process restarts,
/// but queued coordinates are never replayed as live positions: a fresh GPS fix
/// must be obtained first, then older queued samples are acknowledged/removed.
class _PersistentGpsQueue {
  static const int maxEntries = 20;
  static const Duration maxAge = Duration(minutes: 3);
  Future<File>? _fileFuture;
  Future<void> _writeTail = Future<void>.value();

  Future<File> _file() => _fileFuture ??= _resolveFile();

  Future<File> _resolveFile() async {
    final directory = await getApplicationSupportDirectory();
    return File('${directory.path}/suguba_driver_gps_queue.json');
  }

  Future<List<Map<String, dynamic>>> read() async {
    try {
      final file = await _file();
      if (!await file.exists()) return [];
      final decoded = jsonDecode(await file.readAsString());
      if (decoded is! List) return [];
      final cutoff = DateTime.now().subtract(maxAge).millisecondsSinceEpoch;
      return decoded.whereType<Map>().map((item) => Map<String, dynamic>.from(item))
          .where((item) => (item['capturedAt'] as num?)?.toInt() != null &&
              (item['capturedAt'] as num).toInt() >= cutoff &&
              item['latitude'] is num && item['longitude'] is num)
          .toList(growable: true);
    } catch (error) {
      debugPrint('SuguBa GPS queue read failed: $error');
      return [];
    }
  }

  Future<void> enqueue(Position position) async {
    final entries = await read();
    final capturedAt = position.timestamp.millisecondsSinceEpoch;
    entries.removeWhere((item) => (item['capturedAt'] as num).toInt() == capturedAt);
    entries.add({
      'latitude': position.latitude,
      'longitude': position.longitude,
      'capturedAt': capturedAt,
    });
    if (entries.length > maxEntries) {
      entries.removeRange(0, entries.length - maxEntries);
    }
    await _persist(entries);
  }

  Future<void> acknowledgeThrough(DateTime timestamp) async {
    final entries = await read();
    final acknowledgedAt = timestamp.millisecondsSinceEpoch;
    entries.removeWhere((item) => (item['capturedAt'] as num).toInt() <= acknowledgedAt);
    await _persist(entries);
  }

  Future<void> _persist(List<Map<String, dynamic>> entries) {
    _writeTail = _writeTail.then((_) async {
      final file = await _file();
      await file.parent.create(recursive: true);
      if (entries.isEmpty) {
        if (await file.exists()) await file.delete();
      } else {
        await file.writeAsString(jsonEncode(entries), flush: true);
      }
    }).catchError((Object error) {
      debugPrint('SuguBa GPS queue write failed: $error');
    });
    return _writeTail;
  }
}

/// Single GPS stream shared by the whole driver app. It is not owned by a page,
/// so navigating away from a delivery detail screen does not stop tracking.
class DriverLocationTracking {
  DriverLocationTracking(this._client);
  final ApiClient _client;
  final _PersistentGpsQueue _queue = _PersistentGpsQueue();
  StreamSubscription<Position>? _subscription;
  Timer? _heartbeatTimer;
  bool _heartbeatInProgress = false;
  bool _starting = false;
  bool _sending = false;
  Position? _pendingPosition;
  bool get isRunning => _subscription != null;

  Future<void> start() async {
    if (_starting || _subscription != null) return;
    _starting = true;
    try {
      if (!await Geolocator.isLocationServiceEnabled()) {
        throw StateError('Activez la localisation du téléphone pour suivre la livraison.');
      }
      var permission = await Geolocator.checkPermission();
      if (permission == LocationPermission.denied) {
        permission = await Geolocator.requestPermission();
      }
      if (permission != LocationPermission.whileInUse &&
          permission != LocationPermission.always) {
        throw StateError('Autorisation GPS nécessaire pour le suivi de livraison.');
      }
      final settings = !kIsWeb && defaultTargetPlatform == TargetPlatform.android
          ? AndroidSettings(
              accuracy: LocationAccuracy.high,
              distanceFilter: 5,
              intervalDuration: const Duration(seconds: 5),
              foregroundNotificationConfig: const ForegroundNotificationConfig(
                notificationTitle: 'SuguBa · Livraison en cours',
                notificationText: 'Votre position est partagée avec le client.',
                enableWakeLock: true,
                setOngoing: true,
              ),
            )
          : const LocationSettings(
              accuracy: LocationAccuracy.high,
              distanceFilter: 10,
            );
      _subscription = Geolocator.getPositionStream(
        locationSettings: settings,
      ).listen((position) {
        unawaited(_send(position));
      }, onError: (Object error) {
        debugPrint('SuguBa GPS stream error: $error');
        _subscription = null;
      });
      // Distance-filtered streams can remain silent while stationary or moving slowly.
      // A heartbeat also retries after transient network/API failures.
      _heartbeatTimer?.cancel();
      _heartbeatTimer = Timer.periodic(const Duration(seconds: 25), (_) {
        unawaited(_sendHeartbeat(settings));
      });
      final current = await Geolocator.getCurrentPosition(
        locationSettings: settings,
      );
      await _send(current);
    } catch (_) {
      await stop();
      rethrow;
    } finally {
      _starting = false;
    }
  }

  Future<void> _sendHeartbeat(LocationSettings settings) async {
    if (_heartbeatInProgress || _subscription == null) return;
    _heartbeatInProgress = true;
    try {
      final current = await Geolocator.getCurrentPosition(locationSettings: settings);
      await _send(current);
    } catch (error) {
      debugPrint('SuguBa GPS heartbeat failed: $error');
    } finally {
      _heartbeatInProgress = false;
    }
  }

  Future<void> _send(Position position) async {
    // Coalesce rapid GPS updates instead of sending overlapping HTTP requests.
    _pendingPosition = position;
    if (_sending) return;
    _sending = true;
    try {
      while (_pendingPosition != null) {
        final next = _pendingPosition!;
        _pendingPosition = null;
        try {
          // Persist before network I/O so process death cannot erase a failed sample.
          await _queue.enqueue(next);
          await _client.request<Map<String, dynamic>>(
            method: 'PATCH',
            path: '/drivers/me/location',
            data: {'latitude': next.latitude, 'longitude': next.longitude},
            parser: (data) => Map<String, dynamic>.from(data as Map),
          );
          // The server accepts only live coordinates. A successful fresh fix
          // acknowledges older buffered samples without replaying them as current.
          await _queue.acknowledgeThrough(next.timestamp);
        } catch (error) {
          debugPrint('SuguBa GPS upload failed: $error');
        }
      }
    } finally {
      _sending = false;
      // A GPS event can arrive just as the previous upload loop is finishing.
      // Restart the drain immediately so the last position is never stranded.
      final pending = _pendingPosition;
      if (pending != null) {
        unawaited(_send(pending));
      }
    }
  }

  Future<void> stop() async {
    _heartbeatTimer?.cancel();
    _heartbeatTimer = null;
    _heartbeatInProgress = false;
    final subscription = _subscription;
    _subscription = null;
    await subscription?.cancel();
  }
}

final driverLocationTrackingProvider = Provider<DriverLocationTracking>((ref) {
  final tracking = DriverLocationTracking(ref.watch(driverApiClientProvider));
  ref.onDispose(() => unawaited(tracking.stop()));
  return tracking;
});

final driverRealtimeMessagesClientProvider = Provider<RealtimeMessagesClient>((ref) {
  final realtime = RealtimeMessagesClient(apiBaseUrl: driverApiBaseUrl);
  ref.listen(driverAuthProvider, (_, next) {
    if (next.valueOrNull == null) {
      realtime.disconnect();
    } else {
      unawaited(ref.read(driverApiClientProvider).readToken().then((token) {
        if (token != null && token.isNotEmpty) realtime.connect(token);
      }));
    }
  });
  ref.onDispose(() => unawaited(realtime.dispose()));
  return realtime;
});
