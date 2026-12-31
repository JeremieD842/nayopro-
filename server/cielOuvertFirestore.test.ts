import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  buildDefaultCielOuvertSchedule,
  computeCielOuvertMarketWindow,
  isCielOuvertClientOpen,
  normalizeCielOuvertSchedulePayload,
} from '../shared/cielOuvertWindow.ts';
import {
  cielOuvertOrderFromFirestoreDoc,
  cielOuvertOrderToFirestoreFields,
  cielOuvertScheduleFromFirestoreDoc,
  cielOuvertScheduleToFirestoreFields,
  cielOuvertTableFromFirestoreDoc,
  cielOuvertTableToFirestoreFields,
  hydrateCielOuvertOrderByCodeFromFirestore,
  hydrateCielOuvertTableByIdFromFirestore,
  readCielOuvertScheduleFromFirestore,
  resolveAuthoritativeCielOuvertSchedule,
  syncCielOuvertOrdersFromFirestore,
  syncCielOuvertTablesFromFirestore,
  upsertCielOuvertTableIntoDb,
  writeCielOuvertScheduleToFirestore,
} from './cielOuvertFirestore.ts';
import { clearServiceAccountTokenCache } from './firebaseServiceAccount.ts';
import type { DatabaseState } from './store.ts';
import type { CielOuvertOrderRecord, CielOuvertTableRecord } from '../src/types.ts';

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

  // 7. Table TBL-011 serialization & cold-container Firestore hydration preserves owner, formula 2H, and paid usedLiveMinutes
  await withSavedEnv(async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
      type: 'service_account',
      project_id: 'nayopro-gratuit',
      client_email: 'firebase-adminsdk@nayopro-gratuit.iam.gserviceaccount.com',
      private_key: privateKey,
    });

    const sampleTable: CielOuvertTableRecord = {
      id: 'co-tbl-1735600000-ab12',
      tableNumber: 'TBL-011',
      userId: 'usr-seller-011',
      providerId: 'prv-seller-011',
      sellerName: 'Mama Merveille',
      sellerMatricule: 'NAYO-VD-0011',
      sellerPhone: '+243810000011',
      sellerPhotoUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
      voterCardRef: 'CE-2026-011',
      province: 'Kinshasa',
      commune: 'Gombe',
      formulaId: '2H',
      formulaLabel: '2 Heures Live',
      durationDays: 1,
      maxPhotos: 5,
      maxVideos: 1,
      maxLiveMinutes: 120,
      usedLiveMinutes: 18.5,
      pricePaidUsd: 5,
      pricePaidCdf: 11500,
      conditionsAccepted: true,
      conditionsAcceptedAt: '2026-12-31T08:00:00.000Z',
      operator: 'M-Pesa',
      transactionRef: 'MPESA011XYZ',
      paymentStatus: 'PAYÉ',
      status: 'ACTIF',
      assignedAt: '2026-12-31T08:00:00.000Z',
      expiresAt: '2026-12-31T10:00:00.000Z',
      photos: ['https://res.cloudinary.com/demo/image/upload/sample.jpg'],
      videos: [],
      products: [
        {
          id: 'co-prod-1',
          name: 'Pagne Wax',
          priceCdf: 35000,
          stockQuantity: 10,
          soldQuantity: 2,
          createdAt: '2026-12-31T08:05:00.000Z',
          updatedAt: '2026-12-31T08:05:00.000Z',
        },
      ],
      likesCount: 7,
      followersCount: 3,
      followerUserIds: ['u1', 'u2', 'u3'],
      isLiveNow: false,
      liveStartedAt: null,
    };

    const tableFields = cielOuvertTableToFirestoreFields(sampleTable, '2026-12-31T08:20:00.000Z');
    const decodedTable = cielOuvertTableFromFirestoreDoc({
      name: 'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/ciel_ouvert_tables/co-tbl-1735600000-ab12',
      fields: tableFields,
    });
    assert.ok(decodedTable);
    assert.equal(decodedTable.tableNumber, 'TBL-011');
    assert.equal(decodedTable.userId, 'usr-seller-011');
    assert.equal(decodedTable.formulaId, '2H');
    assert.equal(decodedTable.maxLiveMinutes, 120);
    assert.equal(decodedTable.usedLiveMinutes, 18.5);
    assert.equal(decodedTable.expiresAt, '2026-12-31T10:00:00.000Z');
    assert.equal(decodedTable.products.length, 1);

    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'mock-sa-token', expires_in: 3600 }), { status: 200 });
      }
      if (url.includes('/documents/ciel_ouvert_tables/co-tbl-1735600000-ab12')) {
        return new Response(
          JSON.stringify({
            name: 'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/ciel_ouvert_tables/co-tbl-1735600000-ab12',
            fields: tableFields,
          }),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;

    try {
      const coldDb = {
        cielOuvertTables: [],
        cielOuvertOrders: [],
        matriculeCounters: { CL: 1, PR: 1, VD: 1, FR: 1, EN: 1, MAT: 1, CMD: 1, DEV: 1, FAC: 1, ENG: 1, COM: 1, TBL: 0, COCMD: 0, COFAC: 0 },
      } as unknown as DatabaseState;

      const hydrated = await hydrateCielOuvertTableByIdFromFirestore('co-tbl-1735600000-ab12', coldDb);
      assert.ok(hydrated, 'Cold container must hydrate TBL-011 from Firestore instead of 404');
      assert.equal(hydrated.tableNumber, 'TBL-011');
      assert.equal(hydrated.userId, 'usr-seller-011');
      assert.equal(hydrated.formulaId, '2H');
      assert.equal(hydrated.usedLiveMinutes, 18.5);
      assert.equal(coldDb.matriculeCounters.TBL, 11);

      // Merger protects higher usedLiveMinutes against stale reads
      const merged = upsertCielOuvertTableIntoDb(coldDb, { ...sampleTable, usedLiveMinutes: 5 });
      assert.equal(merged.usedLiveMinutes, 18.5);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  // 8. Order pickupCode hydration across containers via :runQuery
  await withSavedEnv(async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
      type: 'service_account',
      project_id: 'nayopro-gratuit',
      client_email: 'firebase-adminsdk@nayopro-gratuit.iam.gserviceaccount.com',
      private_key: privateKey,
    });

    const sampleOrder: CielOuvertOrderRecord = {
      id: 'co-ord-1735600099-zz11',
      orderNumber: 'NAYO-COCMD-0001',
      tableId: 'co-tbl-1735600000-ab12',
      tableNumber: 'TBL-011',
      sellerUserId: 'usr-seller-011',
      sellerName: 'Mama Merveille',
      productId: 'co-prod-1',
      productName: 'Pagne Wax',
      quantity: 1,
      unitPriceCdf: 35000,
      totalAmountCdf: 35000,
      remainingAfterOrder: 7,
      buyerName: 'Client Kinshasa',
      buyerPhone: '+243820000099',
      operator: 'M-Pesa',
      transactionRef: 'ORDREF001',
      paymentStatus: 'PAYÉ',
      pickupCode: 'NYP-445566',
      codeStatus: 'VALIDE',
      invoiceId: 'inv-co-1',
      invoiceNumber: 'NAYO-COFAC-0001',
      createdAt: '2026-12-31T08:15:00.000Z',
      paidAt: '2026-12-31T08:16:00.000Z',
    };

    const orderFields = cielOuvertOrderToFirestoreFields(sampleOrder, '2026-12-31T08:16:00.000Z');
    const decodedOrder = cielOuvertOrderFromFirestoreDoc({
      name: 'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/ciel_ouvert_orders/co-ord-1735600099-zz11',
      fields: orderFields,
    });
    assert.ok(decodedOrder);
    assert.equal(decodedOrder.pickupCode, 'NYP-445566');
    assert.equal(decodedOrder.codeStatus, 'VALIDE');

    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'mock-sa-token', expires_in: 3600 }), { status: 200 });
      }
      if (url.includes(':runQuery')) {
        return new Response(
          JSON.stringify([
            {
              document: {
                name: 'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/ciel_ouvert_orders/co-ord-1735600099-zz11',
                fields: orderFields,
              },
            },
          ]),
          { status: 200 }
        );
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;

    try {
      const coldDb = {
        cielOuvertTables: [],
        cielOuvertOrders: [],
        matriculeCounters: { CL: 1, PR: 1, VD: 1, FR: 1, EN: 1, MAT: 1, CMD: 1, DEV: 1, FAC: 1, ENG: 1, COM: 1, TBL: 0, COCMD: 0, COFAC: 0 },
      } as unknown as DatabaseState;

      const found = await hydrateCielOuvertOrderByCodeFromFirestore('NYP-445566', coldDb);
      assert.ok(found);
      assert.equal(found.id, 'co-ord-1735600099-zz11');
      assert.equal(found.sellerUserId, 'usr-seller-011');
      assert.equal(coldDb.matriculeCounters.COCMD, 1);
      assert.equal(coldDb.matriculeCounters.COFAC, 1);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  // 9. Backfill local TBL-011 & local orders to Firestore with currentDocument.exists=false, without overwriting newer remote docs
  await withSavedEnv(async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
      type: 'service_account',
      project_id: 'nayopro-gratuit',
      client_email: 'firebase-adminsdk@nayopro-gratuit.iam.gserviceaccount.com',
      private_key: privateKey,
    });

    const localTbl011: CielOuvertTableRecord = {
      id: 'co-tbl-legacy-011',
      tableNumber: 'TBL-011',
      userId: 'usr-boss-011',
      sellerName: 'Boss Stand 011',
      sellerMatricule: 'NAYO-VD-0011',
      sellerPhone: '+243810000011',
      sellerPhotoUrl: 'https://res.cloudinary.com/demo/image/upload/sample.jpg',
      voterCardRef: 'CE-2026-011',
      province: 'Kinshasa',
      commune: 'Gombe',
      formulaId: '2H',
      formulaLabel: '2 Heures Live',
      durationDays: 1,
      maxPhotos: 5,
      maxVideos: 1,
      maxLiveMinutes: 120,
      usedLiveMinutes: 25,
      pricePaidUsd: 0,
      pricePaidCdf: 0,
      conditionsAccepted: true,
      conditionsAcceptedAt: '2026-12-31T06:00:00.000Z',
      paymentStatus: 'PAYÉ',
      status: 'ACTIF',
      assignedAt: '2026-12-31T06:00:00.000Z',
      expiresAt: '2026-12-31T08:00:00.000Z',
      photos: ['https://res.cloudinary.com/demo/image/upload/sample.jpg'],
      videos: [],
      products: [],
      likesCount: 2,
      followersCount: 1,
      followerUserIds: ['u1'],
      isLiveNow: false,
      liveStartedAt: null,
    };

    const newerRemoteTbl: CielOuvertTableRecord = {
      ...localTbl011,
      id: 'co-tbl-remote-012',
      tableNumber: 'TBL-012',
      usedLiveMinutes: 52,
    };
    const remoteTblFields = cielOuvertTableToFirestoreFields(newerRemoteTbl, '2026-12-31T09:00:00.000Z');

    const localLegacyOrder: CielOuvertOrderRecord = {
      id: 'co-ord-legacy-011',
      orderNumber: 'NAYO-COCMD-0002',
      tableId: 'co-tbl-legacy-011',
      tableNumber: 'TBL-011',
      sellerUserId: 'usr-boss-011',
      sellerName: 'Boss Stand 011',
      productId: 'co-prod-1',
      productName: 'Produit Test',
      quantity: 1,
      unitPriceCdf: 15000,
      totalAmountCdf: 15000,
      remainingAfterOrder: 4,
      buyerName: 'Acheteur Legacy',
      buyerPhone: '+243820000111',
      operator: 'M-Pesa',
      transactionRef: 'LEG011REF',
      paymentStatus: 'PAYÉ',
      pickupCode: 'NYP-778899',
      codeStatus: 'VALIDE',
      invoiceId: 'inv-leg-1',
      invoiceNumber: 'NAYO-COFAC-0002',
      createdAt: '2026-12-31T06:30:00.000Z',
      paidAt: '2026-12-31T06:31:00.000Z',
    };

    const committedWrites: Array<{ name: string; existsCond?: boolean }> = [];
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'mock-sa-token', expires_in: 3600 }), { status: 200 });
      }
      if (url.includes('/documents/ciel_ouvert_tables') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({
            documents: [
              {
                name: 'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/ciel_ouvert_tables/co-tbl-remote-012',
                fields: remoteTblFields,
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('/documents/ciel_ouvert_orders') && (!init?.method || init.method === 'GET')) {
        return new Response(JSON.stringify({ documents: [] }), { status: 200 });
      }
      if (url.includes(':commit')) {
        const body = JSON.parse(String(init?.body || '{}')) as {
          writes: Array<{ update?: { name?: string }; currentDocument?: { exists?: boolean } }>;
        };
        for (const w of body.writes || []) {
          committedWrites.push({
            name: w.update?.name || '',
            existsCond: w.currentDocument?.exists,
          });
        }
        return new Response(JSON.stringify({ writeResults: [{}] }), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;

    try {
      const warmContainerDb = {
        cielOuvertTables: [localTbl011, { ...newerRemoteTbl, usedLiveMinutes: 10 }],
        cielOuvertOrders: [localLegacyOrder],
        matriculeCounters: { CL: 1, PR: 1, VD: 1, FR: 1, EN: 1, MAT: 1, CMD: 1, DEV: 1, FAC: 1, ENG: 1, COM: 1, TBL: 0, COCMD: 0, COFAC: 0 },
      } as unknown as DatabaseState;

      const tblSync = await syncCielOuvertTablesFromFirestore(warmContainerDb);
      const ordSync = await syncCielOuvertOrdersFromFirestore(warmContainerDb);

      assert.equal(tblSync.ok, true);
      assert.equal(tblSync.backfilled, 1);
      assert.equal(ordSync.ok, true);
      assert.equal(ordSync.backfilled, 1);

      // Remote TBL-012 newer usedLiveMinutes (52) was preserved, NOT overwritten by local 10
      const tbl012 = warmContainerDb.cielOuvertTables.find((t) => t.id === 'co-tbl-remote-012');
      assert.equal(tbl012?.usedLiveMinutes, 52);

      // Only missing local records (co-tbl-legacy-011 and co-ord-legacy-011) were committed with currentDocument.exists=false
      assert.equal(committedWrites.length, 2);
      assert.ok(committedWrites.some((w) => w.name.endsWith('/ciel_ouvert_tables/co-tbl-legacy-011') && w.existsCond === false));
      assert.ok(committedWrites.some((w) => w.name.endsWith('/ciel_ouvert_orders/co-ord-legacy-011') && w.existsCond === false));
      assert.equal(committedWrites.some((w) => w.name.endsWith('/co-tbl-remote-012')), false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  console.log('ALL Ciel Ouvert Firestore + Rule 32 tests passed');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
