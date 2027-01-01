// VERROU BOSS - NE JAMAIS MODIFIER SANS ORDRE DU BOSS - Voir ADMIN_LOCK.md - Ne jamais perdre fichiers, clients, vues, visites, panneaux, TV.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Express } from 'express';
import { BOSS_EMAIL, BOSS_UID, isBossEmail, isSamePhoneNumber } from '../shared/boss.ts';
import {
  RULE23_ALLOWED_NAMED_DATABASE_ID,
  RULE23_ALLOWED_PROJECT_ID,
  isForbiddenDefaultDatabaseId,
  isForbiddenFirebaseProjectId,
} from '../shared/databaseProtectionRule23.ts';
import { buildRule28ControlCenterReport } from './controlCenterRule28.ts';
import {
  buildRule27InventoryReport,
  computeRule27BackupDiff,
  runRule27IsolatedRecoverySelfTest,
} from './recoveryRule27.ts';
import { isExpertVerifiedStrict } from '../src/data/kinshasaData.ts';
import { searchAdminGlobalRecords } from '../src/lib/adminGlobalSearch.ts';
import {
  resolvePaymentNumbers,
  resolveSubscriptionConfig,
  sanitizeCategoryPricing,
} from '../src/lib/currencyMath.ts';
import {
  commitR32DocsWithAudit,
  extractFirebaseIdTokenFromRequest,
  extractR32ActorFromRequest,
  resolveAuthoritativeR32Bundle,
} from './r32SettingsFirestore.ts';
import type {
  AccountCategory,
  CountryRestrictionStatus,
  SubscriptionStatus,
  UserRole,
} from '../src/types.ts';
import {
  type AuthenticatedRequest,
  ADMIN_IP_BAN_5_FAILURES,
  BACKUP_RETENTION_MAX,
  BACKUPS_DIR,
  CLIENT_PREVIEW_TTL_MS,
  bossChannelDiagnostics,
  bossWhitelistedIps,
  buildCountryRestrictionPayload,
  clientPreviewSandboxes,
  createPlatformBackup,
  detectCountryHeaderSync,
  getAdminNotificationChannelsConfig,
  getBossDeliveryChannelsConfigured,
  getClientIp,
  getEnvResendApiKey,
  getResendApiKeySource,
  getUserSessionVersion,
  IS_SERVERLESS_RUNTIME,
  auditGhostAccountsReadOnly,
  isBossWhitelistedIp,
  isRequestAuthenticatedBoss,
  isSafeAttachmentDataUrl,
  isSafeRemoteMediaUrl,
  listPlatformBackups,
  markBackupCloudSynced,
  maskSecretLast4,
  normalizeCodeLoginId,
  normalizeRecoveryAnswer,
  planetaryAttackEvents,
  planetaryBlockedIps,
  planetaryShieldState,
  PLANETARY_BAN_24H_MS,
  pruneExpiredPreviewSandboxes,
  prunePlanetarySecurity,
  readVerifiedBackupFile,
  requireAuth,
  requireRole,
  resolveIpGeoLocation,
  resolveSafeBackupPath,
  sanitizeText,
  sendBossEmailDirect,
  signSessionToken,
  syncAuthLookupForUser,
  FirebaseTokenVerifyError,
  verifyAllServerBackupsReal,
  verifyFirebaseIdTokenStrict,
  verifyFirestoreAdminDocExists,
  unblockBossEverywhere,
  whitelistBossIp,
} from './serverContext.ts';
import {
  BACKUP_SCOPE_SPEC,
  computeRule15BackupCounts,
  countsMatchExactly,
  findSensitiveKeysDeep,
} from '../src/lib/backupModel.ts';
import { stripSecretsDeep } from '../src/lib/safeBackupUtils.ts';
import {
  computeDiffSinceVersion,
  createCodeRestorePoint,
  executeControlledCodeRollback,
  getCodeVersioningEnvironment,
  readCodeVersionRegistry,
  updateCodeVersionStatus,
  type CodeVersionStatus,
} from './codeVersionManager.ts';
import {
  CLIENT_PREVIEW_USER_ID,
  addAdminLog,
  computeAdminDailySeries,
  computePlatformStats,
  computeSecurityAlerts,
  createIsolatedPreviewState,
  encryptSecretCode,
  generateNextMatricule,
  getDb,
  getDatabasePersistenceHealth,
  getEffectiveFounderEmail,
  getEffectiveFounderPhone,
  getMachineryExpiryAlerts,
  getPartnerExpiryAlerts,
  hashPassword,
  recordAccountActivationLog,
  normalizeCountryRestrictions,
  repairDuplicateMatricules,
  repairMemberPhotos,
  resolveBillboardAds,
  restoreDatabaseFromBackup,
  sanitizeUser,
  sanitizeUserForAdmin,
  saveDatabase,
  syncLinkedClientExpertRecords,
  type DatabaseState,
} from './store.ts';
import {
  buildRule23ServerAuditReport,
  runRule23IsolatedRestoreSelfTest,
} from './databaseProtectionRule23.ts';
import { normalizeKinshasaPhone } from '../src/lib/geo.ts';
import {
  ALLOWED_GHOST_REPAIR_ACTIONS,
  runGhostRepairGo1Go2,
  type GhostRepairActionId,
} from './ghostRepair.ts';
import {
  ALLOWED_GHOST_GO3_ACTIONS,
  runGhostCleanupGo3,
  type GhostGo3ActionId,
} from './ghostRepairGo3.ts';

export function registerAdminRoutes(app: Express): void {
  app.get('/api/admin/boss-verify', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const ip = getClientIp(req);
    whitelistBossIp(ip);
    res.json({
      ok: true,
      isBoss: true,
      uid: BOSS_UID,
      email: BOSS_EMAIL,
      scope: 'GLOBAL',
      whitelisted: true,
      country: detectCountryHeaderSync(req),
      ip,
      verifiedAt: new Date().toISOString(),
    });
  });

  app.get('/api/admin/planetary-security', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const now = Date.now();
    const ip = getClientIp(req);
    whitelistBossIp(ip);
    prunePlanetarySecurity(now);
    const blockedIps = Array.from(planetaryBlockedIps.entries())
      .filter(([entryIp, rec]) => rec.blockedUntil > now && !isBossWhitelistedIp(entryIp))
      .map(([entryIp, rec]) => ({ ip: entryIp, ...rec }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
    const recentAttacks = [...planetaryAttackEvents].reverse().slice(0, 100);
    const countriesSeen = Array.from(new Set(planetaryAttackEvents.map((e) => e.country)));
    res.json({
      ok: true,
      bossGlobalAccess: true,
      bossWhitelisted: true,
      whitelistedIpsCount: bossWhitelistedIps.size,
      bossCountry: detectCountryHeaderSync(req),
      globalShieldActive: planetaryShieldState.globalShieldUntil > now,
      globalShieldUntil: planetaryShieldState.globalShieldUntil > now ? planetaryShieldState.globalShieldUntil : null,
      blockedIpsCount: blockedIps.length,
      blockedIps,
      countriesSeen,
      recentAttacks,
    });
  });

  app.post('/api/admin/planetary-security/unblock', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const targetIp = sanitizeText(req.body?.ip, 80);
    const db = getDb();
    if (targetIp) {
      planetaryBlockedIps.delete(targetIp);
      if (db.adminIpSecurity && db.adminIpSecurity[targetIp]) {
        delete db.adminIpSecurity[targetIp];
      }
      saveDatabase(db);
    } else {
      unblockBossEverywhere({ ip: getClientIp(req), dbState: db });
    }
    res.json({ ok: true, unblockedIp: targetIp || getClientIp(req) });
  });

  // =========================================================================
  // RÈGLE 15 — SAUVEGARDES VÉRIFIÉES & RESTAURATION CONTRÔLÉE — ADMIN ONLY
  // =========================================================================
  app.get('/api/admin/backups/list', requireAuth, requireRole('ADMIN'), (_req, res) => {
    try {
      const backups = listPlatformBackups();
      const currentCounts = computeRule15BackupCounts(getDb() as unknown as Record<string, unknown>);
      res.json({
        ok: true,
        backupDirName: path.basename(BACKUPS_DIR),
        scheduleLabel: 'Automatique (inscription, paiement, historique + 03h00 Kinshasa) & manuelle',
        retentionMax: BACKUP_RETENTION_MAX,
        storageEphemeralWarning:
          'Le stockage disque du serveur applicatif peut être réinitialisé lors d’un redémarrage ou d’une republication. La réplication Cloud Firestore (sauvegardes_admin) assure une conservation permanente qui survit aux republications.',
        currentCounts,
        scope: BACKUP_SCOPE_SPEC,
        backups,
      });
    } catch (err) {
      console.error('backups/list error:', err);
      res.status(500).json({ error: 'Impossible de lire les sauvegardes.' });
    }
  });

  app.post('/api/admin/backups/create', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    try {
      const requestedReason = sanitizeText(req.body?.reason, 40).toUpperCase();
      const allowedReasons = new Set([
        'MANUEL_ADMIN',
        'AVANT_SYNC_FIREBASE',
        'MANUEL_R20_COMPLET',
        'AUTO_CONNEXION_ADMIN_24H',
      ]);
      const reason = allowedReasons.has(requestedReason) ? requestedReason : 'MANUEL_ADMIN';
      const created = createPlatformBackup(reason);
      const { sanitizedPayload, ...recordOnly } = created;
      if (!recordOnly.verified || recordOnly.status !== 'reussie') {
        res.status(500).json({
          ok: false,
          backup: recordOnly,
          error: recordOnly.failureReason || 'La sauvegarde n’a pas pu être vérifiée après écriture.',
        });
        return;
      }
      const logTitle =
        reason === 'AVANT_SYNC_FIREBASE'
          ? 'Sauvegarde préalable avant synchro Firebase'
          : reason === 'MANUEL_R20_COMPLET'
            ? 'Sauvegarde manuelle datée complète (Règle 20)'
            : reason === 'AUTO_CONNEXION_ADMIN_24H'
              ? 'Sauvegarde automatique connexion Admin (> 24 h · Règle 20)'
              : 'Sauvegarde manuelle vérifiée';
      addAdminLog(
        logTitle,
        `${recordOnly.filename} (${Math.round(recordOnly.sizeBytes / 1024)} Ko · ${recordOnly.counts.membres} membres · ${recordOnly.counts.publicites} pubs · ${recordOnly.counts.paiements} paiements · ${recordOnly.counts.historiques} historiques)`,
        'Boss NAYO PRO',
        getClientIp(req)
      );
      saveDatabase();
      res.json({
        ok: true,
        ...recordOnly,
        backup: recordOnly,
        sanitizedPayload,
      });
    } catch (err) {
      console.error('backups/create error:', err);
      res.status(500).json({ ok: false, error: 'Impossible de créer la sauvegarde.' });
    }
  });

  app.post('/api/admin/backups/verify-all', requireAuth, requireRole('ADMIN'), (_req, res) => {
    try {
      const result = verifyAllServerBackupsReal();
      res.json({
        ok: true,
        isServerlessRuntime: IS_SERVERLESS_RUNTIME,
        backupDirName: path.basename(BACKUPS_DIR),
        ...result,
      });
    } catch (err) {
      console.error('backups/verify-all error:', err);
      res.status(500).json({ ok: false, error: 'Impossible de revérifier les sauvegardes serveur.' });
    }
  });

  app.post('/api/admin/backups/:filename/mark-cloud-synced', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const filename = String(req.params.filename || '');
    const cloudDocId = sanitizeText(req.body?.cloudDocId, 128);
    const cloudVerifiedAt = sanitizeText(req.body?.cloudVerifiedAt, 64) || new Date().toISOString();
    if (!cloudDocId) {
      res.status(400).json({ error: 'Identifiant document Firestore requis.' });
      return;
    }
    const updated = markBackupCloudSynced(filename, cloudDocId, cloudVerifiedAt);
    res.json({ ok: true, backup: updated });
  });

  app.get('/api/admin/backups/:filename/preview', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const filename = String(req.params.filename || '');
    const loaded = readVerifiedBackupFile(filename);
    if (!loaded.ok || !loaded.record) {
      res.status(404).json({ error: loaded.error || 'Sauvegarde introuvable.' });
      return;
    }
    const currentCounts = computeRule15BackupCounts(getDb() as unknown as Record<string, unknown>);
    const rule27Diff = computeRule27BackupDiff(
      getDb() as unknown as Record<string, unknown>,
      loaded.sanitizedPayload || {},
      loaded.record.createdAt
    );
    res.json({
      ok: true,
      preview: {
        backupId: loaded.record.id,
        filename: loaded.record.filename,
        createdAt: loaded.record.createdAt,
        type: loaded.record.type,
        triggerLabel: loaded.record.triggerLabel,
        status: loaded.record.status,
        storageLayer: loaded.record.storageLayer,
        sizeBytes: loaded.record.sizeBytes,
        verified: loaded.record.verified,
        sha256: loaded.record.sha256,
        integrityVerified: loaded.record.verified,
        currentCounts,
        backupCounts: loaded.record.counts,
        willCreatePreRestoreBackup: true,
        rule27Diff,
      },
    });
  });

  app.get('/api/admin/backups/:filename/payload', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const filename = String(req.params.filename || '');
    const loaded = readVerifiedBackupFile(filename);
    if (!loaded.ok || !loaded.record || !loaded.sanitizedPayload) {
      res.status(404).json({ error: loaded.error || 'Sauvegarde introuvable.' });
      return;
    }
    res.setHeader('Cache-Control', 'no-store');
    res.json({
      ok: true,
      backup: loaded.record,
      sanitizedPayload: loaded.sanitizedPayload,
    });
  });

  app.get('/api/admin/backups/:filename/download', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const filename = String(req.params.filename || '');
    const loaded = readVerifiedBackupFile(filename);
    if (!loaded.ok || !loaded.record || !loaded.sanitizedPayload) {
      res.status(404).json({ error: loaded.error || 'Sauvegarde introuvable.' });
      return;
    }
    const safeDownloadName = path.basename(loaded.record.filename);
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeDownloadName}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(JSON.stringify(loaded.sanitizedPayload, null, 2));
  });

  app.post('/api/admin/backups/:filename/restore', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    if (req.body?.confirmRestore !== true) {
      res.status(400).json({
        error: 'Confirmation explicite requise (confirmRestore: true) après aperçu avant toute restauration.',
      });
      return;
    }
    const filename = String(req.params.filename || '');
    const loaded = readVerifiedBackupFile(filename);
    if (!loaded.ok || !loaded.record || !loaded.sanitizedPayload) {
      res.status(404).json({ error: loaded.error || 'Sauvegarde introuvable.' });
      return;
    }
    const candidate = { ...loaded.sanitizedPayload } as Partial<DatabaseState> & { _backupMeta?: unknown };
    if (!Array.isArray(candidate.users)) {
      res.status(400).json({ error: 'Fichier de sauvegarde invalide (membres absents).' });
      return;
    }
    try {
      const rule27Diff = computeRule27BackupDiff(
        getDb() as unknown as Record<string, unknown>,
        candidate as unknown as Record<string, unknown>,
        loaded.record.createdAt
      );
      if (rule27Diff.hasNewerData && req.body?.confirmOverwriteNewerData !== true) {
        res.status(409).json({
          error: `Règle 27 : ${rule27Diff.newerRecordsTotal} donnée(s) plus récente(s) que cette sauvegarde ont été détectées. Confirmez explicitement leur écrasement (confirmOverwriteNewerData: true) — un snapshot de sécurité PRE_RESTORE sera créé automatiquement.`,
          code: 'RULE27_NEWER_DATA_DETECTED',
          rule27Diff,
        });
        return;
      }

      const beforeCounts = computeRule15BackupCounts(getDb() as unknown as Record<string, unknown>);
      const preRestore = createPlatformBackup('PRE_RESTORE');
      if (!preRestore.verified || preRestore.status !== 'reussie') {
        res.status(500).json({
          error: `Restauration annulée : la sauvegarde de sécurité préalable a échoué (${preRestore.failureReason || 'vérification impossible'}).`,
        });
        return;
      }

      delete candidate._backupMeta;
      const expectedAfter = computeRule15BackupCounts(candidate as unknown as Record<string, unknown>);
      restoreDatabaseFromBackup(candidate);
      const afterCounts = computeRule15BackupCounts(getDb() as unknown as Record<string, unknown>);
      const matchCheck = countsMatchExactly(expectedAfter, afterCounts);

      addAdminLog(
        'Restauration contrôlée effectuée',
        `Restauré depuis ${loaded.record.filename} (sécurité préalable : ${preRestore.filename} · données récentes détectées : ${rule27Diff.newerRecordsTotal})`,
        'Boss NAYO PRO',
        getClientIp(req)
      );
      saveDatabase();

      const { sanitizedPayload: _omitPre, ...preRecordOnly } = preRestore;
      res.json({
        ok: true,
        restoredFrom: loaded.record.filename,
        preRestoreBackup: preRecordOnly,
        rollbackTargetFilename: preRecordOnly.filename,
        canRollback: true,
        rule27Diff,
        beforeCounts,
        afterCounts,
        verified: matchCheck.ok,
        verificationNotes: matchCheck.diffs,
        restoredAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('backups/restore error:', err);
      res.status(500).json({ error: 'Erreur lors de la restauration de la sauvegarde.' });
    }
  });

  app.post('/api/admin/backups/restore-cloud', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    if (req.body?.confirmRestore !== true) {
      res.status(400).json({
        error: 'Confirmation explicite requise (confirmRestore: true) après aperçu avant toute restauration.',
      });
      return;
    }
    const sourceLabel = sanitizeText(req.body?.sourceLabel || req.body?.backupId, 140) || 'Firestore Cloud';
    const rawPayload = req.body?.payload;
    if (!rawPayload || typeof rawPayload !== 'object' || Array.isArray(rawPayload)) {
      res.status(400).json({ error: 'Données de sauvegarde Cloud invalides.' });
      return;
    }
    const cleanPayload = stripSecretsDeep(rawPayload as Record<string, unknown>);
    const sensitiveFound = findSensitiveKeysDeep(cleanPayload);
    if (sensitiveFound.length > 0 || !Array.isArray(cleanPayload.users)) {
      res.status(400).json({ error: 'Sauvegarde Cloud incomplète ou non conforme.' });
      return;
    }

    try {
      const metaRaw = (rawPayload as Record<string, unknown>)._backupMeta as Record<string, unknown> | undefined;
      const cloudCreatedAt = String(metaRaw?.createdAt || req.body?.backupCreatedAt || '');
      const rule27Diff = computeRule27BackupDiff(
        getDb() as unknown as Record<string, unknown>,
        cleanPayload,
        cloudCreatedAt
      );
      if (rule27Diff.hasNewerData && req.body?.confirmOverwriteNewerData !== true) {
        res.status(409).json({
          error: `Règle 27 : ${rule27Diff.newerRecordsTotal} donnée(s) plus récente(s) que cette sauvegarde Cloud ont été détectées. Confirmez explicitement leur écrasement (confirmOverwriteNewerData: true).`,
          code: 'RULE27_NEWER_DATA_DETECTED',
          rule27Diff,
        });
        return;
      }

      const beforeCounts = computeRule15BackupCounts(getDb() as unknown as Record<string, unknown>);
      const preRestore = createPlatformBackup('PRE_RESTORE');
      if (!preRestore.verified || preRestore.status !== 'reussie') {
        res.status(500).json({
          error: `Restauration annulée : la sauvegarde de sécurité préalable a échoué (${preRestore.failureReason || 'vérification impossible'}).`,
        });
        return;
      }

      const candidate = { ...cleanPayload } as Partial<DatabaseState> & { _backupMeta?: unknown };
      delete candidate._backupMeta;
      const expectedAfter = computeRule15BackupCounts(candidate as unknown as Record<string, unknown>);
      restoreDatabaseFromBackup(candidate);
      const afterCounts = computeRule15BackupCounts(getDb() as unknown as Record<string, unknown>);
      const matchCheck = countsMatchExactly(expectedAfter, afterCounts);

      addAdminLog(
        'Restauration contrôlée depuis Firestore',
        `Restauré depuis ${sourceLabel} (sécurité préalable : ${preRestore.filename} · données récentes détectées : ${rule27Diff.newerRecordsTotal})`,
        'Boss NAYO PRO',
        getClientIp(req)
      );
      saveDatabase();

      const { sanitizedPayload: _omitPre, ...preRecordOnly } = preRestore;
      res.json({
        ok: true,
        restoredFrom: sourceLabel,
        preRestoreBackup: preRecordOnly,
        rollbackTargetFilename: preRecordOnly.filename,
        canRollback: true,
        rule27Diff,
        beforeCounts,
        afterCounts,
        verified: matchCheck.ok,
        verificationNotes: matchCheck.diffs,
        restoredAt: new Date().toISOString(),
      });
    } catch (err) {
      console.error('backups/restore-cloud error:', err);
      res.status(500).json({ error: 'Erreur lors de la restauration depuis Firestore.' });
    }
  });

  // Inventaire réel des fichiers médias hébergés (Cloudinary API si configurée + vérification HEAD SSRF-allowlisted des URLs Firestore/serveur)
  app.post('/api/admin/backups/inventory-media', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
    try {
      interface MediaInventoryServerItem {
        fullPath: string;
        name: string;
        folderRoot: string;
        bucket: string;
        provider: 'Cloudinary' | 'Firebase Storage' | 'Média hérité non géré';
        sourceUrl: string;
        sizeBytes: number;
        contentType: string;
        timeCreated: string;
        updated: string;
        md5Hash: string;
        isPrivateAdminFolder: boolean;
        verifiedHttpStatus: number;
      }

      const rawCandidates = Array.isArray(req.body?.candidateUrls) ? req.body.candidateUrls : [];
      const candidateUrls = new Set<string>();
      for (const u of rawCandidates.slice(0, 400)) {
        if (typeof u === 'string' && u.trim()) candidateUrls.add(u.trim());
      }

      // Collecter aussi les URLs hébergées dans la base serveur locale
      const collectFromObj = (val: unknown, depth = 0): void => {
        if (depth > 10 || !val) return;
        if (typeof val === 'string') {
          const trimmed = val.trim();
          if (
            /^https:\/\/(res\.cloudinary\.com|firebasestorage\.googleapis\.com|storage\.googleapis\.com)/i.test(
              trimmed
            ) ||
            trimmed.includes('/storage/v1/object/public/')
          ) {
            candidateUrls.add(trimmed);
          }
          return;
        }
        if (Array.isArray(val)) {
          for (const item of val) collectFromObj(item, depth + 1);
          return;
        }
        if (typeof val === 'object') {
          for (const v of Object.values(val as Record<string, unknown>)) {
            collectFromObj(v, depth + 1);
          }
        }
      };
      collectFromObj(getDb());

      const parseHostedMediaUrl = (
        rawUrl: string
      ): {
        canonicalUrl: string;
        provider: 'Cloudinary' | 'Firebase Storage' | 'Média hérité non géré';
        bucket: string;
        fullPath: string;
        folderRoot: string;
        name: string;
      } | null => {
        try {
          const parsed = new URL(rawUrl.trim());
          if (parsed.protocol !== 'https:') return null;
          const host = parsed.hostname.toLowerCase();
          if (host === 'res.cloudinary.com') {
            const match = parsed.pathname.match(/^\/([^/]+)\/(image|video|raw)\/upload\/(?:v\d+\/)?(.+)$/i);
            if (!match) return null;
            const cloudName = match[1];
            const fullPath = decodeURIComponent(match[3]).replace(/^\/+/, '');
            const parts = fullPath.split('/').filter(Boolean);
            const folderRoot = parts.length > 1 ? parts[0] : 'cloudinary';
            const name = parts[parts.length - 1] || fullPath;
            return {
              canonicalUrl: `${parsed.origin}${parsed.pathname}`,
              provider: 'Cloudinary',
              bucket: `cloudinary:${cloudName}`,
              fullPath,
              folderRoot,
              name,
            };
          }
          if (host === 'firebasestorage.googleapis.com') {
            const match = parsed.pathname.match(/^\/v0\/b\/([^/]+)\/o\/(.+)$/i);
            if (!match) return null;
            const bucket = decodeURIComponent(match[1]);
            const fullPath = decodeURIComponent(match[2]).replace(/^\/+/, '');
            const parts = fullPath.split('/').filter(Boolean);
            return {
              canonicalUrl: rawUrl.trim(),
              provider: 'Firebase Storage',
              bucket,
              fullPath,
              folderRoot: parts.length > 1 ? parts[0] : 'root',
              name: parts[parts.length - 1] || fullPath,
            };
          }
          if (parsed.pathname.includes('/storage/v1/object/public/')) {
            const after = parsed.pathname.split('/storage/v1/object/public/')[1] || '';
            const fullPath = decodeURIComponent(after).replace(/^\/+/, '');
            const parts = fullPath.split('/').filter(Boolean);
            return {
              canonicalUrl: `${parsed.origin}${parsed.pathname}`,
              provider: 'Média hérité non géré',
              bucket: host,
              fullPath,
              folderRoot: parts.length > 1 ? parts[0] : 'archive',
              name: parts[parts.length - 1] || fullPath,
            };
          }
          return null;
        } catch {
          return null;
        }
      };

      const itemsByKey = new Map<string, MediaInventoryServerItem>();
      const notes: string[] = [];

      // 1. Si Cloudinary Admin API est configurée côté serveur, lister TOUS les fichiers du compte Cloudinary
      const resolveCloudinaryCreds = (): { cloudName: string; apiKey: string; apiSecret: string } | null => {
        let cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
        let apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
        let apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();
        const rawUrl = (process.env.CLOUDINARY_URL || '').trim();
        if (rawUrl && (!cloudName || !apiKey || !apiSecret)) {
          try {
            const u = new URL(rawUrl);
            if (u.protocol === 'cloudinary:') {
              apiKey = apiKey || decodeURIComponent(u.username || '').trim();
              apiSecret = apiSecret || decodeURIComponent(u.password || '').trim();
              cloudName = cloudName || (u.hostname || '').trim();
            }
          } catch {
            // ignore
          }
        }
        if (!cloudName || !apiKey || !apiSecret) return null;
        if (/^(TON_API_KEY|YOUR_API_KEY|API_KEY)$/i.test(apiKey)) return null;
        return { cloudName, apiKey, apiSecret };
      };

      const cldCreds = resolveCloudinaryCreds();
      let cloudinaryApiUsed = false;
      if (cldCreds) {
        const basicAuth = Buffer.from(`${cldCreds.apiKey}:${cldCreds.apiSecret}`).toString('base64');
        for (const rType of ['video', 'image', 'raw'] as const) {
          try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 6000);
            const resp = await fetch(
              `https://api.cloudinary.com/v1_1/${encodeURIComponent(cldCreds.cloudName)}/resources/${rType}?max_results=500`,
              {
                headers: { Authorization: `Basic ${basicAuth}` },
                signal: controller.signal,
              }
            );
            clearTimeout(timer);
            if (!resp.ok) continue;
            cloudinaryApiUsed = true;
            const json = (await resp.json()) as {
              resources?: Array<{
                public_id?: string;
                format?: string;
                resource_type?: string;
                bytes?: number;
                created_at?: string;
                secure_url?: string;
                etag?: string;
              }>;
            };
            for (const r of json.resources || []) {
              const pubId = String(r.public_id || '').trim();
              if (!pubId) continue;
              const ext = r.format ? `.${r.format}` : '';
              const fullPath = pubId.endsWith(ext) ? pubId : `${pubId}${ext}`;
              const parts = fullPath.split('/').filter(Boolean);
              const folderRoot = parts.length > 1 ? parts[0] : 'cloudinary';
              const name = parts[parts.length - 1] || fullPath;
              const secureUrl = String(r.secure_url || '');
              const key = `cloudinary:${fullPath.toLowerCase()}`;
              itemsByKey.set(key, {
                fullPath,
                name,
                folderRoot,
                bucket: `cloudinary:${cldCreds.cloudName}`,
                provider: 'Cloudinary',
                sourceUrl: secureUrl,
                sizeBytes: Number(r.bytes || 0),
                contentType:
                  rType === 'video'
                    ? `video/${r.format || 'mp4'}`
                    : rType === 'image'
                    ? `image/${r.format || 'jpeg'}`
                    : 'application/octet-stream',
                timeCreated: String(r.created_at || ''),
                updated: String(r.created_at || ''),
                md5Hash: String(r.etag || ''),
                isPrivateAdminFolder: folderRoot === 'admin_private',
                verifiedHttpStatus: 200,
              });
            }
          } catch {
            // fallback vers vérification HEAD des URLs découvertes
          }
        }
      } else {
        notes.push(
          'Inventaire Cloudinary effectué par vérification HTTP HEAD réelle des médias référencés dans Firestore et la base serveur (clés Admin API Cloudinary non présentes sur cet environnement).'
        );
      }

      // 2. Vérifier par HTTP HEAD réel (SSRF-allowlisted) chaque URL média découverte non encore inventoriée
      const dedupedCandidates = new Map<string, ReturnType<typeof parseHostedMediaUrl>>();
      for (const rawUrl of candidateUrls) {
        const parsed = parseHostedMediaUrl(rawUrl);
        if (!parsed) continue;
        const key = `${parsed.provider.toLowerCase()}:${parsed.fullPath.toLowerCase()}`;
        if (!itemsByKey.has(key) && !dedupedCandidates.has(key)) {
          dedupedCandidates.set(key, parsed);
        }
      }

      const entries = Array.from(dedupedCandidates.entries()).slice(0, 120);
      await Promise.all(
        entries.map(async ([key, parsed]) => {
          if (!parsed) return;
          if (parsed.provider === 'Média hérité non géré') {
            itemsByKey.set(key, {
              fullPath: parsed.fullPath,
              name: parsed.name,
              folderRoot: parsed.folderRoot,
              bucket: parsed.bucket,
              provider: 'Média hérité non géré',
              sourceUrl: parsed.canonicalUrl,
              sizeBytes: 0,
              contentType: /\.(mp4|mov|webm)$/i.test(parsed.name)
                ? 'video/mp4'
                : /\.(jpg|jpeg|png|webp|gif)$/i.test(parsed.name)
                ? 'image/jpeg'
                : 'application/octet-stream',
              timeCreated: '',
              updated: '',
              md5Hash: '',
              isPrivateAdminFolder: false,
              verifiedHttpStatus: 0,
            });
            return;
          }
          try {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 5000);
            const headResp = await fetch(parsed.canonicalUrl, {
              method: 'HEAD',
              redirect: 'follow',
              signal: controller.signal,
            });
            clearTimeout(timer);
            const sizeBytes = Number(headResp.headers.get('content-length') || 0) || 0;
            const contentType =
              headResp.headers.get('content-type') ||
              (/\.(mp4|mov|webm)$/i.test(parsed.name)
                ? 'video/mp4'
                : /\.(jpg|jpeg|png|webp|gif)$/i.test(parsed.name)
                ? 'image/jpeg'
                : 'application/octet-stream');
            const lastMod = headResp.headers.get('last-modified') || '';
            const etag = (headResp.headers.get('etag') || '').replace(/"/g, '');
            const isoDate = lastMod && !Number.isNaN(Date.parse(lastMod)) ? new Date(lastMod).toISOString() : '';

            if (headResp.ok) {
              itemsByKey.set(key, {
                fullPath: parsed.fullPath,
                name: parsed.name,
                folderRoot: parsed.folderRoot,
                bucket: parsed.bucket,
                provider: parsed.provider,
                sourceUrl: parsed.canonicalUrl,
                sizeBytes,
                contentType,
                timeCreated: isoDate,
                updated: isoDate,
                md5Hash: etag,
                isPrivateAdminFolder: parsed.folderRoot === 'admin_private',
                verifiedHttpStatus: headResp.status,
              });
            } else {
              notes.push(`Média inaccessible (${headResp.status}) : ${parsed.fullPath}`);
            }
          } catch {
            notes.push(`Vérification HEAD impossible (délai réseau) : ${parsed.fullPath}`);
          }
        })
      );

      const files = Array.from(itemsByKey.values()).sort((a, b) => a.fullPath.localeCompare(b.fullPath));
      res.json({
        ok: true,
        cloudinaryApiUsed,
        totalFiles: files.length,
        totalBytes: files.reduce((acc, f) => acc + (f.sizeBytes || 0), 0),
        files,
        notes,
      });
    } catch (err) {
      console.error('backups/inventory-media error:', err);
      res.status(500).json({ error: 'Erreur lors de l’inventaire des fichiers médias.' });
    }
  });

  // =========================================================================
  // ALERTES TEMPS RÉEL BOSS + BLOCAGE IP 1 CLIC + QUESTION SECRÈTE 2FA
  // =========================================================================
  app.get('/api/admin/boss-alerts', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    const now = Date.now();
    prunePlanetarySecurity(now);
    const blockedIps = Array.from(planetaryBlockedIps.entries())
      .filter(([, rec]) => rec.blockedUntil > now)
      .map(([ip, rec]) => ({
        ip,
        country: rec.country,
        blockedUntil: rec.blockedUntil,
        strikes: rec.strikes,
        lastReason: rec.lastReason,
      }))
      .sort((a, b) => b.blockedUntil - a.blockedUntil);

    const blockedSet = new Set(blockedIps.map((b) => b.ip));
    const alerts = (db.bossRealtimeAlerts || []).map((a) => ({
      ...a,
      blocked: Boolean(
        a.blocked ||
          blockedSet.has(a.ip) ||
          (db.adminIpSecurity?.[a.ip]?.bannedUntil && db.adminIpSecurity[a.ip].bannedUntil > now)
      ),
    }));

    const emailInfo = getResendApiKeySource(db);
    const emailMask = maskSecretLast4(emailInfo.key);
    const dbHasKey = Boolean(db?.bossSettings?.resendApiKey || db?.bossSettings?.resendApiKeyEnc);
    const envHasKey = Boolean(getEnvResendApiKey());

    res.json({
      ok: true,
      recoveryQuestion: db.boss2faRecoveryQuestion || 'Quel est le nom de votre plateforme mondiale ?',
      recoveryAnswerConfigured: Boolean(db.boss2faRecoveryAnswerHash),
      channels: getBossDeliveryChannelsConfigured(),
      bossEmailSettings: {
        source: emailInfo.source,
        sourceLabel: emailInfo.sourceLabel,
        hasKey: Boolean(emailInfo.key),
        maskedKey: emailMask.masked,
        fromEmail: emailInfo.fromEmail,
        dbConfigured: dbHasKey,
        envConfigured: envHasKey,
        updatedAt: db.bossSettings?.updatedAt || null,
        updatedBy: db.bossSettings?.updatedBy || null,
      },
      alerts,
      blockedIps,
    });
  });

  app.post('/api/admin/boss-alerts/test-channels', requireAuth, requireRole('ADMIN'), async (req, res) => {
    const db = getDb();
    const bossEmail = getEffectiveFounderEmail(db);
    const geo = await resolveIpGeoLocation(req);
    const when = new Date().toLocaleString('fr-FR', { timeZone: 'Africa/Kinshasa' });
    const testHtml = `<div style="font-family:sans-serif;padding:20px;background:#04112B;color:#fff;border-radius:12px;">
      <h2 style="color:#00C2A8;margin-top:0;">TEST DIAGNOSTIC EMAIL BOSS — NAYO PRO</h2>
      <p>Ce message confirme que l'envoi Email Resend fonctionne bien depuis ce serveur.</p>
      <p style="font-size:13px;color:#cbd5e1;"><strong>Date :</strong> ${when} (Kinshasa)<br/><strong>Origine :</strong> ${geo.displayLabel}</p>
    </div>`;

    const emailStatus = await sendBossEmailDirect(bossEmail, '[TEST DIAGNOSTIC] NAYO PRO — Canal Email OK', testHtml);

    const channels = getBossDeliveryChannelsConfigured();
    res.json({
      ok: true,
      results: {
        email: { status: emailStatus, reason: channels.details.email.reason },
      },
      channels,
    });
  });

  app.post('/api/admin/boss-alerts/block-ip', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const bossIp = getClientIp(req);
    const targetIp = sanitizeText(req.body?.ip, 80);
    const alertId = typeof req.body?.alertId === 'string' ? req.body.alertId : '';
    if (!targetIp || targetIp === 'inconnue' || targetIp === 'GLOBAL') {
      res.status(400).json({ error: 'Adresse IP invalide.' });
      return;
    }
    if (targetIp === bossIp) {
      res.status(400).json({ error: 'Protection active : impossible de bloquer votre propre adresse IP actuelle.' });
      return;
    }
    const now = Date.now();
    const blockedUntil = now + PLANETARY_BAN_24H_MS;
    const db = getDb();
    const matchedAlert = alertId ? (db.bossRealtimeAlerts || []).find((a) => a.id === alertId) : undefined;
    const country = matchedAlert?.country || 'GLOBAL';

    planetaryBlockedIps.set(targetIp, {
      blockedUntil,
      strikes: 10,
      country,
      lastReason: 'Bloqué manuellement par le Boss en 1 clic',
      updatedAt: now,
    });
    if (!db.adminIpSecurity || typeof db.adminIpSecurity !== 'object') {
      db.adminIpSecurity = {};
    }
    db.adminIpSecurity[targetIp] = {
      failures: ADMIN_IP_BAN_5_FAILURES,
      lockedUntil: blockedUntil,
      bannedUntil: blockedUntil,
      updatedAt: now,
    };
    if (Array.isArray(db.bossRealtimeAlerts)) {
      for (const a of db.bossRealtimeAlerts) {
        if (a.ip === targetIp || (alertId && a.id === alertId)) {
          a.blocked = true;
        }
      }
    }
    addAdminLog('Blocage IP manuel Boss (1 clic)', `IP ${targetIp} (${country}) bloquée 24h`, 'Boss NAYO PRO', bossIp);
    saveDatabase();
    res.json({ ok: true, ip: targetIp, blockedUntil });
  });

  app.put('/api/admin/2fa-recovery', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const question = sanitizeText(req.body?.question, 200);
    const answerRaw = normalizeRecoveryAnswer(req.body?.answer);
    if (question.length < 8) {
      res.status(400).json({ error: 'La question secrète doit contenir au moins 8 caractères.' });
      return;
    }
    if (answerRaw.length < 3) {
      res.status(400).json({ error: 'La réponse secrète doit contenir au moins 3 caractères.' });
      return;
    }
    const db = getDb();
    db.boss2faRecoveryQuestion = question;
    db.boss2faRecoveryAnswerHash = hashPassword(answerRaw);
    addAdminLog('Question secrète de récupération 2FA mise à jour', 'Boss NAYO PRO', 'Boss NAYO PRO', getClientIp(req));
    saveDatabase();
    res.json({ ok: true, question });
  });

  // =========================================================================
  // RÉGLAGES EMAIL BOSS (BASE DE DONNÉES EN PRIORITÉ 1, ENV EN PRIORITÉ 2)
  // =========================================================================
  app.get('/api/admin/boss-email-settings', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    const info = getResendApiKeySource(db);
    const mask = maskSecretLast4(info.key);
    const dbHasKey = Boolean(db?.bossSettings?.resendApiKey || db?.bossSettings?.resendApiKeyEnc);
    const envHasKey = Boolean(getEnvResendApiKey());

    res.json({
      ok: true,
      source: info.source,
      sourceLabel: info.sourceLabel,
      hasKey: Boolean(info.key),
      maskedKey: mask.masked,
      keyLength: mask.length,
      fromEmail: info.fromEmail,
      dbConfigured: dbHasKey,
      envConfigured: envHasKey,
      updatedAt: db.bossSettings?.updatedAt || null,
      updatedBy: db.bossSettings?.updatedBy || null,
    });
  });

  app.put('/api/admin/boss-email-settings', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const rawKey = typeof req.body?.resendApiKey === 'string' ? req.body.resendApiKey.trim() : '';
    const rawFrom = typeof req.body?.resendFromEmail === 'string' ? req.body.resendFromEmail.trim() : '';

    if (!db.bossSettings) {
      db.bossSettings = {};
    }

    if (rawKey && !rawKey.startsWith('****')) {
      if (rawKey.length < 10) {
        res.status(400).json({ error: 'Clé API Resend invalide (doit faire au moins 10 caractères).' });
        return;
      }
      db.bossSettings.resendApiKey = rawKey;
      db.bossSettings.resendApiKeyEnc = encryptSecretCode(rawKey);
    }

    if (rawFrom) {
      if (!rawFrom.includes('@')) {
        res.status(400).json({ error: 'Adresse Email expéditeur invalide.' });
        return;
      }
      db.bossSettings.resendFromEmail = rawFrom;
    }

    db.bossSettings.updatedAt = new Date().toISOString();
    db.bossSettings.updatedBy = req.authUser?.id ? 'boss' : 'admin';
    saveDatabase(db);

    addAdminLog(
      'Réglages Email Boss mis à jour en base de données',
      `Expéditeur: ${db.bossSettings.resendFromEmail || 'contact@nayopro.pro'}`,
      'Configuration Boss',
      getClientIp(req)
    );

    const info = getResendApiKeySource(db);
    const mask = maskSecretLast4(info.key);
    res.json({
      ok: true,
      message: 'Réglages Email Boss enregistrés dans la base de données avec succès !',
      source: info.source,
      sourceLabel: info.sourceLabel,
      hasKey: Boolean(info.key),
      maskedKey: mask.masked,
      fromEmail: info.fromEmail,
      updatedAt: db.bossSettings.updatedAt,
    });
  });

  app.post('/api/admin/boss-email-settings/test', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const bossEmail = getEffectiveFounderEmail(db);
    const info = getResendApiKeySource(db);
    if (!info.key) {
      res.status(400).json({
        error: 'Aucune clé API Resend n’est configurée (ni en base de données, ni en variable d’environnement).',
      });
      return;
    }

    const geo = await resolveIpGeoLocation(req);
    const when = new Date().toLocaleString('fr-FR', { timeZone: 'Africa/Kinshasa' });
    const testHtml = `<div style="font-family:sans-serif;padding:22px;background:#04112B;color:#fff;border-radius:12px;">
      <h2 style="color:#00C2A8;margin-top:0;">TEST EMAIL BOSS NAYO PRO — RÉGLAGES EN BASE</h2>
      <p>Félicitations Boss ! L'envoi d'emails via Resend fonctionne parfaitement.</p>
      <div style="background:#0A1D42;padding:12px 16px;border-radius:10px;font-size:13px;color:#cbd5e1;margin-bottom:12px;">
        <p style="margin:0 0 4px 0;"><strong>Source de la clé :</strong> ${info.sourceLabel} (${maskSecretLast4(info.key).masked})</p>
        <p style="margin:0 0 4px 0;"><strong>Expéditeur :</strong> ${info.fromEmail}</p>
        <p style="margin:0 0 4px 0;"><strong>Destinataire :</strong> ${bossEmail}</p>
        <p style="margin:0 0 4px 0;"><strong>Date Kinshasa :</strong> ${when}</p>
        <p style="margin:0;"><strong>Origine :</strong> ${geo.displayLabel}</p>
      </div>
      <p style="font-size:12px;color:#94a3b8;margin:0;">NAYO PRO — Plateforme Mondiale des Experts du Congo & de la Diaspora</p>
    </div>`;

    const status = await sendBossEmailDirect(bossEmail, '[TEST CONFIRMATION] NAYO PRO — Réglages Email opérationnels', testHtml);
    if (status === 'sent') {
      res.json({
        ok: true,
        message: `Email test envoyé avec succès à ${bossEmail} !`,
        details: {
          to: bossEmail,
          from: info.fromEmail,
          source: info.sourceLabel,
        },
      });
    } else {
      res.status(502).json({
        error: bossChannelDiagnostics.email.lastReason || 'Échec de l’envoi de l’email test via Resend.',
      });
    }
  });

  app.get('/api/admin/country-restrictions', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    res.json({
      ok: true,
      ...buildCountryRestrictionPayload(db.countryRestrictions),
    });
  });

  app.put('/api/admin/country-restrictions', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const ip = getClientIp(req);
    const body = (req.body || {}) as {
      countryCode?: unknown;
      status?: unknown;
      countryStatuses?: unknown;
    };

    const nextMap: Record<string, CountryRestrictionStatus> = normalizeCountryRestrictions(
      db.countryRestrictions
    );

    if (body.countryStatuses && typeof body.countryStatuses === 'object' && !Array.isArray(body.countryStatuses)) {
      const incoming = normalizeCountryRestrictions(body.countryStatuses as Record<string, unknown>);
      db.countryRestrictions = incoming;
    } else if (typeof body.countryCode === 'string' && typeof body.status === 'string') {
      const code = body.countryCode.trim().toUpperCase();
      const status = body.status.trim().toUpperCase();
      if (!/^[A-Z]{2,3}$/.test(code)) {
        res.status(400).json({ error: 'Code pays invalide.' });
        return;
      }
      if (status !== 'AUTHORIZED' && status !== 'VIEW_ONLY' && status !== 'BLOCKED_TOTAL') {
        res.status(400).json({ error: 'Statut invalide (AUTHORIZED | VIEW_ONLY | BLOCKED_TOTAL).' });
        return;
      }
      if (status === 'AUTHORIZED') {
        delete nextMap[code];
      } else {
        nextMap[code] = status;
      }
      db.countryRestrictions = nextMap;
    } else {
      res.status(400).json({ error: 'Paramètres invalides.' });
      return;
    }

    const adminRecord = db.users.find((u) => u.id === req.authUser?.id);
    addAdminLog(
      'COUNTRY_RESTRICTIONS_UPDATED',
      typeof body.countryCode === 'string'
        ? `${body.countryCode.trim().toUpperCase()} -> ${String(body.status).trim().toUpperCase()}`
        : `${Object.keys(db.countryRestrictions || {}).length} pays restreint(s)`,
      adminRecord?.email || BOSS_EMAIL,
      ip
    );
    saveDatabase();

    res.json({
      ok: true,
      updatedBy: BOSS_EMAIL,
      ip,
      ...buildCountryRestrictionPayload(db.countryRestrictions),
    });
  });

  let cachedFsVisitorStats: {
    data: { total: number; dailyLog: Record<string, number> };
    fetchedAt: number;
  } | null = null;
  let cachedFsConfig: { projectId: string; databaseId: string } | null = null;

  function getFirebaseDbConfigForVisitorRead(): { projectId: string; databaseId: string } | null {
    if (cachedFsConfig) return cachedFsConfig;
    try {
      const cfgPath = path.join(process.cwd(), 'firebase-applet-config.json');
      if (!fs.existsSync(cfgPath)) return null;
      const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as {
        projectId?: string;
        firestoreDatabaseId?: string;
      };
      const projectId = String(raw.projectId || '').trim();
      const databaseId = String(raw.firestoreDatabaseId || '').trim();
      if (isForbiddenFirebaseProjectId(projectId) || isForbiddenDefaultDatabaseId(databaseId)) {
        return null;
      }
      cachedFsConfig = { projectId, databaseId };
      return cachedFsConfig;
    } catch {
      return null;
    }
  }

  async function fetchFirestoreVisitorStatsServer(): Promise<{
    total: number;
    dailyLog: Record<string, number>;
  } | null> {
    if (cachedFsVisitorStats && Date.now() - cachedFsVisitorStats.fetchedAt < 5000) {
      return cachedFsVisitorStats.data;
    }
    const cfg = getFirebaseDbConfigForVisitorRead();
    if (!cfg) return null;
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}/databases/${encodeURIComponent(cfg.databaseId)}/documents/system_meta/visitor_stats`;
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const resp = await fetch(url, { signal: controller.signal });
      clearTimeout(timer);
      if (!resp.ok) return cachedFsVisitorStats?.data || null;
      const docJson = (await resp.json()) as {
        fields?: {
          total?: { integerValue?: string; doubleValue?: number };
          dailyLog?: {
            mapValue?: {
              fields?: Record<string, { integerValue?: string; doubleValue?: number }>;
            };
          };
        };
      };
      const dailyLog: Record<string, number> = {};
      const rawFields = docJson?.fields?.dailyLog?.mapValue?.fields || {};
      let computedSum = 0;
      for (const [dateKey, valObj] of Object.entries(rawFields)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
        const n = Math.max(0, Number(valObj?.integerValue ?? valObj?.doubleValue ?? 0) || 0);
        dailyLog[dateKey] = n;
        computedSum += n;
      }
      const totalRaw = Math.max(
        0,
        Number(docJson?.fields?.total?.integerValue ?? docJson?.fields?.total?.doubleValue ?? 0) || 0
      );
      const result = {
        total: Math.max(totalRaw, computedSum),
        dailyLog,
      };
      cachedFsVisitorStats = { data: result, fetchedAt: Date.now() };
      return result;
    } catch {
      return cachedFsVisitorStats?.data || null;
    }
  }

  app.post('/api/admin/users/repair-matricules', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const repairs = repairDuplicateMatricules(db);
    const photoRepairs = repairMemberPhotos(db);
    if (repairs.length > 0 || photoRepairs.repairedCount > 0) {
      addAdminLog(
        'Réparation manuelle matricules & photos',
        `${repairs.length} matricule(s) réparé(s), ${photoRepairs.repairedCount} photo(s) réparée(s).`,
        'Admin',
        getClientIp(req)
      );
      saveDatabase(db);
      for (const r of repairs) {
        const u = db.users.find((x) => x.id === r.userId);
        if (u) {
          void syncAuthLookupForUser(u).catch((err) => {
            console.warn(`[auth_lookup] Échec sync réparation userId=${u.id}:`, err instanceof Error ? err.message : String(err));
          });
        }
      }
    }
    res.json({
      ok: true,
      repairedCount: repairs.length,
      photoRepairedCount: photoRepairs.repairedCount,
      repairs,
      users: (Array.isArray(db.users) ? db.users : []).map(sanitizeUserForAdmin),
    });
  });

  app.get('/api/admin/audit-ghosts', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
    if (!isRequestAuthenticatedBoss(req)) {
      res.status(403).json({ error: 'Accès réservé au Boss Fondateur.' });
      return;
    }
    const rawPageSize = Number(req.query?.pageSize);
    const pageSize = Number.isFinite(rawPageSize) ? Math.min(50, Math.max(1, Math.floor(rawPageSize))) : 50;
    const usersPageToken =
      typeof req.query?.usersPageToken === 'string' ? req.query.usersPageToken.trim().slice(0, 512) : undefined;
    const utilisateursPageToken =
      typeof req.query?.utilisateursPageToken === 'string'
        ? req.query.utilisateursPageToken.trim().slice(0, 512)
        : undefined;

    try {
      const report = await auditGhostAccountsReadOnly({
        pageSize,
        usersPageToken,
        utilisateursPageToken,
      });
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.json(report);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur audit Firestore lecture seule.';
      const status = /absent|manquant|non configuré|autorisation/i.test(msg) ? 503 : 500;
      res.status(status).json({ error: msg });
    }
  });

  app.post('/api/admin/repair-ghosts', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
    if (!isRequestAuthenticatedBoss(req)) {
      res.status(403).json({ error: 'Accès réservé au Boss Fondateur.' });
      return;
    }
    const rawDryRun = req.body?.dryRun;
    const dryRun = rawDryRun === false ? false : true;
    const rawActions = req.body?.actions;
    let actions: GhostRepairActionId[] = [...ALLOWED_GHOST_REPAIR_ACTIONS];
    if (Array.isArray(rawActions)) {
      const invalid = rawActions.find(
        (a) => typeof a !== 'string' || !ALLOWED_GHOST_REPAIR_ACTIONS.includes(a as GhostRepairActionId)
      );
      if (invalid !== undefined || rawActions.length === 0) {
        res.status(400).json({ error: 'Liste d’actions invalide (ACTION_1_JEREMIE_PH, ACTION_2_MAGUY_CL0009 uniquement).' });
        return;
      }
      actions = Array.from(new Set(rawActions as GhostRepairActionId[]));
    } else if (rawActions !== undefined) {
      res.status(400).json({ error: 'Paramètre actions invalide.' });
      return;
    }

    try {
      const report = await runGhostRepairGo1Go2({
        dryRun,
        actions,
        executedBy: req.authUser?.email || 'Boss Fondateur',
      });
      if (!dryRun && report.ok && report.summary.appliedWrites > 0) {
        addAdminLog(
          'Réparation ciblée comptes fantômes (GO 1 + GO 2)',
          `Snapshot ${report.snapshotId} · ${report.summary.appliedWrites} écriture(s) · ${report.summary.skippedOk} déjà OK · ${report.summary.blocked} bloqué(s)`,
          req.authUser?.email || 'Boss Fondateur',
          getClientIp(req)
        );
        saveDatabase();
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.status(report.ok ? 200 : 500).json(report);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur réparation Firestore.';
      const status = /absent|manquant|non configuré|autorisation/i.test(msg) ? 503 : 500;
      res.status(status).json({ error: msg });
    }
  });

  app.post('/api/admin/repair-ghosts/go3', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
    if (!isRequestAuthenticatedBoss(req)) {
      res.status(403).json({ error: 'Accès réservé au Boss Fondateur.' });
      return;
    }
    const rawDryRun = req.body?.dryRun;
    const dryRun = rawDryRun === false ? false : true;
    const confirmGo3Execution = req.body?.confirmGo3Execution === true;
    const rawActions = req.body?.actions;
    let actions: GhostGo3ActionId[] = [...ALLOWED_GHOST_GO3_ACTIONS];
    if (Array.isArray(rawActions)) {
      const invalid = rawActions.find(
        (a) => typeof a !== 'string' || !ALLOWED_GHOST_GO3_ACTIONS.includes(a as GhostGo3ActionId)
      );
      if (invalid !== undefined || rawActions.length === 0) {
        res.status(400).json({ error: 'Liste d’actions GO 3 invalide.' });
        return;
      }
      actions = Array.from(new Set(rawActions as GhostGo3ActionId[]));
    } else if (rawActions !== undefined) {
      res.status(400).json({ error: 'Paramètre actions invalide.' });
      return;
    }

    try {
      const report = await runGhostCleanupGo3({
        dryRun,
        confirmGo3Execution,
        actions,
        executedBy: req.authUser?.email || 'Boss Fondateur',
      });
      if (!dryRun && confirmGo3Execution && report.ok && report.summary.appliedWrites > 0) {
        addAdminLog(
          'Nettoyage ciblé GO 3',
          `Snapshot ${report.snapshotId} · ${report.summary.appliedWrites} opération(s) appliquée(s) · ${report.summary.blocked} bloquée(s)`,
          req.authUser?.email || 'Boss Fondateur',
          getClientIp(req)
        );
        saveDatabase();
      }
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.status(report.ok ? 200 : 500).json(report);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur plan GO 3 Firestore.';
      const status = /absent|manquant|non configuré|autorisation/i.test(msg) ? 503 : 500;
      res.status(status).json({ error: msg });
    }
  });

  app.get('/api/admin/overview', requireAuth, requireRole('ADMIN'), async (_req, res) => {
    try {
      const db = getDb();
      const stats = computePlatformStats();
      const securityAlerts = computeSecurityAlerts();
      const fsVisitorStats = await fetchFirestoreVisitorStatsServer();
      const safeConversations = Array.isArray(db.conversations)
        ? [...db.conversations].sort((a, b) => (Date.parse(b?.lastMessageAt || '') || 0) - (Date.parse(a?.lastMessageAt || '') || 0))
        : [];
      const unifiedVisitorStats =
        fsVisitorStats && (fsVisitorStats.total > 0 || Object.keys(fsVisitorStats.dailyLog).length > 0)
          ? fsVisitorStats
          : db.visitorStats || { total: 0, dailyLog: {} };
      res.json({
        stats,
        dailySeries: computeAdminDailySeries(7),
        securityAlerts,
        providers: Array.isArray(db.providers) ? db.providers : [],
        materials: Array.isArray(db.materials) ? db.materials : [],
        materialOrders: db.materialOrders || [],
        machineryFleet: db.machineryFleet || [],
        machineryRentals: db.machineryRentals || [],
        marketingPosters: db.marketingPosters || [],
        partnerExpiryAlerts: getPartnerExpiryAlerts(db),
        machineryExpiryAlerts: getMachineryExpiryAlerts(db),
        payments: Array.isArray(db.payments) ? db.payments : [],
        paiementsRecus: Array.isArray(db.paiementsRecus) ? db.paiementsRecus : [],
        reclamations: Array.isArray(db.reclamations) ? db.reclamations : [],
        quotes: Array.isArray(db.quotes) ? db.quotes : [],
        jobs: Array.isArray(db.jobs) ? db.jobs : [],
        applications: Array.isArray(db.applications) ? db.applications : [],
        departments: Array.isArray(db.departments) ? db.departments : [],
        reports: Array.isArray(db.reports) ? db.reports : [],
        reviews: Array.isArray(db.reviews) ? db.reviews : [],
        users: (Array.isArray(db.users) ? db.users : []).map(sanitizeUserForAdmin),
        logs: Array.isArray(db.adminLogs) ? db.adminLogs : [],
        billboardAds: resolveBillboardAds(db, false),
        deletedBillboardAdIds: Array.isArray(db.deletedBillboardAdIds) ? db.deletedBillboardAdIds : [],
        deletedUserIds: Array.isArray(db.deletedUserIds) ? db.deletedUserIds : [],
        partners: db.partners || [],
        problemRequests: db.problemRequests || [],
        contactMessages: db.contactMessages || [],
        adminNotifications: db.adminNotifications || [],
        notificationChannels: getAdminNotificationChannelsConfig(db),
        commerceOrders: Array.isArray(db.commerceOrders) ? db.commerceOrders : [],
        persistenceHealth: getDatabasePersistenceHealth(),
        registrationDrafts: db.registrationDrafts || [],
        blockedPhones: db.blockedPhones || [],
        blockedAttempts: db.blockedAttempts || [],
        paymentNumbers: resolvePaymentNumbers(db.subscriptionConfig),
        adminPhone: getEffectiveFounderPhone(db),
        conversations: safeConversations,
        invoices: db.invoices || [],
        espacePosts: db.espacePosts || [],
        waitingDemands: db.waitingDemands || [],
        urgentBroadcasts: db.urgentBroadcasts || [],
        traceabilityJournal: db.traceabilityJournal || [],
        callLogs: db.callLogs || [],
        sosAlerts: db.sosAlerts || [],
        cvLogs: db.cvLogs || [],
        assistantMetrics: db.assistantMetrics,
        subscriptionConfig: resolveSubscriptionConfig(db.subscriptionConfig),
        siteSettings: db.siteSettings,
        exchangeRates: db.exchangeRates,
        visitorStats: unifiedVisitorStats,
        visitorStatsSource: fsVisitorStats ? 'firestore' : 'server-local',
        broadcasts: db.broadcasts || [],
      });
    } catch (err) {
      console.error('/api/admin/overview error:', err);
      res.status(500).json({ error: 'Erreur lors du chargement des données Administrateur.' });
    }
  });

  // Règle 14 : Recherche Admin unique « Fouiller tout » (strictement réservée à l'Admin connecté)
  app.get('/api/admin/search', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    try {
      const rawQuery = typeof req.query?.q === 'string' ? sanitizeText(req.query.q, 120) : '';
      const rawLimit = Number(req.query?.limit);
      const limit = Number.isFinite(rawLimit) && rawLimit >= 1 ? Math.min(200, Math.round(rawLimit)) : 60;
      if (!rawQuery) {
        res.json({ query: '', total: 0, results: [] });
        return;
      }
      const db = getDb();
      const results = searchAdminGlobalRecords(
        {
          users: (Array.isArray(db.users) ? db.users : []).map(sanitizeUserForAdmin),
          providers: Array.isArray(db.providers) ? db.providers : [],
          quotes: Array.isArray(db.quotes) ? db.quotes : [],
          invoices: Array.isArray(db.invoices) ? db.invoices : [],
          materialOrders: Array.isArray(db.materialOrders) ? db.materialOrders : [],
          cielOuvertOrders: Array.isArray(db.cielOuvertOrders)
            ? (db.cielOuvertOrders as unknown as Array<Record<string, unknown>>)
            : [],
          commerceOrders: Array.isArray(db.commerceOrders)
            ? (db.commerceOrders as unknown as Array<Record<string, unknown>>)
            : [],
          applications: Array.isArray(db.applications) ? db.applications : [],
          problemRequests: Array.isArray(db.problemRequests) ? db.problemRequests : [],
          waitingDemands: Array.isArray(db.waitingDemands) ? db.waitingDemands : [],
          contactMessages: Array.isArray(db.contactMessages) ? db.contactMessages : [],
          payments: Array.isArray(db.payments) ? db.payments : [],
          billboardAds: resolveBillboardAds(db, false),
          machineryRentals: Array.isArray(db.machineryRentals) ? db.machineryRentals : [],
          sosAlerts: Array.isArray(db.sosAlerts) ? db.sosAlerts : [],
          reports: Array.isArray(db.reports) ? db.reports : [],
          deletedBillboardAdIds: Array.isArray(db.deletedBillboardAdIds) ? db.deletedBillboardAdIds : [],
          deletedUserIds: Array.isArray(db.deletedUserIds) ? db.deletedUserIds : [],
        },
        rawQuery,
        limit
      );
      res.json({ query: rawQuery, total: results.length, results });
    } catch (err) {
      console.error('/api/admin/search error:', err);
      res.status(500).json({ error: 'Erreur lors de la recherche Administrateur.' });
    }
  });

  // =========================================================================
  // RÈGLE 17 — CENTRE DE CONTRÔLE (VÉRIFIER FIREBASE, APERÇU SYNC, MODE CLIENT)
  // =========================================================================
  app.post('/api/admin/control-center/verify-firebase', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const checkedAt = new Date().toISOString();
    const checkedAtHeure = new Intl.DateTimeFormat('fr-FR', {
      timeZone: 'Africa/Kinshasa',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(new Date());

    const checks: Array<{
      id: string;
      label: string;
      category: 'CONNEXION' | 'COLLECTIONS' | 'REGLES' | 'SESSION' | 'MEDIAS' | 'SERVEUR';
      status: 'REUSSI' | 'ECHEC' | 'NON_VERIFIE';
      summary: string;
      detail?: string;
      reason?: string;
      latencyMs?: number;
      checkedAt: string;
    }> = [];

    const db = getDb();
    let firebaseProjectId = '';
    let firestoreDatabaseId = 'ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a';

    // 1. Session Boss serveur
    const bossUser = db.users.find((u) => u.id === req.authUser?.id && u.role === 'ADMIN' && !u.suspended);
    checks.push(
      bossUser && req.authUser?.isBoss
        ? {
            id: 'server_boss_session',
            label: 'Session Boss (serveur)',
            category: 'SESSION',
            status: 'REUSSI',
            summary: `Session Boss valide (${bossUser.email || BOSS_EMAIL})`,
            detail: `Rôle ADMIN vérifié · IP ${getClientIp(req)}`,
            checkedAt,
          }
        : {
            id: 'server_boss_session',
            label: 'Session Boss (serveur)',
            category: 'SESSION',
            status: 'ECHEC',
            summary: 'Session Boss serveur invalide ou non reconnue.',
            reason: 'Identité Boss non confirmée sur le serveur.',
            checkedAt,
          }
    );

    // 2. Configuration Firebase (firebase-applet-config.json)
    const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
    try {
      if (!fs.existsSync(configPath)) {
        checks.push({
          id: 'firebase_config_file',
          label: 'Configuration Firebase',
          category: 'CONNEXION',
          status: 'ECHEC',
          summary: 'Fichier firebase-applet-config.json introuvable.',
          reason: 'Configuration projet Firebase absente du serveur.',
          checkedAt,
        });
      } else {
        const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Record<string, unknown>;
        firebaseProjectId = typeof parsed.projectId === 'string' ? parsed.projectId.trim() : '';
        firestoreDatabaseId =
          typeof parsed.firestoreDatabaseId === 'string' && parsed.firestoreDatabaseId.trim()
            ? parsed.firestoreDatabaseId.trim()
            : '';
        const isDefaultDb = isForbiddenDefaultDatabaseId(firestoreDatabaseId);
        const isForbiddenProject = isForbiddenFirebaseProjectId(firebaseProjectId);
        const hasApiKey = typeof parsed.apiKey === 'string' && parsed.apiKey.trim().length > 10;
        if (!isForbiddenProject && hasApiKey && !isDefaultDb) {
          checks.push({
            id: 'firebase_config_file',
            label: 'Configuration Firebase',
            category: 'CONNEXION',
            status: 'REUSSI',
            summary: `Projet ${firebaseProjectId} · Base ${firestoreDatabaseId}`,
            detail: `Projet officiel ${RULE23_ALLOWED_PROJECT_ID}, apiKey et base nommée (non-(default)) verrouillés.`,
            checkedAt,
          });
        } else {
          checks.push({
            id: 'firebase_config_file',
            label: 'Configuration Firebase',
            category: 'CONNEXION',
            status: 'ECHEC',
            summary: isForbiddenProject
              ? `Règle 23 : projet non autorisé détecté (${firebaseProjectId || 'vide'}).`
              : isDefaultDb
                ? 'Règle 23 : basculement vers (default) détecté / base nommée absente.'
                : 'Configuration Firebase incomplète.',
            reason: isForbiddenProject
              ? `Seul le projet officiel ${RULE23_ALLOWED_PROJECT_ID} est autorisé par Règle 23.`
              : isDefaultDb
                ? 'Base (default) interdite par Règle 23.'
                : 'apiKey manquante',
            checkedAt,
          });
        }
      }
    } catch (err) {
      checks.push({
        id: 'firebase_config_file',
        label: 'Configuration Firebase',
        category: 'CONNEXION',
        status: 'ECHEC',
        summary: 'Erreur lecture firebase-applet-config.json.',
        reason: err instanceof Error ? err.message : 'Erreur JSON',
        checkedAt,
      });
    }

    // 3. Règles d'accès Firestore (firestore.rules)
    const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
    try {
      if (!fs.existsSync(rulesPath)) {
        checks.push({
          id: 'firestore_rules_audit',
          label: 'Règles d’accès Firestore',
          category: 'REGLES',
          status: 'ECHEC',
          summary: 'Fichier firestore.rules introuvable.',
          reason: 'Aucune règle de sécurité Firestore présente sur le disque.',
          checkedAt,
        });
      } else {
        const rulesSrc = fs.readFileSync(rulesPath, 'utf8');
        const requiredCollections = [
          'utilisateurs',
          'publicites',
          'panneau_publicitaire',
          'paiements_recus',
          'abonnements',
          'commandes',
          'sauvegardes_admin',
          'parametres',
        ];
        const missingCols = requiredCollections.filter((col) => !rulesSrc.includes(`/${col}/`));
        const hasDefaultDeny = /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;/m.test(rulesSrc);
        const hasBossGuard = rulesSrc.includes('isFounderAdmin()') || rulesSrc.includes('isAdmin()');
        if (missingCols.length === 0 && hasDefaultDeny && hasBossGuard) {
          checks.push({
            id: 'firestore_rules_audit',
            label: 'Règles d’accès Firestore',
            category: 'REGLES',
            status: 'REUSSI',
            summary: `firestore.rules actif (${requiredCollections.length}/${requiredCollections.length} collections critiques + refus par défaut)`,
            detail: 'Contrôle Boss vérifié et fermeture par défaut /{document=**} active.',
            checkedAt,
          });
        } else {
          const reasons: string[] = [];
          if (missingCols.length > 0) reasons.push(`Collections non couvertes : ${missingCols.join(', ')}`);
          if (!hasDefaultDeny) reasons.push('Refus par défaut /{document=**} manquant');
          if (!hasBossGuard) reasons.push('Garde Boss/Admin absente');
          checks.push({
            id: 'firestore_rules_audit',
            label: 'Règles d’accès Firestore',
            category: 'REGLES',
            status: 'ECHEC',
            summary: 'Règles Firestore incomplètes.',
            reason: reasons.join(' · '),
            checkedAt,
          });
        }
      }
    } catch (err) {
      checks.push({
        id: 'firestore_rules_audit',
        label: 'Règles d’accès Firestore',
        category: 'REGLES',
        status: 'ECHEC',
        summary: 'Impossible de lire firestore.rules.',
        reason: err instanceof Error ? err.message : 'Erreur lecture fichier',
        checkedAt,
      });
    }

    // 4. Base serveur NAYOpro & collections critiques
    const activeAds = resolveBillboardAds(db, false);
    const backupList = listPlatformBackups();
    const serverCounts = computeRule15BackupCounts(db as unknown as Record<string, unknown>);
    checks.push({
      id: 'server_critical_data',
      label: 'Collections critiques (serveur)',
      category: 'SERVEUR',
      status: serverCounts.membres > 0 ? 'REUSSI' : 'ECHEC',
      summary: `${serverCounts.membres} membres · ${activeAds.length} pubs · ${serverCounts.paiements} paiements · ${backupList.length} sauvegarde(s)`,
      detail: `Devis: ${db.quotes.length} · Commandes matériaux: ${db.materialOrders.length} · Factures: ${db.invoices.length}`,
      ...(serverCounts.membres === 0 ? { reason: 'Aucun compte membre détecté dans la base serveur.' } : {}),
      checkedAt,
    });

    // 5. Stockage médias réels (vérification HTTP HEAD réelle sur les URLs médias allowlistées)
    const mediaCandidates: Array<{ label: string; url: string; expectedType: 'VIDEO' | 'PHOTO' }> = [];
    for (const ad of activeAds) {
      const videoUrl =
        (typeof ad.videoUrl === 'string' && ad.videoUrl.startsWith('https://') ? ad.videoUrl : '') ||
        (typeof ad.videoDataUrl === 'string' && ad.videoDataUrl.startsWith('https://') ? ad.videoDataUrl : '') ||
        (Array.isArray(ad.mediaItems)
          ? ad.mediaItems.find((m) => m.type === 'VIDEO' && (m.mediaUrl || m.dataUrl || '').startsWith('https://'))?.mediaUrl ||
            ad.mediaItems.find((m) => m.type === 'VIDEO' && (m.mediaUrl || m.dataUrl || '').startsWith('https://'))?.dataUrl ||
            ''
          : '');
      if (videoUrl) {
        mediaCandidates.push({ label: `${ad.title || ad.id} (vidéo)`, url: videoUrl, expectedType: 'VIDEO' });
      } else {
        const photoUrl =
          (typeof ad.imageUrl === 'string' && ad.imageUrl.startsWith('https://') ? ad.imageUrl : '') ||
          (typeof ad.photoDataUrl === 'string' && ad.photoDataUrl.startsWith('https://') ? ad.photoDataUrl : '');
        if (photoUrl) {
          mediaCandidates.push({ label: `${ad.title || ad.id} (photo)`, url: photoUrl, expectedType: 'PHOTO' });
        }
      }
    }

    const ALLOWED_MEDIA_HOSTS = new Set(['res.cloudinary.com', 'firebasestorage.googleapis.com', 'storage.googleapis.com']);
    if (mediaCandidates.length === 0) {
      checks.push({
        id: 'media_storage_check',
        label: 'Stockage médias (Cloudinary / vidéos)',
        category: 'MEDIAS',
        status: 'NON_VERIFIE',
        summary: 'Aucun média distant HTTPS trouvé sur les publicités actives.',
        reason: 'Aucune URL Cloudinary ou Firebase Storage à tester.',
        checkedAt,
      });
    } else {
      const t0 = Date.now();
      let okMedia = 0;
      const failedMedia: string[] = [];
      const okDetails: string[] = [];
      for (const item of mediaCandidates.slice(0, 12)) {
        try {
          const parsed = new URL(item.url);
          if (parsed.protocol !== 'https:' || !ALLOWED_MEDIA_HOSTS.has(parsed.hostname.toLowerCase())) {
            failedMedia.push(`${item.label} (hôte non autorisé)`);
            continue;
          }
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 6000);
          try {
            const headRes = await fetch(item.url, { method: 'HEAD', signal: controller.signal });
            if (headRes.ok) {
              okMedia += 1;
              const ct = headRes.headers.get('content-type') || 'inconnu';
              const len = Number(headRes.headers.get('content-length') || 0);
              okDetails.push(`${item.label}: HTTP ${headRes.status} (${ct}${len > 0 ? `, ${(len / 1024 / 1024).toFixed(2)} Mo` : ''})`);
            } else {
              failedMedia.push(`${item.label}: HTTP ${headRes.status}`);
            }
          } finally {
            clearTimeout(timer);
          }
        } catch (err) {
          failedMedia.push(`${item.label}: ${err instanceof Error ? err.message : 'inaccessible'}`);
        }
      }
      const latencyMs = Date.now() - t0;
      if (okMedia === mediaCandidates.length) {
        checks.push({
          id: 'media_storage_check',
          label: 'Stockage médias (Cloudinary / vidéos)',
          category: 'MEDIAS',
          status: 'REUSSI',
          summary: `${okMedia}/${mediaCandidates.length} média(s) distant(s) accessibles (HTTP 200)`,
          detail: okDetails.join(' · '),
          latencyMs,
          checkedAt,
        });
      } else {
        checks.push({
          id: 'media_storage_check',
          label: 'Stockage médias (Cloudinary / vidéos)',
          category: 'MEDIAS',
          status: 'ECHEC',
          summary: `${okMedia}/${mediaCandidates.length} média(s) accessibles · ${failedMedia.length} en erreur`,
          reason: failedMedia.join(' · '),
          detail: okDetails.join(' · '),
          latencyMs,
          checkedAt,
        });
      }
    }

    res.json({
      ok: true,
      checkedAt,
      checkedAtHeure,
      firebaseProjectId,
      firestoreDatabaseId,
      checks,
    });
  });

  app.get('/api/admin/control-center/sync-preview', requireAuth, requireRole('ADMIN'), (_req: AuthenticatedRequest, res) => {
    const db = getDb();
    let targetProjectId = 'non-configuré';
    let targetDatabaseId: string = RULE23_ALLOWED_NAMED_DATABASE_ID;
    try {
      const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
      if (fs.existsSync(configPath)) {
        const parsed = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Record<string, unknown>;
        if (!isForbiddenFirebaseProjectId(parsed.projectId)) {
          targetProjectId = String(parsed.projectId).trim();
        }
        if (!isForbiddenDefaultDatabaseId(parsed.firestoreDatabaseId)) {
          targetDatabaseId = String(parsed.firestoreDatabaseId).trim();
        }
      }
    } catch {
      // keep named database default
    }

    const activeAds = resolveBillboardAds(db, false);
    const nonAdminUsers = (db.users || []).filter((u) => u && u.role !== 'ADMIN' && !u.inactiveCleanedAt);
    const collections = [
      {
        collection: 'publicites',
        label: 'Publicités actives (Panneau & TV)',
        recordCount: activeAds.length,
        sampleIds: activeAds.slice(0, 5).map((a) => `${a.title || a.id} (${a.mediaType || 'MEDIA'})`),
        overwriteScope: 'Fusion (merge) des fiches publicitaires sans écraser les vidéos existantes.',
      },
      {
        collection: 'partenaires',
        label: 'Partenaires officiels',
        recordCount: (db.partners || []).length,
        sampleIds: (db.partners || []).slice(0, 5).map((p) => p.name || p.id),
        overwriteScope: 'Fusion (merge) des fiches partenaires par ID.',
      },
      {
        collection: 'experts',
        label: 'Prestataires / Experts / Entreprises',
        recordCount: (db.providers || []).length,
        sampleIds: (db.providers || []).slice(0, 5).map((p) => p.name || p.id),
        overwriteScope: 'Fusion (merge) des profils prestataires et abonnements par ID.',
      },
      {
        collection: 'produits_marche',
        label: 'Produits & Matériaux du Marché',
        recordCount: (db.materials || []).length,
        sampleIds: (db.materials || []).slice(0, 5).map((m) => m.name || m.id),
        overwriteScope: 'Fusion (merge) des articles du marché par ID.',
      },
      {
        collection: 'utilisateurs',
        label: 'Membres (hors comptes Admin/secrets)',
        recordCount: nonAdminUsers.length,
        sampleIds: nonAdminUsers.slice(0, 5).map((u) => `${u.name}${u.matricule ? ` (${u.matricule})` : ''}`),
        overwriteScope: 'Fusion (merge) des champs publics/profil — aucun mot de passe ni code secret envoyé.',
      },
      {
        collection: 'demandes',
        label: 'Demandes & Devis',
        recordCount: (db.quotes || []).length,
        sampleIds: (db.quotes || []).slice(0, 5).map((q) => q.quoteNumber || q.id),
        overwriteScope: 'Fusion (merge) des demandes/devis par ID.',
      },
      {
        collection: 'alertes_sos',
        label: 'Alertes SOS',
        recordCount: (db.sosAlerts || []).length,
        sampleIds: (db.sosAlerts || []).slice(0, 5).map((s) => s.id),
        overwriteScope: 'Fusion (merge) des alertes SOS par ID.',
      },
      {
        collection: 'parametres',
        label: 'Configuration site (version & veille)',
        recordCount: 1,
        sampleIds: ['runtime_config'],
        overwriteScope: 'Mise à jour de runtime_config uniquement.',
      },
    ];

    const totalRecordsToWrite = collections.reduce((acc, c) => acc + c.recordCount, 0);

    res.json({
      ok: true,
      preview: {
        direction: 'Serveur NAYOpro (data/nayopro-db.json) → Firebase Firestore',
        sourceLabel: 'Base serveur NAYOpro locale',
        targetProjectId,
        targetDatabaseId,
        deletionPolicy:
          'AUCUNE SUPPRESSION SILENCIEUSE — Écriture uniquement par ajout/fusion (merge: true). Aucun document existant dans Firebase n’est supprimé.',
        overwriteWarning:
          'Les documents existants dans Firebase portant le même identifiant verront leurs champs mis à jour depuis la base serveur NAYOpro. Les vidéos publicitaires existantes sont protégées et ne sont jamais remplacées par une image par défaut.',
        preSyncBackupRequired: true,
        totalRecordsToWrite,
        collections,
        generatedAt: new Date().toISOString(),
      },
    });
  });

  app.post('/api/admin/enter-client-mode', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    if (req.authUser?.isClientPreview) {
      res.status(403).json({ error: 'Déjà en mode Aperçu Client.' });
      return;
    }
    const db = getDb();
    const adminUser = db.users.find((u) => u.id === req.authUser!.id && u.role === 'ADMIN' && !u.suspended);
    if (!adminUser) {
      res.status(403).json({ error: 'Accès non autorisé.' });
      return;
    }
    const now = Date.now();
    pruneExpiredPreviewSandboxes(now);
    const jti = `prev-${crypto.randomBytes(12).toString('hex')}`;
    const adminSessionVersion = getUserSessionVersion(adminUser);
    const previewState = createIsolatedPreviewState();
    const clientUser = previewState.users.find((u) => u.id === CLIENT_PREVIEW_USER_ID);
    if (!clientUser) {
      res.status(500).json({ error: 'Impossible d’initialiser la session Aperçu Client.' });
      return;
    }
    clientPreviewSandboxes.set(jti, {
      jti,
      adminUserId: adminUser.id,
      adminSessionVersion,
      state: previewState,
      createdAt: now,
      expiresAt: now + CLIENT_PREVIEW_TTL_MS,
    });
    const clientToken = signSessionToken(CLIENT_PREVIEW_USER_ID, 'CLIENT', adminSessionVersion, {
      isClientPreview: true,
      ttlMs: CLIENT_PREVIEW_TTL_MS,
      jti,
    });
    res.json({
      ok: true,
      isClientPreview: true,
      previewSandboxId: jti,
      clientToken,
      clientUser: sanitizeUser(clientUser),
      expiresInSec: Math.floor(CLIENT_PREVIEW_TTL_MS / 1000),
    });
  });

  app.post('/api/admin/exit-client-mode', requireAuth, (req: AuthenticatedRequest, res) => {
    let closedCount = 0;
    if (req.authUser?.isClientPreview && req.authUser.jti) {
      if (clientPreviewSandboxes.delete(req.authUser.jti)) {
        closedCount += 1;
      }
      res.json({ ok: true, closedSandboxes: closedCount, exitedAt: new Date().toISOString() });
      return;
    }
    if (req.authUser?.role === 'ADMIN' && req.authUser.isBoss) {
      const requestedId = sanitizeText(req.body?.previewSandboxId, 128);
      if (requestedId && clientPreviewSandboxes.has(requestedId)) {
        const entry = clientPreviewSandboxes.get(requestedId);
        if (entry && entry.adminUserId === req.authUser.id) {
          clientPreviewSandboxes.delete(requestedId);
          closedCount += 1;
        }
      } else {
        for (const [key, entry] of clientPreviewSandboxes.entries()) {
          if (entry.adminUserId === req.authUser.id) {
            clientPreviewSandboxes.delete(key);
            closedCount += 1;
          }
        }
      }
      res.json({ ok: true, closedSandboxes: closedCount, exitedAt: new Date().toISOString() });
      return;
    }
    res.status(403).json({ error: 'Accès non autorisé.' });
  });

  app.get('/api/admin/client-preview/test-orders', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!req.authUser?.isClientPreview) {
      res.status(403).json({ error: 'Réservé à la session Mode Client (aperçu Admin).' });
      return;
    }
    const db = getDb();
    const materialOrders = (db.materialOrders || []).filter((o) => o.isTestOrder || String(o.orderNumber || '').startsWith('TEST-'));
    const quotes = (db.quotes || []).filter((q) => q.isTestOrder || String(q.quoteNumber || '').startsWith('TEST-'));
    const commerceOrders = (db.commerceOrders || []).filter((o) => o.isTestOrder || String(o.orderNumber || '').startsWith('TEST-'));
    const cielOuvertOrders = (db.cielOuvertOrders || []).filter((o) => String(o.orderNumber || '').startsWith('TEST-'));
    res.json({
      ok: true,
      isClientPreview: true,
      totalTestOrders: materialOrders.length + quotes.length + commerceOrders.length + cielOuvertOrders.length,
      materialOrders,
      quotes,
      commerceOrders,
      cielOuvertOrders,
    });
  });

  app.delete('/api/admin/client-preview/test-orders', requireAuth, (req: AuthenticatedRequest, res) => {
    if (!req.authUser?.isClientPreview) {
      res.status(403).json({ error: 'Réservé à la session Mode Client (aperçu Admin).' });
      return;
    }
    const db = getDb();
    const targetId = typeof req.query?.id === 'string' ? req.query.id.trim() : '';
    let removed = 0;
    const filterOut = <T extends { id: string }>(arr: T[] | undefined): T[] => {
      if (!Array.isArray(arr)) return [];
      if (!targetId) {
        removed += arr.length;
        return [];
      }
      const next = arr.filter((item) => item.id !== targetId);
      removed += arr.length - next.length;
      return next;
    };
    db.materialOrders = filterOut(db.materialOrders);
    db.quotes = filterOut(db.quotes);
    db.commerceOrders = filterOut(db.commerceOrders);
    db.cielOuvertOrders = filterOut(db.cielOuvertOrders);
    db.invoices = filterOut(db.invoices);
    res.json({ ok: true, removed, remaining: db.materialOrders.length + db.quotes.length + (db.commerceOrders?.length || 0) });
  });

  app.post('/api/admin/broadcasts', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const message = sanitizeText(req.body?.message, 1500);
    if (!message) {
      res.status(400).json({ error: 'Écrivez un message de diffusion.', firestoreConfirmed: false });
      return;
    }
    const firebaseIdToken = extractFirebaseIdTokenFromRequest(req);
    const actor = extractR32ActorFromRequest(req);
    const prevBundle = await resolveAuthoritativeR32Bundle(db, { firebaseIdToken });
    const nowIso = new Date().toISOString();
    const broadcast = {
      id: `bc_${Date.now()}`,
      message,
      sender: sanitizeText(req.body?.sender, 120) || 'Adem NAYOpro (Fondateur)',
      createdAt: nowIso,
    };
    const nextItems = [broadcast, ...(prevBundle.bande_annonces.items || [])].slice(0, 30);
    const nextBande = {
      id: 'bande_annonces' as const,
      latestMessage: message,
      items: nextItems,
      updatedAt: nowIso,
      updatedBy: actor.name,
    };

    const commitRes = await commitR32DocsWithAudit({
      primaryCollection: 'parametres',
      primaryDocId: 'bande_annonces',
      primaryPayload: nextBande as unknown as Record<string, unknown>,
      companionWrites: [
        {
          collectionId: 'broadcasts',
          docId: broadcast.id,
          payload: {
            ...broadcast,
            createdAtIso: nowIso,
          },
        },
      ],
      settingKey: 'bande_annonces',
      settingLabel: "Bande d'annonces globale",
      oldValue: prevBundle.bande_annonces.latestMessage || '(aucune annonce)',
      newValue: message,
      actor,
      source: 'admin_broadcasts_post',
      firebaseIdToken,
    });

    if (!commitRes.ok) {
      res.status(commitRes.httpStatus || 503).json({
        error: commitRes.error || 'Enregistrement Firestore non confirmé.',
        code: commitRes.code,
        firestoreConfirmed: false,
      });
      return;
    }

    db.r32BandeAnnonces = nextBande;
    db.broadcasts = nextItems;
    addAdminLog('Message Diffusion Globale (Firestore)', message.slice(0, 80));
    saveDatabase();
    res.status(201).json({
      broadcast,
      broadcasts: db.broadcasts,
      logs: db.adminLogs,
      firestoreConfirmed: true,
      confirmedAtIso: commitRes.confirmedAtIso,
      kinshasaTime: commitRes.kinshasaTime,
      auditEntry: commitRes.auditEntry,
    });
  });

  app.post('/api/admin/sync-firestore-members', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const remoteUsers = Array.isArray(req.body?.users) ? req.body.users : [];
    const remoteProviders = Array.isArray(req.body?.providers) ? req.body.providers : [];
    let addedUsers = 0;
    let addedProviders = 0;

    const deletedUserSet = new Set(Array.isArray(db.deletedUserIds) ? db.deletedUserIds : []);

    for (const ru of remoteUsers) {
      if (!ru || typeof ru !== 'object') continue;
      const r = ru as Record<string, unknown>;
      const id = sanitizeText(r.id, 128);
      const rawName = sanitizeText(r.name, 160);
      const phone = sanitizeText(r.phone, 40);
      const email = sanitizeText(r.email, 160);
      const rawRoleUpper = sanitizeText(r.role, 20).toUpperCase();
      if (
        !id ||
        !rawName ||
        deletedUserSet.has(id) ||
        rawRoleUpper === 'ADMIN' ||
        isBossEmail(email) ||
        id === 'usr-client-demo' ||
        email.toLowerCase() === 'client@test.com' ||
        /client\s*d[eé]mo/i.test(rawName)
      ) {
        continue;
      }
      const founderPhone = getEffectiveFounderPhone(db);
      const safeRawPhone = phone && isSamePhoneNumber(phone, founderPhone) ? '' : phone;
      const normPhone = normalizeKinshasaPhone(safeRawPhone);
      const canonicalPhone = normPhone.length >= 9 ? `+${normPhone}` : safeRawPhone;
      const normEmail = email.trim().toLowerCase();
      const rawRemoteCode = sanitizeText(r.adminVisibleCode, 16).replace(/\s+/g, '');
      const validRemoteCode = /^\d{4}$/.test(rawRemoteCode) ? rawRemoteCode : '';
      const cleanMatricule = sanitizeText(r.matricule, 60).replace(/\s+/g, '').toUpperCase() || undefined;
      const existingUser = db.users.find(
        (u) =>
          !u.inactiveCleanedAt &&
          (u.id === id ||
            (cleanMatricule && u.matricule && normalizeCodeLoginId(u.matricule) === normalizeCodeLoginId(cleanMatricule)) ||
            (normPhone.length >= 8 && normalizeKinshasaPhone(u.phone) === normPhone) ||
            (normEmail.length >= 4 && (u.email || '').trim().toLowerCase() === normEmail))
      );
      const safeRemoteAvatar =
        isSafeRemoteMediaUrl(r.avatarDataUrl) ||
        isSafeAttachmentDataUrl(r.avatarDataUrl) ||
        isSafeRemoteMediaUrl(r.photoUrl) ||
        isSafeAttachmentDataUrl(r.photoUrl);
      const safeRemoteLogo =
        isSafeRemoteMediaUrl(r.companyLogoDataUrl) || isSafeAttachmentDataUrl(r.companyLogoDataUrl);
      const resolvedRemoteAvatar = safeRemoteAvatar || safeRemoteLogo;

      if (!existingUser) {
        const role: UserRole = rawRoleUpper === 'ENTREPRISE' || rawRoleUpper === 'PRESTATAIRE' ? rawRoleUpper : 'CLIENT';
        db.users.push({
          id,
          role,
          name: rawName,
          email: email || '',
          phone: canonicalPhone,
          whatsappVerified: Boolean(r.whatsappVerified ?? true),
          hasSecretCode: Boolean(validRemoteCode),
          matricule: cleanMatricule,
          ...(resolvedRemoteAvatar ? { avatarDataUrl: resolvedRemoteAvatar } : {}),
          ...(safeRemoteLogo ? { companyLogoDataUrl: safeRemoteLogo } : {}),
          province: sanitizeText(r.province, 80) || 'Kinshasa',
          commune: sanitizeText(r.commune, 80) || 'Gombe',
          quartier: sanitizeText(r.quartier, 100) || undefined,
          avenue: sanitizeText(r.avenue, 120) || undefined,
          parcelNumber: sanitizeText(r.parcelNumber, 40) || undefined,
          cvSummary: sanitizeText(r.cvSummary, 300) || undefined,
          suspended: Boolean(r.suspended),
          createdAt: sanitizeText(r.createdAt, 64) || '1970-01-01T00:00:00.000Z',
          passwordHash: hashPassword(validRemoteCode || crypto.randomBytes(24).toString('hex')),
          ...(validRemoteCode
            ? {
                secretCodeHash: hashPassword(validRemoteCode),
                secretCodeEnc: encryptSecretCode(validRemoteCode),
              }
            : {}),
        });
        addedUsers += 1;
      } else if (existingUser.role !== 'ADMIN') {
        if (cleanMatricule && !existingUser.matricule) {
          existingUser.matricule = cleanMatricule;
          addedUsers += 1;
        }
        if (canonicalPhone && existingUser.phone !== canonicalPhone && normalizeKinshasaPhone(existingUser.phone) === normPhone) {
          existingUser.phone = canonicalPhone;
        }
        if (resolvedRemoteAvatar && !existingUser.avatarDataUrl) {
          existingUser.avatarDataUrl = resolvedRemoteAvatar;
          addedUsers += 1;
        }
        if (safeRemoteLogo && !existingUser.companyLogoDataUrl) {
          existingUser.companyLogoDataUrl = safeRemoteLogo;
          addedUsers += 1;
        }
        if (validRemoteCode && (!existingUser.secretCodeEnc || !existingUser.secretCodeHash)) {
          existingUser.secretCodeHash = hashPassword(validRemoteCode);
          existingUser.secretCodeEnc = encryptSecretCode(validRemoteCode);
          existingUser.hasSecretCode = true;
          addedUsers += 1;
        }
      }
    }

    for (const rp of remoteProviders) {
      if (!rp || typeof rp !== 'object') continue;
      const p = rp as Record<string, unknown>;
      const id = sanitizeText(p.id, 128);
      const name = sanitizeText(p.name, 160);
      if (!id || !name) continue;
      const pAvatar =
        isSafeRemoteMediaUrl(p.avatarDataUrl) ||
        isSafeAttachmentDataUrl(p.avatarDataUrl) ||
        isSafeRemoteMediaUrl(p.photoUrl) ||
        isSafeAttachmentDataUrl(p.photoUrl);
      const pPhoto =
        isSafeRemoteMediaUrl(p.photoUrl) ||
        isSafeAttachmentDataUrl(p.photoUrl) ||
        pAvatar;
      const pLogo =
        isSafeRemoteMediaUrl(p.companyLogoDataUrl) || isSafeAttachmentDataUrl(p.companyLogoDataUrl);
      const existingProv = db.providers.find((existing) => existing.id === id);
      if (!existingProv) {
        const accountCategoryRaw = sanitizeText(p.accountCategory, 20);
        const accountCategory: AccountCategory =
          accountCategoryRaw === 'VENDEUR' || accountCategoryRaw === 'FOURNISSEUR' || accountCategoryRaw === 'ENTREPRISE'
            ? accountCategoryRaw
            : 'EXPERT';
        db.providers.unshift({
          id,
          userId: sanitizeText(p.userId, 128) || id,
          accountType: accountCategory === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE',
          accountCategory,
          matricule: sanitizeText(p.matricule, 60) || undefined,
          name,
          profession: sanitizeText(p.profession, 160) || 'Expert Kinshasa',
          departmentId: sanitizeText(p.departmentId, 60) || 'dept-01',
          province: sanitizeText(p.province, 80) || 'Kinshasa',
          commune: sanitizeText(p.commune, 80) || 'Gombe',
          quartier: sanitizeText(p.quartier, 100) || undefined,
          zones: Array.isArray(p.zones) ? (p.zones as string[]) : [sanitizeText(p.commune, 80) || 'Gombe'],
          phone: (() => {
            const rawProvPhone = sanitizeText(p.phone, 40) || '';
            return rawProvPhone && isSamePhoneNumber(rawProvPhone, getEffectiveFounderPhone(db)) ? '' : rawProvPhone;
          })(),
          email: sanitizeText(p.email, 160) || '',
          priceCdf: typeof p.priceCdf === 'number' ? p.priceCdf : null,
          priceLabel: sanitizeText(p.priceLabel, 100) || 'Prix sur devis',
          description: sanitizeText(p.description, 500) || '',
          verified: Boolean(p.verified),
          idVerified: Boolean(p.idVerified),
          whatsappVerified: Boolean(p.whatsappVerified),
          availability: p.availability === 'Occupé' ? 'Occupé' : 'Disponible',
          rating: typeof p.rating === 'number' ? p.rating : 0,
          reviewCount: typeof p.reviewCount === 'number' ? p.reviewCount : 0,
          viewsCount: typeof p.viewsCount === 'number' ? p.viewsCount : 0,
          requestsCount: typeof p.requestsCount === 'number' ? p.requestsCount : 0,
          declaredRevenueCdf: 0,
          avatarKey: sanitizeText(p.avatarKey, 60) || 'plombier',
          avatarDataUrl: pAvatar || pLogo,
          ...(pPhoto || pLogo ? { photoUrl: pPhoto || pLogo } : {}),
          ...(pLogo ? { companyLogoDataUrl: pLogo } : {}),
          realizations: [],
          subscriptionStatus: (sanitizeText(p.subscriptionStatus, 20) as SubscriptionStatus) || 'EN ATTENTE',
          subscriptionStartAt: typeof p.subscriptionStartAt === 'string' ? p.subscriptionStartAt : null,
          subscriptionEndAt: typeof p.subscriptionEndAt === 'string' ? p.subscriptionEndAt : null,
          createdAt: sanitizeText(p.createdAt, 64) || new Date().toISOString(),
        });
        addedProviders += 1;
      } else {
        if ((pAvatar || pLogo) && !existingProv.avatarDataUrl) {
          existingProv.avatarDataUrl = pAvatar || pLogo;
          addedProviders += 1;
        }
        if ((pPhoto || pLogo) && !existingProv.photoUrl) {
          existingProv.photoUrl = pPhoto || pLogo;
          addedProviders += 1;
        }
        if (pLogo && !existingProv.companyLogoDataUrl) {
          existingProv.companyLogoDataUrl = pLogo;
          addedProviders += 1;
        }
      }
    }

    const linkedSync = syncLinkedClientExpertRecords(db);
    if (addedUsers > 0 || addedProviders > 0 || linkedSync.changed) {
      saveDatabase();
    }
    res.json({
      ok: true,
      addedUsers,
      addedProviders,
      users: db.users.map(sanitizeUserForAdmin),
      providers: db.providers,
      stats: computePlatformStats(),
    });
  });

  function normalizeReportLang(raw: unknown): 'fr' | 'ln' | 'en' | 'sw' | 'pt' | 'es' {
    const val = String(raw || 'fr').trim().toLowerCase();
    return val === 'ln' || val === 'en' || val === 'sw' || val === 'pt' || val === 'es' ? val : 'fr';
  }

  function buildDailyNayoReport(promptQuery?: string, rawLang?: unknown) {
    const db = getDb();
    const lang = normalizeReportLang(rawLang);
    const trRep = (fr: string, ln: string, en: string, sw: string, pt: string, es: string): string => {
      if (lang === 'ln') return ln;
      if (lang === 'en') return en;
      if (lang === 'sw') return sw;
      if (lang === 'pt') return pt;
      if (lang === 'es') return es;
      return fr;
    };
    const todayIso = new Date().toISOString().slice(0, 10);
    const missingServices = db.assistantMetrics?.missingServiceRequests || [];
    const uxFeedback = db.assistantMetrics?.uxFeedbackNotes || [];
    const praisedExperts = db.providers
      .filter((p) => p.subscriptionStatus === 'ACTIF' && p.rating >= 4.5)
      .sort((a, b) => b.rating - a.rating || b.reviewCount - a.reviewCount)
      .slice(0, 8)
      .map((p) => ({
        providerId: p.id,
        name: p.name,
        matricule: p.matricule || 'NAYO-EX',
        rating: p.rating,
        reviewCount: p.reviewCount,
      }));
    const changesToday = [
      ...db.providers
        .filter((p) => p.createdAt.startsWith(todayIso))
        .slice(0, 6)
        .map((p) => ({
          label: `${trRep('Nouveau', 'Ya sika', 'New', 'Mpya', 'Novo', 'Nuevo')} ${p.accountCategory}`,
          detail: `${p.name} (${p.profession} · ${p.commune})`,
          at: p.createdAt,
        })),
      ...(db.adminLogs || [])
        .slice(0, 6)
        .map((l) => ({ label: l.action, detail: l.targetLabel, at: l.createdAt })),
    ].slice(0, 10);
    const quotesAccepted = db.quotes.filter((q) => q.status === 'Acceptée' || q.status === 'Terminée').length;
    const complaintsCount = db.reports.filter((r) => r.status === 'Ouvert').length;
    const pendingMissing = missingServices.filter((m) => !m.addedToCatalog);
    const qLower = (promptQuery || '').toLowerCase();
    const isMissingQuery =
      qLower.includes('manq') ||
      qLower.includes('missing') ||
      qLower.includes('ezang') ||
      qLower.includes('kosa') ||
      qLower.includes('falta');
    const answerPrompt = isMissingQuery
      ? pendingMissing.length > 0
        ? trRep(
            `Aujourd'hui, les clients ont demandé ${pendingMissing.length} service(s) manquant(s) : ${pendingMissing.map((m) => `${m.label} (${m.count}x à ${m.lastCommune || 'RDC'})`).join(', ')}. Voulez-vous ajouter ces services au catalogue ?`,
            `Lelo, ba clients basɛngi misala ${pendingMissing.length} oyo ezangi : ${pendingMissing.map((m) => `${m.label} (${m.count}x na ${m.lastCommune || 'RDC'})`).join(', ')}. Olingi kobakisa misala oyo na catalogue ?`,
            `Today, clients requested ${pendingMissing.length} missing service(s): ${pendingMissing.map((m) => `${m.label} (${m.count}x in ${m.lastCommune || 'DRC'})`).join(', ')}. Would you like to add these services to the catalog?`,
            `Leo, wateja wameomba huduma ${pendingMissing.length} ambazo hazipo: ${pendingMissing.map((m) => `${m.label} (${m.count}x katika ${m.lastCommune || 'DRC'})`).join(', ')}. Ungependa kuongeza huduma hizi kwenye orodha?`,
            `Hoje, os clientes pediram ${pendingMissing.length} serviço(s) em falta: ${pendingMissing.map((m) => `${m.label} (${m.count}x em ${m.lastCommune || 'RDC'})`).join(', ')}. Deseja adicionar estes serviços ao catálogo?`,
            `Hoy, los clientes solicitaron ${pendingMissing.length} servicio(s) faltante(s): ${pendingMissing.map((m) => `${m.label} (${m.count}x en ${m.lastCommune || 'RDC'})`).join(', ')}. ¿Deseas añadir estos servicios al catálogo?`
          )
        : (() => {
            const activeDeptCount = (db.departments || []).filter((d) => d.active).length;
            return trRep(
              `Aucun nouveau service manquant en attente aujourd'hui : les ${activeDeptCount} départements couvrent toutes les recherches.`,
              `Mosala mosusu ya sika oyo ezangi ezali te lelo : bitape ${activeDeptCount} ekoki mpo na boluki nyonso.`,
              `No new missing services pending today: all ${activeDeptCount} departments cover every search.`,
              `Hakuna huduma mpya zinazokosekana leo: idara ${activeDeptCount} zinakidhi mahitaji yote.`,
              `Nenhum novo serviço em falta hoje: os ${activeDeptCount} departamentos cobrem todas as pesquisas.`,
              `No hay nuevos servicios faltantes hoy: los ${activeDeptCount} departamentos cubren todas las búsquedas.`
            );
          })()
      : trRep(
          `Rapport du jour : ${db.assistantMetrics?.helpedCount || 0} clients aidés, ${quotesAccepted} devis acceptés, ${pendingMissing.length} service(s) manquant(s) à valider, ${complaintsCount} plainte(s) ouverte(s), ${praisedExperts.length} expert(s) félicité(s).`,
          `Lapolo ya lelo : ba clients ${db.assistantMetrics?.helpedCount || 0} basungami, ba devis ${quotesAccepted} endimami, misala ${pendingMissing.length} ezangi, makambo ${complaintsCount} efungwami, ba experts ${praisedExperts.length} bapambolami.`,
          `Daily Report: ${db.assistantMetrics?.helpedCount || 0} clients helped, ${quotesAccepted} accepted quotes, ${pendingMissing.length} missing service(s) to review, ${complaintsCount} open complaint(s), ${praisedExperts.length} top-rated expert(s).`,
          `Ripoti ya leo: wateja ${db.assistantMetrics?.helpedCount || 0} wamesaidiwa, makadirio ${quotesAccepted} yamekubaliwa, huduma ${pendingMissing.length} zinakosekana, malalamiko ${complaintsCount} wazi, wataalamu ${praisedExperts.length} bora.`,
          `Relatório do dia: ${db.assistantMetrics?.helpedCount || 0} clientes ajudados, ${quotesAccepted} orçamentos aceites, ${pendingMissing.length} serviço(s) em falta, ${complaintsCount} reclamação(ões) em aberto, ${praisedExperts.length} especialista(s) elogiado(s).`,
          `Informe del día: ${db.assistantMetrics?.helpedCount || 0} clientes ayudados, ${quotesAccepted} presupuestos aceptados, ${pendingMissing.length} servicio(s) faltante(s), ${complaintsCount} queja(s) abierta(s), ${praisedExperts.length} experto(s) destacado(s).`
        );

    const dateLocale = lang === 'en' ? 'en-US' : lang === 'pt' ? 'pt-PT' : lang === 'es' ? 'es-ES' : lang === 'sw' ? 'sw-KE' : 'fr-FR';
    return {
      dateLabel: new Date().toLocaleDateString(dateLocale, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
      summaryCounts: {
        clientsHelped: db.assistantMetrics?.helpedCount || 0,
        quotesAccepted,
        missingServicesCount: pendingMissing.length,
        complaintsCount,
        praisedCount: praisedExperts.length,
        callsLoggedCount: (db.callLogs || []).length,
        voiceSearchCount: db.assistantMetrics?.voiceSearchCount || 0,
        photoSearchCount: db.assistantMetrics?.photoSearchCount || 0,
      },
      missingServices,
      uxFeedback,
      changesToday,
      praisedExperts,
      answerPrompt,
    };
  }

  app.get('/api/admin/nayo-report', requireAuth, requireRole('ADMIN'), (req, res) => {
    res.json({ report: buildDailyNayoReport(undefined, req.query?.lang) });
  });

  app.post('/api/admin/nayo-report/query', requireAuth, requireRole('ADMIN'), (req, res) => {
    const q = sanitizeText(req.body?.question, 240);
    res.json({ report: buildDailyNayoReport(q, req.body?.lang) });
  });

  app.post('/api/admin/nayo-report/add-missing-service', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const missingId = sanitizeText(req.body?.missingId, 60);
    const approve = Boolean(req.body?.approve);
    const departmentId = sanitizeText(req.body?.departmentId, 60) || 'dept-06';
    const list = db.assistantMetrics?.missingServiceRequests || [];
    const idx = list.findIndex((m) => m.id === missingId);
    if (idx === -1) {
      res.status(404).json({ error: 'Demande de service manquante introuvable.' });
      return;
    }
    const item = list[idx];
    if (approve) {
      const dept = db.departments.find((d) => d.id === departmentId) || db.departments[0];
      if (dept && !dept.services.some((s) => s.toLowerCase() === item.label.toLowerCase())) {
        dept.services.push(item.label);
      }
      item.addedToCatalog = true;
      addAdminLog('Ajout Service depuis Rapport NAYO', `${item.label} -> ${dept?.name || departmentId}`);
    } else {
      list.splice(idx, 1);
      addAdminLog('Refus Service Rapport NAYO', item.label);
    }
    saveDatabase();
    res.json({ report: buildDailyNayoReport(undefined, req.body?.lang), departments: db.departments, logs: db.adminLogs });
  });

  app.post('/api/admin/providers/:id/verify-tier', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const provider = db.providers.find((p) => p.id === req.params.id);
    if (!provider) {
      res.status(404).json({ error: 'Prestataire introuvable.' });
      return;
    }
    const owner = db.users.find((u) => u.id === provider.userId);
    if (typeof req.body?.idVerified === 'boolean') {
      provider.idVerified = req.body.idVerified;
    } else if (typeof req.body?.approve === 'boolean') {
      provider.idVerified = req.body.approve;
    }
    if (typeof req.body?.whatsappVerified === 'boolean') {
      provider.whatsappVerified = req.body.whatsappVerified;
      if (owner) owner.whatsappVerified = req.body.whatsappVerified;
    }
    const approve = typeof req.body?.approve === 'boolean' ? req.body.approve : Boolean(provider.idVerified);
    provider.verificationTier = approve ? 'VERIFIE' : 'NIVEAU_1';
    provider.verified = isExpertVerifiedStrict(provider, owner);
    addAdminLog(
      provider.verified ? 'Validation Badge Expert Vérifié (Photo + ID + WhatsApp)' : 'Mise à jour Vérification Expert',
      `${provider.name} (${provider.matricule || ''})`
    );
    saveDatabase();
    res.json({ provider, logs: db.adminLogs });
  });

  app.patch('/api/admin/exchange-rates', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const usdToCdf = Number(req.body?.usdToCdf);
    const eurToCdf = Number(req.body?.eurToCdf);
    if (!Number.isFinite(usdToCdf) || usdToCdf < 100 || usdToCdf > 1_000_000) {
      res.status(400).json({ error: 'Taux Dollar ($) invalide.', firestoreConfirmed: false });
      return;
    }
    if (!Number.isFinite(eurToCdf) || eurToCdf < 100 || eurToCdf > 1_000_000) {
      res.status(400).json({ error: 'Taux Euro (€) invalide.', firestoreConfirmed: false });
      return;
    }
    const firebaseIdToken = extractFirebaseIdTokenFromRequest(req);
    const actor = extractR32ActorFromRequest(req);
    const prevBundle = await resolveAuthoritativeR32Bundle(db, { firebaseIdToken });
    const nowIso = new Date().toISOString();
    const nextTaux = {
      id: 'taux' as const,
      usdToCdf: Math.round(usdToCdf),
      eurToCdf: Math.round(eurToCdf),
      updatedAt: nowIso,
      updatedAtIso: nowIso,
      updatedBy: actor.name,
    };

    const commitRes = await commitR32DocsWithAudit({
      primaryCollection: 'parametres',
      primaryDocId: 'taux',
      primaryPayload: nextTaux,
      settingKey: 'taux',
      settingLabel: 'Taux de change (USD/EUR -> CDF)',
      oldValue: `1$=${prevBundle.taux.usdToCdf} CDF | 1€=${prevBundle.taux.eurToCdf} CDF`,
      newValue: `1$=${nextTaux.usdToCdf} CDF | 1€=${nextTaux.eurToCdf} CDF`,
      actor,
      source: 'admin_exchange_rates_patch',
      firebaseIdToken,
    });

    if (!commitRes.ok) {
      res.status(commitRes.httpStatus || 503).json({
        error: commitRes.error || 'Enregistrement Firestore non confirmé.',
        code: commitRes.code,
        firestoreConfirmed: false,
      });
      return;
    }

    db.r32Taux = {
      id: 'taux',
      usdToCdf: nextTaux.usdToCdf,
      eurToCdf: nextTaux.eurToCdf,
      updatedAt: nowIso,
      updatedBy: actor.name,
    };
    db.exchangeRates = {
      usdToCdf: nextTaux.usdToCdf,
      eurToCdf: nextTaux.eurToCdf,
      updatedAt: nowIso,
    };
    addAdminLog(
      'Mise à jour Taux de Change (Firestore)',
      `1 $ = ${db.exchangeRates.usdToCdf} CDF · 1 € = ${db.exchangeRates.eurToCdf} CDF`
    );
    saveDatabase();
    res.json({
      exchangeRates: db.exchangeRates,
      stats: computePlatformStats(),
      logs: db.adminLogs,
      firestoreConfirmed: true,
      confirmedAtIso: commitRes.confirmedAtIso,
      kinshasaTime: commitRes.kinshasaTime,
      auditEntry: commitRes.auditEntry,
    });
  });

  app.post('/api/admin/providers/:id/action', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const provider = db.providers.find((p) => p.id === req.params.id);
    if (!provider) {
      res.status(404).json({ error: 'Prestataire / Entreprise introuvable.' });
      return;
    }
    const action = sanitizeText(req.body?.action, 30);
    const now = new Date();
    const days = db.subscriptionConfig.durationDays || 30;

    if (action === 'ACTIVER') {
      const end = new Date(now.getTime() + days * 86400000);
      const nowIso = now.toISOString();
      provider.subscriptionStatus = 'ACTIF';
      provider.subscriptionStartAt = nowIso;
      provider.subscriptionEndAt = end.toISOString();
      // Règle d'activation Boss #6 : activé par le Boss != vérifié
      provider.verified = false;
      provider.idVerified = false;
      provider.verificationTier = 'NIVEAU_1';
      provider.activationSource = 'MANUEL_BOSS';
      provider.activatedAt = nowIso;
      provider.activatedBy = 'Boss NAYOpro';
      const linkedUser = provider.userId ? db.users.find((u) => u.id === provider.userId) : undefined;
      if (linkedUser) {
        linkedUser.subscriptionStatus = 'ACTIF';
        linkedUser.subscriptionStartAt = nowIso;
        linkedUser.subscriptionEndAt = end.toISOString();
        linkedUser.activationSource = 'MANUEL_BOSS';
        linkedUser.activatedAt = nowIso;
        linkedUser.activatedBy = 'Boss NAYOpro';
      }
      for (const pay of db.payments) {
        if (pay.providerId === provider.id && pay.status === 'En attente') {
          pay.status = 'Validé';
          pay.validatedAt = nowIso;
        }
      }
      recordAccountActivationLog({
        targetUserId: provider.userId,
        targetProviderId: provider.id,
        targetName: provider.name,
        targetCategory: provider.accountCategory || 'EXPERT',
        source: 'MANUEL_BOSS',
        actorName: 'Boss NAYOpro',
        note: `Activation manuelle ${days} jours (sans badge vérifié)`,
      });
      addAdminLog(`Activation Abonnement ${days} jours`, `${provider.name} (${provider.commune})`);
    } else if (action === 'PROLONGER') {
      const baseTime =
        provider.subscriptionEndAt && Date.parse(provider.subscriptionEndAt) > now.getTime()
          ? Date.parse(provider.subscriptionEndAt)
          : now.getTime();
      const end = new Date(baseTime + days * 86400000);
      if (!provider.subscriptionStartAt) provider.subscriptionStartAt = now.toISOString();
      provider.subscriptionStatus = 'ACTIF';
      provider.subscriptionEndAt = end.toISOString();
      if (provider.activationSource !== 'AUTO_PAIEMENT' && provider.activationSource !== 'ADMIN_MANUAL') {
        provider.verified = false;
        provider.activationSource = 'MANUEL_BOSS';
      }
      recordAccountActivationLog({
        targetUserId: provider.userId,
        targetProviderId: provider.id,
        targetName: provider.name,
        targetCategory: provider.accountCategory || 'EXPERT',
        source: 'MANUEL_BOSS',
        actorName: 'Boss NAYOpro',
        note: `Prolongation manuelle +${days} jours`,
      });
      addAdminLog(`Prolongation Abonnement +${days} jours`, `${provider.name}`);
    } else if (action === 'SUSPENDRE') {
      provider.subscriptionStatus = 'SUSPENDU';
      addAdminLog('Suspension Profil', `${provider.name}`);
    } else if (action === 'DESACTIVER') {
      provider.subscriptionStatus = 'INACTIF';
      addAdminLog('Désactivation Profil', `${provider.name}`);
    } else {
      res.status(400).json({ error: 'Action admin inconnue.' });
      return;
    }

    saveDatabase();
    res.json({ provider, stats: computePlatformStats(), logs: db.adminLogs, payments: db.payments });
  });

  app.post('/api/admin/jobs/:id/action', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const job = db.jobs.find((j) => j.id === req.params.id);
    if (!job) {
      res.status(404).json({ error: "Offre d'emploi introuvable." });
      return;
    }
    const action = sanitizeText(req.body?.action, 20);
    if (action === 'VALIDER') job.status = 'VALIDÉE';
    else if (action === 'REFUSER') job.status = 'REFUSÉE';
    else if (action === 'SUSPENDRE') job.status = 'SUSPENDUE';
    else {
      res.status(400).json({ error: 'Action offre invalide.' });
      return;
    }
    addAdminLog(`Modération Offre (${job.status})`, `${job.title} — ${job.companyName}`);
    saveDatabase();
    res.json({ job, stats: computePlatformStats(), logs: db.adminLogs });
  });

  app.post('/api/admin/applicants/:id/action', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const targetId = sanitizeText(req.params.id, 80);
    const action = sanitizeText(req.body?.action, 20);
    if (action !== 'ACTIVER' && action !== 'SUSPENDRE') {
      res.status(400).json({ error: 'Action postulant invalide (ACTIVER ou SUSPENDRE).' });
      return;
    }

    const targetApp = db.applications.find(
      (a) => a.id === targetId || (a.matricule && a.matricule.toUpperCase() === targetId.toUpperCase())
    );
    const targetUser =
      db.users.find(
        (u) =>
          u.id === targetId ||
          (u.jobMatricule && u.jobMatricule.toUpperCase() === targetId.toUpperCase()) ||
          (targetApp?.candidateUserId && u.id === targetApp.candidateUserId)
      ) || null;

    if (!targetApp && !targetUser) {
      res.status(404).json({ error: 'Postulant Emploi introuvable.' });
      return;
    }

    const nextStatus = action === 'ACTIVER' ? ('ACTIF' as const) : ('EN ATTENTE' as const);
    let label = targetApp?.fullName || targetUser?.name || targetId;

    if (targetUser) {
      if (!targetUser.jobMatricule) {
        targetUser.jobMatricule = generateNextMatricule('JB');
      }
      targetUser.jobStatus = nextStatus;
      label = `${targetUser.name} (${targetUser.jobMatricule})`;
    }

    const matchMatricule = targetUser?.jobMatricule || targetApp?.matricule;
    for (const appItem of db.applications) {
      if (
        appItem.id === targetId ||
        (targetUser && appItem.candidateUserId === targetUser.id) ||
        (matchMatricule && appItem.matricule === matchMatricule)
      ) {
        appItem.paymentStatus = nextStatus;
        if (!appItem.matricule && matchMatricule) {
          appItem.matricule = matchMatricule;
        }
      }
    }

    addAdminLog(
      action === 'ACTIVER' ? 'Activation Postulant Emploi' : 'Mise en attente Postulant Emploi',
      label
    );
    saveDatabase();
    res.json({
      ok: true,
      users: db.users.map(sanitizeUser),
      applications: db.applications,
      stats: computePlatformStats(),
      logs: db.adminLogs,
    });
  });

  app.patch('/api/admin/subscription-config', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const cur = resolveSubscriptionConfig(db.subscriptionConfig);
    const categoryPricing = req.body?.categoryPricing
      ? sanitizeCategoryPricing(req.body.categoryPricing)
      : cur.categoryPricing;
    const nextExpert = req.body?.priceExpertCdf !== undefined ? Number(req.body.priceExpertCdf) : categoryPricing.EXPERT.C;
    const nextVendeur = req.body?.priceVendeurCdf !== undefined ? Number(req.body.priceVendeurCdf) : categoryPricing.VENDEUR.C;
    const nextFournisseur =
      req.body?.priceFournisseurCdf !== undefined ? Number(req.body.priceFournisseurCdf) : categoryPricing.FOURNISSEUR.C;
    const nextEntreprise =
      req.body?.priceEntrepriseCdf !== undefined ? Number(req.body.priceEntrepriseCdf) : categoryPricing.ENTREPRISE.C;
    const nextMonthly =
      req.body?.monthlyPriceCdf !== undefined ? Number(req.body.monthlyPriceCdf) : nextExpert;
    const days = req.body?.durationDays !== undefined ? Number(req.body.durationDays) : cur.durationDays;

    if (!Number.isFinite(nextMonthly) || nextMonthly < 500 || !Number.isFinite(days) || days < 1) {
      res.status(400).json({ error: 'Tarif ou durée invalide.', firestoreConfirmed: false });
      return;
    }

    const firebaseIdToken = extractFirebaseIdTokenFromRequest(req);
    const actor = extractR32ActorFromRequest(req);
    const prevBundle = await resolveAuthoritativeR32Bundle(db, { firebaseIdToken });
    const nowIso = new Date().toISOString();

    const nextUsd =
      req.body?.usdToCdf !== undefined && Number(req.body.usdToCdf) >= 100
        ? Math.round(Number(req.body.usdToCdf))
        : prevBundle.taux.usdToCdf;
    const nextEur =
      req.body?.eurToCdf !== undefined && Number(req.body.eurToCdf) >= 100
        ? Math.round(Number(req.body.eurToCdf))
        : prevBundle.taux.eurToCdf;

    const nextMpesaNumber =
      typeof req.body?.mpesaNumber === 'string' && sanitizeText(req.body.mpesaNumber, 40)
        ? sanitizeText(req.body.mpesaNumber, 40)
        : cur.mpesaNumber;
    const nextMpesaName =
      typeof req.body?.mpesaName === 'string' && sanitizeText(req.body.mpesaName, 80)
        ? sanitizeText(req.body.mpesaName, 80)
        : cur.mpesaName;
    const nextFreeUntilJan =
      typeof req.body?.freeUntilJanuary === 'boolean' ? req.body.freeUntilJanuary : cur.freeUntilJanuary;

    const nextPricingRates = {
      id: 'pricing_rates' as const,
      categoryPricing,
      usdToCdf: nextUsd,
      eurToCdf: nextEur,
      freeUntilJanuary: nextFreeUntilJan,
      mpesaNumber: nextMpesaNumber,
      mpesaName: nextMpesaName,
      updatedAt: nowIso,
      updatedAtIso: nowIso,
      updatedBy: actor.name,
    };

    const companionWrites: Array<{ collectionId: string; docId: string; payload: Record<string, unknown> }> = [
      {
        collectionId: 'parametres',
        docId: 'taux',
        payload: {
          id: 'taux',
          usdToCdf: nextUsd,
          eurToCdf: nextEur,
          updatedAt: nowIso,
          updatedAtIso: nowIso,
          updatedBy: actor.name,
        },
      },
    ];

    if (req.body?.globalMessage && typeof req.body.globalMessage === 'object') {
      const gm = req.body.globalMessage as Record<string, unknown>;
      companionWrites.push({
        collectionId: 'parametres',
        docId: 'global_message',
        payload: {
          id: 'global_message',
          title: sanitizeText(gm.title, 200) || prevBundle.global_message.title,
          subtitle: sanitizeText(gm.subtitle, 400) || prevBundle.global_message.subtitle,
          enabled: typeof gm.enabled === 'boolean' ? gm.enabled : prevBundle.global_message.enabled,
          updatedAt: nowIso,
          updatedAtIso: nowIso,
          updatedBy: actor.name,
        },
      });
    }

    const commitRes = await commitR32DocsWithAudit({
      primaryCollection: 'parametres',
      primaryDocId: 'pricing_rates',
      primaryPayload: nextPricingRates,
      companionWrites,
      settingKey: 'pricing_rates',
      settingLabel: 'Tarifs Abonnements + Taux',
      oldValue: `Expert=${prevBundle.pricing_rates.categoryPricing?.EXPERT?.C ?? cur.priceExpertCdf} · 1$=${prevBundle.taux.usdToCdf} CDF`,
      newValue: `Expert=${categoryPricing.EXPERT.C} · Vendeur=${categoryPricing.VENDEUR.C} · 1$=${nextUsd} | 1€=${nextEur}`,
      actor,
      source: 'admin_subscription_config_patch',
      firebaseIdToken,
    });

    if (!commitRes.ok) {
      res.status(commitRes.httpStatus || 503).json({
        error: commitRes.error || 'Enregistrement Firestore non confirmé.',
        code: commitRes.code,
        firestoreConfirmed: false,
      });
      return;
    }

    db.subscriptionConfig = {
      ...cur,
      monthlyPriceCdf: Math.round(nextMonthly),
      durationDays: Math.round(days),
      categoryPricing,
      priceExpertCdf: Math.max(500, Math.round(Number(nextExpert) || 10000)),
      priceVendeurCdf: Math.max(500, Math.round(Number(nextVendeur) || 10000)),
      priceFournisseurCdf: Math.max(500, Math.round(Number(nextFournisseur) || 15000)),
      priceEntrepriseCdf: Math.max(500, Math.round(Number(nextEntreprise) || 25000)),
      mpesaNumber: nextMpesaNumber,
      mpesaName: nextMpesaName,
      freeUntilJanuary: nextFreeUntilJan,
    };

    db.exchangeRates = {
      usdToCdf: nextUsd,
      eurToCdf: nextEur,
      updatedAt: nowIso,
    };
    db.r32PricingRates = {
      id: 'pricing_rates',
      categoryPricing,
      usdToCdf: nextUsd,
      eurToCdf: nextEur,
      freeUntilJanuary: nextFreeUntilJan,
      mpesaNumber: nextMpesaNumber,
      mpesaName: nextMpesaName,
      updatedAt: nowIso,
      updatedBy: actor.name,
    };
    db.r32Taux = {
      id: 'taux',
      usdToCdf: nextUsd,
      eurToCdf: nextEur,
      updatedAt: nowIso,
      updatedBy: actor.name,
    };

    addAdminLog(
      'Mise à jour PRIX + TAUX (Firestore)',
      `Expert=${categoryPricing.EXPERT.C} · Vendeur=${categoryPricing.VENDEUR.C} · Fournisseur=${categoryPricing.FOURNISSEUR.C} · Entreprise=${categoryPricing.ENTREPRISE.C} CDF | 1$=${db.exchangeRates.usdToCdf} | 1€=${db.exchangeRates.eurToCdf}`
    );
    saveDatabase();
    res.json({
      subscriptionConfig: resolveSubscriptionConfig(db.subscriptionConfig),
      exchangeRates: db.exchangeRates,
      logs: db.adminLogs,
      firestoreConfirmed: true,
      confirmedAtIso: commitRes.confirmedAtIso,
      kinshasaTime: commitRes.kinshasaTime,
      auditEntry: commitRes.auditEntry,
    });
  });

  // RÈGLE 19 : Sauvegarde du code, registre des versions et retour arrière contrôlé (Boss uniquement)
  const ensureBossOnlyCodeVersioning = (req: AuthenticatedRequest, res: import('express').Response): boolean => {
    if (!req.authUser || req.authUser.role !== 'ADMIN' || !req.authUser.isBoss || req.authUser.isClientPreview) {
      res.status(403).json({
        error: 'Accès refusé : le registre des versions et la restauration du code sont strictement réservés au Boss.',
      });
      return false;
    }
    return true;
  };

  app.get('/api/admin/code-versions', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    if (!ensureBossOnlyCodeVersioning(req, res)) return;
    const registry = readCodeVersionRegistry();
    const environment = getCodeVersioningEnvironment();
    res.json({
      ok: true,
      registry,
      environment,
    });
  });

  app.post('/api/admin/code-versions/checkpoint', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    if (!ensureBossOnlyCodeVersioning(req, res)) return;
    try {
      const versionId = sanitizeText(req.body?.versionId, 80);
      const label = sanitizeText(req.body?.label, 120);
      const rulesIncluded = sanitizeText(req.body?.rulesIncluded, 120) || 'Règles 1 à 19';
      const summary = sanitizeText(req.body?.summary, 500) || label;
      const rawStatus = sanitizeText(req.body?.status, 20);
      const status: CodeVersionStatus =
        rawStatus === 'stable' || rawStatus === 'en_test' || rawStatus === 'remplacee'
          ? rawStatus
          : 'en_test';
      const filesAffected = Array.isArray(req.body?.filesAffected)
        ? req.body.filesAffected.map((f: unknown) => sanitizeText(f, 200)).filter(Boolean).slice(0, 100)
        : [];
      const rulesRange = Array.isArray(req.body?.rulesRange)
        ? req.body.rulesRange.map((r: unknown) => sanitizeText(r, 16)).filter(Boolean).slice(0, 30)
        : [];
      const notes = sanitizeText(req.body?.notes, 500) || undefined;

      if (!versionId || !label) {
        res.status(400).json({ error: 'Identifiant de version et libellé requis.' });
        return;
      }

      const entry = createCodeRestorePoint({
        versionId,
        label,
        status,
        rulesIncluded,
        rulesRange,
        summary,
        filesAffected,
        createdBy: req.authUser?.email || 'Boss Admin',
        notes,
      });

      addAdminLog(
        'Point de restauration code (Règle 19)',
        `${entry.versionId} (${entry.status}) · ${entry.fileCount} fichiers code archivés`
      );
      saveDatabase();

      res.json({
        ok: true,
        entry,
        registry: readCodeVersionRegistry(),
      });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Échec de création du point de restauration code.',
      });
    }
  });

  app.get('/api/admin/code-versions/:versionId/diff', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    if (!ensureBossOnlyCodeVersioning(req, res)) return;
    try {
      const diff = computeDiffSinceVersion(String(req.params.versionId || ''));
      res.json(diff);
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Impossible de calculer les changements depuis cette version.',
      });
    }
  });

  app.patch('/api/admin/code-versions/:versionId/status', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    if (!ensureBossOnlyCodeVersioning(req, res)) return;
    try {
      const nextStatus = sanitizeText(req.body?.status, 20);
      if (nextStatus !== 'stable' && nextStatus !== 'en_test' && nextStatus !== 'remplacee') {
        res.status(400).json({ error: 'Statut invalide (attendu : stable, en_test ou remplacee).' });
        return;
      }
      const entry = updateCodeVersionStatus(String(req.params.versionId || ''), nextStatus);
      addAdminLog('Statut version code (Règle 19)', `${entry.versionId} → ${entry.status}`);
      saveDatabase();
      res.json({ ok: true, entry, registry: readCodeVersionRegistry() });
    } catch (err) {
      res.status(400).json({
        error: err instanceof Error ? err.message : 'Impossible de mettre à jour le statut de version.',
      });
    }
  });

  app.post('/api/admin/code-versions/:versionId/rollback', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    if (!ensureBossOnlyCodeVersioning(req, res)) return;
    if (req.body?.confirmRollback !== true) {
      res.status(400).json({
        error: 'Confirmation explicite du Boss requise après revue des changements récents.',
      });
      return;
    }
    const acknowledgedDiffHash = sanitizeText(req.body?.acknowledgedDiffHash, 64);
    if (!acknowledgedDiffHash) {
      res.status(400).json({
        error: 'Vous devez d’abord consulter la liste des changements récents (diff) avant tout retour arrière.',
      });
      return;
    }

    // RÈGLE 18 + RÈGLE 19 : Sauvegarde vérifiée des données AVANT tout retour arrière de code
    const preDataBackup = createPlatformBackup('AVANT_RETOUR_ARRIERE_CODE');
    if (!preDataBackup.verified || preDataBackup.status !== 'reussie') {
      res.status(409).json({
        error: 'Retour arrière annulé : la sauvegarde automatique préalable des données n’a pas pu être vérifiée.',
        preDataBackup,
      });
      return;
    }

    try {
      const result = executeControlledCodeRollback({
        versionId: String(req.params.versionId || ''),
        acknowledgedDiffHash,
        executedBy: req.authUser?.email || 'Boss Admin',
      });
      addAdminLog(
        'Retour arrière code contrôlé (Règle 19)',
        `Restauré vers ${result.restoredVersionId} (${result.restoredFilesCount} fichiers) · Données intactes · Sauvegarde préalable : ${preDataBackup.filename}`
      );
      saveDatabase();
      res.json({
        ok: true,
        ...result,
        preDataBackup: {
          id: preDataBackup.id,
          filename: preDataBackup.filename,
          verified: preDataBackup.verified,
          createdAt: preDataBackup.createdAt,
        },
      });
    } catch (err) {
      res.status(409).json({
        error: err instanceof Error ? err.message : 'Retour arrière du code impossible.',
      });
    }
  });

  // =========================================================================
  // RÈGLE 23 — PROTECTION DE LA BASE (AUDIT IDENTITÉ, PHOTOGRAPHIE, TEST ISOLÉ)
  // =========================================================================
  app.get('/api/admin/rule23/audit', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res) => {
    try {
      const includeLiveProbes = String(req.query?.probeLive || '') === '1';
      const report = await buildRule23ServerAuditReport({ includeLiveProbes });
      res.json(report);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur lors de l’audit Règle 23.',
      });
    }
  });

  app.post('/api/admin/rule23/test-restore', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    if (!req.authUser?.isBoss && req.authUser?.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès réservé au Boss Administrateur.' });
      return;
    }
    try {
      const result = runRule23IsolatedRestoreSelfTest();
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Échec du test isolé TEST REGLE 23.',
      });
    }
  });

  // =========================================================================
  // RÈGLE 27 — RESTAURATION, INTÉGRITÉ SHA-256 & EXERCICE ISOLÉ DE RÉCUPÉRATION
  // =========================================================================
  app.get('/api/admin/rule27/inventory', requireAuth, requireRole('ADMIN'), (_req, res) => {
    try {
      res.json(buildRule27InventoryReport());
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur lors de l’inventaire Règle 27.',
      });
    }
  });

  app.post('/api/admin/rule27/test-recovery', requireAuth, requireRole('ADMIN'), (req: AuthenticatedRequest, res) => {
    if (!req.authUser?.isBoss && req.authUser?.role !== 'ADMIN') {
      res.status(403).json({ error: 'Accès réservé au Boss Administrateur.' });
      return;
    }
    try {
      res.json(runRule27IsolatedRecoverySelfTest());
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Échec du test isolé TEST REGLE 27.',
      });
    }
  });

  // =========================================================================
  // RÈGLE 28 — CENTRE DE CONTRÔLE ADMIN (MESURES RÉELLES, ZÉRO FAUX INDICATEUR)
  // =========================================================================
  app.get('/api/admin/rule28/control-center', requireAuth, requireRole('ADMIN'), async (_req, res) => {
    try {
      const report = await buildRule28ControlCenterReport();
      res.json(report);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Erreur lors de la mesure du Centre de contrôle Règle 28.',
      });
    }
  });

  // Calcul scrypt réservé exclusivement au Boss Firebase vérifié :
  // soit UID Fondateur (1ckQjksRUlgsa59HWMDQI3qRVPu2), soit email Boss vérifié (email_verified=true) + fiche Firestore /admins/{uid} ADMIN.
  // Le jeton et codeSecret ne sont JAMAIS journalisés ni conservés côté serveur.
  app.post('/api/admin/auth-lookup/hash-scrypt', async (req, res) => {
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : '';
    const headerTokenRaw = req.headers['x-firebase-id-token'];
    const customHeaderToken =
      typeof headerTokenRaw === 'string' ? headerTokenRaw.trim() : '';
    const rawFirebaseToken = bearerToken || customHeaderToken;

    const authCheck = await authorizeHashScryptCaller(rawFirebaseToken);
    if (!authCheck.allowed) {
      res.status(403).json({
        error: authCheck.error,
        code: authCheck.code,
        receivedSub: authCheck.receivedSub,
      });
      return;
    }

    const rawItems = Array.isArray(req.body?.items) ? req.body.items : [];
    if (rawItems.length === 0 || rawItems.length > 50) {
      res.status(400).json({ error: 'Liste d’éléments à hacher invalide (1 à 50 éléments).' });
      return;
    }

    const results: Array<{ userId: string; secretHash: string; passwordHash: string }> = [];
    for (const entry of rawItems) {
      const userId =
        entry && typeof entry === 'object' && typeof (entry as { userId?: unknown }).userId === 'string'
          ? (entry as { userId: string }).userId.trim()
          : '';
      const rawCode =
        entry && typeof entry === 'object' && typeof (entry as { codeSecret?: unknown }).codeSecret === 'string'
          ? (entry as { codeSecret: string }).codeSecret.trim()
          : '';
      if (!userId || userId.length > 128 || rawCode.length < 4 || rawCode.length > 64) {
        res.status(400).json({ error: 'Paramètres userId/codeSecret invalides.' });
        return;
      }
      const computedHash = hashPassword(rawCode);
      results.push({
        userId,
        secretHash: computedHash,
        passwordHash: computedHash,
      });
    }

    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.json({ ok: true, hashes: results });
  });
}

export type HashScryptAuthCheckResult =
  | { allowed: true; uid: string; authMode: 'boss_uid' | 'boss_email_admin_doc' }
  | { allowed: false; code: string; error: string; receivedSub: string | null };

export async function authorizeHashScryptCaller(
  rawFirebaseToken: string,
  deps?: {
    verifyToken?: (token: string) => Promise<{ uid: string; email: string; emailVerified: boolean }>;
    checkAdminDoc?: (uid: string, token: string) => Promise<boolean>;
  }
): Promise<HashScryptAuthCheckResult> {
  const token = String(rawFirebaseToken || '').trim();
  if (!token) {
    console.warn('[auth_lookup/hash-scrypt] Refus: code=MISSING_TOKEN sub=none');
    return {
      allowed: false,
      code: 'MISSING_TOKEN',
      error: 'Jeton Firebase ID manquant. Reconnectez-vous en tant qu’Admin Firebase.',
      receivedSub: null,
    };
  }

  const verifyFn = deps?.verifyToken || verifyFirebaseIdTokenStrict;
  let verified: { uid: string; email: string; emailVerified: boolean };
  try {
    verified = await verifyFn(token);
  } catch (err) {
    const code = err instanceof FirebaseTokenVerifyError ? err.code : 'TOKEN_VERIFY_FAILED';
    const receivedSub = err instanceof FirebaseTokenVerifyError ? err.receivedSub : null;
    const message =
      err instanceof FirebaseTokenVerifyError
        ? err.message
        : 'Vérification du jeton Firebase échouée.';
    console.warn(`[auth_lookup/hash-scrypt] Refus: code=${code} sub=${receivedSub || 'none'}`);
    return {
      allowed: false,
      code,
      error: `${message} [${code}]`,
      receivedSub,
    };
  }

  if (verified.uid === BOSS_UID) {
    return { allowed: true, uid: verified.uid, authMode: 'boss_uid' };
  }

  // Même périmètre sécurisé que firestore.rules (isAdmin) + exigence stricte email Boss vérifié par Google
  if (verified.emailVerified && isBossEmail(verified.email)) {
    const checkAdminDocFn = deps?.checkAdminDoc || verifyFirestoreAdminDocExists;
    const hasAdminDoc = await checkAdminDocFn(verified.uid, token);
    if (hasAdminDoc) {
      console.warn(
        `[auth_lookup/hash-scrypt] Autorisé via email Boss vérifié + /admins/{uid}: sub=${verified.uid}`
      );
      return { allowed: true, uid: verified.uid, authMode: 'boss_email_admin_doc' };
    }
    console.warn(`[auth_lookup/hash-scrypt] Refus: code=ADMIN_DOC_MISSING sub=${verified.uid}`);
    return {
      allowed: false,
      code: 'ADMIN_DOC_MISSING',
      error: `Accès refusé [ADMIN_DOC_MISSING] : UID reçu (${verified.uid}) différent de ${BOSS_UID} et fiche /admins/${verified.uid} (role=ADMIN) absente ou illisible.`,
      receivedSub: verified.uid,
    };
  }

  console.warn(`[auth_lookup/hash-scrypt] Refus: code=UID_NOT_BOSS sub=${verified.uid}`);
  return {
    allowed: false,
    code: 'UID_NOT_BOSS',
    error: `Accès refusé [UID_NOT_BOSS] : compte non autorisé (UID reçu : ${verified.uid}).`,
    receivedSub: verified.uid,
  };
}
