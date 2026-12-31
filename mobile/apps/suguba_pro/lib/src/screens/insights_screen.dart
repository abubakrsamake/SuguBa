import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';

typedef _ReportQuery = ({String shopId, int days});

final _reportProvider = FutureProvider.autoDispose
    .family<Map<String, dynamic>, _ReportQuery>((ref, query) {
      return ref
          .read(apiClientProvider)
          .request(
            path: '/analytics/shops/${query.shopId}',
            queryParameters: {'days': query.days},
            parser: (data) => Map<String, dynamic>.from(data as Map),
          );
    });

class InsightsScreen extends ConsumerStatefulWidget {
  const InsightsScreen({required this.shopId, super.key});
  final String shopId;
  @override
  ConsumerState<InsightsScreen> createState() => _InsightsScreenState();
}

class _InsightsScreenState extends ConsumerState<InsightsScreen> {
  int _days = 30;

  @override
  Widget build(BuildContext context) {
    final query = (shopId: widget.shopId, days: _days);
    final report = ref.watch(_reportProvider(query));
    return Scaffold(
      body: report.when(
      loading: () => const Center(child: CircularProgressIndicator()),
      error: (error, _) => Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(
              error is ApiException
                  ? error.message
                  : 'Statistiques indisponibles.',
            ),
            TextButton(
              onPressed: () => ref.invalidate(_reportProvider(query)),
              child: const Text('Réessayer'),
            ),
          ],
        ),
      ),
      data: (data) {
        final summary = _mapValue(data['summary']);
        final daily = _mapList(data['daily']);
        final statuses = _mapList(data['status']);
        final payments = _mapList(data['payments']);
        final products = _mapList(data['topProducts']);
        final salesCount = _intValue(summary['salesOrders']);
        final volume = _doubleValue(summary['salesVolume']);
        return RefreshIndicator(
          onRefresh: () => ref.refresh(_reportProvider(query).future),
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Wrap(
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 12,
                runSpacing: 8,
                children: [
                  Text(
                    'Tableau de bord',
                    style: Theme.of(context).textTheme.titleLarge,
                  ),
                  DropdownButton<int>(
                    value: _days,
                    items: [7, 30, 90]
                        .map(
                          (days) => DropdownMenuItem(
                            value: days,
                            child: Text('$days jours'),
                          ),
                        )
                        .toList(),
                    onChanged: (value) {
                      if (value != null) setState(() => _days = value);
                    },
                  ),
                ],
              ),
              const Text(
                'Jours UTC selon la date de création et le statut actuel. Le volume confirmé inclut les commandes confirmées, en livraison et livrées ; il ne représente pas un encaissement. Stock et catalogue : état actuel.',
              ),
              const SizedBox(height: 12),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  _Metric('Volume confirmé', formatFcfa(volume)),
                  _Metric('Commandes confirmées', '$salesCount'),
                  _Metric('Commandes créées', '${_intValue(summary['orders'])}'),
                  _Metric(
                    'Panier moyen confirmé',
                    formatFcfa(salesCount == 0 ? 0 : volume / salesCount),
                  ),
                  _Metric('Produits', '${_intValue(summary['products'])}'),
                  _Metric('Ruptures', '${_intValue(summary['outOfStock'])}'),
                  _Metric('Stock faible', '${_intValue(summary['lowStock'])}'),
                ],
              ),
              _History(
                title: 'Volume confirmé par jour',
                daily: daily,
                metric: 'volume',
                monetary: true,
              ),
              _History(
                title: 'Commandes créées par jour',
                daily: daily,
                metric: 'orders',
              ),
              _Bars(
                title: 'Statuts des commandes',
                rows: statuses
                    .map(
                      (row) => (
                        label: _statusLabel(_stringValue(row['status'])),
                        value: _doubleValue(row['count']),
                        detail: '${row['count']}',
                      ),
                    )
                    .toList(),
              ),
              _Bars(
                title: 'Modes de paiement choisis',
                rows: payments
                    .map(
                      (row) => (
                        label: _paymentLabel(_stringValue(row['method'])),
                        value: _doubleValue(row['count']),
                        detail:
                            '${_intValue(row['count'])} · ${formatFcfa(_doubleValue(row['volume']))}',
                      ),
                    )
                    .toList(),
              ),
              _Bars(
                title: 'Produits les plus commandés',
                rows: products
                    .map(
                      (row) => (
                        label: _stringValue(row['name'], fallback: 'Produit'),
                        value: _doubleValue(row['quantity']),
                        detail:
                            '${_doubleValue(row['quantity'])} unité(s) · ${formatFcfa(_doubleValue(row['volume']))}',
                      ),
                    )
                    .toList(),
              ),
              _Bars(
                title: 'Stock des variantes',
                rows: [
                  (
                    label: 'Rupture',
                    value: _doubleValue(summary['outOfStock']),
                    detail: '${summary['outOfStock']}',
                  ),
                  (
                    label: 'Stock faible',
                    value: _doubleValue(summary['lowStock']),
                    detail: '${summary['lowStock']}',
                  ),
                ],
              ),
            ],
          ),
        );
      },
      ),
    );
  }
}

Map<String, dynamic> _mapValue(dynamic value) => value is Map ? Map<String, dynamic>.from(value) : <String, dynamic>{};

List<Map<String, dynamic>> _mapList(dynamic value) => value is List ? value.whereType<Map>().map((item) => Map<String, dynamic>.from(item)).toList() : <Map<String, dynamic>>[];

double _doubleValue(dynamic value) => value is num ? value.toDouble() : double.tryParse(value?.toString() ?? '') ?? 0;

int _intValue(dynamic value) => value is num ? value.toInt() : int.tryParse(value?.toString() ?? '') ?? 0;

String _stringValue(dynamic value, {String fallback = '—'}) => value is String && value.isNotEmpty ? value : fallback;

String _statusLabel(String status) => switch (status) {
  'PENDING' => 'En attente',
  'CONFIRMED' => 'Confirmées',
  'DELIVERING' => 'En livraison',
  'DELIVERED' => 'Livrées',
  'CANCELLED' => 'Annulées',
  _ => status,
};
String _paymentLabel(String method) => switch (method) {
  'CASH_ON_DELIVERY' => 'À la livraison',
  'MOBILE_MONEY' => 'Mobile Money',
  _ => method,
};

class _Metric extends StatelessWidget {
  const _Metric(this.label, this.value);
  final String label, value;
  @override
  Widget build(BuildContext context) => SizedBox(
    width: 165,
    child: Card(
      child: Padding(
        padding: const EdgeInsets.all(12),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label),
            const SizedBox(height: 4),
            Text(value, style: Theme.of(context).textTheme.titleMedium),
          ],
        ),
      ),
    ),
  );
}

class _Bars extends StatelessWidget {
  const _Bars({required this.title, required this.rows});
  final String title;
  final List<({String label, double value, String detail})> rows;
  @override
  Widget build(BuildContext context) {
    final max = rows.fold<double>(
      1,
      (current, row) => row.value > current ? row.value : current,
    );
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: Theme.of(context).textTheme.titleMedium),
            if (rows.isEmpty) const Text('Aucune donnée pour cette période.'),
            for (final row in rows)
              Padding(
                padding: const EdgeInsets.only(top: 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(child: Text(row.label, softWrap: true)),
                        const SizedBox(width: 8),
                        Flexible(
                          child: Text(
                            row.detail,
                            textAlign: TextAlign.end,
                            softWrap: true,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    LinearProgressIndicator(
                      value: row.value / max,
                      minHeight: 8,
                    ),
                  ],
                ),
              ),
          ],
        ),
      ),
    );
  }
}

class _History extends StatelessWidget {
  const _History({
    required this.title,
    required this.daily,
    required this.metric,
    this.monetary = false,
  });
  final String title, metric;
  final List<Map<String, dynamic>> daily;
  final bool monetary;
  @override
  Widget build(BuildContext context) {
    final max = daily.fold<double>(1, (current, row) {
      final value = _doubleValue(row[metric]);
      return value > current ? value : current;
    });
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(title, style: Theme.of(context).textTheme.titleMedium),
            const SizedBox(height: 12),
            SizedBox(
              height: 110,
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: daily.map((row) {
                  final value = _doubleValue(row[metric]);
                  final label = monetary
                      ? formatFcfa(value)
                      : '${value.toInt()}';
                  return Expanded(
                    child: Tooltip(
                      message: '${row['date']} : $label',
                      child: Semantics(
                        label: '${row['date']} : $label',
                        child: Padding(
                          padding: const EdgeInsets.symmetric(horizontal: 0.5),
                          child: FractionallySizedBox(
                            heightFactor: value / max,
                            child: Container(
                              color: Theme.of(context).colorScheme.primary,
                            ),
                          ),
                        ),
                      ),
                    ),
                  );
                }).toList(),
              ),
            ),
            if (daily.isNotEmpty)
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text('${daily.first['date']}'),
                  Text('${daily.last['date']}'),
                ],
              ),
          ],
        ),
      ),
    );
  }
}
