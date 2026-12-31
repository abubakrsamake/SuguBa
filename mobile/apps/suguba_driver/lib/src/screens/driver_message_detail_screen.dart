import 'dart:async';
// ignore: deprecated_member_use
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';
import '../providers.dart';

class DriverMessageDetailScreen extends ConsumerStatefulWidget {
  const DriverMessageDetailScreen({required this.orderId, super.key});
  final String orderId;

  @override
  ConsumerState<DriverMessageDetailScreen> createState() => _DriverMessageDetailScreenState();
}

class _DriverMessageDetailScreenState extends ConsumerState<DriverMessageDetailScreen> {
  final _controller = TextEditingController();
  final _scrollController = ScrollController();
  final List<Map<String, dynamic>> _messages = [];
  Map<String, dynamic> _order = {};
  bool _loading = true;
  bool _sending = false;
  String? _error;
  String? _typingUserId;
  StreamSubscription<Map<String, dynamic>>? _messageSubscription;
  StreamSubscription<Map<String, dynamic>>? _typingSubscription;
  Timer? _typingTimer;

  @override
  void initState() {
    super.initState();
    final realtime = ref.read(driverRealtimeMessagesClientProvider);
    _messageSubscription = realtime.messages.listen((event) {
      if (event['referenceId']?.toString() == widget.orderId && mounted) {
        _loadMessages();
      }
    });
    _typingSubscription = realtime.typing.listen((event) {
      if (!mounted || event['kind'] != 'ORDER' ||
          event['referenceId']?.toString() != widget.orderId) {
          return;
        }
      setState(() => _typingUserId = event['typing'] == true
          ? event['userId']?.toString() : null);
    });
    Future.microtask(_load);
  }

  @override
  void dispose() {
    _messageSubscription?.cancel();
    _typingSubscription?.cancel();
    _typingTimer?.cancel();
    _controller.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() { _loading = true; _error = null; });
    try {
      final api = ref.read(driverApiClientProvider);
      final order = await api.request<Map<String, dynamic>>(
        path: '/orders/${widget.orderId}',
        parser: (data) => Map<String, dynamic>.from(data as Map),
      );
      _order = Map<String, dynamic>.from(order['order'] as Map? ?? order);
      await _loadMessages();
    } on ApiException catch (error) {
      if (mounted) {
        setState(() => _error = error.message);
      }
    } catch (error) {
      if (mounted) {
        setState(() => _error = error.toString());
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _loadMessages() async {
    try {
      final result = await ref.read(driverApiClientProvider).request<Map<String, dynamic>>(
        path: '/conversations/orders/${widget.orderId}/messages',
        queryParameters: {'page': 1, 'limit': 100},
        parser: (data) => Map<String, dynamic>.from(data as Map),
      );
      if (!mounted) return;
      setState(() {
        _messages
          ..clear()
          ..addAll((result['items'] as List? ?? const [])
              .map((item) => Map<String, dynamic>.from(item as Map)));
      });
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (_scrollController.hasClients) {
          _scrollController.jumpTo(_scrollController.position.maxScrollExtent);
        }
      });
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    }
  }

  void _onChanged(String value) {
    final realtime = ref.read(driverRealtimeMessagesClientProvider);
    _typingTimer?.cancel();
    realtime.setTyping(kind: 'ORDER', referenceId: widget.orderId,
        typing: value.trim().isNotEmpty);
    if (value.trim().isNotEmpty) {
      _typingTimer = Timer(const Duration(seconds: 2), () {
        realtime.setTyping(kind: 'ORDER', referenceId: widget.orderId, typing: false);
      });
    }
  }

  Future<void> _send() async {
    final body = _controller.text.trim();
    if (body.isEmpty || _sending) return;
    setState(() => _sending = true);
    try {
      await ref.read(driverApiClientProvider).request<void>(
        method: 'POST',
        path: '/conversations/orders/${widget.orderId}/messages',
        data: {'body': body},
        parser: (_) {},
      );
      _typingTimer?.cancel();
      ref.read(driverRealtimeMessagesClientProvider).setTyping(
          kind: 'ORDER', referenceId: widget.orderId, typing: false);
      _controller.clear();
      await _loadMessages();
    } on ApiException catch (error) {
      if (mounted) setState(() => _error = error.message);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  String _shortId(String id) => id.length > 8 ? id.substring(id.length - 8) : id;

  @override
  Widget build(BuildContext context) {
    final shop = _order['shop'] as Map?;
    final customer = _order['customer'] as Map?;
    final status = _order['status']?.toString() ?? '—';
    final currentUserId = ref.watch(driverAuthProvider).valueOrNull?.id;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Discussion'),
        actions: [
          IconButton(
            tooltip: 'Actualiser',
            onPressed: _loading ? null : _load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : Column(children: [
              Container(
                width: double.infinity,
                padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
                color: Theme.of(context).colorScheme.surfaceContainerLow,
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('Commande #${_shortId(widget.orderId)}',
                      style: Theme.of(context).textTheme.titleMedium),
                  const SizedBox(height: 5),
                  Text('Boutique : ${shop?['name'] ?? '—'}'),
                  Text('Client : ${customer?['name'] ?? '—'}'),
                  Text('Statut : $status'),
                ]),
              ),
              if (_error != null)
                Padding(
                  padding: const EdgeInsets.all(8),
                  child: Text(_error!,
                      style: TextStyle(color: Theme.of(context).colorScheme.error)),
                ),
              Expanded(
                child: _messages.isEmpty
                    ? const Center(child: Text('Aucun message pour le moment.'))
                    : ListView.builder(
                        controller: _scrollController,
                        padding: const EdgeInsets.all(14),
                        itemCount: _messages.length,
                        itemBuilder: (context, index) {
                          final message = _messages[index];
                          final mine = message['senderId'] == currentUserId;
                          final sender = message['sender'] as Map?;
                          return Align(
                            alignment: mine ? Alignment.centerRight : Alignment.centerLeft,
                            child: Container(
                              constraints: const BoxConstraints(maxWidth: 310),
                              margin: const EdgeInsets.only(bottom: 9),
                              padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 10),
                              decoration: BoxDecoration(
                                color: mine
                                    ? const Color(0xFFE4F2E9)
                                    : Theme.of(context).colorScheme.surfaceContainerHighest,
                                borderRadius: BorderRadius.circular(16),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  if (!mine)
                                    Text(sender?['name']?.toString() ?? 'Client',
                                        style: const TextStyle(
                                            fontSize: 11, fontWeight: FontWeight.w700)),
                                  Text(message['body']?.toString() ?? ''),
                                ],
                              ),
                            ),
                          );
                        },
                      ),
              ),
              if (_typingUserId != null)
                const Padding(
                  padding: EdgeInsets.fromLTRB(16, 0, 16, 5),
                  child: Align(
                    alignment: Alignment.centerLeft,
                    child: Text('Votre interlocuteur écrit…',
                        style: TextStyle(fontSize: 12, color: Colors.black54)),
                  ),
                ),
              SafeArea(
                top: false,
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(12, 6, 12, 10),
                  child: Row(children: [
                    Expanded(
                      child: TextField(
                        controller: _controller,
                        onChanged: _onChanged,
                        minLines: 1,
                        maxLines: 4,
                        maxLength: 2000,
                        decoration: InputDecoration(
                          counterText: '',
                          hintText: 'Écrire un message…',
                          border: OutlineInputBorder(
                              borderRadius: BorderRadius.circular(22)),
                          contentPadding: const EdgeInsets.symmetric(
                              horizontal: 16, vertical: 10),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    IconButton.filled(
                      tooltip: 'Envoyer',
                      onPressed: _sending ? null : _send,
                      icon: _sending
                          ? const SizedBox(
                              width: 18, height: 18,
                              child: CircularProgressIndicator(strokeWidth: 2))
                          : const Icon(Icons.send),
                    ),
                  ]),
                ),
              ),
            ]),
    );
  }
}
