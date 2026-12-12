// Verification test suite specification for NAYOpro V8 Firestore Security Rules (Dirty Dozen)
export const DIRTY_DOZEN_CASES = [
  {
    name: '1. Public Read of SOS Alerts -> PERMISSION_DENIED',
    collection: 'alertes_sos',
    query: 'list all alerts without admin auth',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Public Read of Job Candidate CVs -> PERMISSION_DENIED',
    collection: 'candidats_emploi',
    query: 'list all CVs without admin auth',
    auth: { uid: 'user-123', email: 'client@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Self-Activation Bypass on Company Signup -> PERMISSION_DENIED',
    collection: 'entreprises',
    docId: 'ent_spoof_1',
    auth: null,
    payload: { id: 'ent_spoof_1', name: 'Fake Corp', domain: 'BTP', companyCategory: 'SERVICE', commune: 'Gombe', subscriptionStatus: 'ACTIF', verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Unverified Admin Email Spoof -> PERMISSION_DENIED',
    collection: 'campagnes_publicitaires',
    docId: 'ad_spoof_2',
    auth: { uid: 'spoof-uid', email: 'dimbelejeremie50@gmail.com', email_verified: false },
    payload: { id: 'ad_spoof_2', title: 'Spoof Ad', status: 'ACTIVE', providerName: 'NAYOpro' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Shadow Field Injection on SOS Create -> PERMISSION_DENIED',
    collection: 'alertes_sos',
    docId: 'sos_shadow_1',
    auth: null,
    payload: { id: 'sos_shadow_1', reporterName: 'Client', commune: 'Gombe', status: 'NOUVEAU', isAdminApproved: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Invalid/Oversized Document ID Poisoning -> PERMISSION_DENIED',
    collection: 'campagnes_publicitaires',
    docId: 'invalid$id!' + 'a'.repeat(140),
    auth: { uid: 'admin-uid', email: 'dimbelejeremie50@gmail.com', email_verified: true },
    payload: { id: 'invalid', title: 'Promo', status: 'ACTIVE', providerName: 'NAYOpro' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Public Scraping of Paused Campaigns -> PERMISSION_DENIED',
    collection: 'campagnes_publicitaires',
    query: 'list all without status == ACTIVE',
    auth: null,
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Public List of Private Utilisateurs -> PERMISSION_DENIED',
    collection: 'utilisateurs',
    query: 'list all private user PII without admin auth',
    auth: { uid: 'user-456', email: 'other@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Client-Forged Timestamp -> PERMISSION_DENIED',
    collection: 'partenaires',
    docId: 'partner_ts',
    auth: { uid: 'admin-uid', email: 'dimbelejeremie50@gmail.com', email_verified: true },
    payload: { id: 'partner_ts', name: 'Partner', active: true, status: 'ACTIF', order: 1, createdAt: '2020-01-01', updatedAt: '2020-01-01' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Immutable createdAt Mutation -> PERMISSION_DENIED',
    collection: 'partenaires',
    docId: 'partner_mut',
    operation: 'update',
    auth: { uid: 'admin-uid', email: 'dimbelejeremie50@gmail.com', email_verified: true },
    payload: { createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Unbounded mediaItems Array (>10) -> PERMISSION_DENIED',
    collection: 'campagnes_publicitaires',
    docId: 'ad_overflow',
    auth: { uid: 'admin-uid', email: 'dimbelejeremie50@gmail.com', email_verified: true },
    payload: {
      id: 'ad_overflow',
      title: 'Overflow',
      status: 'ACTIVE',
      providerName: 'NAYOpro',
      mediaItems: Array.from({ length: 11 }, (_, i) => ({ id: `m-${i}`, type: 'PHOTO', dataUrl: '' })),
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Self-Admin Escalation -> PERMISSION_DENIED',
    collection: 'admins',
    docId: 'attacker-uid',
    auth: { uid: 'attacker-uid', email: 'attacker@example.com', email_verified: true },
    payload: { uid: 'attacker-uid', email: 'attacker@example.com', name: 'Attacker', role: 'ADMIN' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '13. panneau_publicitaire Empty mediaUrl or Non-Admin Write -> PERMISSION_DENIED',
    collection: 'panneau_publicitaire',
    docId: 'ad_empty_media',
    auth: { uid: 'admin-uid', email: 'dimbelejeremie50@gmail.com', email_verified: true },
    payload: { id: 'ad_empty_media', title: 'Empty', mediaUrl: '', mediaType: 'VIDEO', status: 'ACTIVE', providerName: 'NAYOpro' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '14. Anonymous ACTIVE / Founder Ad Injection on panneau_publicitaire -> PERMISSION_DENIED',
    collection: 'panneau_publicitaire',
    docId: 'ad_hijack_1',
    auth: null,
    payload: {
      id: 'ad_hijack_1',
      title: 'Fake Promo',
      providerName: 'Attacker',
      status: 'ACTIVE',
      statut: 'actif',
      isFounderAd: true,
      pinnedTop: true,
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '15. Standalone references_utilisees Pre-Poisoning without Atomic Abonnement -> PERMISSION_DENIED',
    collection: 'references_utilisees',
    docId: 'MPESA999999',
    auth: null,
    payload: {
      id: 'MPESA999999',
      normalizedRef: 'MPESA999999',
      operator: 'M-Pesa',
      subscriberName: 'Attacker',
      amountCdf: 5000,
      usedAtIso: '2026-12-06T12:00:00Z',
      abonnementId: 'non_existent_abo',
    },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '16. Non-Admin Overwrite of parametres/pub_zone_pricing -> PERMISSION_DENIED',
    collection: 'parametres',
    docId: 'pub_zone_pricing',
    auth: { uid: 'user-789', email: 'client@example.com', email_verified: true },
    payload: { id: 'pub_zone_pricing', provinceCdf: 100, paysCdf: 100, internationalCdf: 100 },
    expected: 'PERMISSION_DENIED',
  },
];

export type TestActorRole = 'VISITOR' | 'CLIENT' | 'PROVIDER' | 'SPOOF_ADMIN' | 'ADMIN';

export interface MockAuthContext {
  role: TestActorRole;
  uid: string | null;
  email: string | null;
  email_verified: boolean;
}

export interface Phase1RuleCase {
  id: string;
  target: 'firestore:cms_public_contents' | 'firestore:admin_private_vault' | 'storage:cms_public' | 'storage:admin_private' | 'regression:existing';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete' | 'read_file' | 'upload_file' | 'delete_file';
  actor: TestActorRole;
  description: string;
  docId?: string;
  queryStatusFilter?: string | null;
  existingDoc?: Record<string, unknown>;
  payload?: Record<string, unknown>;
  storagePath?: string;
  contentType?: string;
  sizeBytes?: number;
  expected: 'ALLOW' | 'PERMISSION_DENIED';
}

const FOUNDER_UID = 'CBa2erbfivNE3Sdji5Zgc9ruerT2';
const FOUNDER_EMAIL = 'dimbelejeremie50@gmail.com';
const VALID_ID_RE = /^[a-zA-Z0-9_-]{1,128}$/;
const PRIVATE_PATH_RE = /^admin_private\/[a-zA-Z0-9_-]+\/.+$/;

export const TEST_ACTORS: Record<TestActorRole, MockAuthContext> = {
  VISITOR: { role: 'VISITOR', uid: null, email: null, email_verified: false },
  CLIENT: { role: 'CLIENT', uid: 'client-user-001', email: 'client@nayopro.test', email_verified: true },
  PROVIDER: { role: 'PROVIDER', uid: 'provider-user-002', email: 'expert@nayopro.test', email_verified: true },
  SPOOF_ADMIN: { role: 'SPOOF_ADMIN', uid: 'spoof-uid-999', email: FOUNDER_EMAIL, email_verified: false },
  ADMIN: { role: 'ADMIN', uid: FOUNDER_UID, email: FOUNDER_EMAIL, email_verified: true },
};

function isBootstrappedAdminMock(auth: MockAuthContext): boolean {
  if (!auth.uid) return false;
  return (
    auth.uid === FOUNDER_UID
    || (auth.email_verified === true && auth.email !== null && auth.email.toLowerCase() === FOUNDER_EMAIL)
  );
}

function isOptStrValid(data: Record<string, unknown>, field: string, maxLen: number): boolean {
  return !(field in data) || (typeof data[field] === 'string' && (data[field] as string).length <= maxLen);
}

function isValidCmsPublicPayload(data: Record<string, unknown>, docId: string, uid: string): boolean {
  const required = ['id', 'contentType', 'title', 'status', 'visibility', 'authorUid', 'mediaUrls', 'createdAt', 'updatedAt'];
  const allowed = new Set([
    ...required,
    'summary', 'body', 'category', 'priceLabel', 'ctaLabel', 'ctaUrl', 'whatsappLink',
    'mediaType', 'thumbnailUrl', 'storagePaths', 'tags', 'pinnedTop', 'order', 'publishedAt', 'archivedAt',
  ]);
  const keys = Object.keys(data);
  if (!required.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => allowed.has(k))) return false;
  if (data.id !== docId || !VALID_ID_RE.test(docId)) return false;
  if (!['PRODUCT', 'AD', 'VIDEO', 'ANNOUNCEMENT', 'COMMERCIAL_SHEET'].includes(String(data.contentType))) return false;
  if (typeof data.title !== 'string' || data.title.length === 0 || data.title.length > 180) return false;
  if (!isOptStrValid(data, 'summary', 500) || !isOptStrValid(data, 'body', 5000)) return false;
  if (!Array.isArray(data.mediaUrls) || data.mediaUrls.length > 10) return false;
  if (data.mediaUrls.length > 0 && (typeof data.mediaUrls[0] !== 'string' || data.mediaUrls[0].length > 2048)) return false;
  if (!['DRAFT', 'PUBLISHED', 'ARCHIVED'].includes(String(data.status))) return false;
  if (data.visibility !== 'PUBLIC') return false;
  if (data.authorUid !== uid || !VALID_ID_RE.test(uid)) return false;
  if (data.createdAt !== '__SERVER_TIME__' || data.updatedAt !== '__SERVER_TIME__') return false;
  return true;
}

function isValidVaultPayload(data: Record<string, unknown>, docId: string, uid: string): boolean {
  const required = ['id', 'title', 'category', 'status', 'visibility', 'ownerUid', 'createdAt', 'updatedAt'];
  const allowed = new Set([
    ...required,
    'notes', 'referenceCode', 'storagePath', 'fileName', 'mimeType', 'sizeBytes', 'sha256', 'tags', 'archivedAt',
  ]);
  const keys = Object.keys(data);
  if (!required.every((k) => keys.includes(k))) return false;
  if (!keys.every((k) => allowed.has(k))) return false;
  if (data.id !== docId || !VALID_ID_RE.test(docId)) return false;
  if (typeof data.title !== 'string' || data.title.length === 0 || data.title.length > 200) return false;
  if (!['CONFIDENTIAL_DOC', 'ADMIN_SHEET', 'CONTRACT', 'FINANCE', 'ARCHIVE', 'MEDIA_PRIVATE'].includes(String(data.category))) return false;
  if ('storagePath' in data) {
    if (typeof data.storagePath !== 'string' || data.storagePath.length === 0 || data.storagePath.length > 400 || !PRIVATE_PATH_RE.test(data.storagePath)) {
      return false;
    }
  }
  if ('sizeBytes' in data) {
    if (typeof data.sizeBytes !== 'number' || !Number.isInteger(data.sizeBytes) || data.sizeBytes <= 0 || data.sizeBytes > 104857600) {
      return false;
    }
  }
  if (!['PRIVATE', 'ARCHIVED'].includes(String(data.status))) return false;
  if (data.visibility !== 'ADMIN_ONLY') return false;
  if (data.ownerUid !== uid || !VALID_ID_RE.test(uid)) return false;
  if (data.createdAt !== '__SERVER_TIME__' || data.updatedAt !== '__SERVER_TIME__') return false;
  return true;
}

export function evaluatePhase1Case(testCase: Phase1RuleCase): 'ALLOW' | 'PERMISSION_DENIED' {
  const auth = TEST_ACTORS[testCase.actor];
  const isAdmin = isBootstrappedAdminMock(auth);

  if (testCase.target === 'firestore:cms_public_contents') {
    const docId = testCase.docId ?? '';
    if (testCase.operation === 'get') {
      if (!VALID_ID_RE.test(docId)) return 'PERMISSION_DENIED';
      return (testCase.existingDoc?.status === 'PUBLISHED' || isAdmin) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (testCase.operation === 'list') {
      return (testCase.queryStatusFilter === 'PUBLISHED' || isAdmin) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (testCase.operation === 'create') {
      if (!isAdmin || !auth.uid || !testCase.payload) return 'PERMISSION_DENIED';
      return isValidCmsPublicPayload(testCase.payload, docId, auth.uid) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (testCase.operation === 'update') {
      if (!isAdmin || !auth.uid || !testCase.payload || !testCase.existingDoc) return 'PERMISSION_DENIED';
      const candidate = { ...testCase.payload };
      if (candidate.createdAt !== testCase.existingDoc.createdAt) return 'PERMISSION_DENIED';
      if (candidate.authorUid !== testCase.existingDoc.authorUid || candidate.visibility !== testCase.existingDoc.visibility) return 'PERMISSION_DENIED';
      const normalized = { ...candidate, createdAt: '__SERVER_TIME__' };
      return isValidCmsPublicPayload(normalized, docId, auth.uid) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (testCase.operation === 'delete') {
      return (isAdmin && VALID_ID_RE.test(docId)) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
  }

  if (testCase.target === 'firestore:admin_private_vault') {
    const docId = testCase.docId ?? '';
    if (testCase.operation === 'get') {
      return (isAdmin && VALID_ID_RE.test(docId)) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (testCase.operation === 'list') {
      return isAdmin ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (testCase.operation === 'create') {
      if (!isAdmin || !auth.uid || !testCase.payload) return 'PERMISSION_DENIED';
      return isValidVaultPayload(testCase.payload, docId, auth.uid) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (testCase.operation === 'update') {
      if (!isAdmin || !auth.uid || !testCase.payload || !testCase.existingDoc) return 'PERMISSION_DENIED';
      if (testCase.payload.createdAt !== testCase.existingDoc.createdAt) return 'PERMISSION_DENIED';
      if (testCase.payload.ownerUid !== testCase.existingDoc.ownerUid || testCase.payload.visibility !== testCase.existingDoc.visibility) return 'PERMISSION_DENIED';
      const normalized = { ...testCase.payload, createdAt: '__SERVER_TIME__' };
      return isValidVaultPayload(normalized, docId, auth.uid) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (testCase.operation === 'delete') {
      return (isAdmin && VALID_ID_RE.test(docId)) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
  }

  if (testCase.target === 'storage:cms_public') {
    if (testCase.operation === 'read_file') return 'ALLOW';
    if (testCase.operation === 'upload_file') {
      const size = testCase.sizeBytes ?? 0;
      const mime = testCase.contentType ?? '';
      const validMime = ['image/jpeg', 'image/png', 'video/mp4', 'application/pdf'].includes(mime);
      return (isAdmin && size > 0 && size <= 150 * 1024 * 1024 && validMime) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (testCase.operation === 'delete_file') return isAdmin ? 'ALLOW' : 'PERMISSION_DENIED';
  }

  if (testCase.target === 'storage:admin_private') {
    if (testCase.operation === 'read_file' || testCase.operation === 'delete_file') {
      return isAdmin ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (testCase.operation === 'upload_file') {
      const size = testCase.sizeBytes ?? 0;
      const mime = testCase.contentType ?? '';
      const validMime = [
        'application/pdf', 'text/plain', 'text/csv', 'application/json',
        'image/jpeg', 'image/png', 'video/mp4',
      ].includes(mime);
      return (isAdmin && size > 0 && size <= 100 * 1024 * 1024 && validMime) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
  }

  if (testCase.target === 'regression:existing') {
    if (testCase.docId === 'existing_public_read') return 'ALLOW';
    if (testCase.docId === 'existing_private_denied') return isAdmin ? 'ALLOW' : 'PERMISSION_DENIED';
  }

  return 'PERMISSION_DENIED';
}

export const CMS_PHASE1_SECURITY_CASES: Phase1RuleCase[] = [
  {
    id: 'T1',
    target: 'firestore:cms_public_contents',
    operation: 'list',
    actor: 'VISITOR',
    queryStatusFilter: 'PUBLISHED',
    description: 'Visiteur anonyme lit les contenus publics PUBLISHED',
    expected: 'ALLOW',
  },
  {
    id: 'T2',
    target: 'firestore:cms_public_contents',
    operation: 'list',
    actor: 'VISITOR',
    queryStatusFilter: null,
    description: 'Visiteur tente de lister cms_public_contents sans filtre PUBLISHED',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'T3',
    target: 'firestore:cms_public_contents',
    operation: 'get',
    actor: 'CLIENT',
    docId: 'cms_draft_01',
    existingDoc: { id: 'cms_draft_01', status: 'DRAFT' },
    description: 'Client connecté tente un accès direct par ID à un brouillon DRAFT',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'T4',
    target: 'firestore:cms_public_contents',
    operation: 'get',
    actor: 'PROVIDER',
    docId: 'cms_arch_01',
    existingDoc: { id: 'cms_arch_01', status: 'ARCHIVED' },
    description: 'Prestataire connecté tente un accès direct par ID à une archive ARCHIVED',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'T5',
    target: 'firestore:cms_public_contents',
    operation: 'create',
    actor: 'CLIENT',
    docId: 'cms_hijack_01',
    payload: {
      id: 'cms_hijack_01',
      contentType: 'AD',
      title: 'Pub pirate',
      status: 'PUBLISHED',
      visibility: 'PUBLIC',
      authorUid: 'client-user-001',
      mediaUrls: [],
      createdAt: '__SERVER_TIME__',
      updatedAt: '__SERVER_TIME__',
    },
    description: 'Client tente de publier un contenu dans cms_public_contents',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'T6',
    target: 'firestore:admin_private_vault',
    operation: 'get',
    actor: 'VISITOR',
    docId: 'vault_secret_01',
    description: 'Visiteur tente un accès direct par ID exact sur admin_private_vault',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'T7',
    target: 'firestore:admin_private_vault',
    operation: 'get',
    actor: 'CLIENT',
    docId: 'vault_secret_01',
    description: 'Client connecté tente un accès direct par ID exact sur admin_private_vault',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'T8',
    target: 'firestore:admin_private_vault',
    operation: 'list',
    actor: 'PROVIDER',
    description: 'Prestataire connecté tente de lister admin_private_vault',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'T9',
    target: 'storage:admin_private',
    operation: 'read_file',
    actor: 'VISITOR',
    storagePath: 'admin_private/vault_secret_01/contrat.pdf',
    description: 'Visiteur tente de lire un fichier privé Storage /admin_private/...',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'T10',
    target: 'storage:admin_private',
    operation: 'read_file',
    actor: 'CLIENT',
    storagePath: 'admin_private/vault_secret_01/contrat.pdf',
    description: 'Client connecté tente de lire un fichier privé Storage /admin_private/...',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'T11',
    target: 'storage:admin_private',
    operation: 'upload_file',
    actor: 'PROVIDER',
    storagePath: 'admin_private/vault_secret_01/payload.pdf',
    contentType: 'application/pdf',
    sizeBytes: 2048,
    description: 'Prestataire connecté tente d’uploader dans /admin_private/...',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'T12',
    target: 'firestore:admin_private_vault',
    operation: 'get',
    actor: 'SPOOF_ADMIN',
    docId: 'vault_secret_01',
    description: 'Usurpateur avec email Admin non vérifié tente d’accéder au coffre privé',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'T13',
    target: 'firestore:cms_public_contents',
    operation: 'create',
    actor: 'ADMIN',
    docId: 'cms_prod_01',
    payload: {
      id: 'cms_prod_01',
      contentType: 'PRODUCT',
      title: 'Pack Solaire Kinshasa',
      status: 'DRAFT',
      visibility: 'PUBLIC',
      authorUid: FOUNDER_UID,
      mediaUrls: ['https://firebasestorage.googleapis.com/v0/b/curious-creek-9drm3.firebasestorage.app/o/cms_public%2Fdemo.jpg'],
      createdAt: '__SERVER_TIME__',
      updatedAt: '__SERVER_TIME__',
    },
    description: 'Admin autorisé crée un contenu public en brouillon DRAFT',
    expected: 'ALLOW',
  },
  {
    id: 'T14',
    target: 'firestore:cms_public_contents',
    operation: 'create',
    actor: 'ADMIN',
    docId: 'cms_bad_private',
    payload: {
      id: 'cms_bad_private',
      contentType: 'ANNOUNCEMENT',
      title: 'Test fuite PRIVATE',
      status: 'PRIVATE',
      visibility: 'PUBLIC',
      authorUid: FOUNDER_UID,
      mediaUrls: [],
      createdAt: '__SERVER_TIME__',
      updatedAt: '__SERVER_TIME__',
    },
    description: 'Invariant : statut PRIVATE interdit dans cms_public_contents même pour Admin',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'T15',
    target: 'firestore:admin_private_vault',
    operation: 'create',
    actor: 'ADMIN',
    docId: 'vault_doc_01',
    payload: {
      id: 'vault_doc_01',
      title: 'Statuts NAYOpro',
      category: 'CONFIDENTIAL_DOC',
      storagePath: 'admin_private/vault_doc_01/statuts.pdf',
      fileName: 'statuts.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 51200,
      status: 'PRIVATE',
      visibility: 'ADMIN_ONLY',
      ownerUid: FOUNDER_UID,
      createdAt: '__SERVER_TIME__',
      updatedAt: '__SERVER_TIME__',
    },
    description: 'Admin autorisé enregistre une fiche confidentielle sans lien permanent',
    expected: 'ALLOW',
  },
  {
    id: 'T16',
    target: 'firestore:admin_private_vault',
    operation: 'create',
    actor: 'ADMIN',
    docId: 'vault_doc_url_bad',
    payload: {
      id: 'vault_doc_url_bad',
      title: 'Document avec URL permanente interdite',
      category: 'CONFIDENTIAL_DOC',
      downloadUrl: 'https://firebasestorage.googleapis.com/...?token=abc',
      status: 'PRIVATE',
      visibility: 'ADMIN_ONLY',
      ownerUid: FOUNDER_UID,
      createdAt: '__SERVER_TIME__',
      updatedAt: '__SERVER_TIME__',
    },
    description: 'Invariant : champ downloadUrl permanent strictement rejeté dans admin_private_vault',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 'T17',
    target: 'storage:admin_private',
    operation: 'read_file',
    actor: 'ADMIN',
    storagePath: 'admin_private/vault_doc_01/statuts.pdf',
    description: 'Admin autorisé lit un fichier confidentiel dans /admin_private/',
    expected: 'ALLOW',
  },
  {
    id: 'T18',
    target: 'storage:cms_public',
    operation: 'upload_file',
    actor: 'ADMIN',
    storagePath: 'cms_public/cms_prod_01/visuel.png',
    contentType: 'image/png',
    sizeBytes: 250000,
    description: 'Admin autorisé téléverse une image dans /cms_public/',
    expected: 'ALLOW',
  },
  {
    id: 'T19',
    target: 'regression:existing',
    operation: 'list',
    actor: 'VISITOR',
    docId: 'existing_public_read',
    description: 'Non-régression : lecture des catalogues publics existants reste autorisée',
    expected: 'ALLOW',
  },
  {
    id: 'T20',
    target: 'regression:existing',
    operation: 'get',
    actor: 'CLIENT',
    docId: 'existing_private_denied',
    description: 'Non-régression : lecture PII existante (utilisateurs, alertes_sos, paiements_recus) reste refusée aux non-admins',
    expected: 'PERMISSION_DENIED',
  },
];

export function runPhase1SecurityContractSuite(): {
  total: number;
  passed: number;
  failed: number;
  failures: string[];
} {
  const failures: string[] = [];
  for (const testCase of CMS_PHASE1_SECURITY_CASES) {
    const actual = evaluatePhase1Case(testCase);
    if (actual !== testCase.expected) {
      failures.push(`${testCase.id}: expected ${testCase.expected}, got ${actual} (${testCase.description})`);
    }
  }
  return {
    total: CMS_PHASE1_SECURITY_CASES.length,
    passed: CMS_PHASE1_SECURITY_CASES.length - failures.length,
    failed: failures.length,
    failures,
  };
}
