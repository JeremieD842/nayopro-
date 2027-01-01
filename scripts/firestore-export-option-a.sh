#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Export Firestore Option A vers bucket Cloud Storage dédié (dry-run par défaut)
# - Exports quotidiens : préfixe daily/ (rétention 30 jours)
# - Archive mensuelle  : préfixe monthly/ (archivage longue durée)
# - Versioning activé sur le bucket + cycle de vie scripts/gcs-backup-lifecycle-option-a.json
# Ne contient, ne lit et n'affiche AUCUN secret ni clé privée.
# ==============================================================================

PROJECT_ID="${FIREBASE_PROJECT_ID:-curious-creek-9drm3}"
DATABASE_ID="${FIREBASE_DATABASE_ID:-ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a}"
BUCKET_NAME="${BACKUP_BUCKET_NAME:-}"
BACKUP_PREFIX="${BACKUP_PREFIX:-daily}"
DRY_RUN="${DRY_RUN:-true}"
LIFECYCLE_FILE="${LIFECYCLE_FILE:-scripts/gcs-backup-lifecycle-option-a.json}"
MODE="${1:-export}"

if [[ -z "${PROJECT_ID}" || -z "${BUCKET_NAME}" ]]; then
  echo "Configuration incomplète : définissez BACKUP_BUCKET_NAME (et FIREBASE_PROJECT_ID si différent de ${PROJECT_ID})." >&2
  exit 1
fi

if [[ "${MODE}" == "--setup-bucket" ]]; then
  echo "# Commandes de préparation bucket Option A (Projet: ${PROJECT_ID})"
  echo "gcloud storage buckets create \"gs://${BUCKET_NAME}\" --project=\"${PROJECT_ID}\" --location=europe-west2 --uniform-bucket-level-access --public-access-prevention"
  echo "gcloud storage buckets update \"gs://${BUCKET_NAME}\" --versioning"
  echo "gcloud storage buckets update \"gs://${BUCKET_NAME}\" --lifecycle-file=\"${LIFECYCLE_FILE}\""
  exit 0
fi

if [[ "${BACKUP_PREFIX}" != "daily" && "${BACKUP_PREFIX}" != "monthly" ]]; then
  echo "BACKUP_PREFIX invalide : utilisez 'daily' ou 'monthly'." >&2
  exit 1
fi

STAMP="$(date -u +%Y-%m-%d_%H%M%S)"
if [[ "${BACKUP_PREFIX}" == "monthly" ]]; then
  STAMP="$(date -u +%Y-%m)"
fi
OUTPUT_URI="gs://${BUCKET_NAME}/${BACKUP_PREFIX}/${STAMP}"

CMD=(
  gcloud firestore export "${OUTPUT_URI}"
  "--project=${PROJECT_ID}"
  "--database=${DATABASE_ID}"
)

if [[ "${DRY_RUN}" != "false" ]]; then
  echo "[DRY_RUN] Commande prête (aucune écriture ni exécution) :"
  printf ' %q' "${CMD[@]}"
  echo
  echo "[INFO] Politique de cycle de vie associée : ${LIFECYCLE_FILE}"
  exit 0
fi

"${CMD[@]}"
echo "Export Firestore déclenché vers ${OUTPUT_URI}"
