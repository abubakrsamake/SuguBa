import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';
import '../session.dart';

class FavoritesScreen extends ConsumerStatefulWidget {
  const FavoritesScreen({super.key});
  @override
  ConsumerState<FavoritesScreen> createState() => _FavoritesScreenState();
}

class _FavoritesScreenState extends ConsumerState<FavoritesScreen> {
  List<Product> _items = [];
  int _page = 1;
  int _total = 0;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    if (!await requireClientSession(context, ref) || !mounted) {
      if (mounted) setState(() => _loading = false);
      return;
    }
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final result = await ref
          .read(apiClientProvider)
          .request<Map<String, dynamic>>(
            path: '/favorites',
            queryParameters: {'page': _page, 'limit': 20},
            parser: (data) => Map<String, dynamic>.from(data as Map),
          );
      if (mounted) {
        setState(() {
          _items = (result['items'] as List)
              .map((e) => Product.fromJson(Map<String, dynamic>.from(e as Map)))
              .toList();
          _total = (result['total'] as num).toInt();
        });
      }
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _remove(String id) async {
    try {
      await ref
          .read(apiClientProvider)
          .request<void>(
            path: '/favorites/$id',
            method: 'DELETE',
            parser: (_) {},
          );
      await _load();
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Favoris'),
      actions: [
        IconButton(
          onPressed: _loading ? null : _load,
          icon: const Icon(Icons.refresh),
        ),
      ],
    ),
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (_loading) const LinearProgressIndicator(),
        if (_error != null) Text(_error!),
        if (!_loading && _error == null && _items.isEmpty)
          const Text('Aucun favori sur cette page.'),
        for (final product in _items)
          ListTile(
            title: Text(product.name),
            onTap: () => context.push('/products/${product.id}'),
            trailing: IconButton(
              icon: const Icon(Icons.delete_outline),
              onPressed: () => _remove(product.id),
            ),
          ),
        Row(
          children: [
            TextButton(
              onPressed: _loading || _page <= 1
                  ? null
                  : () {
                      setState(() => _page--);
                      _load();
                    },
              child: const Text('Précédent'),
            ),
            Text('Page $_page'),
            TextButton(
              onPressed: _loading || _page * 20 >= _total
                  ? null
                  : () {
                      setState(() => _page++);
                      _load();
                    },
              child: const Text('Suivant'),
            ),
          ],
        ),
      ],
    ),
  );
}
