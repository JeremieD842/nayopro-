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
import {
  BOSS_EMAIL,
  BOSS_ROLES,
  BOSS_UID,
  isBossEmail,
  isBossUser,
} from '../../shared/boss.ts';
import {
  assertAllowedFirebaseProjectId,
  assertNonDefaultFirestoreDatabaseId,
} from '../../shared/databaseProtectionRule23.ts';

export const ADMIN_FOUNDER_EMAIL = BOSS_EMAIL;
export const ADMIN_FOUNDER_UID = BOSS_UID;
export { BOSS_EMAIL, BOSS_UID, isBossEmail, isBossUser };

assertAllowedFirebaseProjectId(firebaseConfig.projectId, 'client/firebase.ts');
export const firebaseApp = initializeApp(firebaseConfig);
const dbTarget = assertNonDefaultFirestoreDatabaseId(
  firebaseConfig.firestoreDatabaseId,
  'client/firebase.ts'
);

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
        return getFirestore(firebaseApp, dbTarget);
      }
    }
  }
  return getFirestore(firebaseApp, dbTarget);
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
  if (isFirebaseAdminSignedIn()) {
    throw new Error(
      "Synchronisation Firebase momentanément indisponible. Vos droits Boss sont actifs sur le serveur — réessayez ou reconnectez Google si nécessaire."
    );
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
  return isBossEmail(email);
}

export function isFirebaseAdminSignedIn(user: User | null = firebaseAuth.currentUser): boolean {
  return isBossUser(user ? { email: user.email, uid: user.uid } : null);
}

export const FOUNDER_ADMIN_ROLES = BOSS_ROLES;

export interface AdminAuthStatusReport {
  connected: boolean;
  email: string;
  uid: string;
  emailVerified: boolean;
  isFounder: boolean;
  roleLabel: string;
  roles: string[];
  tokenFresh: boolean;
  tokenExpIso: string;
  firestoreAdminDocExists: boolean;
  firestoreCheckError: string;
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
    const normalizedEmail = (user.email || ADMIN_FOUNDER_EMAIL).trim().toLowerCase();
    const safeName = (user.displayName || 'Jérémie D.').trim().slice(0, 120) || 'Jérémie D.';
    const targetRoles = [...FOUNDER_ADMIN_ROLES];
    try {
      const snap = await getDoc(adminDocRef);
      if (!snap.exists()) {
        await setDoc(adminDocRef, {
          uid: user.uid,
          email: normalizedEmail,
          name: safeName,
          role: 'ADMIN',
          roles: targetRoles,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else {
        const existingData = snap.data() || {};
        const existingRoles = Array.isArray(existingData.roles) ? existingData.roles : [];
        const hasAllRoles = targetRoles.every((r) => existingRoles.includes(r));
        if (!hasAllRoles || existingData.role !== 'ADMIN') {
          await setDoc(
            adminDocRef,
            {
              email: normalizedEmail,
              name: safeName,
              role: 'ADMIN',
              roles: targetRoles,
              updatedAt: serverTimestamp(),
            },
            { merge: true }
          );
        }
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
  options: { interactive?: boolean; preferPopupImmediately?: boolean; forceTokenRefresh?: boolean } = {}
): Promise<User> {
  let current = firebaseAuth.currentUser;
  if (!current && !options.preferPopupImmediately) {
    current = await waitForFirebaseAuthReady();
  }

  if (isFirebaseAdminSignedIn(current)) {
    if (options.forceTokenRefresh !== false) {
      try {
        await current!.getIdToken(true);
      } catch (tokenErr: any) {
        const tokenCode = String(tokenErr?.code || '');
        if (options.interactive !== true) {
          throw new Error(
            'Session Firebase expirée. Cliquez sur « Vérifier mon statut Admin » puis « Vider le cache & Reconnecter Admin ».'
          );
        }
        console.warn('Firebase Admin token refresh failed, re-authenticating:', tokenCode || tokenErr);
        await signOut(firebaseAuth).catch(() => {});
        ensuredAdminRegistryUids.clear();
        current = null;
      }
    }
    if (current && isFirebaseAdminSignedIn(current)) {
      await ensureAdminRegistryDoc(current);
      return current;
    }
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
    await cred.user.getIdToken(true);
    ensuredAdminRegistryUids.delete(cred.user.uid);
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

export async function ensureFreshFirebaseAdminToken(
  options: { interactive?: boolean; preferPopupImmediately?: boolean } = {}
): Promise<{ user: User; idToken: string }> {
  const user = await ensureAdminFirebaseSession({
    interactive: options.interactive,
    preferPopupImmediately: options.preferPopupImmediately,
    forceTokenRefresh: true,
  });
  const idToken = await user.getIdToken(true);
  if (!idToken) {
    throw new Error('Token Firebase Auth vide. Cliquez sur « Vider le cache & Reconnecter Admin ».');
  }
  return { user, idToken };
}

export async function inspectAdminAuthStatus(): Promise<AdminAuthStatusReport> {
  const user = firebaseAuth.currentUser || (await waitForFirebaseAuthReady());
  if (!user) {
    return {
      connected: false,
      email: '',
      uid: '',
      emailVerified: false,
      isFounder: false,
      roleLabel: 'Non connecté à Firebase Auth',
      roles: [],
      tokenFresh: false,
      tokenExpIso: '',
      firestoreAdminDocExists: false,
      firestoreCheckError: `Connectez-vous avec ${ADMIN_FOUNDER_EMAIL} pour activer la publication Firestore.`,
    };
  }

  let tokenFresh = false;
  let tokenExpIso = '';
  let firestoreCheckError = '';
  try {
    const tokenRes = await user.getIdTokenResult(true);
    tokenFresh = Boolean(tokenRes?.token);
    tokenExpIso = tokenRes?.expirationTime || '';
  } catch (err) {
    firestoreCheckError = err instanceof Error ? err.message : 'Impossible de rafraîchir le token Firebase Auth.';
  }

  const isFounder = isFirebaseAdminSignedIn(user);
  let firestoreAdminDocExists = false;
  let storedRoles: string[] = [];
  if (isFounder) {
    await ensureAdminRegistryDoc(user).catch(() => {});
  }
  try {
    const adminSnap = await getDocFromServer(doc(firestoreDb, 'admins', user.uid));
    firestoreAdminDocExists = adminSnap.exists();
    const rawRoles = adminSnap.data()?.roles;
    if (Array.isArray(rawRoles)) {
      storedRoles = rawRoles.map((r) => String(r));
    }
  } catch (err) {
    if (!firestoreCheckError) {
      firestoreCheckError = err instanceof Error ? err.message : 'Lecture Firestore admins/{uid} impossible.';
    }
  }

  const effectiveRoles =
    isFounder && storedRoles.length === 0 ? [...FOUNDER_ADMIN_ROLES] : storedRoles;

  return {
    connected: true,
    email: user.email || '',
    uid: user.uid,
    emailVerified: Boolean(user.emailVerified),
    isFounder,
    roleLabel: isFounder ? 'ADMIN · SUPER-ADMIN · FONDATEUR' : 'UTILISATEUR STANDARD (Non Admin)',
    roles: effectiveRoles,
    tokenFresh,
    tokenExpIso,
    firestoreAdminDocExists,
    firestoreCheckError,
  };
}

export async function resetAdminCacheAndReconnect(): Promise<AdminAuthStatusReport> {
  if (typeof window !== 'undefined') {
    try {
      if ('serviceWorker' in navigator) {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          regs.map(async (reg) => {
            try {
              reg.active?.postMessage({ type: 'CLEAR_ALL_CACHES' });
            } catch {}
            await reg.unregister().catch(() => false);
          })
        );
      }
    } catch {}
    try {
      if ('caches' in window) {
        const keys = await window.caches.keys();
        await Promise.all(keys.map((k) => window.caches.delete(k).catch(() => false)));
      }
    } catch {}
  }

  ensuredAdminRegistryUids.clear();
  pendingAdminRegistryUids.clear();
  await signOut(firebaseAuth).catch(() => {});
  await ensureAdminFirebaseSession({
    interactive: true,
    preferPopupImmediately: true,
    forceTokenRefresh: true,
  });
  return inspectAdminAuthStatus();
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
