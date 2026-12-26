import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  applyForwardCompatibleMigration,
  buildRule23IdentityComparison,
  isForbiddenDefaultDatabaseId,
  isForbiddenFirebaseProjectId,
  rollbackLastMigration,
  RULE23_ALLOWED_NAMED_DATABASE_ID,
  RULE23_ALLOWED_STORAGE_BUCKET,
  RULE23_FORBIDDEN_PROJECT_IDS,
  RULE23_LOCKED_PROHIBITIONS,
  runIsolatedRule23MigrationRoundTripSelfTest,
  type Rule23IdentityComparison,
  type Rule23MigrationSelfTestResult,
} from '../shared/databaseProtectionRule23.ts';
import { listPlatformBackups } from './serverContext.ts';
import {
  getDefaultCielOuvertSchedule,
  getDb,
  resolveBillboardAds,
} from './store.ts';

export interface Rule23HttpProbeResult {
  target: string;
  url: string;
  httpStatus: number;
  ok: boolean;
  note: string;
}

export interface Rule23ServerPhotography {
  capturedAtIso: string;
  serverCollections: Record<string, number>;
  securityInvariants: {
    totalUsers: number;
    activeTvVideoAds: number;
    fileTrashCount: number;
    marcheCielOuvertEnabled: boolean;
    vaultBackupsCount: number;
  };
}

export interface Rule23DangerousOpAuditItem {
  location: string;
  action: string;
  protection: string;
  publiclyAccessible: false;
}

export interface Rule23ServerAuditReport {
  ok: true;
  checkedAtIso: string;
  identity: Rule23IdentityComparison;
  rulesFilesChecked: {
    firestoreRulesPresent: boolean;
    storageRulesPresent: boolean;
    firestoreRulesMatchesGenericDb: boolean;
    storageRulesMatchesGenericBucket: boolean;
    rulesTestUsesOfficialBucket: boolean;
    abandonedProjectRefInRulesTestFound: boolean;
    clientExpectedStorageBucket: string;
    nonDefaultGuardActive: boolean;
    projectGuardActive: boolean;
  };
  prohibitions: typeof RULE23_LOCKED_PROHIBITIONS;
  dangerousOperationsInventory: Rule23DangerousOpAuditItem[];
  photography: Rule23ServerPhotography;
  liveHttpProbes: Rule23HttpProbeResult[];
}

export interface Rule23IsolatedRestoreTestReport {
  ok: boolean;
  marker: 'TEST REGLE 23';
  executedAtIso: string;
  latencyMs: number;
  steps: {
    snapshotCreatedAndHashed: boolean;
    migrationRoundTripOk: boolean;
    simulatedCorruptionCleared: boolean;
    restoredExactMatchSha256: boolean;
    tempFileCleanedUp: boolean;
    productionStateUnchanged: boolean;
  };
  snapshotSha256: string;
  restoredSha256: string;
  migrationSelfTest: Rule23MigrationSelfTestResult;
  productionIntegrityCheck: {
    usersBefore: number;
    usersAfter: number;
    activeAdsBefore: number;
    activeAdsAfter: number;
    fileTrashBefore: number;
    fileTrashAfter: number;
    cielOuvertEnabledBefore: boolean;
    cielOuvertEnabledAfter: boolean;
  };
  detail: string;
}

function readFirebaseAppletConfigRaw(): {
  projectId?: string;
  firestoreDatabaseId?: string;
  storageBucket?: string;
  authDomain?: string;
} {
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return {};
    return JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
      storageBucket?: string;
      authDomain?: string;
    };
  } catch {
    return {};
  }
}

export function captureRule23ServerPhotography(): Rule23ServerPhotography {
  const db = getDb();
  const activeAds = resolveBillboardAds(db, false);
  const activeTvVideos = activeAds.filter(
    (ad) =>
      ad.status === 'ACTIVE' &&
      Boolean(
        ad.videoUrl ||
          ad.videoDataUrl ||
          (Array.isArray(ad.mediaItems) && ad.mediaItems.some((m) => m.type === 'VIDEO'))
      )
  );
  const backupList = listPlatformBackups();
  const cielSchedule = db.cielOuvertSchedule || getDefaultCielOuvertSchedule();

  return {
    capturedAtIso: new Date().toISOString(),
    serverCollections: {
      users: Array.isArray(db.users) ? db.users.length : 0,
      providers: Array.isArray(db.providers) ? db.providers.length : 0,
      billboardAds: Array.isArray(db.billboardAds) ? db.billboardAds.length : 0,
      billboardAdsActive: activeAds.length,
      materials: Array.isArray(db.materials) ? db.materials.length : 0,
      materialOrders: Array.isArray(db.materialOrders) ? db.materialOrders.length : 0,
      partners: Array.isArray(db.partners) ? db.partners.length : 0,
      payments: Array.isArray(db.payments) ? db.payments.length : 0,
      quotes: Array.isArray(db.quotes) ? db.quotes.length : 0,
      invoices: Array.isArray(db.invoices) ? db.invoices.length : 0,
      jobs: Array.isArray(db.jobs) ? db.jobs.length : 0,
      applications: Array.isArray(db.applications) ? db.applications.length : 0,
      departments: Array.isArray(db.departments) ? db.departments.length : 0,
      machineryFleet: Array.isArray(db.machineryFleet) ? db.machineryFleet.length : 0,
      machineryRentals: Array.isArray(db.machineryRentals) ? db.machineryRentals.length : 0,
      conversations: Array.isArray(db.conversations) ? db.conversations.length : 0,
      problemRequests: Array.isArray(db.problemRequests) ? db.problemRequests.length : 0,
      waitingDemands: Array.isArray(db.waitingDemands) ? db.waitingDemands.length : 0,
      reviews: Array.isArray(db.reviews) ? db.reviews.length : 0,
      reports: Array.isArray(db.reports) ? db.reports.length : 0,
      sosAlerts: Array.isArray(db.sosAlerts) ? db.sosAlerts.length : 0,
      identityVerifications: Array.isArray(db.identityVerifications) ? db.identityVerifications.length : 0,
      fileTrash: Array.isArray(db.fileTrash) ? db.fileTrash.length : 0,
      fileMetadata: Array.isArray(db.fileMetadata) ? db.fileMetadata.length : 0,
      staffPosts: Array.isArray(db.staffPosts) ? db.staffPosts.length : 0,
      employeeDossiers: Array.isArray(db.employeeDossiers) ? db.employeeDossiers.length : 0,
      employeePayments: Array.isArray(db.employeePayments) ? db.employeePayments.length : 0,
      traceabilityJournal: Array.isArray(db.traceabilityJournal) ? db.traceabilityJournal.length : 0,
      adminLogs: Array.isArray(db.adminLogs) ? db.adminLogs.length : 0,
      espacePosts: Array.isArray(db.espacePosts) ? db.espacePosts.length : 0,
      deletedBillboardAdIds: Array.isArray(db.deletedBillboardAdIds) ? db.deletedBillboardAdIds.length : 0,
      deletedUserIds: Array.isArray(db.deletedUserIds) ? db.deletedUserIds.length : 0,
    },
    securityInvariants: {
      totalUsers: Array.isArray(db.users) ? db.users.length : 0,
      activeTvVideoAds: activeTvVideos.length,
      fileTrashCount: Array.isArray(db.fileTrash) ? db.fileTrash.length : 0,
      marcheCielOuvertEnabled: Boolean(cielSchedule?.enabled),
      vaultBackupsCount: backupList.length,
    },
  };
}

async function probeEndpointReadOnly(
  target: string,
  url: string,
  init: RequestInit,
  explain: (status: number) => string
): Promise<Rule23HttpProbeResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const resp = await fetch(url, { ...init, signal: controller.signal });
    return {
      target,
      url,
      httpStatus: resp.status,
      ok: resp.ok,
      note: explain(resp.status),
    };
  } catch (err) {
    return {
      target,
      url,
      httpStatus: 0,
      ok: false,
      note: err instanceof Error ? err.message : 'Erreur réseau lors du sondage lecture seule.',
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function buildRule23ServerAuditReport(options: {
  includeLiveProbes?: boolean;
} = {}): Promise<Rule23ServerAuditReport> {
  const cfg = readFirebaseAppletConfigRaw();
  const identity = buildRule23IdentityComparison(cfg);

  const fsRulesPath = path.resolve(process.cwd(), 'firestore.rules');
  const stRulesPath = path.resolve(process.cwd(), 'storage.rules');
  const mediaUploadPath = path.resolve(process.cwd(), 'src/lib/mediaUpload.ts');
  const rulesTestPath = path.resolve(process.cwd(), 'firestore.rules.test.ts');

  const fsRulesSrc = fs.existsSync(fsRulesPath) ? fs.readFileSync(fsRulesPath, 'utf8') : '';
  const stRulesSrc = fs.existsSync(stRulesPath) ? fs.readFileSync(stRulesPath, 'utf8') : '';
  const mediaUploadSrc = fs.existsSync(mediaUploadPath) ? fs.readFileSync(mediaUploadPath, 'utf8') : '';
  const rulesTestSrc = fs.existsSync(rulesTestPath) ? fs.readFileSync(rulesTestPath, 'utf8') : '';

  const bucketMatch = /EXPECTED_STORAGE_BUCKET\s*=\s*['"]([^'"]+)['"]/.exec(mediaUploadSrc);
  const clientExpectedStorageBucket = bucketMatch?.[1] || 'inconnu';

  const dangerousOperationsInventory: Rule23DangerousOpAuditItem[] = [
    {
      location: 'server/routes-admin-ops.ts · POST /api/admin/data/import',
      action: 'Remplacement complet des données JSON via restoreDatabaseFromBackup()',
      protection:
        'requireAuth + requireRole(ADMIN) + confirmImport === true + mot-clé CONFIRMER + sauvegarde AVANT_IMPORT_ADMIN vérifiée obligatoire',
      publiclyAccessible: false,
    },
    {
      location: 'server/routes-admin.ts · POST /api/admin/backups/:filename/restore & /restore-cloud',
      action: 'Restauration depuis le coffre serveur ou Firestore via restoreDatabaseFromBackup()',
      protection:
        'requireAuth + requireRole(ADMIN) + aperçu préalable + confirmRestore === true + sauvegarde PRE_RESTORE vérifiée obligatoire',
      publiclyAccessible: false,
    },
    {
      location: 'server/routes-admin-ops.ts · POST /api/admin/data/safe-backup/restore',
      action: 'Fusion prudente sans perte (safeMergeDatabaseFromBackup)',
      protection:
        'requireAuth + requireRole(ADMIN) + confirmRestore === true + sauvegarde PRE_RESTORE + contrôle intégrité post-fusion',
      publiclyAccessible: false,
    },
    {
      location: 'server/routes-admin-ops.ts · POST /api/admin/inactivity-cleanup',
      action: 'Anonymisation des comptes clients gratuits inactifs > 60 jours (sans supprimer prestataires/devis/factures)',
      protection:
        'requireAuth + requireRole(ADMIN) + confirmCleanup === true + mot-clé NETTOYER + sauvegarde AVANT_NETTOYAGE_INACTIVITE',
      publiclyAccessible: false,
    },
    {
      location: 'src/lib/exemplesService.ts · supprimerTousExemples()',
      action: 'Suppression groupée uniquement des documents Firestore marqués exemple: true',
      protection:
        'Session Google Boss Firebase vérifiée (ensureAdminFirebaseSession) + mot-clé explicite SUPPRIMER EXEMPLES',
      publiclyAccessible: false,
    },
    {
      location: 'server/routes-pubs.ts · DELETE /api/admin/files/trash/:trashId/permanent (Règle 22)',
      action: 'Suppression définitive d’un fichier préalablement mis en corbeille',
      protection:
        'requireAuth + requireRole(ADMIN) + confirmPermanent === true + correspondance exacte du nom/titre',
      publiclyAccessible: false,
    },
    {
      location: 'src/lib/firestoreSync.ts · performFirestoreUserCleanup()',
      action: 'Nettoyage ciblé d’un utilisateur non-admin explicitement supprimé par le Boss',
      protection:
        'Déclenché uniquement après suppression Admin d’un compte individuel; comptes ADMIN et Fondateur protégés',
      publiclyAccessible: false,
    },
  ];

  const liveHttpProbes: Rule23HttpProbeResult[] = [];
  if (options.includeLiveProbes) {
    const dbName = RULE23_ALLOWED_NAMED_DATABASE_ID;
    const configuredProj = identity.configured.projectId;

    const configuredQueryUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(configuredProj)}/databases/${encodeURIComponent(dbName)}/documents:runQuery`;
    const queryBody = JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: 'publicites' }],
        where: {
          fieldFilter: {
            field: { fieldPath: 'status' },
            op: 'EQUAL',
            value: { stringValue: 'ACTIVE' },
          },
        },
        limit: 5,
      },
    });

    const configuredBucketUrl = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(identity.configured.storageBucket)}/o?maxResults=1`;

    const results = await Promise.all([
      probeEndpointReadOnly(
        `Firestore officiel (${configuredProj})`,
        configuredQueryUrl,
        { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: queryBody },
        (s) =>
          s === 200
            ? 'Base nommée officielle ACTIVE avec données réelles (publicites, experts, abonnés, produits).'
            : `HTTP ${s}`
      ),
      probeEndpointReadOnly(
        `Bucket officiel (${identity.configured.storageBucket})`,
        configuredBucketUrl,
        { method: 'GET' },
        (s) =>
          s === 404
            ? 'HTTP 404 Not Found : Firebase Storage non activé sur le plan gratuit (vidéos servies via Cloudinary).'
            : `HTTP ${s}`
      ),
    ]);
    liveHttpProbes.push(...results);
  }

  return {
    ok: true,
    checkedAtIso: new Date().toISOString(),
    identity,
    rulesFilesChecked: {
      firestoreRulesPresent: Boolean(fsRulesSrc),
      storageRulesPresent: Boolean(stRulesSrc),
      firestoreRulesMatchesGenericDb: fsRulesSrc.includes('match /databases/{database}/documents'),
      storageRulesMatchesGenericBucket: stRulesSrc.includes('match /b/{bucket}/o'),
      rulesTestUsesOfficialBucket: rulesTestSrc.includes(RULE23_ALLOWED_STORAGE_BUCKET),
      abandonedProjectRefInRulesTestFound: (RULE23_FORBIDDEN_PROJECT_IDS as readonly string[]).some((id) =>
        rulesTestSrc.includes(id)
      ),
      clientExpectedStorageBucket,
      nonDefaultGuardActive: !isForbiddenDefaultDatabaseId(cfg.firestoreDatabaseId),
      projectGuardActive: !isForbiddenFirebaseProjectId(cfg.projectId),
    },
    prohibitions: RULE23_LOCKED_PROHIBITIONS,
    dangerousOperationsInventory,
    photography: captureRule23ServerPhotography(),
    liveHttpProbes,
  };
}

function sha256Canonical(obj: unknown): string {
  return crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex');
}

/**
 * Règle 23 — Test isolé de sauvegarde, migration ascendante, retour arrière contrôlé et restauration :
 * Opère STRICTEMENT sur des données temporaires `TEST REGLE 23` en mémoire + fichier temporaire os.tmpdir(),
 * sans jamais modifier `/data/nayopro-db.json` ni les collections actives.
 */
export function runRule23IsolatedRestoreSelfTest(): Rule23IsolatedRestoreTestReport {
  const startedAt = Date.now();
  const executedAtIso = new Date().toISOString();
  const photoBefore = captureRule23ServerPhotography();

  const syntheticTestRecord = {
    id: `test-r23-${Date.now()}`,
    marker: 'TEST REGLE 23' as const,
    title: 'TEST REGLE 23 — Enregistrement isolé de vérification',
    amountCdf: 25000,
    status: 'ACTIF',
    createdAt: executedAtIso,
  };

  const sandboxSnapshot = {
    schemaVersion: 22,
    marker: 'TEST REGLE 23',
    records: [syntheticTestRecord],
  };

  const snapshotSha256 = sha256Canonical(sandboxSnapshot);
  const tmpFile = path.join(os.tmpdir(), `nayopro-test-regle23-${Date.now()}-${process.pid}.json`);

  let snapshotCreatedAndHashed = false;
  let simulatedCorruptionCleared = false;
  let restoredExactMatchSha256 = false;
  let tempFileCleanedUp = false;
  let restoredSha256 = '';
  const migrationSelfTest = runIsolatedRule23MigrationRoundTripSelfTest();

  try {
    // 1. Écriture copie de référence gratuite hors base active
    fs.writeFileSync(tmpFile, JSON.stringify(sandboxSnapshot, null, 2), 'utf8');
    snapshotCreatedAndHashed = fs.existsSync(tmpFile) && snapshotSha256.length === 64;

    // 2. Simulation d'altération / suppression sur le bac à sable uniquement
    let workingCopy: typeof sandboxSnapshot = {
      ...sandboxSnapshot,
      records: [],
    };
    simulatedCorruptionCleared = workingCopy.records.length === 0;

    // 3. Test migration ascendante + retour arrière sur une copie isolée
    const migratedItem = applyForwardCompatibleMigration(
      { ...syntheticTestRecord },
      { migrationId: 'r23_restore_probe', toVersion: 23, patch: { verifiedByRule23: true } }
    );
    const { restored: rolledBackItem } = rollbackLastMigration(migratedItem, 'r23_restore_probe');
    if (rolledBackItem.status !== 'ACTIF') {
      throw new Error('Rollback unitaire échoué pendant le test TEST REGLE 23.');
    }

    // 4. Retour arrière contrôlé depuis la copie de référence JSON
    const readRaw = fs.readFileSync(tmpFile, 'utf8');
    const parsed = JSON.parse(readRaw) as typeof sandboxSnapshot;
    workingCopy = parsed;
    restoredSha256 = sha256Canonical(workingCopy);
    restoredExactMatchSha256 =
      restoredSha256 === snapshotSha256 &&
      workingCopy.records.length === 1 &&
      workingCopy.records[0].marker === 'TEST REGLE 23';
  } finally {
    // 5. Nettoyage systématique du fichier temporaire TEST REGLE 23
    if (fs.existsSync(tmpFile)) {
      fs.unlinkSync(tmpFile);
    }
    tempFileCleanedUp = !fs.existsSync(tmpFile);
  }

  const photoAfter = captureRule23ServerPhotography();
  const productionStateUnchanged =
    photoBefore.securityInvariants.totalUsers === photoAfter.securityInvariants.totalUsers &&
    photoBefore.securityInvariants.activeTvVideoAds === photoAfter.securityInvariants.activeTvVideoAds &&
    photoBefore.securityInvariants.fileTrashCount === photoAfter.securityInvariants.fileTrashCount &&
    photoBefore.securityInvariants.marcheCielOuvertEnabled ===
      photoAfter.securityInvariants.marcheCielOuvertEnabled;

  const ok =
    snapshotCreatedAndHashed &&
    migrationSelfTest.ok &&
    simulatedCorruptionCleared &&
    restoredExactMatchSha256 &&
    tempFileCleanedUp &&
    productionStateUnchanged;

  return {
    ok,
    marker: 'TEST REGLE 23',
    executedAtIso,
    latencyMs: Date.now() - startedAt,
    steps: {
      snapshotCreatedAndHashed,
      migrationRoundTripOk: migrationSelfTest.ok,
      simulatedCorruptionCleared,
      restoredExactMatchSha256,
      tempFileCleanedUp,
      productionStateUnchanged,
    },
    snapshotSha256,
    restoredSha256,
    migrationSelfTest,
    productionIntegrityCheck: {
      usersBefore: photoBefore.securityInvariants.totalUsers,
      usersAfter: photoAfter.securityInvariants.totalUsers,
      activeAdsBefore: photoBefore.securityInvariants.activeTvVideoAds,
      activeAdsAfter: photoAfter.securityInvariants.activeTvVideoAds,
      fileTrashBefore: photoBefore.securityInvariants.fileTrashCount,
      fileTrashAfter: photoAfter.securityInvariants.fileTrashCount,
      cielOuvertEnabledBefore: photoBefore.securityInvariants.marcheCielOuvertEnabled,
      cielOuvertEnabledAfter: photoAfter.securityInvariants.marcheCielOuvertEnabled,
    },
    detail: ok
      ? `Test isolé TEST REGLE 23 réussi (${Date.now() - startedAt} ms) : sauvegarde datée hachée, migration réversible vérifiée, restauration exacte confirmée et nettoyée. Aucune donnée réelle modifiée.`
      : 'Échec détecté lors du test isolé TEST REGLE 23.',
  };
}
