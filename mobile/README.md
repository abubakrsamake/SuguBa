# SuguBa mobile

Workspace Flutter composé de deux applications séparées et d’un package partagé.

```text
mobile/
├── apps/
│   ├── suguba_client/          # Acheteurs: catalogue, panier, checkout, suivi
│   └── suguba_pro/             # Marchands et ShopMember
└── packages/
    └── suguba_shared/          # Modèles, permissions, Dio, stockage sécurisé
```

## Prérequis

- Flutter stable avec Dart 3.14+
- Backend NestJS accessible (par défaut depuis l’émulateur Android: `http://10.0.2.2:3000/api/v1`)

Installer les dépendances depuis chaque package:

```powershell
flutter pub get --directory mobile\packages\suguba_shared
flutter pub get --directory mobile\apps\suguba_client
flutter pub get --directory mobile\apps\suguba_pro
```

## Application acheteur

Le catalogue donne accès aux fiches produit, aux paliers de prix de gros et
aux vitrines publiques des boutiques. Le panier calcule les prix par variante
selon le mode configuré par le marchand.
La création de compte, les favoris et les discussions sont accessibles depuis
« Compte ». Le panier est accessible sans compte et conservé pendant la
connexion ; un compte actif est requis pour commander, enregistrer un favori
ou contacter la boutique depuis une fiche produit. Il est conservé en mémoire
pendant l'utilisation de l'application et effacé à la déconnexion.

```powershell
cd mobile\apps\suguba_client
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
```

### Google sur mobile

Configurer dans Google Cloud un client OAuth Web et un client Android associé
au nom de package et à l'empreinte SHA-1 de chaque clé de signature utilisée.
Ajouter l'ID Web à `GOOGLE_CLIENT_IDS` côté backend, puis construire l'application
avec `--dart-define=GOOGLE_WEB_CLIENT_ID=<id-client-web>`.
Sur iOS, créer aussi un client OAuth iOS pour le bundle ID, ajouter son ID à
`GOOGLE_CLIENT_IDS`, passer `--dart-define=GOOGLE_IOS_CLIENT_ID=<id-client-ios>`
et configurer le schéma URL inversé du client iOS dans `ios/Runner/Info.plist`
(`CFBundleURLTypes`) conformément à la documentation Google Sign-In.
Les identifiants et la configuration propres au projet doivent être fournis ;
la connexion Google réelle n'est pas activée sans eux. Vérifier également les
exigences App Store concernant Sign in with Apple avant publication iOS : cette
méthode n'est pas encore implémentée.

## Application professionnelle

Dans les produits, modifier une variante pour définir ses paliers et choisir
un tarif appliqué à toutes les unités ou des tranches progressives.
L'onglet Messages permet aux propriétaires et agents autorisés de consulter et
de répondre aux discussions. Utiliser Actualiser pour récupérer les réponses.
Le propriétaire dispose d'un onglet Statistiques avec graphiques sur 7, 30 ou
90 jours. Les commandes y sont regroupées par date de création en UTC et leur
statut actuel. Le volume confirmé n'est pas un encaissement vérifié.
Dans Produits, « Alertes de stock » liste les variantes en rupture ou sous le
seuil ; ce dernier se modifie avec le profil de boutique. Dans Commandes, les
personnes autorisées peuvent rechercher, consulter les détails, annuler selon
leurs permissions et partager un CSV de toutes les commandes de leur boutique.

```powershell
cd mobile\apps\suguba_pro
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
```

Pour un appareil physique ou iOS Simulator, remplacer l’URL par l’adresse réseau
joignable du backend. Le token JWT est conservé avec `flutter_secure_storage`.
L’application Pro récupère les permissions effectives depuis `GET /auth/me` et
ajoute automatiquement `x-shop-id` à partir de la boutique active.

## Points d’intégration

- Le endpoint `POST /auth/login` attend un identifiant (`id`, `username` ou `phone`)
  et un `password`; le compte doit être `ACTIVE`.
- `GET /catalog/products` alimente le catalogue public.
- Le panier crée automatiquement une commande distincte pour chaque boutique.
- Le filtre de quartier est transmis au catalogue via `neighborhood`.
