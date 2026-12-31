# Paiements provisoires et intégration CinetPay

**Statut :** décision d'architecture préparatoire — aucune méthode de paiement hors ligne ni aucun connecteur CinetPay n'est activé par ce document.  
**Branche cible :** `security/backend-hardening`  
**Décision produit :** espèces à la livraison + Mobile Money manuel limité à Orange Money et Moov Money ; CinetPay comme passerelle automatisée ultérieure, limitée à ces deux opérateurs pour le Mali. Wave est reporté et ne doit pas être proposé. **Les paiements Mobile Money manuels sont envoyés sur un compte officiel SuguBa (option A), qui centralise les encaissements avant reversement aux commerçants.**

## 1. État du backend au moment de cette décision

Le backend possède déjà :
- `PaymentMethod.CASH_ON_DELIVERY` et `PaymentMethod.MOBILE_MONEY` dans Prisma ;
- un flux de paiement fournisseur avec idempotence, validation des montants, webhooks authentifiés par adaptateur et journal comptable ;
- un séquestre de commission créé lors du règlement Mobile Money ;
- une confirmation de livraison qui libère ce séquestre et crédite le portefeuille commerçant.

Mais la création de commande refuse actuellement `CASH_ON_DELIVERY`, et le DTO Zod n'accepte que `MOBILE_MONEY`. Le flux de livraison exige `paidAt` et un `OrderCommission` au statut `HELD`. Il serait donc dangereux d'autoriser seulement la valeur `CASH_ON_DELIVERY` sans ajouter le règlement et les écritures comptables correspondants.

## 2. Règles fonctionnelles provisoires

### A. Espèces à la livraison

1. Le client crée la commande avec `CASH_ON_DELIVERY`. Aucune date `paidAt` n'est définie à la création.
2. Le commerçant accepte la commande ; celle-ci peut être affectée à un livreur.
3. Le livreur collecte le montant exact en espèces au moment de la remise.
4. Le flux doit enregistrer une déclaration de collecte liée à la commande, au livreur, au montant attendu et à l'heure. Le client confirme ensuite la réception depuis son compte SuguBa ; en cas de dépôt sans présence, le livreur transmet une photo privée, les coordonnées GPS et son attestation électronique, puis le client confirme ou signale un problème.
5. Le backend ne marque la commande comme encaissée et ne crée les écritures de règlement qu'après validation de toutes les conditions de collecte et de livraison.
6. Si la collecte n'est pas confirmée ou si le montant diffère, la commande doit rester en état d'exception et ne doit pas libérer le séquestre.

**À implémenter avant activation :** un état de collecte explicite et idempotent, une autorisation dédiée au livreur affecté, un montant immuable dérivé de la commande (jamais fourni librement par le client), une piste d'audit et des tests de concurrence. La confirmation hybride établit la remise au client ; elle ne prouve pas à elle seule que l'argent COD a été encaissé.

### B. Mobile Money manuel

Le périmètre provisoire est strictement limité à **Orange Money** et **Moov Money**. Wave est exclu de l'interface, des instructions de paiement et des parcours de confirmation jusqu'à une décision ultérieure. La présence éventuelle de `WAVE` dans l'enum Prisma historique ne vaut pas autorisation de l'exposer.

1. Le client sélectionne `MOBILE_MONEY` et reçoit les instructions de paiement configurées par SuguBa.
2. Une référence ou une capture fournie par le client est une information de rapprochement, jamais une preuve de paiement.
3. Un utilisateur autorisé vérifie l'encaissement directement dans le compte/wallet destinataire avant de confirmer.
4. Le backend enregistre l'opérateur, la référence externe, le montant, l'identité du vérificateur et l'horodatage. Une référence externe ne peut être confirmée deux fois.
5. La confirmation est atomique et idempotente : elle crée le règlement, les commissions et les écritures comptables une seule fois.
6. Tant que le paiement n'est pas vérifié, `paidAt` reste nul et la commande ne peut pas passer à la livraison.

**Décision prise : option A.** Le client envoie le paiement sur le compte officiel SuguBa ; SuguBa centralise les fonds, vérifie l'encaissement dans le compte destinataire, puis comptabilise séparément la somme due au commerçant et la commission SuguBa avant le reversement. Le numéro officiel, le nom du titulaire et les instructions exactes doivent provenir de la configuration opérationnelle validée ; ils ne doivent pas être codés en dur ni inventés. Le rapprochement doit être effectué par un administrateur disposant d'une permission financière dédiée. Le commerçant ne peut pas confirmer lui-même qu'un paiement a été reçu sur le compte central SuguBa.

**Coordonnées initiales communiquées pour la configuration de lancement (Mali) :**
- Orange Money : `84507563`
- Moov Money : `62025994`

Ces valeurs sont des valeurs initiales, pas des constantes applicatives. **Le premier lot technique est maintenant ajouté sur la branche** : modèle Prisma persistant, migration SQL, API publique de lecture et API admin de modification, écran « Paiements Mobile Money » dans l'administration, permission dédiée `payments.manage_instructions` et journal d'audit des changements. La migration initialise les numéros Orange et Moov indiqués ci-dessus, sans activer à elle seule l'encaissement manuel. Un administrateur habilité doit pouvoir modifier séparément le numéro Orange Money et le numéro Moov Money, activer/désactiver temporairement un opérateur, et enregistrer le nom du titulaire ainsi que les instructions client. Chaque modification doit être validée côté serveur et journalisée (ancienne valeur, nouvelle valeur, auteur, date/heure et motif). Prévoir une confirmation renforcée avant enregistrement et ne jamais autoriser les rôles commerçant, client ou livreur à modifier ces paramètres.

Endpoints ajoutés : `GET /api/v1/payment-instructions/public` (lecture publique limitée) ; `GET /api/v1/payment-instructions/admin` et `PATCH /api/v1/payment-instructions/admin` (réservés à un administrateur autorisé). Le PATCH exige un motif, valide les numéros, enregistre les nouvelles valeurs et écrit l'ancienne/nouvelle configuration dans `payment_instruction_audits` au sein de la même transaction.

Le backend fournit une lecture publique limitée aux seules instructions nécessaires au paiement (opérateur disponible, numéro, titulaire et texte d'instruction), sans exposer l'historique d'audit ni les données internes. La modification doit passer par une route admin protégée par une permission dédiée, par exemple `payments.manage_instructions`. Les applications Flutter, web et admin doivent consommer les valeurs depuis l'API ; aucun numéro ne doit être compilé dans leurs sources. **À faire avant activation du parcours manuel :** connecter les écrans client Flutter/web à l'endpoint public et persister un instantané des coordonnées et instructions sur chaque tentative/commande de paiement, afin qu'une modification ultérieure ne change pas rétroactivement les coordonnées d'un paiement en cours. Le parcours d'encaissement, le rapprochement, la comptabilisation et le reversement ne sont pas encore activés.

### C. CinetPay (phase ultérieure)

- L'intégration doit être exclusivement côté NestJS ; aucune clé API ou mot de passe CinetPay ne doit être embarqué dans Flutter, web ou admin.
- Créer un adaptateur dédié qui implémente le port `PaymentProviderAdapter`, sans modifier le comportement des autres fournisseurs.
- Garder le connecteur désactivé tant que les identifiants, l'environnement et les URLs de callback ne sont pas configurés.
- À la réception d'une notification, ne jamais faire confiance au seul statut contenu dans son corps : valider la notification puis interroger l'API CinetPay côté serveur pour obtenir le statut canonique.
- Dédupliquer les notifications et les transactions avec des identifiants persistés ; une répétition avec un contenu différent doit être rejetée.
- Les timeouts et résultats ambigus restent en état de rapprochement ; ne jamais les convertir automatiquement en échec et ne jamais déclencher un second débit sans vérification.

Références officielles à contrôler au moment de l'implémentation :
- API Direct : https://cinetpay.com/products/api-direct
- SDK Node.js officiel : https://github.com/cinetpay/cinetpay-js
- Guide d'intégration : https://app.cinetpay.com/downloads/Reussir_l_integration_CinetPay_v1.6.2.pdf

Pour le futur connecteur CinetPay au Mali (`ML`), le périmètre demandé est Orange Money (`OM_ML`) et Moov (`MOOV_ML`) uniquement. Wave est reporté et ne doit pas être intégré dans cette phase. Les codes et la disponibilité doivent être confirmés avec le compte marchand et la documentation CinetPay applicable avant toute activation.

## 3. Changements techniques requis avant activation

1. **Modèle Prisma :** ajouter une entité de collecte hors ligne / rapprochement avec statut explicite, mode (`CASH_ON_DELIVERY` ou `MANUAL_MOBILE_MONEY`), montant, devise, référence externe, opérateur, vérificateur, horodatages, motif de rejet et clé d'idempotence unique. Ne pas réutiliser `PaymentTransaction` avec un faux fournisseur.
2. **Comptabilité :** définir des comptes de grand livre distincts pour espèces et Mobile Money manuel. Pour l'option A, le compte de compensation Mobile Money représente les fonds centralisés par SuguBa ; les sommes dues aux commerçants et la commission SuguBa doivent être ventilées dans le même journal équilibré. La création du séquestre, la libération, les reversements, les annulations et les remboursements doivent rester équilibrés.
3. **API :** séparer la déclaration de collecte du livreur, la confirmation de réception manuelle par le commerçant / administrateur et la confirmation de livraison hybride. Vérifier le propriétaire de boutique ou le livreur assigné à chaque route.
4. **Transitions :** permettre les transitions non payées uniquement pour les commandes COD et seulement selon le workflow prévu. Les commandes Mobile Money manuelles restent bloquées jusqu'à vérification par un administrateur autorisé du compte officiel SuguBa. La déclaration client (référence, capture ou numéro expéditeur) ne doit jamais mettre `paidAt` à jour.
5. **Remboursements :** ne pas appeler le remboursement CinetPay pour les paiements hors ligne. Prévoir un processus manuel audité, avec plafond sur le montant effectivement encaissé.
6. **Tests :** couvrir permissions, mauvais montant, référence dupliquée, double confirmation, double OTP, annulation avant/après collecte, paiement rejeté, concurrence et cohérence du ledger.
7. **Déploiement :** migration testée sur une copie de base, génération Prisma, tests unitaires et d'intégration, puis activation progressive par feature flag.

## 4. Conditions de mise en production

Aucune méthode hors ligne ne doit être activée avant :
- validation du modèle de détention et de reversement des fonds ;
- migration et rapprochement comptable testés ;
- tests d'intégration sur les transitions de commande et la livraison ;
- permissions d'encaissement revues ;
- procédures opérationnelles pour les écarts, annulations et remboursements.

Le connecteur CinetPay reste désactivé jusqu'à réception et validation des accès marchand et de la documentation correspondant au compte SuguBa.
