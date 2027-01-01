import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  R32_JOURNAL_COLLECTION,
  buildDefaultR32AssistantConfig,
  buildDefaultR32InscriptionsConfig,
  buildDefaultR32MaintenanceStandbyConfig,
  buildDefaultR32PanneauEtatConfig,
  buildDefaultR32PartenairesConfig,
  buildDefaultR32SloganConfig,
  buildDefaultR32TauxConfig,
  isRegistrationRoleAllowed,
  normalizeR32AssistantConfig,
  normalizeR32GlobalMessageConfig,
  normalizeR32InscriptionsConfig,
  normalizeR32MaintenanceStandbyConfig,
  normalizeR32PanneauEtatConfig,
  normalizeR32PartenairesConfig,
  normalizeR32PricingRatesConfig,
  normalizeR32SloganConfig,
  normalizeR32TauxConfig,
} from '../shared/r32Settings.ts';
import {
  commitR32DocsWithAudit,
  firestoreDocToPlainObject,
  objectToFirestoreFields,
  resolveAuthoritativeR32Bundle,
  seedMissingParametresToFirestore,
  type R32ActorInfo,
} from './r32SettingsFirestore.ts';
import { clearServiceAccountTokenCache } from './firebaseServiceAccount.ts';
import type { DatabaseState } from './store.ts';

const TEST_ACTOR: R32ActorInfo = {
  email: 'dimbelejeremie50@gmail.com',
  uid: '1ckQjksRUlgsa59HWMDQI3qRVPu2',
  name: 'Boss NAYO PRO',
};

function withSavedEnv(fn: () => Promise<void> | void): Promise<void> {
  const keys = [
    'FIREBASE_SERVICE_ACCOUNT_JSON',
    'FIREBASE_CLIENT_EMAIL',
    'FIREBASE_PRIVATE_KEY',
    'FIREBASE_PROJECT_ID',
  ];
  const backup = new Map<string, string | undefined>();
  for (const k of keys) backup.set(k, process.env[k]);
  const restore = () => {
    clearServiceAccountTokenCache();
    for (const k of keys) {
      const val = backup.get(k);
      if (val === undefined) delete process.env[k];
      else process.env[k] = val;
    }
  };
  return Promise.resolve().then(fn).finally(restore);
}

function makeEmptyDb(): DatabaseState {
  return {
    exchangeRates: { usdToCdf: 2300, eurToCdf: 2650, updatedAt: '' },
    siteSettings: { temps_veille_secondes: 30 },
    subscriptionConfig: {
      priceExpertCdf: 10000,
      priceVendeurCdf: 10000,
      priceFournisseurCdf: 10000,
      priceEntrepriseCdf: 20000,
      freeUntilJanuary: false,
      mpesaNumber: '+243 82 13 38 794',
      mpesaName: 'GADI EZRA',
    },
    broadcasts: [],
  } as unknown as DatabaseState;
}

async function runTests() {
  const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  // 1. Serialization round-trip + secret field stripping
  {
    const raw = {
      id: 'panneau_etat',
      enabled: false,
      pauseMessage: 'Pause Boss test',
      zone_secrete: 'SHOULD_STRIP',
      continent_secret: 'SHOULD_STRIP',
      pays_secret: 'SHOULD_STRIP',
      province_secrete: 'SHOULD_STRIP',
      ville_secrete: 'SHOULD_STRIP',
      allProvinces: true,
      nested: { a: 1, b: 'ok', c: [true, 42.5] },
    };
    const fields = objectToFirestoreFields(raw, { stripSecretAdFields: true });
    assert.equal('zone_secrete' in fields, false);
    assert.equal('allProvinces' in fields, false);
    const plain = firestoreDocToPlainObject({ name: 'doc', fields });
    assert.ok(plain);
    assert.equal(plain.enabled, false);
    assert.equal(plain.pauseMessage, 'Pause Boss test');
    assert.deepEqual(plain.nested, { a: 1, b: 'ok', c: [true, 42.5] });
  }

  // 2. Normalization bounds (temps_veille_secondes honors 60 and 90, rejects out-of-range)
  {
    const m60 = normalizeR32MaintenanceStandbyConfig({
      maintenanceEnabled: true,
      standbyEnabled: false,
      temps_veille_secondes: 60,
      tvConfig: { headline: 'TV 60s', tickerText: 'LIVE', standbySeconds: 60, autoPlayVideos: false, showSubscriptionsBar: false },
    });
    assert.equal(m60.maintenanceEnabled, true);
    assert.equal(m60.standbyEnabled, false);
    assert.equal(m60.temps_veille_secondes, 60);
    assert.equal(m60.tvConfig.standbySeconds, 60);
    assert.equal(m60.tvConfig.autoPlayVideos, false);
    assert.equal(m60.tvConfig.showSubscriptionsBar, false);

    const m90 = normalizeR32MaintenanceStandbyConfig({ temps_veille_secondes: 90, tvConfig: { standbySeconds: 90 } });
    assert.equal(m90.temps_veille_secondes, 90);
    assert.equal(m90.tvConfig.standbySeconds, 90);

    const mOutOfRange = normalizeR32MaintenanceStandbyConfig(
      { temps_veille_secondes: 5, tvConfig: { standbySeconds: 9999 } },
      buildDefaultR32MaintenanceStandbyConfig()
    );
    assert.equal(mOutOfRange.temps_veille_secondes, 30);
    assert.equal(mOutOfRange.tvConfig.standbySeconds, 30);

    // Taux bounds
    const tOk = normalizeR32TauxConfig({ usdToCdf: 2850, eurToCdf: 3100 });
    assert.equal(tOk.usdToCdf, 2850);
    assert.equal(tOk.eurToCdf, 3100);
    const tBad = normalizeR32TauxConfig({ usdToCdf: 5, eurToCdf: 9_999_999 }, buildDefaultR32TauxConfig());
    assert.equal(tBad.usdToCdf, 2300);
    assert.equal(tBad.eurToCdf, 2650);

    // Other normalizers
    assert.equal(normalizeR32SloganConfig({ slogan: '  NOUVEAU SLOGAN  ' }).slogan, 'NOUVEAU SLOGAN');
    assert.equal(normalizeR32PanneauEtatConfig({ enabled: false }, buildDefaultR32PanneauEtatConfig()).enabled, false);
    assert.equal(
      normalizeR32PartenairesConfig({ bannerEnabled: false }, buildDefaultR32PartenairesConfig()).bannerEnabled,
      false
    );
    assert.equal(
      normalizeR32AssistantConfig({ enabled: false, handoffWhatsappEnabled: false }, buildDefaultR32AssistantConfig())
        .enabled,
      false
    );
    assert.equal(
      normalizeR32GlobalMessageConfig({ title: 'Promo', subtitle: 'Sub', enabled: true }).enabled,
      true
    );
    assert.equal(
      normalizeR32PricingRatesConfig({ usdToCdf: 2500, eurToCdf: 2800, freeUntilJanuary: true }).freeUntilJanuary,
      true
    );
  }

  // 3. isRegistrationRoleAllowed per role
  {
    const cfg = normalizeR32InscriptionsConfig(
      {
        clientsEnabled: false,
        expertsEnabled: true,
        vendorsEnabled: false,
        suppliersEnabled: true,
        companiesEnabled: false,
        closedMessage: 'Inscriptions fermées temporairement',
      },
      buildDefaultR32InscriptionsConfig()
    );
    assert.equal(isRegistrationRoleAllowed(cfg, 'CLIENT').allowed, false);
    assert.equal(isRegistrationRoleAllowed(cfg, 'CLIENT').message, 'Inscriptions fermées temporairement');
    assert.equal(isRegistrationRoleAllowed(cfg, 'EXPERT').allowed, true);
    assert.equal(isRegistrationRoleAllowed(cfg, 'PRESTATAIRE').allowed, true);
    assert.equal(isRegistrationRoleAllowed(cfg, 'VENDEUR').allowed, false);
    assert.equal(isRegistrationRoleAllowed(cfg, 'FOURNISSEUR').allowed, true);
    assert.equal(isRegistrationRoleAllowed(cfg, 'ENTREPRISE').allowed, false);
    assert.equal(isRegistrationRoleAllowed(cfg, 'ADMIN').allowed, true);
    assert.equal(isRegistrationRoleAllowed(null, 'CLIENT').allowed, true);
  }

  // 4. Read-only bootstrap: missing docs return fallback_not_found and NEVER write
  await withSavedEnv(async () => {
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;

    const methods: string[] = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      methods.push((init?.method || 'GET').toUpperCase());
      return new Response(JSON.stringify({ error: { code: 404, status: 'NOT_FOUND' } }), { status: 404 });
    }) as typeof fetch;

    try {
      const db = makeEmptyDb();
      const bundle = await resolveAuthoritativeR32Bundle(db);
      assert.equal(bundle.meta.taux.exists, false);
      assert.equal(bundle.meta.taux.source, 'fallback_not_found');
      assert.equal(bundle.meta.maintenance_standby.source, 'fallback_not_found');
      assert.equal(bundle.meta.assistant_config.source, 'fallback_not_found');
      assert.ok(methods.length > 0);
      assert.equal(methods.every((m) => m === 'GET'), true, 'Bootstrap read must NEVER issue writes');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  // 5. Commit fails honestly on HTTP error and succeeds atomically with journal_admin_r32 entry
  await withSavedEnv(async () => {
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;

    // 5a: missing SA and missing bearer token
    const noAuthRes = await commitR32DocsWithAudit({
      primaryDocId: 'panneau_etat',
      primaryPayload: { id: 'panneau_etat', enabled: false },
      settingKey: 'panneau_etat',
      settingLabel: 'Panneau publicitaire',
      oldValue: 'ACTIVÉ',
      newValue: 'EN PAUSE',
      actor: TEST_ACTOR,
    });
    assert.equal(noAuthRes.ok, false);
    assert.equal(noAuthRes.firestoreConfirmed, false);
    assert.equal(noAuthRes.code, 'SERVICE_ACCOUNT_MISSING');

    // 5b: HTTP 403 permission denied must return firestoreConfirmed: false
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () => {
      return new Response(JSON.stringify({ error: { status: 'PERMISSION_DENIED' } }), { status: 403 });
    }) as typeof fetch;

    try {
      const deniedRes = await commitR32DocsWithAudit({
        primaryDocId: 'panneau_etat',
        primaryPayload: { id: 'panneau_etat', enabled: false },
        settingKey: 'panneau_etat',
        settingLabel: 'Panneau publicitaire',
        oldValue: 'ACTIVÉ',
        newValue: 'EN PAUSE',
        actor: TEST_ACTOR,
        firebaseIdToken: 'expired-token',
      });
      assert.equal(deniedRes.ok, false);
      assert.equal(deniedRes.firestoreConfirmed, false);
      assert.equal(deniedRes.code, 'PERMISSION_DENIED');
      assert.equal(deniedRes.httpStatus, 403);
    } finally {
      globalThis.fetch = origFetch;
    }

    // 5c: HTTP 200 writes both primary doc + immutable journal_admin_r32 entry (exists: false precondition)
    let capturedWrites: Array<{ update?: { name?: string }; currentDocument?: { exists?: boolean } }> = [];
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes(':commit')) {
        const body = JSON.parse(String(init?.body || '{}')) as { writes: typeof capturedWrites };
        capturedWrites = body.writes || [];
        return new Response(JSON.stringify({ writeResults: [{}, {}] }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;

    try {
      const okRes = await commitR32DocsWithAudit({
        primaryDocId: 'slogan_defilant',
        primaryPayload: buildDefaultR32SloganConfig() as unknown as Record<string, unknown>,
        settingKey: 'slogan_defilant',
        settingLabel: 'Slogan défilant',
        oldValue: 'ANCIEN',
        newValue: 'NOUVEAU',
        actor: TEST_ACTOR,
        firebaseIdToken: 'boss-valid-token',
      });
      assert.equal(okRes.ok, true);
      assert.equal(okRes.firestoreConfirmed, true);
      assert.ok(okRes.auditEntry);
      assert.equal(capturedWrites.length, 2);
      assert.ok(capturedWrites[0].update?.name?.endsWith('/documents/parametres/slogan_defilant'));
      assert.ok(capturedWrites[1].update?.name?.includes(`/documents/${R32_JOURNAL_COLLECTION}/`));
      assert.equal(capturedWrites[1].currentDocument?.exists, false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  // 6. Seed-if-missing skips existing Firestore docs and enforces exists: false precondition
  await withSavedEnv(async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
      type: 'service_account',
      project_id: 'nayopro-gratuit',
      client_email: 'firebase-adminsdk@nayopro-gratuit.iam.gserviceaccount.com',
      private_key: privateKey,
    });

    const existingDocs = new Set(['taux', 'slogan_defilant', 'maintenance_standby']);
    let committedWrites: Array<{ update?: { name?: string }; currentDocument?: { exists?: boolean } }> = [];
    const origFetch = globalThis.fetch;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'mock-sa-token', expires_in: 3600 }), { status: 200 });
      }
      if (url.includes(':commit')) {
        const body = JSON.parse(String(init?.body || '{}')) as { writes: typeof committedWrites };
        committedWrites = body.writes || [];
        return new Response(JSON.stringify({ writeResults: committedWrites.map(() => ({})) }), { status: 200 });
      }
      const match = url.match(/\/documents\/parametres\/([^/?]+)/);
      if (match && existingDocs.has(match[1])) {
        return new Response(
          JSON.stringify({
            name: `projects/nayopro-gratuit/databases/db/documents/parametres/${match[1]}`,
            fields: objectToFirestoreFields({ id: match[1] }),
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({ error: { code: 404, status: 'NOT_FOUND' } }), { status: 404 });
    }) as typeof fetch;

    try {
      const res = await seedMissingParametresToFirestore(makeEmptyDb(), TEST_ACTOR);
      assert.equal(res.ok, true);
      assert.equal(res.firestoreConfirmed, true);
      assert.deepEqual(res.skippedExistingKeys.sort(), ['maintenance_standby', 'slogan_defilant', 'taux']);
      assert.equal(res.seededKeys.includes('taux'), false);
      assert.equal(res.seededKeys.includes('slogan_defilant'), false);
      assert.equal(res.seededKeys.includes('maintenance_standby'), false);
      assert.equal(res.seededKeys.length, 7);
      // 7 docs + 7 immutable audit entries = 14 writes, ALL with currentDocument.exists === false
      assert.equal(committedWrites.length, 14);
      assert.equal(
        committedWrites.every((w) => w.currentDocument?.exists === false),
        true,
        'Every seed write and audit entry must enforce exists: false so nothing is overwritten'
      );
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  console.log('ALL R32 Settings Firestore tests passed');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
