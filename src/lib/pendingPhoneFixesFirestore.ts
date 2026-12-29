import {
  collection,
  doc,
  getDocs,
  limit,
  query,
  setDoc,
  where,
} from 'firebase/firestore';
import { firestoreDb, isFirebaseAdminSignedIn } from './firebase.ts';

export const PENDING_PHONE_FIXES_COLLECTION = 'corrections_telephone_attente';
export const PENDING_PHONE_FIXES_UPDATED_EVENT = 'nayopro:pending-phone-fixes-updated';
export const OPEN_PHONE_FIX_PANEL_EVENT = 'nayopro:open-phone-fix-panel';

let openPhoneFixPanelRequested = false;

export function requestOpenPhoneFixPanel(): void {
  openPhoneFixPanelRequested = true;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(OPEN_PHONE_FIX_PANEL_EVENT));
  }
}

export function consumeOpenPhoneFixPanelRequest(): boolean {
  const requested = openPhoneFixPanelRequested;
  openPhoneFixPanelRequested = false;
  return requested;
}

export interface FirestorePendingPhoneFix {
  id: string;
  userId: string;
  matricule: string;
  oldPhLookupId: string;
  newPhLookupId: string;
  oldDigitsLength: number;
  newDigitsLength: number;
  newPhoneCanonical: string;
  status: 'EN_ATTENTE' | 'RESOLUE';
  requestedAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

function toIsoStringSafe(value: unknown): string {
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    try {
      return (value as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return '';
    }
  }
  return '';
}

// Cache partagé en mémoire avec TTL de 30 secondes pour éliminer les lectures redondantes (bandeau + Section 7)
let cachedPendingFixes: FirestorePendingPhoneFix[] | null = null;
let cacheExpiresAtMs = 0;
const CACHE_TTL_MS = 30000;

export function invalidatePendingPhoneFixesCache(): void {
  cachedPendingFixes = null;
  cacheExpiresAtMs = 0;
}

/**
 * Lecture partagée Admin-only avec cache TTL de 30s (zéro requête Firestore en double au chargement).
 */
export async function fetchPendingPhoneFixesFromFirestore(forceRefresh = false): Promise<FirestorePendingPhoneFix[]> {
  const now = Date.now();
  if (!forceRefresh && cachedPendingFixes && cacheExpiresAtMs > now) {
    return cachedPendingFixes;
  }
  if (!isFirebaseAdminSignedIn()) return cachedPendingFixes || [];
  const q = query(
    collection(firestoreDb, PENDING_PHONE_FIXES_COLLECTION),
    where('status', '==', 'EN_ATTENTE'),
    limit(50)
  );
  const snap = await getDocs(q);
  const items: FirestorePendingPhoneFix[] = [];
  snap.forEach((docSnap) => {
    const d = docSnap.data() as Record<string, unknown>;
    if (String(d.status || '').toUpperCase() !== 'EN_ATTENTE') return;
    items.push({
      id: String(d.id || docSnap.id),
      userId: String(d.userId || ''),
      matricule: String(d.matricule || 'NAYO-CL'),
      oldPhLookupId: String(d.oldPhLookupId || ''),
      newPhLookupId: String(d.newPhLookupId || ''),
      oldDigitsLength: Number(d.oldDigitsLength || 0),
      newDigitsLength: Number(d.newDigitsLength || 12),
      newPhoneCanonical: String(d.newPhoneCanonical || ''),
      status: 'EN_ATTENTE',
      requestedAt: toIsoStringSafe(d.requestedAt),
    });
  });
  items.sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || ''));
  cachedPendingFixes = items;
  cacheExpiresAtMs = now + CACHE_TTL_MS;
  return items;
}

export async function markPendingPhoneFixResolvedInFirestore(params: {
  id: string;
  resolvedBy: string;
  resolvedAt: string;
}): Promise<void> {
  invalidatePendingPhoneFixesCache();
  await setDoc(
    doc(firestoreDb, PENDING_PHONE_FIXES_COLLECTION, params.id),
    {
      status: 'RESOLUE',
      resolvedAt: params.resolvedAt,
      resolvedBy: params.resolvedBy,
    },
    { merge: true }
  );
}
