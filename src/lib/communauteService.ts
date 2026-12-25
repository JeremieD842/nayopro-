import {
  addDoc,
  collection,
  doc,
  getDocs,
  increment,
  limit,
  query,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  firestoreDb,
  handleFirestoreError,
  OperationType,
} from './firebase.ts';

export interface CommunautePublication {
  id: string;
  userId: string;
  auteurNom?: string;
  texte: string;
  groupeId: string | null;
  date: Date | null;
  likes: number;
  sponsorise: boolean;
  statut?: string;
  status?: string;
  visible?: boolean;
  isPublished?: boolean;
  exemple?: boolean;
}

export function isCommunautePublicationPubliclyVisible(
  p: Pick<CommunautePublication, 'statut' | 'status' | 'isPublished' | 'visible'>
): boolean {
  const st = (p.statut || '').trim().toLowerCase();
  const status = (p.status || '').trim().toLowerCase();
  return (st === 'approuvee' || status === 'approuvee') && p.isPublished === true && p.visible === true;
}

export interface CommunauteGroupe {
  id: string;
  nom: string;
  description?: string;
  theme: string;
  membres?: number;
  exemple?: boolean;
  date?: Date | null;
}

export interface CommunauteMembreGroupe {
  id: string;
  userId: string;
  groupeId: string;
  date: Date | null;
}

function toJsDate(raw: unknown): Date | null {
  if (!raw) return null;
  if (raw instanceof Date) return raw;
  if (typeof raw === 'string') {
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (
    typeof raw === 'object' &&
    raw !== null &&
    'toDate' in raw &&
    typeof (raw as { toDate: () => Date }).toDate === 'function'
  ) {
    return (raw as { toDate: () => Date }).toDate();
  }
  return null;
}

// CRÉER UNE PUBLICATION
export async function publierCommunaute(
  userId: string,
  texte: string,
  groupeId: string | null = null,
  auteurNom?: string
): Promise<string> {
  const cleanTexte = texte.trim().slice(0, 2000);
  if (!userId || !cleanTexte) {
    throw new Error('Texte et utilisateur requis.');
  }
  try {
    const ref = await addDoc(collection(firestoreDb, 'communaute_publications'), {
      userId,
      ...(auteurNom ? { auteurNom: auteurNom.trim().slice(0, 120) } : {}),
      texte: cleanTexte,
      groupeId: groupeId || null,
      date: Timestamp.fromDate(new Date()),
      likes: 0,
      sponsorise: false,
      statut: 'en_attente',
      status: 'en_attente',
      isPublished: false,
      visible: false,
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'communaute_publications');
    throw err;
  }
}

export async function likerPublication(pubId: string): Promise<void> {
  try {
    await updateDoc(doc(firestoreDb, 'communaute_publications', pubId), {
      likes: increment(1),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `communaute_publications/${pubId}`);
    throw err;
  }
}

// REJOINDRE UN GROUPE
export async function rejoindreGroupe(userId: string, groupeId: string): Promise<string> {
  if (!userId || !groupeId) {
    throw new Error('Utilisateur et groupe requis.');
  }
  try {
    const ref = await addDoc(collection(firestoreDb, 'communaute_membres_groupes'), {
      userId,
      groupeId,
      date: Timestamp.fromDate(new Date()),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'communaute_membres_groupes');
    throw err;
  }
}

// PASSERELLE BIBLIOTHÈQUE -> COMMUNAUTÉ
export async function suggererGroupe(themeLivre: string): Promise<CommunauteGroupe[]> {
  const cleanTheme = themeLivre.trim();
  if (!cleanTheme) return [];
  try {
    const q = query(
      collection(firestoreDb, 'communaute_groupes'),
      where('theme', '==', cleanTheme),
      limit(3)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() || {};
      return {
        id: d.id,
        nom: String(data.nom || cleanTheme),
        description: data.description ? String(data.description) : undefined,
        theme: String(data.theme || cleanTheme),
        date: toJsDate(data.date),
      };
    });
  } catch {
    return [];
  }
}

export async function fetchPublicationsCommunauteSafe(
  max = 50
): Promise<{ items: CommunautePublication[]; ok: boolean; error?: string }> {
  try {
    const colRef = collection(firestoreDb, 'communaute_publications');
    const qByStatut = query(
      colRef,
      where('statut', '==', 'approuvee'),
      where('isPublished', '==', true),
      where('visible', '==', true),
      limit(max)
    );
    const qByStatus = query(
      colRef,
      where('status', '==', 'approuvee'),
      where('isPublished', '==', true),
      where('visible', '==', true),
      limit(max)
    );
    const [resStatut, resStatus] = await Promise.allSettled([
      getDocs(qByStatut),
      getDocs(qByStatus),
    ]);
    if (resStatut.status === 'rejected' && resStatus.status === 'rejected') {
      const reason = resStatut.reason || resStatus.reason;
      const errMsg = reason instanceof Error ? reason.message : String(reason || 'Erreur Firestore');
      try {
        handleFirestoreError(reason, OperationType.LIST, 'communaute_publications');
      } catch {
        // handled cleanly via return value
      }
      return { items: [], ok: false, error: errMsg };
    }
    const byId = new Map<string, CommunautePublication>();
    const pushDocs = (snap: Awaited<ReturnType<typeof getDocs>> | null) => {
      if (!snap) return;
      for (const d of snap.docs) {
        if (byId.has(d.id)) continue;
        const data = (d.data() || {}) as Record<string, unknown>;
        byId.set(d.id, {
          id: d.id,
          userId: String(data.userId || ''),
          auteurNom: data.auteurNom ? String(data.auteurNom) : undefined,
          texte: String(data.texte || ''),
          groupeId: data.groupeId ? String(data.groupeId) : null,
          date: toJsDate(data.date),
          likes: Number(data.likes) || 0,
          sponsorise: Boolean(data.sponsorise),
          statut: data.statut ? String(data.statut) : undefined,
          status: data.status ? String(data.status) : undefined,
          visible: typeof data.visible === 'boolean' ? data.visible : undefined,
          isPublished: typeof data.isPublished === 'boolean' ? data.isPublished : undefined,
          exemple: Boolean(data.exemple),
        });
      }
    };
    pushDocs(resStatut.status === 'fulfilled' ? resStatut.value : null);
    pushDocs(resStatus.status === 'fulfilled' ? resStatus.value : null);

    const items = Array.from(byId.values())
      .filter(isCommunautePublicationPubliclyVisible)
      .sort((a, b) => (b.date ? b.date.getTime() : 0) - (a.date ? a.date.getTime() : 0))
      .slice(0, max);
    return { items, ok: true };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err || 'Erreur Firestore');
    try {
      handleFirestoreError(err, OperationType.LIST, 'communaute_publications');
    } catch {
      // return error safely to UI
    }
    return { items: [], ok: false, error: errMsg };
  }
}

export async function fetchPublicationsCommunaute(max = 50): Promise<CommunautePublication[]> {
  const res = await fetchPublicationsCommunauteSafe(max);
  return res.items;
}

export async function fetchGroupesCommunauteSafe(
  max = 50
): Promise<{ items: CommunauteGroupe[]; ok: boolean; error?: string }> {
  try {
    const q = query(collection(firestoreDb, 'communaute_groupes'), limit(max));
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => {
      const data = d.data() || {};
      return {
        id: d.id,
        nom: String(data.nom || 'Groupe'),
        description: data.description ? String(data.description) : undefined,
        theme: String(data.theme || 'Général'),
        membres: typeof data.membres === 'number' ? data.membres : undefined,
        exemple: Boolean(data.exemple),
        date: toJsDate(data.date),
      };
    });
    return { items, ok: true };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err || 'Erreur Firestore');
    try {
      handleFirestoreError(err, OperationType.LIST, 'communaute_groupes');
    } catch {
      // return error safely
    }
    return { items: [], ok: false, error: errMsg };
  }
}

export async function fetchGroupesCommunaute(max = 50): Promise<CommunauteGroupe[]> {
  const res = await fetchGroupesCommunauteSafe(max);
  return res.items;
}

export async function fetchMesGroupes(userId: string): Promise<string[]> {
  if (!userId) return [];
  try {
    const q = query(
      collection(firestoreDb, 'communaute_membres_groupes'),
      where('userId', '==', userId),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => String(d.data()?.groupeId || '')).filter(Boolean);
  } catch {
    return [];
  }
}

export async function creerGroupeAdmin(
  nom: string,
  theme: string,
  description = ''
): Promise<string> {
  const cleanNom = nom.trim().slice(0, 120);
  const cleanTheme = theme.trim().slice(0, 100);
  if (!cleanNom || !cleanTheme) {
    throw new Error('Nom et thème du groupe requis.');
  }
  try {
    const ref = await addDoc(collection(firestoreDb, 'communaute_groupes'), {
      nom: cleanNom,
      theme: cleanTheme,
      description: description.trim().slice(0, 400),
      date: Timestamp.fromDate(new Date()),
    });
    return ref.id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'communaute_groupes');
    throw err;
  }
}
