/**
 * RÈGLE 23 — PROTECTION DE LA BASE DE DONNÉES NAYOPRO
 *
 * 1. Aucune bascule vers `(default)` — seule la base nommée est autorisée.
 * 2. Aucune création d'une nouvelle base sans autorisation explicite du Boss.
 * 3. Aucun vidage de collection pour résoudre une erreur.
 * 4. Migrations compatibles (forward-compatible) et retour arrière contrôlé (sans perte des champs récents).
 * 5. Audit d'identité transparent entre la configuration runtime actuelle et la cible Règle 23 sans bascule autonome.
 */

export const RULE23_ALLOWED_PROJECT_ID = 'nayopro-gratuit' as const;

export const RULE23_ALLOWED_NAMED_DATABASE_ID =
  'ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a' as const;

export const RULE23_ALLOWED_STORAGE_BUCKET = 'nayopro-gratuit.firebasestorage.app' as const;

/**
 * Projets explicitement interdits / abandonnés (verrou de sécurité uniquement — jamais utilisés comme cible ni référence).
 */
export const RULE23_FORBIDDEN_PROJECT_IDS = ['curious-creek-9drm3'] as const;

export const RULE23_MANDATED_TARGET = {
  projectId: RULE23_ALLOWED_PROJECT_ID,
  firestoreDatabaseId: RULE23_ALLOWED_NAMED_DATABASE_ID,
  storageBucket: RULE23_ALLOWED_STORAGE_BUCKET,
} as const;

export const CURRENT_RULE23_SCHEMA_VERSION = 23;

export const RULE23_LOCKED_PROHIBITIONS = [
  {
    id: 'forbid_unauthorized_project',
    title: 'Projet officiel unique verrouillé (nayopro-gratuit)',
    detail:
      "Le client (firebase.ts) et le serveur (store.ts, serverContext.ts, routes-admin.ts) exigent exclusivement le projet nayopro-gratuit et rejettent tout autre projet, y compris curious-creek-9drm3 (abandonné).",
    enforced: true,
  },
  {
    id: 'forbid_default_db',
    title: 'Interdiction de basculer vers (default)',
    detail:
      "Le client (firebase.ts) et le serveur (store.ts, serverContext.ts, routes-admin.ts) refusent toute valeur vide ou '(default)' et verrouillent l'accès sur ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a.",
    enforced: true,
  },
  {
    id: 'forbid_new_db',
    title: 'Interdiction de créer une nouvelle base sans autorisation',
    detail:
      "Aucune création dynamique de base Firestore n'existe ni côté client ni côté serveur; tout ID de base différent de ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a est rejeté.",
    enforced: true,
  },
  {
    id: 'forbid_collection_wipe',
    title: 'Interdiction de vider une collection pour corriger une erreur',
    detail:
      'En cas de fichier corrompu, lecture impossible ou permission refusée, la base reste protégée en écriture (dbWriteProtectedDueToCorruptFile) sans jamais réinitialiser ou vider les collections.',
    enforced: true,
  },
  {
    id: 'boss_only_confirmation_on_destructive_ops',
    title: 'Confirmation explicite Boss + blocage public sur tout reset/import/suppression groupée',
    detail:
      "Toute action d'importation globale, restauration ou suppression groupée exige une session Admin/Boss authentifiée, une sauvegarde préalable vérifiée et une confirmation explicite ('CONFIRMER' / 'SUPPRIMER EXEMPLES').",
    enforced: true,
  },
] as const;

export function isForbiddenDefaultDatabaseId(dbId: unknown): boolean {
  if (typeof dbId !== 'string') return true;
  const trimmed = dbId.trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  return lower === '(default)' || lower === 'default';
}

export function isForbiddenFirebaseProjectId(projectId: unknown): boolean {
  if (typeof projectId !== 'string') return true;
  const trimmed = projectId.trim();
  if (!trimmed) return true;
  const lower = trimmed.toLowerCase();
  if ((RULE23_FORBIDDEN_PROJECT_IDS as readonly string[]).some((id) => id.toLowerCase() === lower)) {
    return true;
  }
  return trimmed !== RULE23_ALLOWED_PROJECT_ID;
}

export function assertAllowedFirebaseProjectId(projectId: unknown, contextLabel: string): string {
  const trimmed = typeof projectId === 'string' ? projectId.trim() : '';
  if (!trimmed) {
    throw new Error(
      `[RÈGLE 23 VERROUILLÉE] Projet Firebase manquant dans ${contextLabel}. Seul le projet officiel "${RULE23_ALLOWED_PROJECT_ID}" est autorisé.`
    );
  }
  const lower = trimmed.toLowerCase();
  if ((RULE23_FORBIDDEN_PROJECT_IDS as readonly string[]).some((id) => id.toLowerCase() === lower)) {
    throw new Error(
      `[RÈGLE 23 VERROUILLÉE] Projet Firebase abandonné et interdit "${trimmed}" détecté dans ${contextLabel}. Seul le projet officiel "${RULE23_ALLOWED_PROJECT_ID}" est autorisé.`
    );
  }
  if (trimmed !== RULE23_ALLOWED_PROJECT_ID) {
    throw new Error(
      `[RÈGLE 23 VERROUILLÉE] Projet Firebase non autorisé "${trimmed}" détecté dans ${contextLabel}. Seul le projet officiel "${RULE23_ALLOWED_PROJECT_ID}" est autorisé.`
    );
  }
  return trimmed;
}

export function assertNonDefaultFirestoreDatabaseId(dbId: unknown, contextLabel: string): string {
  const trimmed = typeof dbId === 'string' ? dbId.trim() : '';
  if (isForbiddenDefaultDatabaseId(trimmed)) {
    throw new Error(
      `[RÈGLE 23 VERROUILLÉE] Basculement vers la base "(default)" interdit dans ${contextLabel}. Seule la base nommée "${RULE23_ALLOWED_NAMED_DATABASE_ID}" est autorisée.`
    );
  }
  if (trimmed !== RULE23_ALLOWED_NAMED_DATABASE_ID) {
    throw new Error(
      `[RÈGLE 23 VERROUILLÉE] Base Firestore non autorisée "${trimmed}" détectée dans ${contextLabel}. Création ou changement de base interdit sans ordre explicite du Boss.`
    );
  }
  return trimmed;
}

export interface Rule23IdentityComparison {
  configured: {
    projectId: string;
    firestoreDatabaseId: string;
    storageBucket: string;
    authDomain: string;
  };
  mandated: {
    projectId: string;
    firestoreDatabaseId: string;
    storageBucket: string;
  };
  matchesProject: boolean;
  matchesDatabase: boolean;
  matchesBucket: boolean;
  switchedAutonomously: false;
  discrepancySummary: string;
  recommendedBossAction: string;
}

export function buildRule23IdentityComparison(configured: {
  projectId?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  authDomain?: string;
}): Rule23IdentityComparison {
  const projectId = String(configured.projectId || '').trim() || '(absent)';
  const firestoreDatabaseId = String(configured.firestoreDatabaseId || '').trim() || '(absent)';
  const storageBucket = String(configured.storageBucket || '').trim() || '(absent)';
  const authDomain = String(configured.authDomain || '').trim() || '(absent)';

  const matchesProject = projectId === RULE23_MANDATED_TARGET.projectId;
  const matchesDatabase = firestoreDatabaseId === RULE23_MANDATED_TARGET.firestoreDatabaseId;
  const matchesBucket = storageBucket === RULE23_MANDATED_TARGET.storageBucket;

  const discrepancySummary = matchesProject && matchesDatabase && matchesBucket
    ? `Identité runtime alignée à 100 % sur la Règle 23 amendée : projet officiel unique "${RULE23_ALLOWED_PROJECT_ID}", base nommée "${RULE23_ALLOWED_NAMED_DATABASE_ID}" et bucket "${RULE23_ALLOWED_STORAGE_BUCKET}". Aucune migration ni bascule.`
    : `Écart détecté par rapport à la cible officielle unique "${RULE23_ALLOWED_PROJECT_ID}" (base "${RULE23_ALLOWED_NAMED_DATABASE_ID}", bucket "${RULE23_ALLOWED_STORAGE_BUCKET}") : configuration lue = projet "${projectId}", base "${firestoreDatabaseId}", bucket "${storageBucket}". Tout projet non autorisé et "(default)" sont bloqués par le verrou Règle 23.`;

  return {
    configured: {
      projectId,
      firestoreDatabaseId,
      storageBucket,
      authDomain,
    },
    mandated: {
      projectId: RULE23_MANDATED_TARGET.projectId,
      firestoreDatabaseId: RULE23_MANDATED_TARGET.firestoreDatabaseId,
      storageBucket: RULE23_MANDATED_TARGET.storageBucket,
    },
    matchesProject,
    matchesDatabase,
    matchesBucket,
    switchedAutonomously: false,
    discrepancySummary,
    recommendedBossAction: matchesProject && matchesDatabase && matchesBucket
      ? 'Configuration officielle verrouillée et conforme : aucune migration ni bascule autorisée. Les données restent en place sur nayopro-gratuit.'
      : `Maintenir strictement le verrou sur le projet officiel "${RULE23_ALLOWED_PROJECT_ID}", la base "${RULE23_ALLOWED_NAMED_DATABASE_ID}" et le bucket "${RULE23_ALLOWED_STORAGE_BUCKET}".`,
  };
}

export interface Rule23MigrationUndoSnapshot {
  migrationId: string;
  fromVersion: number;
  toVersion: number;
  appliedAt: string;
  previousSchemaVersion?: number;
  previousValues: Record<string, unknown>;
  addedKeys: string[];
}

export interface Rule23MigratableRecord extends Record<string, unknown> {
  schemaVersion?: number;
  _migrationUndo?: Rule23MigrationUndoSnapshot[];
}

/**
 * Migration compatible ascendante (forward-compatible) et réversible :
 * - Conserve intactes toutes les propriétés inconnues ou ajoutées ultérieurement.
 * - Enregistre uniquement le delta minimal permettant de revenir en arrière sans écraser les nouveaux champs.
 */
export function applyForwardCompatibleMigration(
  record: Rule23MigratableRecord,
  options: {
    migrationId: string;
    toVersion: number;
    patch: Record<string, unknown>;
  }
): Rule23MigratableRecord & { schemaVersion: number; _migrationUndo: Rule23MigrationUndoSnapshot[] } {
  const prevVersion = typeof record.schemaVersion === 'number' ? record.schemaVersion : 22;
  const previousValues: Record<string, unknown> = {};
  const addedKeys: string[] = [];

  for (const key of Object.keys(options.patch)) {
    if (Object.prototype.hasOwnProperty.call(record, key)) {
      previousValues[key] = record[key];
    } else {
      addedKeys.push(key);
    }
  }

  const undoEntry: Rule23MigrationUndoSnapshot = {
    migrationId: options.migrationId,
    fromVersion: prevVersion,
    toVersion: options.toVersion,
    appliedAt: new Date().toISOString(),
    previousSchemaVersion: typeof record.schemaVersion === 'number' ? record.schemaVersion : undefined,
    previousValues,
    addedKeys,
  };

  const existingHistory = Array.isArray(record._migrationUndo) ? record._migrationUndo : [];
  return {
    ...record,
    ...options.patch,
    schemaVersion: options.toVersion,
    _migrationUndo: [...existingHistory, undoEntry],
  };
}

/**
 * Retour arrière contrôlé d'une migration :
 * - Restaure les valeurs d'origine des champs touchés par la migration cible.
 * - Retire les champs nouvellement introduits par cette migration.
 * - Conserve intacts tous les autres champs ou ajouts survenus après la migration.
 */
export function rollbackLastMigration(
  record: Rule23MigratableRecord,
  targetMigrationId?: string
): { restored: Rule23MigratableRecord; rolledBackMigrationId: string | null } {
  const history = Array.isArray(record._migrationUndo) ? [...record._migrationUndo] : [];
  if (history.length === 0) {
    return { restored: { ...record }, rolledBackMigrationId: null };
  }
  const idx = targetMigrationId
    ? history.findIndex((entry) => entry.migrationId === targetMigrationId)
    : history.length - 1;
  if (idx < 0) {
    return { restored: { ...record }, rolledBackMigrationId: null };
  }

  const entry = history[idx];
  const nextRecord: Rule23MigratableRecord = { ...record };

  for (const addedKey of entry.addedKeys) {
    delete nextRecord[addedKey];
  }
  for (const [key, prevVal] of Object.entries(entry.previousValues)) {
    if (prevVal === undefined) {
      delete nextRecord[key];
    } else {
      nextRecord[key] = prevVal;
    }
  }
  if (typeof entry.previousSchemaVersion === 'number') {
    nextRecord.schemaVersion = entry.previousSchemaVersion;
  } else {
    delete nextRecord.schemaVersion;
  }

  const remainingHistory = history.filter((_, i) => i !== idx);
  if (remainingHistory.length > 0) {
    nextRecord._migrationUndo = remainingHistory;
  } else {
    delete nextRecord._migrationUndo;
  }

  return {
    restored: nextRecord,
    rolledBackMigrationId: entry.migrationId,
  };
}

export interface Rule23MigrationSelfTestResult {
  ok: boolean;
  marker: 'TEST REGLE 23';
  forwardApplied: boolean;
  concurrentFieldPreservedAfterRollback: boolean;
  originalFieldsRestoredExactly: boolean;
  detail: string;
}

export function runIsolatedRule23MigrationRoundTripSelfTest(): Rule23MigrationSelfTestResult {
  const initialRecord: Rule23MigratableRecord = {
    id: 'test-r23-migration-only',
    title: 'TEST REGLE 23',
    status: 'ACTIF',
    customLegacyTag: 'v22-data',
  };

  const migrated = applyForwardCompatibleMigration(initialRecord, {
    migrationId: 'r23_compat_envelope_v23',
    toVersion: CURRENT_RULE23_SCHEMA_VERSION,
    patch: {
      status: 'ACTIF_VERIFIE',
      protectionLevel: 'RULE_23',
    },
  });

  // Simuler un champ récent ajouté APRÈS la migration : il ne doit PAS être effacé lors du retour arrière
  const withConcurrentNewData: Rule23MigratableRecord = {
    ...migrated,
    concurrentNewNote: 'donnee_recente_apres_migration',
  };

  const { restored, rolledBackMigrationId } = rollbackLastMigration(
    withConcurrentNewData,
    'r23_compat_envelope_v23'
  );

  const forwardApplied =
    migrated.schemaVersion === CURRENT_RULE23_SCHEMA_VERSION &&
    migrated.protectionLevel === 'RULE_23' &&
    migrated.status === 'ACTIF_VERIFIE';

  const originalFieldsRestoredExactly =
    rolledBackMigrationId === 'r23_compat_envelope_v23' &&
    restored.status === 'ACTIF' &&
    restored.customLegacyTag === 'v22-data' &&
    !('protectionLevel' in restored) &&
    !('schemaVersion' in restored);

  const concurrentFieldPreservedAfterRollback =
    restored.concurrentNewNote === 'donnee_recente_apres_migration';

  const ok = forwardApplied && originalFieldsRestoredExactly && concurrentFieldPreservedAfterRollback;

  return {
    ok,
    marker: 'TEST REGLE 23',
    forwardApplied,
    concurrentFieldPreservedAfterRollback,
    originalFieldsRestoredExactly,
    detail: ok
      ? 'Migration ascendante v22->v23 puis retour arrière contrôlé réussis sur TEST REGLE 23 avec préservation intégrale des champs récents.'
      : 'Échec de vérification migration/retour arrière TEST REGLE 23.',
  };
}
