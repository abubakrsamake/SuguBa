import 'dart:convert';
import 'dart:io';
import 'dart:math';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:path_provider/path_provider.dart';
import 'package:suguba_shared/suguba_shared.dart';

enum DeliveryProofKind { handoverSignature, unattendedDeposit }

typedef DeliveryProofUploader = Future<void> Function(DeliveryProofQueueItem item);

class DeliveryProofQueueItem {
  const DeliveryProofQueueItem({
    required this.id,
    required this.orderId,
    required this.kind,
    required this.filePath,
    required this.idempotencyKey,
    required this.capturedAt,
    required this.status,
    this.latitude,
    this.longitude,
    this.attestation,
    this.lastError,
  });

  final String id;
  final String orderId;
  final DeliveryProofKind kind;
  final String filePath;
  final String idempotencyKey;
  final DateTime capturedAt;
  final String status;
  final double? latitude;
  final double? longitude;
  final String? attestation;
  final String? lastError;

  bool get isPending => status == 'PENDING';
  bool get isFailed => status == 'FAILED';

  DeliveryProofQueueItem copyWith({String? status, String? lastError}) =>
      DeliveryProofQueueItem(
        id: id,
        orderId: orderId,
        kind: kind,
        filePath: filePath,
        idempotencyKey: idempotencyKey,
        capturedAt: capturedAt,
        status: status ?? this.status,
        latitude: latitude,
        longitude: longitude,
        attestation: attestation,
        lastError: lastError,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'orderId': orderId,
        'kind': kind.name,
        'filePath': filePath,
        'idempotencyKey': idempotencyKey,
        'capturedAt': capturedAt.toUtc().toIso8601String(),
        'status': status,
        'latitude': latitude,
        'longitude': longitude,
        'attestation': attestation,
        'lastError': lastError,
      };

  factory DeliveryProofQueueItem.fromJson(Map<String, dynamic> json) {
    final kindName = json['kind'] as String;
    final kind = DeliveryProofKind.values.firstWhere(
      (value) => value.name == kindName,
    );
    final capturedAt = DateTime.tryParse(json['capturedAt'] as String? ?? '');
    if (capturedAt == null) {
      throw const FormatException('Date de capture de preuve invalide.');
    }
    return DeliveryProofQueueItem(
      id: json['id'] as String,
      orderId: json['orderId'] as String,
      kind: kind,
      filePath: json['filePath'] as String,
      idempotencyKey: json['idempotencyKey'] as String,
      capturedAt: capturedAt,
      status: json['status'] as String? ?? 'PENDING',
      latitude: (json['latitude'] as num?)?.toDouble(),
      longitude: (json['longitude'] as num?)?.toDouble(),
      attestation: json['attestation'] as String?,
      lastError: json['lastError'] as String?,
    );
  }
}

class DeliveryProofFlushResult {
  const DeliveryProofFlushResult({
    required this.sent,
    required this.pending,
    required this.failed,
  });

  final int sent;
  final int pending;
  final int failed;
}

/// Durable, app-private queue for delivery evidence.
///
/// Files and metadata survive process restarts. This storage is not encrypted;
/// do not describe it as encrypted or tamper-proof.
class DeliveryProofQueue {
  DeliveryProofQueue({
    required ApiClient api,
    Future<Directory> Function()? directoryProvider,
    DateTime Function()? clock,
    int Function()? randomValue,
    DeliveryProofUploader? uploader,
  })  : _api = api,
        _uploader = uploader,
        _directoryProvider =
            directoryProvider ?? getApplicationSupportDirectory,
        _clock = clock ?? DateTime.now,
        _randomValue =
            randomValue ?? (() => Random.secure().nextInt(1 << 32));

  final ApiClient _api;
  final DeliveryProofUploader? _uploader;
  final Future<Directory> Function() _directoryProvider;
  final DateTime Function() _clock;
  final int Function() _randomValue;

  Future<Directory>? _rootFuture;
  Future<void> _writeTail = Future<void>.value();
  bool _flushing = false;

  Future<Directory> _root() =>
      _rootFuture ??= _directoryProvider().then((directory) async {
        final root = Directory('${directory.path}/suguba_delivery_proofs');
        await Directory('${root.path}/files').create(recursive: true);
        return root;
      });

  Future<File> _queueFile() async => File('${(await _root()).path}/queue.json');

  String _newKey(String orderId) =>
      '${orderId}_${_clock().microsecondsSinceEpoch}_${_randomValue()}';

  Future<DeliveryProofQueueItem> enqueueSignature({
    required String orderId,
    required List<int> pngBytes,
    required DateTime capturedAt,
  }) async {
    if (pngBytes.isEmpty) {
      throw ArgumentError('La signature est vide.');
    }
    return _enqueue(
      orderId: orderId,
      kind: DeliveryProofKind.handoverSignature,
      bytes: pngBytes,
      capturedAt: capturedAt,
    );
  }

  Future<DeliveryProofQueueItem> enqueueUnattendedPhoto({
    required String orderId,
    required String sourcePath,
    required DateTime capturedAt,
    required double latitude,
    required double longitude,
    required String attestation,
  }) async {
    if (!await File(sourcePath).exists()) {
      throw FileSystemException('La photo capturée est introuvable.', sourcePath);
    }
    if (latitude < -90 || latitude > 90 ||
        longitude < -180 || longitude > 180) {
      throw ArgumentError('Coordonnées GPS invalides.');
    }
    if (attestation.trim().length < 20) {
      throw ArgumentError('L’attestation doit contenir au moins 20 caractères.');
    }
    final bytes = await File(sourcePath).readAsBytes();
    if (bytes.isEmpty) throw ArgumentError('La photo capturée est vide.');
    return _enqueue(
      orderId: orderId,
      kind: DeliveryProofKind.unattendedDeposit,
      bytes: bytes,
      capturedAt: capturedAt,
      latitude: latitude,
      longitude: longitude,
      attestation: attestation.trim(),
    );
  }

  Future<DeliveryProofQueueItem> _enqueue({
    required String orderId,
    required DeliveryProofKind kind,
    required List<int> bytes,
    required DateTime capturedAt,
    double? latitude,
    double? longitude,
    String? attestation,
  }) async {
    final key = _newKey(orderId);
    final root = await _root();
    final extension = kind == DeliveryProofKind.handoverSignature ? 'png' : 'jpg';
    final file = File('${root.path}/files/$key.$extension');
    await file.writeAsBytes(bytes, flush: true);
    final item = DeliveryProofQueueItem(
      id: key,
      orderId: orderId,
      kind: kind,
      filePath: file.path,
      idempotencyKey: key,
      capturedAt: capturedAt.toUtc(),
      status: 'PENDING',
      latitude: latitude,
      longitude: longitude,
      attestation: attestation,
    );
    final items = await readAll();
    items.add(item);
    await _persist(items);
    return item;
  }

  Future<List<DeliveryProofQueueItem>> readAll() async {
    final file = await _queueFile();
    final temporary = File('${file.path}.tmp');
    if (await temporary.exists()) {
      var temporaryIsValid = false;
      try {
        temporaryIsValid = jsonDecode(await temporary.readAsString()) is List;
      } catch (_) {
        temporaryIsValid = false;
      }
      if (temporaryIsValid) {
        if (await file.exists()) await file.delete();
        await temporary.rename(file.path);
      } else {
        await temporary.delete();
      }
    }
    if (!await file.exists()) return [];
    final decoded = jsonDecode(await file.readAsString());
    if (decoded is! List) {
      throw const FormatException('File de preuves locale illisible.');
    }
    return decoded
        .whereType<Map>()
        .map((value) =>
            DeliveryProofQueueItem.fromJson(Map<String, dynamic>.from(value)))
        .toList(growable: true);
  }

  Future<bool> hasPendingForOrder(String orderId) async {
    final items = await readAll();
    return items.any((item) => item.orderId == orderId && item.isPending);
  }

  Future<void> _persist(List<DeliveryProofQueueItem> items) {
    _writeTail = _writeTail.then((_) async {
      final file = await _queueFile();
      await file.parent.create(recursive: true);
      final temporary = File('${file.path}.tmp');
      await temporary.writeAsString(
        jsonEncode(items.map((item) => item.toJson()).toList()),
        flush: true,
      );
      if (await file.exists()) await file.delete();
      await temporary.rename(file.path);
    });
    return _writeTail;
  }

  Future<DeliveryProofFlushResult> flush() async {
    if (_flushing) {
      final current = await readAll();
      return DeliveryProofFlushResult(
        sent: 0,
        pending: current.where((item) => item.isPending).length,
        failed: current.where((item) => item.isFailed).length,
      );
    }
    _flushing = true;
    var sent = 0;
    try {
      final items = await readAll();
      for (final item in items.where((value) => value.isPending).toList()) {
        try {
          await _upload(item);
          final remaining = await readAll()
            ..removeWhere((value) => value.id == item.id);
          await _persist(remaining);
          final proofFile = File(item.filePath);
          if (await proofFile.exists()) await proofFile.delete();
          sent += 1;
        } on ApiException catch (error) {
          final status = error.statusCode;
          // Authentication, throttling and timeout errors are not permanent.
          if (status != null &&
              status >= 400 &&
              status < 500 &&
              status != 401 &&
              status != 408 &&
              status != 429) {
            final current = await readAll();
            final updated = current
                .map((value) => value.id == item.id
                    ? value.copyWith(status: 'FAILED', lastError: error.message)
                    : value)
                .toList();
            await _persist(updated);
            continue;
          }
          debugPrint('SuguBa delivery proof upload deferred: $error');
          break;
        } catch (error) {
          debugPrint('SuguBa delivery proof upload deferred: $error');
          break;
        }
      }
    } finally {
      _flushing = false;
    }
    final remaining = await readAll();
    return DeliveryProofFlushResult(
      sent: sent,
      pending: remaining.where((item) => item.isPending).length,
      failed: remaining.where((item) => item.isFailed).length,
    );
  }

  Future<void> _upload(DeliveryProofQueueItem item) async {
    final uploader = _uploader;
    if (uploader != null) {
      await uploader(item);
      return;
    }
    if (item.kind == DeliveryProofKind.handoverSignature) {
      final bytes = await File(item.filePath).readAsBytes();
      await _api.request<Map<String, dynamic>>(
        method: 'POST',
        path: '/delivery/orders/${item.orderId}/handover-signature',
        data: {
          'signaturePngBase64': base64Encode(bytes),
          'capturedAt': item.capturedAt.toIso8601String(),
          'idempotencyKey': item.idempotencyKey,
        },
        parser: (data) => Map<String, dynamic>.from(data as Map),
      );
      return;
    }

    await _api.request<Map<String, dynamic>>(
      method: 'POST',
      path: '/delivery/orders/${item.orderId}/unattended-proof',
      data: FormData.fromMap({
        'photo': await MultipartFile.fromFile(
          item.filePath,
          filename: 'delivery-proof.jpg',
        ),
        'latitude': item.latitude,
        'longitude': item.longitude,
        'capturedAt': item.capturedAt.toIso8601String(),
        'attestation': item.attestation,
        'idempotencyKey': item.idempotencyKey,
      }),
      parser: (data) => Map<String, dynamic>.from(data as Map),
    );
  }
}
