import type { BillboardAd } from '../types.ts';
import { recordPubViewOnline } from './firestoreSync.ts';

const RECENT_VIEW_BURST_MS = 2000;
const recentViewTimestamps = new Map<string, number>();
const inFlightViewIds = new Set<string>();

export function hasViewedAdToday(adId: string): boolean {
  const cleanId = (adId || '').trim();
  if (!cleanId) return true;
  if (inFlightViewIds.has(cleanId)) return true;
  const lastTs = recentViewTimestamps.get(cleanId) || 0;
  return Date.now() - lastTs < RECENT_VIEW_BURST_MS;
}

export function markAdViewedToday(adId: string): void {
  const cleanId = (adId || '').trim();
  if (!cleanId) return;
  recentViewTimestamps.set(cleanId, Date.now());
}

export async function tryRecordAdViewAfter3s(
  adId: string,
  adSnapshot?: Partial<BillboardAd> | null
): Promise<{ recorded: boolean; nextViews?: number }> {
  const cleanId = (adId || '').trim();
  if (!cleanId || hasViewedAdToday(cleanId)) {
    return { recorded: false };
  }
  inFlightViewIds.add(cleanId);
  try {
    const res = await recordPubViewOnline(adSnapshot ? { ...adSnapshot, adId: cleanId } : cleanId);
    if (res.viewsCount > 0) {
      markAdViewedToday(cleanId);
      return { recorded: true, nextViews: res.nextViews };
    }
    return { recorded: false };
  } catch {
    return { recorded: false };
  } finally {
    inFlightViewIds.delete(cleanId);
  }
}

export function getAdExactViews(ad?: Partial<BillboardAd> | null): number {
  if (!ad) return 0;
  return Math.max(Number(ad.vues || 0), Number(ad.vues_totales || 0)) || 0;
}

export function getAdExactVoirClicks(ad?: Partial<BillboardAd> | null): number {
  if (!ad) return 0;
  return Math.max(Number(ad.clics_voir || 0), Number(ad.actions_click || 0)) || 0;
}

export function getAdExactWhatsappClicks(ad?: Partial<BillboardAd> | null): number {
  if (!ad) return 0;
  return Math.max(Number(ad.clics_whatsapp || 0), Number(ad.actions_whatsapp || 0)) || 0;
}

export function isVideoBillboardAd(ad?: Partial<BillboardAd> | null): boolean {
  if (!ad) return false;
  if (ad.videoUrl && !/\.(png|jpe?g|webp|svg)(\?|$)/i.test(ad.videoUrl)) return true;
  if (ad.videoDataUrl && (ad.videoDataUrl.startsWith('data:video/') || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(ad.videoDataUrl))) return true;
  if (Array.isArray(ad.mediaItems) && ad.mediaItems.some((m) => m.type === 'VIDEO' && (!m.mediaUrl || !/\.(png|jpe?g|webp|svg)(\?|$)/i.test(m.mediaUrl)))) return true;
  const top = String(ad.mediaUrl || '').trim();
  return /\.(mp4|webm|mov|m4v)(\?|$)/i.test(top) || top.startsWith('data:video/');
}
