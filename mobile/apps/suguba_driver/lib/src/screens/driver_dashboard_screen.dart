
import 'dart:async';
import 'dart:typed_data';
import 'package:dio/dio.dart';
import 'package:url_launcher/url_launcher.dart';
import 'package:file_picker/file_picker.dart';
import 'package:image_picker/image_picker.dart';
import 'package:signature/signature.dart';
import 'package:geolocator/geolocator.dart';
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../providers.dart';
import 'cash_collections_screen.dart';
import 'driver_messages_screen.dart';

const _types = <String, String>{
  'IDENTITY_CARD': 'Pièce d’identité', 'DRIVING_LICENSE': 'Permis de conduire',
  'PROFILE_PHOTO': 'Photo du livreur', 'PROOF_OF_ADDRESS': 'Justificatif de domicile',
  'VEHICLE_DOCUMENT': 'Document du véhicule', 'OTHER': 'Autre document',
};
class DriverDashboardScreen extends ConsumerStatefulWidget {
  const DriverDashboardScreen({
    super.key,
    this.onOpenEarnings,
    this.onOpenHistory,
  });

  final VoidCallback? onOpenEarnings;
  final VoidCallback? onOpenHistory;

  @override
  ConsumerState<DriverDashboardScreen> createState() => _DriverDashboardScreenState();
}
class _DriverDashboardScreenState extends ConsumerState<DriverDashboardScreen> with WidgetsBindingObserver {
  Timer? _proofSyncTimer;
  final Set<String> _reportedFailedProofIds = <String>{};
  int _reportedPendingProofCount = 0;
  String _selectedType = 'IDENTITY_CARD';
  bool _uploading = false;
  bool? _available;
  bool _availabilityUpdating = false;
  String? _uploadError;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _available = ref.read(driverAuthProvider).valueOrNull?.available ?? false;
    Future.microtask(_resumeActiveDeliveryTracking);
    Future.microtask(_syncQueuedDeliveryProofs);
    _proofSyncTimer = Timer.periodic(const Duration(seconds: 30), (_) => _syncQueuedDeliveryProofs());
  }

  Future<void> _resumeActiveDeliveryTracking() async {
    try {
      const pageSize = 100;
      var page = 1;
      var total = 0;
      var hasActiveDelivery = false;
      do {
        final result = await ref.read(driverApiClientProvider).request<Map<String, dynamic>>(
          path: '/orders',
          queryParameters: {'page': page, 'limit': pageSize},
          parser: (data) => Map<String, dynamic>.from(data as Map),
        );
        final orders = result['items'] as List? ?? const [];
        total = (result['total'] as num?)?.toInt() ?? orders.length;
        hasActiveDelivery = orders.any((raw) =>
          raw is Map && raw['status'] == 'DELIVERING');
        page += 1;
      } while (!hasActiveDelivery && (page - 1) * pageSize < total);
      final tracking = ref.read(driverLocationTrackingProvider);
      if (hasActiveDelivery) {
        await tracking.start();
      } else {
        await tracking.stop();
      }
    } catch (error) {
      debugPrint('Impossible de restaurer le suivi GPS actif : $error');
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _syncQueuedDeliveryProofs();
  }

  Future<void> _syncQueuedDeliveryProofs() async {
    try {
      final queue = ref.read(deliveryProofQueueProvider);
      final result = await queue.flush();
      if (result.sent > 0) debugPrint('SuguBa: ${result.sent} preuve(s) de livraison synchronisée(s).');
      if (mounted && result.pending != _reportedPendingProofCount) {
        _reportedPendingProofCount = result.pending;
        if (result.pending > 0) {
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(
            content: Text('${result.pending} preuve(s) de livraison attendent une connexion réseau.'),
          ));
        }
      }
      final failedItems = (await queue.readAll()).where((item) => item.isFailed);
      for (final item in failedItems) {
        if (_reportedFailedProofIds.add(item.id) && mounted) {
          final orderLabel = item.orderId.length > 8 ? item.orderId.substring(0, 8) : item.orderId;
          ScaffoldMessenger.of(context).showSnackBar(SnackBar(
            content: Text('Preuve de la commande $orderLabel bloquée : ${item.lastError ?? 'vérification nécessaire'}.'),
            duration: const Duration(seconds: 8),
          ));
        }
      }
    } catch (error) {
      debugPrint('SuguBa delivery proof queue unavailable: $error');
    }
  }

  @override
  void dispose() {
    _proofSyncTimer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  Future<void> _setAvailability(bool available) async {
    if (_availabilityUpdating) return;
    final previous = _available ?? false;
    setState(() { _availabilityUpdating = true; _available = available; });
    try {
      await ref.read(driverApiClientProvider).request<Map<String, dynamic>>(
        method: 'PATCH',
        path: '/drivers/me/availability',
        data: {'available': available},
        parser: (data) => Map<String, dynamic>.from(data as Map),
      );
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
          content: Text(available ? 'Vous êtes disponible pour les livraisons.' : 'Vous êtes maintenant indisponible.'),
        ));
      }
    } catch (error) {
      if (mounted) {
        setState(() => _available = previous);
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
      }
    } finally {
      if (mounted) setState(() => _availabilityUpdating = false);
    }
  }

  Future<void> _upload() async {
    final selection = await FilePicker.platform.pickFiles(type: FileType.custom,
      allowedExtensions: const ['pdf', 'jpg', 'jpeg', 'png']);
    if (selection == null || selection.files.isEmpty) return;
    final file = selection.files.single, path = selection.files.single.path;
    if (path == null) { setState(() => _uploadError = 'Impossible de lire ce fichier local.'); return; }
    if (file.size > 10 * 1024 * 1024) { setState(() => _uploadError = 'Le fichier dépasse la limite de 10 Mo.'); return; }
    setState(() { _uploading = true; _uploadError = null; });
    try {
      final api = ref.read(driverApiClientProvider);
      await api.request<Map<String, dynamic>>(method: 'POST', path: '/drivers/me/documents',
        data: FormData.fromMap({'type': _selectedType, 'file': await MultipartFile.fromFile(path, filename: file.name)}),
        parser: (data) => Map<String, dynamic>.from(data as Map));
      ref.invalidate(driverDocumentsProvider);
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Document transmis pour vérification.')));
    } catch (error) { if (mounted) setState(() => _uploadError = error.toString()); }
    finally { if (mounted) setState(() => _uploading = false); }
  }
  @override
  Widget build(BuildContext context) {
    final session = ref.watch(driverAuthProvider).valueOrNull;
    final documents = ref.watch(driverDocumentsProvider);
    return Scaffold(appBar: AppBar(title: const Text('Mon profil'),
      actions: [
        IconButton(
          tooltip: 'Actualiser le profil',
          onPressed: () {
            ref.invalidate(driverDocumentsProvider);
          },
          icon: const Icon(Icons.refresh),
        ),
        IconButton(tooltip: 'Déconnexion', onPressed: () => ref.read(driverAuthProvider.notifier).logout(), icon: const Icon(Icons.logout)),
      ]),
      body: RefreshIndicator(onRefresh: () async => ref.invalidate(driverDocumentsProvider),
        child: ListView(padding: const EdgeInsets.all(16), children: [
          Card(child: ListTile(leading: const CircleAvatar(child: Icon(Icons.person_outline)),
            title: Text(session?.name ?? 'Livreur'), subtitle: Text(session?.phone ?? ''),
            trailing: Chip(label: Text(session?.status ?? '')))),
          const SizedBox(height: 12),
          Card(child: SwitchListTile(
            secondary: Icon(_available == true ? Icons.check_circle_outline : Icons.pause_circle_outline),
            title: const Text('Disponible pour les livraisons'),
            subtitle: Text(_available == true
              ? 'Vous pouvez recevoir de nouvelles affectations.'
              : 'Vous ne recevrez pas de nouvelles affectations.'),
            value: _available ?? (session?.available ?? false),
            onChanged: _availabilityUpdating ? null : _setAvailability,
          )),
          const SizedBox(height: 18),
          Text('Mon espace livreur', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
          const SizedBox(height: 8),
          if (widget.onOpenEarnings != null)
            Card(margin: const EdgeInsets.only(bottom: 8), child: ListTile(
              leading: const Icon(Icons.account_balance_wallet_outlined, color: Color(0xFF147A45)),
              title: const Text('Mes gains'),
              subtitle: const Text('Consulter mes rémunérations et mon portefeuille'),
              trailing: const Icon(Icons.chevron_right),
              onTap: widget.onOpenEarnings,
            )),
          if (widget.onOpenHistory != null)
            Card(margin: const EdgeInsets.only(bottom: 8), child: ListTile(
              leading: const Icon(Icons.history, color: Color(0xFF147A45)),
              title: const Text('Historique des courses'),
              subtitle: const Text('Retrouver les livraisons terminées et annulées'),
              trailing: const Icon(Icons.chevron_right),
              onTap: widget.onOpenHistory,
            )),
          Card(margin: const EdgeInsets.only(bottom: 8), child: ListTile(
            leading: const Icon(Icons.local_shipping_outlined, color: Color(0xFF147A45)),
            title: const Text('Mes livraisons'),
            subtitle: const Text('Voir les courses affectées et leur avancement'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const DriverDeliveriesScreen())),
          )),
          Card(margin: const EdgeInsets.only(bottom: 8), child: ListTile(
            leading: const Icon(Icons.payments_outlined, color: Color(0xFF147A45)),
            title: const Text('Collectes espèces (COD)'),
            subtitle: const Text('Suivre les encaissements à remettre'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const CashCollectionsScreen())),
          )),
          Card(margin: const EdgeInsets.only(bottom: 8), child: ListTile(
            leading: const Icon(Icons.chat_bubble_outline, color: Color(0xFF147A45)),
            title: const Text('Mes messages'),
            subtitle: const Text('Accéder aux discussions de livraison'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(builder: (_) => const DriverMessagesScreen())),
          )),
          const SizedBox(height: 12),
          Text('Documents et justificatifs', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800)),
          const SizedBox(height: 8),
          Text('Déposer un document', style: Theme.of(context).textTheme.titleMedium),
          const SizedBox(height: 8), const Text('PDF, JPG ou PNG · 10 Mo maximum. Après un refus, vous pouvez transmettre une nouvelle version ; l’historique précédent est conservé.'),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(initialValue: _selectedType,
            decoration: const InputDecoration(labelText: 'Type de justificatif', border: OutlineInputBorder()),
            items: _types.entries.map((e) => DropdownMenuItem(value: e.key, child: Text(e.value))).toList(),
            onChanged: _uploading ? null : (v) { if (v != null) setState(() => _selectedType = v); }),
          const SizedBox(height: 12),
          FilledButton.icon(onPressed: _uploading ? null : _upload,
            icon: _uploading ? const SizedBox(height: 18, width: 18, child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.upload_file),
            label: Text(_uploading ? 'Envoi en cours…' : 'Choisir et envoyer')),
          if (_uploadError != null) ...[const SizedBox(height: 8), Text(_uploadError!, style: TextStyle(color: Theme.of(context).colorScheme.error))],
          const SizedBox(height: 24),
          Row(children: [Expanded(child: Text('Historique des documents', style: Theme.of(context).textTheme.titleLarge)),
            IconButton(tooltip: 'Actualiser', onPressed: () => ref.invalidate(driverDocumentsProvider), icon: const Icon(Icons.refresh))]),
          documents.when(loading: () => const Padding(padding: EdgeInsets.all(24), child: Center(child: CircularProgressIndicator())),
            error: (error, _) => Card(child: Padding(padding: const EdgeInsets.all(16), child: Text('Chargement impossible : $error'))),
            data: (items) => items.isEmpty
              ? const Card(child: Padding(padding: EdgeInsets.all(20), child: Text('Aucun justificatif transmis pour le moment.')))
              : Column(children: items.map((d) => _DocumentTile(document: d)).toList())),
        ])));
  }
}
class _DocumentTile extends StatelessWidget {
  const _DocumentTile({required this.document});
  final DriverDocument document;
  @override
  Widget build(BuildContext context) {
    final Color color = document.status == 'APPROVED' ? Colors.green : document.status == 'REJECTED' ? Colors.red : Colors.orange;
    final label = document.status == 'APPROVED' ? 'Validé' : document.status == 'REJECTED' ? 'Refusé' : 'À examiner';
    return Card(margin: const EdgeInsets.only(bottom: 10), child: ListTile(
      leading: const Icon(Icons.description_outlined),
      title: Text(_types[document.type] ?? document.type),
      subtitle: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(document.originalName), Text('${(document.size / 1048576).toStringAsFixed(2)} Mo'),
        if (document.reviewNote?.isNotEmpty == true) Text('Motif / note : ${document.reviewNote!}'),
        Text('Déposé le ${_date(document.createdAt)}'),
      ]),
      trailing: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
        Icon(Icons.circle, size: 10, color: color), const SizedBox(height: 4), Text(label, style: TextStyle(color: color)),
      ]), isThreeLine: true));
  }
  String _date(DateTime d) => '${d.day.toString().padLeft(2, '0')}/${d.month.toString().padLeft(2, '0')}/${d.year}';
}


class _DeliveryAttestationDialog extends StatefulWidget {
  const _DeliveryAttestationDialog();

  @override
  State<_DeliveryAttestationDialog> createState() => _DeliveryAttestationDialogState();
}

class _DeliveryAttestationDialogState extends State<_DeliveryAttestationDialog> {
  final _controller = TextEditingController();
  final _formKey = GlobalKey<FormState>();

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Attestation de dépôt'),
    content: Form(
      key: _formKey,
      child: TextFormField(
        controller: _controller,
        autofocus: true,
        minLines: 3,
        maxLines: 5,
        maxLength: 2000,
        decoration: const InputDecoration(
          labelText: 'Décrivez où et comment la commande a été déposée',
          border: OutlineInputBorder(),
        ),
        validator: (value) => (value?.trim().length ?? 0) >= 20
          ? null : 'L’attestation doit contenir au moins 20 caractères.',
      ),
    ),
    actions: [
      TextButton(onPressed: () => Navigator.pop(context), child: const Text('Annuler')),
      FilledButton(
        onPressed: () {
          if (_formKey.currentState!.validate()) {
            Navigator.pop(context, _controller.text.trim());
          }
        },
        child: const Text('Attester et envoyer'),
      ),
    ],
  );
}

class _DriverOrder {
  const _DriverOrder({required this.id, required this.status, required this.shopName,
    required this.customerName, required this.paymentMethod, required this.totalAmount,
    required this.deliveryAddress, required this.deliveryNeighborhood,
    required this.deliveryLatitude, required this.deliveryLongitude});
  factory _DriverOrder.fromJson(Map<String, dynamic> json) {
    int amount(dynamic value) => value is num ? value.toInt() : int.tryParse(value?.toString() ?? '') ?? 0;
    final shop = Map<String, dynamic>.from(json['shop'] as Map? ?? const {});
    final customer = Map<String, dynamic>.from(json['customer'] as Map? ?? const {});
    return _DriverOrder(
      id: json['id'] as String,
      status: json['status'] as String? ?? 'UNKNOWN',
      shopName: shop['name'] as String? ?? 'Boutique',
      customerName: customer['name'] as String? ?? 'Client',
      paymentMethod: json['paymentMethod'] as String? ?? '',
      totalAmount: amount(json['totalAmount']),
      deliveryAddress: json['deliveryAddress'] as String? ?? '',
      deliveryNeighborhood: json['deliveryNeighborhood'] as String? ?? '',
      deliveryLatitude: (json['deliveryLatitude'] as num?)?.toDouble(),
      deliveryLongitude: (json['deliveryLongitude'] as num?)?.toDouble(),
    );
  }
  final String id, status, shopName, customerName, paymentMethod;
  final String deliveryAddress, deliveryNeighborhood;
  final double? deliveryLatitude, deliveryLongitude;
  final int totalAmount;
}

class DriverDeliveriesScreen extends ConsumerStatefulWidget {
  const DriverDeliveriesScreen({super.key});
  @override
  ConsumerState<DriverDeliveriesScreen> createState() => _DriverDeliveriesScreenState();
}

class _DriverDeliveriesScreenState extends ConsumerState<DriverDeliveriesScreen> {
  bool _loading = true;
  String? _error;
  List<_DriverOrder> _orders = const [];
  String _filter = 'ACTIVE';

  String _money(int value) {
    final digits = value.toString();
    final out = StringBuffer();
    for (var i = 0; i < digits.length; i++) {
      if (i > 0 && (digits.length - i) % 3 == 0) out.write(' ');
      out.write(digits[i]);
    }
    return '$out F CFA';
  }

  Future<void> _load() async {
    if (mounted) setState(() { _loading = true; _error = null; });
    try {
      final result = await ref.read(driverApiClientProvider).request<Map<String, dynamic>>(
        path: '/orders',
        queryParameters: {'page': 1, 'limit': 50},
        parser: (data) => Map<String, dynamic>.from(data as Map),
      );
      final items = (result['items'] as List? ?? const [])
        .map((row) => _DriverOrder.fromJson(Map<String, dynamic>.from(row as Map)))
        .where((order) => order.status == 'CONFIRMED' || order.status == 'DELIVERING')
        .toList();
      if (mounted) setState(() => _orders = items);
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  void initState() { super.initState(); Future.microtask(_load); }

  @override
  Widget build(BuildContext context) {
    final readyCount = _orders.where((order) => order.status == 'CONFIRMED').length;
    final activeCount = _orders.where((order) => order.status == 'DELIVERING').length;
    final visible = _orders.where((order) => _filter == 'READY'
      ? order.status == 'CONFIRMED' : order.status == 'DELIVERING').toList();
    return Scaffold(
      appBar: AppBar(
        title: const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('SuguBa Livreur', style: TextStyle(fontWeight: FontWeight.w800)),
          Text('Bamako, Mali · Missions affectées', style: TextStyle(fontSize: 11, fontWeight: FontWeight.normal)),
        ]),
        actions: [
          IconButton(tooltip: 'Actualiser', onPressed: _loading ? null : _load, icon: const Icon(Icons.refresh)),
        ],
      ),
      body: RefreshIndicator(onRefresh: _load, child: ListView(
        padding: const EdgeInsets.fromLTRB(14, 8, 14, 18),
        children: [
          Row(children: [
            Expanded(child: Text('Mes courses', style: Theme.of(context).textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w800))),
            Text('${_orders.length} mission(s)', style: const TextStyle(color: Colors.black54, fontSize: 12)),
          ]),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(4),
            decoration: BoxDecoration(color: const Color(0xFFECEFEB), borderRadius: BorderRadius.circular(13)),
            child: Row(children: [
              _courseFilter('En cours', 'ACTIVE', activeCount),
              _courseFilter('À démarrer', 'READY', readyCount),
            ]),
          ),
          const SizedBox(height: 14),
          if (_loading && _orders.isEmpty)
            const Padding(padding: EdgeInsets.all(36), child: Center(child: CircularProgressIndicator())),
          if (_error != null && _orders.isEmpty)
            Card(child: Padding(padding: const EdgeInsets.all(16), child: Column(children: [
              const Icon(Icons.cloud_off_outlined, size: 38),
              const SizedBox(height: 8), Text(_error!, textAlign: TextAlign.center),
              TextButton.icon(onPressed: _load, icon: const Icon(Icons.refresh), label: const Text('Réessayer')),
            ]))),
          if (!_loading && visible.isEmpty && _error == null)
            const Card(child: Padding(padding: EdgeInsets.all(24), child: Column(children: [
              Icon(Icons.delivery_dining_outlined, size: 42, color: Colors.black38),
              SizedBox(height: 10),
              Text('Aucune course dans cette catégorie.', textAlign: TextAlign.center),
              SizedBox(height: 4),
              Text('Les nouvelles missions affectées apparaîtront ici.', textAlign: TextAlign.center, style: TextStyle(color: Colors.black54, fontSize: 12)),
            ]))),
          for (final order in visible) _courseCard(order),
        ],
      )),
    );
  }

  Widget _courseFilter(String label, String value, int count) => Expanded(child: InkWell(
    borderRadius: BorderRadius.circular(10),
    onTap: () => setState(() => _filter = value),
    child: AnimatedContainer(
      duration: const Duration(milliseconds: 160),
      padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 5),
      decoration: BoxDecoration(
        color: _filter == value ? const Color(0xFF147A45) : Colors.transparent,
        borderRadius: BorderRadius.circular(10),
      ),
      child: Row(mainAxisAlignment: MainAxisAlignment.center, children: [
        Flexible(child: Text(label, overflow: TextOverflow.ellipsis,
          style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700,
            color: _filter == value ? Colors.white : const Color(0xFF526057)))),
        const SizedBox(width: 5),
        Container(padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
          decoration: BoxDecoration(color: _filter == value ? Colors.white : const Color(0xFFDCE5DD), borderRadius: BorderRadius.circular(10)),
          child: Text('$count', style: TextStyle(fontSize: 10, fontWeight: FontWeight.w800,
            color: _filter == value ? const Color(0xFF147A45) : const Color(0xFF526057)))),
      ]),
    ),
  ));

  Widget _courseCard(_DriverOrder order) {
    final active = order.status == 'DELIVERING';
    final location = [order.deliveryNeighborhood, order.deliveryAddress]
      .where((value) => value.trim().isNotEmpty).join(', ');
    final payment = order.paymentMethod.isEmpty ? 'Non précisé' : order.paymentMethod;
    return Card(
      margin: const EdgeInsets.only(bottom: 11),
      elevation: 1,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14), side: const BorderSide(color: Color(0xFFE3E8E3))),
      child: Padding(padding: const EdgeInsets.all(14), child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(children: [
            Container(padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 5),
              decoration: BoxDecoration(color: const Color(0xFFFFF1C7), borderRadius: BorderRadius.circular(6)),
              child: Text(active ? 'MISSION EN COURS' : 'MISSION AFFECTÉE',
                style: const TextStyle(color: Color(0xFF846514), fontSize: 10, fontWeight: FontWeight.w800))),
            const Spacer(),
            Text(_money(order.totalAmount), style: const TextStyle(color: Color(0xFF147A45), fontWeight: FontWeight.w800)),
          ]),
          const SizedBox(height: 9),
          Text('Livraison · CMD-${order.id.length > 8 ? order.id.substring(order.id.length - 8).toUpperCase() : order.id.toUpperCase()}',
            style: const TextStyle(fontWeight: FontWeight.w700)),
          const SizedBox(height: 8),
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Icon(Icons.storefront_outlined, size: 17, color: Color(0xFFD0A72E)),
            const SizedBox(width: 8),
            Expanded(child: Text('Enlèvement : ${order.shopName}', style: const TextStyle(fontSize: 13))),
          ]),
          const SizedBox(height: 5),
          Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Icon(Icons.location_on_outlined, size: 17, color: Color(0xFF147A45)),
            const SizedBox(width: 8),
            Expanded(child: Text('Livraison : ${location.isEmpty ? 'Adresse à confirmer' : location}', style: const TextStyle(fontSize: 13))),
          ]),
          const Divider(height: 18),
          Text('Client : ${order.customerName}  ·  Paiement : $payment', style: const TextStyle(fontSize: 12, color: Colors.black87)),
          const SizedBox(height: 10),
          SizedBox(width: double.infinity, child: FilledButton.icon(
            style: FilledButton.styleFrom(backgroundColor: const Color(0xFF147A45), foregroundColor: Colors.white),
            onPressed: () => Navigator.of(context).push(MaterialPageRoute<void>(
              builder: (_) => DriverDeliveryDetailScreen(orderId: order.id, onChanged: _load),
            )),
            icon: Icon(active ? Icons.navigation_outlined : Icons.arrow_forward),
            label: Text(active ? 'Reprendre la livraison' : 'Voir la course'),
          )),
        ],
      )),
    );
  }
}

class DriverDeliveryDetailScreen extends ConsumerStatefulWidget {
  const DriverDeliveryDetailScreen({super.key, required this.orderId, required this.onChanged});
  final String orderId;
  final Future<void> Function() onChanged;
  @override
  ConsumerState<DriverDeliveryDetailScreen> createState() => _DriverDeliveryDetailScreenState();
}

class _DriverDeliveryDetailScreenState extends ConsumerState<DriverDeliveryDetailScreen> {
  Map<String, dynamic>? _depositAuthorization;
  bool _handoverSignatureSubmitted = false;
  bool _loading = true;
  bool _busy = false;
  String? _error;
  Map<String, dynamic>? _order;
  bool _chatOpen = false;
  bool _chatSending = false;
  String? _chatError;
  final TextEditingController _chatController = TextEditingController();
  List<Map<String, dynamic>> _chatMessages = [];
  Timer? _chatRefresh;
  Timer? _customerActionsExpiryTimer;
  @override
  void dispose() {
    _chatRefresh?.cancel();
    _customerActionsExpiryTimer?.cancel();
    _chatController.dispose();
    super.dispose();
  }

  Future<void> _loadChat() async {
    try {
      final result = await ref.read(driverApiClientProvider).request<Map<String, dynamic>>(
        path: '/conversations/orders/${widget.orderId}/messages',
        queryParameters: {'page': 1, 'limit': 100},
        parser: (data) => Map<String, dynamic>.from(data as Map),
      );
      if (mounted) setState(() { _chatMessages = (result['items'] as List? ?? const []).map((item) => Map<String, dynamic>.from(item as Map)).toList(); _chatError = null; });
    } catch (error) {
      if (mounted) setState(() => _chatError = error.toString());
    }
  }

  void _toggleChat() {
    setState(() => _chatOpen = !_chatOpen);
    _chatRefresh?.cancel();
    if (_chatOpen) {
      _loadChat();
      _chatRefresh = Timer.periodic(const Duration(seconds: 8), (_) => _loadChat());
    }
  }

  Future<void> _sendChatMessage() async {
    final body = _chatController.text.trim();
    if (body.isEmpty || _chatSending) return;
    setState(() => _chatSending = true);
    try {
      final message = await ref.read(driverApiClientProvider).request<Map<String, dynamic>>(
        method: 'POST', path: '/conversations/orders/${widget.orderId}/messages', data: {'body': body},
        parser: (data) => Map<String, dynamic>.from(data as Map),
      );
      if (mounted) { setState(() { _chatMessages = [..._chatMessages, message]; _chatError = null; }); _chatController.clear(); }
    } catch (error) {
      if (mounted) setState(() => _chatError = error.toString());
    } finally { if (mounted) setState(() => _chatSending = false); }
  }

  Future<void> _startDeliveryLocationSharing() async {
    try {
      await ref.read(driverLocationTrackingProvider).start();
      if (mounted) setState(() => _error = null);
    } catch (error) {
      if (mounted) setState(() => _error = 'Démarrage du GPS impossible : $error');
    }
  }

  Future<void> _stopDeliveryLocationSharing() async {
    await ref.read(driverLocationTrackingProvider).stop();
  }

  Future<void> _load() async {
    try {
      final result = await ref.read(driverApiClientProvider).request<Map<String, dynamic>>(
        path: '/orders/${widget.orderId}',
        parser: (data) => Map<String, dynamic>.from(data as Map),
      );
      Map<String, dynamic>? authorization;
      try {
        final rawAuthorization = await ref.read(driverApiClientProvider).request<dynamic>(
          path: '/delivery/orders/${widget.orderId}/delivery-authorization',
          parser: (data) => data,
        );
        if (rawAuthorization is Map) authorization = Map<String, dynamic>.from(rawAuthorization);
      } catch (error) {
        debugPrint('Lecture de l’autorisation de dépôt impossible : $error');
      }
      var handoverSignatureSubmitted = false;
      try {
        final rawConfirmation = await ref.read(driverApiClientProvider).request<dynamic>(
          path: '/delivery/orders/${widget.orderId}/confirmation',
          parser: (data) => data,
        );
        if (rawConfirmation is Map) {
          final proofs = (rawConfirmation['proofs'] as List? ?? const []);
          handoverSignatureSubmitted = proofs.any((proof) =>
            proof is Map && proof['type'] == 'HANDOVER_SIGNATURE');
        }
      } catch (error) {
        debugPrint('Lecture de la confirmation de livraison impossible : $error');
      }
      if (mounted) {
        _customerActionsExpiryTimer?.cancel();
        final deliveredAt = DateTime.tryParse(result['deliveredAt']?.toString() ?? result['updatedAt']?.toString() ?? '');
        if (result['status'] == 'DELIVERED' && deliveredAt != null) {
          final remaining = const Duration(hours: 1) - DateTime.now().difference(deliveredAt);
          if (remaining > Duration.zero) {
            _customerActionsExpiryTimer = Timer(remaining + const Duration(seconds: 1), () {
              if (mounted) setState(() { _chatOpen = false; });
              _chatRefresh?.cancel();
            });
          }
        }
        setState(() { _order = result; _depositAuthorization = authorization; _handoverSignatureSubmitted = handoverSignatureSubmitted; _error = null; });
        if (result['status'] == 'DELIVERING') {
          await _startDeliveryLocationSharing();
        } else {
          await _stopDeliveryLocationSharing();
        }
      }
    } catch (error) {
      if (mounted) setState(() => _error = error.toString());
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _navigateToCustomer(Map<String, dynamic> order) async {
    final address = (order['deliveryAddress'] as String? ?? '').trim();
    final neighborhood = (order['deliveryNeighborhood'] as String? ?? '').trim();
    final latitude = (order['deliveryLatitude'] as num?)?.toDouble();
    final longitude = (order['deliveryLongitude'] as num?)?.toDouble();
    final hasCoordinates = latitude != null && longitude != null;
    final destination = hasCoordinates
      ? '${latitude.toString()},${longitude.toString()}'
      : [address, neighborhood, 'Bamako, Mali'].where((part) => part.isNotEmpty).join(', ');
    if (destination.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Aucune adresse de livraison n’est enregistrée pour cette commande.')),
      );
      return;
    }
    final uri = Uri.https('www.google.com', '/maps/dir/', {
      'api': '1',
      'destination': destination,
      'travelmode': 'driving',
    });
    try {
      final opened = await launchUrl(uri, mode: LaunchMode.externalApplication);
      if (!opened && mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Impossible d’ouvrir une application de navigation sur ce téléphone.')),
        );
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Ouverture de la navigation impossible.')),
        );
      }
    }
  }

  Future<void> _startDelivery() async {
    setState(() => _busy = true);
    try {
      await ref.read(driverApiClientProvider).request<Map<String, dynamic>>(
        method: 'PATCH', path: '/orders/${widget.orderId}/status',
        data: {'status': 'DELIVERING'},
        parser: (data) => Map<String, dynamic>.from(data as Map),
      );
      await _load();
      await widget.onChanged();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Livraison démarrée.')),
        );
      }
    } catch (error) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(error.toString())));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submitHandoverSignature() async {
    final controller = SignatureController(
      penStrokeWidth: 3,
      penColor: Colors.black,
      exportBackgroundColor: Colors.white,
    );
    Uint8List? signatureBytes;
    try {
      signatureBytes = await showDialog<Uint8List>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Signature électronique du livreur'),
          content: SizedBox(
            width: double.maxFinite,
            height: 220,
            child: DecoratedBox(
              decoration: BoxDecoration(
                color: Colors.white,
                border: Border.all(color: Colors.black26),
                borderRadius: BorderRadius.circular(8),
              ),
              child: Signature(controller: controller, backgroundColor: Colors.white),
            ),
          ),
          actions: [
            TextButton(onPressed: controller.clear, child: const Text('Effacer')),
            TextButton(onPressed: () => Navigator.of(dialogContext).pop(), child: const Text('Annuler')),
            ValueListenableBuilder(
              valueListenable: controller,
              builder: (context, points, _) => FilledButton(
                onPressed: points.isEmpty
                  ? null
                  : () async {
                      final bytes = await controller.toPngBytes();
                      if (bytes != null && dialogContext.mounted) {
                        Navigator.of(dialogContext).pop(bytes);
                      }
                    },
                child: const Text('Valider la signature'),
              ),
            ),
          ],
        ),
      );
    } finally {
      controller.dispose();
    }
    if (signatureBytes == null || signatureBytes.isEmpty || !mounted) return;
    setState(() => _busy = true);
    try {
      final queue = ref.read(deliveryProofQueueProvider);
      await queue.enqueueSignature(
        orderId: widget.orderId,
        pngBytes: signatureBytes,
        capturedAt: DateTime.now().toUtc(),
      );
      final result = await queue.flush();
      if (result.sent > 0) {
        await _load();
        await widget.onChanged();
      }
      if (mounted) {
        final message = result.failed > 0
            ? 'Preuve conservée, mais une erreur métier nécessite une intervention.'
            : result.pending > 0
                ? 'Signature enregistrée sur ce téléphone. Envoi en attente du réseau.'
                : 'Signature transmise. Le client doit confirmer la réception.';
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
          content: Text('Impossible d’enregistrer la signature : $error'),
        ));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _submitUnattendedProof() async {
    // La preuve de dépôt doit être capturée sur le moment : aucune sélection galerie/fichier.
    final XFile? photo;
    try {
      photo = await ImagePicker().pickImage(
        source: ImageSource.camera,
        imageQuality: 85,
        maxWidth: 2000,
      );
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('Ouverture de la caméra impossible : $error')),
        );
      }
      return;
    }
    if (photo == null) {
      return; // Le livreur a annulé la prise de photo.
    }
    final capturedAt = DateTime.now().toUtc();
    final photoPath = photo.path;
    final photoSize = await photo.length();
    if (photoPath.isEmpty) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Impossible de lire la photo capturée.')),
        );
      }
      return;
    }
    if (photoSize > 8 * 1024 * 1024) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('La photo dépasse la limite de 8 Mo.')),
        );
      }
      return;
    }
    if (!mounted) return;
    final attestation = await showDialog<String>(
      context: context,
      builder: (_) => const _DeliveryAttestationDialog(),
    );
    if (!mounted || attestation == null) {
      return;
    }

    setState(() => _busy = true);
    try {
      final position = await Geolocator.getCurrentPosition(
        locationSettings: const LocationSettings(accuracy: LocationAccuracy.high),
      );
      final queue = ref.read(deliveryProofQueueProvider);
      await queue.enqueueUnattendedPhoto(
        orderId: widget.orderId,
        sourcePath: photoPath,
        capturedAt: capturedAt,
        latitude: position.latitude,
        longitude: position.longitude,
        attestation: attestation,
      );
      final result = await queue.flush();
      if (result.sent > 0) {
        await _load();
        await widget.onChanged();
      }
      if (mounted) {
        final message = result.failed > 0
            ? 'Preuve conservée, mais une erreur métier nécessite une intervention.'
            : result.pending > 0
                ? 'Photo et GPS enregistrés sur ce téléphone. Envoi en attente du réseau.'
                : 'Preuve transmise. Le client doit maintenant confirmer la réception.';
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(message)));
      }
    } catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(
          content: Text('Impossible d’enregistrer la preuve : $error'),
        ));
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  void initState() { super.initState(); Future.microtask(_load); }

  @override
  Widget build(BuildContext context) {
    final order = _order;
    final status = order?['status'] as String? ?? '';
    final items = order?['items'] as List? ?? const [];
    final shop = Map<String, dynamic>.from(order?['shop'] as Map? ?? const {});
    final customer = Map<String, dynamic>.from(order?['customer'] as Map? ?? const {});
    final deliveryAddress = (order?['deliveryAddress'] as String? ?? '').trim();
    final deliveryNeighborhood = (order?['deliveryNeighborhood'] as String? ?? '').trim();
    final deliveryLatitude = (order?['deliveryLatitude'] as num?)?.toDouble();
    final deliveryLongitude = (order?['deliveryLongitude'] as num?)?.toDouble();
    final hasDestination = deliveryAddress.isNotEmpty ||
      (deliveryLatitude != null && deliveryLongitude != null);
    final deliveredAt = DateTime.tryParse(
      order?['deliveredAt']?.toString() ?? order?['updatedAt']?.toString() ?? '');
    final customerActionsAvailable = status != 'DELIVERED' ||
      (deliveredAt != null && DateTime.now().difference(deliveredAt) < const Duration(hours: 1));
    return Scaffold(
      appBar: AppBar(title: const Text('Détail de la livraison')),
      body: _loading
        ? const Center(child: CircularProgressIndicator())
        : _error != null
          ? Center(child: Padding(padding: const EdgeInsets.all(20), child: Text(_error!, textAlign: TextAlign.center)))
          : ListView(padding: const EdgeInsets.all(16), children: [
              Card(child: ListTile(
                title: Text('Commande #SB-${widget.orderId.length > 16 ? widget.orderId.substring(widget.orderId.length - 8).toUpperCase() : widget.orderId.toUpperCase()}'),
                subtitle: Text('Statut : $status'),
                trailing: IconButton(tooltip: 'Actualiser', onPressed: _load, icon: const Icon(Icons.refresh)),
              )),
              Card(child: Column(children: [
                ListTile(leading: const Icon(Icons.storefront_outlined), title: Text(shop['name'] as String? ?? 'Boutique')),
                ListTile(leading: const Icon(Icons.person_outline), title: Text(customer['name'] as String? ?? 'Client')),
                ListTile(
                  leading: const Icon(Icons.location_on_outlined),
                  title: Text(deliveryAddress.isEmpty ? 'Adresse non renseignée' : deliveryAddress),
                  subtitle: deliveryNeighborhood.isEmpty ? null : Text(deliveryNeighborhood),
                ),
                if (deliveryLatitude != null && deliveryLongitude != null)
                  ListTile(
                    leading: const Icon(Icons.my_location),
                    title: Text('${deliveryLatitude.toStringAsFixed(6)}, ${deliveryLongitude.toStringAsFixed(6)}'),
                  ),
                ListTile(leading: const Icon(Icons.payments_outlined), title: Text(order?['paymentMethod'] as String? ?? 'Paiement')),
                ListTile(leading: const Icon(Icons.receipt_long_outlined), title: Text('${order?['totalAmount'] ?? '—'} F CFA')),
              ])),
              if (_depositAuthorization?['status'] == 'ACTIVE') Card(
                child: Padding(
                  padding: const EdgeInsets.all(14),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Row(children: [
                      const Icon(Icons.verified_user_outlined, color: Colors.green),
                      const SizedBox(width: 8),
                      Expanded(child: Text('Dépôt sans présence autorisé', style: Theme.of(context).textTheme.titleMedium)),
                    ]),
                    const SizedBox(height: 8),
                    Text('Adresse autorisée : ${_depositAuthorization?['depositAddress'] ?? '—'}'),
                    if ((_depositAuthorization?['depositInstructions'] as String?)?.isNotEmpty == true)
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Text('Consignes : ${_depositAuthorization?['depositInstructions']}'),
                      ),
                    if (_depositAuthorization?['latitude'] != null && _depositAuthorization?['longitude'] != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Text('Coordonnées du dépôt : ${(_depositAuthorization?['latitude'] as num).toStringAsFixed(5)}, ${(_depositAuthorization?['longitude'] as num).toStringAsFixed(5)}'),
                      ),
                    if ((_depositAuthorization?['recipientName'] as String?)?.isNotEmpty == true ||
                        (_depositAuthorization?['recipientPhone'] as String?)?.isNotEmpty == true)
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Text('Tiers désigné : ${[_depositAuthorization?['recipientName'], _depositAuthorization?['recipientPhone']].where((value) => value != null && value.toString().isNotEmpty).join(' · ')}'),
                      ),
                    const SizedBox(height: 8),
                    const Text('Une photo du dépôt, votre position GPS et une attestation sont obligatoires. La commande ne sera pas clôturée automatiquement.'),
                  ]),
                ),
              ),
              if (status == 'DELIVERING' && _depositAuthorization?['status'] != 'ACTIVE')
                const Card(child: ListTile(
                  leading: Icon(Icons.info_outline),
                  title: Text('Dépôt sans présence non autorisé'),
                  subtitle: Text('Le client n’a pas donné son accord. Remettez la commande au client en main propre.'),
                )),
              if (hasDestination && customerActionsAvailable)
                Padding(
                  padding: const EdgeInsets.only(top: 12),
                  child: FilledButton.icon(
                    onPressed: _busy ? null : () => _navigateToCustomer(order!),
                    icon: const Icon(Icons.navigation_outlined),
                    label: const Text('Naviguer vers le client'),
                  ),
                ),
              if (customerActionsAvailable) const SizedBox(height: 12),
              if (customerActionsAvailable) OutlinedButton.icon(
                onPressed: _toggleChat,
                icon: const Icon(Icons.chat_bubble_outline),
                label: Text(_chatOpen ? 'Fermer la discussion client' : 'Discuter avec le client'),
              ),
              if (_chatOpen && customerActionsAvailable) Card(
                child: Padding(
                  padding: const EdgeInsets.all(12),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    Text('Discussion liée à cette commande', style: Theme.of(context).textTheme.titleMedium),
                    const SizedBox(height: 8),
                    if (_chatError != null) Text(_chatError!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxHeight: 260),
                      child: ListView(shrinkWrap: true, children: _chatMessages.map((message) {
                        final sender = Map<String, dynamic>.from(message['sender'] as Map? ?? const {});
                        return ListTile(
                          dense: true,
                          contentPadding: EdgeInsets.zero,
                          title: Text(sender['name'] as String? ?? 'Utilisateur'),
                          subtitle: Text(message['body'] as String? ?? ''),
                          trailing: Text(message['createdAt'] == null ? '' : DateTime.tryParse(message['createdAt'].toString())?.toLocal().toString().substring(0, 16) ?? ''),
                        );
                      }).toList()),
                    ),
                    TextField(
                      controller: _chatController,
                      maxLength: 2000,
                      minLines: 1,
                      maxLines: 3,
                      decoration: const InputDecoration(hintText: 'Écrire au client…', border: OutlineInputBorder()),
                    ),
                    FilledButton.icon(
                      onPressed: _chatSending ? null : _sendChatMessage,
                      icon: const Icon(Icons.send),
                      label: Text(_chatSending ? 'Envoi…' : 'Envoyer'),
                    ),
                  ]),
                ),
              ),
              if (!customerActionsAvailable) const Card(child: ListTile(
                leading: Icon(Icons.lock_clock_outlined),
                title: Text('Contact direct clôturé'),
                subtitle: Text('Le délai de contact direct après confirmation de livraison est dépassé.'),
              )),
              Text('Articles', style: Theme.of(context).textTheme.titleLarge),
              ...items.map((raw) {
                final item = Map<String, dynamic>.from(raw as Map);
                return ListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(item['product'] is Map
                    ? (item['product']['name'] as String? ?? 'Article') : 'Article'),
                  subtitle: Text('Quantité : ${item['quantity'] ?? '—'}'),
                );
              }),
              const SizedBox(height: 12),
              if (status == 'CONFIRMED')
                FilledButton.icon(
                  onPressed: _busy ? null : _startDelivery,
                  icon: const Icon(Icons.play_arrow),
                  label: Text(_busy ? 'Mise à jour…' : 'Démarrer la livraison'),
                ),
              if (status == 'DELIVERING' && _depositAuthorization?['status'] != 'ACTIVE' && !_handoverSignatureSubmitted)
                FilledButton.icon(
                  onPressed: _busy ? null : _submitHandoverSignature,
                  icon: const Icon(Icons.draw_outlined),
                  label: Text(_busy ? 'Envoi de la signature…' : 'Signer la remise en main propre'),
                ),
              if (status == 'DELIVERING' && _handoverSignatureSubmitted)
                const ListTile(
                  leading: Icon(Icons.draw_outlined, color: Colors.green),
                  title: Text('Signature transmise'),
                  subtitle: Text('En attente de la confirmation du client.'),
                ),
              if (status == 'DELIVERING' && _depositAuthorization?['status'] == 'ACTIVE')
                FilledButton.icon(
                  onPressed: _busy ? null : _submitUnattendedProof,
                  icon: const Icon(Icons.verified_outlined),
                  label: Text(_busy ? 'Envoi de la preuve…' : 'Déposer une preuve photo'),
                ),
              if (status == 'DELIVERED')
                const ListTile(leading: Icon(Icons.check_circle, color: Colors.green), title: Text('Livraison terminée')),
            ]),
    );
  }
}
