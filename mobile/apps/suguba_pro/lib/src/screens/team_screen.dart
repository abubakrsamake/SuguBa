import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';

class TeamScreen extends ConsumerWidget {
  const TeamScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final team = ref.watch(teamProvider);
    final shop = ref.watch(activeShopProvider);
    return Scaffold(
      floatingActionButton: team.maybeWhen(
        data: (members) {
          final active = members.where((member) => member.isActive).length;
          final limit = shop?.subscription?.maxAgents ?? 0;
          return active >= limit
              ? null
              : FloatingActionButton(
                  onPressed: () => _addMember(context, ref),
                  tooltip: 'Inviter un agent',
                  child: const Icon(Icons.person_add),
                );
        },
        orElse: () => null,
      ),
      body: team.when(
        loading: () => const Center(child: CircularProgressIndicator()),
        error: (error, __) => Center(
          child: Text(error is ApiException ? error.message : error.toString()),
        ),
        data: (members) => ListView(
          padding: const EdgeInsets.all(12),
          children: [
            Card(
              child: ListTile(
                leading: const Icon(Icons.group_add),
                title: Text(
                  '${members.where((member) => member.isActive).length} / ${shop?.subscription?.maxAgents ?? 0} agents actifs',
                ),
                subtitle: const Text(
                  'Accès réservé au propriétaire de la boutique.',
                ),
              ),
            ),
            for (final member in members)
              Card(
                child: ListTile(
                  title: Text(member.name),
                  subtitle: Text('${member.phone} • ${member.role}'),
                  trailing: member.isActive
                      ? IconButton(
                          tooltip: 'Désactiver',
                          onPressed: () => _deactivate(context, ref, member),
                          icon: const Icon(Icons.person_off_outlined),
                        )
                      : const Chip(label: Text('Inactif')),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Future<void> _addMember(BuildContext context, WidgetRef ref) async {
    final phone = TextEditingController();
    final name = TextEditingController();
    var role = 'SALES_AGENT';
    final result = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (dialogContext, setState) => AlertDialog(
          title: const Text('Ajouter un agent'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
              TextField(
                controller: phone,
                keyboardType: TextInputType.phone,
                decoration: const InputDecoration(labelText: 'Téléphone'),
              ),
              TextField(
                controller: name,
                decoration: const InputDecoration(labelText: 'Nom'),
              ),
              DropdownButtonFormField<String>(
                initialValue: role,
                decoration: const InputDecoration(labelText: 'Rôle'),
                items: const ['MANAGER', 'SALES_AGENT', 'CATALOG_AGENT']
                    .map(
                      (value) =>
                          DropdownMenuItem(value: value, child: Text(value)),
                    )
                    .toList(),
                onChanged: (value) => setState(() => role = value!),
              ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialogContext),
              child: const Text('Annuler'),
            ),
            FilledButton(
              onPressed: () async {
                try {
                  final shopId = ref.read(activeShopIdProvider);
                  await ref
                      .read(apiClientProvider)
                      .request<void>(
                        method: 'POST',
                        path: '/shops/$shopId/members',
                        data: {
                          'phone': phone.text.trim(),
                          'name': name.text.trim(),
                          'role': role,
                          'customPermissions': <String>[],
                        },
                        parser: (_) {},
                      );
                  if (dialogContext.mounted) Navigator.pop(dialogContext, true);
                } on ApiException catch (error) {
                  if (dialogContext.mounted) {
                    ScaffoldMessenger.of(dialogContext)
                        .showSnackBar(SnackBar(content: Text(error.message)));
                  }
                }
              },
              child: const Text('Ajouter'),
            ),
          ],
        ),
      ),
    );
    phone.dispose();
    name.dispose();
    if (result == true) ref.invalidate(teamProvider);
  }

  Future<void> _deactivate(
    BuildContext context,
    WidgetRef ref,
    TeamMember member,
  ) async {
    final shopId = ref.read(activeShopIdProvider);
    try {
      await ref
          .read(apiClientProvider)
          .request<void>(
            method: 'PATCH',
            path: '/shops/$shopId/members/${member.id}',
            data: {'isActive': false},
            parser: (_) {},
          );
      ref.invalidate(teamProvider);
    } on ApiException catch (error) {
      if (context.mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(error.message)));
      }
    }
  }
}
