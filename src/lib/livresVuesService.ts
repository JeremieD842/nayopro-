import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  firestoreDb,
  handleFirestoreError,
  OperationType,
} from './firebase.ts';

export function getTrimestreActuel(): string {
  const d = new Date();
  const m = d.getMonth() + 1;
  const t = m <= 3 ? 1 : m <= 6 ? 2 : m <= 9 ? 3 : 4;
  return `${d.getFullYear()}-T${t}`;
}

export function getTrimestrePrecedent(): string {
  const d = new Date();
  let y = d.getFullYear();
  let m = d.getMonth() + 1;
  let t = m <= 3 ? 1 : m <= 6 ? 2 : m <= 9 ? 3 : 4;
  t -= 1;
  if (t === 0) {
    t = 4;
    y -= 1;
  }
  return `${y}-T${t}`;
}

export interface LivrePubGagnant {
  livreId: string;
  titre: string;
  auteur: string;
  auteurId?: string;
  couverture?: string;
  vues_trimestre: number;
  badge: string;
  date_debut: Date;
  date_fin: Date;
  actif: boolean;
  automatique: boolean;
  type?: string;
  duree?: string;
}

export async function envoyerNotification(auteurId: string, message: string): Promise<void> {
  if (!auteurId || !message.trim()) return;
  try {
    await addDoc(collection(firestoreDb, 'notifications_auteurs'), {
      auteurId: auteurId.trim().slice(0, 128),
      message: message.trim().slice(0, 500),
      date: Timestamp.fromDate(new Date()),
      lu: false,
    });
  } catch (err) {
    try {
      handleFirestoreError(err, OperationType.CREATE, 'notifications_auteurs');
    } catch {
      // avoid breaking caller
    }
  }
}

// ========== 1. COMPTER 1 VUE QUAND QUELQU'UN LIT ==========
export async function compterVue(
  livreId: string,
  userId: string,
  estAuteurDuLivre: boolean,
  bookMeta?: { titre?: string; auteur?: string; auteurId?: string; couverture?: string }
): Promise<{ counted: boolean; vues_total?: number }> {
  if (!livreId || !userId || estAuteurDuLivre) {
    return { counted: false }; // L'auteur ne gonfle pas ses vues
  }
  const aujourdHui = new Date().toISOString().slice(0, 10);
  const trimestre = getTrimestreActuel();
  const safeUserKey = userId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 60);
  const safeLivreKey = livreId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 50);
  const vueId = `${safeLivreKey}_${safeUserKey}_${aujourdHui}`;

  let countedServer = false;
  let serverViews: number | undefined;
  try {
    const res = await fetch(`/api/bibliotheque/books/${encodeURIComponent(livreId)}/view`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId,
        estAuteurDuLivre,
        trimestre,
        date: aujourdHui,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { counted?: boolean; vues_total?: number };
      countedServer = Boolean(data.counted);
      if (typeof data.vues_total === 'number') serverViews = data.vues_total;
    }
  } catch {
    // continue to Firestore best-effort
  }

  // Enregistrement Firestore si connecté Firebase
  try {
    const vueRef = doc(firestoreDb, 'livres_vues', vueId);
    const dejaVu = await getDoc(vueRef);
    if (!dejaVu.exists()) {
      await setDoc(vueRef, {
        livreId,
        userId,
        date: aujourdHui,
        trimestre,
      });
      await updateDoc(doc(firestoreDb, 'livres', livreId), {
        vues_total: increment(1),
      }).catch(() => {});
      const statId = `${safeLivreKey}_${trimestre}`;
      await setDoc(
        doc(firestoreDb, 'livres_vues_stats', statId),
        {
          livreId,
          trimestre,
          titre: bookMeta?.titre || '',
          auteur: bookMeta?.auteur || '',
          auteurId: bookMeta?.auteurId || '',
          couverture: bookMeta?.couverture || '',
          nombre_vues: increment(1),
        },
        { merge: true }
      ).catch(() => {});
      return { counted: true, vues_total: serverViews };
    }
  } catch {
    // non-blocking if not signed in to Firebase Auth
  }

  return { counted: countedServer, vues_total: serverViews };
}

// ========== 3. PUBLICATION AUTOMATIQUE - PANNEAU + TV - 7 JOURS ==========
export async function publierGagnantTrimestre(
  trimestreOverride?: string
): Promise<{ ok: boolean; message: string; winner?: LivrePubGagnant }> {
  const trimestreFini = trimestreOverride || getTrimestrePrecedent();
  try {
    const topQuery = query(
      collection(firestoreDb, 'livres_vues_stats'),
      where('trimestre', '==', trimestreFini),
      orderBy('nombre_vues', 'desc'),
      limit(1)
    );
    const top = await getDocs(topQuery);
    if (top.empty) {
      return { ok: false, message: `Aucune statistique de lecture trouvée pour ${trimestreFini}.` };
    }
    const g = top.docs[0].data() || {};
    const dateDebut = new Date();
    const dateFin = new Date();
    dateFin.setDate(dateFin.getDate() + 7); // 7 JOURS

    const pub = {
      livreId: String(g.livreId || ''),
      titre: String(g.titre || 'Livre NAYOpro'),
      auteur: String(g.auteur || 'Auteur NAYOpro'),
      auteurId: String(g.auteurId || ''),
      couverture: String(g.couverture || ''),
      vues_trimestre: Number(g.nombre_vues) || 0,
      badge: 'Livre le plus lu du trimestre',
      date_debut: Timestamp.fromDate(dateDebut),
      date_fin: Timestamp.fromDate(dateFin),
      actif: true,
      automatique: true,
    };

    // 1. Panneau Publicitaire (doc dédié 'actuel', ne touche aucune vidéo existante)
    await setDoc(doc(firestoreDb, 'panneau_publicitaire', 'actuel'), pub);
    // 2. NAYOpro TV - EN MÊME TEMPS
    await setDoc(doc(firestoreDb, 'nayo_tv_pubs', 'actuel'), {
      ...pub,
      type: 'pub_livre_gagnant',
      duree: '7 jours',
    });
    // 3. Notification auteur
    if (pub.auteurId) {
      await envoyerNotification(
        pub.auteurId,
        'Félicitations ! Ton livre est sur Panneau + NAYOpro TV pendant 7 jours !'
      );
    }

    return {
      ok: true,
      message: `Gagnant ${trimestreFini} publié sur Panneau + NAYOpro TV pour 7 jours : « ${pub.titre} ».`,
      winner: { ...pub, date_debut: dateDebut, date_fin: dateFin },
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'panneau_publicitaire/actuel');
    throw err;
  }
}

// ========== 4. EXPIRATION AUTOMATIQUE APRÈS 7 JOURS ==========
export async function verifierExpiration(): Promise<{ expired: boolean; message: string }> {
  const now = new Date();
  let expiredAny = false;
  try {
    const pRef = doc(firestoreDb, 'panneau_publicitaire', 'actuel');
    const pSnap = await getDoc(pRef);
    if (pSnap.exists()) {
      const data = pSnap.data() || {};
      const dateFin = data.date_fin?.toDate ? data.date_fin.toDate() : new Date(data.date_fin || 0);
      if (data.actif !== false && dateFin < now) {
        await updateDoc(pRef, { actif: false });
        expiredAny = true;
      }
    }

    const tvRef = doc(firestoreDb, 'nayo_tv_pubs', 'actuel');
    const tvSnap = await getDoc(tvRef);
    if (tvSnap.exists()) {
      const data = tvSnap.data() || {};
      const dateFin = data.date_fin?.toDate ? data.date_fin.toDate() : new Date(data.date_fin || 0);
      if (data.actif !== false && dateFin < now) {
        await updateDoc(tvRef, { actif: false });
        if (data.auteurId) {
          await envoyerNotification(
            String(data.auteurId),
            'Ta semaine Panneau + NAYOpro TV est terminée.'
          );
        }
        expiredAny = true;
      }
    }
  } catch {
    // non-blocking
  }
  return {
    expired: expiredAny,
    message: expiredAny
      ? 'Publication expirée désactivée sur Panneau + NAYOpro TV.'
      : 'Aucune publication expirée à désactiver.',
  };
}
