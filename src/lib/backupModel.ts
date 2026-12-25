import { isSensitiveBackupKey } from './safeBackupUtils.ts';

export type BackupStatus = 'reussie' | 'echouee' | 'incomplete';
export type BackupKind = 'manuelle' | 'automatique';
export type BackupStorageLayer = 'serveur_local' | 'firestore_cloud' | 'serveur_et_cloud';

export interface BackupCategoryCounts {
  membres: number;
  providers: number;
  photosMembres: number;
  paiements: number;
  abonnementsPayments: number;
  employeePayments: number;
  historiques: number;
  adminLogs: number;
  traceabilityJournal: number;
  conversations: number;
  callLogs: number;
  reviews: number;
  devis: number;
  factures: number;
  commandes: number;
  publicites: number;
  candidatures: number;
  demandes: number;
}

export interface PlatformBackupRecord {
  id: string;
  filename: string;
  createdAt: string;
  type: BackupKind;
  trigger: string;
  triggerLabel: string;
  status: BackupStatus;
  failureReason?: string;
  verified: boolean;
  verifiedAt?: string;
  sizeBytes: number;
  sha256: string;
  secretsStripped: boolean;
  storageLayer: BackupStorageLayer;
  counts: BackupCategoryCounts;
  cloudDocId?: string;
  cloudVerifiedAt?: string;
}

export interface BackupRestorePreview {
  backupId: string;
  filename: string;
  createdAt: string;
  type: BackupKind;
  triggerLabel: string;
  status: BackupStatus;
  storageLayer: BackupStorageLayer;
  sizeBytes: number;
  verified: boolean;
  currentCounts: BackupCategoryCounts;
  backupCounts: BackupCategoryCounts;
  willCreatePreRestoreBackup: true;
}

export interface BackupRestoreResult {
  ok: boolean;
  restoredFrom: string;
  preRestoreBackup: PlatformBackupRecord;
  beforeCounts: BackupCategoryCounts;
  afterCounts: BackupCategoryCounts;
  verified: boolean;
  restoredAt: string;
}

export const BACKUP_TRIGGER_LABELS: Record<string, { type: BackupKind; label: string }> = {
  MANUEL_ADMIN: { type: 'manuelle', label: 'Sauvegarde manuelle (Admin)' },
  MANUAL_BOSS: { type: 'manuelle', label: 'Sauvegarde manuelle (Admin)' },
  MANUAL: { type: 'manuelle', label: 'Sauvegarde manuelle (Admin)' },
  AUTO_INSCRIPTION: { type: 'automatique', label: 'Automatique — Nouvelle inscription' },
  AUTO_PAIEMENT: { type: 'automatique', label: 'Automatique — Nouveau paiement / validation' },
  AUTO_HISTORIQUE: { type: 'automatique', label: 'Automatique — Modification d’historique' },
  AUTO_03H_KINSHASA: { type: 'automatique', label: 'Automatique — Quotidienne 03h00 (Kinshasa)' },
  PRE_RESTORE: { type: 'automatique', label: 'Automatique — Sécurité avant restauration' },
  AVANT_SYNC_FIREBASE: { type: 'automatique', label: 'Automatique — Sécurité avant synchronisation Firebase' },
  AVANT_IMPORT_ADMIN: { type: 'automatique', label: 'Automatique — Sécurité avant importation / restauration' },
  AVANT_NETTOYAGE_INACTIVITE: { type: 'automatique', label: 'Automatique — Sécurité avant nettoyage inactivité' },
  AVANT_RETOUR_ARRIERE_CODE: { type: 'automatique', label: 'Automatique — Sécurité avant retour arrière du code' },
  STARTUP_INIT: { type: 'automatique', label: 'Automatique — Initialisation serveur' },
};

export function describeBackupTrigger(rawTrigger: string): { type: BackupKind; label: string } {
  const clean = String(rawTrigger || '').trim().toUpperCase();
  if (BACKUP_TRIGGER_LABELS[clean]) {
    return BACKUP_TRIGGER_LABELS[clean];
  }
  if (clean.startsWith('MANU')) {
    return { type: 'manuelle', label: `Sauvegarde manuelle (${rawTrigger})` };
  }
  return { type: 'automatique', label: `Automatique (${rawTrigger || 'système'})` };
}

export const BACKUP_SCOPE_SPEC = {
  included: [
    'Inscriptions : comptes membres, matricules uniques, profils prestataires/vendeurs/fournisseurs/entreprises et photos de profil',
    'Paiements : paiements d’abonnements, reçus et paiements employés',
    'Historiques : journal d’activité Admin, journal de traçabilité, conversations, journal des appels et avis',
    'Activité métier : devis, factures officielles, commandes, candidatures CV, demandes, publicités, partenaires, tarifs et paramètres du site',
  ],
  excluded: [
    'Mots de passe et hashes de mots de passe (jamais inclus dans les sauvegardes affichées, stockées ou exportées)',
    'Codes secrets chiffrés, jetons de session et réponses secrètes 2FA',
    'Clés API et variables d’environnement serveur',
    'Fichiers vidéo/média lourds hébergés dans Firebase Storage (leurs liens permanents sont sauvegardés, pas les binaires vidéo)',
  ],
  autoTriggers: [
    'Nouvelle inscription membre (POST /api/auth/register)',
    'Nouveau paiement ou validation de paiement (abonnements, activation directe, paiements employés)',
    'Modification d’historique (journal Admin & traçabilité)',
    'Sauvegarde automatique de sécurité juste avant toute restauration',
    'Sauvegarde quotidienne programmée à 03h00 (heure de Kinshasa)',
  ],
} as const;

function asArr(val: unknown): unknown[] {
  return Array.isArray(val) ? val : [];
}

function hasPhotoValue(val: unknown): boolean {
  if (typeof val !== 'string') return false;
  const trimmed = val.trim();
  return trimmed.length > 8 && (trimmed.startsWith('data:image/') || trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/'));
}

export function computeRule15BackupCounts(raw: Record<string, unknown> | null | undefined): BackupCategoryCounts {
  const src = raw && typeof raw === 'object' ? raw : {};
  const users = asArr(src.users);
  const providers = asArr(src.providers);

  const photoOwnerSet = new Set<string>();
  for (const u of users) {
    if (!u || typeof u !== 'object') continue;
    const rec = u as Record<string, unknown>;
    if (hasPhotoValue(rec.avatarDataUrl) || hasPhotoValue(rec.companyLogoDataUrl) || hasPhotoValue(rec.photoUrl)) {
      photoOwnerSet.add(String(rec.id || rec.matricule || photoOwnerSet.size));
    }
  }
  for (const p of providers) {
    if (!p || typeof p !== 'object') continue;
    const rec = p as Record<string, unknown>;
    if (hasPhotoValue(rec.avatarDataUrl) || hasPhotoValue(rec.photoUrl) || hasPhotoValue(rec.companyLogoDataUrl)) {
      photoOwnerSet.add(String(rec.userId || rec.id || photoOwnerSet.size));
    }
  }

  const abonnementsPayments = asArr(src.payments).length;
  const employeePayments = asArr(src.employeePayments).length;
  const adminLogs = asArr(src.adminLogs).length;
  const traceabilityJournal = asArr(src.traceabilityJournal).length;
  const conversations = asArr(src.conversations).length;
  const callLogs = asArr(src.callLogs).length;
  const reviews = asArr(src.reviews).length;

  const materialOrders = asArr(src.materialOrders).length;
  const cielOuvertOrders = asArr(src.cielOuvertOrders).length;
  const commerceOrders = asArr(src.commerceOrders).length;

  return {
    membres: users.length,
    providers: providers.length,
    photosMembres: photoOwnerSet.size,
    paiements: abonnementsPayments + employeePayments,
    abonnementsPayments,
    employeePayments,
    historiques: adminLogs + traceabilityJournal + conversations + callLogs + reviews,
    adminLogs,
    traceabilityJournal,
    conversations,
    callLogs,
    reviews,
    devis: asArr(src.quotes).length,
    factures: asArr(src.invoices).length,
    commandes: materialOrders + cielOuvertOrders + commerceOrders,
    publicites: asArr(src.billboardAds).length,
    candidatures: asArr(src.applications).length,
    demandes: asArr(src.problemRequests).length + asArr(src.waitingDemands).length,
  };
}

export function findSensitiveKeysDeep(input: unknown, depth = 0, prefix = ''): string[] {
  if (depth > 16 || input === null || input === undefined || typeof input !== 'object') return [];
  const found: string[] = [];
  if (Array.isArray(input)) {
    for (let i = 0; i < input.length; i++) {
      const sub = findSensitiveKeysDeep(input[i], depth + 1, `${prefix}[${i}]`);
      if (sub.length > 0) {
        found.push(...sub);
        if (found.length >= 10) break;
      }
    }
    return found;
  }
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    const pathKey = prefix ? `${prefix}.${k}` : k;
    if (isSensitiveBackupKey(k)) {
      found.push(pathKey);
      if (found.length >= 10) break;
      continue;
    }
    const sub = findSensitiveKeysDeep(v, depth + 1, pathKey);
    if (sub.length > 0) {
      found.push(...sub);
      if (found.length >= 10) break;
    }
  }
  return found;
}

export function countsMatchExactly(a: BackupCategoryCounts, b: BackupCategoryCounts): { ok: boolean; diffs: string[] } {
  const diffs: string[] = [];
  const keys: Array<keyof BackupCategoryCounts> = [
    'membres',
    'providers',
    'paiements',
    'historiques',
    'devis',
    'factures',
    'commandes',
    'publicites',
    'candidatures',
    'demandes',
  ];
  for (const k of keys) {
    if (a[k] !== b[k]) {
      diffs.push(`${k}: attendu ${a[k]}, relu ${b[k]}`);
    }
  }
  return { ok: diffs.length === 0, diffs };
}
