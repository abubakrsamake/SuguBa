import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:suguba_shared/suguba_shared.dart';

import '../providers.dart';
import 'stock_alerts_screen.dart';

class ProductsScreen extends ConsumerStatefulWidget {
  const ProductsScreen({super.key});

  @override
  ConsumerState<ProductsScreen> createState() => _ProductsScreenState();
}

class _ProductsScreenState extends ConsumerState<ProductsScreen> {
  int _page = 1;

  @override
  Widget build(BuildContext context) {
    final products = ref.watch(merchantProductsProvider(_page));
    final shop = ref.watch(activeShopProvider);
    final canAdd = hasShopPermission(shop, SugubaPermissions.addProduct);
    final canChange = hasShopPermission(shop, SugubaPermissions.changeProduct);
    return Scaffold(
      floatingActionButton: canAdd
          ? FloatingActionButton(
              tooltip: 'Ajouter un produit',
              onPressed: () => _showCreateProduct(context, ref),
              child: const Icon(Icons.add),
            )
          : null,
      body: Column(
        children: [
          if (shop != null)
            Align(
              alignment: Alignment.centerRight,
              child: TextButton.icon(
                onPressed: () => Navigator.push(
                  context,
                  MaterialPageRoute<void>(
                    builder: (_) => StockAlertsScreen(shopId: shop.shopId),
                  ),
                ),
                icon: const Icon(Icons.warning_amber),
                label: const Text('Alertes de stock'),
              ),
            ),
          Expanded(
            child: products.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (error, __) => _ScreenError(
                error: error,
                onRetry: () => ref.invalidate(merchantProductsProvider),
              ),
              data: (result) => Column(
                children: [
                  Expanded(
                    child: RefreshIndicator(
                      onRefresh: () =>
                          ref.refresh(merchantProductsProvider(_page).future),
                      child: result.items.isEmpty
                          ? ListView(
                              children: const [
                                SizedBox(height: 140),
                                Center(
                                  child: Text(
                                    'Aucun produit dans cette boutique.',
                                  ),
                                ),
                              ],
                            )
                          : ListView.builder(
                              itemCount: result.items.length,
                              itemBuilder: (_, index) {
                                final product = result.items[index];
                                return Card(
                                  margin: const EdgeInsets.fromLTRB(
                                    12,
                                    8,
                                    12,
                                    0,
                                  ),
                                  child: ExpansionTile(
                                    leading: const Icon(
                                      Icons.inventory_2_outlined,
                                    ),
                                    title: Text(product.name),
                                    subtitle: Text(
                                      product.isPublished
                                          ? 'Publié'
                                          : 'Brouillon',
                                    ),
                                    children: [
                                      for (final variant in product.variants)
                                        ListTile(
                                          title: Text(
                                            [variant.size, variant.color]
                                                .whereType<String>()
                                                .join(' / ')
                                                .ifEmpty('Standard'),
                                          ),
                                          subtitle: Text(
                                            [
                                              if (variant.sku?.isNotEmpty == true) 'SKU ${variant.sku}',
                                              formatFcfa(variant.price),
                                              'Stock ${variant.stockQty}',
                                              '${variant.priceTiers.length} palier(s)',
                                            ].join(' • '),
                                          ),
                                          trailing: canChange
                                              ? IconButton(
                                                  tooltip:
                                                      'Modifier la variante',
                                                  onPressed: () => _editVariant(
                                                    context,
                                                    ref,
                                                    product,
                                                    variant,
                                                  ),
                                                  icon: const Icon(Icons.edit),
                                                )
                                              : const Icon(
                                                  Icons.visibility_outlined,
                                                ),
                                        ),
                                      const Divider(),
                                      _ProductQuestionsPanel(productId: product.id),
                                    ],
                                  ),
                                );
                              },
                            ),
                    ),
                  ),
                  Row(
                    children: [
                      TextButton(
                        onPressed: _page <= 1
                            ? null
                            : () => setState(() => _page--),
                        child: const Text('Précédent'),
                      ),
                      Text('Page $_page · ${result.total} produit(s)'),
                      TextButton(
                        onPressed: _page * 20 >= result.total
                            ? null
                            : () => setState(() => _page++),
                        child: const Text('Suivant'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }

  Future<void> _showCreateProduct(BuildContext context, WidgetRef ref) async {
    final name = TextEditingController();
    final variants = <({
      TextEditingController size,
      TextEditingController color,
      TextEditingController sku,
      TextEditingController price,
      TextEditingController stock,
    })>[];
    void addVariant() => variants.add((
      size: TextEditingController(),
      color: TextEditingController(),
      sku: TextEditingController(),
      price: TextEditingController(),
      stock: TextEditingController(text: '1'),
    ));
    final attributes = <({TextEditingController key, TextEditingController value})>[];
    String? selectedCategoryId;
    Category? selectedCategory;
    final categories = await ref.read(merchantCategoriesProvider.future);
    if (!context.mounted) return;
    void addAttribute() => attributes.add((
      key: TextEditingController(),
      value: TextEditingController(),
    ));
    addAttribute();
    addVariant();
    final result = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (dialogContext, setDialogState) => AlertDialog(
          title: const Text('Nouveau produit'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<String>(
                  value: selectedCategoryId,
                  decoration: const InputDecoration(labelText: 'Catégorie'),
                  items: [
                    for (final category in categories)
                      DropdownMenuItem(value: category.id, child: Text(category.name)),
                  ],
                  onChanged: (value) => setDialogState(() {
                    selectedCategoryId = value;
                    selectedCategory = null;
                    for (final item in categories) {
                      if (item.id == value) { selectedCategory = item; break; }
                    }
                    for (final entry in attributes) { entry.key.dispose(); entry.value.dispose(); }
                    attributes.clear();
                    for (final field in selectedCategory?.attributeTemplates ?? const <CategoryAttributeTemplate>[]) {
                      attributes.add((key: TextEditingController(text: field.key), value: TextEditingController()));
                    }
                  }),
                ),
                TextField(
                  controller: name,
                  decoration: const InputDecoration(labelText: 'Nom'),
                ),
                const SizedBox(height: 16),
                const Align(
                  alignment: Alignment.centerLeft,
                  child: Text('Déclinaisons et variantes vendables',
                      style: TextStyle(fontWeight: FontWeight.w600)),
                ),
                const Align(
                  alignment: Alignment.centerLeft,
                  child: Text('Chaque combinaison possède son propre prix et son stock.',
                      style: TextStyle(fontSize: 12)),
                ),
                for (var index = 0; index < variants.length; index++)
                  Card(
                    margin: const EdgeInsets.only(top: 8),
                    child: Padding(
                      padding: const EdgeInsets.all(10),
                      child: Column(
                        children: [
                          Row(
                            children: [
                              Expanded(child: Text('Variante ${index + 1}',
                                  style: const TextStyle(fontWeight: FontWeight.w600))),
                              if (variants.length > 1)
                                IconButton(
                                  tooltip: 'Retirer cette variante',
                                  onPressed: () => setDialogState(() {
                                    final removed = variants.removeAt(index);
                                    removed.size.dispose();
                                    removed.color.dispose();
                                    removed.sku.dispose();
                                    removed.price.dispose();
                                    removed.stock.dispose();
                                  }),
                                  icon: const Icon(Icons.delete_outline),
                                ),
                            ],
                          ),
                          Column(
                            children: [
                              TextField(
                                controller: variants[index].size,
                                decoration: const InputDecoration(
                                  labelText: 'Taille / capacité', hintText: 'Ex. XL, 128 Go'),
                              ),
                              const SizedBox(height: 10),
                              TextField(
                                controller: variants[index].color,
                                decoration: const InputDecoration(labelText: 'Couleur'),
                              ),
                            ],
                          ),
                          TextField(
                            controller: variants[index].sku,
                            decoration: const InputDecoration(labelText: 'SKU (facultatif)'),
                          ),
                          Column(
                            children: [
                              TextField(
                                controller: variants[index].price,
                                keyboardType: const TextInputType.numberWithOptions(decimal: true),
                                decoration: const InputDecoration(labelText: 'Prix FCFA'),
                              ),
                              const SizedBox(height: 10),
                              TextField(
                                controller: variants[index].stock,
                                keyboardType: TextInputType.number,
                                decoration: const InputDecoration(labelText: 'Stock'),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ),
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    onPressed: variants.length >= 50 ? null : () => setDialogState(addVariant),
                    icon: const Icon(Icons.add),
                    label: const Text('Ajouter une variante'),
                  ),
                ),
                const SizedBox(height: 16),
                const Align(
                  alignment: Alignment.centerLeft,
                  child: Text(
                    'Caractéristiques propres à la catégorie',
                    style: TextStyle(fontWeight: FontWeight.w600),
                  ),
                ),
                const Align(
                  alignment: Alignment.centerLeft,
                  child: Text(
                    'Les champs proposés changent selon la catégorie. Vous pouvez aussi ajouter vos propres caractéristiques.',
                    style: TextStyle(fontSize: 12),
                  ),
                ),
                for (var index = 0; index < attributes.length; index++)
                  Builder(builder: (context) {
                    final field = index < (selectedCategory?.attributeTemplates.length ?? 0)
                        ? selectedCategory!.attributeTemplates[index]
                        : null;
                    final valueField = field?.type == 'select' || field?.type == 'boolean';
                    final choices = field?.type == 'boolean'
                        ? const ['true', 'false']
                        : field?.options ?? const <String>[];
                    return Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: field == null
                              ? TextField(
                                  controller: attributes[index].key,
                                  decoration: const InputDecoration(
                                    labelText: 'Caractéristique personnalisée',
                                    hintText: 'Ex. Matière',
                                  ),
                                )
                              : Padding(
                                  padding: const EdgeInsets.only(top: 18),
                                  child: Text(field.label, style: const TextStyle(fontWeight: FontWeight.w600)),
                                ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: valueField
                              ? DropdownButtonFormField<String>(
                                  value: attributes[index].value.text.isEmpty ? null : attributes[index].value.text,
                                  decoration: InputDecoration(
                                    labelText: field!.required ? 'Valeur *' : 'Valeur',
                                  ),
                                  items: [
                                    for (final option in choices)
                                      DropdownMenuItem(value: option, child: Text(field.type == 'boolean' ? (option == 'true' ? 'Oui' : 'Non') : option)),
                                  ],
                                  onChanged: (value) => attributes[index].value.text = value ?? '',
                                )
                              : TextField(
                                  controller: attributes[index].value,
                                  keyboardType: field?.type == 'number' ? const TextInputType.numberWithOptions(decimal: true) : TextInputType.text,
                                  decoration: InputDecoration(
                                    labelText: field?.required == true ? 'Valeur *' : 'Valeur',
                                    hintText: field?.unit == null ? null : 'Unité : ${field!.unit}',
                                  ),
                                ),
                        ),
                        if (field == null)
                          IconButton(
                            tooltip: 'Supprimer',
                            onPressed: () => setDialogState(() {
                              final removed = attributes.removeAt(index);
                              removed.key.dispose();
                              removed.value.dispose();
                            }),
                            icon: const Icon(Icons.remove_circle_outline),
                          ),
                      ],
                    );
                  }),
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    onPressed: attributes.length >= 30
                        ? null
                        : () => setDialogState(addAttribute),
                    icon: const Icon(Icons.add),
                    label: const Text('Ajouter une caractéristique'),
                  ),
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
                  if (variants.isEmpty) {
                    throw const FormatException('Ajoutez au moins une variante.');
                  }
                  for (var index = 0; index < variants.length; index++) {
                    final item = variants[index];
                    final amount = _parseVariantPrice(item.price.text);
                    final quantity = _parseVariantStock(item.stock.text);
                    if (amount <= 0 || quantity < 0) {
                      throw FormatException('Vérifiez le prix et le stock de la variante ${index + 1}.');
                    }
                  }
                  final skus = variants
                      .map((item) => item.sku.text.trim().toLowerCase())
                      .where((value) => value.isNotEmpty)
                      .toList();
                  if (skus.toSet().length != skus.length) {
                    throw const FormatException('Chaque SKU doit être unique.');
                  }
                  final values = <String, String>{};
                  for (final entry in attributes) {
                    final key = entry.key.text.trim();
                    final value = entry.value.text.trim();
                    if (key.isEmpty && value.isEmpty) continue;
                    if (key.isEmpty || value.isEmpty) {
                      throw const FormatException('Renseignez le nom et la valeur de chaque caractéristique.');
                    }
                    values[key] = value;
                  }
                  for (final field in selectedCategory?.attributeTemplates ?? const <CategoryAttributeTemplate>[]) {
                    final entry = attributes.firstWhere((item) => item.key.text == field.key);
                    if (field.required && entry.value.text.trim().isEmpty) {
                      throw FormatException('Le champ « ${field.label} » est obligatoire.');
                    }
                  }
                  await ref
                      .read(apiClientProvider)
                      .request<void>(
                        method: 'POST',
                        path: '/products',
                        data: {
                          'name': name.text.trim(),
                          'categoryId': ?selectedCategoryId,
                          'slug': name.text
                              .trim()
                              .toLowerCase()
                              .replaceAll(RegExp(r'[^a-z0-9]+'), '-')
                              .replaceAll(RegExp(r'^-|-$'), ''),
                          'isPublished': false,
                          'minOrderQty': 1,
                          'attributes': values,
                          'variants': [
                            for (final variant in variants)
                              {
                                if (variant.size.text.trim().isNotEmpty)
                                  'size': variant.size.text.trim(),
                                if (variant.color.text.trim().isNotEmpty)
                                  'color': variant.color.text.trim(),
                                if (variant.sku.text.trim().isNotEmpty)
                                  'sku': variant.sku.text.trim(),
                                'price': _parseVariantPrice(variant.price.text),
                                'stockQty': _parseVariantStock(variant.stock.text),
                              },
                          ],
                        },
                        parser: (_) {},
                      );
                  if (dialogContext.mounted) Navigator.pop(dialogContext, true);
                } on Object catch (error) {
                  if (dialogContext.mounted) {
                    ScaffoldMessenger.of(dialogContext)
                        .showSnackBar(SnackBar(content: Text(_message(error))));
                  }
                }
              },
              child: const Text('Créer'),
            ),
          ],
        ),
      ),
    );
    name.dispose();
    for (final variant in variants) {
      variant.size.dispose();
      variant.color.dispose();
      variant.sku.dispose();
      variant.price.dispose();
      variant.stock.dispose();
    }
    for (final entry in attributes) {
      entry.key.dispose();
      entry.value.dispose();
    }
    if (result == true) ref.invalidate(merchantProductsProvider);
  }

  Future<void> _editVariant(
    BuildContext context,
    WidgetRef ref,
    Product product,
    ProductVariant variant,
  ) async {
    final size = TextEditingController(text: variant.size ?? '');
    final color = TextEditingController(text: variant.color ?? '');
    final sku = TextEditingController(text: variant.sku ?? '');
    final stock = TextEditingController(text: '${variant.stockQty}');
    final price = TextEditingController(text: '${variant.price}');
    var pricingMode = variant.pricingMode;
    final tiers = variant.priceTiers
        .map(
          (tier) => (
            quantity: TextEditingController(text: '${tier.minQuantity}'),
            price: TextEditingController(text: '${tier.price}'),
          ),
        )
        .toList();
    final result = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => StatefulBuilder(
        builder: (dialogContext, setDialogState) => AlertDialog(
          title: const Text('Variante'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                TextField(
                  controller: size,
                  maxLength: 30,
                  decoration: const InputDecoration(
                    labelText: 'Taille / capacité',
                    hintText: 'Ex. XL, 128 Go',
                  ),
                ),
                TextField(
                  controller: color,
                  maxLength: 30,
                  decoration: const InputDecoration(labelText: 'Couleur'),
                ),
                TextField(
                  controller: sku,
                  maxLength: 50,
                  decoration: const InputDecoration(labelText: 'SKU (facultatif)'),
                ),
                TextField(
                  controller: price,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  decoration: const InputDecoration(labelText: 'Prix FCFA'),
                ),
                TextField(
                  controller: stock,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(labelText: 'Stock'),
                ),
                DropdownButtonFormField<String>(
                  value: pricingMode,
                  decoration: const InputDecoration(
                    labelText: 'Calcul du prix de gros',
                  ),
                  items: const [
                    DropdownMenuItem(
                      value: 'FLAT',
                      child: Text('Palier sur toutes les unités'),
                    ),
                    DropdownMenuItem(
                      value: 'PROGRESSIVE',
                      child: Text('Par tranches progressives'),
                    ),
                  ],
                  onChanged: (value) =>
                      setDialogState(() => pricingMode = value ?? pricingMode),
                ),
                for (var index = 0; index < tiers.length; index++)
                  Padding(
                    padding: const EdgeInsets.only(top: 8),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        TextField(
                          controller: tiers[index].quantity,
                          keyboardType: TextInputType.number,
                          decoration: const InputDecoration(
                            labelText: 'Dès quantité',
                          ),
                        ),
                        const SizedBox(height: 10),
                        TextField(
                          controller: tiers[index].price,
                          keyboardType: const TextInputType.numberWithOptions(
                            decimal: true,
                          ),
                          decoration: const InputDecoration(
                            labelText: 'Prix unitaire',
                          ),
                        ),
                        Align(
                          alignment: Alignment.centerRight,
                          child: IconButton(
                            tooltip: 'Retirer le palier',
                            onPressed: () => setDialogState(() {
                              final removed = tiers.removeAt(index);
                              removed.quantity.dispose();
                              removed.price.dispose();
                            }),
                            icon: const Icon(Icons.delete_outline),
                          ),
                        ),
                      ],
                    ),
                  ),
                TextButton(
                  onPressed: tiers.length >= 20
                      ? null
                      : () => setDialogState(() {
                          tiers.add((
                            quantity: TextEditingController(),
                            price: TextEditingController(),
                          ));
                        }),
                  child: const Text('Ajouter un palier'),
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
                  await ref
                      .read(apiClientProvider)
                      .request<void>(
                        method: 'PATCH',
                        path: '/products/${product.id}/variants/${variant.id}',
                        data: {
                          'size': size.text.trim(),
                          'color': color.text.trim(),
                          'sku': sku.text.trim(),
                          'price': double.parse(price.text),
                          'stockQty': int.parse(stock.text),
                          'pricingMode': pricingMode,
                          'priceTiers': [
                            for (final tier in tiers)
                              {
                                'minQuantity': int.parse(tier.quantity.text),
                                'price': double.parse(tier.price.text),
                              },
                          ],
                        },
                        parser: (_) {},
                      );
                  if (dialogContext.mounted) Navigator.pop(dialogContext, true);
                } on Object catch (error) {
                  if (dialogContext.mounted) {
                    ScaffoldMessenger.of(dialogContext)
                        .showSnackBar(SnackBar(content: Text(_message(error))));
                  }
                }
              },
              child: const Text('Enregistrer'),
            ),
          ],
        ),
      ),
    );
    size.dispose();
    color.dispose();
    sku.dispose();
    stock.dispose();
    price.dispose();
    for (final tier in tiers) {
      tier.quantity.dispose();
      tier.price.dispose();
    }
    if (result == true) ref.invalidate(merchantProductsProvider);
  }
}

class _ProductQuestionsPanel extends ConsumerStatefulWidget {
  const _ProductQuestionsPanel({required this.productId});

  final String productId;

  @override
  ConsumerState<_ProductQuestionsPanel> createState() => _ProductQuestionsPanelState();
}

class _ProductQuestionsPanelState extends ConsumerState<_ProductQuestionsPanel> {
  late Future<List<Map<String, dynamic>>> _questions;

  @override
  void initState() {
    super.initState();
    _load();
  }

  void _load() {
    _questions = ref.read(apiClientProvider).request<List<Map<String, dynamic>>>(
      path: '/products/${widget.productId}/questions',
      parser: (data) => (data as List)
          .map((item) => Map<String, dynamic>.from(item as Map))
          .toList(),
    );
  }

  Future<void> _answer(Map<String, dynamic> question) async {
    final controller = TextEditingController(text: question['answer'] as String? ?? '');
    final answer = await showDialog<String>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Répondre à la question'),
        content: TextField(
          controller: controller,
          minLines: 2,
          maxLines: 5,
          maxLength: 2000,
          decoration: const InputDecoration(labelText: 'Votre réponse'),
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialogContext), child: const Text('Annuler')),
          FilledButton(
            onPressed: () => Navigator.pop(dialogContext, controller.text.trim()),
            child: const Text('Envoyer'),
          ),
        ],
      ),
    );
    controller.dispose();
    if (answer == null || answer.length < 2) return;
    try {
      await ref.read(apiClientProvider).request<void>(
        method: 'PATCH',
        path: '/products/${widget.productId}/questions/${question['id']}',
        data: {'answer': answer},
        parser: (_) {},
      );
      if (!mounted) return;
      setState(_load);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Réponse enregistrée.')),
      );
    } on Object catch (error) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(_message(error))),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) => FutureBuilder<List<Map<String, dynamic>>>(
    future: _questions,
    builder: (context, snapshot) {
      if (snapshot.connectionState == ConnectionState.waiting) {
        return const ListTile(title: Text('Chargement des questions…'));
      }
      if (snapshot.hasError) {
        return ListTile(
          title: const Text('Questions indisponibles'),
          trailing: IconButton(
            onPressed: () => setState(_load),
            icon: const Icon(Icons.refresh),
          ),
        );
      }
      final items = snapshot.data ?? const [];
      if (items.isEmpty) return const ListTile(title: Text('Aucune question client.'));
      return Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const ListTile(
            dense: true,
            leading: Icon(Icons.question_answer_outlined),
            title: Text('Questions des clients'),
          ),
          for (final item in items)
            ListTile(
              title: Text(item['question'] as String? ?? ''),
              subtitle: Text(
                item['answer'] as String? ?? 'En attente de votre réponse',
              ),
              trailing: IconButton(
                tooltip: 'Répondre',
                onPressed: () => _answer(item),
                icon: const Icon(Icons.reply),
              ),
            ),
        ],
      );
    },
  );
}

class _ScreenError extends StatelessWidget {
  const _ScreenError({required this.error, required this.onRetry});

  final Object error;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Center(
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        Text(_message(error), textAlign: TextAlign.center),
        TextButton(onPressed: onRetry, child: const Text('Réessayer')),
      ],
    ),
  );
}

String _message(Object error) =>
    error is ApiException ? error.message : error.toString();

extension on String {
  String ifEmpty(String fallback) => isEmpty ? fallback : this;
}

double _parseVariantPrice(String value) {
  final parsed = double.tryParse(value.trim().replaceAll(',', '.'));
  if (parsed == null || !parsed.isFinite || parsed <= 0) {
    throw const FormatException('Le prix de chaque variante doit être supérieur à zéro.');
  }
  return parsed;
}

int _parseVariantStock(String value) {
  final parsed = int.tryParse(value.trim());
  if (parsed == null || parsed < 0) {
    throw const FormatException('Le stock doit être un nombre entier positif ou nul.');
  }
  return parsed;
}
