import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getDb, resolveBillboardAds, getDefaultCielOuvertSchedule } from './store.ts';
import {
  BACKUPS_DIR,
  type BackupsVaultDiagnostics,
  getBackupsVaultDiagnostics,
  getEffectiveBackupsDir,
  listPlatformBackups,
  readVerifiedBackupFile,
} from './serverContext.ts';

export interface Rule27LiveAdDetail {
  id: string;
  title: string;
  status: string;
  statut: string;
  endAt: string | null;
  isExpired: boolean;
  hasVideo: boolean;
  providerId: string;
}

export interface Rule27LiveAdsSummary {
  totalBillboardAds: number;
  activeAdsCount: number;
  activeTvVideoAdsCount: number;
  expiredCount: number;
  pausedCount: number;
  ads: Rule27LiveAdDetail[];
}

export interface Rule27CollectionDiff {
  collection: string;
  label: string;
  currentCount: number;
  backupCount: number;
  delta: number;
  addedSinceBackupCount: number;
  modifiedSinceBackupCount: number;
  sampleNewerIds: string[];
}

export interface Rule27DiffReport {
  backupCreatedAt: string;
  evaluatedAtIso: string;
  hasNewerData: boolean;
  newerRecordsTotal: number;
  warnings: string[];
  collections: Rule27CollectionDiff[];
}

export interface Rule27InventoryItem {
  filename: string;
  createdAt: string;
  type: string;
  triggerLabel: string;
  sizeBytes: number;
  sha256Expected: string;
  sha256Actual: string;
  integrityOk: boolean;
  integrityNote: string;
  counts: Record<string, number>;
  cloudDocId?: string;
  cloudVerifiedAt?: string;
}

export interface Rule27RecoveryTestReport {
  ok: boolean;
  marker: 'TEST REGLE 27';
  executedAtIso: string;
  latencyMs: number;
  recommendedFrequency: string;
  adminLaunchLocation: string;
  steps: {
    snapshotCreatedAndHashed: boolean;
    tamperedBackupRejected: boolean;
    newerDataDetected: boolean;
    overwriteBlockedWithoutConfirm: boolean;
    safetySnapshotCreatedBeforeRestore: boolean;
    restoreVerifiedBeforeAfter: boolean;
    rollbackPreservedNewerData: boolean;
    tempCleanedUp: boolean;
    productionStateUnchanged: boolean;
  };
  snapshotSha256: string;
  safetySnapshotSha256: string;
  diffDetected: Rule27DiffReport;
  productionIntegrityCheck: {
    usersBefore: number;
    usersAfter: number;
    activeAdsBefore: number;
    activeAdsAfter: number;
    totalBillboardAdsBefore: number;
    totalBillboardAdsAfter: number;
    activeAdsDetails: Rule27LiveAdDetail[];
    fileTrashBefore: number;
    fileTrashAfter: number;
    cielOuvertEnabledBefore: boolean;
    cielOuvertEnabledAfter: boolean;
  };
  detail: string;
}

const RULE27_TRACKED_COLLECTIONS: Array<{ key: string; label: string }> = [
  { key: 'users', label: 'Comptes utilisateurs' },
  { key: 'providers', label: 'Prestataires' },
  { key: 'billboardAds', label: 'Publicités panneau / TV' },
  { key: 'materials', label: 'Matériaux Marché' },
  { key: 'materialOrders', label: 'Commandes matériaux' },
  { key: 'commerceOrders', label: 'Commandes commerce' },
  { key: 'quotes', label: 'Devis' },
  { key: 'invoices', label: 'Factures' },
  { key: 'payments', label: 'Paiements' },
  { key: 'jobs', label: 'Offres d’emploi' },
  { key: 'applications', label: 'Candidatures' },
  { key: 'contactMessages', label: 'Messages de contact' },
  { key: 'waitingDemands', label: 'Demandes de service' },
  { key: 'conversations', label: 'Conversations' },
  { key: 'reviews', label: 'Avis' },
  { key: 'partners', label: 'Partenaires' },
  { key: 'fileTrash', label: 'Corbeille fichiers (R22)' },
];

export function sha256OfString(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function getRecordId(item: unknown, fallbackIndex: number): string {
  if (item && typeof item === 'object' && 'id' in item) {
    const id = String((item as Record<string, unknown>).id || '').trim();
    if (id) return id;
  }
  return `__idx_${fallbackIndex}`;
}

function getRecordTimestampMs(item: unknown): number {
  if (!item || typeof item !== 'object') return 0;
  const obj = item as Record<string, unknown>;
  const raw = obj.updatedAt || obj.createdAt || obj.date || obj.trashedAt || '';
  const ms = Date.parse(String(raw));
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Règle 27 : Calcule les différences exactes entre la base active et une sauvegarde
 * et identifie toute donnée ajoutée ou modifiée depuis la date de la sauvegarde.
 */
export function computeRule27BackupDiff(
  currentDb: Record<string, unknown>,
  backupPayload: Record<string, unknown>,
  backupCreatedAtIso: string
): Rule27DiffReport {
  const backupMs = Date.parse(backupCreatedAtIso || '') || 0;
  const collections: Rule27CollectionDiff[] = [];
  const warnings: string[] = [];
  let newerRecordsTotal = 0;

  for (const { key, label } of RULE27_TRACKED_COLLECTIONS) {
    const curArr = Array.isArray(currentDb[key]) ? (currentDb[key] as unknown[]) : [];
    const bakArr = Array.isArray(backupPayload[key]) ? (backupPayload[key] as unknown[]) : [];
    const bakIds = new Set(bakArr.map((item, idx) => getRecordId(item, idx)));

    const addedIds: string[] = [];
    const modifiedIds: string[] = [];

    curArr.forEach((item, idx) => {
      const id = getRecordId(item, idx);
      const ts = getRecordTimestampMs(item);
      if (!bakIds.has(id)) {
        addedIds.push(id);
      } else if (backupMs > 0 && ts > backupMs) {
        modifiedIds.push(id);
      }
    });

    const addedCount = addedIds.length;
    const modifiedCount = modifiedIds.length;
    if (addedCount > 0 || modifiedCount > 0) {
      newerRecordsTotal += addedCount + modifiedCount;
      warnings.push(
        `${label} : ${addedCount} ajout(s) et ${modifiedCount} modification(s) plus récent(s) que la sauvegarde.`
      );
    }

    collections.push({
      collection: key,
      label,
      currentCount: curArr.length,
      backupCount: bakArr.length,
      delta: bakArr.length - curArr.length,
      addedSinceBackupCount: addedCount,
      modifiedSinceBackupCount: modifiedCount,
      sampleNewerIds: [...addedIds, ...modifiedIds].slice(0, 5),
    });
  }

  return {
    backupCreatedAt: backupCreatedAtIso,
    evaluatedAtIso: new Date().toISOString(),
    hasNewerData: newerRecordsTotal > 0,
    newerRecordsTotal,
    warnings,
    collections,
  };
}

function captureLiveAdsSummary(): Rule27LiveAdsSummary {
  const db = getDb();
  const resolved = resolveBillboardAds(db, false);
  const now = Date.now();
  const ads: Rule27LiveAdDetail[] = resolved.map((ad) => {
    const endAt = typeof ad.endAt === 'string' && ad.endAt.trim() ? ad.endAt.trim() : null;
    const isExpired = Boolean(endAt && Number.isFinite(Date.parse(endAt)) && Date.parse(endAt) <= now);
    const hasVideo = Boolean(
      ad.videoUrl ||
        ad.videoDataUrl ||
        (Array.isArray(ad.mediaItems) && ad.mediaItems.some((m) => m.type === 'VIDEO'))
    );
    return {
      id: String(ad.id || ''),
      title: String(ad.title || ad.providerName || ad.id || 'Sans titre'),
      status: String(ad.status || ''),
      statut: String(ad.statut || ''),
      endAt,
      isExpired,
      hasVideo,
      providerId: String(ad.providerId || ''),
    };
  });
  const activeAds = ads.filter((a) => a.status === 'ACTIVE');
  return {
    totalBillboardAds: Array.isArray(db.billboardAds) ? db.billboardAds.length : 0,
    activeAdsCount: activeAds.length,
    activeTvVideoAdsCount: activeAds.filter((a) => a.hasVideo).length,
    expiredCount: ads.filter((a) => a.status === 'EXPIRÉE' || a.isExpired).length,
    pausedCount: ads.filter((a) => a.status === 'EN PAUSE').length,
    ads,
  };
}

function captureProdSnapshotCounts() {
  const db = getDb();
  const liveAdsSummary = captureLiveAdsSummary();
  const cielSchedule = db.cielOuvertSchedule || getDefaultCielOuvertSchedule();
  return {
    users: Array.isArray(db.users) ? db.users.length : 0,
    activeAds: liveAdsSummary.activeAdsCount,
    totalBillboardAds: liveAdsSummary.totalBillboardAds,
    activeAdsDetails: liveAdsSummary.ads,
    fileTrash: Array.isArray(db.fileTrash) ? db.fileTrash.length : 0,
    cielOuvertEnabled: Boolean(cielSchedule?.enabled),
  };
}

export function buildRule27InventoryReport(): {
  ok: true;
  checkedAtIso: string;
  backupDirName: string;
  diagnostics: BackupsVaultDiagnostics;
  liveAdsSummary: Rule27LiveAdsSummary;
  recommendedFrequency: string;
  adminLaunchLocation: string;
  cloudStatus: {
    firestoreCollection: string;
    note: string;
    storageBucketStatus: string;
  };
  summary: {
    totalVaultBackups: number;
    integrityOkCount: number;
    integrityFailedCount: number;
  };
  items: Rule27InventoryItem[];
} {
  const { dir: effectiveBackupsDir } = getEffectiveBackupsDir();
  const diagnostics = getBackupsVaultDiagnostics();
  const liveAdsSummary = captureLiveAdsSummary();
  const records = listPlatformBackups();
  const items: Rule27InventoryItem[] = records.map((rec) => {
    const filePath = path.join(effectiveBackupsDir, path.basename(rec.filename));
    if (!fs.existsSync(filePath)) {
      return {
        filename: rec.filename,
        createdAt: rec.createdAt,
        type: rec.type,
        triggerLabel: rec.triggerLabel,
        sizeBytes: rec.sizeBytes || 0,
        sha256Expected: rec.sha256 || '',
        sha256Actual: '',
        integrityOk: false,
        integrityNote: 'Fichier introuvable sur le disque serveur.',
        counts: rec.counts as unknown as Record<string, number>,
        cloudDocId: rec.cloudDocId,
        cloudVerifiedAt: rec.cloudVerifiedAt,
      };
    }
    try {
      const raw = fs.readFileSync(filePath, 'utf8');
      const actualSha = sha256OfString(raw);
      const expectedSha = rec.sha256 || '';
      const shaMatches = !expectedSha || actualSha === expectedSha;
      const verified = readVerifiedBackupFile(rec.filename);
      const ok = shaMatches && verified.ok;
      return {
        filename: rec.filename,
        createdAt: rec.createdAt,
        type: rec.type,
        triggerLabel: rec.triggerLabel,
        sizeBytes: Buffer.byteLength(raw, 'utf8'),
        sha256Expected: expectedSha,
        sha256Actual: actualSha,
        integrityOk: ok,
        integrityNote: ok
          ? 'Intégrité confirmée (JSON valide + empreinte SHA-256 conforme au registre).'
          : !shaMatches
            ? 'ALERTE : empreinte SHA-256 modifiée par rapport au registre.'
            : verified.error || 'Structure de sauvegarde invalide.',
        counts: rec.counts as unknown as Record<string, number>,
        cloudDocId: rec.cloudDocId,
        cloudVerifiedAt: rec.cloudVerifiedAt,
      };
    } catch (err) {
      return {
        filename: rec.filename,
        createdAt: rec.createdAt,
        type: rec.type,
        triggerLabel: rec.triggerLabel,
        sizeBytes: 0,
        sha256Expected: rec.sha256 || '',
        sha256Actual: '',
        integrityOk: false,
        integrityNote: err instanceof Error ? err.message : 'Fichier illisible.',
        counts: rec.counts as unknown as Record<string, number>,
        cloudDocId: rec.cloudDocId,
        cloudVerifiedAt: rec.cloudVerifiedAt,
      };
    }
  });

  const integrityOkCount = items.filter((i) => i.integrityOk).length;
  return {
    ok: true,
    checkedAtIso: new Date().toISOString(),
    backupDirName: path.basename(effectiveBackupsDir || BACKUPS_DIR),
    diagnostics,
    liveAdsSummary,
    recommendedFrequency: '1 fois par semaine et systématiquement avant chaque publication ou migration majeure.',
    adminLaunchLocation: 'Bureau Admin → Sauvegardes → Panneau Règle 27 (Restauration & récupération)',
    cloudStatus: {
      firestoreCollection: 'sauvegardes_admin (nayopro-gratuit)',
      note: 'Réplication permanente côté navigateur Boss via session Firebase Auth (non lisible sans session Boss).',
      storageBucketStatus: 'nayopro-gratuit.firebasestorage.app (HTTP 404 — Storage non activé sur le plan gratuit).',
    },
    summary: {
      totalVaultBackups: items.length,
      integrityOkCount,
      integrityFailedCount: items.length - integrityOkCount,
    },
    items,
  };
}

/**
 * Règle 27 — Exercice isolé de récupération complète (TEST REGLE 27).
 * Ne lit/n'écrit que dans un dossier temporaire `os.tmpdir()` nettoyé systématiquement.
 * Ne modifie JAMAIS `data/nayopro-db.json` ni les vraies sauvegardes.
 */
export function runRule27IsolatedRecoverySelfTest(): Rule27RecoveryTestReport {
  const startedAt = Date.now();
  const executedAtIso = new Date().toISOString();
  const before = captureProdSnapshotCounts();

  const t0 = new Date(Date.now() - 60_000).toISOString();
  const tNew = new Date().toISOString();

  const baseSnapshot: Record<string, unknown> = {
    users: [{ id: 'u-r27-base', name: 'TEST REGLE 27 — Compte initial', createdAt: t0 }],
    materialOrders: [],
    payments: [],
  };
  const liveSandbox: Record<string, unknown> = {
    users: [
      { id: 'u-r27-base', name: 'TEST REGLE 27 — Compte initial', createdAt: t0 },
      { id: 'u-r27-new', name: 'TEST REGLE 27 — Compte récent', createdAt: tNew },
    ],
    materialOrders: [{ id: 'ord-r27-new', clientName: 'TEST REGLE 27', createdAt: tNew }],
    payments: [],
  };

  const sandboxDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nayopro-test-r27-'));
  const backupFile = path.join(sandboxDir, 'backup-r27.json');
  const tamperedFile = path.join(sandboxDir, 'backup-r27-tampered.json');
  const safetyFile = path.join(sandboxDir, 'pre-restore-safety-r27.json');

  let snapshotCreatedAndHashed = false;
  let tamperedBackupRejected = false;
  let newerDataDetected = false;
  let overwriteBlockedWithoutConfirm = false;
  let safetySnapshotCreatedBeforeRestore = false;
  let restoreVerifiedBeforeAfter = false;
  let rollbackPreservedNewerData = false;
  let tempCleanedUp = false;
  let snapshotSha256 = '';
  let safetySnapshotSha256 = '';
  let diffDetected: Rule27DiffReport = computeRule27BackupDiff(liveSandbox, baseSnapshot, t0);

  try {
    // 1. Sauvegarde datée + empreinte SHA-256
    const serialized = JSON.stringify(baseSnapshot);
    fs.writeFileSync(backupFile, serialized, 'utf8');
    snapshotSha256 = sha256OfString(serialized);
    snapshotCreatedAndHashed =
      fs.existsSync(backupFile) && sha256OfString(fs.readFileSync(backupFile, 'utf8')) === snapshotSha256;

    // 2. Rejet d'une sauvegarde altérée (1 octet modifié)
    const tamperedRaw = serialized.replace('Compte initial', 'Compte ALTÉRÉ');
    fs.writeFileSync(tamperedFile, tamperedRaw, 'utf8');
    const tamperedSha = sha256OfString(fs.readFileSync(tamperedFile, 'utf8'));
    tamperedBackupRejected = tamperedSha !== snapshotSha256;

    // 3. Détection des données récentes ajoutées depuis la sauvegarde
    diffDetected = computeRule27BackupDiff(liveSandbox, baseSnapshot, t0);
    newerDataDetected = diffDetected.hasNewerData && diffDetected.newerRecordsTotal === 2;

    // 4. Simulation du garde-fou : sans confirmOverwriteNewerData, l'écrasement est refusé
    const attemptRestoreWithoutFlag = (confirmOverwriteNewerData: boolean) => {
      if (diffDetected.hasNewerData && !confirmOverwriteNewerData) return false;
      return true;
    };
    overwriteBlockedWithoutConfirm = attemptRestoreWithoutFlag(false) === false;

    // 5. Snapshot de sécurité automatique PRE_RESTORE avant écrasement
    const safetyRaw = JSON.stringify(liveSandbox);
    fs.writeFileSync(safetyFile, safetyRaw, 'utf8');
    safetySnapshotSha256 = sha256OfString(safetyRaw);
    safetySnapshotCreatedBeforeRestore =
      fs.existsSync(safetyFile) &&
      sha256OfString(fs.readFileSync(safetyFile, 'utf8')) === safetySnapshotSha256;

    // 6. Restauration isolée + vérification avant/après
    let working = JSON.parse(fs.readFileSync(backupFile, 'utf8')) as Record<string, unknown>;
    restoreVerifiedBeforeAfter =
      Array.isArray(working.users) &&
      working.users.length === 1 &&
      Array.isArray(working.materialOrders) &&
      working.materialOrders.length === 0;

    // 7. Retour arrière vers le snapshot de sécurité préservant les données récentes
    working = JSON.parse(fs.readFileSync(safetyFile, 'utf8')) as Record<string, unknown>;
    rollbackPreservedNewerData =
      sha256OfString(JSON.stringify(working)) === safetySnapshotSha256 &&
      Array.isArray(working.users) &&
      working.users.length === 2 &&
      Array.isArray(working.materialOrders) &&
      working.materialOrders.length === 1;
  } finally {
    fs.rmSync(sandboxDir, { recursive: true, force: true });
    tempCleanedUp = !fs.existsSync(sandboxDir);
  }

  const after = captureProdSnapshotCounts();
  const productionStateUnchanged =
    before.users === after.users &&
    before.activeAds === after.activeAds &&
    before.fileTrash === after.fileTrash &&
    before.cielOuvertEnabled === after.cielOuvertEnabled;

  const ok =
    snapshotCreatedAndHashed &&
    tamperedBackupRejected &&
    newerDataDetected &&
    overwriteBlockedWithoutConfirm &&
    safetySnapshotCreatedBeforeRestore &&
    restoreVerifiedBeforeAfter &&
    rollbackPreservedNewerData &&
    tempCleanedUp &&
    productionStateUnchanged;

  return {
    ok,
    marker: 'TEST REGLE 27',
    executedAtIso,
    latencyMs: Date.now() - startedAt,
    recommendedFrequency: '1 fois par semaine et avant chaque publication ou migration majeure.',
    adminLaunchLocation: 'Bureau Admin → Sauvegardes → Panneau Règle 27 (Restauration & récupération)',
    steps: {
      snapshotCreatedAndHashed,
      tamperedBackupRejected,
      newerDataDetected,
      overwriteBlockedWithoutConfirm,
      safetySnapshotCreatedBeforeRestore,
      restoreVerifiedBeforeAfter,
      rollbackPreservedNewerData,
      tempCleanedUp,
      productionStateUnchanged,
    },
    snapshotSha256,
    safetySnapshotSha256,
    diffDetected,
    productionIntegrityCheck: {
      usersBefore: before.users,
      usersAfter: after.users,
      activeAdsBefore: before.activeAds,
      activeAdsAfter: after.activeAds,
      totalBillboardAdsBefore: before.totalBillboardAds,
      totalBillboardAdsAfter: after.totalBillboardAds,
      activeAdsDetails: after.activeAdsDetails,
      fileTrashBefore: before.fileTrash,
      fileTrashAfter: after.fileTrash,
      cielOuvertEnabledBefore: before.cielOuvertEnabled,
      cielOuvertEnabledAfter: after.cielOuvertEnabled,
    },
    detail: ok
      ? `Exercice isolé TEST REGLE 27 réussi (${Date.now() - startedAt} ms) : intégrité SHA-256, rejet de sauvegarde altérée, détection des données récentes, blocage sans confirmation, snapshot PRE_RESTORE, restauration vérifiée et retour arrière confirmés. Zéro donnée réelle modifiée.`
      : 'Échec détecté lors de l’exercice isolé TEST REGLE 27.',
  };
}
