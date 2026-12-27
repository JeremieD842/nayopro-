# VERSIONS_CODE.md — Registre Officiel des Versions NAYOpro (Règle 19 à Règle 31)

> **Accès & Sécurité** : Document de suivi du code réservé au Boss. **Aucun secret, clé API, jeton ou mot de passe n’y figure.**
> **Protection des données (Règle 18 + Règle 19 + Règle 30)** : Un retour arrière du code ne touche jamais `data/`, `nayopro-backups-vault/`, Firestore ni Cloudinary. Les comptes, publications, paiements et historiques récents survivent intégralement.
> **Constitution NAYOpro** : Texte complet de la Constitution détenu par le Boss, à intégrer quand il le fournira. Les entrées ci-dessous contiennent uniquement les résumés techniques réels issus de l’audit du code, sans texte normatif inventé.

- **Dernière mise à jour** : 2026-12-27T10:51:20.595Z
- **Dernière version stable identifiée** : `v1.18.0-stable-regle-18`
- **Dernière version enregistrée** : `v1.31.0-audit-regle-31`
- **Note d’honnêteté historique** : Texte complet de la Constitution détenu par le Boss, à intégrer quand il le fournira. Les numéros/dates antérieurs à la règle 13 sans dépôt Git sont marqués « inconnu », et seuls les snapshots physiquement présents dans .restore-points/snapshots/ portent snapshotAvailable: true.

## Procédure obligatoire avant toute modification importante
1. Créer un point de restauration versionné (`.restore-points/snapshots/<versionId>/`).
2. Lister précisément les fichiers qui seront touchés.
3. Appliquer des corrections ciblées uniquement sur les fichiers concernés.
4. Avant tout retour arrière vers une version antérieure : afficher le diff complet (fichiers et règles ajoutés depuis), exiger la confirmation explicite du Boss, et créer automatiquement une sauvegarde vérifiée des données + un point de sécurité du code actuel.

## Journal des versions

| Version | Date | État | Règles incluses | Point de restauration | Fichiers concernés |
|---|---|---|---|---|---|
| `v1.31.0-audit-regle-31` — Règle 31 — Intégrité globale, durcissement Firestore & point de restauration réel | 2026-12-27T10:51:20.592Z | **en_test** | Règle 31 (Audit non-régression, durcissement 8 soumissions + auth_lookup, registre R20-R31) | Oui (226 fichiers · SHA-256 bc2ef42b5ebe) | `firestore.rules`, `firebase-blueprint.json`, `server/codeVersionManager.ts` |
| `v1.30.0-regle-30` — Règle 30 — Modifications ciblées sur parametres/settings et audit soumissions | 2026-12-27 | **remplacee** | Règle 30 (Modifications ciblées & préservation des données) | Non (absent sur disque / historique antérieur) | `firestore.rules` |
| `v1.29.0-regle-29` — Règle 29 — Sécurité, hachage & blocage des chemins sensibles | 2026-12-27 | **remplacee** | Règle 29 (Sécurité, confidentialité & preuves vérifiées) | Non (absent sur disque / historique antérieur) | `server.ts`, `server/serverContext.ts`, `server/routes-admin.ts`, `server/routes-users.ts`, `firestore.rules`, `storage.rules` |
| `v1.28.0-regle-28` — Règle 28 — Centre de contrôle Admin (mesures réelles) | 2026-12-27 | **remplacee** | Règle 28 (Centre de contrôle Admin sans faux indicateurs) | Non (absent sur disque / historique antérieur) | `server/controlCenterRule28.ts`, `server/routes-admin.ts`, `src/components/AdminRule28ControlCenterPanel.tsx`, `src/components/AdminControlCenterPanel.tsx`, `src/lib/api.ts` |
| `v1.27.0-regle-27` — Règle 27 — Restauration, intégrité SHA-256 & bouton Assistant rond | 2026-12-27 | **remplacee** | Règle 27 (Restauration & récupération) + Bouton Assistant rond | Non (absent sur disque / historique antérieur) | `server/recoveryRule27.ts`, `server/routes-admin.ts`, `src/components/AdminRule27RecoveryPanel.tsx`, `src/components/AdminBackupsCenter.tsx`, `src/components/NayoAssistantChat.tsx` |
| `historique-r24-a-r26` — Règles 24 à 26 — État technique non isolé en dépôt | inconnu | **remplacee** | Règles 24 à 26 (détails normatifs détenus par le Boss) | Non (absent sur disque / historique antérieur) | inconnu |
| `v1.23.0-regle-23` — Règle 23 — Protection stricte de la base Firebase & verrou projet | 2026-12-25 à 2026-12-27 | **remplacee** | Règle 23 (Verrou d’identité Firebase & protection anti-écrasement base) | Non (absent sur disque / historique antérieur) | `server/databaseProtectionRule23.ts`, `server/routes-admin.ts`, `src/lib/rule23ProtectionClient.ts`, `src/components/AdminRule23ProtectionPanel.tsx` |
| `v1.22.0-regle-22` — Règle 22 — Protection des fichiers & corbeille récupérable | 2026-12-25 à 2026-12-27 | **remplacee** | Règle 22 (Corbeille récupérable & métadonnées fichiers) | Non (absent sur disque / historique antérieur) | `firestore.rules`, `server/routes-pubs.ts`, `src/lib/cmsService.ts`, `src/lib/firestoreSync.ts`, `src/components/AdminCmsVaultPanel.tsx` |
| `v1.21.0-regle-21` — Règle 21 — Résilience des publications & protection contre les listes vides | 2026-12-25 à 2026-12-27 | **remplacee** | Règle 21 (Persistance des publications réelles) | Non (absent sur disque / historique antérieur) | `src/lib/publicationsResilience.ts` |
| `v1.20.0-regle-20` — Règle 20 — Sauvegardes automatiques datées, SHA-256 & non-écrasement | 2026-12-25 à 2026-12-27 | **remplacee** | Règle 20 (Sauvegardes permanentes & alerte fichier manquant) | Non (absent sur disque / historique antérieur) | `server/serverContext.ts`, `server/routes-admin.ts`, `src/lib/firestoreBackupService.ts`, `src/lib/backupModel.ts`, `src/components/AdminAutoBackupRule20Panel.tsx` |
| `v1.19.0-en-test-regle-19` — Règle 19 — Sauvegarde du code & Registre des versions (archive disque absente) | 2026-12-25T21:20:39.442Z | **remplacee** | Règles 1 à 19 (Règle 19 mise en place, Règles 1 à 18 validées) | Non (absent sur disque / historique antérieur) | `server/codeVersionManager.ts`, `server/routes-admin.ts`, `src/components/AdminCodeVersionsPanel.tsx`, `src/components/AdminStats.tsx`, `src/lib/api.ts`, `src/lib/backupModel.ts` |
| `v1.18.0-stable-regle-18` — Version stable validée — Règles 1 à 18 (archive disque absente) | 2026-12-25T21:18:42.867Z | **stable** | Règles 1 à 18 (validées par le propriétaire) | Non (absent sur disque / historique antérieur) | `server/store.ts`, `server/routes-admin-ops.ts`, `src/App.tsx`, `src/components/AdminSecuritySettings.tsx`, `src/lib/api.ts`, `src/lib/adminLiveBridge.ts`, `src/lib/backupModel.ts` |
| `historique-r13-a-r17` — Évolutions validées Règles 13 à 17 (avant registre) | 2026-12-25 | **remplacee** | Règles 13 à 17 (Panneaux pubs, Recherche Admin, Sauvegardes, Ciel Ouvert, Centre de contrôle & Mode Client) | Non (absent sur disque / historique antérieur) | `src/lib/firestoreSync.ts`, `server/routes-admin.ts`, `server/routes-ciel-ouvert.ts`, `server/serverContext.ts`, `src/components/AdminBackupsCenter.tsx`, `src/components/AdminControlCenterPanel.tsx`, `src/lib/api.ts`, `src/App.tsx` |
| `historique-r1-a-r12-inconnu` — Versions antérieures (Règles 1 à 12) — détails inconnus | inconnu | **remplacee** | Règles 1 à 12 (dates et numéros de version exacts : inconnu) | Non (absent sur disque / historique antérieur) | inconnu |

## Résumés techniques vérifiés (sans texte normatif inventé)

### `v1.31.0-audit-regle-31` (2026-12-27T10:51:20.592Z · **en_test**)
- **Périmètre** : Règle 31 (Audit non-régression, durcissement 8 soumissions + auth_lookup, registre R20-R31)
- **Résumé technique** : Durcissement ciblé de firestore.rules (8 collections de soumissions avec userId == request.auth.uid ou schéma public borné, et auth_lookup sans création libre), mise à jour factuelle R20 à R31 dans VERSION_REGISTRY.json et VERSIONS_CODE.md, et création d’un point de restauration SHA-256 réel dans .restore-points/.
- **Note** : En attente validation/déploiement Boss. Texte complet de la Constitution détenu par le Boss, à intégrer quand il le fournira.

### `v1.30.0-regle-30` (2026-12-27 · **remplacee**)
- **Périmètre** : Règle 30 (Modifications ciblées & préservation des données)
- **Résumé technique** : Application ciblée de isPublicSafeDoc sur get et list pour parametres/{id} et settings/{id} dans firestore.rules, et vérification préalable des parcours clients sur les 8 collections de soumissions sans réinitialisation des données, paramètres, paiements ou publications.
- **Note** : Aucun snapshot séparé créé à l’étape 30 ; état repris dans v1.31.0-audit-regle-31. Texte complet de la Constitution détenu par le Boss.

### `v1.29.0-regle-29` (2026-12-27 · **remplacee**)
- **Périmètre** : Règle 29 (Sécurité, confidentialité & preuves vérifiées)
- **Résumé technique** : Audit et corrections de sécurité vérifiés par tests : hachage serveur des mots de passe et codes secrets (scrypt), zéro exposition de secrets dans les réponses API publiques et le bundle client, protection 401/403 des routes Admin/R27/R28 et données privées d’autres utilisateurs, blocage HTTP de /data/nayopro-db.json, /nayopro-backups-vault/ et /.env.
- **Note** : Aucun snapshot séparé créé à l’étape 29 ; état repris dans v1.31.0-audit-regle-31. Texte complet de la Constitution détenu par le Boss.

### `v1.28.0-regle-28` (2026-12-27 · **remplacee**)
- **Périmètre** : Règle 28 (Centre de contrôle Admin sans faux indicateurs)
- **Résumé technique** : Ajout de server/controlCenterRule28.ts et src/components/AdminRule28ControlCenterPanel.tsx dans le Bureau Admin : cartes mesurées en temps réel avec source et horodatage (Firebase Auth, Firestore, base serveur, Storage 404 honnête sur plan gratuit, publications TV/Communauté/groupes, fichiers, sauvegardes, version, erreurs récentes) et bouton Actualiser.
- **Note** : Aucun snapshot séparé créé à l’étape 28 ; état repris dans v1.31.0-audit-regle-31. Texte complet de la Constitution détenu par le Boss.

### `v1.27.0-regle-27` (2026-12-27 · **remplacee**)
- **Périmètre** : Règle 27 (Restauration & récupération) + Bouton Assistant rond
- **Résumé technique** : Ajout de server/recoveryRule27.ts et src/components/AdminRule27RecoveryPanel.tsx : inventaire réel du coffre nayopro-backups-vault, revérification SHA-256, protection contre l’écrasement automatique des données récentes avec snapshot PRE_RESTORE obligatoire et test isolé TEST REGLE 27 ; bouton Assistant flottant converti en bouton rond compact avec infobulle et aria-label.
- **Note** : Aucun snapshot séparé créé à l’étape 27 ; état repris dans v1.31.0-audit-regle-31. Texte complet de la Constitution détenu par le Boss.

### `historique-r24-a-r26` (inconnu · **remplacee**)
- **Périmètre** : Règles 24 à 26 (détails normatifs détenus par le Boss)
- **Résumé technique** : Aucun module spécifique ni marqueur nommé Règle 24, 25 ou 26 n’est présent séparément dans le dépôt actuel ; les comportements applicatifs correspondants sont consolidés dans l’état actuel sans texte normatif inventé.
- **Note** : Texte complet de la Constitution détenu par le Boss, à intégrer quand il le fournira.

### `v1.23.0-regle-23` (2026-12-25 à 2026-12-27 · **remplacee**)
- **Périmètre** : Règle 23 (Verrou d’identité Firebase & protection anti-écrasement base)
- **Résumé technique** : Ajout de server/databaseProtectionRule23.ts, src/lib/rule23ProtectionClient.ts et src/components/AdminRule23ProtectionPanel.tsx verrouillant l’identité officielle Firebase (projet nayopro-gratuit, base nommée ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a, bucket officiel), bloquant tout basculement vers (default) et auditant les suppressions.
- **Note** : Aucun snapshot séparé sur disque ; code présent et vérifié dans l’état actuel.

### `v1.22.0-regle-22` (2026-12-25 à 2026-12-27 · **remplacee**)
- **Périmètre** : Règle 22 (Corbeille récupérable & métadonnées fichiers)
- **Résumé technique** : Ajout des collections Firestore fichiers_metadonnees et fichiers_corbeille (Admin strict dans firestore.rules), conservation des médias dans server/routes-pubs.ts, src/lib/cmsService.ts, src/lib/firestoreSync.ts et src/components/AdminCmsVaultPanel.tsx sans suppression physique immédiate.
- **Note** : Aucun snapshot séparé sur disque ; code présent et vérifié dans l’état actuel.

### `v1.21.0-regle-21` (2026-12-25 à 2026-12-27 · **remplacee**)
- **Périmètre** : Règle 21 (Persistance des publications réelles)
- **Résumé technique** : Ajout de src/lib/publicationsResilience.ts pour préserver les dernières publications réelles connues et empêcher tout remplacement silencieux par un tableau vide lors de synchronisations partielles.
- **Note** : Aucun snapshot séparé sur disque ; code présent et vérifié dans l’état actuel.

### `v1.20.0-regle-20` (2026-12-25 à 2026-12-27 · **remplacee**)
- **Périmètre** : Règle 20 (Sauvegardes permanentes & alerte fichier manquant)
- **Résumé technique** : Ajout de src/components/AdminAutoBackupRule20Panel.tsx et src/lib/firestoreBackupService.ts, et contrôle réel d’existence disque et SHA-256 dans server/serverContext.ts pour nayopro-backups-vault/ et sauvegardes_admin sans écrasement des sauvegardes précédentes.
- **Note** : Aucun snapshot séparé sur disque ; code présent et vérifié dans l’état actuel.

### `v1.19.0-en-test-regle-19` (2026-12-25T21:20:39.442Z · **remplacee**)
- **Périmètre** : Règles 1 à 19 (Règle 19 mise en place, Règles 1 à 18 validées)
- **Résumé technique** : Ajout du gestionnaire de points de restauration code (.restore-points/), du registre officiel VERSION_REGISTRY.json / VERSIONS_CODE.md, des routes Boss-uniquement (/api/admin/code-versions*) avec revue obligatoire du diff et sauvegarde préalable des données, et du panneau Boss dans Admin > Sauvegardes.
- **Note** : Corrigé à l’audit Règle 31 : le répertoire .restore-points/snapshots/v1.19.0-en-test-regle-19 n’existe plus sur disque dans cet environnement.

### `v1.18.0-stable-regle-18` (2026-12-25T21:18:42.867Z · **stable**)
- **Périmètre** : Règles 1 à 18 (validées par le propriétaire)
- **Résumé technique** : Dernière version stable validée après la Règle 18 (Protection des données). Inclut les 28 comptes, les 3 pubs, la recherche Fouiller tout (R14), les sauvegardes vérifiées (R15), le Marché Ciel Ouvert fermé (R16), le Centre de contrôle et Mode Client (R17), et les verrous anti-perte/anti-démo (R18).
- **Note** : Corrigé à l’audit Règle 31 : le répertoire .restore-points/snapshots/v1.18.0-stable-regle-18 n’existe plus sur disque dans cet environnement.

### `historique-r13-a-r17` (2026-12-25 · **remplacee**)
- **Périmètre** : Règles 13 à 17 (Panneaux pubs, Recherche Admin, Sauvegardes, Ciel Ouvert, Centre de contrôle & Mode Client)
- **Résumé technique** : Corrections et ajouts validés lors de la session du 25/12/2026, intégralement repris dans v1.18.0-stable-regle-18. Aucun snapshot de code séparé n’existait avant la Règle 19.
- **Note** : Historique reconstitué honnêtement sans snapshot fichier dédié.

### `historique-r1-a-r12-inconnu` (inconnu · **remplacee**)
- **Périmètre** : Règles 1 à 12 (dates et numéros de version exacts : inconnu)
- **Résumé technique** : Base initiale NAYOpro antérieure à l’installation du registre Règle 19. Sans dépôt Git local, les numéros de versions, dates exactes et listes de fichiers par étape sont inconnus.
- **Note** : Marqué « inconnu » volontairement pour ne jamais inventer l’historique passé.
