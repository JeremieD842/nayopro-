import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocFromServer,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import {
  applyForwardCompatibleMigration,
  buildRule23IdentityComparison,
  CURRENT_RULE23_SCHEMA_VERSION,
  rollbackLastMigration,
} from '../../shared/databaseProtectionRule23.ts';
import {
  ensureAdminFirebaseSession,
  firebaseAuth,
  firestoreDb,
  isFirebaseAdminSignedIn,
  waitForFirebaseAuthReady,
} from './firebase.ts';

export interface FirestoreCollectionPhotoEntry {
  collection: string;
  label: string;
  scope: 'public' | 'boss';
  count: number | null;
  error?: string;
}

export interface Rule23FirestoreRestoreTestReport {
  ok: boolean;
  marker: 'TEST REGLE 23';
  collection: 'publications';
  docId: string;
  created: boolean;
  migratedForward: boolean;
  rolledBackAndPreservedRecentField: boolean;
  restoredFromSnapshot: boolean;
  verifiedFromServer: boolean;
  deleted: boolean;
  verifiedDeletedFromServer: boolean;
  latencyMs: number;
  checkedAtIso: string;
  summary: string;
  error?: string;
}

const RULE23_PHOTO_COLLECTIONS: ReadonlyArray<{
  collection: string;
  label: string;
  scope: 'public' | 'boss';
}> = [
  { collection: 'utilisateurs', label: 'Comptes utilisateurs (utilisateurs)', scope: 'boss' },
  { collection: 'users', label: 'Comptes users (users)', scope: 'boss' },
  { collection: 'experts', label: 'Profils experts publiés', scope: 'public' },
  { collection: 'abonnes', label: 'Abonnés visibles', scope: 'public' },
  { collection: 'entreprises', label: 'Entreprises', scope: 'public' },
  { collection: 'publicites', label: 'Publicités actives (TV & Panneau)', scope: 'public' },
  { collection: 'panneau_publicitaire', label: 'Panneau publicitaire', scope: 'public' },
  { collection: 'produits_marche', label: 'Produits marché (approuvés/visibles)', scope: 'public' },
  { collection: 'paiements_recus', label: 'Paiements reçus', scope: 'boss' },
  { collection: 'abonnements', label: 'Abonnements', scope: 'boss' },
  { collection: 'verifications_identite', label: 'Vérifications identité KYC', scope: 'boss' },
  { collection: 'fichiers_corbeille', label: 'Corbeille fichiers (Règle 22)', scope: 'boss' },
  { collection: 'fichiers_metadonnees', label: 'Métadonnées fichiers (Règle 22)', scope: 'boss' },
  { collection: 'sauvegardes_admin', label: 'Sauvegardes cloud (Règle 20)', scope: 'boss' },
  { collection: 'publications', label: 'Publications', scope: 'public' },
  { collection: 'communaute_publications', label: 'Publications Communauté', scope: 'boss' },
  { collection: 'communaute_groupes', label: 'Groupes Communauté', scope: 'public' },
  { collection: 'livres', label: 'Livres Bibliothèque', scope: 'public' },
  { collection: 'partenaires', label: 'Partenaires', scope: 'public' },
  { collection: 'parametres', label: 'Paramètres globaux', scope: 'public' },
];

export function getClientFirebaseIdentitySummary() {
  return buildRule23IdentityComparison({
    projectId: firebaseConfig.projectId,
    firestoreDatabaseId: firebaseConfig.firestoreDatabaseId,
    storageBucket: firebaseConfig.storageBucket,
    authDomain: firebaseConfig.authDomain,
  });
}

export async function photographLiveFirestoreCollections(): Promise<{
  bossSignedIn: boolean;
  entries: FirestoreCollectionPhotoEntry[];
  capturedAtIso: string;
}> {
  await waitForFirebaseAuthReady().catch(() => null);
  const bossSignedIn = isFirebaseAdminSignedIn(firebaseAuth.currentUser);
  const entries: FirestoreCollectionPhotoEntry[] = [];

  for (const spec of RULE23_PHOTO_COLLECTIONS) {
    if (spec.scope === 'boss' && !bossSignedIn) {
      entries.push({
        ...spec,
        count: null,
        error: 'Session Google Boss requise',
      });
      continue;
    }

    try {
      let targetQuery;
      if (spec.collection === 'publicites' && !bossSignedIn) {
        targetQuery = query(collection(firestoreDb, spec.collection), where('status', '==', 'ACTIVE'));
      } else if (spec.collection === 'produits_marche' && !bossSignedIn) {
        targetQuery = query(
          collection(firestoreDb, spec.collection),
          where('visible', '==', true),
          where('inStock', '==', true),
          where('statut', '==', 'approuve')
        );
      } else if (spec.collection === 'publications' && !bossSignedIn) {
        targetQuery = query(
          collection(firestoreDb, spec.collection),
          where('visible', '==', true),
          where('isPublished', '==', true),
          where('statut', '==', 'approuvee')
        );
      } else {
        targetQuery = query(collection(firestoreDb, spec.collection), limit(5000));
      }
      const snap = await getCountFromServer(targetQuery);
      entries.push({
        ...spec,
        count: snap.data().count,
      });
    } catch (err) {
      entries.push({
        ...spec,
        count: null,
        error: err instanceof Error ? err.message : 'Lecture refusée',
      });
    }
  }

  return {
    bossSignedIn,
    entries,
    capturedAtIso: new Date().toISOString(),
  };
}

/**
 * Test isolé Règle 23 sur Firestore :
 * Crée un document temporaire marqué `TEST REGLE 23` dans `publications` (invisible / non publié),
 * applique une migration ascendante + retour arrière avec préservation d'un champ récent,
 * simule une restauration contrôlée depuis l'instantané JSON, vérifie la relecture serveur,
 * puis supprime définitivement le document `TEST REGLE 23` et vérifie son absence.
 */
export async function runRule23FirestoreIsolatedRestoreTest(): Promise<Rule23FirestoreRestoreTestReport> {
  const startedAt = Date.now();
  const checkedAtIso = new Date().toISOString();
  const docId = `test-regle-23-${Date.now()}`;

  await waitForFirebaseAuthReady().catch(() => null);
  let user = firebaseAuth.currentUser;
  if (!user || !isFirebaseAdminSignedIn(user)) {
    try {
      user = await ensureAdminFirebaseSession({ interactive: false });
    } catch {
      return {
        ok: false,
        marker: 'TEST REGLE 23',
        collection: 'publications',
        docId,
        created: false,
        migratedForward: false,
        rolledBackAndPreservedRecentField: false,
        restoredFromSnapshot: false,
        verifiedFromServer: false,
        deleted: false,
        verifiedDeletedFromServer: false,
        latencyMs: Date.now() - startedAt,
        checkedAtIso,
        summary: 'Session Firebase Boss requise pour le test Firestore TEST REGLE 23.',
        error: 'Connectez le compte Google du Boss pour exécuter le test isolé sur Firestore.',
      };
    }
  }

  const docRef = doc(firestoreDb, 'publications', docId);
  let created = false;
  let migratedForward = false;
  let rolledBackAndPreservedRecentField = false;
  let restoredFromSnapshot = false;
  let verifiedFromServer = false;
  let deleted = false;
  let verifiedDeletedFromServer = false;

  const baseSnapshot = {
    id: docId,
    ownerUid: user.uid,
    title: 'TEST REGLE 23',
    description: 'Test isolé protection de la base & retour arrière contrôlé (Règle 23)',
    source: 'rule23_restore_test',
    marker: 'TEST REGLE 23',
    exemple: false,
    visible: false,
    isPublished: false,
    status: 'test',
    schemaVersion: 22,
    createdAt: checkedAtIso,
  };

  try {
    await setDoc(docRef, {
      ...baseSnapshot,
      createdAtServer: serverTimestamp(),
    });
    created = true;

    // Étape 2 : Migration ascendante v22 -> v23 + ajout champ concurrent + retour arrière contrôlé
    const migrated = applyForwardCompatibleMigration(
      { ...baseSnapshot },
      {
        migrationId: 'r23_firestore_probe',
        toVersion: CURRENT_RULE23_SCHEMA_VERSION,
        patch: {
          protectionTag: 'R23_LOCKED',
        },
      }
    );
    migratedForward =
      migrated.schemaVersion === CURRENT_RULE23_SCHEMA_VERSION &&
      migrated.protectionTag === 'R23_LOCKED';

    const withNewField = {
      ...migrated,
      concurrentNote: 'champ_recent_conserve',
    };
    const { restored: rolledBack } = rollbackLastMigration(withNewField, 'r23_firestore_probe');
    rolledBackAndPreservedRecentField =
      rolledBack.concurrentNote === 'champ_recent_conserve' &&
      !('protectionTag' in rolledBack) &&
      rolledBack.schemaVersion === 22;

    // Étape 3 : Écriture simulée d'un état altéré puis restauration contrôlée depuis baseSnapshot
    await setDoc(docRef, {
      ...baseSnapshot,
      title: 'ALTERATION_TEMPORAIRE_TEST',
      updatedAtServer: serverTimestamp(),
    });
    await setDoc(docRef, {
      ...baseSnapshot,
      restoredByRule23: true,
      restoredAtIso: new Date().toISOString(),
      updatedAtServer: serverTimestamp(),
    });
    restoredFromSnapshot = true;

    const readSnap = await getDocFromServer(docRef);
    verifiedFromServer =
      readSnap.exists() &&
      readSnap.data()?.title === 'TEST REGLE 23' &&
      readSnap.data()?.restoredByRule23 === true;

    // Étape 4 : Nettoyage complet du document TEST REGLE 23
    await deleteDoc(docRef);
    deleted = true;
    const afterDeleteSnap = await getDocFromServer(docRef);
    verifiedDeletedFromServer = !afterDeleteSnap.exists();

    const ok =
      created &&
      migratedForward &&
      rolledBackAndPreservedRecentField &&
      restoredFromSnapshot &&
      verifiedFromServer &&
      deleted &&
      verifiedDeletedFromServer;

    return {
      ok,
      marker: 'TEST REGLE 23',
      collection: 'publications',
      docId,
      created,
      migratedForward,
      rolledBackAndPreservedRecentField,
      restoredFromSnapshot,
      verifiedFromServer,
      deleted,
      verifiedDeletedFromServer,
      latencyMs: Date.now() - startedAt,
      checkedAtIso,
      summary: ok
        ? `TEST REGLE 23 Firestore réussi (${Date.now() - startedAt} ms) : créé, migré, restauré, relu serveur et nettoyé sans toucher aux données réelles.`
        : 'Test TEST REGLE 23 Firestore incomplet.',
    };
  } catch (err) {
    if (created && !deleted) {
      try {
        await deleteDoc(docRef);
        deleted = true;
      } catch {
        // ignore cleanup error
      }
    }
    return {
      ok: false,
      marker: 'TEST REGLE 23',
      collection: 'publications',
      docId,
      created,
      migratedForward,
      rolledBackAndPreservedRecentField,
      restoredFromSnapshot,
      verifiedFromServer,
      deleted,
      verifiedDeletedFromServer,
      latencyMs: Date.now() - startedAt,
      checkedAtIso,
      summary: 'Échec du test Firestore TEST REGLE 23.',
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
