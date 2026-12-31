import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:share_plus/share_plus.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';

class MerchantOrdersScreen extends ConsumerStatefulWidget {
  const MerchantOrdersScreen({required this.shopId, this.initialOrderId, super.key});
  final String shopId;
  final String? initialOrderId;
  @override
  ConsumerState<MerchantOrdersScreen> createState() =>
      _MerchantOrdersScreenState();
}

class _MerchantOrdersScreenState extends ConsumerState<MerchantOrdersScreen> {
  final _search = TextEditingController();
  List<Map<String, dynamic>> _orders = [];
  int _page = 1, _total = 0;
  int _requestId = 0;
  String _status = '', _query = '';
  String? _error;
  bool _loading = false, _working = false;

  @override
  void initState() {
    super.initState();
    Future.microtask(() async {
      await _load();
      final orderId = widget.initialOrderId;
      if (orderId != null && orderId.isNotEmpty && mounted) await _detail(orderId);
    });
  }

  @override
  void dispose() {
    _search.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    final requestId = ++_requestId;
    setState(() {
      _loading = true;
      _error = null;
      _orders = [];
      _total = 0;
    });
    try {
      final result = await ref
          .read(apiClientProvider)
          .request<Map<String, dynamic>>(
            path: '/orders',
            queryParameters: {
              'shopId': widget.shopId,
              'page': _page,
              'limit': 20,
              if (_status.isNotEmpty) 'status': _status,
              if (_query.isNotEmpty) 'q': _query,
            },
            parser: (data) => Map<String, dynamic>.from(data as Map),
          );
      if (mounted && requestId == _requestId) {
        setState(() {
          _orders = _mapList(result['items']);
          _total = _intValue(result['total']);
        });
      }
    } catch (error) {
      if (mounted && requestId == _requestId) {
        setState(() => _error = error is ApiException ? error.message : 'Impossible de charger les commandes.');
      }
    } finally {
      if (mounted && requestId == _requestId) setState(() => _loading = false);
    }
  }

  Future<void> _detail(String id) async {
    try {
      final order = await ref
          .read(apiClientProvider)
          .request<Map<String, dynamic>>(
            path: '/orders/$id',
            parser: (data) => Map<String, dynamic>.from(data as Map),
          );
      if (!mounted) return;
      final customer = _mapValue(order['customer']);
      final items = _mapList(order['items']);
      await showDialog<void>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Détails de la commande'),
          content: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Text('Commande : ${order['id']}'),
                Text('Client : ${customer['name']}'),
                Text('Statut : ${_statusLabel(order['status'] as String)}'),
                Text(
                  'Paiement choisi : ${_paymentLabel(order['paymentMethod'] as String)}',
                ),
                if (order['notes'] != null &&
                    (order['notes'] as String).isNotEmpty)
                  Text('Instructions : ${order['notes']}'),
                const Divider(),
                for (final item in items)
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '${(item['product'] as Map)['name']}',
                          style: const TextStyle(fontWeight: FontWeight.w600),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '${[(item['variant'] as Map)['size'], (item['variant'] as Map)['color']].whereType<String>().join(' / ')} · ${item['quantity']} × ${formatFcfa(_numberValue(item['unitPrice']))}',
                          softWrap: true,
                        ),
                        Align(
                          alignment: Alignment.centerRight,
                          child: Text(
                            formatFcfa(_numberValue(item['totalPrice'])),
                            style: const TextStyle(fontWeight: FontWeight.w600),
                          ),
                        ),
                      ],
                    ),
                  ),
                Text(
                  'Total : ${formatFcfa(_numberValue(order['totalAmount']))}',
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context),
              child: const Text('Fermer'),
            ),
          ],
        ),
      );
    } catch (error) {
      if (mounted) setState(() => _error = error is ApiException ? error.message : 'Impossible d’afficher le détail de cette commande.');
    }
  }

  Future<void> _changeStatus(String id, String status) async {
    if (status == 'CANCELLED') {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: const Text('Annuler cette commande ?'),
          content: const Text('Le stock sera remis à disposition.'),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Retour'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Confirmer'),
            ),
          ],
        ),
      );
      if (confirmed != true || !mounted) return;
    }
    setState(() => _working = true);
    try {
      await ref
          .read(apiClientProvider)
          .request<void>(
            method: 'PATCH',
            path: '/orders/$id/status',
            data: {'status': status},
            parser: (_) {},
          );
      await _load();
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _working = false);
    }
  }

  Future<void> _export() async {
    setState(() {
      _working = true;
      _error = null;
    });
    try {
      final csv = await ref
          .read(apiClientProvider)
          .requestText(
            path: '/orders/export',
            queryParameters: {'shopId': widget.shopId},
          );
      if (!mounted) return;
      final renderBox = context.findRenderObject();
      final origin = renderBox is RenderBox
          ? renderBox.localToGlobal(Offset.zero) & renderBox.size
          : null;
      await SharePlus.instance.share(
        ShareParams(
          files: [
            XFile.fromData(
              Uint8List.fromList(utf8.encode(csv)),
              mimeType: 'text/csv',
              name: 'commandes-suguba.csv',
            ),
          ],
          fileNameOverrides: ['commandes-suguba.csv'],
          sharePositionOrigin: origin,
        ),
      );
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } on Exception catch (error) {
      if (mounted) {
        setState(() => _error = 'Partage du fichier impossible : $error');
      }
    } finally {
      if (mounted) setState(() => _working = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final shop = ref.watch(activeShopProvider);
    final canTransition =
        PermissionChecker.isOwner(shop) ||
        hasShopPermission(shop, SugubaPermissions.changeOrderStatus);
    final canCancel =
        PermissionChecker.isOwner(shop) ||
        hasShopPermission(shop, SugubaPermissions.cancelOrder);
    return ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Row(
          children: [
            Expanded(
              child: TextField(
                controller: _search,
                decoration: const InputDecoration(
                  labelText: 'Commande, client ou produit',
                ),
                onSubmitted: (_) {
                  setState(() {
                    _query = _search.text.trim();
                    _page = 1;
                  });
                  _load();
                },
              ),
            ),
            IconButton(
              onPressed: _loading
                  ? null
                  : () {
                      setState(() {
                        _query = _search.text.trim();
                        _page = 1;
                      });
                      _load();
                    },
              icon: const Icon(Icons.search),
            ),
          ],
        ),
        Row(
          children: [
            Expanded(
              child: DropdownButton<String>(
                isExpanded: true,
                value: _status,
                items:
                    [
                          '',
                          'PENDING',
                          'CONFIRMED',
                          'DELIVERING',
                          'DELIVERED',
                          'CANCELLED',
                        ]
                        .map(
                          (status) => DropdownMenuItem(
                            value: status,
                            child: Text(
                              status.isEmpty
                                  ? 'Tous les statuts'
                                  : _statusLabel(status),
                            ),
                          ),
                        )
                        .toList(),
                onChanged: _loading
                    ? null
                    : (value) {
                        setState(() {
                          _status = value ?? '';
                          _page = 1;
                        });
                        _load();
                      },
              ),
            ),
            IconButton(
              tooltip: 'Actualiser',
              onPressed: _loading ? null : _load,
              icon: const Icon(Icons.refresh),
            ),
            IconButton(
              tooltip: 'Exporter toutes les commandes CSV',
              onPressed: _working ? null : _export,
              icon: const Icon(Icons.ios_share),
            ),
          ],
        ),
        if (_error != null)
          Text(
            _error!,
            style: TextStyle(color: Theme.of(context).colorScheme.error),
          ),
        if (_loading) const LinearProgressIndicator(),
        if (!_loading && _orders.isEmpty)
          const Text('Aucune commande sur cette page.'),
        for (final order in _orders)
          Card(
            child: ListTile(
              title: Text(
                '${formatFcfa(double.parse('${order['totalAmount']}'))} · ${_statusLabel(order['status'] as String)}',
              ),
              subtitle: Text(
                '${(order['customer'] as Map)['name']} · ${_paymentLabel(order['paymentMethod'] as String)}',
              ),
              onTap: () => _detail(order['id'] as String),
              trailing: PopupMenuButton<String>(
                enabled: !_working,
                onSelected: (status) =>
                    _changeStatus(order['id'] as String, status),
                itemBuilder: (_) {
                  final status = order['status'] as String;
                  final next = switch (status) {
                    'PENDING' => 'CONFIRMED',
                    'CONFIRMED' => 'DELIVERING',
                    'DELIVERING' => 'DELIVERED',
                    _ => null,
                  };
                  return [
                    if (canTransition && next != null)
                      PopupMenuItem(
                        value: next,
                        child: Text(_statusLabel(next)),
                      ),
                    if (canCancel &&
                        status != 'DELIVERED' &&
                        status != 'CANCELLED')
                      const PopupMenuItem(
                        value: 'CANCELLED',
                        child: Text('Annuler la commande'),
                      ),
                  ];
                },
              ),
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
            Text('Page $_page · $_total commande(s)'),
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
    );
  }
}

Map<String, dynamic> _mapValue(dynamic value) => value is Map ? Map<String, dynamic>.from(value) : <String, dynamic>{};

List<Map<String, dynamic>> _mapList(dynamic value) => value is List ? value.whereType<Map>().map((item) => Map<String, dynamic>.from(item)).toList() : <Map<String, dynamic>>[];

int _intValue(dynamic value) => value is num ? value.toInt() : int.tryParse(value?.toString() ?? '') ?? 0;

double _numberValue(dynamic value) => value is num ? value.toDouble() : double.tryParse(value?.toString() ?? '') ?? 0;

String _statusLabel(String status) => switch (status) {
  'PENDING' => 'En attente',
  'CONFIRMED' => 'Confirmée',
  'DELIVERING' => 'En livraison',
  'DELIVERED' => 'Livrée',
  'CANCELLED' => 'Annulée',
  _ => status,
};
String _paymentLabel(String method) => switch (method) {
  'CASH_ON_DELIVERY' => 'À la livraison',
  'MOBILE_MONEY' => 'Mobile Money',
  _ => method,
};
