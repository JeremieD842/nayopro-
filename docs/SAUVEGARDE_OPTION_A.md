# Sauvegarde Firestore — Option A (Bucket Cloud Storage dédié)

Ce guide explique exactement **ce que vous devez faire dans Google Cloud** pour activer les sauvegardes automatiques **Option A** de NAYOpro sans jamais partager vos clés ni identifiants.

## Paramètres du projet (déjà préparés côté code)
- **Projet Google Cloud / Firebase** : `curious-creek-9drm3`
- **Base Firestore** : `ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a`
- **Politique de cycle de vie préparée** : `scripts/gcs-backup-lifecycle-option-a.json`
  - `daily/` : **rétention 30 jours** puis suppression automatique des exports quotidiens expirés
  - `monthly/` : bascule automatique en classe **ARCHIVE** après 30 jours (archive mensuelle conservée)
  - **Versioning** : conservation des 3 versions récentes / purge des anciennes versions non courantes au-delà de 30 jours
- **Script d'export préparé** : `scripts/firestore-export-option-a.sh`

---

## Liste exacte, étape par étape, à exécuter dans Google Cloud

### Étape 1 — Créer le bucket Cloud Storage dédié
1. Ouvrez **Google Cloud Console** → projet **`curious-creek-9drm3`** → **Cloud Storage** → **Buckets** → **Créer**.
2. Nom du bucket (exemple unique) : `nayopro-firestore-backups-prod`
3. Emplacement : **`europe-west2`** (même région que votre environnement Cloud Run/App).
4. Contrôle d'accès : **Uniforme** + **Prévention de l'accès public** activée (**Public access prevention: Enforced**).

*(Équivalent Cloud Shell)* :
```bash
gcloud config set project curious-creek-9drm3
gcloud storage buckets create gs://nayopro-firestore-backups-prod \
  --location=europe-west2 \
  --uniform-bucket-level-access \
  --public-access-prevention
```

### Étape 2 — Activer le Versioning sur le bucket
Dans l'onglet **Protection** du bucket → activez **Object Versioning (Gestion des versions d'objets)**, ou exécutez :
```bash
gcloud storage buckets update gs://nayopro-firestore-backups-prod --versioning
```

### Étape 3 — Appliquer la rétention 30 jours + archive mensuelle
Dans l'onglet **Lifecycle (Cycle de vie)** du bucket, importez `scripts/gcs-backup-lifecycle-option-a.json` ou exécutez :
```bash
gcloud storage buckets update gs://nayopro-firestore-backups-prod \
  --lifecycle-file=scripts/gcs-backup-lifecycle-option-a.json
```

### Étape 4 — Donner les droits minimaux au compte de service d'export
Créez (ou sélectionnez) un compte de service dédié, par exemple `nayopro-backup-scheduler@curious-creek-9drm3.iam.gserviceaccount.com`, et attribuez **uniquement** ces 2 rôles :
1. Sur le projet : **`roles/datastore.importExportAdmin`** (Cloud Datastore Import Export Admin)
2. Sur le bucket `gs://nayopro-firestore-backups-prod` uniquement : **`roles/storage.objectAdmin`**

*(Équivalent Cloud Shell)* :
```bash
gcloud iam service-accounts create nayopro-backup-scheduler \
  --display-name="NAYOpro Firestore Backup Scheduler"

gcloud projects add-iam-policy-binding curious-creek-9drm3 \
  --member="serviceAccount:nayopro-backup-scheduler@curious-creek-9drm3.iam.gserviceaccount.com" \
  --role="roles/datastore.importExportAdmin"

gcloud storage buckets add-iam-policy-binding gs://nayopro-firestore-backups-prod \
  --member="serviceAccount:nayopro-backup-scheduler@curious-creek-9drm3.iam.gserviceaccount.com" \
  --role="roles/storage.objectAdmin"
```

### Étape 5 — Planifier l'export quotidien + l'archive mensuelle (Cloud Scheduler)
Dans **Cloud Scheduler** (région `europe-west2`), créez **2 tâches** HTTP `POST` authentifiées avec OAuth scope `https://www.googleapis.com/auth/datastore` via `nayopro-backup-scheduler@curious-creek-9drm3.iam.gserviceaccount.com` :

**URL cible pour les 2 tâches** :
```text
https://firestore.googleapis.com/v1/projects/curious-creek-9drm3/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a:exportDocuments
```

1. **Tâche 1 — Export quotidien (02h00 UTC)** :
   - Fréquence Cron : `0 2 * * *`
   - Corps JSON :
   ```json
   {
     "outputUriPrefix": "gs://nayopro-firestore-backups-prod/daily"
   }
   ```
2. **Tâche 2 — Archive mensuelle (1er de chaque mois à 03h00 UTC)** :
   - Fréquence Cron : `0 3 1 * *`
   - Corps JSON :
   ```json
   {
     "outputUriPrefix": "gs://nayopro-firestore-backups-prod/monthly"
   }
   ```

*(Équivalent Cloud Shell pour créer les 2 tâches)* :
```bash
gcloud scheduler jobs create http nayopro-firestore-daily-export \
  --location=europe-west2 \
  --schedule="0 2 * * *" \
  --time-zone="UTC" \
  --uri="https://firestore.googleapis.com/v1/projects/curious-creek-9drm3/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a:exportDocuments" \
  --http-method=POST \
  --headers="Content-Type=application/json" \
  --message-body='{"outputUriPrefix":"gs://nayopro-firestore-backups-prod/daily"}' \
  --oauth-service-account-email="nayopro-backup-scheduler@curious-creek-9drm3.iam.gserviceaccount.com" \
  --oauth-token-scope="https://www.googleapis.com/auth/datastore"

gcloud scheduler jobs create http nayopro-firestore-monthly-archive \
  --location=europe-west2 \
  --schedule="0 3 1 * *" \
  --time-zone="UTC" \
  --uri="https://firestore.googleapis.com/v1/projects/curious-creek-9drm3/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a:exportDocuments" \
  --http-method=POST \
  --headers="Content-Type=application/json" \
  --message-body='{"outputUriPrefix":"gs://nayopro-firestore-backups-prod/monthly"}' \
  --oauth-service-account-email="nayopro-backup-scheduler@curious-creek-9drm3.iam.gserviceaccount.com" \
  --oauth-token-scope="https://www.googleapis.com/auth/datastore"
```

### Étape 6 — Tester et vérifier
1. Déclenchez manuellement `nayopro-firestore-daily-export` une fois dans **Cloud Scheduler** → **Exécuter maintenant**.
2. Vérifiez dans le bucket `gs://nayopro-firestore-backups-prod/daily/` qu'un dossier daté `.overall_export_metadata` apparaît.
3. Conservez l'Option B (deuxième copie hors projet) pour l'étape suivante si vous le souhaitez.
