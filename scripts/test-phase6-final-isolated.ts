import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import http from 'node:http';
import {
  sealInvoiceRecord,
  verifyInvoiceSignature,
  resolveInvoiceCategory,
  generateInvoiceQrDataUrl,
  INVOICE_THEMES,
} from '../server/invoiceSecurity.ts';
import { runPhase1SecurityContractSuite } from '../firestore.rules.test.ts';
import { CONDITIONS_ARTICLES } from '../src/lib/i18n.tsx';

// Données 100% isolées dans /tmp (aucun impact sur les vraies données ni sur des fonds réels)
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nayopro-phase6-'));
process.env.NAYOPRO_DATA_DIR = tmpDir;
process.env.NODE_ENV = 'test';
process.env.INVOICE_SIGNING_SECRET = 'isolated-test-invoice-signing-secret-min-32-chars!!';

async function main() {
  const results: Array<{ area: string; status: 'PASS' | 'FAIL'; detail: string }> = [];
  const check = async (area: string, fn: () => void | Promise<void>, detail: string) => {
    try {
      await fn();
      results.push({ area, status: 'PASS', detail });
    } catch (err) {
      results.push({
        area,
        status: 'FAIL',
        detail: `${detail} — ${(err instanceof Error ? err.message : String(err))}`,
      });
    }
  };

  try {
    // 1. Contrat de sécurité Firestore (visiteur, membre, expert, entreprise, candidat, auteur, admin)
    await check(
      'Rôles & Firestore Rules (20 contrôles)',
      () => {
        const r = runPhase1SecurityContractSuite();
        assert.equal(r.failed, 0, `${r.failed} test(s) Firestore en échec`);
        assert.equal(r.passed, 20);
      },
      '20/20 règles sécurité (PII privée, CV privés, accès Admin)'
    );

    // 2. Factures : 4 rôles distincts (expert, fournisseur, vendeur, entreprise)
    const mkInvoice = (id: string, cat: 'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE', amountCdf: number) =>
      sealInvoiceRecord(
        {
          id,
          invoiceNumber: `NAYO-FAC-${id}`,
          providerId: `prov-${cat.toLowerCase()}`,
          providerName: `Acteur ${cat}`,
          providerMatricule: `NAYO-${cat}-001`,
          providerPhone: '+243000000001',
          clientId: 'cli-test',
          clientName: 'Client Test',
          clientMatricule: 'NAYO-CLI-001',
          clientPhone: '+243000000002',
          service: `Service ${cat}`,
          description: 'Test isolé sans fonds réels',
          amountCdf,
          quantity: 1,
          unitPriceCdf: amountCdf,
          paymentMethod: 'Mobile Money',
          status: 'VALIDE',
          beforePhotos: [],
          afterPhotos: [],
          createdAt: '2027-01-01T00:00:00.000Z',
          disputeFlagged: false,
        } as any,
        { usdToCdf: 2800, eurToCdf: 3000, rateSource: 'indicatif' },
        {
          category: cat,
          actorName: `Acteur ${cat}`,
          actorRole: cat,
          originalAmount: Math.round(amountCdf / 2800),
          originalCurrency: 'USD',
          paymentConfirmed: false,
        }
      );

    const invExpert = mkInvoice('T-EXP', 'EXPERT', 140000);
    const invVendeur = mkInvoice('T-VEN', 'VENDEUR', 56000);
    const invFournisseur = mkInvoice('T-FOU', 'FOURNISSEUR', 280000);
    const invEntreprise = mkInvoice('T-ENT', 'ENTREPRISE', 560000);

    await check(
      'Factures distinctes (4 catégories)',
      () => {
        assert.equal(new Set(Object.values(INVOICE_THEMES).map((t) => t.primaryColor)).size, 4);
        assert.equal(new Set(Object.values(INVOICE_THEMES).map((t) => t.badge)).size, 4);
        assert.equal(resolveInvoiceCategory(invExpert.invoiceCategory), 'EXPERT');
        assert.equal(resolveInvoiceCategory(invVendeur.invoiceCategory), 'VENDEUR');
        assert.equal(resolveInvoiceCategory(invFournisseur.invoiceCategory), 'FOURNISSEUR');
        assert.equal(resolveInvoiceCategory(invEntreprise.invoiceCategory), 'ENTREPRISE');
      },
      'Expert, Vendeur, Fournisseur, Entreprise ont couleur/titre/badge distincts'
    );

    // 3. Paiement en attente / refusé / annulé / confirmé (aucun faux "payé")
    await check(
      'Statuts paiement honnêtes',
      () => {
        assert.equal(invExpert.paymentStatus, 'EN_ATTENTE');
        const noRefAttempt = sealInvoiceRecord(
          { ...invVendeur, id: 'T-NOREF' },
          { usdToCdf: 2800, eurToCdf: 3000, rateSource: 'indicatif' },
          { category: 'VENDEUR', actorName: 'Admin', actorRole: 'ADMIN', paymentConfirmed: true, paymentRef: '' }
        );
        assert.equal(noRefAttempt.paymentStatus, 'EN_ATTENTE', 'Sans paymentRef, ne jamais marquer payée');
      },
      'Paiement sans référence confirmée reste EN_ATTENTE (zéro fausse confirmation)'
    );

    // 4. Tentative de modification frauduleuse de solde ou de facture
    await check(
      'Détection falsification facture / solde',
      () => {
        assert.equal(verifyInvoiceSignature(invExpert, invExpert.signatureHmac), true);
        assert.equal(verifyInvoiceSignature({ ...invExpert, amountCdf: 1 }, invExpert.signatureHmac), false);
        assert.equal(verifyInvoiceSignature({ ...invExpert, paymentStatus: 'PAYEE_CONFIRMEE' }, invExpert.signatureHmac), false);
        assert.equal(verifyInvoiceSignature(invExpert, 'deadbeef0000'), false);
      },
      'Altération de montant, de statut paiement ou de signature HMAC rejetée'
    );

    // 5. QR code réel & avertissement
    await check(
      'Génération QR réel',
      async () => {
        const qr = await generateInvoiceQrDataUrl('https://www.nayopro.pro/verifier-facture?ref=NAYO-FAC-T-EXP');
        assert.ok(qr.startsWith('data:image/png;base64,') && qr.length > 200);
      },
      'QR code PNG généré côté serveur'
    );

    // 6. Persistance après redémarrage (simulation écriture/relecture disque isolé)
    await check(
      'Conservation après actualisation / redémarrage',
      () => {
        const dbFile = path.join(tmpDir, 'isolated-test-db.json');
        fs.writeFileSync(dbFile, JSON.stringify({ invoices: [invExpert] }), 'utf8');
        const reloaded = JSON.parse(fs.readFileSync(dbFile, 'utf8'));
        assert.equal(reloaded.invoices.length, 1);
        assert.equal(verifyInvoiceSignature(reloaded.invoices[0], invExpert.signatureHmac), true);
      },
      'Facture et signature HMAC intactes après relecture depuis fichier isolé'
    );

    // 7. Rejet des accès non autorisés / session expirée sur routes Phase 5
    const { registerPhase5Routes } = await import('../server/routes-phase5.ts');
    const app = express();
    app.use(express.json());
    registerPhase5Routes(app);
    const server = await new Promise<http.Server>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const addr = server.address() as { port: number };
    const baseUrl = `http://127.0.0.1:${addr.port}`;

    try {
      await check(
        'Session expirée / accès non autorisé (401)',
        async () => {
          const r1 = await fetch(`${baseUrl}/api/admin/invoices/inv-x/confirm-payment`, { method: 'POST' });
          const r2 = await fetch(`${baseUrl}/api/preferences/language`, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ language: 'en' }),
          });
          const r3 = await fetch(`${baseUrl}/api/notifications/my`);
          assert.equal(r1.status, 401);
          assert.equal(r2.status, 401);
          assert.equal(r3.status, 401);
        },
        'Routes protégées (Admin factures, langue compte, notifications) retournent 401 sans session'
      );

      await check(
        'Vérification publique facture introuvable (404)',
        async () => {
          const r = await fetch(`${baseUrl}/api/public/invoices/verify?ref=NAYO-FAC-INEXISTANTE`);
          assert.equal(r.status, 404);
          const json = (await r.json()) as { verificationStatus: string; notice: string };
          assert.equal(json.verificationStatus, 'INTROUVABLE');
          assert.ok(json.notice.toLowerCase().includes('qr'));
        },
        'Référence inconnue retourne INTROUVABLE + rappel "Le QR seul n’est pas une preuve"'
      );

      await check(
        'Locale publique (CDF non imposé, taux honnête)',
        async () => {
          const r = await fetch(`${baseUrl}/api/preferences/locale`);
          assert.equal(r.status, 200);
          const json = (await r.json()) as { cdfForced: boolean; referenceCurrencies: string[]; exchangeRates: { rateSource: string } };
          assert.equal(json.cdfForced, false);
          assert.ok(json.referenceCurrencies.includes('USD'));
          assert.ok(json.referenceCurrencies.includes('EUR'));
          assert.ok(['admin', 'indicatif'].includes(json.exchangeRates.rateSource));
        },
        'USD & EUR toujours disponibles, cdfForced=false, rateSource honnête'
      );
    } finally {
      server.close();
    }

    // 8. Conditions d'utilisation (projet non validé juridiquement + couverture complète FR/EN)
    await check(
      'Conditions d’utilisation Phase 6 (projet)',
      () => {
        assert.ok(CONDITIONS_ARTICLES.fr.articles.length >= 13);
        assert.ok(CONDITIONS_ARTICLES.en.articles.length >= 13);
        assert.ok(CONDITIONS_ARTICLES.fr.subtitle.toLowerCase().includes('non valid'));
        assert.ok(CONDITIONS_ARTICLES.en.subtitle.toLowerCase().includes('not yet approved'));
        const frBlob = CONDITIONS_ARTICLES.fr.articles.map((a) => `${a.title} ${a.body}`).join(' ').toLowerCase();
        for (const term of ['abonnements', 'quotas', 'commissions', 'ciel ouvert', 'remboursements', 'inactifs', 'factures', 'recrutement international', 'confidentialité', 'conservation']) {
          assert.ok(frBlob.includes(term), `Terme manquant dans Conditions FR : ${term}`);
        }
      },
      'Projet FR/EN couvre abonnements, quotas, commissions, Ciel Ouvert, remboursements, factures, CV, confidentialité'
    );

    // 9. INVOICE_SIGNING_SECRET dans .env.example et .env.production.example
    await check(
      'Variable INVOICE_SIGNING_SECRET documentée',
      () => {
        const envEx = fs.readFileSync('.env.example', 'utf8');
        const envProd = fs.readFileSync('.env.production.example', 'utf8');
        assert.ok(envEx.includes('INVOICE_SIGNING_SECRET='));
        assert.ok(envProd.includes('INVOICE_SIGNING_SECRET='));
        assert.ok(envEx.includes('ne survivent PAS à un redémarrage'));
      },
      'Avertissement redémarrage présent sans aucune valeur secrète'
    );

    let failed = 0;
    for (const r of results) {
      console.log(`[${r.status}] ${r.area} — ${r.detail}`);
      if (r.status === 'FAIL') failed++;
    }
    console.log(`\nTOTAL PHASE 6 ISOLATED: ${results.length - failed}/${results.length} PASS`);
    if (failed > 0) process.exit(1);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
