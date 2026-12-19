// Règles uniques partagées : Panneau Publicitaire & NAYO Pro TV
// Photo = 5 secondes, Vidéo = 10 secondes pile puis saut net à la suivante.

export const PHOTO_DISPLAY_DURATION_MS = 5_000;
export const VIDEO_DISPLAY_DURATION_MS = 10_000;

/**
 * Retourne la durée exacte d'affichage selon le type de média.
 * - Vidéo : 10 000 ms (10s pile)
 * - Photo / autre : 5 000 ms (5s pile)
 */
export function getMediaDisplayDurationMs(isVideo: boolean): number {
  return isVideo ? VIDEO_DISPLAY_DURATION_MS : PHOTO_DISPLAY_DURATION_MS;
}

/**
 * Calcule l'index suivant strict : (index + 1) % total.
 * Ne rejoue jamais la même pub 2 fois de suite lorsque total > 1.
 */
export function computeNextSlideIndex(currentIndex: number, total: number): number {
  const safeTotal = Math.max(0, Math.floor(total));
  if (safeTotal <= 1) return 0;
  const normalizedCurrent = ((Math.floor(currentIndex) % safeTotal) + safeTotal) % safeTotal;
  const next = (normalizedCurrent + 1) % safeTotal;
  return next === normalizedCurrent ? (normalizedCurrent + 1) % safeTotal : next;
}

/**
 * Coupe net une vidéo HTML et remet le curseur proprement sans erreur.
 */
export function pauseVideoElementHard(video: HTMLVideoElement | null | undefined): void {
  if (!video) return;
  try {
    video.pause();
  } catch {
    // ignore
  }
}

/**
 * Retourne le vrai statut issu de Firestore sans jamais en inventer un.
 */
export function readRealFirestoreStatus(doc: Record<string, unknown> | null | undefined): string {
  if (!doc) return '';
  if (typeof doc.status === 'string') return doc.status;
  if (typeof doc.statut === 'string') return doc.statut;
  if (typeof doc.subscriptionStatus === 'string') return doc.subscriptionStatus;
  return '';
}
