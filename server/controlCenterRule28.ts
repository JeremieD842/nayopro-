import fs from 'node:fs';
import path from 'node:path';
import {
  RULE23_ALLOWED_NAMED_DATABASE_ID,
  RULE23_ALLOWED_PROJECT_ID,
  RULE23_ALLOWED_STORAGE_BUCKET,
  isForbiddenDefaultDatabaseId,
  isForbiddenFirebaseProjectId,
} from '../shared/databaseProtectionRule23.ts';
import { buildRule27InventoryReport, type Rule27LiveAdsSummary } from './recoveryRule27.ts';
import { readServerFirebaseConfig } from './serverContext.ts';
import { DATA_DIR, getDatabasePersistenceHealth, getDb } from './store.ts';

export type Rule28Status = 'OK' | 'NON_ACTIVE' | 'INCONNU' | 'ECHEC';

export interface Rule28ServerErrorEntry {
  atIso: string;
  source: string;
  message: string;
}

export interface Rule28CardSnapshot {
  id:
    | 'firebase_auth'
    | 'firestore'
    | 'server_db'
    | 'storage'
    | 'publications'
    | 'files'
    | 'backups'
    | 'version'
    | 'errors';
  label: string;
  status: Rule28Status;
  headline: string;
  detail: string;
  source: string;
  checkedAt: string;
}

export interface Rule28ControlCenterReport {
  ok: true;
  checkedAtIso: string;
  cards: Rule28CardSnapshot[];
  backupsDetail: {
    vaultDir: string;
    fallbackUsed: boolean;
    kService: string | null;
    kRevision: string | null;
    isServerlessRuntime: boolean;
    readError: string | null;
    totalVaultBackups: number;
    integrityOkCount: number;
    integrityFailedCount: number;
    lastServerSuccess: {
      filename: string;
      createdAt: string;
      sizeBytes: number;
      triggerLabel: string;
    } | null;
    failedServerBackups: Array<{
      filename: string;
      createdAt: string;
      reason: string;
    }>;
    firestoreNote: string;
  };
  publicationsDetail: {
    tv: Rule27LiveAdsSummary;
    communityServerPostsCount: number;
    communityFirestoreNote: string;
  };
  versionDetail: {
    environmentLabel: string;
    buildId: string;
    buildTime: string | null;
    kService: string | null;
    kRevision: string | null;
    nodeEnv: string;
    registryStableVersionId: string | null;
    registryLatestVersionId: string | null;
  };
  errorsDetail: {
    runtimeErrors: Rule28ServerErrorEntry[];
    dbPersistenceError: { atIso: string | null; message: string } | null;
    backupFailures: Array<{ filename: string; createdAt: string; reason: string }>;
  };
}

const MAX_RUNTIME_ERRORS = 30;
const runtimeErrorBuffer: Rule28ServerErrorEntry[] = [];

export function recordServerRuntimeError(source: string, errOrMessage: unknown): void {
  const raw =
    errOrMessage instanceof Error
      ? errOrMessage.message
      : typeof errOrMessage === 'string'
        ? errOrMessage
        : String(errOrMessage ?? 'Erreur serveur non précisée');
  const message = raw.replace(/\s+/g, ' ').trim().slice(0, 320) || 'Erreur serveur non précisée';
  runtimeErrorBuffer.unshift({
    atIso: new Date().toISOString(),
    source: source.slice(0, 80),
    message,
  });
  if (runtimeErrorBuffer.length > MAX_RUNTIME_ERRORS) {
    runtimeErrorBuffer.length = MAX_RUNTIME_ERRORS;
  }
}

export function getRecentServerRuntimeErrors(): Rule28ServerErrorEntry[] {
  return [...runtimeErrorBuffer];
}

function readFullFirebaseClientConfig(): {
  projectId: string;
  databaseId: string;
  storageBucket: string;
  authDomain: string;
  hasApiKey: boolean;
  apiKey: string;
} | null {
  const base = readServerFirebaseConfig();
  try {
    const cfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    if (!fs.existsSync(cfgPath)) return null;
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Record<string, unknown>;
    const projectId = String(base?.projectId || parsed.projectId || '').trim();
    const databaseId = String(base?.databaseId || parsed.firestoreDatabaseId || '').trim();
    const storageBucket = String(parsed.storageBucket || '').trim();
    const authDomain = String(parsed.authDomain || '').trim();
    const apiKey = String(base?.apiKey || parsed.apiKey || '').trim();
    return {
      projectId,
      databaseId,
      storageBucket,
      authDomain,
      hasApiKey: apiKey.length > 10,
      apiKey,
    };
  } catch {
    return null;
  }
}

async function fetchWithTimeout(url: string, timeoutMs = 4500): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { method: 'GET', signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function countFilesInDirSafe(dir: string): { exists: boolean; count: number; error: string | null } {
  try {
    if (!fs.existsSync(dir)) return { exists: false, count: 0, error: null };
    const entries = fs.readdirSync(dir);
    return { exists: true, count: entries.length, error: null };
  } catch (err) {
    return {
      exists: true,
      count: 0,
      error: err instanceof Error ? err.message : 'Dossier illisible',
    };
  }
}

function readBuildVersionInfo(): {
  buildId: string;
  buildTime: string | null;
  source: string;
} {
  try {
    const versionFile = path.resolve(process.cwd(), 'dist', 'version.json');
    if (fs.existsSync(versionFile)) {
      const parsed = JSON.parse(fs.readFileSync(versionFile, 'utf8')) as {
        buildId?: string;
        buildTime?: string;
      };
      if (parsed.buildId) {
        return {
          buildId: String(parsed.buildId),
          buildTime: parsed.buildTime ? String(parsed.buildTime) : null,
          source: 'dist/version.json',
        };
      }
    }
  } catch {
    // fallback below
  }
  const sha = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA || '';
  if (sha) {
    return { buildId: sha.slice(0, 12), buildTime: null, source: 'variable GIT_SHA' };
  }
  const rev = process.env.K_REVISION?.trim();
  if (rev) {
    return { buildId: rev, buildTime: null, source: 'process.env.K_REVISION' };
  }
  return { buildId: 'inconnu', buildTime: null, source: 'aucun dist/version.json ni GIT_SHA' };
}

function readVersionRegistryInfo(): {
  currentStableVersionId: string | null;
  latestVersionId: string | null;
} {
  try {
    const regPath = path.resolve(process.cwd(), 'VERSION_REGISTRY.json');
    if (!fs.existsSync(regPath)) return { currentStableVersionId: null, latestVersionId: null };
    const parsed = JSON.parse(fs.readFileSync(regPath, 'utf8')) as {
      currentStableVersionId?: string;
      latestVersionId?: string;
    };
    return {
      currentStableVersionId: parsed.currentStableVersionId ? String(parsed.currentStableVersionId) : null,
      latestVersionId: parsed.latestVersionId ? String(parsed.latestVersionId) : null,
    };
  } catch {
    return { currentStableVersionId: null, latestVersionId: null };
  }
}

function detectEnvironmentLabel(kService: string | null, isServerless: boolean, nodeEnv: string): string {
  if (isServerless) return 'serverless (Vercel)';
  if (kService && kService.startsWith('ais-dev-')) return 'atelier (ais-dev)';
  if (kService && kService.startsWith('ais-pre-')) return 'aperçu partagé (ais-pre)';
  if (kService) return `conteneur (${kService})`;
  return nodeEnv === 'production' ? 'serveur Node (production)' : 'serveur Node (développement)';
}

export async function buildRule28ControlCenterReport(): Promise<Rule28ControlCenterReport> {
  const checkedAt = new Date().toISOString();
  const db = getDb();
  const persistence = getDatabasePersistenceHealth();
  const fbCfg = readFullFirebaseClientConfig();

  // Réutilisation stricte des diagnostics Règle 27 (zéro duplication)
  const r27 = buildRule27InventoryReport();

  const [firestoreProbe, storageProbe] = await Promise.all([
    (async (): Promise<{
      status: Rule28Status;
      headline: string;
      detail: string;
    }> => {
      if (!fbCfg || !fbCfg.projectId || !fbCfg.databaseId) {
        return {
          status: 'ECHEC',
          headline: 'Configuration Firestore manquante',
          detail: 'firebase-applet-config.json absent ou incomplet.',
        };
      }
      if (isForbiddenFirebaseProjectId(fbCfg.projectId) || isForbiddenDefaultDatabaseId(fbCfg.databaseId)) {
        return {
          status: 'ECHEC',
          headline: 'Cible Firestore interdite (verrou Règle 23)',
          detail: `Projet : ${fbCfg.projectId} · Base : ${fbCfg.databaseId} (attendu : ${RULE23_ALLOWED_PROJECT_ID} / ${RULE23_ALLOWED_NAMED_DATABASE_ID}).`,
        };
      }
      const probeUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbCfg.projectId
      )}/databases/${encodeURIComponent(fbCfg.databaseId)}/documents/utilisateurs?pageSize=1`;
      try {
        const res = await fetchWithTimeout(probeUrl);
        if (res.status === 403 || res.status === 401) {
          return {
            status: 'INCONNU',
            headline: 'Inconnu sans session Boss',
            detail: `Règles sécurisées actives : HTTP ${res.status} sans jeton Google Boss sur ${fbCfg.projectId} / ${fbCfg.databaseId}. Connectez la session Google Boss côté navigateur pour mesurer Firestore.`,
          };
        }
        if (res.ok) {
          return {
            status: 'OK',
            headline: 'Firestore accessible',
            detail: `HTTP ${res.status} sur ${fbCfg.projectId} / ${fbCfg.databaseId}.`,
          };
        }
        return {
          status: 'ECHEC',
          headline: `Firestore HTTP ${res.status}`,
          detail: `Réponse inattendue sur ${fbCfg.projectId} / ${fbCfg.databaseId}.`,
        };
      } catch (err) {
        return {
          status: 'INCONNU',
          headline: 'Sonde Firestore interrompue',
          detail: err instanceof Error ? err.message : 'Erreur réseau lors du test Firestore.',
        };
      }
    })(),
    (async (): Promise<{
      status: Rule28Status;
      headline: string;
      detail: string;
    }> => {
      const bucket = fbCfg?.storageBucket || RULE23_ALLOWED_STORAGE_BUCKET;
      const probeUrl = `https://firebasestorage.googleapis.com/v0/b/${encodeURIComponent(bucket)}/o?maxResults=1`;
      try {
        const res = await fetchWithTimeout(probeUrl);
        if (res.status === 404) {
          return {
            status: 'NON_ACTIVE',
            headline: 'Storage non activé',
            detail: `HTTP 404 sur ${bucket} (Firebase Storage non activé sur le plan gratuit).`,
          };
        }
        if (res.status === 403 || res.status === 401) {
          return {
            status: 'INCONNU',
            headline: 'Storage protégé (session requise)',
            detail: `HTTP ${res.status} sur ${bucket} sans jeton authentifié.`,
          };
        }
        if (res.ok) {
          return {
            status: 'OK',
            headline: 'Storage accessible',
            detail: `HTTP ${res.status} sur ${bucket}.`,
          };
        }
        return {
          status: 'ECHEC',
          headline: `Storage HTTP ${res.status}`,
          detail: `Réponse inattendue sur ${bucket}.`,
        };
      } catch (err) {
        return {
          status: 'INCONNU',
          headline: 'Sonde Storage interrompue',
          detail: err instanceof Error ? err.message : 'Erreur réseau lors du test Storage.',
        };
      }
    })(),
  ]);

  // 1. Firebase Auth (config serveur ; la session Google Boss réelle est mesurée côté navigateur)
  const firebaseAuthCard: Rule28CardSnapshot = !fbCfg
    ? {
        id: 'firebase_auth',
        label: 'Firebase Auth',
        status: 'ECHEC',
        headline: 'Configuration absente',
        detail: 'Fichier firebase-applet-config.json introuvable ou illisible.',
        source: 'firebase-applet-config.json (serveur)',
        checkedAt,
      }
    : isForbiddenFirebaseProjectId(fbCfg.projectId) || !fbCfg.hasApiKey || !fbCfg.authDomain
      ? {
          id: 'firebase_auth',
          label: 'Firebase Auth',
          status: 'ECHEC',
          headline: 'Configuration Auth invalide',
          detail: `Projet ${fbCfg.projectId || 'vide'} · authDomain ${fbCfg.authDomain || 'absent'} · clé ${fbCfg.hasApiKey ? 'présente' : 'absente'}.`,
          source: 'firebase-applet-config.json + verrou Règle 23',
          checkedAt,
        }
      : {
          id: 'firebase_auth',
          label: 'Firebase Auth',
          status: 'INCONNU',
          headline: 'Config OK — session Boss non mesurable côté serveur',
          detail: `Projet ${fbCfg.projectId} · authDomain ${fbCfg.authDomain}. La session Google Boss réelle se mesure côté navigateur.`,
          source: 'firebase-applet-config.json + verrou Règle 23',
          checkedAt,
        };

  // 2. Firestore
  const firestoreCard: Rule28CardSnapshot = {
    id: 'firestore',
    label: 'Firestore',
    status: firestoreProbe.status,
    headline: firestoreProbe.headline,
    detail: firestoreProbe.detail,
    source: 'Sonde REST Firestore sans jeton (serveur)',
    checkedAt,
  };

  // 3. Base serveur
  const dbPath = path.join(DATA_DIR, 'nayopro-db.json');
  let dbFileSize = 0;
  let dbFileMtime: string | null = null;
  let dbFileExists = false;
  let dbReadError: string | null = null;
  try {
    dbFileExists = fs.existsSync(dbPath);
    if (dbFileExists) {
      const stat = fs.statSync(dbPath);
      dbFileSize = stat.size;
      dbFileMtime = stat.mtime.toISOString();
    }
  } catch (err) {
    dbReadError = err instanceof Error ? err.message : 'Stat impossible';
  }
  const usersCount = Array.isArray(db.users) ? db.users.length : 0;
  const serverDbOk = dbFileExists && !dbReadError && persistence.healthy && !persistence.writeProtected;
  const serverDbCard: Rule28CardSnapshot = {
    id: 'server_db',
    label: 'Base serveur',
    status: serverDbOk ? 'OK' : 'ECHEC',
    headline: serverDbOk
      ? `${usersCount} comptes · ${Math.max(1, Math.round(dbFileSize / 1024))} Ko`
      : persistence.writeProtected
        ? 'Base protégée en écriture'
        : dbReadError || persistence.lastError || 'Base serveur inaccessible',
    detail: `Chemin : ${dbPath} · dernière écriture : ${persistence.lastSavedAt || dbFileMtime || 'inconnue'}${
      persistence.lastError ? ` · erreur : ${persistence.lastError}` : ''
    }`,
    source: 'getDatabasePersistenceHealth() + stat data/nayopro-db.json',
    checkedAt,
  };

  // 4. Storage
  const storageCard: Rule28CardSnapshot = {
    id: 'storage',
    label: 'Storage',
    status: storageProbe.status,
    headline: storageProbe.headline,
    detail: storageProbe.detail,
    source: 'Sonde REST Firebase Storage (serveur)',
    checkedAt,
  };

  // 5. Publications (TV, Communauté, groupes) — réutilise liveAdsSummary de Règle 27
  const communityServerPostsCount = Array.isArray(db.espacePosts) ? db.espacePosts.length : 0;
  const tvSummary = r27.liveAdsSummary;
  const publicationsCard: Rule28CardSnapshot = {
    id: 'publications',
    label: 'Publications (TV, Communauté, groupes)',
    status: tvSummary.activeTvVideoAdsCount > 0 ? 'OK' : 'INCONNU',
    headline: `TV : ${tvSummary.activeTvVideoAdsCount}/${tvSummary.totalBillboardAds} vidéo(s) active(s) · Communauté serveur : ${communityServerPostsCount}`,
    detail: `IDs TV : ${tvSummary.ads.map((a) => `${a.id} (${a.status})`).join(', ') || 'aucune'} · Expirées : ${tvSummary.expiredCount} · En pause : ${tvSummary.pausedCount}. Groupes et publications Communauté Firestore : non lisibles sans session Boss côté serveur.`,
    source: 'liveAdsSummary (Règle 27) + db.espacePosts (serveur)',
    checkedAt,
  };

  // 6. Fichiers
  const fileMetaCount = Array.isArray(db.fileMetadata) ? db.fileMetadata.length : 0;
  const fileTrashCount = Array.isArray(db.fileTrash) ? db.fileTrash.length : 0;
  const mediaDirInfo = countFilesInDirSafe(path.join(DATA_DIR, 'media'));
  const privateDirInfo = countFilesInDirSafe(path.join(DATA_DIR, 'private_files'));
  const filesHasError = Boolean(mediaDirInfo.error || privateDirInfo.error);
  const filesCard: Rule28CardSnapshot = {
    id: 'files',
    label: 'Fichiers',
    status: filesHasError ? 'ECHEC' : 'OK',
    headline: `${fileMetaCount} métadonnée(s) · corbeille R22 : ${fileTrashCount}`,
    detail: `data/media : ${mediaDirInfo.exists ? `${mediaDirInfo.count} entrée(s)` : 'absent'}${
      mediaDirInfo.error ? ` (${mediaDirInfo.error})` : ''
    } · data/private_files : ${privateDirInfo.exists ? `${privateDirInfo.count} entrée(s)` : 'absent'}${
      privateDirInfo.error ? ` (${privateDirInfo.error})` : ''
    }.`,
    source: 'db.fileMetadata, db.fileTrash & fs.readdirSync data/',
    checkedAt,
  };

  // 7. Sauvegardes — réutilise strictement r27 (zéro duplication)
  const intactItems = r27.items.filter((i) => i.integrityOk);
  const failedItems = r27.items
    .filter((i) => !i.integrityOk)
    .map((i) => ({
      filename: i.filename,
      createdAt: i.createdAt,
      reason: i.integrityNote,
    }));
  const latestIntact = intactItems[0] || null;
  const backupStatus: Rule28Status =
    failedItems.length > 0 || r27.diagnostics.readError
      ? 'ECHEC'
      : latestIntact
        ? 'OK'
        : 'INCONNU';

  const backupsCard: Rule28CardSnapshot = {
    id: 'backups',
    label: 'Sauvegardes',
    status: backupStatus,
    headline: latestIntact
      ? `Coffre serveur : ${r27.summary.integrityOkCount}/${r27.summary.totalVaultBackups} intactes`
      : r27.diagnostics.readError
        ? 'Erreur lecture coffre serveur'
        : 'Coffre serveur vide sur cet environnement (0)',
    detail: `Dernière réussie serveur : ${
      latestIntact ? `${latestIntact.filename} (${latestIntact.createdAt})` : 'aucune dans ce dossier'
    } · Chemin : ${r27.diagnostics.resolvedBackupsDir}${
      r27.diagnostics.fallbackUsed ? ' (fallback)' : ''
    }. Firestore (sauvegardes_admin) : inconnu sans session Boss côté serveur.`,
    source: 'buildRule27InventoryReport() (Règle 27 réutilisé)',
    checkedAt,
  };

  // 8. Version déployée
  const buildInfo = readBuildVersionInfo();
  const registryInfo = readVersionRegistryInfo();
  const nodeEnv = process.env.NODE_ENV || 'development';
  const kService = process.env.K_SERVICE?.trim() || null;
  const kRevision = process.env.K_REVISION?.trim() || null;
  const envLabel = detectEnvironmentLabel(kService, r27.diagnostics.isServerlessRuntime, nodeEnv);
  const versionCard: Rule28CardSnapshot = {
    id: 'version',
    label: 'Version déployée',
    status: buildInfo.buildId === 'inconnu' ? 'INCONNU' : 'OK',
    headline: `${envLabel} · ${buildInfo.buildId}`,
    detail: `Build : ${buildInfo.buildId}${buildInfo.buildTime ? ` (${buildInfo.buildTime})` : ''}${
      kRevision ? ` · révision : ${kRevision}` : ''
    } · registre stable : ${registryInfo.currentStableVersionId || 'inconnu'} · dernière : ${
      registryInfo.latestVersionId || 'inconnu'
    }.`,
    source: `${buildInfo.source} + VERSION_REGISTRY.json + env`,
    checkedAt,
  };

  // 9. Erreurs récentes (zéro invention)
  const runtimeErrors = getRecentServerRuntimeErrors();
  const dbPersistenceError = persistence.lastError
    ? { atIso: persistence.lastErrorAt, message: persistence.lastError }
    : null;
  const totalErrors = runtimeErrors.length + (dbPersistenceError ? 1 : 0) + failedItems.length;
  const errorsCard: Rule28CardSnapshot = {
    id: 'errors',
    label: 'Erreurs récentes',
    status: totalErrors > 0 ? 'ECHEC' : 'OK',
    headline: totalErrors === 0 ? 'Aucune erreur enregistrée' : `${totalErrors} erreur(s) réelle(s) détectée(s)`,
    detail:
      totalErrors === 0
        ? '0 erreur runtime serveur depuis le démarrage, 0 erreur persistance base, 0 échec intégrité sauvegarde.'
        : `Runtime : ${runtimeErrors.length} · Persistance base : ${dbPersistenceError ? 1 : 0} · Sauvegardes en échec : ${failedItems.length}.`,
    source: 'Journal mémoire runtime serveur + getDatabasePersistenceHealth() + Règle 27',
    checkedAt,
  };

  return {
    ok: true,
    checkedAtIso: checkedAt,
    cards: [
      firebaseAuthCard,
      firestoreCard,
      serverDbCard,
      storageCard,
      publicationsCard,
      filesCard,
      backupsCard,
      versionCard,
      errorsCard,
    ],
    backupsDetail: {
      vaultDir: r27.diagnostics.resolvedBackupsDir,
      fallbackUsed: r27.diagnostics.fallbackUsed,
      kService: r27.diagnostics.kService,
      kRevision: r27.diagnostics.kRevision,
      isServerlessRuntime: r27.diagnostics.isServerlessRuntime,
      readError: r27.diagnostics.readError,
      totalVaultBackups: r27.summary.totalVaultBackups,
      integrityOkCount: r27.summary.integrityOkCount,
      integrityFailedCount: r27.summary.integrityFailedCount,
      lastServerSuccess: latestIntact
        ? {
            filename: latestIntact.filename,
            createdAt: latestIntact.createdAt,
            sizeBytes: latestIntact.sizeBytes,
            triggerLabel: latestIntact.triggerLabel,
          }
        : null,
      failedServerBackups: failedItems,
      firestoreNote: 'Inconnu sans session Boss côté serveur (lecture navigateur avec session Google Boss).',
    },
    publicationsDetail: {
      tv: tvSummary,
      communityServerPostsCount,
      communityFirestoreNote:
        'Les publications et groupes Communauté stockés dans Firestore ne sont lus que côté navigateur avec session authentifiée.',
    },
    versionDetail: {
      environmentLabel: envLabel,
      buildId: buildInfo.buildId,
      buildTime: buildInfo.buildTime,
      kService,
      kRevision,
      nodeEnv,
      registryStableVersionId: registryInfo.currentStableVersionId,
      registryLatestVersionId: registryInfo.latestVersionId,
    },
    errorsDetail: {
      runtimeErrors,
      dbPersistenceError,
      backupFailures: failedItems,
    },
  };
}
