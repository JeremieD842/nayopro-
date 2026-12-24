import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import {
  firebaseAuth,
  firestoreDb,
  handleFirestoreError,
  isFirebaseAdminSignedIn,
  OperationType,
  waitForFirebaseAuthReady,
} from './firebase.ts';

// ADMIN BOSS - PLEIN POUVOIR - Tout contrôler, tout modifier
// Vérification : seulement si user est Admin / Boss

export type AdminCollectionName =
  | 'livres'
  | 'auteurs'
  | 'communaute_groupes'
  | 'communaute_publications'
  | 'communaute_commentaires'
  | 'marche_services'
  | 'nayo_tv_pubs'
  | 'panneau_publicitaire'
  | 'publications_ville'
  | 'publications'
  | 'utilisateurs'
  | 'users'
  | 'paiements_recus'
  | 'livres_vues_stats'
  | 'assistant_messages'
  | 'conditions'
  | 'langues'
  | 'signalements'
  | 'videos'
  | 'images';

export const ADMIN_COLLECTIONS: ReadonlyArray<{
  id: AdminCollectionName;
  label: string;
  defaultFields: Record<string, string | number | boolean>;
}> = [
  {
    id: 'livres',
    label: 'Livres',
    defaultFields: {
      titre: '',
      auteur: '',
      couverture: '/assets/covers/couverture1.png',
      categorie: "Gestion d'entreprise",
      resume: '',
      prixCDF: 10000,
      prixUSD: 4,
      vues_total: 0,
      statut: 'actif',
      exemple: false,
    },
  },
  {
    id: 'auteurs',
    label: 'Auteurs',
    defaultFields: {
      nom: '',
      email: '',
      telephone: '',
      pays: 'RDC, Kinshasa',
      role: 'auteur',
      statut: 'actif',
      vues_total_auteur: 0,
      inscrit_par: 'bureau',
    },
  },
  {
    id: 'communaute_groupes',
    label: 'Groupes',
    defaultFields: {
      nom: '',
      theme: "Gestion d'entreprise",
      description: '',
      membres: 0,
      exemple: false,
    },
  },
  {
    id: 'communaute_publications',
    label: 'Publications',
    defaultFields: {
      auteurNom: '',
      texte: '',
      groupeId: '',
      likes: 0,
      sponsorise: false,
      exemple: false,
    },
  },
  {
    id: 'communaute_commentaires',
    label: 'Commentaires',
    defaultFields: {
      publicationId: '',
      auteurNom: 'Admin NAYOpro',
      texte: '',
    },
  },
  {
    id: 'marche_services',
    label: 'Marché Services',
    defaultFields: {
      titre: '',
      categorie: 'Services',
      description: '',
      actif: true,
    },
  },
  {
    id: 'nayo_tv_pubs',
    label: 'NAYOpro TV',
    defaultFields: {
      titre: '',
      auteur: '',
      couverture: '',
      badge: 'Mise en avant Admin',
      actif: true,
      automatique: false,
    },
  },
  {
    id: 'panneau_publicitaire',
    label: 'Panneau Pub',
    defaultFields: {
      titre: '',
      auteur: '',
      couverture: '',
      badge: 'Mise en avant Admin',
      actif: true,
      automatique: false,
    },
  },
  {
    id: 'publications_ville',
    label: 'Pubs Ville',
    defaultFields: {
      typeCompte: 'Entreprise',
      titre: '',
      texte: '',
      ville: 'Kinshasa',
      duree: 3,
      unite: 'jours',
      statut: 'en_attente_paiement',
      visible: false,
      portee: 'ville',
    },
  },
  {
    id: 'utilisateurs',
    label: 'Utilisateurs',
    defaultFields: {
      nom: '',
      email: '',
      telephone: '',
      statut: 'actif',
      raison_blocage: '',
    },
  },
  {
    id: 'paiements_recus',
    label: 'Paiements',
    defaultFields: {
      clientNom: '',
      reference: '',
      montant: '',
      statut: 'verifie',
    },
  },
  {
    id: 'livres_vues_stats',
    label: 'Vues',
    defaultFields: {
      livreId: '',
      trimestre: '2026-Q4',
      nombre_vues: 1,
    },
  },
  {
    id: 'assistant_messages',
    label: 'Assistant',
    defaultFields: {
      message: '',
      reponse: '',
    },
  },
  {
    id: 'conditions',
    label: 'Conditions',
    defaultFields: {
      titre: '',
      contenu: '',
      version: '2026-12',
      actif: true,
    },
  },
  {
    id: 'langues',
    label: 'Langues',
    defaultFields: {
      code: 'fr',
      nom: 'Français',
      portee: 'les_deux',
      actif: true,
    },
  },
  {
    id: 'videos',
    label: 'Vidéos',
    defaultFields: {
      titre: '',
      url: '',
      description: '',
      statut: 'en_attente',
      status: 'en_attente',
      isPublished: false,
      visible: false,
    },
  },
  {
    id: 'images',
    label: 'Photos / Images',
    defaultFields: {
      titre: '',
      url: '',
      description: '',
      statut: 'en_attente',
      status: 'en_attente',
      isPublished: false,
      visible: false,
    },
  },
];

export const SITES_OBLIGATOIRES_MAP: ReadonlyArray<{
  cleCheck: string;
  collection: AdminCollectionName;
  label: string;
}> = [
  { cleCheck: 'livres', collection: 'livres', label: 'Livres' },
  { cleCheck: 'auteurs', collection: 'auteurs', label: 'Auteurs' },
  { cleCheck: 'communaute_groupes', collection: 'communaute_groupes', label: 'Communauté Groupes' },
  { cleCheck: 'communaute_publications', collection: 'communaute_publications', label: 'Communauté Publications' },
  { cleCheck: 'communaute_commentaires', collection: 'communaute_commentaires', label: 'Communauté Commentaires' },
  { cleCheck: 'marche_services', collection: 'marche_services', label: 'Marché Services' },
  { cleCheck: 'nayopro_tv', collection: 'nayo_tv_pubs', label: 'NAYOpro TV (nayo_tv_pubs)' },
  { cleCheck: 'panneau_publicitaire', collection: 'panneau_publicitaire', label: 'Panneau Publicitaire' },
  { cleCheck: 'publications_ville', collection: 'publications_ville', label: 'Publications par Ville' },
  { cleCheck: 'utilisateurs', collection: 'utilisateurs', label: 'Utilisateurs' },
  { cleCheck: 'paiements', collection: 'paiements_recus', label: 'Paiements (paiements_recus)' },
  { cleCheck: 'vues', collection: 'livres_vues_stats', label: 'Vues (livres_vues_stats)' },
  { cleCheck: 'assistant_messages', collection: 'assistant_messages', label: 'Assistant Messages' },
  { cleCheck: 'conditions', collection: 'conditions', label: 'Conditions' },
  { cleCheck: 'langues', collection: 'langues', label: 'Langues' },
];

async function requireAdminUid(): Promise<string> {
  const user = await waitForFirebaseAuthReady();
  const uid = user?.uid || firebaseAuth.currentUser?.uid;
  if (!uid || !isFirebaseAdminSignedIn(user)) {
    throw new Error('Accès réservé au Boss / Administrateur Firebase.');
  }
  return uid;
}

export async function adminListCollection(
  colName: AdminCollectionName,
  max = 50
): Promise<Array<{ id: string; data: Record<string, unknown> }>> {
  const q = query(collection(firestoreDb, colName), limit(max));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({
    id: d.id,
    data: (d.data() || {}) as Record<string, unknown>,
  }));
}

export async function adminModifier(
  colName: AdminCollectionName,
  docId: string,
  nouveauxChamps: Record<string, unknown>
): Promise<void> {
  await requireAdminUid();
  try {
    await updateDoc(doc(firestoreDb, colName, docId), {
      ...nouveauxChamps,
      modifie_par: 'admin',
      date_modif: Timestamp.fromDate(new Date()),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `${colName}/${docId}`);
    throw err;
  }
}

export async function adminAjouter(
  colName: AdminCollectionName,
  data: Record<string, unknown>
): Promise<string> {
  const uid = await requireAdminUid();
  const now = Timestamp.fromDate(new Date());
  const payload: Record<string, unknown> = {
    ...data,
    cree_par: 'admin',
    date_creation: now,
  };

  // Conformité aux règles Firestore existantes pour communaute_publications et auteurs
  if (colName === 'communaute_publications') {
    const rawStatut = String(payload.statut || payload.status || 'en_attente').trim().toLowerCase();
    const isApprovedNow = rawStatut === 'approuvee';
    payload.userId = uid;
    payload.date = now;
    payload.likes = 0;
    payload.sponsorise = false;
    payload.statut = rawStatut;
    payload.status = rawStatut;
    payload.isPublished = typeof payload.isPublished === 'boolean' ? payload.isPublished : isApprovedNow;
    payload.visible = typeof payload.visible === 'boolean' ? payload.visible : isApprovedNow;
  } else if (colName === 'auteurs') {
    payload.role = 'auteur';
    payload.statut = payload.statut || 'actif';
    payload.vues_total_auteur = Number(payload.vues_total_auteur) || 0;
    payload.inscrit_par = 'bureau';
    payload.date_inscription = now;
  } else if (colName === 'communaute_groupes') {
    payload.date = now;
  } else if (colName === 'livres') {
    payload.vues_total = Number(payload.vues_total) || 0;
    payload.date_ajout = now;
  } else if (colName === 'communaute_commentaires') {
    payload.userId = uid;
    payload.date = now;
  } else if (colName === 'assistant_messages') {
    payload.userId = uid;
    payload.date = now;
  } else if (colName === 'publications_ville') {
    payload.userId = uid;
    payload.date_soumission = now;
    payload.portee = 'ville';
  } else if (colName === 'videos' || colName === 'images') {
    const rawStatut = String(payload.statut || payload.status || 'en_attente').trim().toLowerCase();
    const isPubNow = rawStatut === 'approuvee' || rawStatut === 'publiee';
    payload.statut = rawStatut;
    payload.status = rawStatut;
    payload.isPublished = typeof payload.isPublished === 'boolean' ? payload.isPublished : isPubNow;
    payload.visible = typeof payload.visible === 'boolean' ? payload.visible : isPubNow;
  }

  try {
    const ref = await addDoc(collection(firestoreDb, colName), payload);
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, colName);
    throw err;
  }
}

export async function adminSupprimer(
  colName: AdminCollectionName,
  docId: string
): Promise<void> {
  await requireAdminUid();
  try {
    await deleteDoc(doc(firestoreDb, colName, docId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${colName}/${docId}`);
    throw err;
  }
}

export async function adminBloquerCompte(userId: string, raison: string): Promise<void> {
  await requireAdminUid();
  try {
    await updateDoc(doc(firestoreDb, 'utilisateurs', userId), {
      statut: 'bloque',
      raison_blocage: raison.trim().slice(0, 300) || 'Décision Administrateur',
      modifie_par: 'admin',
      date_modif: Timestamp.fromDate(new Date()),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `utilisateurs/${userId}`);
    throw err;
  }
}

export async function adminDebloquerCompte(userId: string): Promise<void> {
  await requireAdminUid();
  try {
    await updateDoc(doc(firestoreDb, 'utilisateurs', userId), {
      statut: 'actif',
      status: 'ACTIF',
      raison_blocage: '',
      modifie_par: 'admin',
      date_modif: Timestamp.fromDate(new Date()),
    });
  } catch (err) {
    try {
      await updateDoc(doc(firestoreDb, 'users', userId), {
        statut: 'actif',
        status: 'ACTIF',
        updatedAt: Timestamp.fromDate(new Date()),
      });
    } catch {
      handleFirestoreError(err, OperationType.UPDATE, `utilisateurs/${userId}`);
      throw err;
    }
  }
}

export async function adminApprouverCompte(userId: string): Promise<void> {
  await requireAdminUid();
  try {
    await updateDoc(doc(firestoreDb, 'utilisateurs', userId), {
      statut: 'actif',
      status: 'ACTIF',
      statut_approbation: 'approuve',
      modifie_par: 'admin',
      date_modif: Timestamp.fromDate(new Date()),
    });
  } catch (err) {
    try {
      await updateDoc(doc(firestoreDb, 'users', userId), {
        statut: 'actif',
        status: 'ACTIF',
        statut_approbation: 'approuve',
        updatedAt: Timestamp.fromDate(new Date()),
      });
    } catch {
      handleFirestoreError(err, OperationType.UPDATE, `utilisateurs/${userId}`);
      throw err;
    }
  }
}

export async function adminRefuserCompte(userId: string, raison = 'Refusé par administrateur'): Promise<void> {
  await requireAdminUid();
  try {
    await updateDoc(doc(firestoreDb, 'utilisateurs', userId), {
      statut: 'refuse',
      status: 'REFUSE',
      statut_approbation: 'refuse',
      raison_refus: raison,
      modifie_par: 'admin',
      date_modif: Timestamp.fromDate(new Date()),
    });
  } catch (err) {
    try {
      await updateDoc(doc(firestoreDb, 'users', userId), {
        statut: 'refuse',
        status: 'REFUSE',
        statut_approbation: 'refuse',
        updatedAt: Timestamp.fromDate(new Date()),
      });
    } catch {
      handleFirestoreError(err, OperationType.UPDATE, `utilisateurs/${userId}`);
      throw err;
    }
  }
}

export async function adminApprouverPublication(pubId: string): Promise<void> {
  await adminModifier('communaute_publications', pubId, {
    statut: 'approuvee',
    status: 'approuvee',
    isPublished: true,
    visible: true,
  });
}

export async function adminApprouverEtPublierPublication(pubId: string): Promise<void> {
  await adminModifier('communaute_publications', pubId, {
    statut: 'approuvee',
    status: 'approuvee',
    isPublished: true,
    visible: true,
  });
}

export async function adminRefuserPublication(pubId: string): Promise<void> {
  await adminModifier('communaute_publications', pubId, {
    statut: 'refusee',
    status: 'refusee',
    isPublished: false,
    visible: false,
  });
}

export async function adminApprouverEtPublierMedia(colName: 'videos' | 'images', mediaId: string): Promise<void> {
  await adminModifier(colName, mediaId, {
    statut: 'publiee',
    status: 'publiee',
    isPublished: true,
    visible: true,
  });
}

export async function adminRefuserMedia(colName: 'videos' | 'images', mediaId: string): Promise<void> {
  await adminModifier(colName, mediaId, {
    statut: 'refusee',
    status: 'refusee',
    isPublished: false,
    visible: false,
  });
}

export async function adminMasquerMedia(colName: 'videos' | 'images', mediaId: string): Promise<void> {
  await adminModifier(colName, mediaId, {
    statut: 'brouillon',
    status: 'brouillon',
    isPublished: false,
    visible: false,
  });
}

export async function adminTraiterSignalement(sigId: string): Promise<void> {
  await adminModifier('signalements', sigId, {
    statut: 'traite',
    status: 'TRAITE',
  });
}

export async function adminRemplacerPanneauManuel(livreId: string): Promise<{
  titre: string;
  dateFin: Date;
}> {
  await requireAdminUid();
  const livreSnap = await getDoc(doc(firestoreDb, 'livres', livreId));
  const data = (livreSnap.exists() ? livreSnap.data() : {}) || {};

  const now = new Date();
  const dateFin = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const titre = String(data.titre || data.title || livreId);
  const auteur = String(data.auteur || data.authorName || 'Auteur NAYOpro');
  const couverture = String(data.couverture || data.coverUrl || '');

  const payload = {
    livreId,
    titre,
    auteur,
    couverture,
    vues_trimestre: Number(data.vues_total) || 0,
    badge: 'Sélection manuelle Admin (Boss)',
    date_debut: Timestamp.fromDate(now),
    date_fin: Timestamp.fromDate(dateFin),
    actif: true,
    automatique: false,
    modifie_par: 'admin',
    date_modif: Timestamp.fromDate(now),
  };

  try {
    await Promise.all([
      setDoc(doc(firestoreDb, 'panneau_publicitaire', 'actuel'), payload),
      setDoc(doc(firestoreDb, 'nayo_tv_pubs', 'actuel'), {
        ...payload,
        type: 'livre_manuel_admin',
        duree: '7_jours',
      }),
    ]);
    return { titre, dateFin };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'panneau_publicitaire/actuel');
    throw err;
  }
}

export async function adminPublierAutomatiqueTrimestre(): Promise<{
  titre: string;
  vues: number;
  dateFin: Date;
  latenceMs: number;
}> {
  await requireAdminUid();
  const t0 = performance.now();
  const snap = await getDocs(query(collection(firestoreDb, 'livres'), limit(50)));
  if (snap.empty) {
    throw new Error('Aucun livre trouvé dans "livres" pour la publication automatique.');
  }

  let bestDoc = snap.docs[0];
  let bestVues = Number(bestDoc.data().vues_total) || 0;
  for (const d of snap.docs) {
    const v = Number(d.data().vues_total) || 0;
    if (v > bestVues) {
      bestVues = v;
      bestDoc = d;
    }
  }

  const data = bestDoc.data() || {};
  const now = new Date();
  const dateFin = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  const titre = String(data.titre || data.title || bestDoc.id);
  const auteur = String(data.auteur || data.authorName || 'Auteur NAYOpro');
  const couverture = String(data.couverture || data.coverUrl || '');

  const payload = {
    livreId: bestDoc.id,
    titre,
    auteur,
    couverture,
    vues_trimestre: bestVues,
    badge: 'Livre le plus lu du trimestre (Auto 7j)',
    date_debut: Timestamp.fromDate(now),
    date_fin: Timestamp.fromDate(dateFin),
    actif: true,
    automatique: true,
    modifie_par: 'admin',
    date_modif: Timestamp.fromDate(now),
  };

  try {
    await Promise.all([
      setDoc(doc(firestoreDb, 'panneau_publicitaire', 'actuel'), payload),
      setDoc(doc(firestoreDb, 'nayo_tv_pubs', 'actuel'), {
        ...payload,
        type: 'livre_gagnant_trimestre',
        duree: '7_jours',
      }),
    ]);
    // Vérification immédiate dehors (lecture du document public)
    await getDoc(doc(firestoreDb, 'panneau_publicitaire', 'actuel'));
    return { titre, vues: bestVues, dateFin, latenceMs: Math.round(performance.now() - t0) };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'panneau_publicitaire/actuel');
    throw err;
  }
}
