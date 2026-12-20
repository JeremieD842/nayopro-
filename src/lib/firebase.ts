import { initializeApp } from 'firebase/app';
import {
  GoogleAuthProvider,
  browserLocalPersistence,
  getAuth,
  onAuthStateChanged,
  setPersistence,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  serverTimestamp,
  setDoc,
  setLogLevel,
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import firebaseConfig from '../../firebase-applet-config.json';

export const ADMIN_FOUNDER_EMAIL = 'dimbelejeremie50@gmail.com';
export const ADMIN_FOUNDER_UID = 'CBa2erbfivNE3Sdji5Zgc9ruerT2';

export const firebaseApp = initializeApp(firebaseConfig);
const configuredDatabaseId = (firebaseConfig.firestoreDatabaseId || '').trim();
const dbTarget =
  !configuredDatabaseId || configuredDatabaseId === '(default)'
    ? undefined
    : configuredDatabaseId;

function createFirestoreDb() {
  if (typeof window !== 'undefined') {
    setLogLevel('silent');
    try {
      return initializeFirestore(
        firebaseApp,
        {
          experimentalAutoDetectLongPolling: true,
          ignoreUndefinedProperties: true,
          localCache: memoryLocalCache(),
        },
        dbTarget
      );
    } catch {
      try {
        return initializeFirestore(
          firebaseApp,
          {
            experimentalAutoDetectLongPolling: true,
            ignoreUndefinedProperties: true,
          },
          dbTarget
        );
      } catch {
        return dbTarget ? getFirestore(firebaseApp, dbTarget) : getFirestore(firebaseApp);
      }
    }
  }
  return dbTarget ? getFirestore(firebaseApp, dbTarget) : getFirestore(firebaseApp);
}

export const firestoreDb = createFirestoreDb();
export const firebaseAuth = getAuth(firebaseApp);
setPersistence(firebaseAuth, browserLocalPersistence).catch(() => {});
export const firebaseStorage = getStorage(firebaseApp);
firebaseStorage.maxUploadRetryTime = 35_000;
firebaseStorage.maxOperationRetryTime = 25_000;

export async function waitForFirebaseAuthReady(): Promise<User | null> {
  try {
    if (typeof firebaseAuth.authStateReady === 'function') {
      await firebaseAuth.authStateReady();
    }
  } catch {
    // ignore authStateReady errors and inspect currentUser below
  }
  if (firebaseAuth.currentUser) {
    return firebaseAuth.currentUser;
  }
  return await new Promise<User | null>((resolve) => {
    let settled = false;
    const finish = (u: User | null) => {
      if (settled) return;
      settled = true;
      resolve(u);
    };
    const unsubscribe = onAuthStateChanged(firebaseAuth, (user) => {
      unsubscribe();
      finish(user);
    });
    setTimeout(() => {
      unsubscribe();
      finish(firebaseAuth.currentUser);
    }, 2500);
  });
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: firebaseAuth.currentUser?.uid,
      email: firebaseAuth.currentUser?.email,
      emailVerified: firebaseAuth.currentUser?.emailVerified,
      isAnonymous: firebaseAuth.currentUser?.isAnonymous,
      tenantId: firebaseAuth.currentUser?.tenantId,
      providerInfo:
        firebaseAuth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  const rawErrMsg = errInfo.error || '';
  if (/unavailable|client is offline|network/i.test(rawErrMsg)) {
    console.warn('Firestore Connection Notice:', JSON.stringify(errInfo));
  } else {
    console.error('Firestore Error:', JSON.stringify(errInfo));
  }
  throw new Error("Action impossible, vérifiez votre connexion ou contactez l'Admin.");
}

let connectionTestPromise: Promise<boolean> | null = null;
let lastFirestoreReachable: boolean | null = null;

export function isFirestoreReachableCached(): boolean {
  return lastFirestoreReachable === true;
}

export async function testConnection(options: { forceRefresh?: boolean } = {}): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    lastFirestoreReachable = false;
    return false;
  }
  if (!options.forceRefresh && connectionTestPromise) {
    return connectionTestPromise;
  }
  connectionTestPromise = (async () => {
    try {
      await Promise.race([
        getDocFromServer(doc(firestoreDb, 'test', 'connection')),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('firestore-connection-timeout')), 6000)
        ),
      ]);
      lastFirestoreReachable = true;
      return true;
    } catch (error) {
      lastFirestoreReachable = false;
      if (error instanceof Error && error.message.includes('the client is offline')) {
        console.warn('Connexion Firebase hors ligne. Mode serveur local actif.');
      }
      return false;
    }
  })();
  return connectionTestPromise;
}

export function isFounderAdminEmail(email?: string | null): boolean {
  return (email || '').trim().toLowerCase() === ADMIN_FOUNDER_EMAIL;
}

export function isFirebaseAdminSignedIn(user: User | null = firebaseAuth.currentUser): boolean {
  return Boolean(
    user &&
    (
      user.uid === ADMIN_FOUNDER_UID ||
      isFounderAdminEmail(user.email)
    )
  );
}

const ensuredAdminRegistryUids = new Set<string>();
const pendingAdminRegistryUids = new Map<string, Promise<void>>();

export async function ensureAdminRegistryDoc(user: User): Promise<void> {
  if (!isFirebaseAdminSignedIn(user)) return;
  if (ensuredAdminRegistryUids.has(user.uid)) return;
  const inflight = pendingAdminRegistryUids.get(user.uid);
  if (inflight) return inflight;

  const task = (async () => {
    const adminDocRef = doc(firestoreDb, 'admins', user.uid);
    try {
      const snap = await getDoc(adminDocRef);
      if (!snap.exists()) {
        await setDoc(adminDocRef, {
          uid: user.uid,
          email: (user.email || ADMIN_FOUNDER_EMAIL).trim().toLowerCase(),
          name: (user.displayName || 'Jérémie D.').trim().slice(0, 120) || 'Jérémie D.',
          role: 'ADMIN',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      ensuredAdminRegistryUids.add(user.uid);
    } catch (err) {
      console.warn('ensureAdminRegistryDoc notice:', err);
    } finally {
      pendingAdminRegistryUids.delete(user.uid);
    }
  })();

  pendingAdminRegistryUids.set(user.uid, task);
  return task;
}

if (typeof window !== 'undefined') {
  onAuthStateChanged(firebaseAuth, (user) => {
    if (user && isFirebaseAdminSignedIn(user)) {
      void ensureAdminRegistryDoc(user);
    }
  });
}

export async function ensureAdminFirebaseSession(
  options: { interactive?: boolean; preferPopupImmediately?: boolean } = {}
): Promise<User> {
  let current = firebaseAuth.currentUser;
  if (!current && !options.preferPopupImmediately) {
    current = await waitForFirebaseAuthReady();
  }

  if (isFirebaseAdminSignedIn(current)) {
    await ensureAdminRegistryDoc(current!);
    return current!;
  }

  if (options.interactive !== true) {
    throw new Error('Synchronisation en ligne momentanément indisponible. Vos données restent enregistrées.');
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({
    login_hint: ADMIN_FOUNDER_EMAIL,
    prompt: 'select_account',
  });

  try {
    const cred = await signInWithPopup(firebaseAuth, provider);
    const isFounderAccount =
      cred.user.uid === ADMIN_FOUNDER_UID ||
      isFounderAdminEmail(cred.user.email);
    if (!isFounderAccount) {
      await signOut(firebaseAuth).catch(() => {});
      throw new Error(
        `Compte Google non autorisé (${cred.user.email || 'inconnu'}). Connectez-vous avec ${ADMIN_FOUNDER_EMAIL}.`
      );
    }
    await ensureAdminRegistryDoc(cred.user);
    return cred.user;
  } catch (err: any) {
    const code = err?.code || '';
    const msg = err?.message || '';
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request' || msg.includes('popup-closed-by-user')) {
      throw new Error('Connexion annulée. Cliquez sur « Connecter Google Admin » puis réessayez.');
    }
    if (code === 'auth/popup-blocked') {
      throw new Error('Fenêtre Google bloquée par le navigateur. Autorisez les pop-ups puis réessayez.');
    }
    if (code === 'auth/unauthorized-domain') {
      throw new Error('Domaine non autorisé pour Google Sign-In. Vérifiez la configuration Firebase Auth.');
    }
    throw err instanceof Error ? err : new Error('Connexion Google impossible, réessayez.');
  }
}

export async function signOutFirebaseAdmin(): Promise<void> {
  ensuredAdminRegistryUids.clear();
  pendingAdminRegistryUids.clear();
  await signOut(firebaseAuth);
}

export function subscribeFirebaseAdminAuth(
  callback: (user: User | null, isAdmin: boolean) => void
): () => void {
  return onAuthStateChanged(firebaseAuth, (user) => {
    const isAdmin = isFirebaseAdminSignedIn(user);
    if (user && isAdmin) {
      void ensureAdminRegistryDoc(user);
    }
    callback(user, isAdmin);
  });
}
