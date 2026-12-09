import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';

class StockAlertsScreen extends ConsumerStatefulWidget {
  const StockAlertsScreen({required this.shopId, super.key});
  final String shopId;
  @override
  ConsumerState<StockAlertsScreen> createState() => _StockAlertsScreenState();
}

class _StockAlertsScreenState extends ConsumerState<StockAlertsScreen> {
  List<Map<String, dynamic>> _items = [];
  int _page = 1, _total = 0, _threshold = 0;
  bool _loading = false, _loaded = false;
  String? _error;

  @override
  void initState() {
    super.initState();
    Future.microtask(_load);
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await ref
          .read(apiClientProvider)
          .request<Map<String, dynamic>>(
            path: '/shops/${widget.shopId}/stock-alerts',
            queryParameters: {'page': _page, 'limit': 20},
            parser: (data) => Map<String, dynamic>.from(data as Map),
          );
      if (mounted) {
        setState(() {
          _items = (data['items'] as List)
              .map((e) => Map<String, dynamic>.from(e as Map))
              .toList();
          _total = (data['total'] as num).toInt();
          _threshold = (data['threshold'] as num).toInt();
          _loaded = true;
        });
      }
    } on ApiException catch (error) {
      if (mounted) {
        setState(() {
          _error = error.message;
          _items = [];
          _total = 0;
          _loaded = false;
        });
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Alertes de stock'),
      actions: [
        IconButton(
          onPressed: _loading ? null : _load,
          tooltip: 'Actualiser',
          icon: const Icon(Icons.refresh),
        ),
      ],
    ),
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (_loaded)
          Text(
            'Seuil : $_threshold unité(s) par variante. Modifiable dans le profil de boutique.',
          ),
        if (_loading) const LinearProgressIndicator(),
        if (_error != null)
          Text(
            _error!,
            style: TextStyle(color: Theme.of(context).colorScheme.error),
          ),
        if (!_loading && _error == null && _items.isEmpty)
          const Text('Aucune alerte sur cette page.'),
        for (final item in _items)
          ListTile(
            title: Text('${(item['product'] as Map)['name']}'),
            subtitle: Text(
              [
                item['size'],
                item['color'],
                item['sku'],
              ].whereType<String>().join(' / '),
            ),
            trailing: Text(
              (item['stockQty'] as num).toInt() == 0
                  ? 'Rupture'
                  : 'Stock : ${item['stockQty']}',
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
            Text('Page $_page · $_total alerte(s)'),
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
