import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:go_router/go_router.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../cart_controller.dart';
import '../providers.dart';

const _googleWebClientId = String.fromEnvironment('GOOGLE_WEB_CLIENT_ID');
const _googleIosClientId = String.fromEnvironment('GOOGLE_IOS_CLIENT_ID');

class AccountScreen extends ConsumerStatefulWidget {
  const AccountScreen({super.key});
  @override
  ConsumerState<AccountScreen> createState() => _AccountScreenState();
}

class _AccountScreenState extends ConsumerState<AccountScreen> {
  final _name = TextEditingController();
  final _identifier = TextEditingController();
  final _password = TextEditingController();
  bool _register = false;
  bool _busy = false;
  String? _error;
  String? _userName;

  @override
  void initState() {
    super.initState();
    Future.microtask(_restore);
  }

  @override
  void dispose() {
    _name.dispose();
    _identifier.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _restore() async {
    final client = ref.read(apiClientProvider);
    if (await client.readToken() == null) return;
    try {
      final me = await client.request<Map<String, dynamic>>(
        path: '/auth/me',
        parser: (data) =>
            Map<String, dynamic>.from((data as Map)['user'] as Map),
      );
      if (mounted) setState(() => _userName = me['name'] as String);
    } on ApiException catch (error) {
      if (error.code == ApiErrorCode.unauthorized) await client.clearToken();
      if (mounted) setState(() => _error = error.message);
    }
  }

  Future<void> _authenticate(String path, Map<String, dynamic> body) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final client = ref.read(apiClientProvider);
      final result = await client.request<Map<String, dynamic>>(
        method: 'POST',
        path: path,
        data: body,
        parser: (data) => Map<String, dynamic>.from(data as Map),
      );
      final user = Map<String, dynamic>.from(result['user'] as Map);
      if (user['role'] != 'CLIENT' && user['role'] != 'MERCHANT') {
        throw const ApiException(
          ApiErrorCode.forbidden,
          'Utilisez un compte client ou marchand.',
        );
      }
      await client.saveToken(result['access_token'] as String);
      ref.invalidate(clientOrdersProvider);
      _password.clear();
      if (mounted) setState(() => _userName = user['name'] as String);
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _google() async {
    if (_googleWebClientId.isEmpty ||
        (defaultTargetPlatform == TargetPlatform.iOS &&
            _googleIosClientId.isEmpty)) {
      setState(
        () => _error = 'La connexion Google n’est pas encore configurée.',
      );
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final signIn = GoogleSignIn(
        serverClientId: _googleWebClientId,
        clientId: defaultTargetPlatform == TargetPlatform.iOS
            ? _googleIosClientId
            : null,
      );
      final account = await signIn.signIn();
      if (account == null) return;
      final token = (await account.authentication).idToken;
      if (token == null) throw StateError('Google n’a pas fourni de jeton.');
      await _authenticate('/auth/google', {'idToken': token});
    } catch (error) {
      if (mounted) {
        setState(() => _error = 'Connexion Google impossible : $error');
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Mon compte')),
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (_error != null)
          Text(
            _error!,
            style: TextStyle(color: Theme.of(context).colorScheme.error),
          ),
        if (_userName != null) ...[
          Text('Connecté : $_userName'),
          ListTile(
            title: const Text('Mes favoris'),
            onTap: () => context.push('/favorites'),
          ),
          ListTile(
            title: const Text('Mes discussions'),
            onTap: () => context.push('/messages'),
          ),
          FilledButton(
            onPressed: _busy
                ? null
                : () async {
                    await ref.read(apiClientProvider).clearToken();
                    ref.read(cartProvider.notifier).clear();
                    ref.invalidate(clientOrdersProvider);
                    if (mounted) setState(() => _userName = null);
                  },
            child: const Text('Déconnexion'),
          ),
        ] else ...[
          if (_register)
            TextField(
              controller: _name,
              decoration: const InputDecoration(labelText: 'Nom'),
            ),
          TextField(
            controller: _identifier,
            decoration: InputDecoration(
              labelText: _register
                  ? 'Nom d’utilisateur'
                  : 'Téléphone ou nom d’utilisateur',
            ),
          ),
          TextField(
            controller: _password,
            obscureText: true,
            decoration: const InputDecoration(labelText: 'Mot de passe'),
          ),
          const SizedBox(height: 12),
          FilledButton(
            onPressed: _busy
                ? null
                : () {
                    final identifier = _identifier.text.trim();
                    _authenticate(
                      _register ? '/auth/register' : '/auth/login',
                      _register
                          ? {
                              'name': _name.text.trim(),
                              'username': identifier,
                              'password': _password.text,
                            }
                          : {
                              if (RegExp(r'^[+0-9()\s-]+$')
                                  .hasMatch(identifier))
                                'phone': identifier
                              else
                                'username': identifier,
                              'password': _password.text,
                            },
                    );
                  },
            child: Text(_register ? 'Créer mon compte' : 'Se connecter'),
          ),
          TextButton(
            onPressed: _busy
                ? null
                : () => setState(() => _register = !_register),
            child: Text(_register ? 'J’ai déjà un compte' : 'Créer un compte'),
          ),
          OutlinedButton(
            onPressed: _busy ? null : _google,
            child: const Text('Continuer avec Google'),
          ),
        ],
      ],
    ),
  );
}
