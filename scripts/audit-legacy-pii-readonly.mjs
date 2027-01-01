#!/usr/bin/env node
/**
 * Audit LECTURE SEULE des anciens documents `experts` et `entreprises`
 * contenant des champs privés (phone, whatsapp, email, adresse ou champs KYC).
 *
 * GARANTIE ABSOLUE :
 * - Ne modifie AUCUN document (zéro écriture, zéro patch).
 * - Ne supprime AUCUN document.
 * - N'affiche AUCUNE valeur personnelle (uniquement des compteurs et noms de champs).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

export const PII_FIELD_GROUPS = {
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
};

export const PRIVATE_PII_FIELDS = Object.values(PII_FIELD_GROUPS).flat();

function findPresentPiiFields(record) {
  if (!record || typeof record !== 'object') return [];
  const present = [];
  for (const field of PRIVATE_PII_FIELDS) {
    const val = record[field];
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      present.push(field);
    }
  }
  return present;
}

function summarizeRecords(records) {
  const fieldCounts = {};
  const byGroup = { phone_whatsapp: 0, email: 0, adresse: 0, kyc: 0 };
  const byStatus = {};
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
    for (const [groupName, fields] of Object.entries(PII_FIELD_GROUPS)) {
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

function firestoreFieldsToShallowRecord(fields) {
  if (!fields || typeof fields !== 'object') return {};
  const out = {};
  for (const [k, raw] of Object.entries(fields)) {
    if (!raw || typeof raw !== 'object') continue;
    if ('stringValue' in raw && String(raw.stringValue || '').trim() !== '') {
      out[k] = '[PRESENT]';
    } else if ('integerValue' in raw || 'doubleValue' in raw) {
      out[k] = '[PRESENT]';
    } else if ('booleanValue' in raw && raw.booleanValue === true) {
      out[k] = '[PRESENT]';
    } else if ('mapValue' in raw && raw.mapValue?.fields && Object.keys(raw.mapValue.fields).length > 0) {
      out[k] = '[PRESENT]';
    }
  }
  return out;
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function parseServiceAccountFromEnv() {
  const rawJson = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim() || '';
  const rawB64 = process.env.FIREBASE_SERVICE_ACCOUNT_BASE64?.trim() || '';
  let text = rawJson;
  if (!text && rawB64) {
    text = Buffer.from(rawB64, 'base64').toString('utf8');
  } else if (text && !text.startsWith('{')) {
    try {
      const decoded = Buffer.from(text, 'base64').toString('utf8');
      if (decoded.trim().startsWith('{')) text = decoded;
    } catch {
      // ignore
    }
  }
  if (!text) return null;
  try {
    const parsed = JSON.parse(text);
    if (!parsed?.client_email || !parsed?.private_key) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function getAccessToken(sa) {
  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/datastore.readonly https://www.googleapis.com/auth/datastore',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 300,
    })
  );
  const signInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signInput);
  const sig = signer
    .sign(sa.private_key, 'base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${signInput}.${sig}`,
    }),
  });
  if (!res.ok) throw new Error(`Token OAuth impossible (${res.status})`);
  const data = await res.json();
  return data.access_token;
}

async function scanFirestoreCollectionReadOnly(sa, projectId, databaseId, accessToken, collectionName) {
  const records = [];
  let pageToken = '';
  let pages = 0;
  do {
    pages += 1;
    const url = new URL(
      `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(databaseId)}/documents/${encodeURIComponent(collectionName)}`
    );
    url.searchParams.set('pageSize', '200');
    if (pageToken) url.searchParams.set('pageToken', pageToken);
    const res = await fetch(url.toString(), {
      method: 'GET',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!res.ok) {
      return { ok: false, error: `HTTP ${res.status}`, ...summarizeRecords([]) };
    }
    const json = await res.json();
    const docs = Array.isArray(json.documents) ? json.documents : [];
    for (const d of docs) {
      records.push(firestoreFieldsToShallowRecord(d.fields));
    }
    pageToken = typeof json.nextPageToken === 'string' ? json.nextPageToken : '';
  } while (pageToken && pages < 50);

  return { ok: true, truncated: Boolean(pageToken), ...summarizeRecords(records) };
}

function summarizeLocalDatabase() {
  const dbPath = path.resolve(process.cwd(), 'data', 'nayopro-db.json');
  if (!fs.existsSync(dbPath)) {
    return { available: false, reason: 'data/nayopro-db.json absent' };
  }
  const raw = JSON.parse(fs.readFileSync(dbPath, 'utf8'));
  const providers = Array.isArray(raw.providers) ? raw.providers : [];
  const expertsOnly = providers.filter(
    (p) => String(p.accountCategory || '').toUpperCase() === 'EXPERT' ||
      (String(p.accountType || '').toUpperCase() !== 'ENTREPRISE' && String(p.accountCategory || '').toUpperCase() !== 'ENTREPRISE')
  );
  const entreprisesOnly = providers.filter(
    (p) => String(p.accountCategory || '').toUpperCase() === 'ENTREPRISE' || String(p.accountType || '').toUpperCase() === 'ENTREPRISE'
  );
  const byCategory = {};
  for (const p of providers) {
    if (findPresentPiiFields(p).length === 0) continue;
    const cat = String(p.accountCategory || p.accountType || 'INCONNU');
    byCategory[cat] = (byCategory[cat] || 0) + 1;
  }

  return {
    available: true,
    allProviders: summarizeRecords(providers),
    experts: summarizeRecords(expertsOnly),
    entreprises: summarizeRecords(entreprisesOnly),
    affectedByCategory: byCategory,
  };
}

async function main() {
  const localServerDb = summarizeLocalDatabase();
  const sa = parseServiceAccountFromEnv();
  const fbCfgPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const fbCfg = fs.existsSync(fbCfgPath) ? JSON.parse(fs.readFileSync(fbCfgPath, 'utf8')) : {};
  const projectId = process.env.FIREBASE_PROJECT_ID || sa?.project_id || fbCfg.projectId || 'curious-creek-9drm3';
  const databaseId =
    process.env.FIREBASE_DATABASE_ID ||
    fbCfg.firestoreDatabaseId ||
    'ai-studio-nayoprolexpertis-ba2067fa-7147-4126-907b-5b77b431921a';

  let liveFirestoreScan = {
    configured: Boolean(sa),
    scanned: false,
    note: 'FIREBASE_SERVICE_ACCOUNT_JSON / BASE64 non configuré : lecture locale uniquement.',
  };

  if (sa) {
    try {
      const token = await getAccessToken(sa);
      const [experts, entreprises] = await Promise.all([
        scanFirestoreCollectionReadOnly(sa, projectId, databaseId, token, 'experts'),
        scanFirestoreCollectionReadOnly(sa, projectId, databaseId, token, 'entreprises'),
      ]);
      liveFirestoreScan = {
        configured: true,
        scanned: true,
        projectId,
        databaseId,
        experts,
        entreprises,
        totalAffectedDocuments: (experts.affectedDocuments || 0) + (entreprises.affectedDocuments || 0),
      };
    } catch (err) {
      liveFirestoreScan = {
        configured: true,
        scanned: false,
        note: err instanceof Error ? err.message : 'Erreur lecture Firestore',
      };
    }
  }

  console.log(
    JSON.stringify(
      {
        mode: 'READ_ONLY',
        modificationsMade: 0,
        deletionsMade: 0,
        scannedAt: new Date().toISOString(),
        checkedFieldGroups: PII_FIELD_GROUPS,
        localServerDb,
        liveFirestoreScan,
      },
      null,
      2
    )
  );
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isCli) {
  void main();
}
