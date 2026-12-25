import {
  collection,
  deleteDoc,
  doc,
  getDocFromServer,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { firebaseAuth, firestoreDb, isFirebaseAdminSignedIn, waitForFirebaseAuthReady } from './firebase.ts';
import type { EspacePost, EspacePostType } from '../types.ts';

/**
 * RÈGLE 21 — Conservation des publications & protection contre le remplacement par du vide.
 *
 * - Stockage principal : Firebase Firestore (persistant au-delà des actualisations, fermetures,
 *   reconnexions, modifications de code, compilations et republications).
 * - Cache de résilience local (`localStorage`) : strictement en LECTURE SEULE de secours en cas
 *   de panne réseau/serveur, jamais source principale, jamais alimenté par des listes vides ni par
 *   des données d'exemple (`exemple: true`) ou de test (`testRule21: true`).
 */

export type PublicationResilienceKey =
  | 'billboardAds'
  | 'providers'
  | 'materials'
  | 'partners'
  | 'espacePosts'
  | 'communautePublications'
  | 'communauteGroupes'
  | 'publicationsVille'
  | 'livres';

const CACHE_PREFIX = 'nayopro_r21_last_real_v1_';
const MAX_CACHED_ITEMS = 120;

interface CachedRealBundle<T> {
  savedAt: string;
  items: T[];
}

export function isDemoOrRule21TestItem(item: unknown): boolean {
  if (!item || typeof item !== 'object') return true;
  const rec = item as Record<string, unknown>;
  if (rec.exemple === true) return true;
  if (rec.testRule21 === true) return true;
  const id = typeof rec.id === 'string' ? rec.id : '';
  if (id.startsWith('test-regle-21-')) return true;
  return false;
}

export function filterRealPublicItems<T>(items: T[] | null | undefined): T[] {
  if (!Array.isArray(items)) return [];
  return items.filter((item) => !isDemoOrRule21TestItem(item));
}

export function saveLastKnownRealPublications<T>(key: PublicationResilienceKey, items: T[]): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  const realItems = filterRealPublicItems(items);
  // Règle 21 : ne jamais écraser les dernières publications réelles connues par une liste vide
  if (realItems.length === 0) return;
  try {
    const payload: CachedRealBundle<T> = {
      savedAt: new Date().toISOString(),
      items: realItems.slice(0, MAX_CACHED_ITEMS),
    };
    window.localStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(payload));
  } catch {
    // Quota localStorage plein : on ignore sans jamais bloquer l'affichage réel
  }
}

export function loadLastKnownRealPublications<T>(
  key: PublicationResilienceKey
): { items: T[]; savedAt: string | null } {
  if (typeof window === 'undefined' || !window.localStorage) {
    return { items: [], savedAt: null };
  }
  try {
    const raw = window.localStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return { items: [], savedAt: null };
    const parsed = JSON.parse(raw) as Partial<CachedRealBundle<T>>;
    const items = filterRealPublicItems(Array.isArray(parsed?.items) ? parsed.items : []);
    return {
      items,
      savedAt: typeof parsed?.savedAt === 'string' ? parsed.savedAt : null,
    };
  } catch {
    return { items: [], savedAt: null };
  }
}

export interface MergePreserveOptions {
  /** True si le chargement réseau / Firestore / API a échoué */
  loadFailed?: boolean;
  /** True uniquement lorsqu'une suppression volontaire du Boss / Admin explique une liste vide */
  allowIntentionalEmpty?: boolean;
  /** Clé du cache de résilience pour conserver les dernières publications réelles en cas d'échec initial */
  cacheKey?: PublicationResilienceKey;
}

export interface MergePreserveResult<T> {
  items: T[];
  keptPreviousDueToProtection: boolean;
  restoredFromLastKnown: boolean;
  savedAt: string | null;
}

/**
 * Règle 21 : Protège contre tout remplacement de publications réelles par du vide
 * (échec réseau, réponse vide transitoire, erreur Firestore ou reconnexion).
 */
export function mergePreserveRealOnEmptyOrError<T>(
  prev: T[],
  next: T[] | null | undefined,
  opts: MergePreserveOptions = {}
): MergePreserveResult<T> {
  const safePrev = filterRealPublicItems(prev);
  const safeNext = filterRealPublicItems(next);

  if (opts.loadFailed) {
    if (safePrev.length > 0) {
      return {
        items: safePrev,
        keptPreviousDueToProtection: true,
        restoredFromLastKnown: false,
        savedAt: null,
      };
    }
    if (opts.cacheKey) {
      const cached = loadLastKnownRealPublications<T>(opts.cacheKey);
      if (cached.items.length > 0) {
        return {
          items: cached.items,
          keptPreviousDueToProtection: false,
          restoredFromLastKnown: true,
          savedAt: cached.savedAt,
        };
      }
    }
    return {
      items: [],
      keptPreviousDueToProtection: false,
      restoredFromLastKnown: false,
      savedAt: null,
    };
  }

  if (safeNext.length > 0) {
    if (opts.cacheKey) {
      saveLastKnownRealPublications(opts.cacheKey, safeNext);
    }
    return {
      items: safeNext,
      keptPreviousDueToProtection: false,
      restoredFromLastKnown: false,
      savedAt: null,
    };
  }

  // safeNext est vide : ne jamais écraser des publications réelles déjà affichées sans preuve d'une suppression volontaire
  if (safePrev.length > 0 && !opts.allowIntentionalEmpty) {
    return {
      items: safePrev,
      keptPreviousDueToProtection: true,
      restoredFromLastKnown: false,
      savedAt: null,
    };
  }

  return {
    items: safeNext,
    keptPreviousDueToProtection: false,
    restoredFromLastKnown: false,
    savedAt: null,
  };
}

// =========================================================================
// PERSISTANCE FIREBASE FIRESTORE POUR LES PUBLICATIONS ESPACE NAYO (`publications`)
// =========================================================================

function sanitizeDocId(raw: string): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
  return cleaned || `esp_${Date.now()}`;
}

export async function mirrorEspacePostToFirestore(
  post: EspacePost
): Promise<{ persistedInFirebase: boolean; docId?: string; reason?: string }> {
  try {
    const user = (await waitForFirebaseAuthReady()) || firebaseAuth.currentUser;
    if (!user?.uid) {
      return {
        persistedInFirebase: false,
        reason: 'Session Firebase absente : publication enregistrée sur le serveur mais non répliquée dans Firestore.',
      };
    }
    const safeId = sanitizeDocId(post.id);
    await setDoc(
      doc(firestoreDb, 'publications', safeId),
      {
        id: safeId,
        source: 'espace_nayo',
        ownerUid: user.uid,
        type: post.type,
        authorUserId: post.authorUserId || user.uid,
        authorName: String(post.authorName || 'Membre NAYOpro').slice(0, 120),
        authorMatricule: String(post.authorMatricule || 'NAYO-MB').slice(0, 40),
        authorRole: String(post.authorRole || 'CLIENT').slice(0, 40),
        province: String(post.province || 'Kinshasa').slice(0, 80),
        commune: String(post.commune || 'Gombe').slice(0, 80),
        ...(post.quartier ? { quartier: String(post.quartier).slice(0, 80) } : {}),
        title: String(post.title || '').slice(0, 160),
        description: String(post.description || '').slice(0, 1200),
        priceCdf: typeof post.priceCdf === 'number' ? post.priceCdf : null,
        ...(post.quantityLabel ? { quantityLabel: String(post.quantityLabel).slice(0, 80) } : {}),
        deliveryToday: Boolean(post.deliveryToday),
        ...(post.photoDataUrl && post.photoDataUrl.length < 400_000 ? { photoDataUrl: post.photoDataUrl } : {}),
        ...(post.videoUrl ? { videoUrl: String(post.videoUrl).slice(0, 500) } : {}),
        pinned: Boolean(post.pinned),
        hidden: Boolean(post.hidden),
        status: post.status || 'approuvee',
        statut: post.status || 'approuvee',
        isPublished: post.isPublished !== false,
        visible: !post.hidden,
        exemple: false,
        createdAt: post.createdAt || new Date().toISOString(),
        updatedAtServer: serverTimestamp(),
      },
      { merge: true }
    );
    return { persistedInFirebase: true, docId: safeId };
  } catch (err) {
    return {
      persistedInFirebase: false,
      reason: err instanceof Error ? err.message : 'Erreur de réplication Firestore.',
    };
  }
}

export async function fetchEspacePostsFromFirestore(
  max = 60
): Promise<{ items: EspacePost[]; ok: boolean; error?: string }> {
  try {
    const q = query(
      collection(firestoreDb, 'publications'),
      where('source', '==', 'espace_nayo'),
      limit(Math.max(10, Math.min(100, max)))
    );
    const snap = await getDocs(q);
    const items: EspacePost[] = [];
    for (const d of snap.docs) {
      const raw = (d.data() || {}) as Record<string, unknown>;
      if (raw.exemple === true || raw.testRule21 === true || d.id.startsWith('test-regle-21-')) {
        continue;
      }
      const rawType = String(raw.type || 'DEMANDE').toUpperCase();
      const type: EspacePostType =
        rawType === 'VENTE' || rawType === 'TRAVAIL' ? (rawType as EspacePostType) : 'DEMANDE';
      items.push({
        id: d.id,
        type,
        authorUserId: String(raw.authorUserId || raw.ownerUid || ''),
        authorName: String(raw.authorName || 'Membre NAYOpro'),
        authorMatricule: String(raw.authorMatricule || 'NAYO-MB'),
        authorRole: String(raw.authorRole || 'CLIENT'),
        authorPhone: '',
        province: String(raw.province || 'Kinshasa'),
        commune: String(raw.commune || 'Gombe'),
        quartier: raw.quartier ? String(raw.quartier) : undefined,
        title: String(raw.title || 'Publication Espace NAYO'),
        description: String(raw.description || ''),
        priceCdf: typeof raw.priceCdf === 'number' ? raw.priceCdf : null,
        quantityLabel: raw.quantityLabel ? String(raw.quantityLabel) : undefined,
        deliveryToday: Boolean(raw.deliveryToday),
        photoDataUrl: raw.photoDataUrl ? String(raw.photoDataUrl) : undefined,
        videoUrl: raw.videoUrl ? String(raw.videoUrl) : undefined,
        likes: Array.isArray(raw.likes) ? raw.likes.map(String) : [],
        comments: Array.isArray(raw.comments) ? (raw.comments as EspacePost['comments']) : [],
        pinned: Boolean(raw.pinned),
        hidden: Boolean(raw.hidden),
        status: raw.status ? String(raw.status) : 'approuvee',
        isPublished: raw.isPublished !== false,
        createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
      });
    }
    items.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    return { items, ok: true };
  } catch (err) {
    return {
      items: [],
      ok: false,
      error: err instanceof Error ? err.message : 'Erreur lecture Firestore publications.',
    };
  }
}

// =========================================================================
// TEST SÛR DE SURVIE FIREBASE (RÈGLE 21 — "TEST REGLE 21")
// Crée un document isolé `publications/test-regle-21-...`, le relit du serveur,
// puis le supprime et vérifie son absence. Ne touche aucune publication réelle.
// =========================================================================

export interface Rule21SurvivalTestReport {
  ok: boolean;
  collection: 'publications';
  docId: string;
  marker: 'TEST REGLE 21';
  created: boolean;
  verifiedFromServer: boolean;
  deleted: boolean;
  verifiedDeletedFromServer: boolean;
  latencyMs: number;
  checkedAtIso: string;
  summary: string;
  error?: string;
}

export async function runRule21PublicationSurvivalTest(): Promise<Rule21SurvivalTestReport> {
  const startedAt = Date.now();
  const docId = `test-regle-21-${Date.now()}`;
  const checkedAtIso = new Date().toISOString();

  const user = (await waitForFirebaseAuthReady()) || firebaseAuth.currentUser;
  if (!user?.uid || !isFirebaseAdminSignedIn(user)) {
    return {
      ok: false,
      collection: 'publications',
      docId,
      marker: 'TEST REGLE 21',
      created: false,
      verifiedFromServer: false,
      deleted: false,
      verifiedDeletedFromServer: false,
      latencyMs: Date.now() - startedAt,
      checkedAtIso,
      summary: 'Session Firebase Boss requise pour exécuter le test d’écriture/relecture/suppression dans Firestore.',
      error: 'Connectez la session Google Firebase du Boss pour lancer le test TEST REGLE 21.',
    };
  }

  const ref = doc(firestoreDb, 'publications', docId);
  let created = false;
  let verifiedFromServer = false;
  let deleted = false;
  let verifiedDeletedFromServer = false;

  try {
    await setDoc(ref, {
      id: docId,
      ownerUid: user.uid,
      title: 'TEST REGLE 21',
      description: 'Vérification isolée de persistance Firebase (Règle 21) — supprimée immédiatement.',
      source: 'rule21_survival_test',
      testRule21: true,
      exemple: false,
      visible: false,
      isPublished: false,
      status: 'test',
      createdAt: checkedAtIso,
      createdAtServer: serverTimestamp(),
    });
    created = true;

    const readSnap = await getDocFromServer(ref);
    verifiedFromServer =
      readSnap.exists() &&
      readSnap.data()?.title === 'TEST REGLE 21' &&
      readSnap.data()?.testRule21 === true;

    await deleteDoc(ref);
    deleted = true;

    const afterDeleteSnap = await getDocFromServer(ref);
    verifiedDeletedFromServer = !afterDeleteSnap.exists();

    const ok = created && verifiedFromServer && deleted && verifiedDeletedFromServer;
    return {
      ok,
      collection: 'publications',
      docId,
      marker: 'TEST REGLE 21',
      created,
      verifiedFromServer,
      deleted,
      verifiedDeletedFromServer,
      latencyMs: Date.now() - startedAt,
      checkedAtIso,
      summary: ok
        ? `TEST REGLE 21 réussi (${Date.now() - startedAt} ms) : créé dans Firestore (${docId}), relu depuis le serveur, puis supprimé et vérifié absent.`
        : 'Le test TEST REGLE 21 est incomplet — vérifiez les étapes ci-dessous.',
    };
  } catch (err) {
    // Nettoyage best-effort si la création a réussi avant une erreur ultérieure
    if (created && !deleted) {
      try {
        await deleteDoc(ref);
        deleted = true;
      } catch {
        // ignore
      }
    }
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      collection: 'publications',
      docId,
      marker: 'TEST REGLE 21',
      created,
      verifiedFromServer,
      deleted,
      verifiedDeletedFromServer,
      latencyMs: Date.now() - startedAt,
      checkedAtIso,
      summary: 'Échec du test TEST REGLE 21 sur Firebase Firestore.',
      error: msg,
    };
  }
}
