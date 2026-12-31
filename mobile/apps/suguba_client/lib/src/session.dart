import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:suguba_shared/suguba_shared.dart';

import 'providers.dart';

Future<bool> requireClientSession(BuildContext context, WidgetRef ref) async {
  final client = ref.read(apiClientProvider);
  try {
    final token = await client.readToken();
    if (token == null) {
      if (context.mounted) context.push('/account');
      return false;
    }
    ref.read(clientRealtimeMessagesProvider).connect(token);
    final role = await client.request<String>(
      path: '/auth/me',
      parser: (data) => ((data as Map)['user'] as Map)['role'] as String,
    );
    if (role != 'CLIENT' && role != 'MERCHANT') {
      throw const ApiException(
        ApiErrorCode.forbidden,
        'Utilisez un compte client ou marchand.',
      );
    }
    return true;
  } on ApiException catch (error) {
    if (error.code == ApiErrorCode.unauthorized) await client.clearToken();
    if (context.mounted) {
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(error.message)));
      if (error.code == ApiErrorCode.unauthorized) context.push('/account');
    }
    return false;
  }
}
