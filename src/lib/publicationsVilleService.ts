import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  firebaseAuth,
  firestoreDb,
  handleFirestoreError,
  isFirebaseAdminSignedIn,
  OperationType,
  waitForFirebaseAuthReady,
} from './firebase.ts';

// PUBLICATIONS PAYANTES PAR VILLE - Clients / Prestataires / Vendeurs / Entreprises
export const MOTS_INTERDITS = [
  'sex',
  'sexe',
  'porno',
  'violence',
  'menace',
  'harcèlement',
  'arnaque',
  'tuer',
  'drogue',
] as const;

export const UNITES_DUREE = ['heures', 'jours', 'semaines', 'mois'] as const;
export type UniteDuree = (typeof UNITES_DUREE)[number];

export const PORTEES_ELARGISSEMENT = ['provincial', 'national', 'international'] as const;
export type PorteeElargissement = (typeof PORTEES_ELARGISSEMENT)[number];

export const VIDEO_MAX_SECONDES = 120;
export const VIDEO_MAX_OCTETS = 50 * 1024 * 1024;
export const PUB_TITRE_MAX = 160;
export const PUB_TEXTE_MAX = 2000;
export const PUB_VILLE_MAX = 100;
export const PUB_MEDIA_URL_MAX = 500;
export const PUB_TYPE_COMPTE_MAX = 60;
export const DEMANDE_MESSAGE_MAX = 1500;

export type StatutPublicationVille = 'en_attente_paiement' | 'publiee' | 'refusee' | 'expiree';
export type StatutDemandeElargissement = 'en_attente' | 'traitee' | 'refusee';

export interface VideoMeta {
  dureeSecondes?: number;
  tailleOctets?: number;
  nom?: string;
  url?: string;
}

export interface SoumissionPublicationVilleInput {
  userId: string;
  typeCompte?: string;
  titre: string;
  texte: string;
  ville: string;
  duree: number;
  unite: UniteDuree | string;
  video?: VideoMeta | null;
  photo?: string | null;
  affiche?: string | null;
}

export interface PublicationVilleDoc {
  id: string;
  userId: string;
  typeCompte: string;
  titre: string;
  texte: string;
  ville: string;
  duree: number;
  unite: UniteDuree;
  photoUrl?: string;
  afficheUrl?: string;
  videoUrl?: string;
  videoDureeSecondes?: number;
  videoTailleOctets?: number;
  videoNom?: string;
  statut: StatutPublicationVille;
  visible: boolean;
  portee: 'ville';
  date_soumission?: Timestamp | Date | null;
  date_debut?: Timestamp | Date | null;
  date_fin?: Timestamp | Date | null;
  raison_refus?: string;
}

export interface DemandeElargissementDoc {
  id: string;
  userId: string;
  villeActuelle: string;
  porteeDemandee: PorteeElargissement;
  message: string;
  statut: StatutDemandeElargissement;
  prixFixeNote?: string;
  date_demande?: Timestamp | Date | null;
  date_traitement?: Timestamp | Date | null;
}

export interface SoumissionResult {
  ok: boolean;
  message: string;
  id?: string;
}

const normalizeForModeration = (value: string): string =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

const NORMALIZED_MOTS_INTERDITS = MOTS_INTERDITS.map(normalizeForModeration);

export function contenuInterdit(texte?: string | null): boolean {
  if (!texte) return false;
  const t = normalizeForModeration(texte);
  return NORMALIZED_MOTS_INTERDITS.some((mot) => t.includes(mot));
}

export function timestampToDate(val: unknown): Date | null {
  if (!val) return null;
  if (val instanceof Date) return Number.isNaN(val.getTime()) ? null : val;
  if (val instanceof Timestamp) return val.toDate();
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    const d = (val as { toDate: () => Date }).toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  if (typeof val === 'string' || typeof val === 'number') {
    const d = new Date(val);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

function calculerDateFin(debut: Date, duree: number, unite: UniteDuree): Date {
  const fin = new Date(debut.getTime());
  const safeDuree = Math.max(1, Math.min(365, Math.floor(Number(duree) || 1)));
  if (unite === 'heures') fin.setHours(fin.getHours() + safeDuree);
  else if (unite === 'jours') fin.setDate(fin.getDate() + safeDuree);
  else if (unite === 'semaines') fin.setDate(fin.getDate() + safeDuree * 7);
  else fin.setMonth(fin.getMonth() + safeDuree);
  return fin;
}

function mapPubDoc(id: string, raw: Record<string, unknown>): PublicationVilleDoc {
  return {
    id,
    userId: String(raw.userId || ''),
    typeCompte: String(raw.typeCompte || 'Client'),
    titre: String(raw.titre || ''),
    texte: String(raw.texte || ''),
    ville: String(raw.ville || ''),
    duree: Number(raw.duree) || 1,
    unite: (UNITES_DUREE.includes(raw.unite as UniteDuree) ? raw.unite : 'jours') as UniteDuree,
    photoUrl: raw.photoUrl ? String(raw.photoUrl) : undefined,
    afficheUrl: raw.afficheUrl ? String(raw.afficheUrl) : undefined,
    videoUrl: raw.videoUrl ? String(raw.videoUrl) : undefined,
    videoDureeSecondes: typeof raw.videoDureeSecondes === 'number' ? raw.videoDureeSecondes : undefined,
    videoTailleOctets: typeof raw.videoTailleOctets === 'number' ? raw.videoTailleOctets : undefined,
    videoNom: raw.videoNom ? String(raw.videoNom) : undefined,
    statut: (['en_attente_paiement', 'publiee', 'refusee', 'expiree'].includes(String(raw.statut))
      ? String(raw.statut)
      : 'en_attente_paiement') as StatutPublicationVille,
    visible: raw.visible === true,
    portee: 'ville',
    date_soumission: (raw.date_soumission as Timestamp) || null,
    date_debut: (raw.date_debut as Timestamp) || null,
    date_fin: (raw.date_fin as Timestamp) || null,
    raison_refus: raw.raison_refus ? String(raw.raison_refus) : undefined,
  };
}

function mapDemandeDoc(id: string, raw: Record<string, unknown>): DemandeElargissementDoc {
  return {
    id,
    userId: String(raw.userId || ''),
    villeActuelle: String(raw.villeActuelle || ''),
    porteeDemandee: (PORTEES_ELARGISSEMENT.includes(raw.porteeDemandee as PorteeElargissement)
      ? raw.porteeDemandee
      : 'provincial') as PorteeElargissement,
    message: String(raw.message || ''),
    statut: (['en_attente', 'traitee', 'refusee'].includes(String(raw.statut))
      ? String(raw.statut)
      : 'en_attente') as StatutDemandeElargissement,
    prixFixeNote: raw.prixFixeNote ? String(raw.prixFixeNote) : undefined,
    date_demande: (raw.date_demande as Timestamp) || null,
    date_traitement: (raw.date_traitement as Timestamp) || null,
  };
}

async function requireAdminUid(): Promise<string> {
  const user = await waitForFirebaseAuthReady();
  const uid = user?.uid || firebaseAuth.currentUser?.uid;
  if (!uid || !isFirebaseAdminSignedIn(user)) {
    throw new Error('Accès réservé à l’Administrateur NAYOpro.');
  }
  return uid;
}

export async function soumettrePublicationVille(
  data: SoumissionPublicationVilleInput
): Promise<SoumissionResult> {
  const titre = (data.titre || '').trim();
  const texte = (data.texte || '').trim();
  const ville = (data.ville || '').trim();
  const unite = String(data.unite || '').trim();
  const dureeNum = Math.floor(Number(data.duree));

  // 1. CONTRÔLE AUTOMATIQUE
  if (data.video && typeof data.video.dureeSecondes === 'number' && data.video.dureeSecondes > VIDEO_MAX_SECONDES) {
    return { ok: false, message: 'Refusé : Vidéo max 2 minutes (120 secondes).' };
  }
  if (data.video && typeof data.video.tailleOctets === 'number' && data.video.tailleOctets > VIDEO_MAX_OCTETS) {
    return { ok: false, message: 'Refusé : Vidéo trop lourde, max 50 Mo.' };
  }
  if (contenuInterdit(titre) || contenuInterdit(texte)) {
    return { ok: false, message: 'Accès refusé : Contenu non conforme à NAYOpro.' };
  }
  if (!ville) {
    return { ok: false, message: 'Choisis ta ville.' };
  }
  if (!UNITES_DUREE.includes(unite as UniteDuree)) {
    return { ok: false, message: 'Choisis la durée : heures / jours / semaines / mois.' };
  }
  if (!titre) {
    return { ok: false, message: 'Ajoute un titre pour ta publication.' };
  }
  if (!Number.isFinite(dureeNum) || dureeNum < 1 || dureeNum > 365) {
    return { ok: false, message: 'Indique une durée valide entre 1 et 365.' };
  }

  const user = await waitForFirebaseAuthReady();
  const uid = user?.uid || firebaseAuth.currentUser?.uid;
  if (!uid || uid !== data.userId) {
    return { ok: false, message: 'Connecte-toi avec ton compte pour soumettre une publication.' };
  }

  // 2. BLOQUÉE au début, en attente de paiement
  const payload: Record<string, unknown> = {
    userId: uid,
    typeCompte: (data.typeCompte || 'Client').trim().slice(0, PUB_TYPE_COMPTE_MAX),
    titre: titre.slice(0, PUB_TITRE_MAX),
    texte: texte.slice(0, PUB_TEXTE_MAX),
    ville: ville.slice(0, PUB_VILLE_MAX),
    duree: dureeNum,
    unite: unite as UniteDuree,
    statut: 'en_attente_paiement',
    visible: false,
    portee: 'ville',
    date_soumission: Timestamp.now(),
  };

  const photoUrl = (data.photo || '').trim().slice(0, PUB_MEDIA_URL_MAX);
  const afficheUrl = (data.affiche || '').trim().slice(0, PUB_MEDIA_URL_MAX);
  const videoUrl = (data.video?.url || '').trim().slice(0, PUB_MEDIA_URL_MAX);

  if (photoUrl) payload.photoUrl = photoUrl;
  if (afficheUrl) payload.afficheUrl = afficheUrl;
  if (videoUrl) payload.videoUrl = videoUrl;
  if (data.video?.nom) payload.videoNom = data.video.nom.trim().slice(0, 160);
  if (typeof data.video?.dureeSecondes === 'number' && data.video.dureeSecondes >= 0) {
    payload.videoDureeSecondes = Math.round(data.video.dureeSecondes);
  }
  if (typeof data.video?.tailleOctets === 'number' && data.video.tailleOctets >= 0) {
    payload.videoTailleOctets = Math.round(data.video.tailleOctets);
  }

  try {
    const ref = await addDoc(collection(firestoreDb, 'publications_ville'), payload);
    return {
      ok: true,
      id: ref.id,
      message: 'En attente de paiement. Après paiement, le système valide et publie dans ta ville.',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'publications_ville');
    return { ok: false, message: 'Impossible d’enregistrer la soumission pour le moment.' };
  }
}

export async function validerPublicationVille(pubId: string): Promise<SoumissionResult> {
  await requireAdminUid();
  const ref = doc(firestoreDb, 'publications_ville', pubId);
  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      return { ok: false, message: 'Publication introuvable.' };
    }
    const raw = snap.data() as Record<string, unknown>;
    const titre = String(raw.titre || '');
    const texte = String(raw.texte || '');

    if (contenuInterdit(titre) || contenuInterdit(texte)) {
      await updateDoc(ref, {
        statut: 'refusee',
        visible: false,
        raison_refus: 'Contenu non conforme détecté lors de la validation.',
      });
      return { ok: false, message: 'Refusée automatiquement : contenu non conforme à NAYOpro.' };
    }

    const unite = (UNITES_DUREE.includes(raw.unite as UniteDuree) ? raw.unite : 'jours') as UniteDuree;
    const duree = Math.max(1, Math.min(365, Math.floor(Number(raw.duree) || 1)));
    const now = new Date();
    const fin = calculerDateFin(now, duree, unite);

    await updateDoc(ref, {
      statut: 'publiee',
      visible: true,
      date_debut: Timestamp.fromDate(now),
      date_fin: Timestamp.fromDate(fin),
      raison_refus: '',
    });

    return {
      ok: true,
      id: pubId,
      message: `Publication validée et diffusée dans ${String(raw.ville || 'la ville')} jusqu’au ${fin.toLocaleString('fr-FR')}.`,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `publications_ville/${pubId}`);
    return { ok: false, message: 'Erreur lors de la validation.' };
  }
}

export async function refuserPublicationVille(pubId: string, raison = ''): Promise<SoumissionResult> {
  await requireAdminUid();
  try {
    await updateDoc(doc(firestoreDb, 'publications_ville', pubId), {
      statut: 'refusee',
      visible: false,
      raison_refus: raison.trim().slice(0, 300) || 'Refusée par la modération NAYOpro.',
    });
    return { ok: true, id: pubId, message: 'Publication refusée et masquée.' };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `publications_ville/${pubId}`);
    return { ok: false, message: 'Erreur lors du refus.' };
  }
}

export async function demanderElargissement(params: {
  userId: string;
  villeActuelle: string;
  porteeDemandee: PorteeElargissement;
  message: string;
}): Promise<SoumissionResult> {
  const villeActuelle = (params.villeActuelle || '').trim().slice(0, PUB_VILLE_MAX);
  const message = (params.message || '').trim().slice(0, DEMANDE_MESSAGE_MAX);

  if (!villeActuelle) {
    return { ok: false, message: 'Indique ta ville actuelle.' };
  }
  if (!PORTEES_ELARGISSEMENT.includes(params.porteeDemandee)) {
    return { ok: false, message: 'Choisis une portée : Provincial, National ou International.' };
  }
  if (!message) {
    return { ok: false, message: 'Décris brièvement ta demande d’élargissement.' };
  }
  if (contenuInterdit(message)) {
    return { ok: false, message: 'Accès refusé : Contenu non conforme à NAYOpro.' };
  }

  const user = await waitForFirebaseAuthReady();
  const uid = user?.uid || firebaseAuth.currentUser?.uid;
  if (!uid || uid !== params.userId) {
    return { ok: false, message: 'Connecte-toi avec ton compte pour contacter NAYOpro.' };
  }

  try {
    const ref = await addDoc(collection(firestoreDb, 'demandes_elargissement'), {
      userId: uid,
      villeActuelle,
      porteeDemandee: params.porteeDemandee,
      message,
      statut: 'en_attente',
      date_demande: Timestamp.now(),
    });
    return {
      ok: true,
      id: ref.id,
      message: 'Demande envoyée à NAYOpro. L’Admin te répondra avec le tarif adapté et la validation manuelle.',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, 'demandes_elargissement');
    return { ok: false, message: 'Impossible d’envoyer la demande pour le moment.' };
  }
}

export async function fetchPublicationsVillePubliquesSafe(
  villeFiltre?: string,
  max = 40
): Promise<{ items: PublicationVilleDoc[]; ok: boolean; error?: string }> {
  try {
    const baseQuery = query(
      collection(firestoreDb, 'publications_ville'),
      where('statut', '==', 'publiee'),
      where('visible', '==', true),
      limit(max)
    );
    const snap = await getDocs(baseQuery);
    const nowMs = Date.now();
    const targetVille = normalizeForModeration((villeFiltre || '').trim());

    const items = snap.docs
      .map((d) => mapPubDoc(d.id, d.data() as Record<string, unknown>))
      .filter((pub) => {
        const finDate = timestampToDate(pub.date_fin);
        if (finDate && finDate.getTime() <= nowMs) return false;
        if (!targetVille) return true;
        return normalizeForModeration(pub.ville).includes(targetVille);
      })
      .sort((a, b) => {
        const da = timestampToDate(a.date_debut)?.getTime() || 0;
        const db = timestampToDate(b.date_debut)?.getTime() || 0;
        return db - da;
      });
    return { items, ok: true };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : String(err || 'Erreur Firestore publications_ville');
    try {
      handleFirestoreError(err, OperationType.LIST, 'publications_ville');
    } catch {
      // handled cleanly via return value
    }
    return { items: [], ok: false, error: errMsg };
  }
}

export async function fetchPublicationsVillePubliques(
  villeFiltre?: string,
  max = 40
): Promise<PublicationVilleDoc[]> {
  const res = await fetchPublicationsVillePubliquesSafe(villeFiltre, max);
  return res.items;
}

export async function fetchMesPublicationsVille(userId: string, max = 30): Promise<PublicationVilleDoc[]> {
  if (!userId) return [];
  try {
    const q = query(
      collection(firestoreDb, 'publications_ville'),
      where('userId', '==', userId),
      limit(max)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapPubDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => {
        const da = timestampToDate(a.date_soumission)?.getTime() || 0;
        const db = timestampToDate(b.date_soumission)?.getTime() || 0;
        return db - da;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'publications_ville');
    return [];
  }
}

export async function fetchToutesPublicationsVilleAdmin(max = 80): Promise<PublicationVilleDoc[]> {
  await requireAdminUid();
  try {
    const q = query(collection(firestoreDb, 'publications_ville'), limit(max));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapPubDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => {
        const da = timestampToDate(a.date_soumission)?.getTime() || 0;
        const db = timestampToDate(b.date_soumission)?.getTime() || 0;
        return db - da;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'publications_ville');
    return [];
  }
}

export async function fetchDemandesElargissementAdmin(max = 60): Promise<DemandeElargissementDoc[]> {
  await requireAdminUid();
  try {
    const q = query(collection(firestoreDb, 'demandes_elargissement'), limit(max));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapDemandeDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => {
        const da = timestampToDate(a.date_demande)?.getTime() || 0;
        const db = timestampToDate(b.date_demande)?.getTime() || 0;
        return db - da;
      });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'demandes_elargissement');
    return [];
  }
}

export async function traiterDemandeElargissementAdmin(
  demandeId: string,
  statut: 'traitee' | 'refusee',
  prixFixeNote = ''
): Promise<SoumissionResult> {
  await requireAdminUid();
  try {
    await updateDoc(doc(firestoreDb, 'demandes_elargissement', demandeId), {
      statut,
      prixFixeNote: prixFixeNote.trim().slice(0, 300),
      date_traitement: Timestamp.now(),
    });
    return {
      ok: true,
      id: demandeId,
      message: statut === 'traitee' ? 'Demande marquée traitée.' : 'Demande refusée.',
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `demandes_elargissement/${demandeId}`);
    return { ok: false, message: 'Erreur lors de la mise à jour de la demande.' };
  }
}
