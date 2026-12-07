# SuguBa

SuguBa est une plateforme de commerce local composée d'une API NestJS, de deux interfaces React et de deux applications Flutter. Le projet couvre le catalogue public, les boutiques, les produits, les commandes, les abonnements commerciaux, les agents et leurs permissions.

## Architecture

```text
SuguBa/
├── backend/                 API NestJS, Prisma et PostgreSQL
├── admin/                   Interface d'administration React/Vite
├── web/                     Vitrine catalogue React/Vite
└── mobile/
    ├── apps/suguba_client/  Application mobile acheteur
    ├── apps/suguba_pro/     Application mobile marchand/agent
    └── packages/suguba_shared/ Modèles partagés et client API
```

## Fonctionnalités

### API

- Authentification JWT par identifiant et mot de passe.
- Comptes actifs, rôles et permissions par utilisateur.
- Boutiques, abonnements, vérification et publication.
- Produits, catégories, variantes, stock et commandes.
- Upload d'images JPG, PNG et WebP, avec plusieurs images par produit.
- Agents de boutique avec permissions personnalisées.
- Gestion administrative des utilisateurs.
- Catalogue public filtrable par recherche, catégorie, quartier et stock.
- Protection contre la survente et restauration unique du stock lors des annulations.
- Disponibilité publique cohérente avec le statut de la boutique et de son abonnement.

### Administration

- Tableau de bord basé sur les données réelles.
- CRUD boutiques, catégories, produits, utilisateurs, commandes et agents.
- Publication/dépublication manuelle des produits.
- Gestion du prix et du stock des variantes.
- Attribution des rôles et permissions.
- Upload et aperçu de plusieurs images produit.
- Photo de profil utilisateur.
- Recherche et affichage des détails.

### Web et mobile

- Catalogue public connecté à l'API.
- Applications Flutter client et professionnelle.
- Panier avec création d'une commande par boutique.
- Checkout à la livraison ou par Mobile Money.
- Stockage sécurisé du token JWT.
- Sélection automatique de la boutique active dans SuguBa Pro.

## Prérequis

- Node.js 20 ou supérieur.
- npm 10 ou supérieur.
- PostgreSQL 15 ou supérieur.
- Flutter stable avec Dart 3.14 ou supérieur.
- Git.

## Installation backend

```powershell
cd backend
npm install
Copy-Item .env.example .env
```

Compléter `backend/.env` :

```dotenv
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/suguba?schema=public"
JWT_SECRET="remplacer-par-au-moins-32-caracteres-aleatoires"
JWT_EXPIRES_IN="15m"
CORS_ORIGINS="http://localhost:5173,http://localhost:5174,http://127.0.0.1:5173,http://127.0.0.1:5174"
PORT=3000
PUBLIC_API_URL="http://localhost:3000"
```

Créer le schéma et charger les données de démonstration :

```powershell
npx prisma generate
npx prisma migrate deploy
npm run prisma:seed
```

Le mot de passe de démonstration du seed peut être changé avec `SEED_PASSWORD`.

Créer ou mettre à jour le compte administrateur :

```powershell
npm run superadmin:create -- admin Admin@123 +22360000001 "Super Admin Suguba"
```

Démarrer l'API :

```powershell
npm run start:dev
```

L'API écoute par défaut sur `http://localhost:3000/api/v1`.

## Interfaces React

### Administration

```powershell
cd admin
npm install
npm run dev
```

URL locale habituelle : `http://localhost:5174`.

Pour cibler un autre backend :

```dotenv
VITE_API_BASE_URL=http://localhost:3000/api/v1
```

### Vitrine web

```powershell
cd web
npm install
npm run dev
```

URL locale habituelle : `http://localhost:5173`.

Build de production :

```powershell
cd admin
npm run build

cd ..\web
npm run build
```

## Applications Flutter

```powershell
flutter pub get --directory mobile\packages\suguba_shared
flutter pub get --directory mobile\apps\suguba_client
flutter pub get --directory mobile\apps\suguba_pro
```

Application client :

```powershell
cd mobile\apps\suguba_client
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
```

Application professionnelle :

```powershell
cd mobile\apps\suguba_pro
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:3000/api/v1
```

`10.0.2.2` convient à l'émulateur Android. Pour iOS Simulator, le web ou un appareil physique, fournir une URL accessible depuis l'appareil concerné. En production, utiliser une URL HTTPS.

## Règle de disponibilité

Un produit est visible dans le catalogue public lorsque :

- le produit est publié ;
- la boutique est publiée ;
- l'abonnement est `TRIAL` ou `ACTIVE` et n'est pas expiré ;
- une boutique sous abonnement `ACTIVE` est vérifiée ;
- pendant un `TRIAL` valide, la vérification finale n'est pas requise.

Un produit publié reste conservé dans l'administration lorsqu'il est masqué par l'état de sa boutique, afin de pouvoir le réactiver ultérieurement.

## Tests et validation

Backend :

```powershell
cd backend
npm test
npm run build
```

Interfaces web :

```powershell
cd admin
npm run build

cd ..\web
npm run build
```

Flutter :

```powershell
cd mobile\apps\suguba_client
flutter analyze

cd ..\suguba_pro
flutter analyze

cd ..\..\packages\suguba_shared
flutter analyze
```

## Sécurité et fichiers locaux

Ne pas versionner :

- `backend/.env` et les secrets JWT ;
- les images uploadées dans `backend/uploads/` ;
- les dépendances, builds et caches ;
- les clés Android/iOS de production.

Les variables attendues sont documentées dans `backend/.env.example`. Pour un déploiement, utiliser un stockage objet ou un CDN persistant à la place du stockage local `uploads/`.

## Principaux endpoints

| Méthode | Endpoint | Description |
| --- | --- | --- |
| `POST` | `/api/v1/auth/login` | Connexion |
| `GET` | `/api/v1/auth/me` | Profil et boutiques accessibles |
| `GET` | `/api/v1/catalog/products` | Catalogue public |
| `GET` | `/api/v1/shops` | Boutiques |
| `GET` | `/api/v1/categories` | Catégories |
| `GET` | `/api/v1/products/merchant` | Produits accessibles à l'opérateur |
| `GET` | `/api/v1/orders` | Commandes accessibles |
| `POST` | `/api/v1/uploads/images` | Upload d'images |
| `GET` | `/api/v1/users` | Gestion utilisateurs, réservée aux admins |

## Déploiement

Avant un déploiement de production :

1. utiliser PostgreSQL persistant ;
2. définir un `JWT_SECRET` aléatoire et une expiration adaptée ;
3. configurer une `CORS_ORIGINS` stricte ;
4. fournir `PUBLIC_API_URL` avec le domaine public ;
5. migrer les images vers un stockage persistant ;
6. utiliser HTTPS ;
7. configurer une sauvegarde de la base et des médias ;
8. exécuter les tests et builds ci-dessus.
