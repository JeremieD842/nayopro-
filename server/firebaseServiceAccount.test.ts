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

  console.log('ALL firebaseServiceAccount + durable registration unit tests passed');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
