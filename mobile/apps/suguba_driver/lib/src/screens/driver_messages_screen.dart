import 'dart:async';
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';
import '../providers.dart';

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
    Future.microtask(_load);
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
    await _load();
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
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Messages clients')),
    body: ListView(padding: const EdgeInsets.all(16), children: [
      if (_loading) const LinearProgressIndicator(),
      if (_error != null) Text(_error!, style: TextStyle(color: Theme.of(context).colorScheme.error)),
      if (_conversations.isEmpty && !_loading) const Text('Aucune discussion de livraison.'),
      for (final c in _conversations)
        ListTile(
          leading: const CircleAvatar(child: Icon(Icons.person_outline)),
          title: Text((c['customer'] as Map?)?['name']?.toString() ?? 'Client'),
          subtitle: Text(_onlineUserIds.contains(((c['customer'] as Map?)?['id'])?.toString())
              ? 'Client en ligne'
              : '${(c['orders'] as List? ?? const []).length} commande(s) · ${c['lastMessage']?.toString().isNotEmpty == true ? c['lastMessage'] : 'Ouvrir la discussion'}'),
          trailing: ((c['unreadCount'] as num?)?.toInt() ?? 0) > 0
              ? CircleAvatar(
                  radius: 12,
                  child: Text(
                    '${(c['unreadCount'] as num).toInt()}',
                    style: const TextStyle(fontSize: 11),
                  ),
                )
              : null,
          selected: _isConversationSelected(c),
          onTap: () => _selectConversation(c),
        ),
      if (_selectedOrderId != null) ...[
        const Divider(),
        for (final m in _messages)
          ListTile(
            dense: true,
            title: Text((m['sender'] as Map?)?['name']?.toString() ?? 'Utilisateur'),
            subtitle: Text([
              if (m['orderId'] != null) 'Commande #${m['orderId'].toString().substring(m['orderId'].toString().length > 8 ? m['orderId'].toString().length - 8 : 0)}',
              m['body']?.toString() ?? '',
            ].where((part) => part.isNotEmpty).join(' · ')),
            trailing: m['senderId'] == ref.read(driverAuthProvider).valueOrNull?.id
                ? const Icon(Icons.done_all, size: 16) : null,
          ),
        TextField(controller: _text, onChanged: _onMessageChanged, maxLength: 2000,
          decoration: InputDecoration(labelText: 'Votre message', helperText: _typingUserId != null ? 'Votre interlocuteur écrit…' : null)),
        Align(alignment: Alignment.centerRight, child: FilledButton.icon(
          onPressed: _sending ? null : _send,
          icon: const Icon(Icons.send), label: const Text('Envoyer'),
        )),
      ],
    ]),
  );
}
