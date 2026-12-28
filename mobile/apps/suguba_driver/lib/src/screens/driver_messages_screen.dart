import 'dart:async';
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';
import '../providers.dart';
import 'driver_message_detail_screen.dart';

class DriverMessagesScreen extends ConsumerStatefulWidget {
  const DriverMessagesScreen({this.initialOrderId, super.key});
  final String? initialOrderId;
  @override
  ConsumerState<DriverMessagesScreen> createState() => _DriverMessagesScreenState();
}

class _DriverMessagesScreenState extends ConsumerState<DriverMessagesScreen> {
  final _text = TextEditingController();
  List<Map<String, dynamic>> _conversations = [];
  List<Map<String, dynamic>> _messages = [];
  String? _selectedOrderId;
  String? _error;
  bool _loading = false, _sending = false;
  StreamSubscription<Map<String, dynamic>>? _messageSubscription;
  StreamSubscription<Map<String, dynamic>>? _readSubscription;
  StreamSubscription<Map<String, dynamic>>? _presenceSubscription;
  StreamSubscription<Map<String, dynamic>>? _typingSubscription;
  Timer? _typingTimer;
  String? _typingUserId;
  String _query = '';
  String _filter = 'ALL';
  bool _showInlineDetail = false;
  final Set<String> _onlineUserIds = <String>{};

  @override
  void initState() {
    super.initState();
    _selectedOrderId = widget.initialOrderId;
    final realtime = ref.read(driverRealtimeMessagesClientProvider);
    _messageSubscription = realtime.messages.listen((_) { if (mounted) _load(); });
    _readSubscription = realtime.readReceipts.listen((_) { if (mounted) _load(); });
    _presenceSubscription = realtime.presence.listen((event) {
      if (!mounted) return;
      setState(() {
        final userId = event['userId'] as String?;
        if (userId == null) return;
        if (event['status'] == 'ONLINE') {
          _onlineUserIds.add(userId);
        } else {
          _onlineUserIds.remove(userId);
        }
      });
    });
    _typingSubscription = ref.read(driverRealtimeMessagesClientProvider).typing.listen((event) {
      if (!mounted || event['kind'] != 'ORDER') return;
      final reference = event['referenceId']?.toString();
      if (reference != _selectedOrderId) return;
      setState(() => _typingUserId = event['typing'] == true ? event['userId']?.toString() : null);
    });
    if (_selectedOrderId != null) {
      Future.microtask(_openInitialDetail);
    } else {
      Future.microtask(_load);
    }
  }

  @override
  void dispose() {
    _messageSubscription?.cancel();
    _readSubscription?.cancel();
    _presenceSubscription?.cancel();
    _typingSubscription?.cancel();
    _typingTimer?.cancel();
    _text.dispose();
    super.dispose();
  }

  Future<void> _openInitialDetail() async {
    await _load();
    if (!mounted || _selectedOrderId == null) return;
    await Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => DriverMessageDetailScreen(orderId: _selectedOrderId!),
    ));
    if (mounted) await _load();
  }

  Future<void> _load() async {
    if (_loading) return;
    setState(() { _loading = true; _error = null; });
    try {
      final api = ref.read(driverApiClientProvider);
      final result = await api.request<Map<String, dynamic>>(
        path: '/conversations/orders',
        queryParameters: {'page': 1, 'limit': 50},
        parser: (data) => Map<String, dynamic>.from(data as Map),
      );
      final items = (result['items'] as List? ?? const [])
          .map((e) => Map<String, dynamic>.from(e as Map)).toList();
      Map<String, dynamic>? messages;
      if (_selectedOrderId != null) {
        messages = await api.request<Map<String, dynamic>>(
          path: '/conversations/orders/$_selectedOrderId/messages',
          queryParameters: {'page': 1, 'limit': 100},
          parser: (data) => Map<String, dynamic>.from(data as Map),
        );
      }
      if (!mounted) return;
      setState(() {
        _conversations = items;
        if (messages != null) {
          _messages = (messages['items'] as List? ?? const [])
              .map((e) => Map<String, dynamic>.from(e as Map)).toList();
        }
      });
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _selectConversation(Map<String, dynamic> conversation) async {
    final orders = (conversation['orders'] as List? ?? const [])
        .map((raw) => Map<String, dynamic>.from(raw as Map))
        .where((order) => order['id'] != null)
        .toList();
    final fallbackOrderId = conversation['orderId']?.toString();

    String? selectedId;
    if (orders.length <= 1) {
      selectedId = orders.isNotEmpty ? orders.first['id'].toString() : fallbackOrderId;
    } else {
      selectedId = await showModalBottomSheet<String>(
        context: context,
        showDragHandle: true,
        builder: (sheetContext) => SafeArea(
          child: ListView(
            shrinkWrap: true,
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 24),
            children: [
              Text('Choisir la commande', style: Theme.of(sheetContext).textTheme.titleLarge),
              const SizedBox(height: 8),
              for (final order in orders)
                ListTile(
                  leading: const Icon(Icons.receipt_long_outlined),
                  title: Text('Commande #${order['id'].toString().substring(order['id'].toString().length > 8 ? order['id'].toString().length - 8 : 0)}'),
                  subtitle: Text('${order['shop'] is Map ? (order['shop'] as Map)['name'] ?? 'Boutique' : 'Boutique'} · ${_orderStatusLabel(order['status']?.toString())}'),
                  onTap: () => Navigator.of(sheetContext).pop(order['id'].toString()),
                ),
            ],
          ),
        ),
      );
    }

    if (!mounted || selectedId == null || selectedId.isEmpty) return;
    setState(() {
      _selectedOrderId = selectedId;
      _messages = [];
      _error = null;
    });
    await Navigator.of(context).push(MaterialPageRoute<void>(
      builder: (_) => DriverMessageDetailScreen(orderId: selectedId!),
    ));
    if (mounted) await _load();
  }

  bool _isConversationSelected(Map<String, dynamic> conversation) {
    final orders = conversation['orders'] as List? ?? const [];
    if (orders.isEmpty) return conversation['orderId']?.toString() == _selectedOrderId;
    return orders.any((raw) =>
        raw is Map && raw['id']?.toString() == _selectedOrderId);
  }

  String _orderStatusLabel(String? status) {
    switch (status) {
      case 'CONFIRMED': return 'À démarrer';
      case 'DELIVERING': return 'En cours de livraison';
      case 'DELIVERED': return 'Livrée';
      case 'CANCELLED': return 'Annulée';
      case 'PARTIALLY_REFUNDED': return 'Partiellement remboursée';
      case 'REFUNDED': return 'Remboursée';
      default: return status ?? 'Statut inconnu';
    }
  }

  void _onMessageChanged(String value) {
    final referenceId = _selectedOrderId;
    if (referenceId == null) return;
    final realtime = ref.read(driverRealtimeMessagesClientProvider);
    _typingTimer?.cancel();
    if (value.trim().isEmpty) {
      realtime.setTyping(kind: 'ORDER', referenceId: referenceId, typing: false);
      return;
    }
    realtime.setTyping(kind: 'ORDER', referenceId: referenceId, typing: true);
    _typingTimer = Timer(const Duration(seconds: 2), () {
      realtime.setTyping(kind: 'ORDER', referenceId: referenceId, typing: false);
    });
  }

  Future<void> _send() async {
    final orderId = _selectedOrderId;
    if (orderId == null || _text.text.trim().isEmpty || _sending) return;
    setState(() => _sending = true);
    try {
      await ref.read(driverApiClientProvider).request<void>(
        method: 'POST',
        path: '/conversations/orders/$orderId/messages',
        data: {'body': _text.text.trim()},
        parser: (_) {},
      );
      _typingTimer?.cancel();
      if (_selectedOrderId != null) ref.read(driverRealtimeMessagesClientProvider).setTyping(kind: 'ORDER', referenceId: _selectedOrderId!, typing: false);
      _text.clear();
      await _load();
    } on ApiException catch (e) {
      if (mounted) setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final visible = _conversations.where((conversation) {
      final customer = conversation['customer'] as Map?;
      final name = customer?['name']?.toString() ?? 'Client';
      final last = conversation['lastMessage']?.toString() ?? '';
      final matchesQuery = _query.trim().isEmpty ||
          name.toLowerCase().contains(_query.trim().toLowerCase()) ||
          last.toLowerCase().contains(_query.trim().toLowerCase());
      final unread = ((conversation['unreadCount'] as num?)?.toInt() ?? 0) > 0;
      final kind = (conversation['participantType'] ?? conversation['type'] ?? 'CLIENT').toString().toUpperCase();
      final matchesFilter = switch (_filter) {
        'UNREAD' => unread,
        'CLIENTS' => kind == 'CLIENT' || kind == 'CUSTOMER',
        'SHOPS' => kind == 'SHOP' || kind == 'MERCHANT' || kind == 'BOUTIQUE',
        'SUPPORT' => kind == 'SUPPORT',
        _ => true,
      };
      return matchesQuery && matchesFilter;
    }).toList();

    return Scaffold(
      appBar: AppBar(
        title: const Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('Messages'),
          Text('Discussions de livraison', style: TextStyle(fontSize: 12, fontWeight: FontWeight.normal)),
        ]),
        actions: [IconButton(tooltip: 'Actualiser', onPressed: _loading ? null : _load, icon: const Icon(Icons.refresh))],
      ),
      body: ListView(padding: const EdgeInsets.fromLTRB(14, 8, 14, 20), children: [
        TextField(
          onChanged: (value) => setState(() => _query = value),
          decoration: InputDecoration(
            hintText: 'Rechercher une conversation',
            prefixIcon: const Icon(Icons.search),
            suffixIcon: _query.isEmpty ? null : IconButton(onPressed: () => setState(() => _query = ''), icon: const Icon(Icons.close)),
            filled: true, border: OutlineInputBorder(borderRadius: BorderRadius.circular(14), borderSide: BorderSide.none),
            contentPadding: const EdgeInsets.symmetric(vertical: 10),
          ),
        ),
        const SizedBox(height: 12),
        SingleChildScrollView(scrollDirection: Axis.horizontal, child: Row(children: [
          _messageFilter('Tous', 'ALL'),
          _messageFilter('Clients', 'CLIENTS'),
          _messageFilter('Boutiques', 'SHOPS'),
          _messageFilter('Support', 'SUPPORT'),
          _messageFilter('Non lus', 'UNREAD'),
        ])),
        const SizedBox(height: 10),
        if (_loading) const LinearProgressIndicator(),
        if (_error != null) Padding(padding: const EdgeInsets.symmetric(vertical: 8), child: Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error))),
        if (visible.isEmpty && !_loading)
          const Padding(padding: EdgeInsets.all(28), child: Column(children: [
            Icon(Icons.forum_outlined, size: 38, color: Colors.black38),
            SizedBox(height: 8),
            Text('Aucune conversation dans cette catégorie.', textAlign: TextAlign.center),
          ])),
        for (final c in visible) _conversationTile(c),
        if (_showInlineDetail && _selectedOrderId != null) ...[
          const SizedBox(height: 14),
          Card(
            clipBehavior: Clip.antiAlias,
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              ListTile(
                leading: const CircleAvatar(child: Icon(Icons.person_outline)),
                title: Text(_selectedCustomerName()),
                subtitle: Text('Commande #${_shortOrderId(_selectedOrderId!)} · ${_typingUserId != null ? 'En train d’écrire…' : 'Discussion active'}'),
              ),
              const Divider(height: 1),
              SizedBox(height: 260, child: _messages.isEmpty
                ? const Center(child: Text('Aucun message pour le moment.'))
                : ListView.builder(
                    padding: const EdgeInsets.all(12),
                    itemCount: _messages.length,
                    itemBuilder: (_, index) {
                      final m = _messages[index];
                      final mine = m['senderId'] == ref.read(driverAuthProvider).valueOrNull?.id;
                      return Align(
                        alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
                        child: Container(
                          constraints: const BoxConstraints(maxWidth: 290),
                          margin: const EdgeInsets.only(bottom: 8),
                          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                          decoration: BoxDecoration(
                            color: mine ? const Color(0xFFE4F2E9) : const Color(0xFFF1F1ED),
                            borderRadius: BorderRadius.circular(14),
                          ),
                          child: Text(m['body']?.toString() ?? ''),
                        ),
                      );
                    },
                  )),
              Padding(
                padding: const EdgeInsets.fromLTRB(10, 4, 10, 10),
                child: Row(children: [
                  Expanded(child: TextField(controller: _text, onChanged: _onMessageChanged, maxLength: 2000,
                    decoration: InputDecoration(counterText: '', hintText: 'Écrire un message',
                      helperText: _typingUserId != null ? 'Votre interlocuteur écrit…' : null,
                      border: OutlineInputBorder(borderRadius: BorderRadius.circular(18))))),
                  IconButton.filled(onPressed: _sending ? null : _send, icon: const Icon(Icons.send)),
                ]),
              ),
            ]),
          ),
        ],
      ]),
    );
  }

  Widget _messageFilter(String label, String value) => Padding(
    padding: const EdgeInsets.only(right: 7),
    child: ChoiceChip(label: Text(label), selected: _filter == value,
      onSelected: (_) => setState(() => _filter = value)),
  );

  Widget _conversationTile(Map<String, dynamic> conversation) {
    final customer = conversation['customer'] as Map?;
    final name = customer?['name']?.toString() ?? 'Client';
    final userId = customer?['id']?.toString();
    final unread = (conversation['unreadCount'] as num?)?.toInt() ?? 0;
    final last = conversation['lastMessage']?.toString() ?? 'Ouvrir la discussion';
    final online = userId != null && _onlineUserIds.contains(userId);
    return Card(
      margin: const EdgeInsets.only(bottom: 7),
      color: _isConversationSelected(conversation) ? const Color(0xFFEAF4ED) : null,
      child: ListTile(
        contentPadding: const EdgeInsets.symmetric(horizontal: 12, vertical: 2),
        leading: CircleAvatar(backgroundColor: const Color(0xFFE5EFE8), child: Icon(Icons.person_outline, color: const Color(0xFF147A45))),
        title: Text(name, style: const TextStyle(fontWeight: FontWeight.w700)),
        subtitle: Text(online ? 'En ligne' : '${(conversation['orders'] as List? ?? const []).length} commande(s) · $last', maxLines: 2, overflow: TextOverflow.ellipsis),
        trailing: unread > 0 ? CircleAvatar(radius: 12, backgroundColor: const Color(0xFF147A45), child: Text('$unread', style: const TextStyle(color: Colors.white, fontSize: 11))) : null,
        selected: _isConversationSelected(conversation),
        onTap: () => _selectConversation(conversation),
      ),
    );
  }

  String _selectedCustomerName() {
    for (final conversation in _conversations) {
      if (_isConversationSelected(conversation)) {
        return (conversation['customer'] as Map?)?['name']?.toString() ?? 'Client';
      }
    }
    return 'Client';
  }

  String _shortOrderId(String id) => id.length > 8 ? id.substring(id.length - 8) : id;
}
