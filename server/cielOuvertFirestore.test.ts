import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  buildDefaultCielOuvertSchedule,
  computeCielOuvertMarketWindow,
  isCielOuvertClientOpen,
  normalizeCielOuvertSchedulePayload,
} from '../shared/cielOuvertWindow.ts';
import {
  cielOuvertScheduleFromFirestoreDoc,
  cielOuvertScheduleToFirestoreFields,
  readCielOuvertScheduleFromFirestore,
  resolveAuthoritativeCielOuvertSchedule,
  writeCielOuvertScheduleToFirestore,
} from './cielOuvertFirestore.ts';
import { clearServiceAccountTokenCache } from './firebaseServiceAccount.ts';
import type { DatabaseState } from './store.ts';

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

async function runTests() {
  const { privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  // 1. Round-trip Firestore fields serialization (no secret fields, preserves OUVERT + custom prices)
  {
    const base = buildDefaultCielOuvertSchedule(Date.UTC(2026, 11, 30, 12, 0, 0));
    const custom = normalizeCielOuvertSchedulePayload(
      {
        enabled: true,
        mode: 'OUVERT',
        dailyStartTime: '07:30',
        dailyEndTime: '23:00',
        priceCurrency: 'CDF',
        formulaPrices: { '2H': 12000, '6H': 28000, '10H': 45000, '24H': 80000 },
        commissionPercent: 5,
        bannerText: 'GRAND LIVE KINSHASA',
        updatedAt: '2026-12-30T12:00:00.000Z',
        updatedBy: 'Boss Test',
      },
      base
    );

    const fields = cielOuvertScheduleToFirestoreFields(custom);
    const forbiddenFields = ['ownerId', 'userId', 'authorId', 'email', 'telephone', 'phone', 'password', 'secretCode'];
    for (const key of forbiddenFields) {
      assert.equal(key in fields, false, `Forbidden field ${key} must not appear in parametres/ciel_ouvert`);
    }

    const decoded = cielOuvertScheduleFromFirestoreDoc({
      name: 'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/parametres/ciel_ouvert',
      fields,
    });
    assert.ok(decoded, 'Decoded Firestore document must not be null');
    assert.equal(decoded.enabled, true);
    assert.equal(decoded.mode, 'OUVERT');
    assert.equal(decoded.dailyStartTime, '07:30');
    assert.equal(decoded.dailyEndTime, '23:00');
    assert.equal(decoded.priceCurrency, 'CDF');
    assert.equal(decoded.formulaPrices?.['2H'], 12000);
    assert.equal(decoded.commissionPercent, 5);
    assert.equal(decoded.bannerText, 'GRAND LIVE KINSHASA');
  }

  // 2. Write fails honestly when both Service Account and Boss Firebase ID token are absent
  await withSavedEnv(async () => {
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;

    const schedule = normalizeCielOuvertSchedulePayload({ enabled: true, mode: 'OUVERT' });
    const res = await writeCielOuvertScheduleToFirestore(schedule);
    assert.equal(res.ok, false);
    assert.equal(res.code, 'SERVICE_ACCOUNT_MISSING');
    assert.equal(res.httpStatus, 503);
    assert.equal(res.confirmedAtIso, undefined);
  });

  // 3. Bearer fallback commit succeeds when Boss Google Auth ID token is supplied
  await withSavedEnv(async () => {
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;

    const origFetch = globalThis.fetch;
    let capturedAuth = '';
    let capturedDocName = '';

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes(':commit')) {
        capturedAuth = String((init?.headers as Record<string, string>)?.Authorization || '');
        const parsed = JSON.parse(String(init?.body || '{}')) as {
          writes: Array<{ update?: { name?: string } }>;
        };
        capturedDocName = parsed.writes?.[0]?.update?.name || '';
        return new Response(JSON.stringify({ writeResults: [{}] }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;

    try {
      const schedule = normalizeCielOuvertSchedulePayload({ enabled: true, mode: 'OUVERT' });
      const res = await writeCielOuvertScheduleToFirestore(schedule, {
        firebaseIdToken: 'boss-id-token-abc',
      });
      assert.equal(res.ok, true);
      assert.equal(res.code, 'OK');
      assert.ok(res.confirmedAtIso);
      assert.equal(capturedAuth, 'Bearer boss-id-token-abc');
      assert.ok(capturedDocName.endsWith('/documents/parametres/ciel_ouvert'));
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  // 4. Multi-instance cold start: stale local db.cielOuvertSchedule=false MUST be overridden by Firestore=true; zero writes on GET
  await withSavedEnv(async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
      type: 'service_account',
      project_id: 'nayopro-gratuit',
      client_email: 'firebase-adminsdk@nayopro-gratuit.iam.gserviceaccount.com',
      private_key: privateKey,
    });

    const remoteSchedule = normalizeCielOuvertSchedulePayload({
      enabled: true,
      mode: 'OUVERT',
      updatedAt: '2026-12-30T14:00:00.000Z',
      updatedBy: 'Boss NAYO PRO',
    });
    const remoteFields = cielOuvertScheduleToFirestoreFields(remoteSchedule);
    const mutations: string[] = [];
    const origFetch = globalThis.fetch;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method || 'GET').toUpperCase();
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'mock-sa-token', expires_in: 3600 }), {
          status: 200,
        });
      }
      if (method !== 'GET' || url.includes(':commit')) {
        mutations.push(`${method} ${url}`);
        return new Response('{}', { status: 500 });
      }
      if (url.includes('/documents/parametres/ciel_ouvert')) {
        return new Response(
          JSON.stringify({
            name: 'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/parametres/ciel_ouvert',
            fields: remoteFields,
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;

    try {
      const staleDb = {
        cielOuvertSchedule: normalizeCielOuvertSchedulePayload({ enabled: false, mode: 'FERME' }),
      } as unknown as DatabaseState;

      const resolved = await resolveAuthoritativeCielOuvertSchedule(staleDb);
      assert.equal(resolved.source, 'firestore');
      assert.equal(resolved.schedule.enabled, true);
      assert.equal(resolved.schedule.mode, 'OUVERT');
      assert.equal(staleDb.cielOuvertSchedule?.enabled, true);
      assert.equal(mutations.length, 0, 'Reading authoritative state must never write back to Firestore');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  // 5. NOT_FOUND on Firestore never triggers any write
  await withSavedEnv(async () => {
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;

    const origFetch = globalThis.fetch;
    const methods: string[] = [];
    globalThis.fetch = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      methods.push((init?.method || 'GET').toUpperCase());
      return new Response(JSON.stringify({ error: { code: 404, status: 'NOT_FOUND' } }), {
        status: 404,
      });
    }) as typeof fetch;

    try {
      const readRes = await readCielOuvertScheduleFromFirestore();
      assert.equal(readRes.ok, true);
      assert.equal(readRes.exists, false);
      assert.equal(readRes.source, 'not_found');
      assert.deepEqual(methods, ['GET']);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  // 6. Rule 32: OUVERT mode never auto-closes across hours or days; PROGRAMME respects Kinshasa UTC+1
  {
    const openSchedule = normalizeCielOuvertSchedulePayload({
      enabled: true,
      mode: 'OUVERT',
      startDateIso: '2026-11-01',
      durationDays: 1,
      dailyStartTime: '08:00',
      dailyEndTime: '22:00',
    });
    // 30 days later at 01:30 Kinshasa (00:30 UTC): OUVERT must STILL be open!
    const thirtyDaysLaterNightUtc = Date.UTC(2026, 11, 1, 0, 30, 0);
    const openWin = computeCielOuvertMarketWindow(openSchedule, thirtyDaysLaterNightUtc);
    assert.equal(openWin.isOpen, true);
    assert.equal(openWin.status, 'OUVERT');
    assert.equal(isCielOuvertClientOpen(openSchedule, openWin, thirtyDaysLaterNightUtc), true);

    const progSchedule = normalizeCielOuvertSchedulePayload({
      enabled: true,
      mode: 'PROGRAMME',
      startDateIso: '2026-12-30',
      durationDays: 2,
      dailyStartTime: '08:00',
      dailyEndTime: '22:00',
    });
    // 07:30 UTC = 08:30 Kinshasa UTC+1 -> inside [08:00, 22:00)
    const kin0830Utc = Date.UTC(2026, 11, 30, 7, 30, 0);
    const winIn = computeCielOuvertMarketWindow(progSchedule, kin0830Utc);
    assert.equal(winIn.isOpen, true);
    assert.equal(winIn.status, 'PROGRAMME_EN_COURS');

    // 21:30 UTC = 22:30 Kinshasa UTC+1 -> outside [08:00, 22:00)
    const kin2230Utc = Date.UTC(2026, 11, 30, 21, 30, 0);
    const winOut = computeCielOuvertMarketWindow(progSchedule, kin2230Utc);
    assert.equal(winOut.isOpen, false);
    assert.equal(winOut.status, 'PROGRAMME_ATTENTE');
  }

  console.log('ALL Ciel Ouvert Firestore + Rule 32 tests passed');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
