import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  Timestamp,
  where,
} from 'firebase/firestore';
import {
  ensureAdminFirebaseSession,
  firebaseAuth,
  firestoreDb,
  handleFirestoreError,
  isFirebaseAdminSignedIn,
  OperationType,
  waitForFirebaseAuthReady,
} from './firebase.ts';

// EXEMPLES - Pour que le site ne soit pas vide au lancement
// À supprimer / modifier depuis l'Admin quand les vrais arrivent. Marqués "exemple: true"

export const LIVRES_EXEMPLES = [
  {
    titre: 'Entreprendre en RDC',
    auteur: 'Exemple Auteur 1',
    couverture: '/assets/covers/couverture1.png',
    vues_total: 12450,
    prixCDF: 15000,
    prixUSD: 5,
    categorie: "Gestion d'entreprise",
    resume: 'Guide pratique pour lancer, structurer et développer une entreprise rentable en RDC.',
    exemple: true,
  },
  {
    titre: "Gestion d'entreprise pour PME",
    auteur: 'Exemple Auteur 2',
    couverture: '/assets/covers/couverture2.png',
    vues_total: 8930,
    prixCDF: 12000,
    prixUSD: 4,
    categorie: "Gestion d'entreprise",
    resume: 'Méthodes simples pour piloter sa trésorerie, son équipe et ses ventes au quotidien.',
    exemple: true,
  },
  {
    titre: 'Informatique pour débutants',
    auteur: 'Exemple Auteur 3',
    couverture: '/assets/covers/couverture3.png',
    vues_total: 15200,
    prixCDF: 10000,
    prixUSD: 3,
    categorie: 'Informatique',
    resume: 'Apprendre les bases de l’ordinateur, de la bureautique et d’internet pas à pas.',
    exemple: true,
  },
  {
    titre: 'Agriculture moderne',
    auteur: 'Exemple Auteur 4',
    couverture: '/assets/covers/couverture4.png',
    vues_total: 6710,
    prixCDF: 8000,
    prixUSD: 3,
    categorie: 'Agriculture',
    resume: 'Techniques rentables, gestion de plantation et mise sur le marché locale.',
    exemple: true,
  },
  {
    titre: 'Marketing digital',
    auteur: 'Exemple Auteur 5',
    couverture: '/assets/covers/couverture5.png',
    vues_total: 18900,
    prixCDF: 18000,
    prixUSD: 6,
    categorie: 'Informatique',
    resume: 'Attirer des clients sur les réseaux sociaux, vendre en ligne et fidéliser.',
    exemple: true,
  },
  {
    titre: 'Comptabilité simple',
    auteur: 'Exemple Auteur 6',
    couverture: '/assets/covers/couverture6.png',
    vues_total: 5430,
    prixCDF: 9000,
    prixUSD: 3,
    categorie: "Gestion d'entreprise",
    resume: 'Comprendre recettes, dépenses, bénéfices et états financiers sans jargon.',
    exemple: true,
  },
] as const;

export const GROUPES_EXEMPLES = [
  { nom: 'Entrepreneurs et PME', theme: "Gestion d'entreprise", membres: 124, exemple: true },
  { nom: 'Auteurs RDC', theme: 'Écriture', membres: 89, exemple: true },
  { nom: 'Informatique & Digital', theme: 'Informatique', membres: 210, exemple: true },
  { nom: 'Agriculture & Business', theme: 'Agriculture', membres: 67, exemple: true },
] as const;

export const PUBLICATIONS_EXEMPLES = [
  {
    auteur: 'Exemple Membre 1',
    texte: 'Bonjour à tous ! Qui cherche un partenaire pour son projet ?',
    groupe: 'Entrepreneurs et PME',
    exemple: true,
  },
  {
    auteur: 'Exemple Membre 2',
    texte: 'Je viens de finir le livre Entreprendre en RDC, très utile, je recommande.',
    groupe: 'Auteurs RDC',
    exemple: true,
  },
  {
    auteur: 'Exemple Membre 3',
    texte: 'On organise une rencontre entrepreneurs ce samedi à Kinshasa.',
    groupe: 'Entrepreneurs et PME',
    exemple: true,
  },
] as const;

export type ExempleCollection = 'livres' | 'communaute_groupes' | 'communaute_publications';

export interface ExempleItemSummary {
  id: string;
  collection: ExempleCollection;
  label: string;
  subtitle: string;
}

export interface ExemplesSnapshot {
  livres: ExempleItemSummary[];
  groupes: ExempleItemSummary[];
  publications: ExempleItemSummary[];
}

export interface FirestoreLivrePublic {
  id: string;
  titre: string;
  auteur: string;
  couverture: string;
  vues_total: number;
  prixCDF: number;
  prixUSD: number;
  categorie: string;
  resume: string;
  exemple: boolean;
}

export async function fetchLivresFirestorePublicSafe(
  max = 50
): Promise<{ items: FirestoreLivrePublic[]; ok: boolean; error?: string }> {
  try {
    const q = query(collection(firestoreDb, 'livres'), limit(max));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => {
      const data = d.data() || {};
      return {
        id: d.id,
        titre: String(data.titre || data.title || 'Ouvrage'),
        auteur: String(data.auteur || data.authorName || 'Auteur NAYOpro'),
        couverture: String(data.couverture || data.coverUrl || ''),
        vues_total: Number(data.vues_total) || 0,
        prixCDF: Number(data.prixCDF ?? data.priceCdf) || 0,
        prixUSD: Number(data.prixUSD ?? data.priceUsd) || 0,
        categorie: String(data.categorie || data.category || "Gestion d'entreprise"),
        resume: String(data.resume || data.summary || ''),
        exemple: Boolean(data.exemple),
      };
    });
    return { items, ok: true };
  } catch (err) {
    return {
      items: [],
      ok: false,
      error: err instanceof Error ? err.message : String(err || 'Erreur Firestore livres'),
    };
  }
}

export async function fetchLivresFirestorePublic(max = 50): Promise<FirestoreLivrePublic[]> {
  const res = await fetchLivresFirestorePublicSafe(max);
  return res.items;
}

export async function fetchExemples(): Promise<ExemplesSnapshot> {
  const [livresSnap, groupesSnap, pubsSnap] = await Promise.all([
    getDocs(query(collection(firestoreDb, 'livres'), where('exemple', '==', true), limit(50))),
    getDocs(
      query(collection(firestoreDb, 'communaute_groupes'), where('exemple', '==', true), limit(50))
    ),
    getDocs(
      query(
        collection(firestoreDb, 'communaute_publications'),
        where('exemple', '==', true),
        limit(50)
      )
    ),
  ]);

  return {
    livres: livresSnap.docs.map((d) => {
      const data = d.data() || {};
      return {
        id: d.id,
        collection: 'livres',
        label: String(data.titre || data.title || d.id),
        subtitle: `${String(data.auteur || 'Exemple')} • ${Number(data.vues_total) || 0} vues`,
      };
    }),
    groupes: groupesSnap.docs.map((d) => {
      const data = d.data() || {};
      return {
        id: d.id,
        collection: 'communaute_groupes',
        label: String(data.nom || d.id),
        subtitle: `${String(data.theme || 'Thème')} • ${Number(data.membres) || 0} membres`,
      };
    }),
    publications: pubsSnap.docs.map((d) => {
      const data = d.data() || {};
      return {
        id: d.id,
        collection: 'communaute_publications',
        label: String(data.auteurNom || data.auteur || 'Exemple Membre'),
        subtitle: String(data.texte || '').slice(0, 90),
      };
    }),
  };
}

export async function chargerExemples(): Promise<{
  addedLivres: number;
  addedGroupes: number;
  addedPublications: number;
}> {
  const user = await waitForFirebaseAuthReady();
  const uid = user?.uid || firebaseAuth.currentUser?.uid;
  if (!uid || !isFirebaseAdminSignedIn(user)) {
    throw new Error('Connexion Administrateur Firebase requise pour charger les exemples.');
  }

  const existing = await fetchExemples();
  let addedLivres = 0;
  let addedGroupes = 0;
  let addedPublications = 0;

  if (existing.livres.length === 0) {
    for (const l of LIVRES_EXEMPLES) {
      try {
        await addDoc(collection(firestoreDb, 'livres'), {
          titre: l.titre,
          auteur: l.auteur,
          couverture: l.couverture,
          vues_total: l.vues_total,
          prixCDF: l.prixCDF,
          prixUSD: l.prixUSD,
          categorie: l.categorie,
          resume: l.resume,
          exemple: true,
          date_ajout: Timestamp.fromDate(new Date()),
        });
        addedLivres += 1;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'livres');
        throw err;
      }
    }
  }

  const groupIdByName = new Map<string, string>();
  if (existing.groupes.length === 0) {
    for (const g of GROUPES_EXEMPLES) {
      try {
        const ref = await addDoc(collection(firestoreDb, 'communaute_groupes'), {
          nom: g.nom,
          theme: g.theme,
          membres: g.membres,
          exemple: true,
          date: Timestamp.fromDate(new Date()),
        });
        groupIdByName.set(g.nom, ref.id);
        addedGroupes += 1;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'communaute_groupes');
        throw err;
      }
    }
  } else {
    existing.groupes.forEach((g) => groupIdByName.set(g.label, g.id));
  }

  if (existing.publications.length === 0) {
    for (const p of PUBLICATIONS_EXEMPLES) {
      try {
        await addDoc(collection(firestoreDb, 'communaute_publications'), {
          userId: uid,
          auteurNom: p.auteur,
          texte: p.texte,
          groupeId: groupIdByName.get(p.groupe) || null,
          date: Timestamp.fromDate(new Date()),
          likes: 0,
          sponsorise: false,
          exemple: true,
        });
        addedPublications += 1;
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, 'communaute_publications');
        throw err;
      }
    }
  }

  return { addedLivres, addedGroupes, addedPublications };
}

export async function supprimerExemple(col: ExempleCollection, id: string): Promise<void> {
  await ensureAdminFirebaseSession({ interactive: false });
  try {
    await deleteDoc(doc(firestoreDb, col, id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `${col}/${id}`);
    throw err;
  }
}

export async function supprimerTousExemples(confirmPhrase?: string): Promise<number> {
  await ensureAdminFirebaseSession({ interactive: false });
  if (String(confirmPhrase || '').trim().toUpperCase() !== 'SUPPRIMER EXEMPLES') {
    throw new Error(
      'Confirmation explicite du Boss requise : saisissez "SUPPRIMER EXEMPLES" avant toute suppression groupée.'
    );
  }
  const snap = await fetchExemples();
  const all = [...snap.livres, ...snap.groupes, ...snap.publications];
  for (const item of all) {
    await supprimerExemple(item.collection, item.id);
  }
  return all.length;
}
