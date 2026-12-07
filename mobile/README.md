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

```powershell
cd mobile\apps\suguba_client
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
```

## Application professionnelle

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
