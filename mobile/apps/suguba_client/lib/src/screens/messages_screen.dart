import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';
import '../session.dart';

class MessagesScreen extends ConsumerStatefulWidget {
  const MessagesScreen({this.shopId, this.conversationId, super.key});
  final String? shopId;
  final String? conversationId;
  @override
  ConsumerState<MessagesScreen> createState() => _MessagesScreenState();
}

class _MessagesScreenState extends ConsumerState<MessagesScreen> {
  final _text = TextEditingController();
  List<Map<String, dynamic>> _conversations = [];
  List<Map<String, dynamic>> _messages = [];
  String? _selected;
  String? _error;
  int _page = 1, _total = 0, _messagePage = 1, _messageTotal = 0;
  bool _loading = false, _sending = false;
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
    _selected = widget.conversationId;
    _realtimeSubscription = ref.read(clientRealtimeMessagesProvider).messages.listen((_) {
      if (mounted) _load();
    });
    _readReceiptSubscription = ref.read(clientRealtimeMessagesProvider).readReceipts.listen((_) {
      if (mounted) _load();
    });
    _presenceSubscription = ref.read(clientRealtimeMessagesProvider).presence.listen((event) {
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
    _typingSubscription = ref.read(clientRealtimeMessagesProvider).typing.listen((event) {
      if (!mounted || event['kind'] != 'SHOP') return;
      final reference = event['referenceId']?.toString();
      if (reference != _selected) return;
      setState(() => _typingUserId = event['typing'] == true ? event['userId']?.toString() : null);
    });
    Future.microtask(_start);
  }

  @override
  void dispose() {
    _realtimeSubscription?.cancel();
    _readReceiptSubscription?.cancel();
    _presenceSubscription?.cancel();
    _typingSubscription?.cancel();
    _typingTimer?.cancel();
    _text.dispose();
    super.dispose();
  }

  void _showError(ApiException error) {
    if (!mounted) return;
    setState(() {
      _error = error.message;
      if (error.code == ApiErrorCode.unauthorized) {
        _conversations = [];
        _messages = [];
        _selected = null;
      }
    });
  }

  Future<void> _start() async {
    if (!await requireClientSession(context, ref)) {
      if (mounted) {
        setState(() {
          _conversations = [];
          _messages = [];
          _selected = null;
        });
      }
      return;
    }
    if (!mounted) return;
    if (widget.shopId != null && _selected == null) {
      try {
        final result = await ref
            .read(apiClientProvider)
            .request<Map<String, dynamic>>(
              path: '/conversations',
              method: 'POST',
              data: {'shopId': widget.shopId},
              parser: (data) => Map<String, dynamic>.from(data as Map),
            );
        _selected = result['id'] as String;
      } on ApiException catch (error) {
        _showError(error);
        return;
      }
    }
    if (mounted) await _load();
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
        queryParameters: {'page': _page, 'limit': 20},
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
        _conversations = (conversations['items'] as List)
            .map((e) => Map<String, dynamic>.from(e as Map))
            .toList();
        _total = (conversations['total'] as num).toInt();
        if (messages != null) {
          _messages = (messages['items'] as List)
              .map((e) => Map<String, dynamic>.from(e as Map))
              .toList();
          _messageTotal = (messages['total'] as num).toInt();
        }
      });
    } on ApiException catch (error) {
      _showError(error);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _onMessageChanged(String value) {
    final referenceId = _selected;
    if (referenceId == null) return;
    final realtime = ref.read(clientRealtimeMessagesProvider);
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
    if (_selected == null || _text.text.trim().isEmpty || _sending) return;
    setState(() => _sending = true);
    try {
      await ref
          .read(apiClientProvider)
          .request<void>(
            path: '/conversations/$_selected/messages',
            method: 'POST',
            data: {'body': _text.text.trim()},
            parser: (_) {},
          );
      _typingTimer?.cancel();
      if (_selected != null) ref.read(clientRealtimeMessagesProvider).setTyping(kind: 'SHOP', referenceId: _selected!, typing: false);
      _text.clear();
      _messagePage = 1;
      await _load();
    } on ApiException catch (error) {
      _showError(error);
    } finally {
      if (mounted) setState(() => _sending = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('Discussions'),
      actions: [
        IconButton(
          onPressed: _loading ? null : _start,
          icon: const Icon(Icons.refresh),
        ),
      ],
    ),
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        if (_loading) const LinearProgressIndicator(),
        if (_error != null) Text(_error!),
        if (!_loading && _conversations.isEmpty)
          const Text('Aucune discussion.'),
        for (final conversation in _conversations)
          ListTile(
            title: Text((conversation['shop'] as Map)['name'] as String),
            subtitle: Text(_onlineUserIds.contains(((conversation['shop'] as Map?)?['userId'])?.toString()) ? 'Interlocuteur en ligne' : 'Discussion'),
            selected: conversation['id'] == _selected,
            onTap: _loading
                ? null
                : () {
                    setState(() {
                      _selected = conversation['id'] as String;
                      _messagePage = 1;
                      _messages = [];
                    });
                    _load();
                  },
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
        if (_selected != null) ...[
          const Divider(),
          for (final message in _messages)
            ListTile(
              title: Text((message['sender'] as Map)['name'] as String),
              subtitle: Text(message['body'] as String),
            ),
          Row(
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
          TextField(
            controller: _text,
            onChanged: _onMessageChanged,
            maxLength: 2000,
            decoration: InputDecoration(labelText: 'Votre message', helperText: _typingUserId != null ? 'Votre interlocuteur écrit…' : null),
          ),
          FilledButton(
            onPressed: _sending ? null : _send,
            child: const Text('Envoyer'),
          ),
        ],
      ],
    ),
  );
}
