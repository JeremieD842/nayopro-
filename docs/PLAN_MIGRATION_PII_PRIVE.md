# Plan de migration sécurisée des champs privés (experts & entreprises)

> **Statut : PLAN PRÉPARÉ EN DÉVELOPPEMENT UNIQUEMENT — AUCUNE MIGRATION RÉELLE EXÉCUTÉE.**
> **Règle absolue : INTERDICTION D’EFFACER `phone` ET `email` (ni les autres champs privés ou justificatifs).**

## 1. Objectif
Séparer strictement les données **publiques** des données **privées** des comptes `experts` et `entreprises` sans aucune perte de données :

- **Documents publics** (`experts/{id}`, `entreprises/{id}`) :
  conservent uniquement les informations de vitrine nécessaires à la découverte (nom, métier/catégorie, ville/commune, note, statut d’abonnement, badge vérifié, bio).
- **Documents privés** (`experts_private/{id}`, `entreprises_private/{id}`) :
  stockent `phone`, `telephone`, `whatsapp`, `email`, adresse (`avenue`, `parcelNumber`, `address`), `voterCardRef` et pièces KYC (`idDocumentDataUrl`, `regulatedCertDataUrl`, `diplomaDocUrl`, `verificationVideoDataUrl`, `idDocPhotoUrl`).
  Accès **strictement limité** au propriétaire (`ownerUid == request.auth.uid`) et à l’Admin (`isAdmin()`). Aucune lecture publique, aucune liste publique (`list: isAdmin()` uniquement).

## 2. Prérequis obligatoires avant toute exécution réelle
1. **Sauvegarde externe Option A active et vérifiée** :
   au moins un export quotidien Firestore vers le bucket Cloud Storage dédié (versioning activé, rétention 30 jours + archive mensuelle) doit être présent et contrôlé (test de restauration sur projet isolé).
2. **Audit en lecture seule validé** :
   résultat récent de `scripts/audit-legacy-pii-readonly.mjs` et `GET /api/admin/audit/legacy-pii-readonly` archivé sans valeur personnelle en clair.
3. **Autorisation écrite séparée du fondateur** :
   accord explicite après lecture du rapport avant/après sur environnement de test.
4. **Règles Firestore prêtes mais non déployées** :
   les règles `experts_private/{id}` et `entreprises_private/{id}` sont préparées dans `firestore.rules` (lint validé) et ne seront déployées qu’après autorisation séparée du fondateur.

## 3. Séquence exacte d’exécution (quand elle sera autorisée)
1. **Étape 0 — Sauvegarde vérifiée avant** :
   déclencher un export Firestore complet Option A, vérifier l’horodatage et la taille du manifeste dans Cloud Storage.
2. **Étape 1 — Audit en lecture seule (`READ_ONLY`)** :
   compter précisément par collection (`experts`, `entreprises`), par catégorie, par statut et par champ (`phone`, `email`, `whatsapp`, KYC) le nombre de documents concernés. Aucune écriture.
3. **Étape 2 — Simulation à blanc (`DRY_RUN`)** :
   générer le rapport d’écarts (identifiants de documents et **noms de champs uniquement**, zéro donnée personnelle affichée en clair).
4. **Étape 3 — Copie vers le document privé (`*_private/{id}`)** :
   pour chaque document concerné, créer ou mettre à jour `experts_private/{id}` / `entreprises_private/{id}` avec :
   - `ownerUid` (copié depuis le document parent),
   - `sourceCollection` et `sourceDocId`,
   - les champs privés déplacés intacts (`phone`, `email`, etc.),
   - `migratedAt` et `payloadSha256` (empreinte d’intégrité des champs copiés).
5. **Étape 4 — Vérification d’intégrité AVANT tout retrait** :
   relire chaque document privé écrit, recalculer `payloadSha256` et vérifier la présence exacte de chaque champ (`phone`, `email`, etc.).
   **En cas d’écart sur un seul document, arrêt immédiat** et aucune suppression sur le document public.
6. **Étape 5 — Retrait des champs privés du document public UNIQUEMENT après vérification** :
   retirer les champs privés confirmés présents dans `*_private/{id}` du document public (`FieldValue.delete()` côté serveur). Les champs `phone` et `email` restent **intacts et lisibles** dans `*_private/{id}` pour le propriétaire et l’Admin.
7. **Étape 6 — Rapport avant / après** :
   re-exécuter l’audit en lecture seule et vérifier :
   - `0` document public avec champ privé résiduel,
   - `100 %` des `phone`, `email` et pièces présents et intègres dans `*_private/{id}`,
   - nombre total de documents inchangé.

## 4. Procédure de retour en arrière (rollback)
En cas d’anomalie fonctionnelle ou d’incohérence :
1. **Rollback applicatif immédiat (par collection ou document)** :
   relire chaque `*_private/{id}`, recopier les champs privés dans `experts/{id}` / `entreprises/{id}` et vérifier la parité des empreintes `payloadSha256`.
   Conserver `*_private/{id}` tant que la vérification n’est pas terminée.
2. **Rollback complet de secours (si nécessaire)** :
   restaurer la collection complète depuis l’export Option A vérifié à l’Étape 0 vers un namespace de validation puis basculer.

## 5. Test isolé exécuté sur données fictives
Le script `scripts/test-pii-migration-isolated.mjs` valide intégralement ce protocole sur un jeu de données synthétiques isolé dans `/tmp/nayopro-pii-migration-test-*` (jamais sur `data/nayopro-db.json` ni sur Firestore réel) :
- Vérifie que `phone`, `email`, `whatsapp`, adresse et KYC sont tous copiés à l’identique dans `*_private`.
- Vérifie le blocage du retrait si la copie échoue ou si l’empreinte diffère.
- Vérifie que les documents publics ne contiennent plus aucun champ privé après validation.
- Vérifie que le rollback restaure 100 % des documents d’origine à l’identique.
- Nettoie automatiquement le répertoire temporaire `/tmp` en fin d’exécution.
