import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import {
  buildServiceAccountJwtAssertion,
  clearServiceAccountTokenCache,
  FirebaseServiceAccountError,
  hasFirebaseServiceAccountConfigured,
  readFirebaseServiceAccountFromEnv,
} from './firebaseServiceAccount.ts';
import { commitDurableRegistrationToFirestore } from './serverContext.ts';
import type { StoredUser } from './store.ts';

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
  return Promise.resolve()
    .then(fn)
    .finally(restore);
}

async function runTests() {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });

  // 1. Missing env vars -> SERVICE_ACCOUNT_MISSING
  await withSavedEnv(() => {
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    delete process.env.FIREBASE_CLIENT_EMAIL;
    delete process.env.FIREBASE_PRIVATE_KEY;
    assert.equal(hasFirebaseServiceAccountConfigured('nayopro-gratuit'), false);
    assert.throws(
      () => readFirebaseServiceAccountFromEnv('nayopro-gratuit'),
      (err: unknown) => err instanceof FirebaseServiceAccountError && err.code === 'SERVICE_ACCOUNT_MISSING'
    );
  });

  // 2. Project mismatch -> SERVICE_ACCOUNT_INVALID
  await withSavedEnv(() => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
      type: 'service_account',
      project_id: 'other-project',
      client_email: 'firebase-adminsdk@other-project.iam.gserviceaccount.com',
      private_key: privateKey,
    });
    assert.throws(
      () => readFirebaseServiceAccountFromEnv('nayopro-gratuit'),
      (err: unknown) => err instanceof FirebaseServiceAccountError && err.code === 'SERVICE_ACCOUNT_INVALID'
    );
  });

  // 3. Valid JSON + base64 + split env vars + valid RS256 signature verification
  await withSavedEnv(() => {
    const saObj = {
      type: 'service_account',
      project_id: 'nayopro-gratuit',
      client_email: 'firebase-adminsdk@nayopro-gratuit.iam.gserviceaccount.com',
      private_key: privateKey,
    };
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = Buffer.from(JSON.stringify(saObj), 'utf8').toString('base64');
    assert.equal(hasFirebaseServiceAccountConfigured('nayopro-gratuit'), true);
    const sa = readFirebaseServiceAccountFromEnv('nayopro-gratuit');
    const assertion = buildServiceAccountJwtAssertion(sa, 1700000000);
    const parts = assertion.split('.');
    assert.equal(parts.length, 3);
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${parts[0]}.${parts[1]}`);
    verifier.end();
    assert.equal(verifier.verify(publicKey, Buffer.from(parts[2], 'base64url')), true);

    const decodedPayload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')) as {
      scope: string;
      aud: string;
      iss: string;
    };
    assert.equal(decodedPayload.scope, 'https://www.googleapis.com/auth/datastore');
    assert.equal(decodedPayload.aud, 'https://oauth2.googleapis.com/token');
    assert.equal(decodedPayload.iss, saObj.client_email);
  });

  // 4. Split env vars with escaped \n private key
  await withSavedEnv(() => {
    delete process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
    process.env.FIREBASE_CLIENT_EMAIL = 'firebase-adminsdk@nayopro-gratuit.iam.gserviceaccount.com';
    process.env.FIREBASE_PRIVATE_KEY = privateKey.replace(/\n/g, '\\n');
    process.env.FIREBASE_PROJECT_ID = 'nayopro-gratuit';
    const sa = readFirebaseServiceAccountFromEnv('nayopro-gratuit');
    assert.equal(sa.projectId, 'nayopro-gratuit');
    assert.ok(sa.privateKey.includes('\n-----END PRIVATE KEY-----'));
  });

  // 5. Atomic commit sends users/, utilisateurs/, and auth_lookup/ with exists:false and NO plaintext codeSecret
  await withSavedEnv(async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
      type: 'service_account',
      project_id: 'nayopro-gratuit',
      client_email: 'firebase-adminsdk@nayopro-gratuit.iam.gserviceaccount.com',
      private_key: privateKey,
    });

    const origFetch = globalThis.fetch;
    let capturedCommitBody: { writes: Array<Record<string, unknown>> } = { writes: [] };
    let capturedCommitAuthHeader = '';

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'mock-sa-token-xyz', expires_in: 3600 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes(':commit')) {
        capturedCommitAuthHeader = String((init?.headers as Record<string, string>)?.Authorization || '');
        capturedCommitBody = JSON.parse(String(init?.body || '{}')) as {
          writes: Array<Record<string, unknown>>;
        };
        return new Response(JSON.stringify({ writeResults: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;

    try {
      const sampleUser: StoredUser = {
        id: 'usr-test-1234',
        role: 'CLIENT',
        name: 'Jean Test',
        email: 'jean@example.com',
        phone: '+243853596856',
        whatsappVerified: false,
        hasSecretCode: true,
        conditionsAccepted: true,
        province: 'Kinshasa',
        commune: 'Gombe',
        matricule: 'NAYO-CL-0022',
        suspended: false,
        createdAt: '2026-12-29T10:00:00.000Z',
        passwordHash: 'scrypt-pw-hash',
        secretCodeHash: 'scrypt-secret-hash',
        sessionVersion: 1,
      };
      const commitRes = await commitDurableRegistrationToFirestore({ user: sampleUser, provider: null });
      assert.equal(commitRes.ok, true);
      assert.equal(capturedCommitAuthHeader, 'Bearer mock-sa-token-xyz');
      const writes = capturedCommitBody.writes || [];
      assert.equal(writes.length, 5); // users + utilisateurs + em_ + ph_ + mt_
      for (const w of writes) {
        assert.deepEqual(w.currentDocument, { exists: false });
      }
      const rawJson = JSON.stringify(writes);
      assert.equal(rawJson.includes('codeSecret'), false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  // 6. 409 ALREADY_EXISTS maps cleanly without throwing
  await withSavedEnv(async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
      type: 'service_account',
      project_id: 'nayopro-gratuit',
      client_email: 'firebase-adminsdk@nayopro-gratuit.iam.gserviceaccount.com',
      private_key: privateKey,
    });
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'mock-sa-token-xyz', expires_in: 3600 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(JSON.stringify({ error: { code: 409, status: 'ALREADY_EXISTS' } }), {
        status: 409,
        headers: { 'Content-Type': 'application/json' },
      });
    }) as typeof fetch;

    try {
      const sampleUser: StoredUser = {
        id: 'usr-test-conflict',
        role: 'CLIENT',
        name: 'Jean Conflit',
        email: '',
        phone: '+243853596856',
        whatsappVerified: false,
        hasSecretCode: true,
        conditionsAccepted: true,
        province: 'Kinshasa',
        commune: 'Gombe',
        matricule: 'NAYO-CL-0023',
        suspended: false,
        createdAt: '2026-12-29T10:00:00.000Z',
        passwordHash: 'scrypt-pw-hash',
        secretCodeHash: 'scrypt-secret-hash',
        sessionVersion: 1,
      };
      const res = await commitDurableRegistrationToFirestore({ user: sampleUser, provider: null });
      assert.equal(res.ok, false);
      assert.equal(res.code, 'ALREADY_EXISTS');
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  // 7. Read-only SA list/get helpers & auditGhostAccountsReadOnly (DURABLE OK / FANTÔME / ORPHELIN / DOUBLON, zero writes, masked phone)
  await withSavedEnv(async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
      type: 'service_account',
      project_id: 'nayopro-gratuit',
      client_email: 'firebase-adminsdk@nayopro-gratuit.iam.gserviceaccount.com',
      private_key: privateKey,
    });

    const {
      firestoreGetDocumentWithServiceAccount,
      firestoreListCollectionPageWithServiceAccount,
    } = await import('./firebaseServiceAccount.ts');
    const { auditGhostAccountsReadOnly, hashLookupKey } = await import('./serverContext.ts');

    const phOk = hashLookupKey('ph', '243853596856');
    const mtOk = hashLookupKey('mt', 'NAYO-CL-22');
    const phGhost = hashLookupKey('ph', '243853596857');
    const mtGhost = hashLookupKey('mt', 'NAYO-CL-21');
    const phOrphan = hashLookupKey('ph', '243811112222');
    const mtOrphan = hashLookupKey('mt', 'NAYO-CL-18');
    const phDup = hashLookupKey('ph', '243899998888');
    const mtDup1 = hashLookupKey('mt', 'NAYO-CL-30');
    const mtDup2 = hashLookupKey('mt', 'NAYO-CL-31');

    const usersDocs = [
      {
        name: 'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/users/usr-admin-owner',
        fields: {
          role: { stringValue: 'ADMIN' },
          name: { stringValue: 'Boss Nayo' },
          phone: { stringValue: '+243890000000' },
        },
      },
      {
        name: 'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/users/usr-ok',
        fields: {
          role: { stringValue: 'CLIENT' },
          name: { stringValue: 'Jean Durable' },
          matricule: { stringValue: 'NAYO-CL-0022' },
          phone: { stringValue: '+243853596856' },
          createdAt: { stringValue: '2026-12-28T10:00:00.000Z' },
        },
      },
      {
        name: 'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/users/usr-ghost',
        fields: {
          role: { stringValue: 'CLIENT' },
          name: { stringValue: 'Paul Fantome' },
          matricule: { stringValue: 'NAYO-CL-0021' },
          phone: { stringValue: '0853596857' },
        },
      },
      {
        name: 'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/users/usr-orphan',
        fields: {
          role: { stringValue: 'CLIENT' },
          name: { stringValue: 'Marc Orphelin' },
          matricule: { stringValue: 'NAYO-CL-0018' },
          phone: { stringValue: '+243811112222' },
        },
      },
      {
        name: 'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/users/usr-dup-1',
        fields: {
          role: { stringValue: 'CLIENT' },
          name: { stringValue: 'Alice Doublon 1' },
          matricule: { stringValue: 'NAYO-CL-0030' },
          phone: { stringValue: '0899998888' },
        },
      },
    ];

    const utilisateursDocs = [
      {
        name: 'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/utilisateurs/usr-ok',
        fields: {
          role: { stringValue: 'CLIENT' },
          nom: { stringValue: 'Jean Durable' },
          matricule: { stringValue: 'NAYO-CL-0022' },
          telephone: { stringValue: '+243853596856' },
        },
      },
      {
        name: 'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/utilisateurs/usr-ghost',
        fields: {
          role: { stringValue: 'CLIENT' },
          nom: { stringValue: 'Paul Fantome' },
          matricule: { stringValue: 'NAYO-CL-0021' },
          telephone: { stringValue: '0853596857' },
        },
      },
      {
        name: 'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/utilisateurs/usr-dup-1',
        fields: {
          role: { stringValue: 'CLIENT' },
          nom: { stringValue: 'Alice Doublon 1' },
          matricule: { stringValue: 'NAYO-CL-0030' },
          telephone: { stringValue: '0899998888' },
        },
      },
      {
        name: 'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/utilisateurs/usr-dup-2',
        fields: {
          role: { stringValue: 'CLIENT' },
          nom: { stringValue: 'Alice Doublon 2' },
          matricule: { stringValue: 'NAYO-CL-0031' },
          telephone: { stringValue: '+243899998888' },
        },
      },
    ];

    const authLookupDocs = new Map<string, string>([
      [phOk, 'usr-ok'],
      [mtOk, 'usr-ok'],
      [phOrphan, 'usr-orphan'],
      [mtOrphan, 'usr-orphan'],
      [phDup, 'usr-dup-1'],
      [mtDup1, 'usr-dup-1'],
      [mtDup2, 'usr-dup-2'],
    ]);

    const origFetch = globalThis.fetch;
    const firestoreMutations: string[] = [];
    const requestedUrls: string[] = [];

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const method = (init?.method || 'GET').toUpperCase();
      requestedUrls.push(`${method} ${url}`);
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'mock-sa-read-token', expires_in: 3600 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (method !== 'GET' || url.includes(':commit')) {
        firestoreMutations.push(`${method} ${url}`);
        return new Response('{}', { status: 500 });
      }
      if (url.includes('/documents/users?')) {
        return new Response(JSON.stringify({ documents: usersDocs, nextPageToken: 'page-2-users' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/documents/utilisateurs?')) {
        return new Response(JSON.stringify({ documents: utilisateursDocs }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes('/documents/users/usr-dup-2')) {
        return new Response(
          JSON.stringify({
            name: 'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/users/usr-dup-2',
            fields: { role: { stringValue: 'CLIENT' }, name: { stringValue: 'Alice Doublon 2' } },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      if (url.includes('/documents/utilisateurs/usr-orphan')) {
        return new Response(JSON.stringify({ error: { code: 404, status: 'NOT_FOUND' } }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const lookupMatch = url.match(/\/documents\/auth_lookup\/([^?]+)/);
      if (lookupMatch) {
        const docId = decodeURIComponent(lookupMatch[1]);
        const owner = authLookupDocs.get(docId);
        if (!owner) {
          return new Response(JSON.stringify({ error: { code: 404, status: 'NOT_FOUND' } }), {
            status: 404,
            headers: { 'Content-Type': 'application/json' },
          });
        }
        return new Response(
          JSON.stringify({
            name: `projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents/auth_lookup/${docId}`,
            fields: { userId: { stringValue: owner } },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;

    try {
      const pageCheck = await firestoreListCollectionPageWithServiceAccount({
        projectId: 'nayopro-gratuit',
        databaseId: 'ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a',
        collectionId: 'users',
        pageSize: 120,
      });
      assert.equal(pageCheck.ok, true);
      assert.equal(pageCheck.nextPageToken, 'page-2-users');
      assert.ok(requestedUrls.some((u) => u.includes('pageSize=50')));

      const missGet = await firestoreGetDocumentWithServiceAccount({
        projectId: 'nayopro-gratuit',
        databaseId: 'ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a',
        collectionId: 'auth_lookup',
        documentId: phGhost,
      });
      assert.equal(missGet.ok, true);
      assert.equal(missGet.exists, false);

      const report = await auditGhostAccountsReadOnly({ pageSize: 50 });
      assert.equal(firestoreMutations.length, 0);
      assert.equal(report.ok, true);
      assert.equal(report.pageSize, 50);
      assert.equal(report.hasMore, true);
      assert.equal(report.nextUsersPageToken, 'page-2-users');
      assert.equal(report.nextUtilisateursPageToken, null);
      assert.equal(report.entries.some((e) => e.userId === 'usr-admin-owner'), false);

      const byId = new Map(report.entries.map((e) => [e.userId, e]));
      assert.equal(byId.get('usr-ok')?.classification, 'DURABLE OK');
      assert.equal(byId.get('usr-ok')?.maskedPhone, '***6856');
      assert.equal(byId.get('usr-ghost')?.classification, 'FANTÔME');
      assert.equal(byId.get('usr-ghost')?.phExists, false);
      assert.equal(byId.get('usr-ghost')?.mtExists, false);
      assert.equal(byId.get('usr-orphan')?.classification, 'ORPHELIN');
      assert.equal(byId.get('usr-orphan')?.inUsers, true);
      assert.equal(byId.get('usr-orphan')?.inUtilisateurs, false);
      assert.equal(byId.get('usr-dup-1')?.classification, 'DOUBLON');
      assert.equal(byId.get('usr-dup-2')?.classification, 'DOUBLON');
      assert.equal(byId.get('usr-dup-2')?.maskedPhone, '***8888');

      assert.deepEqual(report.summary, {
        total: 5,
        durableOk: 1,
        fantomes: 1,
        orphelins: 1,
        doublons: 2,
      });
      assert.equal(
        report.reads.totalDocsRead,
        report.reads.usersDocsRead + report.reads.utilisateursDocsRead + report.reads.authLookupGets
      );
      const serialized = JSON.stringify(report);
      assert.equal(serialized.includes('0853596857'), false);
      assert.equal(serialized.includes('243853596856'), false);
      assert.equal(serialized.includes('0899998888'), false);
      assert.equal(serialized.includes(phGhost), false);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  // 8. runGhostRepairGo1Go2 (GO 1 CL-0003 ph_ + GO 2 Maguy CL-0009, snapshot first, Benyamin CL-0001 untouched, zero plaintext leaks)
  await withSavedEnv(async () => {
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
      type: 'service_account',
      project_id: 'nayopro-gratuit',
      client_email: 'firebase-adminsdk@nayopro-gratuit.iam.gserviceaccount.com',
      private_key: privateKey,
    });

    const { hashLookupKey } = await import('./serverContext.ts');
    const {
      BENYAMIN_USER_ID,
      JEREMIE_CL0003_USER_ID,
      MAGUY_USER_ID,
      PENDING_GHOST_CLEANUP_REGISTRY,
      runGhostRepairGo1Go2,
    } = await import('./ghostRepair.ts');

    const jPhId = hashLookupKey('ph', '243821338794');
    const jMtCanonId = hashLookupKey('mt', 'NAYO-CL-3');
    const mPhId = hashLookupKey('ph', '243812345678');
    const mMtNewId = hashLookupKey('mt', 'NAYO-CL-9');
    const cl1CanonId = hashLookupKey('mt', 'NAYO-CL-1');
    const cl1PadId = hashLookupKey('mt', 'NAYO-CL-0001');
    const dbPrefix =
      'projects/nayopro-gratuit/databases/ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a/documents';

    const store = new Map<string, { fields: Record<string, unknown> }>([
      [
        `users/${JEREMIE_CL0003_USER_ID}`,
        {
          fields: {
            name: { stringValue: 'Jérémie DIMBELE' },
            matricule: { stringValue: 'NAYO-CL-0003' },
            role: { stringValue: 'CLIENT' },
            phone: { stringValue: '+243821338794' },
            secretCodeHash: { stringValue: 'scrypt:salt:jeremiehash' },
            passwordHash: { stringValue: 'scrypt:salt:jeremiepw' },
            codeSecret: { stringValue: '9876' },
          },
        },
      ],
      [
        `utilisateurs/${JEREMIE_CL0003_USER_ID}`,
        {
          fields: {
            name: { stringValue: 'Jérémie DIMBELE' },
            matricule: { stringValue: 'NAYO-CL-0003' },
            role: { stringValue: 'CLIENT' },
            phone: { stringValue: '+243821338794' },
          },
        },
      ],
      [
        `auth_lookup/${jMtCanonId}`,
        {
          fields: {
            userId: { stringValue: JEREMIE_CL0003_USER_ID },
            matricule: { stringValue: 'NAYO-CL-0003' },
          },
        },
      ],
      [
        `users/${MAGUY_USER_ID}`,
        {
          fields: {
            name: { stringValue: 'Maguy Landa' },
            matricule: { stringValue: 'NAYO-CL-0001' },
            role: { stringValue: 'CLIENT' },
            phone: { stringValue: '+243812345678' },
            secretHash: { stringValue: 'scrypt:salt:maguyhash' },
            passwordHash: { stringValue: 'scrypt:salt:maguypw' },
          },
        },
      ],
      [
        `utilisateurs/${MAGUY_USER_ID}`,
        {
          fields: {
            name: { stringValue: 'Maguy Landa' },
            matricule: { stringValue: 'NAYO-CL-0001' },
            role: { stringValue: 'CLIENT' },
            phone: { stringValue: '+243812345678' },
          },
        },
      ],
      [
        `auth_lookup/${mPhId}`,
        {
          fields: {
            userId: { stringValue: MAGUY_USER_ID },
            matricule: { stringValue: 'NAYO-CL-0001' },
            secretHash: { stringValue: 'scrypt:salt:maguyhash' },
            passwordHash: { stringValue: 'scrypt:salt:maguypw' },
          },
        },
      ],
      [
        `auth_lookup/${cl1CanonId}`,
        {
          fields: {
            userId: { stringValue: BENYAMIN_USER_ID },
            matricule: { stringValue: 'NAYO-CL-0001' },
          },
        },
      ],
      [
        `auth_lookup/${cl1PadId}`,
        {
          fields: {
            userId: { stringValue: BENYAMIN_USER_ID },
            matricule: { stringValue: 'NAYO-CL-0001' },
          },
        },
      ],
    ]);

    const commitBatches: Array<Array<Record<string, unknown>>> = [];
    let failSnapshot = false;
    const origFetch = globalThis.fetch;

    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === 'https://oauth2.googleapis.com/token') {
        return new Response(JSON.stringify({ access_token: 'mock-sa-repair-token', expires_in: 3600 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (url.includes(':commit')) {
        const body = JSON.parse(String(init?.body || '{}')) as { writes: Array<Record<string, unknown>> };
        const isSnapshot = body.writes.some((w) =>
          String((w.update as { name?: string })?.name || '').includes('/sauvegardes_admin/')
        );
        if (isSnapshot && failSnapshot) {
          return new Response(JSON.stringify({ error: { code: 500, status: 'INTERNAL' } }), { status: 500 });
        }
        commitBatches.push(body.writes);
        // Apply mutations to in-memory fake Firestore so post-GET verification sees them
        for (const w of body.writes) {
          const upd = w.update as { name: string; fields: Record<string, unknown> };
          const rel = upd.name.replace(`${dbPrefix}/`, '');
          const prev = store.get(rel);
          const mask = (w.updateMask as { fieldPaths?: string[] } | undefined)?.fieldPaths;
          if (mask && prev) {
            const nextFields = { ...prev.fields };
            for (const fp of mask) {
              if (fp in upd.fields) nextFields[fp] = upd.fields[fp];
            }
            store.set(rel, { fields: nextFields });
          } else {
            store.set(rel, { fields: upd.fields });
          }
        }
        return new Response(JSON.stringify({ writeResults: [] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      const match = url.match(/\/documents\/([^?]+)$/);
      if (match) {
        const rel = decodeURIComponent(match[1]);
        const entry = store.get(rel);
        if (!entry) {
          return new Response(JSON.stringify({ error: { code: 404, status: 'NOT_FOUND' } }), { status: 404 });
        }
        return new Response(JSON.stringify({ name: `${dbPrefix}/${rel}`, fields: entry.fields }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;

    try {
      // 8a. Dry-run executes ZERO writes and lists 4 planned writes (1 ph_ + 2 matricule + 1 mt_)
      const dryReport = await runGhostRepairGo1Go2({
        dryRun: true,
        actions: ['ACTION_1_JEREMIE_PH', 'ACTION_2_MAGUY_CL0009'],
        executedBy: 'dimbelejeremie50@gmail.com',
      });
      assert.equal(dryReport.ok, true);
      assert.equal(dryReport.mode, 'dry-run');
      assert.equal(commitBatches.length, 0);
      assert.equal(dryReport.summary.plannedWrites, 4);
      assert.equal(dryReport.summary.appliedWrites, 0);
      assert.equal(dryReport.pendingRegistry.length, PENDING_GHOST_CLEANUP_REGISTRY.length);

      // 8b. Snapshot failure aborts cleanly with ZERO live mutations
      failSnapshot = true;
      const aborted = await runGhostRepairGo1Go2({
        dryRun: false,
        actions: ['ACTION_1_JEREMIE_PH', 'ACTION_2_MAGUY_CL0009'],
        executedBy: 'dimbelejeremie50@gmail.com',
      });
      assert.equal(aborted.ok, false);
      assert.equal(aborted.snapshotWritten, false);
      assert.equal(commitBatches.length, 0);
      failSnapshot = false;

      // 8c. Live execution: snapshot FIRST, then 4 writes; Benyamin untouched; zero plaintext leaks
      const execReport = await runGhostRepairGo1Go2({
        dryRun: false,
        actions: ['ACTION_1_JEREMIE_PH', 'ACTION_2_MAGUY_CL0009'],
        executedBy: 'dimbelejeremie50@gmail.com',
      });
      assert.equal(execReport.ok, true);
      assert.equal(execReport.snapshotWritten, true);
      assert.equal(commitBatches.length, 2);
      assert.ok(String((commitBatches[0][0].update as { name: string }).name).includes('/sauvegardes_admin/repair-ghosts-'));

      const liveWrites = commitBatches[1];
      assert.equal(liveWrites.length, 4);
      const rawLiveJson = JSON.stringify(liveWrites);
      assert.equal(rawLiveJson.includes('9876'), false);
      assert.equal(rawLiveJson.includes('codeSecret'), false);
      assert.equal(rawLiveJson.includes(BENYAMIN_USER_ID), false);
      assert.equal(rawLiveJson.includes(cl1CanonId), false);
      assert.equal(rawLiveJson.includes(cl1PadId), false);

      // Post-execution state checks
      assert.equal(
        ((store.get(`auth_lookup/${jPhId}`)?.fields.userId as { stringValue: string })?.stringValue),
        JEREMIE_CL0003_USER_ID
      );
      assert.equal(
        ((store.get(`auth_lookup/${jPhId}`)?.fields.secretHash as { stringValue: string })?.stringValue),
        'scrypt:salt:jeremiehash'
      );
      assert.equal(
        ((store.get(`users/${MAGUY_USER_ID}`)?.fields.matricule as { stringValue: string })?.stringValue),
        'NAYO-CL-0009'
      );
      assert.equal(
        ((store.get(`utilisateurs/${MAGUY_USER_ID}`)?.fields.matricule as { stringValue: string })?.stringValue),
        'NAYO-CL-0009'
      );
      assert.equal(
        ((store.get(`auth_lookup/${mMtNewId}`)?.fields.userId as { stringValue: string })?.stringValue),
        MAGUY_USER_ID
      );
      // Benyamin's CL-0001 mt_ untouched
      assert.equal(
        ((store.get(`auth_lookup/${cl1CanonId}`)?.fields.userId as { stringValue: string })?.stringValue),
        BENYAMIN_USER_ID
      );
      assert.equal(
        ((store.get(`auth_lookup/${cl1PadId}`)?.fields.userId as { stringValue: string })?.stringValue),
        BENYAMIN_USER_ID
      );
      // No pending IDs touched
      const allWrittenPaths = liveWrites.map((w) => String((w.update as { name: string }).name)).join(' ');
      for (const pending of PENDING_GHOST_CLEANUP_REGISTRY) {
        for (const pid of pending.userIds) {
          assert.equal(allWrittenPaths.includes(pid), false);
        }
      }

      // No secret/raw phone leaked in returned report
      const reportJson = JSON.stringify(execReport);
      assert.equal(reportJson.includes('9876'), false);
      assert.equal(reportJson.includes('scrypt:salt:'), false);
      assert.equal(reportJson.includes('243821338794'), false);
      assert.equal(reportJson.includes('243812345678'), false);

      // Verify post-execution targeted GET checks show OK for Jérémie ph_ and Maguy CL-0009
      const jPhVerify = execReport.verification.find((v) => v.path === `auth_lookup/${jPhId}`);
      const mMtVerify = execReport.verification.find((v) => v.path === `auth_lookup/${mMtNewId}`);
      assert.equal(jPhVerify?.status, 'OK');
      assert.equal(jPhVerify?.ownerUserId, JEREMIE_CL0003_USER_ID);
      assert.equal(mMtVerify?.status, 'OK');
      assert.equal(mMtVerify?.ownerUserId, MAGUY_USER_ID);
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  // 9. GO 3 dry-run planner, Boss lock, Mulumba merge + ref check, 27 seed utilisateurs cleanup & anti-re-injection
  await withSavedEnv(async () => {
    clearServiceAccountTokenCache();
    process.env.FIREBASE_SERVICE_ACCOUNT_JSON = JSON.stringify({
      type: 'service_account',
      project_id: 'nayopro-gratuit',
      client_email: 'firebase-adminsdk@nayopro-gratuit.iam.gserviceaccount.com',
      private_key: privateKey,
    });

    const { SEED_UTILISATEURS_IDS, isSeedDemoUserForFirestore } = await import('../shared/seedUsers.ts');
    const {
      ALLOWED_GHOST_GO3_ACTIONS,
      JEREMIE_6656_REMOVE_ID,
      MULUMBA_KEEP_ID,
      MULUMBA_REMOVE_ID,
      TEST_BOSS_CL0021_REMOVE_ID,
      TEST_BOSS_CL0022_KEEP_ID,
      TEST_VERIF_REMOVE_ID,
      runGhostCleanupGo3,
    } = await import('./ghostRepairGo3.ts');
    const { BENYAMIN_USER_ID } = await import('./ghostRepair.ts');
    const { hashLookupKey } = await import('./serverContext.ts');

    // Verify exact 26 seed IDs and anti-re-injection filter
    assert.equal(SEED_UTILISATEURS_IDS.length, 26);
    for (const sid of SEED_UTILISATEURS_IDS) {
      assert.equal(isSeedDemoUserForFirestore({ id: sid }), true, `seed id ${sid} must be filtered`);
    }
    assert.equal(isSeedDemoUserForFirestore({ id: 'usr-admin-owner', role: 'ADMIN' }), false);
    assert.equal(isSeedDemoUserForFirestore({ id: TEST_BOSS_CL0022_KEEP_ID, matricule: 'NAYO-CL-0022' }), false);
    assert.equal(isSeedDemoUserForFirestore({ id: MULUMBA_KEEP_ID, matricule: 'NAYO-CL-7751ZVC' }), false);
    assert.equal(isSeedDemoUserForFirestore({ id: 'JgR34kkwR8hRFHxzkC8K' }), false);
    assert.equal(isSeedDemoUserForFirestore({ id: 'usr-exp-dynamic-test' }), true);
    assert.equal(isSeedDemoUserForFirestore({ id: 'usr-other', matricule: 'NAYO-CL-9999' }), false);

    const cl21CanonId = hashLookupKey('mt', 'NAYO-CL-21');
    const cl21PadId = hashLookupKey('mt', 'NAYO-CL-0021');
    const cl22CanonId = hashLookupKey('mt', 'NAYO-CL-22');
    const cl22PhId = hashLookupKey('ph', '243853596856');
    const cl1CanonId = hashLookupKey('mt', 'NAYO-CL-1');
    const cl1PadId = hashLookupKey('mt', 'NAYO-CL-0001');
    const mulumbaPhId = hashLookupKey('ph', '243810005787');
    const mulumbaMtId = hashLookupKey('mt', 'NAYO-CL-7751ZVC');

    const store = new Map<string, { name: string; fields: Record<string, unknown> }>();
    const put = (col: string, id: string, fields: Record<string, unknown>) => {
      store.set(`${col}/${id}`, {
        name: `projects/nayopro-gratuit/databases/db/documents/${col}/${id}`,
        fields,
      });
    };

    // 3.1 TEST BOSS CL-0021 (remove) & CL-0022 (keep)
    put('users', TEST_BOSS_CL0021_REMOVE_ID, { id: { stringValue: TEST_BOSS_CL0021_REMOVE_ID }, matricule: { stringValue: 'NAYO-CL-0021' }, phone: { stringValue: '+243853596856' } });
    put('utilisateurs', TEST_BOSS_CL0021_REMOVE_ID, { id: { stringValue: TEST_BOSS_CL0021_REMOVE_ID }, matricule: { stringValue: 'NAYO-CL-0021' }, phone: { stringValue: '+243853596856' } });
    put('auth_lookup', cl21CanonId, { userId: { stringValue: TEST_BOSS_CL0021_REMOVE_ID }, matricule: { stringValue: 'NAYO-CL-0021' } });
    put('auth_lookup', cl21PadId, { userId: { stringValue: TEST_BOSS_CL0021_REMOVE_ID }, matricule: { stringValue: 'NAYO-CL-0021' } });
    put('users', TEST_BOSS_CL0022_KEEP_ID, { id: { stringValue: TEST_BOSS_CL0022_KEEP_ID }, matricule: { stringValue: 'NAYO-CL-0022' }, phone: { stringValue: '+243853596856' } });
    put('utilisateurs', TEST_BOSS_CL0022_KEEP_ID, { id: { stringValue: TEST_BOSS_CL0022_KEEP_ID }, matricule: { stringValue: 'NAYO-CL-0022' }, phone: { stringValue: '+243853596856' } });
    put('auth_lookup', cl22CanonId, { userId: { stringValue: TEST_BOSS_CL0022_KEEP_ID }, matricule: { stringValue: 'NAYO-CL-0022' } });
    put('auth_lookup', cl22PhId, { userId: { stringValue: TEST_BOSS_CL0022_KEEP_ID }, matricule: { stringValue: 'NAYO-CL-0022' } });

    // 3.2 Test Verif & JEREMIE ***6656 + Benyamin CL-0001 protected
    put('users', TEST_VERIF_REMOVE_ID, { id: { stringValue: TEST_VERIF_REMOVE_ID }, matricule: { stringValue: 'NAYO-CL-0001' } });
    put('utilisateurs', JEREMIE_6656_REMOVE_ID, { id: { stringValue: JEREMIE_6656_REMOVE_ID }, matricule: { stringValue: 'NAYO-CL-0001' } });
    put('auth_lookup', cl1CanonId, { userId: { stringValue: BENYAMIN_USER_ID }, matricule: { stringValue: 'NAYO-CL-0001' } });
    put('auth_lookup', cl1PadId, { userId: { stringValue: BENYAMIN_USER_ID }, matricule: { stringValue: 'NAYO-CL-0001' } });

    // 3.3 Mulumba split docs (ZyrJ... has users/, usr-1797... has utilisateurs/ + ph_)
    put('users', MULUMBA_REMOVE_ID, {
      id: { stringValue: MULUMBA_REMOVE_ID },
      matricule: { stringValue: 'NAYO-CL-7751ZVC' },
      phone: { stringValue: '+243810005787' },
      secretHash: { stringValue: 'scrypt:salt:mulumba' },
      codeSecret: { stringValue: '4321' },
      googleUid: { stringValue: 'goog-mulumba-999' },
    });
    put('utilisateurs', MULUMBA_KEEP_ID, {
      id: { stringValue: MULUMBA_KEEP_ID },
      matricule: { stringValue: 'NAYO-CL-7751ZVC' },
      phone: { stringValue: '+243810005787' },
    });
    put('auth_lookup', mulumbaPhId, { userId: { stringValue: MULUMBA_KEEP_ID }, matricule: { stringValue: 'NAYO-CL-7751ZVC' } });
    put('auth_lookup', mulumbaMtId, { userId: { stringValue: MULUMBA_REMOVE_ID }, matricule: { stringValue: 'NAYO-CL-7751ZVC' } });

    // One reference pointing to old Mulumba ID in demandes/
    const refDocs: Record<string, Array<{ name: string; fields: Record<string, unknown> }>> = {
      demandes: [
        {
          name: 'projects/nayopro-gratuit/databases/db/documents/demandes/dem-1',
          fields: { clientUserId: { stringValue: MULUMBA_REMOVE_ID } },
        },
      ],
    };

    // 3.4 Seed profiles in utilisateurs/ (all 26) + a public card in experts/
    for (const sid of SEED_UTILISATEURS_IDS) {
      put('utilisateurs', sid, { id: { stringValue: sid }, role: { stringValue: 'PRESTATAIRE' } });
    }
    put('experts', 'exp-public-1', { id: { stringValue: 'exp-public-1' } });

    let commitCalls = 0;
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async (input: string | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes('oauth2.googleapis.com/token')) {
        return new Response(JSON.stringify({ access_token: 'mock-sa-token', expires_in: 3600 }), { status: 200 });
      }
      if (url.includes(':commit')) {
        commitCalls += 1;
        return new Response(JSON.stringify({ error: { status: 'UNAVAILABLE' } }), { status: 503 });
      }
      if (url.includes('/documents/')) {
        const parsed = new URL(url);
        const rel = decodeURIComponent(parsed.pathname.split('/documents/')[1] || '');
        if (!rel.includes('/')) {
          // Collection list (bounded reference check)
          return new Response(JSON.stringify({ documents: refDocs[rel] || [] }), { status: 200 });
        }
        const found = store.get(rel);
        if (!found) return new Response(JSON.stringify({ error: { status: 'NOT_FOUND' } }), { status: 404 });
        return new Response(JSON.stringify(found), { status: 200 });
      }
      return new Response('{}', { status: 404 });
    }) as typeof fetch;

    try {
      // Calling with dryRun: false WITHOUT confirmGo3Execution MUST stay in dry-run with 0 commits!
      const lockedReport = await runGhostCleanupGo3({
        dryRun: false,
        confirmGo3Execution: false,
        actions: [...ALLOWED_GHOST_GO3_ACTIONS],
        executedBy: 'Boss',
      });
      assert.equal(lockedReport.ok, true);
      assert.equal(lockedReport.mode, 'dry-run');
      assert.ok(lockedReport.executionLockedReason);
      assert.equal(commitCalls, 0);

      // Verify Mulumba merge proposal + blocking ref detection
      assert.equal(lockedReport.mulumbaPlan?.keepId, MULUMBA_KEEP_ID);
      assert.equal(lockedReport.mulumbaPlan?.removeId, MULUMBA_REMOVE_ID);
      assert.equal(lockedReport.mulumbaPlan?.phAction, 'KEEP_ON_TARGET');
      assert.equal(lockedReport.mulumbaPlan?.hasBlockingOldIdRefs, true);
      assert.ok(lockedReport.mulumbaPlan?.copiedAuthFields.includes('googleUid'));
      assert.equal(
        lockedReport.operations.some(
          (o) => o.path === `users/${MULUMBA_REMOVE_ID}` && o.opType === 'BLOCKED'
        ),
        true
      );
      assert.equal(
        lockedReport.operations.some(
          (o) => o.path === `auth_lookup/${mulumbaMtId}` && o.opType === 'REPOINT_INDEX'
        ),
        true
      );

      // Verify 26 seed docs targeted in utilisateurs/ ONLY and zero public collections touched
      assert.equal(lockedReport.seedSummary?.expectedSeedCount, 26);
      assert.equal(lockedReport.seedSummary?.presentInUtilisateursCount, 26);
      assert.equal(lockedReport.seedSummary?.antiReinjectionActive, true);
      assert.equal(
        lockedReport.operations.some((o) => o.path.startsWith('experts/')),
        false
      );

      // Verify Benyamin CL-0001 and TEST BOSS CL-0022 are strictly protected
      assert.equal(
        lockedReport.operations.some((o) => o.path === `auth_lookup/${cl1CanonId}` && o.opType === 'KEEP_PROTECTED'),
        true
      );
      assert.equal(
        lockedReport.operations.some((o) => o.path === `auth_lookup/${cl22PhId}` && o.opType === 'KEEP_PROTECTED'),
        true
      );
      // Verify no plaintext secret or raw phone leaked
      const jsonOut = JSON.stringify(lockedReport);
      assert.equal(jsonOut.includes('4321'), false);
      assert.equal(jsonOut.includes('243810005787'), false);
      assert.equal(jsonOut.includes('243853596856'), false);

      // Even with confirmGo3Execution: true, snapshot failure MUST abort before any delete
      const aborted = await runGhostCleanupGo3({
        dryRun: false,
        confirmGo3Execution: true,
        actions: [...ALLOWED_GHOST_GO3_ACTIONS],
        executedBy: 'Boss',
      });
      assert.equal(aborted.ok, false);
      assert.equal(aborted.snapshotWritten, false);
      assert.equal(aborted.summary.appliedWrites, 0);
      assert.equal(commitCalls, 1); // Only the failed snapshot attempt
    } finally {
      globalThis.fetch = origFetch;
    }
  });

  console.log('ALL firebaseServiceAccount + durable registration + ghost audit + GO 1/2/3 tests passed');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
