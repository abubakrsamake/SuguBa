import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({this.initialError, super.key});

  final String? initialError;

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _id = TextEditingController();
  final _phone = TextEditingController();
  final _password = TextEditingController();

  @override
  void initState() {
    super.initState();
    if (widget.initialError != null) {
      Future.microtask(() {
        if (mounted) {
          ScaffoldMessenger.of(context)
              .showSnackBar(SnackBar(content: Text(widget.initialError!)));
        }
      });
    }
  }

  @override
  void dispose() {
    _id.dispose();
    _phone.dispose();
    _password.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authControllerProvider);
    return Scaffold(
      body: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Icon(Icons.store, size: 64),
                const SizedBox(height: 16),
                Text(
                  'SuguBa Pro',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.headlineMedium,
                ),
                const SizedBox(height: 28),
                TextField(
                  controller: _id,
                  decoration: const InputDecoration(
                    labelText: 'Identifiant utilisateur',
                    prefixIcon: Icon(Icons.badge_outlined),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _phone,
                  keyboardType: TextInputType.phone,
                  decoration: const InputDecoration(
                    labelText: 'Téléphone',
                    prefixIcon: Icon(Icons.phone_outlined),
                  ),
                ),
                const SizedBox(height: 12),
                TextField(
                  controller: _password,
                  obscureText: true,
                  decoration: const InputDecoration(
                    labelText: 'Mot de passe',
                    prefixIcon: Icon(Icons.lock_outline),
                  ),
                  onSubmitted: (_) => ref
                      .read(authControllerProvider.notifier)
                      .login(
                        id: _id.text.trim(),
                        phone: _phone.text.trim(),
                        password: _password.text,
                      ),
                ),
                const SizedBox(height: 20),
                FilledButton(
                  onPressed: auth.isLoading
                      ? null
                      : () => ref
                            .read(authControllerProvider.notifier)
                            .login(
                              id: _id.text.trim(),
                              phone: _phone.text.trim(),
                              password: _password.text,
                            ),
                  child: Text(auth.isLoading ? 'Connexion…' : 'Se connecter'),
                ),
                if (auth.hasError) ...[
                  const SizedBox(height: 12),
                  Text(
                    auth.error is ApiException
                        ? (auth.error as ApiException).message
                        : auth.error.toString(),
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.error,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}
