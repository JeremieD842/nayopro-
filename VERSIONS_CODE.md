# VERSIONS_CODE.md — Registre Officiel des Versions NAYOpro (Règle 19)

> **Accès & Sécurité** : Document de suivi du code réservé au Boss. **Aucun secret, clé API, jeton ou mot de passe n’y figure.**
> **Protection des données (Règle 18 + Règle 19)** : Un retour arrière du code ne touche jamais `data/`, `nayopro-backups-vault/`, Firestore ni Cloudinary. Les comptes, publications, paiements et historiques récents survivent intégralement.

- **Dernière mise à jour** : 2026-12-25T21:20:39.443Z
- **Dernière version stable identifiée** : `v1.18.0-stable-regle-18`
- **Dernière version enregistrée** : `v1.19.0-en-test-regle-19`
- **Note d’honnêteté historique** : Les numéros de version et dates exactes antérieurs à la mise en place du registre (avant la règle 13) sont inconnus dans cet environnement sans dépôt Git et sont marqués « inconnu ».

## Procédure obligatoire avant toute modification importante
1. Créer un point de restauration versionné (`.restore-points/snapshots/<versionId>/`).
2. Lister précisément les fichiers qui seront touchés.
3. Appliquer des corrections ciblées uniquement sur les fichiers concernés.
4. Avant tout retour arrière vers une version antérieure : afficher le diff complet (fichiers et règles ajoutés depuis), exiger la confirmation explicite du Boss, et créer automatiquement une sauvegarde vérifiée des données + un point de sécurité du code actuel.

## Journal des versions

| Version | Date | État | Règles incluses | Point de restauration | Fichiers concernés |
|---|---|---|---|---|---|
| `v1.19.0-en-test-regle-19` — Règle 19 — Sauvegarde du code & Registre des versions (en attente validation) | 2026-12-25T21:20:39.442Z | **en_test** | Règles 1 à 19 (Règle 19 en test, Règles 1 à 18 validées) | Oui (216 fichiers) | `server/codeVersionManager.ts`, `server/routes-admin.ts`, `src/components/AdminCodeVersionsPanel.tsx`, `src/components/AdminStats.tsx`, `src/lib/api.ts`, `src/lib/backupModel.ts` |
| `v1.18.0-stable-regle-18` — Version stable validée — Règles 1 à 18 | 2026-12-25T21:18:42.867Z | **stable** | Règles 1 à 18 (validées par le propriétaire) | Oui (215 fichiers) | `server/store.ts`, `server/routes-admin-ops.ts`, `src/App.tsx`, `src/components/AdminSecuritySettings.tsx`, `src/lib/api.ts`, `src/lib/adminLiveBridge.ts`, `src/lib/backupModel.ts` |
| `historique-r13-a-r17` — Évolutions validées Règles 13 à 17 (avant registre) | 2026-12-25 | **remplacee** | Règles 13 à 17 (Panneaux pubs, Recherche Admin, Sauvegardes, Ciel Ouvert, Centre de contrôle & Mode Client) | Non (historique antérieur) | `src/lib/firestoreSync.ts`, `server/routes-admin.ts`, `server/routes-ciel-ouvert.ts`, `server/serverContext.ts`, `src/components/AdminBackupsCenter.tsx`, `src/components/AdminControlCenterPanel.tsx`, `src/lib/api.ts`, `src/App.tsx` |
| `historique-r1-a-r12-inconnu` — Versions antérieures (Règles 1 à 12) — détails inconnus | inconnu | **remplacee** | Règles 1 à 12 (dates et numéros de version exacts : inconnu) | Non (historique antérieur) | inconnu |
