import crypto from 'node:crypto';
import type { Express } from 'express';
import { addAdminLog, getDb, hashPassword, saveDatabase, sanitizePublicProvider, type StoredPostAccessCode } from './store.ts';
import type {
  BillboardAd,
  DocumentAuthenticityResult,
  EmployeeActivityLog,
  EmployeeDossier,
  EmployeePaymentRecord,
  HierarchyReportRecord,
  IdentityDocumentType,
  IdentityVerificationRecord,
  StaffHierarchyLevel,
  StaffPostRecord,
  StaffPostScope,
  StaffRoleCode,
} from '../src/types.ts';
import { normalizeKinshasaPhone } from '../src/lib/geo.ts';
import {
  type EmployeeAuthenticatedRequest,
  type AuthenticatedRequest,
  VALID_ID_DOC_TYPES,
  analyzeDocumentServerAuthenticity,
  checkAuthRateLimit,
  checkPublicActionRateLimit,
  clearAuthFailures,
  employeeSessionActivity,
  extractEmployeeTokenFromReq,
  generateNextPostAccessCode,
  getClientIp,
  getNextTargetRoleForReport,
  isSafeAttachmentDataUrl,
  isSafeRemoteMediaUrl,
  normalizeSearchStr,
  optionalAuth,
  recordAuthFailure,
  recordPatronSecurityAlert,
  requireAuth,
  requireEmployeeAuth,
  requireRole,
  sanitizeAccessCodePublic,
  sanitizeText,
  signEmployeeToken,
  triggerAutomaticBackup,
} from './serverContext.ts';
import { verifyPassword } from './store.ts';

export function registerEmployeeRoutes(app: Express): void {
  // ---------------------------------------------------------------------------
  // ANTI-IA / DETECTION FAUX DOCUMENTS, HIERARCHIE 9 NIVEAUX, CODES D'ACCES & VERIFICATION IDENTITE
  // ---------------------------------------------------------------------------
  app.post('/api/documents/analyze-authenticity', async (req, res) => {
    const ip = getClientIp(req);
    const rate = checkPublicActionRateLimit(`docauth:${ip}`, 40, 10 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({ error: 'Trop de vérifications. Veuillez patienter un instant.' });
      return;
    }
    const dataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
    const docKind = req.body?.docKind === 'DIPLOMA' ? 'DIPLOMA' : 'IDENTITY';
    const clientSignals = Array.isArray(req.body?.clientSignals)
      ? req.body.clientSignals.map((s: unknown) => sanitizeText(s, 60)).filter(Boolean)
      : [];
    if (!dataUrl || dataUrl.length > 5_200_000) {
      res.status(400).json({ error: 'Document manquant ou trop volumineux.' });
      return;
    }
    const result = await analyzeDocumentServerAuthenticity(dataUrl, docKind, clientSignals);
    res.json(result);
  });

  app.post('/api/identity-verifications/submit', optionalAuth, (req: AuthenticatedRequest, res) => {
    const ip = getClientIp(req);
    const rate = checkPublicActionRateLimit(`idv:${ip}`, 20, 10 * 60 * 1000);
    if (!rate.allowed) {
      res.status(429).json({ error: 'Trop de soumissions. Patientez.' });
      return;
    }
    const db = getDb();
    const idDocPhotoUrl = isSafeAttachmentDataUrl(req.body?.idDocPhotoUrl) || isSafeRemoteMediaUrl(req.body?.idDocPhotoUrl);
    if (!idDocPhotoUrl) {
      res.status(400).json({ error: "Photo de pièce d'identité requise." });
      return;
    }
    const authResult = req.body?.authenticity as DocumentAuthenticityResult | undefined;
    if (authResult?.verdict === 'DOCUMENT_NON_AUTHENTIQUE') {
      res.status(400).json({
        error: 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL',
      });
      return;
    }
    const idDocTypeRaw = sanitizeText(req.body?.idDocType, 40).toUpperCase() as IdentityDocumentType;
    const idDocType: IdentityDocumentType = VALID_ID_DOC_TYPES.includes(idDocTypeRaw)
      ? idDocTypeRaw
      : 'CARTE_ELECTEUR';
    const accountTypeRaw = sanitizeText(req.body?.accountType, 20).toUpperCase();
    const accountType: IdentityVerificationRecord['accountType'] =
      accountTypeRaw === 'VENDEUR' ||
      accountTypeRaw === 'FOURNISSEUR' ||
      accountTypeRaw === 'ENTREPRISE' ||
      accountTypeRaw === 'EMPLOYE'
        ? accountTypeRaw
        : 'EXPERT';
    const now = new Date().toISOString();
    const rec: IdentityVerificationRecord = {
      id: `idv-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      userId: sanitizeText(req.body?.userId, 80) || req.authUser?.id || undefined,
      providerId: sanitizeText(req.body?.providerId, 80) || undefined,
      matricule: sanitizeText(req.body?.matricule, 40) || undefined,
      fullName: sanitizeText(req.body?.fullName, 120) || 'Membre NAYOPRO',
      phone: sanitizeText(req.body?.phone, 40) || '',
      email: sanitizeText(req.body?.email, 120) || undefined,
      accountType,
      province: sanitizeText(req.body?.province, 60) || 'Kinshasa',
      commune: sanitizeText(req.body?.commune, 60) || 'Gombe',
      addressExact: sanitizeText(req.body?.addressExact, 160) || undefined,
      idDocType,
      idDocPhotoUrl,
      diplomaDocUrl: isSafeAttachmentDataUrl(req.body?.diplomaDocUrl) || isSafeRemoteMediaUrl(req.body?.diplomaDocUrl),
      diplomaAutoVerified: Boolean(req.body?.diplomaAutoVerified),
      authenticity: authResult || {
        verdict: 'DOCUMENT_AUTHENTIQUE',
        confidence: 0.8,
        message: 'DOCUMENT AUTHENTIQUE',
        signals: ['VERIFIED_ON_SUBMIT'],
        checkedBy: 'CLIENT_HEURISTICS',
        checkedAt: now,
      },
      status: 'EN_ATTENTE',
      submittedAt: now,
      updatedAt: now,
    };
    db.identityVerifications.unshift(rec);
    saveDatabase();
    res.status(201).json({ record: rec });
  });

  // Authentification Employé (Code d'accès du Poste + Mot de passe fixé par le Patron)
  app.post('/api/employee/login', (req, res) => {
    const ip = getClientIp(req);
    const rateKey = `emp:${ip}`;
    const limit = checkAuthRateLimit(rateKey);
    if (!limit.allowed) {
      res.setHeader('Retry-After', String(limit.retryAfterSec));
      res.status(429).json({ error: 'Trop de tentatives. Réessayez plus tard.' });
      return;
    }
    const accessCodeRaw = sanitizeText(req.body?.accessCode, 40).toUpperCase().replace(/\s+/g, '');
    const passwordRaw = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!accessCodeRaw || !passwordRaw) {
      res.status(400).json({ error: "Veuillez saisir votre Code d'Accès et votre mot de passe." });
      return;
    }
    const db = getDb();
    const codeRec = db.postAccessCodes.find((c) => c.accessCode.toUpperCase() === accessCodeRaw);
    if (!codeRec) {
      recordAuthFailure(rateKey);
      res.status(401).json({ error: "Code d'Accès inconnu." });
      return;
    }
    if (codeRec.status !== 'ACTIF') {
      recordPatronSecurityAlert({
        actorName: codeRec.employeeName,
        actorRoleCode: codeRec.roleCode,
        accessCode: codeRec.accessCode,
        attemptedAction: `Tentative de connexion avec un Code d'Accès ${codeRec.status}`,
      });
      res.status(403).json({
        error: "Code d'Accès bloqué ou révoqué par le Patron NAYOPRO.",
        code: 'EMPLOYEE_ACCESS_REVOKED',
      });
      return;
    }
    if (!verifyPassword(passwordRaw, codeRec.passwordHash)) {
      recordAuthFailure(rateKey);
      res.status(401).json({ error: 'Mot de passe employé incorrect.' });
      return;
    }
    const dossier = db.employeeDossiers.find((d) => d.id === codeRec.dossierId);
    const post = db.staffPosts.find((p) => p.id === codeRec.postId);
    if (!dossier || dossier.status !== 'ACTIF' || !post || post.status === 'DESACTIVE') {
      res.status(403).json({ error: 'Compte employé ou poste suspendu par le Patron.' });
      return;
    }
    clearAuthFailures(rateKey);
    const now = new Date().toISOString();
    codeRec.lastLoginAt = now;
    db.employeeActivityLogs.unshift({
      id: `elog-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      accessCode: codeRec.accessCode,
      dossierId: dossier.id,
      employeeName: dossier.fullName,
      roleCode: post.roleCode,
      cityOrCountry: post.cityOrCountry,
      actionType: 'CONNEXION',
      detail: `Connexion réussie au poste ${post.title} (${post.cityOrCountry})`,
      createdAt: now,
    });
    if (db.employeeActivityLogs.length > 500) {
      db.employeeActivityLogs = db.employeeActivityLogs.slice(0, 500);
    }
    saveDatabase();

    const { token } = signEmployeeToken({
      dossierId: dossier.id,
      postId: post.id,
      accessCodeId: codeRec.id,
      accessCode: codeRec.accessCode,
      roleCode: post.roleCode,
      hierarchyLevel: post.hierarchyLevel,
      cityOrCountry: post.cityOrCountry,
    });
    res.json({
      token,
      session: {
        dossierId: dossier.id,
        postId: post.id,
        postTitle: post.title,
        employeeName: dossier.fullName,
        roleCode: post.roleCode,
        hierarchyLevel: post.hierarchyLevel,
        cityOrCountry: post.cityOrCountry,
        accessCode: codeRec.accessCode,
        phone: dossier.phone,
        delegatedAuth: db.patronDelegatedAuth,
        loginAt: now,
      },
    });
  });

  app.post('/api/employee/logout', (req, res) => {
    const payload = extractEmployeeTokenFromReq(req);
    if (payload) {
      employeeSessionActivity.delete(payload.jti);
      const db = getDb();
      const dossier = db.employeeDossiers.find((d) => d.id === payload.dossierId);
      db.employeeActivityLogs.unshift({
        id: `elog-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
        accessCode: payload.accessCode,
        dossierId: payload.dossierId,
        employeeName: dossier?.fullName || payload.accessCode,
        roleCode: payload.roleCode,
        cityOrCountry: payload.cityOrCountry,
        actionType: 'DECONNEXION',
        detail: sanitizeText(req.body?.reason, 120) || 'Déconnexion session employé',
        createdAt: new Date().toISOString(),
      });
      saveDatabase();
    }
    res.json({ ok: true });
  });

  app.get('/api/employee/workspace', requireEmployeeAuth, (req: EmployeeAuthenticatedRequest, res) => {
    const emp = req.employeeAuth!;
    const db = getDb();
    const post = db.staffPosts.find((p) => p.id === emp.postId)!;
    const dossier = db.employeeDossiers.find((d) => d.id === emp.dossierId)!;
    const del = db.patronDelegatedAuth;

    const myReports = db.hierarchyReports.filter((r) => r.authorDossierId === emp.dossierId);
    let inboxReports: HierarchyReportRecord[] = [];
    if (emp.roleCode === 'DIRECTEUR_ADJOINT') {
      inboxReports = db.hierarchyReports.filter(
        (r) =>
          r.authorRoleCode === 'DIRECTEUR_NATIONAL_RDC' ||
          r.authorRoleCode === 'DIRECTEUR_INTERNATIONAL' ||
          r.targetRoleCode === 'DIRECTEUR_ADJOINT'
      );
    } else if (emp.roleCode === 'SECRETAIRE_GENERALE') {
      inboxReports = db.hierarchyReports.filter((r) => r.authorRoleCode !== 'SECRETAIRE_GENERALE');
    } else if (emp.roleCode === 'DIRECTEUR_NATIONAL_RDC') {
      inboxReports = db.hierarchyReports.filter((r) => r.authorRoleCode === 'DIRECTEUR_PROVINCIAL');
    } else if (emp.roleCode === 'DIRECTEUR_INTERNATIONAL') {
      inboxReports = db.hierarchyReports.filter(
        (r) =>
          r.authorRoleCode === 'DELEGUE_COMMERCIAL' &&
          !/kinshasa|lubumbashi|goma|matadi|kisangani|mbuji|bukavu/i.test(r.cityOrCountry)
      );
    } else if (emp.roleCode === 'DIRECTEUR_PROVINCIAL') {
      inboxReports = db.hierarchyReports.filter((r) => r.authorRoleCode === 'DELEGUE_COMMERCIAL');
    } else if (emp.roleCode === 'DELEGUE_COMMERCIAL') {
      inboxReports = db.hierarchyReports.filter((r) => r.authorRoleCode === 'AGENT_TERRAIN');
    }

    // Données strictement cloisonnées par poste (jamais de mot de passe, code site, ou coffre Patron)
    const cityNorm = normalizeSearchStr(emp.cityOrCountry);
    const cityExperts =
      emp.roleCode === 'DELEGUE_COMMERCIAL'
        ? db.providers
            .filter(
              (p) =>
                normalizeSearchStr(p.commune).includes(cityNorm) ||
                normalizeSearchStr(p.province || '').includes(cityNorm) ||
                cityNorm.includes(normalizeSearchStr(p.commune))
            )
            .slice(0, 60)
            .map((p) => sanitizePublicProvider(p))
        : [];

    const accountantFinances =
      emp.roleCode === 'COMPTABLE_FINANCIER'
        ? {
            recentPayments: db.payments.slice(0, 80).map((pay) => ({
              id: pay.id,
              providerName: pay.providerName,
              matricule: pay.matricule,
              operator: pay.operator,
              amountCdf: pay.amountCdf,
              status: pay.status,
              transactionRef: pay.transactionRef,
              createdAt: pay.createdAt,
            })),
            employeePayouts: db.employeePayments.slice(0, 50),
          }
        : null;

    const marketingData =
      emp.roleCode === 'MARKETING'
        ? {
            ads: db.billboardAds.slice(0, 50).map((ad) => ({
              id: ad.id,
              title: ad.title,
              status: ad.status,
              vues_totales: ad.vues_totales ?? ad.vues ?? 0,
              actions_click: ad.actions_click ?? ad.clics_voir ?? 0,
              mediaType: ad.mediaType,
              photoDataUrl: ad.photoDataUrl,
              imageUrl: ad.imageUrl,
            })),
          }
        : null;

    const receptionistData =
      emp.roleCode === 'RECEPTIONNISTE'
        ? {
            recentCalls: db.callLogs.slice(0, 40),
            recentMessages: db.contactMessages.slice(0, 40),
          }
        : null;

    let identityQueue: IdentityVerificationRecord[] = [];
    if (
      (emp.roleCode === 'DIRECTEUR_ADJOINT' && del.directeurAdjointCanValidateIds) ||
      (emp.roleCode === 'SECRETAIRE_GENERALE' && del.secretaireCanPrepareIdList)
    ) {
      identityQueue = db.identityVerifications.slice(0, 120);
    } else if (emp.roleCode === 'DELEGUE_COMMERCIAL' && del.delegueCanVerifyCityIds) {
      identityQueue = db.identityVerifications.filter(
        (idv) =>
          normalizeSearchStr(idv.commune).includes(cityNorm) ||
          normalizeSearchStr(idv.province).includes(cityNorm) ||
          cityNorm.includes(normalizeSearchStr(idv.commune))
      );
    }

    res.json({
      session: {
        dossierId: dossier.id,
        postId: post.id,
        postTitle: post.title,
        employeeName: dossier.fullName,
        roleCode: post.roleCode,
        hierarchyLevel: post.hierarchyLevel,
        cityOrCountry: post.cityOrCountry,
        accessCode: emp.accessCode,
        phone: dossier.phone,
        delegatedAuth: del,
      },
      post: {
        id: post.id,
        title: post.title,
        roleCode: post.roleCode,
        hierarchyLevel: post.hierarchyLevel,
        scope: post.scope,
        cityOrCountry: post.cityOrCountry,
        description: post.description,
      },
      myReports,
      inboxReports,
      cityExperts,
      accountantFinances,
      marketingData,
      receptionistData,
      identityQueue,
      mySalaryPayments: db.employeePayments.filter((p) => p.dossierId === emp.dossierId),
    });
  });

  app.post('/api/employee/activity', requireEmployeeAuth, (req: EmployeeAuthenticatedRequest, res) => {
    const emp = req.employeeAuth!;
    const db = getDb();
    const actionTypeRaw = sanitizeText(req.body?.actionType, 30).toUpperCase();
    const actionType: EmployeeActivityLog['actionType'] =
      actionTypeRaw === 'ENVOI_RAPPORT' || actionTypeRaw === 'ACTION_METIER' || actionTypeRaw === 'TENTATIVE_BLOQUEE'
        ? actionTypeRaw
        : 'CLIC';
    db.employeeActivityLogs.unshift({
      id: `elog-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      accessCode: emp.accessCode,
      dossierId: emp.dossierId,
      employeeName: emp.employeeName,
      roleCode: emp.roleCode,
      cityOrCountry: emp.cityOrCountry,
      actionType,
      detail: sanitizeText(req.body?.detail, 240) || 'Action interface employé',
      createdAt: new Date().toISOString(),
    });
    if (db.employeeActivityLogs.length > 500) {
      db.employeeActivityLogs = db.employeeActivityLogs.slice(0, 500);
    }
    saveDatabase();
    res.json({ ok: true });
  });

  app.post('/api/employee/security-breach', requireEmployeeAuth, (req: EmployeeAuthenticatedRequest, res) => {
    const emp = req.employeeAuth!;
    const attemptedAction = sanitizeText(req.body?.attemptedAction, 240) || 'Tentative d’ouverture Vue Boss / Code du site / Paramètres';
    recordPatronSecurityAlert({
      actorName: emp.employeeName,
      actorRoleCode: emp.roleCode,
      accessCode: emp.accessCode,
      attemptedAction,
      severity: 'CRITIQUE',
    });
    const db = getDb();
    db.employeeActivityLogs.unshift({
      id: `elog-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      accessCode: emp.accessCode,
      dossierId: emp.dossierId,
      employeeName: emp.employeeName,
      roleCode: emp.roleCode,
      cityOrCountry: emp.cityOrCountry,
      actionType: 'TENTATIVE_BLOQUEE',
      detail: attemptedAction,
      createdAt: new Date().toISOString(),
    });
    saveDatabase();
    res.status(403).json({
      error: 'VUE BOSS - NON AUTORISÉE',
      alertSentToPatron: true,
    });
  });

  app.post('/api/employee/reports', requireEmployeeAuth, (req: EmployeeAuthenticatedRequest, res) => {
    const emp = req.employeeAuth!;
    const title = sanitizeText(req.body?.title, 140);
    const summary = sanitizeText(req.body?.summary, 2000);
    if (!title || !summary) {
      res.status(400).json({ error: 'Titre et résumé du rapport journalier requis.' });
      return;
    }
    const db = getDb();
    const now = new Date().toISOString();
    const targetRoleCode = getNextTargetRoleForReport(emp.roleCode);
    const report: HierarchyReportRecord = {
      id: `hrep-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      authorDossierId: emp.dossierId,
      authorName: emp.employeeName,
      authorRoleCode: emp.roleCode,
      authorLevel: emp.hierarchyLevel,
      cityOrCountry: emp.cityOrCountry,
      targetRoleCode,
      title,
      summary,
      metrics: req.body?.metrics && typeof req.body.metrics === 'object' ? req.body.metrics : undefined,
      photoProofDataUrl: isSafeAttachmentDataUrl(req.body?.photoProofDataUrl),
      status: 'SOUMIS',
      createdAt: now,
      updatedAt: now,
    };
    db.hierarchyReports.unshift(report);
    db.employeeActivityLogs.unshift({
      id: `elog-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      accessCode: emp.accessCode,
      dossierId: emp.dossierId,
      employeeName: emp.employeeName,
      roleCode: emp.roleCode,
      cityOrCountry: emp.cityOrCountry,
      actionType: 'ENVOI_RAPPORT',
      detail: `Rapport journalier envoyé vers ${targetRoleCode} : ${title}`,
      createdAt: now,
    });
    saveDatabase();
    res.status(201).json({ report });
  });

  app.post('/api/employee/reports/consolidate', requireEmployeeAuth, (req: EmployeeAuthenticatedRequest, res) => {
    const emp = req.employeeAuth!;
    if (emp.roleCode !== 'SECRETAIRE_GENERALE') {
      recordPatronSecurityAlert({
        actorName: emp.employeeName,
        actorRoleCode: emp.roleCode,
        accessCode: emp.accessCode,
        attemptedAction: 'Tentative de consolidation rapport Patron sans rôle Secrétaire Générale',
      });
      res.status(403).json({ error: 'Réservé uniquement à la Secrétaire Générale.' });
      return;
    }
    const reportIds = Array.isArray(req.body?.reportIds)
      ? req.body.reportIds.map((id: unknown) => sanitizeText(id, 80)).filter(Boolean)
      : [];
    const title = sanitizeText(req.body?.title, 160) || `Rapport Journalier Consolidé — ${new Date().toLocaleDateString('fr-FR')}`;
    const summary = sanitizeText(req.body?.summary, 4000);
    if (!summary) {
      res.status(400).json({ error: 'Résumé consolidé requis pour le Patron.' });
      return;
    }
    const db = getDb();
    const now = new Date().toISOString();
    for (const r of db.hierarchyReports) {
      if (reportIds.includes(r.id) && r.status === 'SOUMIS') {
        r.status = 'VU_SUPERVISEUR';
        r.updatedAt = now;
      }
    }
    const consolidated: HierarchyReportRecord = {
      id: `hrep-patron-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      authorDossierId: emp.dossierId,
      authorName: emp.employeeName,
      authorRoleCode: 'SECRETAIRE_GENERALE',
      authorLevel: 3,
      cityOrCountry: emp.cityOrCountry,
      targetRoleCode: 'PATRON_FONDATEUR',
      title,
      summary,
      consolidatedReportIds: reportIds,
      status: 'CONSOLIDE_SECRETAIRE',
      createdAt: now,
      updatedAt: now,
    };
    db.hierarchyReports.unshift(consolidated);
    saveDatabase();
    res.status(201).json({ report: consolidated });
  });

  app.post('/api/employee/marketing/ad', requireEmployeeAuth, (req: EmployeeAuthenticatedRequest, res) => {
    const emp = req.employeeAuth!;
    if (emp.roleCode !== 'MARKETING') {
      res.status(403).json({ error: 'Action réservée au poste Marketing.' });
      return;
    }
    const title = sanitizeText(req.body?.title, 140);
    const photoUrl = isSafeAttachmentDataUrl(req.body?.photoDataUrl) || isSafeRemoteMediaUrl(req.body?.photoDataUrl);
    if (!title || !photoUrl) {
      res.status(400).json({ error: 'Titre et photo requis.' });
      return;
    }
    const db = getDb();
    const now = new Date().toISOString();
    const ad: BillboardAd = {
      id: `ad-mkt-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      title,
      description: sanitizeText(req.body?.description, 400) || `Campagne publiée par ${emp.employeeName} (Marketing)`,
      photoDataUrl: photoUrl,
      imageUrl: photoUrl,
      mediaUrl: photoUrl,
      mediaType: 'PHOTO',
      position: 'HAUT',
      durationDays: 7,
      targetScope: 'RDC',
      targetProvince: 'Kinshasa',
      status: 'ACTIVE',
      isFounderAd: false,
      providerId: `emp-${emp.dossierId}`,
      providerName: emp.employeeName,
      accountCategory: 'ENTREPRISE',
      providerCommune: emp.cityOrCountry || 'Kinshasa',
      providerRating: 5,
      targetBlock: 'experts',
      visualKey: 'marketing-custom',
      amountCdf: 0,
      operator: 'M-Pesa',
      transactionRef: `MKT-${Date.now()}`,
      startAt: now,
      endAt: null,
      vues_totales: 0,
      actions_click: 0,
      createdAt: now,
    };
    db.billboardAds.unshift(ad);
    saveDatabase();
    res.status(201).json({ ad });
  });

  app.post('/api/employee/identity-verifications/:id/decision', requireEmployeeAuth, (req: EmployeeAuthenticatedRequest, res) => {
    const emp = req.employeeAuth!;
    const db = getDb();
    const del = db.patronDelegatedAuth;
    const rec = db.identityVerifications.find((r) => r.id === req.params.id);
    if (!rec) {
      res.status(404).json({ error: 'Dossier identité introuvable.' });
      return;
    }
    const action = sanitizeText(req.body?.decision, 30).toUpperCase();
    if (action === 'SUPPRIMER' || action === 'DELETE') {
      recordPatronSecurityAlert({
        actorName: emp.employeeName,
        actorRoleCode: emp.roleCode,
        accessCode: emp.accessCode,
        attemptedAction: `Tentative de suppression document identité (${rec.fullName})`,
      });
      res.status(403).json({ error: 'Interdit : aucun employé ne peut supprimer un document stocké.' });
      return;
    }
    const empDossier = db.employeeDossiers.find((d) => d.id === emp.dossierId);
    if (empDossier && rec.phone && empDossier.phone && normalizeKinshasaPhone(rec.phone) === normalizeKinshasaPhone(empDossier.phone)) {
      recordPatronSecurityAlert({
        actorName: emp.employeeName,
        actorRoleCode: emp.roleCode,
        accessCode: emp.accessCode,
        attemptedAction: 'Tentative d’auto-validation de sa propre identité',
      });
      res.status(403).json({ error: 'Auto-validation interdite.' });
      return;
    }
    const allowedDga = emp.roleCode === 'DIRECTEUR_ADJOINT' && del.directeurAdjointCanValidateIds;
    const allowedSec = emp.roleCode === 'SECRETAIRE_GENERALE' && del.secretaireCanPrepareIdList;
    const allowedDelegue =
      emp.roleCode === 'DELEGUE_COMMERCIAL' &&
      del.delegueCanVerifyCityIds &&
      (normalizeSearchStr(rec.commune).includes(normalizeSearchStr(emp.cityOrCountry)) ||
        normalizeSearchStr(emp.cityOrCountry).includes(normalizeSearchStr(rec.commune)));

    if (!allowedDga && !allowedSec && !allowedDelegue) {
      recordPatronSecurityAlert({
        actorName: emp.employeeName,
        actorRoleCode: emp.roleCode,
        accessCode: emp.accessCode,
        attemptedAction: `Tentative validation identité sans autorisation Patron (${rec.fullName})`,
      });
      res.status(403).json({ error: 'Autorisation du Patron requise pour valider cette identité.' });
      return;
    }
    if (action !== 'VALIDE' && action !== 'REFUSE' && action !== 'NOUVELLE_PHOTO_DEMANDEE') {
      res.status(400).json({ error: 'Décision invalide.' });
      return;
    }
    const now = new Date().toISOString();
    rec.status = action;
    rec.validatedByName = emp.employeeName;
    rec.validatedByRole = emp.roleCode;
    rec.validatedAt = now;
    rec.rejectionReason = action === 'VALIDE' ? undefined : sanitizeText(req.body?.reason, 200);
    rec.updatedAt = now;

    if (rec.providerId) {
      const prov = db.providers.find((p) => p.id === rec.providerId);
      if (prov) {
        prov.idVerified = action === 'VALIDE';
        if (action === 'VALIDE' && prov.diplomaAutoVerified !== false) {
          prov.verificationTier = prov.verified ? 'NIVEAU_2' : prov.verificationTier;
        }
      }
    }
    saveDatabase();
    res.json({ record: rec });
  });

  // ---------------------------------------------------------------------------
  // ROUTES EXCLUSIVES PATRON NAYOPRO (FULL POWER)
  // ---------------------------------------------------------------------------
  app.get('/api/admin/hierarchy/overview', requireAuth, requireRole('ADMIN'), (_req, res) => {
    const db = getDb();
    res.json({
      posts: db.staffPosts,
      dossiers: db.employeeDossiers,
      accessCodes: db.postAccessCodes.map(sanitizeAccessCodePublic),
      activityLogs: db.employeeActivityLogs.slice(0, 200),
      reports: db.hierarchyReports,
      payments: db.employeePayments,
      identityVerifications: db.identityVerifications,
      delegatedAuth: db.patronDelegatedAuth,
      securityAlerts: db.patronSecurityAlerts,
    });
  });

  app.post('/api/admin/hierarchy/posts', requireAuth, requireRole('ADMIN'), (req, res) => {
    const title = sanitizeText(req.body?.title, 120);
    const roleCode = sanitizeText(req.body?.roleCode, 40).toUpperCase() as StaffRoleCode;
    const scopeRaw = sanitizeText(req.body?.scope, 30).toUpperCase() as StaffPostScope;
    const scope: StaffPostScope =
      scopeRaw === 'NATIONAL' || scopeRaw === 'INTERNATIONAL' || scopeRaw === 'PROVINCIAL' ? scopeRaw : 'VILLE';
    const cityOrCountry = sanitizeText(req.body?.cityOrCountry, 120) || 'Kinshasa';
    const salaryCdf = Math.max(0, Number(req.body?.salaryCdf) || 0);
    const slotsCount = Math.max(1, Math.min(200, Number(req.body?.slotsCount) || 1));
    const description = sanitizeText(req.body?.description, 500) || '';
    const levelMap: Record<StaffRoleCode, StaffHierarchyLevel> = {
      PATRON_FONDATEUR: 1,
      DIRECTEUR_ADJOINT: 2,
      SECRETAIRE_GENERALE: 3,
      DIRECTEUR_INTERNATIONAL: 4,
      DIRECTEUR_NATIONAL_RDC: 5,
      DIRECTEUR_PROVINCIAL: 6,
      DELEGUE_COMMERCIAL: 7,
      COMPTABLE_FINANCIER: 8,
      MARKETING: 9,
      RECEPTIONNISTE: 9,
      AGENT_TERRAIN: 9,
    };
    const safeRole: StaffRoleCode = levelMap[roleCode] ? roleCode : 'DELEGUE_COMMERCIAL';
    if (!title) {
      res.status(400).json({ error: 'Nom du poste requis.' });
      return;
    }
    const db = getDb();
    const now = new Date().toISOString();
    const post: StaffPostRecord = {
      id: `vp-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      title,
      roleCode: safeRole,
      hierarchyLevel: levelMap[safeRole],
      scope,
      cityOrCountry,
      salaryCdf,
      description,
      slotsCount,
      status: 'VIDE',
      createdAt: now,
      updatedAt: now,
    };
    db.staffPosts.unshift(post);
    addAdminLog('CRÉATION POSTE HIÉRARCHIQUE', `${post.title} (${post.cityOrCountry})`);
    saveDatabase();
    res.status(201).json({ post, posts: db.staffPosts });
  });

  app.patch('/api/admin/hierarchy/posts/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const post = db.staffPosts.find((p) => p.id === req.params.id);
    if (!post) {
      res.status(404).json({ error: 'Poste introuvable.' });
      return;
    }
    if (typeof req.body?.title === 'string' && req.body.title.trim()) post.title = sanitizeText(req.body.title, 120);
    if (typeof req.body?.cityOrCountry === 'string') post.cityOrCountry = sanitizeText(req.body.cityOrCountry, 120) || post.cityOrCountry;
    if (req.body?.salaryCdf !== undefined) post.salaryCdf = Math.max(0, Number(req.body.salaryCdf) || 0);
    if (typeof req.body?.description === 'string') post.description = sanitizeText(req.body.description, 500);
    if (req.body?.slotsCount !== undefined) post.slotsCount = Math.max(1, Math.min(200, Number(req.body.slotsCount) || 1));
    if (req.body?.scope === 'NATIONAL' || req.body?.scope === 'INTERNATIONAL' || req.body?.scope === 'PROVINCIAL' || req.body?.scope === 'VILLE') {
      post.scope = req.body.scope;
    }
    if (req.body?.status === 'VIDE' || req.body?.status === 'OCCUPE' || req.body?.status === 'DESACTIVE') {
      post.status = req.body.status;
    }
    post.updatedAt = new Date().toISOString();
    addAdminLog('MODIFICATION POSTE', `${post.title} (${post.status})`);
    saveDatabase();
    res.json({ post, posts: db.staffPosts });
  });

  app.delete('/api/admin/hierarchy/posts/:id', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const idx = db.staffPosts.findIndex((p) => p.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Poste introuvable.' });
      return;
    }
    const [removed] = db.staffPosts.splice(idx, 1);
    for (const code of db.postAccessCodes) {
      if (code.postId === removed.id && code.status === 'ACTIF') {
        code.status = 'REVOQUE';
        code.revokedAt = new Date().toISOString();
        code.revokedReason = 'Poste supprimé par le Patron';
      }
    }
    addAdminLog('SUPPRESSION POSTE', removed.title);
    saveDatabase();
    res.json({ ok: true, posts: db.staffPosts });
  });

  app.post('/api/admin/hierarchy/hire', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const postId = sanitizeText(req.body?.postId, 80);
    const post = db.staffPosts.find((p) => p.id === postId);
    if (!post) {
      res.status(404).json({ error: 'Poste introuvable.' });
      return;
    }
    const fullName = sanitizeText(req.body?.fullName, 120);
    const phone = sanitizeText(req.body?.phone, 40) || undefined;
    const addressCommune = sanitizeText(req.body?.addressCommune, 140);
    const idDocumentDataUrl = isSafeAttachmentDataUrl(req.body?.idDocumentDataUrl) || isSafeRemoteMediaUrl(req.body?.idDocumentDataUrl);
    const cvFileDataUrl = isSafeAttachmentDataUrl(req.body?.cvFileDataUrl) || isSafeRemoteMediaUrl(req.body?.cvFileDataUrl);
    const cvFileName = sanitizeText(req.body?.cvFileName, 140) || 'CV_Employe.pdf';
    const educationLevel = sanitizeText(req.body?.educationLevel, 100);
    const careerDocsDataUrl = isSafeAttachmentDataUrl(req.body?.careerDocsDataUrl) || isSafeRemoteMediaUrl(req.body?.careerDocsDataUrl);
    const careerDocsName = sanitizeText(req.body?.careerDocsName, 140) || undefined;
    const bankAccountNumber = sanitizeText(req.body?.bankAccountNumber, 80) || undefined;
    const employeePassword = typeof req.body?.password === 'string' ? req.body.password.trim() : '';

    if (!fullName || !addressCommune || !idDocumentDataUrl || !educationLevel) {
      res.status(400).json({ error: "Veuillez remplir Nom complet, Adresse/Commune, Pièce d'identité et Niveau d'études." });
      return;
    }
    if (!cvFileDataUrl) {
      res.status(400).json({ error: 'CV OBLIGATOIRE : Impossible d’engager un employé sans CV.' });
      return;
    }
    if (employeePassword.length < 4) {
      res.status(400).json({ error: 'Veuillez définir un mot de passe employé (min. 4 caractères).' });
      return;
    }

    const now = new Date().toISOString();
    for (const oldCode of db.postAccessCodes) {
      if (oldCode.postId === post.id && oldCode.status === 'ACTIF') {
        oldCode.status = 'REMPLACE';
        oldCode.revokedAt = now;
        oldCode.revokedReason = 'Nouvel engagement sur ce poste';
      }
    }

    const dossierId = `dos-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const dossier: EmployeeDossier = {
      id: dossierId,
      postId: post.id,
      postTitle: post.title,
      roleCode: post.roleCode,
      hierarchyLevel: post.hierarchyLevel,
      cityOrCountry: post.cityOrCountry,
      fullName,
      phone,
      addressCommune,
      idDocumentDataUrl,
      cvFileDataUrl,
      cvFileName,
      educationLevel,
      careerDocsDataUrl,
      careerDocsName,
      bankAccountNumber,
      status: 'ACTIF',
      hiredAt: now,
      updatedAt: now,
    };
    db.employeeDossiers.unshift(dossier);

    const { accessCode, sequenceNumber } = generateNextPostAccessCode(db, post);
    const codeRec: StoredPostAccessCode = {
      id: `pac-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      postId: post.id,
      postTitle: post.title,
      dossierId,
      employeeName: fullName,
      roleCode: post.roleCode,
      hierarchyLevel: post.hierarchyLevel,
      cityOrCountry: post.cityOrCountry,
      accessCode,
      sequenceNumber,
      status: 'ACTIF',
      passwordHash: hashPassword(employeePassword),
      createdAt: now,
    };
    db.postAccessCodes.unshift(codeRec);

    post.status = 'OCCUPE';
    post.assignedDossierId = dossierId;
    post.assignedEmployeeName = fullName;
    post.assignedEmployeePhone = phone;
    post.currentAccessCode = accessCode;
    post.updatedAt = now;

    addAdminLog('EMBAUCHE + CODE ACCÈS', `${fullName} -> ${post.title} (${accessCode})`);
    saveDatabase();

    res.status(201).json({
      dossier,
      post,
      accessCode: sanitizeAccessCodePublic(codeRec),
      generatedCodePlain: accessCode,
    });
  });

  app.post('/api/admin/hierarchy/access-codes/:id/revoke', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const codeRec = db.postAccessCodes.find((c) => c.id === req.params.id);
    if (!codeRec) {
      res.status(404).json({ error: "Code d'accès introuvable." });
      return;
    }
    const now = new Date().toISOString();
    codeRec.status = 'REVOQUE';
    codeRec.revokedAt = now;
    codeRec.revokedReason = sanitizeText(req.body?.reason, 160) || 'Bloqué / Révoqué par le Patron';
    const dossier = db.employeeDossiers.find((d) => d.id === codeRec.dossierId);
    if (dossier) {
      dossier.status = 'BLOQUE';
      dossier.updatedAt = now;
    }
    const post = db.staffPosts.find((p) => p.id === codeRec.postId);
    if (post && post.currentAccessCode === codeRec.accessCode) {
      post.status = 'VIDE';
      post.updatedAt = now;
    }
    addAdminLog('RÉVOCATION CODE ACCÈS', `${codeRec.accessCode} (${codeRec.employeeName})`);
    saveDatabase();
    res.json({ accessCode: sanitizeAccessCodePublic(codeRec), accessCodes: db.postAccessCodes.map(sanitizeAccessCodePublic), posts: db.staffPosts });
  });

  app.post('/api/admin/hierarchy/access-codes/rotate', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const postId = sanitizeText(req.body?.postId, 80);
    const dossierId = sanitizeText(req.body?.dossierId, 80);
    const newPassword = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
    const post = db.staffPosts.find((p) => p.id === postId);
    const dossier = db.employeeDossiers.find((d) => d.id === dossierId);
    if (!post || !dossier) {
      res.status(404).json({ error: 'Poste ou dossier employé introuvable.' });
      return;
    }
    if (newPassword.length < 4) {
      res.status(400).json({ error: 'Mot de passe requis (min. 4 caractères) pour le nouveau code.' });
      return;
    }
    const now = new Date().toISOString();
    for (const oldCode of db.postAccessCodes) {
      if (oldCode.postId === post.id && oldCode.status === 'ACTIF') {
        oldCode.status = 'REMPLACE';
        oldCode.revokedAt = now;
        oldCode.revokedReason = 'Remplacé par un nouveau code du Patron';
      }
    }
    dossier.status = 'ACTIF';
    dossier.updatedAt = now;
    const { accessCode, sequenceNumber } = generateNextPostAccessCode(db, post);
    const nextCode: StoredPostAccessCode = {
      id: `pac-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      postId: post.id,
      postTitle: post.title,
      dossierId: dossier.id,
      employeeName: dossier.fullName,
      roleCode: post.roleCode,
      hierarchyLevel: post.hierarchyLevel,
      cityOrCountry: post.cityOrCountry,
      accessCode,
      sequenceNumber,
      status: 'ACTIF',
      passwordHash: hashPassword(newPassword),
      createdAt: now,
    };
    db.postAccessCodes.unshift(nextCode);
    post.status = 'OCCUPE';
    post.currentAccessCode = accessCode;
    post.updatedAt = now;
    addAdminLog('GÉNÉRATION NOUVEAU CODE', `${post.title} -> ${accessCode}`);
    saveDatabase();
    res.status(201).json({
      accessCode: sanitizeAccessCodePublic(nextCode),
      accessCodes: db.postAccessCodes.map(sanitizeAccessCodePublic),
      posts: db.staffPosts,
    });
  });

  app.post('/api/admin/hierarchy/payments', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const dossierId = sanitizeText(req.body?.dossierId, 80);
    const dossier = db.employeeDossiers.find((d) => d.id === dossierId);
    if (!dossier) {
      res.status(404).json({ error: 'Dossier employé introuvable.' });
      return;
    }
    const amountCdf = Math.max(0, Number(req.body?.amountCdf) || 0);
    const amountUsd = req.body?.amountUsd ? Math.max(0, Number(req.body.amountUsd)) : undefined;
    const paymentDate = sanitizeText(req.body?.paymentDate, 40) || new Date().toISOString().slice(0, 10);
    const motif = sanitizeText(req.body?.motif, 160) || 'Salaire mensuel';
    const mode = req.body?.mode === 'Banque' ? 'Banque' : 'Mobile Money';
    const proofOrReference = sanitizeText(req.body?.proofOrReference, 200);
    if (amountCdf <= 0 && (!amountUsd || amountUsd <= 0)) {
      res.status(400).json({ error: 'Montant valide requis.' });
      return;
    }
    if (!proofOrReference) {
      res.status(400).json({ error: 'Preuve / Référence de paiement requise.' });
      return;
    }
    const now = new Date().toISOString();
    const payment: EmployeePaymentRecord = {
      id: `epay-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
      dossierId: dossier.id,
      employeeName: dossier.fullName,
      postTitle: dossier.postTitle,
      amountCdf,
      amountUsd,
      paymentDate,
      motif,
      mode,
      proofOrReference,
      paidByPatronName: 'Patron NAYOPRO',
      createdAt: now,
    };
    db.employeePayments.unshift(payment);
    addAdminLog('PAIEMENT EMPLOYÉ', `${dossier.fullName} · ${amountCdf.toLocaleString('fr-FR')} CDF (${mode} - ${proofOrReference})`);
    saveDatabase();
    triggerAutomaticBackup('AUTO_PAIEMENT');
    res.status(201).json({ payment, payments: db.employeePayments });
  });

  app.post('/api/admin/hierarchy/reports/:id/decision', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const rep = db.hierarchyReports.find((r) => r.id === req.params.id);
    if (!rep) {
      res.status(404).json({ error: 'Rapport introuvable.' });
      return;
    }
    const statusRaw = req.body?.decision === 'REJETE_PATRON' ? 'REJETE_PATRON' : 'VALIDE_PATRON';
    const now = new Date().toISOString();
    rep.status = statusRaw;
    rep.patronFeedback = sanitizeText(req.body?.feedback, 400) || undefined;
    rep.validatedByPatronAt = now;
    rep.updatedAt = now;
    addAdminLog('VALIDATION RAPPORT', `${rep.title} -> ${statusRaw}`);
    saveDatabase();
    res.json({ report: rep, reports: db.hierarchyReports });
  });

  app.patch('/api/admin/hierarchy/delegated-auth', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const current = db.patronDelegatedAuth;
    db.patronDelegatedAuth = {
      directeurAdjointCanValidateIds:
        typeof req.body?.directeurAdjointCanValidateIds === 'boolean'
          ? req.body.directeurAdjointCanValidateIds
          : current.directeurAdjointCanValidateIds,
      secretaireCanPrepareIdList:
        typeof req.body?.secretaireCanPrepareIdList === 'boolean'
          ? req.body.secretaireCanPrepareIdList
          : current.secretaireCanPrepareIdList,
      delegueCanVerifyCityIds:
        typeof req.body?.delegueCanVerifyCityIds === 'boolean'
          ? req.body.delegueCanVerifyCityIds
          : current.delegueCanVerifyCityIds,
      updatedAt: new Date().toISOString(),
    };
    addAdminLog('AUTORISATIONS DÉLÉGUÉES PATRON', JSON.stringify(db.patronDelegatedAuth));
    saveDatabase();
    res.json({ delegatedAuth: db.patronDelegatedAuth });
  });

  app.post('/api/admin/hierarchy/identity-verifications/:id/decision', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const rec = db.identityVerifications.find((r) => r.id === req.params.id);
    if (!rec) {
      res.status(404).json({ error: 'Dossier identité introuvable.' });
      return;
    }
    const action = sanitizeText(req.body?.decision, 40).toUpperCase();
    if (action !== 'VALIDE' && action !== 'REFUSE' && action !== 'NOUVELLE_PHOTO_DEMANDEE') {
      res.status(400).json({ error: 'Décision invalide.' });
      return;
    }
    const now = new Date().toISOString();
    rec.status = action;
    rec.validatedByName = 'Patron NAYOPRO (Fondateur)';
    rec.validatedByRole = 'PATRON_FONDATEUR';
    rec.validatedAt = now;
    rec.rejectionReason = action === 'VALIDE' ? undefined : sanitizeText(req.body?.reason, 240);
    rec.updatedAt = now;

    if (rec.providerId) {
      const prov = db.providers.find((p) => p.id === rec.providerId);
      if (prov) {
        prov.idVerified = action === 'VALIDE';
        if (action === 'VALIDE') {
          prov.verificationTier = prov.verified ? 'NIVEAU_2' : 'NIVEAU_1';
        }
      }
    }
    addAdminLog('VÉRIFICATION IDENTITÉ', `${rec.fullName} (${rec.idDocType}) -> ${action}`);
    saveDatabase();
    res.json({ record: rec, identityVerifications: db.identityVerifications });
  });

  app.post('/api/admin/hierarchy/security-alerts/:id/ack', requireAuth, requireRole('ADMIN'), (req, res) => {
    const db = getDb();
    const alert = db.patronSecurityAlerts.find((a) => a.id === req.params.id);
    if (alert) {
      alert.acknowledged = true;
      saveDatabase();
    }
    res.json({ ok: true, securityAlerts: db.patronSecurityAlerts });
  });
}
