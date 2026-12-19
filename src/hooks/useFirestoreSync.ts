import { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  limit as firestoreLimit,
  onSnapshot,
  orderBy,
  query,
  where,
  type DocumentData,
  type QueryConstraint,
  type WhereFilterOp,
} from 'firebase/firestore';
import { firestoreDb } from '../lib/firebase.ts';

export interface FirestoreDocRecord extends Record<string, unknown> {
  id: string;
}

export interface FirestoreWhereClause {
  field: string;
  op: WhereFilterOp;
  value: unknown;
}

export interface FirestoreSyncOptions<T = FirestoreDocRecord> {
  /** Désactive l'écoute (par ex. hors ligne ou non authentifié). */
  enabled?: boolean;
  /** Limite max de documents (défaut: 50, bornée 1..500). */
  limitCount?: number;
  /** Champ orderBy optionnel. */
  orderByField?: string;
  /** Sens du tri (défaut: 'desc'). */
  orderDirection?: 'asc' | 'desc';
  /** Filtres where optionnels. */
  whereClauses?: FirestoreWhereClause[];
  /** Transformateur pur appliqué aux docs bruts (ne doit JAMAIS inventer de statut). */
  transform?: (raw: FirestoreDocRecord) => T;
}

export interface SharedSnapshotPayload {
  docs: FirestoreDocRecord[];
  fromCache: boolean;
  syncedAt: number;
}

interface SubscriberCallbacks {
  onData: (payload: SharedSnapshotPayload) => void;
  onError?: (err: Error) => void;
}

interface SharedListenerEntry {
  key: string;
  unsubscribeFirestore: () => void;
  subscribers: Set<SubscriberCallbacks>;
  lastPayload: SharedSnapshotPayload | null;
  lastError: Error | null;
}

// Registre unique par clé de requête : garantit 1 seul onSnapshot actif même si
// plusieurs composants (Accueil + TV + Admin) écoutent la même collection.
const sharedListeners = new Map<string, SharedListenerEntry>();

const COLLECTION_KEY_MAP: Record<string, string> = {
  publicites: 'publicites',
  publicités: 'publicites',
  panneau: 'panneau_publicitaire',
  panneau_publicitaire: 'panneau_publicitaire',
  campagnes: 'campagnes_publicitaires',
  campagnes_publicitaires: 'campagnes_publicitaires',
  banners: 'banners',
  clients: 'utilisateurs',
  utilisateurs: 'utilisateurs',
  users: 'utilisateurs',
  produits: 'produits_marche',
  produits_marche: 'produits_marche',
  commandes: 'commandes',
  demandes: 'demandes',
  points: 'points',
  experts: 'experts',
  partners: 'partners',
  partenaires: 'partenaires',
  abonnements: 'abonnements',
  tv: 'publicites',
};

export function resolveCollectionName(name: string): string {
  const trimmed = String(name || '').trim();
  const lower = trimmed.toLowerCase();
  return COLLECTION_KEY_MAP[lower] || trimmed;
}

function serializeWhereClauses(clauses?: FirestoreWhereClause[]): string {
  if (!Array.isArray(clauses) || clauses.length === 0) return '';
  return clauses
    .map((c) => `${c.field}${c.op}${JSON.stringify(c.value)}`)
    .sort()
    .join('&');
}

function buildListenerKey(
  resolvedCollection: string,
  orderByField: string,
  orderDirection: 'asc' | 'desc',
  whereKey: string,
  safeLimit: number
): string {
  return `${resolvedCollection}|${orderByField}|${orderDirection}|${whereKey}|${safeLimit}`;
}

export function getActiveSharedListenerCount(): number {
  return sharedListeners.size;
}

/**
 * Souscription centralisée avec comptage de références :
 * - 1 seul onSnapshot Firestore par collection + filtre + limite
 * - Rejoue immédiatement le dernier snapshot aux nouveaux abonnés
 * - Appelle unsubscribe() dès que le dernier abonné se démonte
 */
export function subscribeFirestoreCollectionShared(
  collectionName: string,
  options: Omit<FirestoreSyncOptions, 'transform'> = {},
  onData: (payload: SharedSnapshotPayload) => void,
  onError?: (err: Error) => void
): () => void {
  const resolved = resolveCollectionName(collectionName);
  if (!resolved) {
    return () => {};
  }

  const safeLimit = Math.max(1, Math.min(500, Math.floor(options.limitCount ?? 50)));
  const orderByField = String(options.orderByField || '').trim();
  const orderDirection: 'asc' | 'desc' = options.orderDirection === 'asc' ? 'asc' : 'desc';
  const whereClauses = Array.isArray(options.whereClauses) ? options.whereClauses : [];
  const whereKey = serializeWhereClauses(whereClauses);
  const key = buildListenerKey(resolved, orderByField, orderDirection, whereKey, safeLimit);

  const subscriber: SubscriberCallbacks = { onData, onError };
  let entry = sharedListeners.get(key);

  if (!entry) {
    const constraints: QueryConstraint[] = [];
    for (const clause of whereClauses) {
      constraints.push(where(clause.field, clause.op, clause.value));
    }
    if (orderByField) {
      constraints.push(orderBy(orderByField, orderDirection));
    }
    constraints.push(firestoreLimit(safeLimit));

    const q = query(collection(firestoreDb, resolved), ...constraints);

    const createdEntry: SharedListenerEntry = {
      key,
      unsubscribeFirestore: () => {},
      subscribers: new Set<SubscriberCallbacks>(),
      lastPayload: null,
      lastError: null,
    };

    const unsub = onSnapshot(
      q,
      (snap) => {
        const docs: FirestoreDocRecord[] = (snap?.docs || []).map((d) => ({
          ...((d.data() || {}) as DocumentData),
          id: d.id,
        }));
        const payload: SharedSnapshotPayload = {
          docs,
          fromCache: Boolean(snap?.metadata?.fromCache),
          syncedAt: Date.now(),
        };
        createdEntry.lastPayload = payload;
        createdEntry.lastError = null;
        createdEntry.subscribers.forEach((sub) => {
          try {
            sub.onData(payload);
          } catch (cbErr) {
            console.warn(`[useFirestoreSync] callback error on ${resolved}:`, cbErr);
          }
        });
      },
      (err) => {
        const wrapped = err instanceof Error ? err : new Error(String(err));
        const code = (err as { code?: string })?.code || '';
        createdEntry.lastError = wrapped;
        if (code === 'unavailable') {
          console.warn(`[useFirestoreSync] ${resolved} temporairement hors ligne:`, err);
        }
        createdEntry.subscribers.forEach((sub) => {
          if (sub.onError) {
            try {
              sub.onError(wrapped);
            } catch {
              // ignore
            }
          }
        });
      }
    );

    createdEntry.unsubscribeFirestore = unsub;
    sharedListeners.set(key, createdEntry);
    entry = createdEntry;
  }

  entry.subscribers.add(subscriber);

  // Rejoue le dernier état connu sans coût réseau si déjà abonné ailleurs
  if (entry.lastPayload) {
    try {
      subscriber.onData(entry.lastPayload);
    } catch {
      // ignore
    }
  }

  let unsubscribed = false;
  return () => {
    if (unsubscribed) return;
    unsubscribed = true;
    const current = sharedListeners.get(key);
    if (!current) return;
    current.subscribers.delete(subscriber);
    if (current.subscribers.size === 0) {
      sharedListeners.delete(key);
      try {
        current.unsubscribeFirestore();
      } catch {
        // ignore
      }
    }
  };
}

export interface UseFirestoreSyncResult<T> {
  data: T[];
  loading: boolean;
  error: Error | null;
  lastSyncedAt: number | null;
  isFromCache: boolean;
}

/**
 * Hook central unique : useFirestoreSync(collection, options)
 * - Synchronise en temps réel via onSnapshot partagé (zéro double listener)
 * - Pas de useEffect qui boucle, pas de setInterval
 * - Toujours unsubscribe() au démontage
 * - Restitue les VRAIES données et le VRAI statut Firestore
 */
export function useFirestoreSync<T = FirestoreDocRecord>(
  collectionName: string,
  options: FirestoreSyncOptions<T> = {}
): UseFirestoreSyncResult<T> {
  const {
    enabled = true,
    limitCount = 50,
    orderByField = '',
    orderDirection = 'desc',
    whereClauses,
    transform,
  } = options;

  const whereKey = useMemo(() => serializeWhereClauses(whereClauses), [whereClauses]);
  const whereRef = useRef<FirestoreWhereClause[] | undefined>(whereClauses);
  whereRef.current = whereClauses;

  const transformRef = useRef<FirestoreSyncOptions<T>['transform']>(transform);
  transformRef.current = transform;

  const [data, setData] = useState<T[]>([]);
  const [loading, setLoading] = useState<boolean>(Boolean(enabled && collectionName));
  const [error, setError] = useState<Error | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null);
  const [isFromCache, setIsFromCache] = useState<boolean>(false);

  useEffect(() => {
    if (!enabled || !collectionName) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);

    const unsubscribe = subscribeFirestoreCollectionShared(
      collectionName,
      {
        limitCount,
        orderByField,
        orderDirection,
        whereClauses: whereRef.current,
      },
      (payload) => {
        const mapper = transformRef.current;
        const nextItems = mapper
          ? payload.docs.map((doc) => mapper(doc))
          : (payload.docs as unknown as T[]);
        setData(nextItems);
        setLoading(false);
        setError(null);
        setLastSyncedAt(payload.syncedAt);
        setIsFromCache(payload.fromCache);
      },
      (err) => {
        setError(err);
        setLoading(false);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [collectionName, enabled, limitCount, orderByField, orderDirection, whereKey]);

  return { data, loading, error, lastSyncedAt, isFromCache };
}
