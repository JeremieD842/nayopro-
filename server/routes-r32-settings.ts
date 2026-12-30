import type { Express, Response } from 'express';
import {
  formatKinshasaTimestampLabel,
  normalizeR32AssistantConfig,
  normalizeR32BandeAnnoncesConfig,
  normalizeR32FetesAnnoncesConfig,
  normalizeR32GlobalMessageConfig,
  normalizeR32InscriptionsConfig,
  normalizeR32MaintenanceStandbyConfig,
  normalizeR32PanneauEtatConfig,
  normalizeR32PartenairesConfig,
  normalizeR32PricingRatesConfig,
  normalizeR32SloganConfig,
  normalizeR32TauxConfig,
  type R32SettingsBundle,
} from '../shared/r32Settings.ts';
import { sanitizeCategoryPricing } from '../src/lib/currencyMath.ts';
import {
  appendR32AuditJournalEntry,
  commitR32DocsWithAudit,
  extractFirebaseIdTokenFromRequest,
  extractR32ActorFromRequest,
  listR32AuditJournalFromFirestore,
  resolveAuthoritativeR32Bundle,
  seedMissingParametresToFirestore,
} from './r32SettingsFirestore.ts';
import {
  type AuthenticatedRequest,
  requireAuth,
  requireRole,
  sanitizeText,
} from './serverContext.ts';
import { addAdminLog, getDb, saveDatabase } from './store.ts';

function summarizeTaux(b: R32SettingsBundle['taux']): string {
  return `1$ = ${b.usdToCdf} CDF · 1€ = ${b.eurToCdf} CDF`;
}

function summarizeMaint(b: R32SettingsBundle['maintenance_standby']): string {
  return `Maintenance=${b.maintenanceEnabled ? 'ACTIVÉE' : 'DÉSACTIVÉE'} · Veille=${b.standbyEnabled ? `ACTIVÉE (${b.temps_veille_secondes}s)` : 'DÉSACTIVÉE'} · TV="${b.tvConfig.headline}"`;
}

function summarizeInscriptions(b: R32SettingsBundle['inscriptions_config']): string {
  return [
    `Clients:${b.clientsEnabled ? 'ON' : 'OFF'}`,
    `Experts:${b.expertsEnabled ? 'ON' : 'OFF'}`,
    `Vendeurs:${b.vendorsEnabled ? 'ON' : 'OFF'}`,
    `Fournisseurs:${b.suppliersEnabled ? 'ON' : 'OFF'}`,
    `Entreprises:${b.companiesEnabled ? 'ON' : 'OFF'}`,
    `ValidationAdmin:${b.requireAdminApproval ? 'OUI' : 'NON'}`,
  ].join(' · ');
}

function summarizeAssistant(b: R32SettingsBundle['assistant_config']): string {
  return `${b.enabled ? 'ACTIVÉ' : 'DÉSACTIVÉ'} · WhatsApp:${b.handoffWhatsappEnabled ? 'OUI' : 'NON'} · Gardien:${b.strictSecurityGuardEnabled ? 'STRICT' : 'STANDARD'}`;
}

export function registerR32SettingsRoutes(app: Express): void {
  // LECTURE PUBLIQUE AUTORITAIRE (zéro écriture sur GET)
  app.get('/api/public/r32-settings', async (_req, res: Response) => {
    const db = getDb();
    const bundle = await resolveAuthoritativeR32Bundle(db);
    res.json({
      ok: true,
      bundle,
      serverTimeIso: new Date().toISOString(),
      kinshasaTime: formatKinshasaTimestampLabel(),
    });
  });

  // LECTURE ADMIN AUTORITAIRE (avec jeton Bearer si présent)
  app.get('/api/admin/r32-settings', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const firebaseIdToken = extractFirebaseIdTokenFromRequest(req);
    const bundle = await resolveAuthoritativeR32Bundle(db, { firebaseIdToken });
    res.json({
      ok: true,
      bundle,
      serverTimeIso: new Date().toISOString(),
      kinshasaTime: formatKinshasaTimestampLabel(),
    });
  });

  // ÉCRITURE ATOMIQUE RÈGLE 32 : Paramètre Firestore + Entrée Journal Immuable
  app.put('/api/admin/r32-settings/:key', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const key = sanitizeText(req.params.key, 48);
    const firebaseIdToken = extractFirebaseIdTokenFromRequest(req);
    const actor = extractR32ActorFromRequest(req);
    const prevBundle = await resolveAuthoritativeR32Bundle(db, { firebaseIdToken });
    const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
    const nowIso = new Date().toISOString();

    let settingLabel = '';
    let oldValue = '';
    let newValue = '';
    let primaryPayload: Record<string, unknown> = {};
    let companionWrites: Array<{ collectionId: string; docId: string; payload: Record<string, unknown> }> = [];
    let updatedSetting: unknown = null;

    if (key === 'slogan_defilant') {
      const nextSlogan = normalizeR32SloganConfig(
        {
          slogan: typeof body.slogan === 'string' ? sanitizeText(body.slogan, 180) : prevBundle.slogan_defilant.slogan,
          updatedAt: nowIso,
          updatedBy: actor.name,
        },
        prevBundle.slogan_defilant
      );
      if (!nextSlogan.slogan.trim()) {
        res.status(400).json({ error: 'Le slogan ne peut pas être vide.', firestoreConfirmed: false });
        return;
      }
      settingLabel = 'Slogan défilant officiel';
      oldValue = prevBundle.slogan_defilant.slogan;
      newValue = nextSlogan.slogan;
      primaryPayload = nextSlogan as unknown as Record<string, unknown>;
      updatedSetting = nextSlogan;
    } else if (key === 'maintenance_standby') {
      const rawTv = (body.tvConfig && typeof body.tvConfig === 'object' ? body.tvConfig : {}) as Record<string, unknown>;
      const nextSec = Number(body.temps_veille_secondes ?? rawTv.standbySeconds ?? prevBundle.maintenance_standby.temps_veille_secondes);
      if (!Number.isFinite(nextSec) || nextSec < 10 || nextSec > 3600) {
        res.status(400).json({
          error: 'La durée de veille automatique doit être comprise entre 10 et 3600 secondes.',
          firestoreConfirmed: false,
        });
        return;
      }
      const nextMaint = normalizeR32MaintenanceStandbyConfig(
        {
          ...prevBundle.maintenance_standby,
          ...body,
          temps_veille_secondes: Math.round(nextSec),
          tvConfig: {
            ...prevBundle.maintenance_standby.tvConfig,
            ...rawTv,
            standbySeconds: Math.round(nextSec),
          },
          updatedAt: nowIso,
          updatedBy: actor.name,
        },
        prevBundle.maintenance_standby
      );
      settingLabel = 'Maintenance / Veille / NAYOpro TV';
      oldValue = summarizeMaint(prevBundle.maintenance_standby);
      newValue = summarizeMaint(nextMaint);
      primaryPayload = nextMaint as unknown as Record<string, unknown>;
      companionWrites = [
        {
          collectionId: 'parametres',
          docId: 'config',
          payload: {
            temps_veille_secondes: nextMaint.temps_veille_secondes,
            maintenanceEnabled: nextMaint.maintenanceEnabled,
            standbyEnabled: nextMaint.standbyEnabled,
            updatedAt: nowIso,
            updatedBy: actor.name,
          },
        },
      ];
      updatedSetting = nextMaint;
    } else if (key === 'panneau_etat') {
      const nextPanneau = normalizeR32PanneauEtatConfig(
        {
          ...prevBundle.panneau_etat,
          ...body,
          updatedAt: nowIso,
          updatedBy: actor.name,
        },
        prevBundle.panneau_etat
      );
      settingLabel = 'État du Panneau Publicitaire';
      oldValue = `${prevBundle.panneau_etat.enabled ? 'ACTIVÉ' : 'EN PAUSE'} (${prevBundle.panneau_etat.pauseMessage})`;
      newValue = `${nextPanneau.enabled ? 'ACTIVÉ' : 'EN PAUSE'} (${nextPanneau.pauseMessage})`;
      primaryPayload = nextPanneau as unknown as Record<string, unknown>;
      updatedSetting = nextPanneau;
    } else if (key === 'partenaires_config') {
      const nextPart = normalizeR32PartenairesConfig(
        {
          ...prevBundle.partenaires_config,
          ...body,
          updatedAt: nowIso,
          updatedBy: actor.name,
        },
        prevBundle.partenaires_config
      );
      settingLabel = 'Bannière Partenaires';
      oldValue = `${prevBundle.partenaires_config.bannerEnabled ? 'ACTIVÉE' : 'MASQUÉE'}`;
      newValue = `${nextPart.bannerEnabled ? 'ACTIVÉE' : 'MASQUÉE'}`;
      primaryPayload = nextPart as unknown as Record<string, unknown>;
      updatedSetting = nextPart;
    } else if (key === 'inscriptions_config') {
      const nextIns = normalizeR32InscriptionsConfig(
        {
          ...prevBundle.inscriptions_config,
          ...body,
          updatedAt: nowIso,
          updatedBy: actor.name,
        },
        prevBundle.inscriptions_config
      );
      settingLabel = 'Inscriptions Clients / Experts / Vendeurs';
      oldValue = summarizeInscriptions(prevBundle.inscriptions_config);
      newValue = summarizeInscriptions(nextIns);
      primaryPayload = nextIns as unknown as Record<string, unknown>;
      updatedSetting = nextIns;
    } else if (key === 'assistant_config') {
      const nextAsst = normalizeR32AssistantConfig(
        {
          ...prevBundle.assistant_config,
          ...body,
          updatedAt: nowIso,
          updatedBy: actor.name,
        },
        prevBundle.assistant_config
      );
      settingLabel = 'Assistant NAYO';
      oldValue = summarizeAssistant(prevBundle.assistant_config);
      newValue = summarizeAssistant(nextAsst);
      primaryPayload = nextAsst as unknown as Record<string, unknown>;
      updatedSetting = nextAsst;
    } else if (key === 'taux') {
      const nextTaux = normalizeR32TauxConfig(
        {
          ...prevBundle.taux,
          ...body,
          updatedAt: nowIso,
          updatedBy: actor.name,
        },
        prevBundle.taux
      );
      settingLabel = 'Taux de change (USD/EUR -> CDF)';
      oldValue = summarizeTaux(prevBundle.taux);
      newValue = summarizeTaux(nextTaux);
      primaryPayload = {
        ...nextTaux,
        updatedAtIso: nowIso,
      };
      updatedSetting = nextTaux;
    } else if (key === 'global_message') {
      const nextGm = normalizeR32GlobalMessageConfig(
        {
          ...prevBundle.global_message,
          ...body,
          updatedAt: nowIso,
          updatedBy: actor.name,
        },
        prevBundle.global_message
      );
      settingLabel = 'Message global accueil';
      oldValue = `${prevBundle.global_message.enabled ? 'ACTIVÉ' : 'DÉSACTIVÉ'} · ${prevBundle.global_message.title}`;
      newValue = `${nextGm.enabled ? 'ACTIVÉ' : 'DÉSACTIVÉ'} · ${nextGm.title}`;
      primaryPayload = {
        ...nextGm,
        updatedAtIso: nowIso,
      };
      updatedSetting = nextGm;
    } else if (key === 'bande_annonces') {
      const nextBande = normalizeR32BandeAnnoncesConfig(
        {
          ...prevBundle.bande_annonces,
          ...body,
          updatedAt: nowIso,
          updatedBy: actor.name,
        },
        prevBundle.bande_annonces
      );
      settingLabel = "Bande d'annonces";
      oldValue = prevBundle.bande_annonces.latestMessage || `${prevBundle.bande_annonces.items.length} message(s)`;
      newValue = nextBande.latestMessage || `${nextBande.items.length} message(s)`;
      primaryPayload = nextBande as unknown as Record<string, unknown>;
      updatedSetting = nextBande;
    } else if (key === 'pricing_rates') {
      const categoryPricing = body.categoryPricing
        ? sanitizeCategoryPricing(body.categoryPricing)
        : prevBundle.pricing_rates.categoryPricing;
      const nextPr = normalizeR32PricingRatesConfig(
        {
          ...prevBundle.pricing_rates,
          ...body,
          ...(categoryPricing ? { categoryPricing } : {}),
          updatedAt: nowIso,
          updatedBy: actor.name,
        },
        prevBundle.pricing_rates
      );
      settingLabel = 'Tarifs Abonnements & Taux';
      oldValue = `Expert=${prevBundle.pricing_rates.categoryPricing?.EXPERT?.C ?? 10000} · 1$=${prevBundle.pricing_rates.usdToCdf} CDF`;
      newValue = `Expert=${nextPr.categoryPricing?.EXPERT?.C ?? 10000} · 1$=${nextPr.usdToCdf} CDF`;
      primaryPayload = {
        ...nextPr,
        updatedAtIso: nowIso,
      };
      updatedSetting = nextPr;
    } else if (key === 'fetes_annonces') {
      const prevFetes = prevBundle.fetes_annonces;
      const nextFetes = normalizeR32FetesAnnoncesConfig(
        {
          ...(prevFetes || {}),
          ...body,
          text: typeof body.text === 'string' ? sanitizeText(body.text, 200) : prevFetes?.text || '',
          updatedAt: nowIso,
          updatedBy: actor.name,
        },
        prevFetes
      );
      settingLabel = 'Fêtes et annonces';
      oldValue = `${prevFetes?.enabled ? 'ACTIVÉ' : 'MASQUÉ'} · ${prevFetes?.type || 'ANNONCE_SIMPLE'} · ${prevFetes?.color || 'BLEU_NAYOPRO'} · "${prevFetes?.text || ''}"`;
      newValue = `${nextFetes.enabled ? 'ACTIVÉ' : 'MASQUÉ'} · ${nextFetes.type} · ${nextFetes.color} · "${nextFetes.text}"`;
      primaryPayload = nextFetes as unknown as Record<string, unknown>;
      updatedSetting = nextFetes;
    } else {
      res.status(400).json({ error: `Clé paramètre R32 inconnue: ${key}`, firestoreConfirmed: false });
      return;
    }

    const commitRes = await commitR32DocsWithAudit({
      primaryCollection: 'parametres',
      primaryDocId: key,
      primaryPayload,
      companionWrites,
      settingKey: key,
      settingLabel,
      oldValue,
      newValue,
      actor,
      source: 'admin_r32_put',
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

    // Mettre à jour le miroir RAM/disque uniquement APRÈS confirmation HTTP 200 de Firestore
    const refreshedBundle = await resolveAuthoritativeR32Bundle(db, { firebaseIdToken });
    addAdminLog(`R32 Firestore · ${settingLabel}`, `${oldValue} -> ${newValue}`);
    saveDatabase(db);

    res.json({
      ok: true,
      settingKey: key,
      setting: updatedSetting,
      bundle: refreshedBundle,
      firestoreConfirmed: true,
      confirmedAtIso: commitRes.confirmedAtIso,
      kinshasaTime: commitRes.kinshasaTime,
      auditEntry: commitRes.auditEntry,
      logs: db.adminLogs,
    });
  });

  // AMORÇAGE NON DESTRUCTIF : Crée UNIQUEMENT les documents absents dans Firestore (jamais d'écrasement)
  app.post('/api/admin/r32-settings/seed-missing', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
    const db = getDb();
    const firebaseIdToken = extractFirebaseIdTokenFromRequest(req);
    const actor = extractR32ActorFromRequest(req);
    const seedRes = await seedMissingParametresToFirestore(db, actor, { firebaseIdToken });
    if (!seedRes.ok) {
      res.status(503).json({
        error: seedRes.error || 'Amorcage Firestore non confirmé.',
        firestoreConfirmed: false,
      });
      return;
    }
    const bundle = await resolveAuthoritativeR32Bundle(db, { firebaseIdToken });
    if (seedRes.seededKeys.length > 0) {
      addAdminLog('R32 Amorçage Firestore initial', `Documents créés (absents auparavant): ${seedRes.seededKeys.join(', ')}`);
      saveDatabase(db);
    }
    res.json({
      ok: true,
      seededKeys: seedRes.seededKeys,
      skippedExistingKeys: seedRes.skippedExistingKeys,
      bundle,
      firestoreConfirmed: true,
      kinshasaTime: formatKinshasaTimestampLabel(),
    });
  });

  // LECTURE JOURNAL R32 IMMUABLE (Boss / Admin uniquement)
  app.get('/api/admin/r32-audit-log', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
    const firebaseIdToken = extractFirebaseIdTokenFromRequest(req);
    const limitParam = Math.min(200, Math.max(10, Number(req.query.limit) || 120));
    const listRes = await listR32AuditJournalFromFirestore(limitParam, { firebaseIdToken });
    if (!listRes.ok) {
      res.status(503).json({
        ok: false,
        entries: [],
        source: listRes.source,
        error: listRes.error || 'Lecture journal R32 indisponible.',
      });
      return;
    }
    res.json({
      ok: true,
      entries: listRes.entries,
      source: listRes.source,
    });
  });

  // JOURNALISATION IMMUABLE D'UN ÉVÉNEMENT FIRESTORE DIRECT (ex: Fêtes & annonces)
  app.post('/api/admin/r32-audit-log/client-event', requireAuth, requireRole('ADMIN'), async (req: AuthenticatedRequest, res: Response) => {
    const firebaseIdToken = extractFirebaseIdTokenFromRequest(req);
    const actor = extractR32ActorFromRequest(req);
    const settingKey = sanitizeText(req.body?.settingKey, 80);
    const settingLabel = sanitizeText(req.body?.settingLabel, 160);
    const firestorePath = sanitizeText(req.body?.firestorePath, 160);
    const oldValue = sanitizeText(req.body?.oldValue, 1800);
    const newValue = sanitizeText(req.body?.newValue, 1800);
    if (!settingKey || !settingLabel || !firestorePath) {
      res.status(400).json({ error: 'Champs audit R32 manquants.', firestoreConfirmed: false });
      return;
    }
    const writeRes = await appendR32AuditJournalEntry(
      {
        settingKey,
        settingLabel,
        firestorePath,
        oldValue: oldValue || '(non renseigné)',
        newValue: newValue || '(mis à jour)',
        actor,
        source: 'admin_client_firestore_event',
      },
      { firebaseIdToken }
    );
    if (!writeRes.ok) {
      res.status(writeRes.httpStatus || 503).json({
        error: writeRes.error || 'Écriture journal R32 refusée.',
        firestoreConfirmed: false,
      });
      return;
    }
    res.status(201).json({
      ok: true,
      firestoreConfirmed: true,
      confirmedAtIso: writeRes.confirmedAtIso,
      kinshasaTime: writeRes.kinshasaTime,
      auditEntry: writeRes.auditEntry,
    });
  });
}
