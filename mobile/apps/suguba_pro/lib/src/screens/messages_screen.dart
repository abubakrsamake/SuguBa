import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';

class MessagesScreen extends ConsumerStatefulWidget {
  const MessagesScreen({
    required this.shopId,
    required this.canReply,
    this.initialConversationId,
    super.key,
  });

  final String shopId;
  final bool canReply;
  final String? initialConversationId;

  @override
  ConsumerState<MessagesScreen> createState() => _MessagesScreenState();
}

List<Map<String, dynamic>> _mapList(dynamic value) => value is List
    ? value.whereType<Map>().map((item) => Map<String, dynamic>.from(item)).toList()
    : <Map<String, dynamic>>[];

int _intValue(dynamic value) => value is num ? value.toInt() : int.tryParse(value?.toString() ?? '') ?? 0;

class _MessagesScreenState extends ConsumerState<MessagesScreen> {
  final _message = TextEditingController();
  List<Map<String, dynamic>> _conversations = [];
  List<Map<String, dynamic>> _messages = [];
  String? _selected;
  String? _error;
  int _conversationPage = 1;
  int _conversationTotal = 0;
  int _messagePage = 1;
  int _messageTotal = 0;
  bool _loading = false;
  bool _sending = false;
  StreamSubscription<Map<String, dynamic>>? _realtimeSubscription;
  StreamSubscription<Map<String, dynamic>>? _readReceiptSubscription;
  StreamSubscription<Map<String, dynamic>>? _presenceSubscription;
  StreamSubscription<Map<String, dynamic>>? _typingSubscription;
  Timer? _typingTimer;
  String? _typingUserId;
  final Set<String> _onlineUserIds = <String>{};

  @override
  void initState() {
    super.initState();
    _selected = widget.initialConversationId;
    _realtimeSubscription = ref.read(realtimeMessagesClientProvider).messages.listen((_) {
      if (mounted) _load();
    });
    _readReceiptSubscription = ref.read(realtimeMessagesClientProvider).readReceipts.listen((_) {
      if (mounted) _load();
    });
    _presenceSubscription = ref.read(realtimeMessagesClientProvider).presence.listen((event) {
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
    _typingSubscription = ref.read(realtimeMessagesClientProvider).typing.listen((event) {
      if (!mounted || event['kind'] != 'SHOP') return;
      final reference = event['referenceId']?.toString();
      if (reference != _selected) return;
      setState(() => _typingUserId = event['typing'] == true ? event['userId']?.toString() : null);
    });
    Future.microtask(_load);
  }

  @override
  void dispose() {
    _realtimeSubscription?.cancel();
    _readReceiptSubscription?.cancel();
    _presenceSubscription?.cancel();
    _typingSubscription?.cancel();
    _typingTimer?.cancel();
    _message.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final client = ref.read(apiClientProvider);
      final conversations = await client.request<Map<String, dynamic>>(
        path: '/conversations',
        queryParameters: {
          'shopId': widget.shopId,
          'page': _conversationPage,
          'limit': 20,
        },
        parser: (data) => Map<String, dynamic>.from(data as Map),
      );
      Map<String, dynamic>? messages;
      if (_selected != null) {
        messages = await client.request<Map<String, dynamic>>(
          path: '/conversations/$_selected/messages',
          queryParameters: {'page': _messagePage, 'limit': 20},
          parser: (data) => Map<String, dynamic>.from(data as Map),
        );
      }
      if (!mounted) return;
      setState(() {
        _conversations = _mapList(conversations['items']);
        _conversationTotal = _intValue(conversations['total']);
        if (messages != null) {
          _messages = _mapList(messages['items']);
          _messageTotal = _intValue(messages['total']);
        }
      });
    } catch (error) {
      if (mounted) {
        final message = error is ApiException ? error.message : 'Impossible de charger les discussions. Vérifiez votre connexion puis réessayez.';
        setState(() => _error = message);
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _onMessageChanged(String value) {
    final referenceId = _selected;
    if (referenceId == null) return;
    final realtime = ref.read(realtimeMessagesClientProvider);
    _typingTimer?.cancel();
    if (value.trim().isEmpty) {
      realtime.setTyping(kind: 'SHOP', referenceId: referenceId, typing: false);
      return;
    }
    realtime.setTyping(kind: 'SHOP', referenceId: referenceId, typing: true);
    _typingTimer = Timer(const Duration(seconds: 2), () {
      realtime.setTyping(kind: 'SHOP', referenceId: referenceId, typing: false);
    });
  }

  Future<void> _send() async {
    if (_selected == null || _message.text.trim().isEmpty || _sending) return;
    setState(() => _sending = true);
    try {
      await ref
          .read(apiClientProvider)
          .request<void>(
            path: '/conversations/$_selected/messages',
            method: 'POST',
            data: {'body': _message.text.trim()},
            parser: (_) {},
          );
      _typingTimer?.cancel();
      if (_selected != null) ref.read(realtimeMessagesClientProvider).setTyping(kind: 'SHOP', referenceId: _selected!, typing: false);
      _message.clear();
      _messagePage = 1;
      await _load();
    } catch (error) {
      if (mounted) {
        final message = error is ApiException ? error.message : 'Votre message n’a pas pu être envoyé. Réessayez.';
        setState(() => _error = message);
      }
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: ListView(
    padding: const EdgeInsets.all(16),
    children: [
      Row(
        children: [
          Text('Discussions', style: Theme.of(context).textTheme.titleLarge),
          const Spacer(),
          IconButton(
            onPressed: _loading ? null : _load,
            icon: const Icon(Icons.refresh),
            tooltip: 'Actualiser',
          ),
        ],
      ),
      if (_error != null)
        Text(
          _error!,
          style: TextStyle(color: Theme.of(context).colorScheme.error),
        ),
      if (_loading) const LinearProgressIndicator(),
      if (!_loading && _conversations.isEmpty) const Text('Aucune discussion.'),
      for (final conversation in _conversations)
        ListTile(
          title: Text((((conversation['customer'] as Map?)?['name']) ?? 'Client').toString()),
          subtitle: Text(_onlineUserIds.contains(((conversation['customer'] as Map?)?['id'])?.toString()) ? 'Client en ligne' : 'Discussion'),
          selected: conversation['id'] == _selected,
          onTap: _loading
              ? null
              : () {
                  setState(() {
                    _selected = conversation['id']?.toString();
                    _messagePage = 1;
                    _messages = [];
                  });
                  _load();
                },
        ),
      Wrap(
        alignment: WrapAlignment.center,
        crossAxisAlignment: WrapCrossAlignment.center,
        spacing: 8,
        children: [
          TextButton(
            onPressed: _loading || _conversationPage <= 1
                ? null
                : () {
                    setState(() => _conversationPage--);
                    _load();
                  },
            child: const Text('Précédent'),
          ),
          Text('Page $_conversationPage'),
          TextButton(
            onPressed: _loading || _conversationPage * 20 >= _conversationTotal
                ? null
                : () {
                    setState(() => _conversationPage++);
                    _load();
                  },
            child: const Text('Suivant'),
          ),
        ],
      ),
      if (_selected != null) ...[
        const Divider(),
        for (final message in _messages)
          ListTile(
            title: Text((((message['sender'] as Map?)?['name']) ?? 'Utilisateur').toString()),
            subtitle: Text((message['body'] ?? '').toString()),
          ),
        Wrap(
          alignment: WrapAlignment.center,
          spacing: 8,
          children: [
            TextButton(
              onPressed: _loading || _messagePage <= 1
                  ? null
                  : () {
                      setState(() => _messagePage--);
                      _load();
                    },
              child: const Text('Plus récents'),
            ),
            TextButton(
              onPressed: _loading || _messagePage * 20 >= _messageTotal
                  ? null
                  : () {
                      setState(() => _messagePage++);
                      _load();
                    },
              child: const Text('Plus anciens'),
            ),
          ],
        ),
        if (widget.canReply) ...[
          TextField(
            controller: _message,
            onChanged: _onMessageChanged,
            maxLength: 2000,
            decoration: InputDecoration(labelText: 'Votre réponse', helperText: _typingUserId != null ? 'Votre interlocuteur écrit…' : null),
          ),
          FilledButton(
            onPressed: _sending ? null : _send,
            child: const Text('Envoyer'),
          ),
        ],
      ],
    ],
    ),
  );
}
