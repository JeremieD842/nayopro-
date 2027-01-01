# Sauvegarde Firestore Option A — Guide Simple (Bucket Cloud Storage Dédié)

Base cible NAYOpro : **`ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a`**

Ce guide décrit les étapes simples à effectuer dans **Google Cloud Console** pour mettre en place des exports Firestore quotidiens automatiques avec :
- **Versioning** activé (protection contre l'écrasement ou la suppression accidentelle),
- **Rétention 30 jours** pour les exports quotidiens,
- **Archive mensuelle** conservée durablement (stockage Coldline / Archive),
- **Aucune clé secrète** dans le chat ni dans le code source.

> État actuel : aucune clé Cloud ni facturation active n'est présente dans l'environnement de développement. Ce guide et le script `scripts/firestore-export-option-a.sh` sont prêts à être activés dès que vous créez le bucket dans votre console.

---

## Étapes à faire vous-même dans Google Cloud

1. **Vérifier le plan / facturation du projet**
   - Ouvrez la Google Cloud Console et sélectionnez votre projet Firebase / NAYOpro.
   - Vérifiez que le compte de facturation est actif (le plan Blaze est nécessaire pour les exports Firestore gérés vers Cloud Storage).

2. **Créer un bucket Cloud Storage dédié aux sauvegardes**
   - Allez dans **Cloud Storage → Buckets → Créer**.
   - Nom suggéré : `<PROJECT_ID>-firestore-backups` (ex. `nayopro-prod-firestore-backups`).
   - Emplacement : choisissez une **région distincte** si possible (ou multi-région) pour protéger vos données contre une panne régionale.
   - Contrôle d'accès : choisissez **Uniforme (Uniform bucket-level access)**.
   - Protection : **empêcher l'accès public** (Public access prevention activé).

3. **Activer le Versioning sur le bucket**
   - Dans la fiche du bucket, onglet **Protection → Gestion des versions d'objets (Object Versioning)** → **Activer**.

4. **Configurer la rétention (30 jours + archive mensuelle)**
   - Onglet **Cycle de vie (Lifecycle) → Ajouter une règle** :
     - **Règle 1 (exports quotidiens — 30 jours)** :
       - Préfixe : `daily/`
       - Action : Supprimer l'objet lorsque l'âge dépasse **30 jours**.
     - **Règle 2 (archive mensuelle)** :
       - Préfixe : `monthly/`
       - Action : Passer en classe **Archive** après **30 jours** (et éventuellement supprimer après **365 jours** ou conserver sans suppression selon votre politique légale).
   - **Optionnel (recommandé)** : activer un délai de suppression réversible (*Soft Delete*) d'au moins 7 à 30 jours.

5. **Configurer l'export automatique quotidien (Firestore Managed Backups / Scheduler)**
   - Allez dans **Firestore → Databases → `ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a` → Backups / Import-Export**.
   - Vous pouvez activer directement :
     - **Planification quotidienne** : rétention **30 jours** (`daily/`).
     - **Planification mensuelle** : le 1er de chaque mois (`monthly/`), rétention **12 mois** ou plus.
   - Ou utiliser **Cloud Scheduler** pour déclencher l'export HTTP Firestore (`projects/<PROJECT_ID>/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a:exportDocuments`) vers `gs://<BACKUP_BUCKET>/daily/YYYY-MM-DD` (et `monthly/YYYY-MM` le 1er du mois) avec un compte de service disposant uniquement des rôles :
     - `roles/datastore.importExportAdmin`
     - `roles/storage.objectCreator` (sur le bucket de sauvegarde uniquement).

6. **Tester une restauration à blanc (1 fois par trimestre)**
   - Importez le dernier export dans une **base temporaire** (jamais dans la base de production).
   - Vérifiez que les comptes, tables Ciel Ouvert, produits et commandes sont intacts.
   - Supprimez la base temporaire après le contrôle.

---

## Commandes `gcloud` prêtes à l'emploi (optionnel, à adapter)

```bash
export PROJECT_ID="<VOTRE_PROJECT_ID>"
export BACKUP_BUCKET="<VOTRE_BUCKET_DEDIE>"
export BACKUP_REGION="europe-west1"
export FIRESTORE_DB_ID="ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a"

# 1. Créer le bucket privé uniforme
gcloud storage buckets create "gs://${BACKUP_BUCKET}" \
  --project="${PROJECT_ID}" \
  --location="${BACKUP_REGION}" \
  --uniform-bucket-level-access \
  --public-access-prevention

# 2. Activer le versioning
gcloud storage buckets update "gs://${BACKUP_BUCKET}" --versioning

# 3. Tester un export manuel immédiat (dry-run désactivé explicitement)
DRY_RUN=false BACKUP_PREFIX="daily" bash scripts/firestore-export-option-a.sh
```

## Variables d'environnement (noms uniquement — aucun secret ici)

- `FIREBASE_PROJECT_ID`
- `FIREBASE_DATABASE_ID`
- `BACKUP_BUCKET_NAME`
- `BACKUP_REGION`
- `BACKUP_RETENTION_DAYS` (par défaut `30`)
- `BACKUP_PREFIX` (`daily` ou `monthly`)
- `DRY_RUN` (`true` par défaut tant que non confirmé)

## Évolution prévue

- **Option B (deuxième copie hors Google Cloud)** : ajoutée plus tard vers un stockage objet externe (S3 / Cloudflare R2) chiffré avec `BACKUP_ENCRYPTION_KEY`.
