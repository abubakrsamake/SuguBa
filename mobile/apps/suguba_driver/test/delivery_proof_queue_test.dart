import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:suguba_driver/src/delivery_proof_queue.dart';
import 'package:suguba_shared/suguba_shared.dart';

void main() {
  late Directory temporaryDirectory;

  setUp(() async {
    temporaryDirectory = await Directory.systemTemp.createTemp('suguba-proof-queue-');
  });

  tearDown(() async {
    if (await temporaryDirectory.exists()) {
      await temporaryDirectory.delete(recursive: true);
    }
  });

  DeliveryProofQueue createQueue({
    DeliveryProofUploader? uploader,
  }) {
    return DeliveryProofQueue(
      api: ApiClient(baseUrl: 'http://localhost'),
      directoryProvider: () async => temporaryDirectory,
      clock: () => DateTime.utc(2026, 12, 25, 10),
      randomValue: () => 123456,
      uploader: uploader,
    );
  }

  test('queued evidence and idempotency key survive queue reconstruction', () async {
    final firstQueue = createQueue();
    final item = await firstQueue.enqueueSignature(
      orderId: 'order-123',
      pngBytes: [1, 2, 3, 4],
      capturedAt: DateTime.utc(2026, 12, 25, 9),
    );

    final restartedQueue = createQueue();
    final restored = await restartedQueue.readAll();

    expect(restored, hasLength(1));
    expect(restored.single.idempotencyKey, item.idempotencyKey);
    expect(restored.single.filePath, item.filePath);
    expect(await File(restored.single.filePath).exists(), isTrue);
    expect(restored.single.isPending, isTrue);
  });

  test('unattended photo persists GPS, attestation and captured time', () async {
    final sourcePhoto = File('${temporaryDirectory.path}/camera-capture.jpg');
    await sourcePhoto.writeAsBytes([21, 22, 23, 24]);
    final queue = createQueue();
    final capturedAt = DateTime.utc(2026, 12, 25, 9, 30);

    final item = await queue.enqueueUnattendedPhoto(
      orderId: 'order-deposit',
      sourcePath: sourcePhoto.path,
      capturedAt: capturedAt,
      latitude: 12.6392,
      longitude: -8.0029,
      attestation: 'Photo déposée devant la porte principale.',
    );
    final restored = await createQueue().readAll();

    expect(restored, hasLength(1));
    expect(restored.single.kind, DeliveryProofKind.unattendedDeposit);
    expect(restored.single.latitude, 12.6392);
    expect(restored.single.longitude, -8.0029);
    expect(restored.single.attestation, 'Photo déposée devant la porte principale.');
    expect(restored.single.capturedAt, capturedAt);
    expect(await File(item.filePath).exists(), isTrue);
  });

  test('network failure keeps evidence and retry reuses the same key', () async {
    final attemptedKeys = <String>[];
    var attempts = 0;
    final queue = createQueue(uploader: (item) async {
      attemptedKeys.add(item.idempotencyKey);
      attempts += 1;
      if (attempts == 1) {
        throw const ApiException(ApiErrorCode.network, 'offline');
      }
    });

    final item = await queue.enqueueSignature(
      orderId: 'order-network',
      pngBytes: [5, 6, 7],
      capturedAt: DateTime.utc(2026, 12, 25, 9),
    );

    final first = await queue.flush();
    expect(first.pending, 1);
    expect(await File(item.filePath).exists(), isTrue);

    final second = await queue.flush();
    expect(second.sent, 1);
    expect(second.pending, 0);
    expect(attemptedKeys, [item.idempotencyKey, item.idempotencyKey]);
    expect(await File(item.filePath).exists(), isFalse);
    expect(await queue.readAll(), isEmpty);
  });

  test('permanent 4xx response marks evidence failed without retrying', () async {
    var attempts = 0;
    final queue = createQueue(uploader: (_) async {
      attempts += 1;
      throw const ApiException(
        ApiErrorCode.validation,
        'Autorisation de dépôt révoquée.',
        statusCode: 422,
      );
    });

    await queue.enqueueSignature(
      orderId: 'order-invalid',
      pngBytes: [8, 9, 10],
      capturedAt: DateTime.utc(2026, 12, 25, 9),
    );

    final first = await queue.flush();
    final second = await queue.flush();
    final stored = await queue.readAll();

    expect(first.failed, 1);
    expect(second.failed, 1);
    expect(attempts, 1);
    expect(stored.single.isFailed, isTrue);
    expect(stored.single.lastError, contains('révoquée'));
    expect(await File(stored.single.filePath).exists(), isTrue);
  });

  test('successful upload removes metadata and local evidence file', () async {
    final queue = createQueue(uploader: (_) async {});
    final item = await queue.enqueueSignature(
      orderId: 'order-success',
      pngBytes: [11, 12, 13],
      capturedAt: DateTime.utc(2026, 12, 25, 9),
    );

    final result = await queue.flush();

    expect(result.sent, 1);
    expect(result.pending, 0);
    expect(await queue.readAll(), isEmpty);
    expect(await File(item.filePath).exists(), isFalse);
  });
}
