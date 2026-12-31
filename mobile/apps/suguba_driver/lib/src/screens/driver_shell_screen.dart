// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../providers.dart';
import 'driver_dashboard_screen.dart';
import 'driver_messages_screen.dart';
import 'driver_map_home_screen.dart';

const _green = Color(0xFF147A45);

class DriverShellScreen extends ConsumerStatefulWidget {
  const DriverShellScreen({super.key});
  @override
  ConsumerState<DriverShellScreen> createState() => _DriverShellScreenState();
}

class _DriverShellScreenState extends ConsumerState<DriverShellScreen> {
  int _index = 0;

  @override
  Widget build(BuildContext context) {
    final pages = <Widget>[
      const DriverMapHomeScreen(embedded: true),
      const DriverDeliveriesScreen(),
      const DriverMessagesScreen(),
      DriverDashboardScreen(
        onOpenEarnings: () => Navigator.of(context).push(
          MaterialPageRoute<void>(builder: (_) => const _DriverEarningsScreen()),
        ),
        onOpenHistory: () => Navigator.of(context).push(
          MaterialPageRoute<void>(builder: (_) => const _DriverHistoryScreen()),
        ),
      ),
      const _DriverEarningsScreen(),
      const _DriverHistoryScreen(),
    ];
    return Scaffold(
      body: IndexedStack(index: _index, children: pages),
      bottomNavigationBar: NavigationBar(
        selectedIndex: _index,
        onDestinationSelected: (value) => setState(() => _index = value),
        height: 68,
        labelBehavior: NavigationDestinationLabelBehavior.alwaysShow,
        indicatorColor: _green.withValues(alpha: .10),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Accueil'),
          NavigationDestination(icon: Icon(Icons.delivery_dining_outlined), selectedIcon: Icon(Icons.delivery_dining), label: 'Courses'),
          NavigationDestination(icon: Icon(Icons.chat_bubble_outline), selectedIcon: Icon(Icons.chat_bubble), label: 'Messages'),
          NavigationDestination(icon: Icon(Icons.person_outline), selectedIcon: Icon(Icons.person), label: 'Profil'),
        ],
      ),
    );
  }
}

class _DriverEarningsScreen extends StatelessWidget {
  const _DriverEarningsScreen();

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Mes gains & portefeuille')),
    body: ListView(padding: const EdgeInsets.all(16), children: [
      Container(
        padding: const EdgeInsets.all(20),
        decoration: BoxDecoration(
          gradient: const LinearGradient(colors: [_green, Color(0xFF23965B)]),
          borderRadius: BorderRadius.circular(18),
        ),
        child: const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('PORTFEUILLE LIVREUR', style: TextStyle(color: Colors.white70, fontWeight: FontWeight.w600)),
          SizedBox(height: 12),
          Text('Vos gains apparaîtront ici', style: TextStyle(color: Colors.white, fontSize: 21, fontWeight: FontWeight.bold)),
          SizedBox(height: 8),
          Text('Le calcul et le versement des rémunérations livreur doivent être connectés au service financier avant d’afficher un solde.', style: TextStyle(color: Colors.white)),
        ]),
      ),
      const SizedBox(height: 14),
      Card(child: ListTile(
        leading: const Icon(Icons.verified_user_outlined, color: _green),
        title: const Text('Aucun montant simulé'),
        subtitle: const Text('Les gains, bonus et retraits ne seront affichés qu’à partir de données confirmées par le serveur.'),
      )),
      const SizedBox(height: 8),
      Card(child: ListTile(
        leading: const Icon(Icons.payments_outlined),
        title: const Text('Mode de rémunération'),
        subtitle: const Text('Le barème de rémunération livreur n’est pas encore disponible dans le service financier.'),
      )),
      Card(child: const ListTile(
        leading: Icon(Icons.support_agent_outlined),
        title: Text('Validation des gains'),
        subtitle: Text('Les montants restent soumis à vérification avant leur mise à disposition.'),
      )),
    ]),
  );
}

class _DriverHistoryScreen extends ConsumerStatefulWidget {
  const _DriverHistoryScreen();
  @override
  ConsumerState<_DriverHistoryScreen> createState() => _DriverHistoryScreenState();
}

class _DriverHistoryScreenState extends ConsumerState<_DriverHistoryScreen> {
  bool _loading = true;
  String? _error;
  List<Map<String, dynamic>> _orders = const [];
  String _filter = 'ALL';

  @override
  void initState() { super.initState(); Future.microtask(_load); }

  Future<void> _load() async {
    setState(() { _loading = true; _error = null; });
    try {
      final result = await ref.read(driverApiClientProvider).request<Map<String, dynamic>>(
        path: '/orders',
        queryParameters: const {'page': 1, 'limit': 100},
        parser: (data) => Map<String, dynamic>.from(data as Map),
      );
      final rows = (result['items'] as List? ?? const [])
        .whereType<Map>()
        .map((item) => Map<String, dynamic>.from(item))
        .where((item) => const ['DELIVERED', 'CANCELLED', 'REFUNDED', 'PARTIALLY_REFUNDED'].contains(item['status']))
        .toList();
      if (mounted) setState(() => _orders = rows);
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  String _shortId(String id) => id.length > 8 ? id.substring(id.length - 8).toUpperCase() : id.toUpperCase();
  String _date(dynamic value) {
    final date = DateTime.tryParse(value?.toString() ?? '')?.toLocal();
    if (date == null) return 'Date non disponible';
    return '${date.day.toString().padLeft(2, '0')}/${date.month.toString().padLeft(2, '0')} · ${date.hour.toString().padLeft(2, '0')}:${date.minute.toString().padLeft(2, '0')}';
  }

  @override
  Widget build(BuildContext context) {
    final filtered = _orders.where((order) => _filter == 'ALL' || order['status'] == _filter).toList();
    return Scaffold(
      appBar: AppBar(title: const Text('Historique des courses'), actions: [
        IconButton(onPressed: _loading ? null : _load, tooltip: 'Actualiser', icon: const Icon(Icons.refresh)),
      ]),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(padding: const EdgeInsets.all(14), children: [
          Card(child: Padding(padding: const EdgeInsets.all(14), child: Row(children: [
            Expanded(child: _HistoryMetric(label: 'Courses terminées', value: '${_orders.where((o) => o['status'] == 'DELIVERED').length}')),
            Expanded(child: _HistoryMetric(label: 'Annulées', value: '${_orders.where((o) => o['status'] == 'CANCELLED').length}')),
            Expanded(child: _HistoryMetric(label: 'Total affiché', value: '${_orders.length}')),
          ]))),
          const SizedBox(height: 10),
          Wrap(spacing: 8, children: [
            _filterChip('Toutes', 'ALL'),
            _filterChip('Terminées', 'DELIVERED'),
            _filterChip('Annulées', 'CANCELLED'),
          ]),
          if (_loading && _orders.isEmpty) const Padding(padding: EdgeInsets.all(36), child: Center(child: CircularProgressIndicator())),
          if (_error != null) Card(child: ListTile(leading: const Icon(Icons.cloud_off), title: const Text('Historique indisponible'), subtitle: Text(_error!), trailing: IconButton(onPressed: _load, icon: const Icon(Icons.refresh)))),
          if (!_loading && filtered.isEmpty && _error == null)
            const Padding(padding: EdgeInsets.all(32), child: Column(children: [
              Icon(Icons.history, size: 42, color: Colors.black38),
              SizedBox(height: 10),
              Text('Aucune course dans cette catégorie.', textAlign: TextAlign.center),
            ])),
          for (final order in filtered) _historyCard(order),
        ]),
      ),
    );
  }

  Widget _filterChip(String label, String value) => ChoiceChip(
    label: Text(label), selected: _filter == value,
    onSelected: (_) => setState(() => _filter = value),
    selectedColor: _green.withValues(alpha: .14),
  );

  Widget _historyCard(Map<String, dynamic> order) {
    final shop = order['shop'] is Map ? Map<String, dynamic>.from(order['shop'] as Map) : <String, dynamic>{};
    final address = [order['deliveryNeighborhood'], order['deliveryAddress']]
      .where((part) => part != null && part.toString().trim().isNotEmpty).join(' · ');
    final status = order['status']?.toString() ?? '';
    final delivered = status == 'DELIVERED';
    return Card(
      margin: const EdgeInsets.only(top: 9),
      child: Padding(padding: const EdgeInsets.all(13), child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Row(children: [
          Expanded(child: Text('CMD-${_shortId(order['id']?.toString() ?? '')}', style: const TextStyle(fontWeight: FontWeight.bold))),
          Container(padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
            decoration: BoxDecoration(color: delivered ? const Color(0xFFE4F4E9) : const Color(0xFFFFF2D9), borderRadius: BorderRadius.circular(20)),
            child: Text(delivered ? 'Terminée' : 'Annulée', style: TextStyle(color: delivered ? _green : const Color(0xFF956A13), fontSize: 12, fontWeight: FontWeight.w600))),
        ]),
        const SizedBox(height: 7),
        Text(shop['name']?.toString() ?? 'Boutique'),
        if (address.isNotEmpty) Text(address, style: const TextStyle(color: Colors.black54)),
        const SizedBox(height: 8),
        Row(children: [
          const Icon(Icons.schedule, size: 15, color: Colors.black54),
          const SizedBox(width: 5),
          Text(_date(order['updatedAt'] ?? order['createdAt']), style: const TextStyle(color: Colors.black54, fontSize: 12)),
          const Spacer(),
          Text('Paiement : ${order['paymentMethod'] ?? '—'}', style: const TextStyle(fontSize: 12)),
        ]),
      ])),
    );
  }
}

class _HistoryMetric extends StatelessWidget {
  const _HistoryMetric({required this.label, required this.value});
  final String label, value;
  @override
  Widget build(BuildContext context) => Column(children: [
    Text(value, style: const TextStyle(fontSize: 20, fontWeight: FontWeight.bold, color: _green)),
    const SizedBox(height: 3),
    Text(label, textAlign: TextAlign.center, style: const TextStyle(fontSize: 11, color: Colors.black54)),
  ]);
}
