import type { BillboardAd } from '../types.ts';
import { recordPubViewOnline } from './firestoreSync.ts';
import { getVisitorDateKey } from './security.ts';

const DAILY_VIEWS_STORAGE_KEY = 'nayopro_pub_views_daily';
const memoryViewedIds = new Set<string>();
const inFlightViewIds = new Set<string>();

interface StoredDailyViews {
  date: string;
  ids: string[];
}

function readDailyViewedSet(): Set<string> {
  const today = getVisitorDateKey();
  const out = new Set<string>();
  for (const key of memoryViewedIds) {
    if (key.startsWith(`${today}:`)) {
      out.add(key.slice(today.length + 1));
    }
  }
  if (typeof window === 'undefined' || !window.localStorage) {
    return out;
  }
  try {
    const raw = window.localStorage.getItem(DAILY_VIEWS_STORAGE_KEY);
    if (!raw) return out;
    const parsed = JSON.parse(raw) as Partial<StoredDailyViews>;
    if (parsed.date !== today || !Array.isArray(parsed.ids)) {
      return out;
    }
    for (const id of parsed.ids) {
      if (typeof id === 'string' && id) {
        out.add(id);
        memoryViewedIds.add(`${today}:${id}`);
      }
    }
  } catch {
    // ignore storage errors
  }
  return out;
}

export function hasViewedAdToday(adId: string): boolean {
  const cleanId = (adId || '').trim();
  if (!cleanId) return true;
  if (inFlightViewIds.has(cleanId)) return true;
  const set = readDailyViewedSet();
  return set.has(cleanId);
}

export function markAdViewedToday(adId: string): void {
  const cleanId = (adId || '').trim();
  if (!cleanId) return;
  const today = getVisitorDateKey();
  memoryViewedIds.add(`${today}:${cleanId}`);
  const set = readDailyViewedSet();
  set.add(cleanId);
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      const payload: StoredDailyViews = {
        date: today,
        ids: Array.from(set).slice(-500),
      };
      window.localStorage.setItem(DAILY_VIEWS_STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota/private mode errors
    }
  }
}

export async function tryRecordAdViewAfter3s(adId: string): Promise<boolean> {
  const cleanId = (adId || '').trim();
  if (!cleanId || hasViewedAdToday(cleanId)) {
    return false;
  }
  inFlightViewIds.add(cleanId);
  markAdViewedToday(cleanId);
  try {
    const res = await recordPubViewOnline(cleanId);
    return res.viewsCount > 0;
  } catch {
    return false;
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
  if (ad.videoUrl || ad.videoDataUrl || ad.mediaType === 'VIDEO') return true;
  if (Array.isArray(ad.mediaItems) && ad.mediaItems.some((m) => m.type === 'VIDEO')) return true;
  const top = String(ad.mediaUrl || '').trim();
  return /\.(mp4|webm|mov)(\?|$)/i.test(top);
}
