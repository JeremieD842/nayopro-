import crypto from 'node:crypto';

export type ServiceAccountCommitErrorCode =
  | 'SERVICE_ACCOUNT_MISSING'
  | 'SERVICE_ACCOUNT_INVALID'
  | 'SERVICE_ACCOUNT_TOKEN_FAILED'
  | 'ALREADY_EXISTS'
  | 'PERMISSION_DENIED'
  | 'UNAUTHENTICATED'
  | 'NETWORK_ERROR'
  | 'FIRESTORE_ERROR';

export interface ParsedServiceAccount {
  projectId: string;
  clientEmail: string;
  privateKey: string;
  cacheKey: string;
}

export class FirebaseServiceAccountError extends Error {
  code: ServiceAccountCommitErrorCode;

  constructor(code: ServiceAccountCommitErrorCode, message: string) {
    super(message);
    this.name = 'FirebaseServiceAccountError';
    this.code = code;
  }
}

interface CachedAccessToken {
  accessToken: string;
  expiresAtMs: number;
  cacheKey: string;
}

let cachedToken: CachedAccessToken | null = null;
let inFlightTokenFetch: Promise<{ cacheKey: string; accessToken: string }> | null = null;

export function clearServiceAccountTokenCache(): void {
  cachedToken = null;
  inFlightTokenFetch = null;
}

function normalizePrivateKey(raw: string): string {
  const trimmed = raw.trim().replace(/^['"]|['"]$/g, '');
  return trimmed.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').trim();
}

function parseServiceAccountJsonEnv(rawEnv: string): Record<string, unknown> | null {
  const trimmed = rawEnv.trim();
  if (!trimmed) return null;

  const candidates = [trimmed];
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    candidates.push(trimmed.slice(1, -1).trim());
  }

  for (const candidate of candidates) {
    if (candidate.startsWith('{')) {
      try {
        const parsed = JSON.parse(candidate) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      } catch {
        // continue to next candidate
      }
    }
  }

  // Support base64-encoded service account JSON (common in CI/Vercel env vars)
  if (/^[A-Za-z0-9+/=_-]+$/.test(trimmed) && trimmed.length > 64) {
    try {
      const decoded = Buffer.from(trimmed, 'base64').toString('utf8').trim();
      if (decoded.startsWith('{')) {
        const parsed = JSON.parse(decoded) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as Record<string, unknown>;
        }
      }
    } catch {
      // ignore invalid base64/json
    }
  }

  throw new FirebaseServiceAccountError(
    'SERVICE_ACCOUNT_INVALID',
    'Format JSON du Compte de Service Firebase invalide.'
  );
}

export function readFirebaseServiceAccountFromEnv(expectedProjectId?: string): ParsedServiceAccount {
  const rawJsonEnv = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() || '';
  const rawClientEmailEnv = process.env.FIREBASE_CLIENT_EMAIL?.trim() || '';
  const rawPrivateKeyEnv = process.env.FIREBASE_PRIVATE_KEY?.trim() || '';
  const rawProjectIdEnv =
    process.env.FIREBASE_PROJECT_ID?.trim() || process.env.VITE_FIREBASE_PROJECT_ID?.trim() || '';

  let projectId = '';
  let clientEmail = '';
  let privateKey = '';

  if (rawJsonEnv) {
    const parsed = parseServiceAccountJsonEnv(rawJsonEnv);
    if (!parsed) {
      throw new FirebaseServiceAccountError(
        'SERVICE_ACCOUNT_MISSING',
        'Compte de Service Firebase non configuré.'
      );
    }
    projectId = typeof parsed.project_id === 'string' ? parsed.project_id.trim() : rawProjectIdEnv;
    clientEmail = typeof parsed.client_email === 'string' ? parsed.client_email.trim() : '';
    privateKey = typeof parsed.private_key === 'string' ? normalizePrivateKey(parsed.private_key) : '';
  } else if (rawClientEmailEnv || rawPrivateKeyEnv) {
    if (!rawClientEmailEnv || !rawPrivateKeyEnv) {
      throw new FirebaseServiceAccountError(
        'SERVICE_ACCOUNT_INVALID',
        'Variables FIREBASE_CLIENT_EMAIL et FIREBASE_PRIVATE_KEY toutes deux requises.'
      );
    }
    projectId = rawProjectIdEnv;
    clientEmail = rawClientEmailEnv;
    privateKey = normalizePrivateKey(rawPrivateKeyEnv);
  } else {
    throw new FirebaseServiceAccountError(
      'SERVICE_ACCOUNT_MISSING',
      'Compte de Service Firebase absent des variables serveur.'
    );
  }

  if (!clientEmail || !clientEmail.includes('@') || clientEmail.length > 256) {
    throw new FirebaseServiceAccountError(
      'SERVICE_ACCOUNT_INVALID',
      'Adresse client_email du Compte de Service Firebase invalide.'
    );
  }
  if (
    !privateKey ||
    !privateKey.includes('-----BEGIN') ||
    !privateKey.includes('PRIVATE KEY-----')
  ) {
    throw new FirebaseServiceAccountError(
      'SERVICE_ACCOUNT_INVALID',
      'Clé privée PEM du Compte de Service Firebase invalide.'
    );
  }
  if (expectedProjectId && projectId && projectId !== expectedProjectId) {
    throw new FirebaseServiceAccountError(
      'SERVICE_ACCOUNT_INVALID',
      'Le project_id du Compte de Service ne correspond pas au projet Firebase configuré.'
    );
  }

  const resolvedProjectId = projectId || expectedProjectId || '';
  if (!resolvedProjectId) {
    throw new FirebaseServiceAccountError(
      'SERVICE_ACCOUNT_INVALID',
      'project_id Firebase manquant pour le Compte de Service.'
    );
  }

  const cacheKey = crypto
    .createHash('sha256')
    .update(`${resolvedProjectId}:${clientEmail}:${privateKey}`)
    .digest('hex')
    .slice(0, 24);

  return {
    projectId: resolvedProjectId,
    clientEmail,
    privateKey,
    cacheKey,
  };
}

export function hasFirebaseServiceAccountConfigured(expectedProjectId?: string): boolean {
  try {
    readFirebaseServiceAccountFromEnv(expectedProjectId);
    return true;
  } catch {
    return false;
  }
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input).toString('base64url');
}

export function buildServiceAccountJwtAssertion(
  sa: ParsedServiceAccount,
  nowEpochSec = Math.floor(Date.now() / 1000)
): string {
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: sa.clientEmail,
      sub: sa.clientEmail,
      aud: 'https://oauth2.googleapis.com/token',
      scope: 'https://www.googleapis.com/auth/datastore',
      iat: nowEpochSec,
      exp: nowEpochSec + 3600,
    })
  );
  const signingInput = `${header}.${payload}`;
  try {
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(signingInput);
    signer.end();
    const signature = signer.sign(sa.privateKey, 'base64url');
    return `${signingInput}.${signature}`;
  } catch {
    throw new FirebaseServiceAccountError(
      'SERVICE_ACCOUNT_INVALID',
      'Impossible de signer le jeton OAuth2 avec la clé privée du Compte de Service.'
    );
  }
}

export async function getFirebaseServiceAccountAccessToken(
  expectedProjectId?: string,
  options?: { forceRefresh?: boolean }
): Promise<string> {
  const sa = readFirebaseServiceAccountFromEnv(expectedProjectId);
  const nowMs = Date.now();

  if (
    !options?.forceRefresh &&
    cachedToken &&
    cachedToken.cacheKey === sa.cacheKey &&
    cachedToken.expiresAtMs - 60_000 > nowMs
  ) {
    return cachedToken.accessToken;
  }

  if (inFlightTokenFetch && !options?.forceRefresh) {
    const inflight = await inFlightTokenFetch;
    if (inflight.cacheKey === sa.cacheKey) {
      return inflight.accessToken;
    }
  }

  const fetchPromise = (async () => {
    const assertion = buildServiceAccountJwtAssertion(sa);
    const body = new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }).toString();

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body,
        signal: controller.signal,
      });
      const json = (await res.json().catch(() => null)) as {
        access_token?: string;
        expires_in?: number;
        error?: string;
      } | null;

      if (!res.ok || !json?.access_token) {
        throw new FirebaseServiceAccountError(
          'SERVICE_ACCOUNT_TOKEN_FAILED',
          `Authentification Compte de Service refusée (HTTP ${res.status}).`
        );
      }

      const expiresInSec = Number.isFinite(json.expires_in) ? Number(json.expires_in) : 3600;
      cachedToken = {
        accessToken: json.access_token,
        expiresAtMs: Date.now() + Math.max(120, expiresInSec) * 1000,
        cacheKey: sa.cacheKey,
      };
      return { cacheKey: sa.cacheKey, accessToken: json.access_token };
    } catch (err) {
      if (err instanceof FirebaseServiceAccountError) throw err;
      throw new FirebaseServiceAccountError(
        'NETWORK_ERROR',
        'Impossible de joindre le service d’authentification Google OAuth2.'
      );
    } finally {
      clearTimeout(timeout);
    }
  })();

  inFlightTokenFetch = fetchPromise;
  try {
    const result = await fetchPromise;
    return result.accessToken;
  } finally {
    if (inFlightTokenFetch === fetchPromise) {
      inFlightTokenFetch = null;
    }
  }
}

export interface FirestoreCommitResult {
  ok: boolean;
  code: 'OK' | ServiceAccountCommitErrorCode;
  httpStatus: number;
  message: string;
}

export async function firestoreCommitWithServiceAccount(params: {
  projectId: string;
  databaseId: string;
  writes: Array<Record<string, unknown>>;
  timeoutMs?: number;
}): Promise<FirestoreCommitResult> {
  const { projectId, databaseId, writes, timeoutMs = 6000 } = params;
  if (!Array.isArray(writes) || writes.length === 0) {
    return { ok: true, code: 'OK', httpStatus: 200, message: 'Aucune écriture.' };
  }

  let accessToken: string;
  try {
    accessToken = await getFirebaseServiceAccountAccessToken(projectId);
  } catch (err) {
    if (err instanceof FirebaseServiceAccountError) {
      return { ok: false, code: err.code, httpStatus: 503, message: err.message };
    }
    return {
      ok: false,
      code: 'SERVICE_ACCOUNT_TOKEN_FAILED',
      httpStatus: 503,
      message: 'Échec initialisation jeton Compte de Service.',
    };
  }

  const commitUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents:commit`;

  const attemptCommit = async (bearerToken: string): Promise<FirestoreCommitResult> => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(commitUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${bearerToken}`,
        },
        signal: controller.signal,
        body: JSON.stringify({ writes }),
      });

      if (res.ok) {
        return { ok: true, code: 'OK', httpStatus: res.status, message: 'OK' };
      }

      const errJson = (await res.json().catch(() => null)) as {
        error?: { status?: string; code?: number };
      } | null;
      const fsStatus = String(errJson?.error?.status || '').toUpperCase();

      if (res.status === 409 || fsStatus === 'ALREADY_EXISTS' || fsStatus === 'FAILED_PRECONDITION') {
        return {
          ok: false,
          code: 'ALREADY_EXISTS',
          httpStatus: res.status,
          message: 'Un document ou index identique existe déjà dans Firestore.',
        };
      }
      if (res.status === 403 || fsStatus === 'PERMISSION_DENIED') {
        return {
          ok: false,
          code: 'PERMISSION_DENIED',
          httpStatus: 403,
          message: 'Le Compte de Service n’a pas l’autorisation IAM Firestore requise.',
        };
      }
      if (res.status === 401 || fsStatus === 'UNAUTHENTICATED') {
        return {
          ok: false,
          code: 'UNAUTHENTICATED',
          httpStatus: 401,
          message: 'Jeton Compte de Service rejeté par Firestore.',
        };
      }
      return {
        ok: false,
        code: 'FIRESTORE_ERROR',
        httpStatus: res.status,
        message: `Erreur Firestore (HTTP ${res.status}${fsStatus ? ` ${fsStatus}` : ''}).`,
      };
    } catch {
      return {
        ok: false,
        code: 'NETWORK_ERROR',
        httpStatus: 503,
        message: 'Erreur réseau ou expiration lors de l’écriture Firestore.',
      };
    } finally {
      clearTimeout(timeout);
    }
  };

  let result = await attemptCommit(accessToken);
  if (!result.ok && result.code === 'UNAUTHENTICATED') {
    clearServiceAccountTokenCache();
    try {
      const freshToken = await getFirebaseServiceAccountAccessToken(projectId, { forceRefresh: true });
      result = await attemptCommit(freshToken);
    } catch (err) {
      if (err instanceof FirebaseServiceAccountError) {
        return { ok: false, code: err.code, httpStatus: 503, message: err.message };
      }
    }
  }
  return result;
}
