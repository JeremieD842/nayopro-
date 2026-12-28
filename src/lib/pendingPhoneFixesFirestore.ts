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

/**
 * Lecture directe Admin-only des corrections téléphone en attente depuis Firestore.
 * Survit aux redémarrages de conteneur et aux changements d'instance Cloud Run.
 */
export async function fetchPendingPhoneFixesFromFirestore(): Promise<FirestorePendingPhoneFix[]> {
  if (!isFirebaseAdminSignedIn()) return [];
  const q = query(
    collection(firestoreDb, PENDING_PHONE_FIXES_COLLECTION),
    where('status', '==', 'EN_ATTENTE'),
    limit(100)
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
  return items;
}

export async function markPendingPhoneFixResolvedInFirestore(params: {
  id: string;
  resolvedBy: string;
  resolvedAt: string;
}): Promise<void> {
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
