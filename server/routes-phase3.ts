import fs from 'node:fs';
import path from 'node:path';
import type { Express, Request, Response } from 'express';
import { addAdminLog, expireOutdatedSubscriptions, getDb, recordTraceability, saveDatabase } from './store.ts';
import {
  type AuthenticatedRequest,
  checkPublicActionRateLimit,
  getClientIp,
  readServerFirebaseConfig,
  requireAuth,
  requireRole,
  sanitizeText,
} from './serverContext.ts';
import { writeCielOuvertTableToFirestore } from './cielOuvertFirestore.ts';
import {
  firestoreListCollectionPageWithServiceAccount,
  hasFirebaseServiceAccountConfigured,
} from './firebaseServiceAccount.ts';
import { firestoreValueToJs } from './r32SettingsFirestore.ts';

const PII_FIELD_GROUPS = {
  phone_whatsapp: ['phone', 'telephone', 'whatsapp'],
  email: ['email'],
  adresse: ['avenue', 'parcelNumber', 'address'],
  kyc: [
    'idDocumentDataUrl',
    'regulatedCertDataUrl',
    'diplomaDocUrl',
    'verificationVideoDataUrl',
    'idDocPhotoUrl',
    'voterCardRef',
    'vehicleDocsDataUrl',
  ],
} as const;

const PRIVATE_PII_FIELDS = [
  ...PII_FIELD_GROUPS.phone_whatsapp,
  ...PII_FIELD_GROUPS.email,
  ...PII_FIELD_GROUPS.adresse,
  ...PII_FIELD_GROUPS.kyc,
] as const;

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

function findPresentPiiFields(record: Record<string, unknown>): string[] {
  const found: string[] = [];
  for (const field of PRIVATE_PII_FIELDS) {
    const val = record[field];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      found.push(field);
    }
  }
  return found;
}

function summarizePiiRecords(records: Array<Record<string, unknown>>) {
  const fieldCounts: Record<string, number> = {};
  const byGroup = { phone_whatsapp: 0, email: 0, adresse: 0, kyc: 0 };
  const byStatus: Record<string, number> = {};
  let affectedDocuments = 0;

  for (const r of records) {
    const hits = findPresentPiiFields(r);
    if (hits.length === 0) continue;
    affectedDocuments += 1;
    const st = String(r.subscriptionStatus || r.status || 'INCONNU');
    byStatus[st] = (byStatus[st] || 0) + 1;
    for (const f of hits) {
      fieldCounts[f] = (fieldCounts[f] || 0) + 1;
    }
    for (const [groupName, fields] of Object.entries(PII_FIELD_GROUPS) as Array<
      [keyof typeof PII_FIELD_GROUPS, readonly string[]]
    >) {
      if (hits.some((f) => fields.includes(f))) {
        byGroup[groupName] += 1;
      }
    }
  }

  return {
    totalScanned: records.length,
    affectedDocuments,
    byGroup,
    byStatus,
    fieldCounts,
  };
}

async function scanFirestoreCollectionPiiReadOnly(
  projectId: string,
  databaseId: string,
  collectionName: 'experts' | 'entreprises'
) {
  const records: Array<Record<string, unknown>> = [];
  let pageToken = '';
  let pages = 0;
  do {
    pages += 1;
    const page = await firestoreListCollectionPageWithServiceAccount({
      projectId,
      databaseId,
      collectionId: collectionName,
      pageSize: 200,
      pageToken: pageToken || undefined,
      timeoutMs: 8000,
    });
    if (!page.ok) {
      return {
        ok: false,
        code: page.code,
        error: page.message,
        ...summarizePiiRecords([]),
      };
    }
    for (const doc of page.documents) {
      const converted: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(doc.fields || {})) {
        const jsVal = firestoreValueToJs(v);
        if (jsVal !== undefined && jsVal !== null && String(jsVal).trim() !== '') {
          // Zéro valeur personnelle stockée : présence booléenne uniquement
          converted[k] = '[PRESENT]';
        }
      }
      records.push(converted);
    }
    pageToken = page.nextPageToken || '';
  } while (pageToken && pages < 50);

  return {
    ok: true,
    truncated: Boolean(pageToken),
    ...summarizePiiRecords(records),
  };
}

function normalizeLookupCode(raw: unknown): string {
  return sanitizeText(raw, 60).replace(/\s+/g, '').toUpperCase();
}

export function registerPhase3Routes(app: Express): void {
  // =========================================================================
  // 1. OUTIL LECTURE SEULE : AUDIT DES ANCIENS CHAMPS PRIVÉS (experts/entreprises)
  //    Zéro modification, zéro suppression, zéro valeur personnelle affichée.
  // =========================================================================
  app.get(
    '/api/admin/audit/legacy-pii-readonly',
    requireAuth,
    requireRole('ADMIN'),
    async (_req: AuthenticatedRequest, res: Response) => {
      const db = getDb();
      const providers = Array.isArray(db.providers) ? db.providers : [];
      const expertRecords = providers
        .filter(
          (p) =>
            String(p.accountCategory || '').toUpperCase() === 'EXPERT' ||
            (String(p.accountType || '').toUpperCase() !== 'ENTREPRISE' &&
              String(p.accountCategory || '').toUpperCase() !== 'ENTREPRISE')
        )
        .map((p) => p as unknown as Record<string, unknown>);
      const entrepriseRecords = providers
        .filter(
          (p) =>
            String(p.accountCategory || '').toUpperCase() === 'ENTREPRISE' ||
            String(p.accountType || '').toUpperCase() === 'ENTREPRISE'
        )
        .map((p) => p as unknown as Record<string, unknown>);

      const localAllSummary = summarizePiiRecords(providers.map((p) => p as unknown as Record<string, unknown>));
      const localExpertsSummary = summarizePiiRecords(expertRecords);
      const localEntreprisesSummary = summarizePiiRecords(entrepriseRecords);

      const byCategory: Record<string, number> = {};
      for (const p of providers) {
        if (findPresentPiiFields(p as unknown as Record<string, unknown>).length === 0) continue;
        const cat = String(p.accountCategory || p.accountType || 'INCONNU');
        byCategory[cat] = (byCategory[cat] || 0) + 1;
      }

      const hasServiceAccount = hasFirebaseServiceAccountConfigured();
      const fbCfg = readServerFirebaseConfig();
      let liveFirestoreScan: Record<string, unknown> = {
        configured: hasServiceAccount,
        scanned: false,
        note: 'FIREBASE_SERVICE_ACCOUNT_JSON / BASE64 non configuré : ce rapport couvre la base serveur locale uniquement.',
      };

      if (hasServiceAccount && fbCfg?.projectId && fbCfg?.databaseId) {
        const [expertsFs, entreprisesFs] = await Promise.all([
          scanFirestoreCollectionPiiReadOnly(fbCfg.projectId, fbCfg.databaseId, 'experts'),
          scanFirestoreCollectionPiiReadOnly(fbCfg.projectId, fbCfg.databaseId, 'entreprises'),
        ]);
        liveFirestoreScan = {
          configured: true,
          scanned: Boolean(expertsFs.ok || entreprisesFs.ok),
          projectId: fbCfg.projectId,
          databaseId: fbCfg.databaseId,
          experts: expertsFs,
          entreprises: entreprisesFs,
          totalAffectedDocuments:
            (expertsFs.affectedDocuments || 0) + (entreprisesFs.affectedDocuments || 0),
          note:
            expertsFs.ok && entreprisesFs.ok
              ? 'Audit Firestore distant effectué en lecture seule (aucune écriture ni suppression).'
              : 'Audit Firestore distant partiel : vérifiez les droits de lecture du compte de service.',
        };
      }

      res.json({
        mode: 'READ_ONLY',
        modificationsMade: 0,
        deletionsMade: 0,
        scannedAt: new Date().toISOString(),
        checkedFields: [...PRIVATE_PII_FIELDS],
        checkedFieldGroups: PII_FIELD_GROUPS,
        localServerDb: {
          totalProvidersScanned: providers.length,
          affectedDocuments: localAllSummary.affectedDocuments,
          byCategory,
          byStatus: localAllSummary.byStatus,
          byGroup: localAllSummary.byGroup,
          fieldCounts: localAllSummary.fieldCounts,
          experts: localExpertsSummary,
          entreprises: localEntreprisesSummary,
        },
        liveFirestoreScan,
      });
    }
  );

  // =========================================================================
  // 1b. STATUT PRÉPARATION SAUVEGARDE OPTION A (BUCKET GCS + VERSIONING + 30J + MENSUEL)
  //     Lecture seule : aucune clé demandée ni exposée.
  // =========================================================================
  app.get(
    '/api/admin/backup/option-a-status',
    requireAuth,
    requireRole('ADMIN'),
    (_req: AuthenticatedRequest, res: Response) => {
      const fbCfg = readServerFirebaseConfig();
      const lifecyclePath = path.resolve(process.cwd(), 'scripts', 'gcs-backup-lifecycle-option-a.json');
      const scriptPath = path.resolve(process.cwd(), 'scripts', 'firestore-export-option-a.sh');
      const guidePath = path.resolve(process.cwd(), 'docs', 'SAUVEGARDE_OPTION_A.md');
      let lifecycleSummary: Record<string, unknown> | null = null;
      if (fs.existsSync(lifecyclePath)) {
        try {
          lifecycleSummary = JSON.parse(fs.readFileSync(lifecyclePath, 'utf8')) as Record<string, unknown>;
        } catch {
          lifecycleSummary = null;
        }
      }
      const bucketConfigured = Boolean(process.env.BACKUP_BUCKET_NAME?.trim());

      res.json({
        option: 'OPTION_A_CLOUD_STORAGE',
        mode: 'DEV_PREPARED_READ_ONLY',
        projectId: fbCfg?.projectId || 'curious-creek-9drm3',
        databaseId:
          fbCfg?.databaseId ||
          'ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a',
        bucketConfiguredInEnv: bucketConfigured,
        filesReady: {
          lifecycleJson: fs.existsSync(lifecyclePath),
          exportScript: fs.existsSync(scriptPath),
          setupGuide: fs.existsSync(guidePath),
        },
        policySpec: {
          dailyPrefix: 'daily/',
          dailyRetentionDays: 30,
          monthlyPrefix: 'monthly/',
          monthlyStorageClassAfter30Days: 'ARCHIVE',
          versioningRequired: true,
          noncurrentVersionsKeep: 3,
          noncurrentDeleteAfterDays: 30,
        },
        lifecycleRulesCount: Array.isArray((lifecycleSummary?.lifecycle as { rule?: unknown[] })?.rule)
          ? ((lifecycleSummary!.lifecycle as { rule: unknown[] }).rule).length
          : 0,
      });
    }
  );

  // =========================================================================
  // 2. CORBEILLE DES VENDEURS EXPIRÉS (ADMIN) — AUCUNE SUPPRESSION AUTOMATIQUE
  // =========================================================================
  app.get(
    '/api/admin/expired-sellers-trash',
    requireAuth,
    requireRole('ADMIN'),
    (_req: AuthenticatedRequest, res: Response) => {
      const db = getDb();
      expireOutdatedSubscriptions();
      const now = Date.now();

      const expiredProviders = (db.providers || [])
        .filter((p) => p.subscriptionStatus === 'EXPIRÉ')
        .map((p) => {
          const trashedAt = p.trashedAt || p.subscriptionEndAt || null;
          const retainUntil =
            p.trashRetainUntil ||
            (trashedAt ? new Date(Date.parse(trashedAt) + NINETY_DAYS_MS).toISOString() : null);
          const daysRemaining = retainUntil
            ? Math.max(0, Math.ceil((Date.parse(retainUntil) - now) / 86_400_000))
            : 90;
          const materialsCount = (db.materials || []).filter((m) => m.sellerId === p.id).length;
          const commerceProductsCount = (db.commerceProducts || []).filter((cp) => cp.sellerId === p.userId).length;
          return {
            kind: 'provider' as const,
            id: p.id,
            name: p.name,
            matricule: p.matricule || '',
            accountCategory: p.accountCategory || p.accountType,
            commune: p.commune,
            province: p.province || 'Kinshasa',
            materialsCount: materialsCount + commerceProductsCount,
            trashedAt,
            trashRetainUntil: retainUntil,
            daysRemaining,
            autoDeleteEnabled: false,
            pastRetentionWindow: retainUntil ? Date.parse(retainUntil) <= now : false,
          };
        });

      const expiredTables = (db.cielOuvertTables || [])
        .filter((t) => t.status === 'EXPIRE')
        .map((t) => {
          const trashedAt = t.trashedAt || t.expiresAt || null;
          const retainUntil =
            t.trashRetainUntil ||
            (trashedAt ? new Date(Date.parse(trashedAt) + NINETY_DAYS_MS).toISOString() : null);
          const daysRemaining = retainUntil
            ? Math.max(0, Math.ceil((Date.parse(retainUntil) - now) / 86_400_000))
            : 90;
          const ordersCount = (db.cielOuvertOrders || []).filter((o) => o.tableId === t.id).length;
          return {
            kind: 'table' as const,
            id: t.id,
            tableNumber: t.tableNumber,
            name: t.sellerName,
            matricule: t.sellerMatricule || '',
            commune: t.commune,
            province: t.province || 'Kinshasa',
            productsCount: Array.isArray(t.products) ? t.products.length : 0,
            ordersCount,
            trashedAt,
            trashRetainUntil: retainUntil,
            daysRemaining,
            autoDeleteEnabled: false,
            pastRetentionWindow: retainUntil ? Date.parse(retainUntil) <= now : false,
          };
        });

      res.json({
        autoDeletePolicy: 'DISABLED',
        retentionGuidanceDays: 90,
        expiredProviders,
        expiredTables,
        totals: {
          providers: expiredProviders.length,
          tables: expiredTables.length,
          total: expiredProviders.length + expiredTables.length,
        },
      });
    }
  );

  // Restauration / renouvellement manuel d'un vendeur ou d'une table expirée depuis la Corbeille
  app.post(
    '/api/admin/expired-sellers-trash/:kind/:id/restore',
    requireAuth,
    requireRole('ADMIN'),
    async (req: AuthenticatedRequest, res: Response) => {
      const kind = sanitizeText(req.params.kind, 20).toLowerCase();
      const targetId = sanitizeText(req.params.id, 128);
      const rawDays = Number(req.body?.durationDays ?? 30);
      const durationDays = Number.isFinite(rawDays) ? Math.max(1, Math.min(365, Math.round(rawDays))) : 30;
      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      const nextEndIso = new Date(nowMs + durationDays * 86_400_000).toISOString();
      const db = getDb();

      if (kind === 'provider') {
        const provider = (db.providers || []).find((p) => p.id === targetId);
        if (!provider) {
          res.status(404).json({ error: 'Vendeur / prestataire introuvable dans la corbeille.' });
          return;
        }
        const prev = {
          subscriptionStatus: provider.subscriptionStatus,
          subscriptionEndAt: provider.subscriptionEndAt,
          trashedAt: provider.trashedAt,
          trashRetainUntil: provider.trashRetainUntil,
        };
        provider.subscriptionStatus = 'ACTIF';
        provider.subscriptionStartAt = nowIso;
        provider.subscriptionEndAt = nextEndIso;
        provider.trashedAt = null;
        provider.trashRetainUntil = null;
        provider.activatedAt = nowIso;
        provider.activatedBy = req.authUser?.email || 'Admin NAYOpro';
        if (!saveDatabase(db)) {
          Object.assign(provider, prev);
          res.status(503).json({ error: 'Impossible de sauvegarder la restauration. Aucune modification conservée.' });
          return;
        }
        addAdminLog(
          'Restauration vendeur depuis Corbeille',
          `${provider.name} (${provider.matricule || provider.id}) réactivé pour ${durationDays} jour(s).`,
          req.authUser?.email || 'Admin NAYOpro',
          getClientIp(req)
        );
        recordTraceability({
          category: 'ABONNEMENT',
          actorUserId: req.authUser?.id,
          actorName: req.authUser?.email || 'Admin NAYOpro',
          actorMatricule: 'ADMIN-NAYO',
          targetName: provider.name,
          summary: `Restauration manuelle depuis la corbeille (${durationDays} j).`,
          refCode: provider.matricule || provider.id,
        });
        res.json({ ok: true, kind: 'provider', id: provider.id, subscriptionEndAt: nextEndIso });
        return;
      }

      if (kind === 'table') {
        const table = (db.cielOuvertTables || []).find((t) => t.id === targetId);
        if (!table) {
          res.status(404).json({ error: 'Table Ciel Ouvert introuvable dans la corbeille.' });
          return;
        }
        const prev = {
          status: table.status,
          expiresAt: table.expiresAt,
          trashedAt: table.trashedAt,
          trashRetainUntil: table.trashRetainUntil,
          expiredReason: table.expiredReason,
        };
        table.status = 'ACTIF';
        table.expiresAt = nextEndIso;
        table.trashedAt = null;
        table.trashRetainUntil = null;
        table.expiredReason = null;
        table.validatedAt = nowIso;
        table.validatedBy = req.authUser?.email || 'Admin NAYOpro';
        if (!saveDatabase(db)) {
          Object.assign(table, prev);
          res.status(503).json({ error: 'Impossible de sauvegarder la restauration de la table.' });
          return;
        }
        await writeCielOuvertTableToFirestore(table);
        addAdminLog(
          'Restauration table Ciel Ouvert depuis Corbeille',
          `${table.tableNumber} (${table.sellerName}) réactivée pour ${durationDays} jour(s).`,
          req.authUser?.email || 'Admin NAYOpro',
          getClientIp(req)
        );
        res.json({ ok: true, kind: 'table', id: table.id, tableNumber: table.tableNumber, expiresAt: nextEndIso });
        return;
      }

      res.status(400).json({ error: 'Type de restauration invalide (attendu : provider ou table).' });
    }
  );

  // =========================================================================
  // 3. RECHERCHE CLIENT PAR CODE EXACT (achat / retrait / facture)
  //    Permet de retrouver un vendeur expiré en Corbeille pendant 3 mois.
  //    Ne liste JAMAIS tous les vendeurs expirés publiquement.
  // =========================================================================
  app.post('/api/public/expired-seller-lookup', (req: Request, res: Response) => {
    const ip = getClientIp(req);
    const rate = checkPublicActionRateLimit(`expired-lookup:${ip}`, 10, 15 * 60 * 1000);
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(rate.retryAfterSec));
      res.status(429).json({
        error: 'Trop de recherches effectuées. Veuillez patienter quelques minutes.',
      });
      return;
    }

    const code = normalizeLookupCode(req.body?.code);
    if (code.length < 4) {
      res.status(400).json({
        error: 'Veuillez saisir un code d’achat, de retrait ou de facture valide (minimum 4 caractères).',
      });
      return;
    }

    const db = getDb();
    expireOutdatedSubscriptions();

    // 1) Commandes & factures Ciel Ouvert
    const coOrder = (db.cielOuvertOrders || []).find(
      (o) =>
        normalizeLookupCode(o.pickupCode) === code ||
        normalizeLookupCode(o.orderNumber) === code ||
        normalizeLookupCode(o.invoiceNumber) === code
    );
    if (coOrder) {
      const table = (db.cielOuvertTables || []).find((t) => t.id === coOrder.tableId);
      const isExpired = table?.status === 'EXPIRE';
      res.json({
        found: true,
        source: 'CIEL_OUVERT',
        seller: {
          name: table?.sellerName || coOrder.sellerName,
          matricule: table?.sellerMatricule || coOrder.sellerMatricule || '',
          tableNumber: table?.tableNumber || coOrder.tableNumber,
          province: table?.province || 'Kinshasa',
          commune: table?.commune || '',
          status: table?.status || 'INCONNU',
          inTrash: Boolean(isExpired),
          trashedAt: table?.trashedAt || null,
          trashRetainUntil: table?.trashRetainUntil || null,
          photoUrl: table?.sellerPhotoUrl || '',
          photos: Array.isArray(table?.photos) ? table.photos.slice(0, 6) : [],
          contactPhone: coOrder.sellerPhone || table?.sellerPhone || '',
        },
        orderSummary: {
          orderNumber: coOrder.orderNumber,
          invoiceNumber: coOrder.invoiceNumber,
          productName: coOrder.productName,
          quantity: coOrder.quantity,
          totalAmountCdf: coOrder.totalAmountCdf,
          paymentStatus: coOrder.paymentStatus,
          createdAt: coOrder.createdAt,
        },
        note: isExpired
          ? 'Ce vendeur est actuellement expiré et conservé en corbeille (aucune suppression définitive automatique) pour suivi de commande et renouvellement.'
          : 'Ce vendeur est actif sur Ciel Ouvert.',
      });
      return;
    }

    // 2) Commandes Marché (matériaux)
    const matOrder = (db.materialOrders || []).find(
      (o) => normalizeLookupCode(o.orderNumber) === code
    );
    if (matOrder) {
      const mat = (db.materials || []).find((m) => m.id === matOrder.materialId);
      const provider = mat ? (db.providers || []).find((p) => p.id === mat.sellerId) : undefined;
      const isExpired = provider?.subscriptionStatus === 'EXPIRÉ';
      res.json({
        found: true,
        source: 'MARCHE',
        seller: {
          name: provider?.name || mat?.supplier || 'Vendeur Marché',
          matricule: provider?.matricule || '',
          province: provider?.province || matOrder.province,
          commune: provider?.commune || matOrder.commune,
          status: provider?.subscriptionStatus || 'INCONNU',
          inTrash: Boolean(isExpired),
          trashedAt: provider?.trashedAt || null,
          trashRetainUntil: provider?.trashRetainUntil || null,
          photoUrl: provider?.avatarDataUrl || provider?.photoUrl || '',
          photos: Array.isArray(provider?.workPhotos) ? provider.workPhotos.slice(0, 6) : [],
          contactPhone: provider?.phone || provider?.whatsapp || mat?.sellerPhone || '',
        },
        orderSummary: {
          orderNumber: matOrder.orderNumber,
          productName: matOrder.materialName,
          quantity: matOrder.quantity,
          totalAmountCdf: matOrder.totalCdf,
          paymentStatus: matOrder.status,
          createdAt: matOrder.createdAt,
        },
        note: isExpired
          ? 'Ce vendeur est actuellement expiré et conservé en corbeille (aucune suppression définitive automatique).'
          : 'Fiche vendeur retrouvée.',
      });
      return;
    }

    // 3) Factures générales
    const inv = (db.invoices || []).find(
      (i) => normalizeLookupCode(i.invoiceNumber) === code
    );
    if (inv) {
      const provider = (db.providers || []).find((p) => p.id === inv.providerId);
      const isExpired = provider?.subscriptionStatus === 'EXPIRÉ';
      res.json({
        found: true,
        source: 'FACTURE',
        seller: {
          name: provider?.name || inv.providerName,
          matricule: provider?.matricule || inv.providerMatricule || '',
          province: provider?.province || 'Kinshasa',
          commune: provider?.commune || '',
          status: provider?.subscriptionStatus || 'INCONNU',
          inTrash: Boolean(isExpired),
          trashedAt: provider?.trashedAt || null,
          trashRetainUntil: provider?.trashRetainUntil || null,
          photoUrl: provider?.avatarDataUrl || provider?.photoUrl || '',
          photos: Array.isArray(provider?.workPhotos) ? provider.workPhotos.slice(0, 6) : [],
          contactPhone: inv.providerPhone || provider?.phone || '',
        },
        orderSummary: {
          invoiceNumber: inv.invoiceNumber,
          productName: inv.service,
          quantity: inv.quantity || 1,
          totalAmountCdf: inv.amountCdf,
          paymentStatus: inv.locked ? 'VERROUILLÉE' : 'EN_COURS',
          createdAt: inv.createdAt,
        },
        note: isExpired
          ? 'Ce vendeur est actuellement expiré et conservé en corbeille.'
          : 'Facture retrouvée.',
      });
      return;
    }

    res.status(404).json({
      found: false,
      error: 'Aucun achat ni facture correspondant à ce code n’a été trouvé.',
    });
  });
}
