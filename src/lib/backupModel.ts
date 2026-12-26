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

export type BackupLiveExistenceStatus = 'verifie_reel' | 'introuvable_alerte' | 'non_verifie';

export interface BackupFirestoreStats {
  collectionsScanned: number;
  nonEmptyCollections?: number;
  totalDocuments: number;
  failedCollections: number;
}

export interface BackupStorageInventoryStats {
  totalFiles: number;
  totalBytes: number;
  copyType: 'inventaire_uniquement';
}

export interface BackupCodeVersionMeta {
  stableVersionId: string;
  stableFileCount: number;
  stableSha256: string;
  latestVersionId?: string;
  latestFileCount?: number;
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
  scopesCovered?: string[];
  firestoreStats?: BackupFirestoreStats;
  storageStats?: BackupStorageInventoryStats;
  codeVersionMeta?: BackupCodeVersionMeta;
  liveExistenceStatus?: BackupLiveExistenceStatus;
  liveExistenceCheckedAt?: string;
  liveExistenceNote?: string;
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
  sha256?: string;
  integrityVerified?: boolean;
  rule27Diff?: import('../../server/recoveryRule27.ts').Rule27DiffReport;
}

export interface BackupRestoreResult {
  ok: boolean;
  restoredFrom: string;
  preRestoreBackup: PlatformBackupRecord;
  rollbackTargetFilename?: string;
  canRollback?: boolean;
  rule27Diff?: import('../../server/recoveryRule27.ts').Rule27DiffReport;
  beforeCounts: BackupCategoryCounts;
  afterCounts: BackupCategoryCounts;
  verified: boolean;
  restoredAt: string;
}

export const BACKUP_TRIGGER_LABELS: Record<string, { type: BackupKind; label: string }> = {
  MANUEL_ADMIN: { type: 'manuelle', label: 'Sauvegarde manuelle (Admin)' },
  MANUEL_R20_COMPLET: {
    type: 'manuelle',
    label: 'Sauvegarde manuelle datée complète (5 périmètres · Règle 20)',
  },
  MANUAL_BOSS: { type: 'manuelle', label: 'Sauvegarde manuelle (Admin)' },
  MANUAL: { type: 'manuelle', label: 'Sauvegarde manuelle (Admin)' },
  AUTO_CONNEXION_ADMIN_24H: {
    type: 'automatique',
    label: 'Automatique — Connexion Admin (> 24 h · Règle 20)',
  },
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
    'Fichiers vidéo/média lourds hébergés sur Cloudinary ou Firebase Storage (leurs URLs permanentes, tailles et empreintes sont inventoriées, pas les binaires vidéo)',
  ],
  autoTriggers: [
    'Connexion Admin Boss si la dernière sauvegarde permanente vérifiée date de plus de 24 h (gratuit · 0 config externe · Règle 20)',
    'Nouvelle inscription membre (POST /api/auth/register — serveur local atelier)',
    'Nouveau paiement ou validation de paiement (abonnements, activation directe, paiements employés)',
    'Modification d’historique (journal Admin & traçabilité)',
    'Sauvegarde automatique de sécurité juste avant toute restauration',
    'Sauvegarde quotidienne programmée à 03h00 Kinshasa (processus serveur persistant uniquement)',
  ],
} as const;

export interface Rule20ScopeCoverageItem {
  id: 'firestore' | 'storage' | 'backend' | 'parametres' | 'code';
  title: string;
  coverageBadge: string;
  coverageKind: 'complete' | 'inventaire' | 'atelier_et_empreinte';
  howSaved: string;
  whereStored: string;
  separatedFromActiveData: boolean;
  separationNote: string;
  limits: string;
}

export const RULE20_FIVE_SCOPES_SPEC: readonly Rule20ScopeCoverageItem[] = [
  {
    id: 'firestore',
    title: '1. Firestore (64 collections actives)',
    coverageBadge: 'Copié (données JSON complètes)',
    coverageKind: 'complete',
    howSaved:
      'Scan lecture seule des 64 collections actives, nettoyage des secrets, découpage sécurisé (<= 580 Ko/bloc) et archivage daté avec relecture serveur obligatoire.',
    whereStored: 'Firestore permanent : sauvegardes_admin + sauvegardes_admin_chunks (Boss uniquement) + export JSON téléchargeable.',
    separatedFromActiveData: true,
    separationNote: 'Oui — collections dédiées sauvegardes_admin séparées des 64 collections métier actives.',
    limits:
      'Soumis au quota gratuit Firestore Enterprise (1 Go stockage inclus, 40 000 écritures/jour). Nécessite une session Google Boss Firebase active pour écrire/relire.',
  },
  {
    id: 'storage',
    title: '2. Storage & Médias (Cloudinary / Firebase Storage)',
    coverageBadge: 'Inventaire seul (PAS copie binaire)',
    coverageKind: 'inventaire',
    howSaved:
      'Inventaire complet daté (URLs permanentes, chemins, tailles réelles vérifiées, types MIME, références Firestore/backend) enregistré dans sauvegardes_admin + export CSV.',
    whereStored: 'Inventaire dans sauvegardes_admin (permanent) ; les binaires vidéo/photo (~259,69 Mo constatés sur 83 fichiers) restent sur Cloudinary.',
    separatedFromActiveData: true,
    separationNote: 'Inventaire séparé (oui), mais les fichiers vidéo binaires originaux ne sont PAS dupliqués dans un second bucket.',
    limits:
      'Un inventaire ne remplace pas une copie binaire des 259,69 Mo de vidéos. Copier 259,69 Mo x 10 versions = ~2,6 Go (~7,8 Go pour 30 versions) : impossible dans Firestore (1 Mo/doc max). Coût estimé d’une vraie copie binaire externe : Cloudflare R2 (10 Go gratuits puis ~0,015 USD/Go/mois, carte requise) ou Google Cloud Storage / Blaze (~0,020–0,026 USD/Go/mois, soit ~0,05–0,25 USD/mois).',
  },
  {
    id: 'backend',
    title: '3. Données du backend (comptes, pubs, paiements, historiques)',
    coverageBadge: 'Copié (JSON complet, 0 secret)',
    coverageKind: 'complete',
    howSaved:
      'Export daté nettoyé de tout mot de passe, hash, jeton ou clé API, vérifié par SHA-256 et relecture obligatoire des compteurs (comptes, 3 pubs, paiements, historiques, devis, factures, commandes).',
    whereStored: 'Firestore permanent (sauvegardes_admin) visible sur nayopro.pro + coffre serveur local (nayopro-backups-vault/) dans l’atelier.',
    separatedFromActiveData: true,
    separationNote: 'Oui — hors de data/nayopro-db.json et hors des collections métier actives.',
    limits:
      'Sur nayopro.pro (Vercel serverless), le disque local /tmp est temporaire : seule la copie dans Firestore sauvegardes_admin (ou un export JSON téléchargé) survit aux redémarrages.',
  },
  {
    id: 'parametres',
    title: '4. Paramètres (tarifs, Marché Ciel Ouvert, pays, contenus)',
    coverageBadge: 'Copié (hors clés secrètes)',
    coverageKind: 'complete',
    howSaved:
      'Bloc parametresSnapshot inclus dans chaque sauvegarde datée (tarifs, devises, abonnements, numéros de paiement publics, réglage Marché Ciel Ouvert, pays/langues, contenus du site + collections Firestore parametres/settings/conditions/langues).',
    whereStored: 'Firestore permanent (sauvegardes_admin) + coffre serveur atelier (nayopro-backups-vault/).',
    separatedFromActiveData: true,
    separationNote: 'Oui — archivé dans chaque snapshot daté, jamais écrasé.',
    limits:
      'Les variables d’environnement secrètes (clés Resend, secrets Vercel, mots de passe) sont volontairement exclues par sécurité et doivent être gardées dans le coffre privé du Boss.',
  },
  {
    id: 'code',
    title: '5. Code source & Registre des versions (Règle 19)',
    coverageBadge: 'Snapshots atelier + empreintes Cloud',
    coverageKind: 'atelier_et_empreinte',
    howSaved:
      'Snapshots complets de fichiers versionnés dans l’atelier (.restore-points/snapshots/ : v1.18 = 215 fichiers, v1.19 = 216 fichiers) + métadonnées et empreintes SHA-256 archivées dans chaque sauvegarde sauvegardes_admin.',
    whereStored: 'Fichiers complets dans l’atelier AI Studio (.restore-points/snapshots/) + manifeste embarqué (shared/codeVersionManifest.ts) + registre dans sauvegardes_admin.',
    separatedFromActiveData: true,
    separationNote: 'Oui — code versionné séparé des dossiers source actifs et séparé des données métier.',
    limits:
      'Serveur publié nayopro.pro en lecture seule : les nouveaux snapshots de code se créent depuis l’atelier avant publication (ou via GitHub si relié).',
  },
];

export interface Rule20AutoOptionSpec {
  id: 'admin_login_24h' | 'vercel_cron' | 'firebase_scheduled_fn' | 'external_r2_gh';
  title: string;
  status: 'active_gratuit' | 'en_attente_decision';
  statusLabel: string;
  costLabel: string;
  externalConfigRequired: string;
  reliabilityWithoutLogin: string;
  detail: string;
}

export const RULE20_AUTO_OPTIONS_SPEC: readonly Rule20AutoOptionSpec[] = [
  {
    id: 'admin_login_24h',
    title: 'Déclenchement automatique à la connexion Admin (> 24 h)',
    status: 'active_gratuit',
    statusLabel: 'ACTIVÉE (gratuit · 0 config externe)',
    costLabel: '0 USD (gratuit — quota Firestore Enterprise inclus)',
    externalConfigRequired: 'Aucune — utilise directement la session Boss Admin + Google Boss Firebase déjà en place.',
    reliabilityWithoutLogin:
      'Dépend d’une ouverture Admin par le Boss (ne se déclenche pas si personne ne se connecte pendant plusieurs jours ; couvert par l’alerte visible > 48 h).',
    detail:
      'Vérifie automatiquement la date de la dernière sauvegarde permanente vérifiée dans sauvegardes_admin : si elle date de plus de 24 h (ou est absente), lance une sauvegarde datée protégée et la relit pour preuve.',
  },
  {
    id: 'vercel_cron',
    title: 'Tâche planifiée hébergeur (Vercel Cron Job)',
    status: 'en_attente_decision',
    statusLabel: 'EN ATTENTE D’ACCORD DU PROPRIÉTAIRE',
    costLabel: 'Hobby : 0 USD (1 cron/jour, précision ±59 min) · Pro : 20 USD/mois',
    externalConfigRequired:
      'Ajout de crons dans vercel.json + variable CRON_SECRET dans Vercel + compte de service Google Cloud autorisé (pour écrire dans Firestore sans session navigateur Boss).',
    reliabilityWithoutLogin: 'Élevée (s’exécute même si personne ne se connecte), sous réserve de configurer le compte de service.',
    detail: 'Non activée sans votre validation explicite car nécessite une configuration externe côté Vercel et compte de service.',
  },
  {
    id: 'firebase_scheduled_fn',
    title: 'Fonction planifiée Firebase + Export natif Firestore vers Cloud Storage',
    status: 'en_attente_decision',
    statusLabel: 'EN ATTENTE D’ACCORD (OPTION PAYANTE)',
    costLabel: 'Plan Firebase Blaze requis (carte bancaire) · ~0,10 à 1,50 USD/mois estimés (Scheduler + bucket GCS)',
    externalConfigRequired:
      'Passage au plan Blaze dans Firebase/Google Cloud Console, création d’un bucket Cloud Storage dédié, rôle IAM datastore.importExportAdmin et déploiement Cloud Function.',
    reliabilityWithoutLogin: 'Maximale (24 h/24, 7 j/7, entièrement autonome sans aucune connexion humaine).',
    detail: 'Non activée : exige un compte facturable Firebase Blaze et une configuration Google Cloud externe.',
  },
  {
    id: 'external_r2_gh',
    title: 'Service externe planifié + Copie binaire médias (GitHub Actions + Cloudflare R2)',
    status: 'en_attente_decision',
    statusLabel: 'EN ATTENTE D’ACCORD (SERVICE EXTERNE)',
    costLabel: 'GitHub Actions : gratuit (2 000 min/mois) · Cloudflare R2 : 10 Go/mois gratuits puis ~0,015 USD/Go/mois (carte requise)',
    externalConfigRequired:
      'Dépôt GitHub connecté + compte Cloudflare R2 + clés API stockées dans GitHub Secrets + script de copie binaire des 259,69 Mo de vidéos Cloudinary.',
    reliabilityWithoutLogin: 'Élevée (planification quotidienne indépendante + vraie copie binaire hors Cloudinary).',
    detail: 'Non activée : service externe à ouvrir et valider par le propriétaire.',
  },
];

export interface Rule20RetentionPolicy {
  firestoreTargetCount: number;
  firestoreMinDays: number;
  localTargetCount: number;
  autoDeleteEnabled: boolean;
  nonOverwriteGuaranteed: boolean;
  summary: string;
}

export const RULE20_RETENTION_POLICY: Rule20RetentionPolicy = {
  firestoreTargetCount: 30,
  firestoreMinDays: 90,
  localTargetCount: 30,
  autoDeleteEnabled: false,
  nonOverwriteGuaranteed: true,
  summary:
    'Proposition de rétention : conserver 30 sauvegardes vérifiées / 90 jours minimum dans Firestore (sauvegardes_admin) et jusqu’à 30 fichiers dans le coffre serveur atelier. Aucune suppression automatique n’est effectuée sur vos sauvegardes permanentes sans règle validée par le Boss, et chaque nouvelle sauvegarde reçoit un identifiant horodaté unique qui n’écrase jamais les précédentes.',
};

export interface Rule20BackupHealthStatus {
  evaluatedAtIso: string;
  totalBackups: number;
  verifiedCount: number;
  verifiedPermanentCount: number;
  missingOrAlertCount: number;
  lastBackupAny: PlatformBackupRecord | null;
  lastVerifiedBackup: PlatformBackupRecord | null;
  lastVerifiedPermanentBackup: PlatformBackupRecord | null;
  ageHoursLatestVerified: number | null;
  ageHoursPermanentVerified: number | null;
  alert48hActive: boolean;
  alert48hPermanentActive: boolean;
  auto24hDueNow: boolean;
  nextAuto24hEligibleAtIso: string | null;
}

export const RULE20_AUTO_INTERVAL_HOURS = 24;
export const RULE20_ALERT_THRESHOLD_HOURS = 48;

export function evaluateRule20BackupHealth(
  backups: PlatformBackupRecord[],
  nowMs: number = Date.now()
): Rule20BackupHealthStatus {
  const sorted = [...backups].sort(
    (a, b) => (Date.parse(b.createdAt || '') || 0) - (Date.parse(a.createdAt || '') || 0)
  );

  const isTrulyVerified = (b: PlatformBackupRecord): boolean =>
    b.status === 'reussie' &&
    b.verified === true &&
    b.liveExistenceStatus !== 'introuvable_alerte';

  const isPermanentCloud = (b: PlatformBackupRecord): boolean =>
    b.storageLayer === 'firestore_cloud' || b.storageLayer === 'serveur_et_cloud';

  const verifiedList = sorted.filter(isTrulyVerified);
  const verifiedPermanentList = verifiedList.filter(isPermanentCloud);
  const missingOrAlertList = sorted.filter(
    (b) =>
      b.liveExistenceStatus === 'introuvable_alerte' ||
      b.status === 'echouee' ||
      b.status === 'incomplete' ||
      !b.verified
  );

  const lastVerifiedBackup = verifiedList[0] || null;
  const lastVerifiedPermanentBackup = verifiedPermanentList[0] || null;

  const computeAgeHours = (iso?: string | null): number | null => {
    if (!iso) return null;
    const ts = Date.parse(iso);
    if (!Number.isFinite(ts)) return null;
    return Math.max(0, (nowMs - ts) / (1000 * 60 * 60));
  };

  const ageHoursLatestVerified = computeAgeHours(lastVerifiedBackup?.createdAt);
  const ageHoursPermanentVerified = computeAgeHours(lastVerifiedPermanentBackup?.createdAt);

  const alert48hActive =
    ageHoursLatestVerified === null || ageHoursLatestVerified > RULE20_ALERT_THRESHOLD_HOURS;
  const alert48hPermanentActive =
    ageHoursPermanentVerified === null || ageHoursPermanentVerified > RULE20_ALERT_THRESHOLD_HOURS;

  const auto24hDueNow =
    ageHoursPermanentVerified === null || ageHoursPermanentVerified >= RULE20_AUTO_INTERVAL_HOURS;

  let nextAuto24hEligibleAtIso: string | null = null;
  if (lastVerifiedPermanentBackup?.createdAt) {
    const baseMs = Date.parse(lastVerifiedPermanentBackup.createdAt);
    if (Number.isFinite(baseMs)) {
      nextAuto24hEligibleAtIso = new Date(
        baseMs + RULE20_AUTO_INTERVAL_HOURS * 60 * 60 * 1000
      ).toISOString();
    }
  }

  return {
    evaluatedAtIso: new Date(nowMs).toISOString(),
    totalBackups: sorted.length,
    verifiedCount: verifiedList.length,
    verifiedPermanentCount: verifiedPermanentList.length,
    missingOrAlertCount: missingOrAlertList.length,
    lastBackupAny: sorted[0] || null,
    lastVerifiedBackup,
    lastVerifiedPermanentBackup,
    ageHoursLatestVerified,
    ageHoursPermanentVerified,
    alert48hActive,
    alert48hPermanentActive,
    auto24hDueNow,
    nextAuto24hEligibleAtIso,
  };
}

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
