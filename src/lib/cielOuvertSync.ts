import { doc, onSnapshot } from 'firebase/firestore';
import {
  computeCielOuvertMarketWindow,
  formatKinshasaClockTime,
  isCielOuvertClientOpen,
  normalizeCielOuvertSchedulePayload,
} from '../../shared/cielOuvertWindow.ts';
import type { CielOuvertMarketWindow, CielOuvertScheduleConfig } from '../types.ts';
import { firestoreDb } from './firebase.ts';

export const CIEL_OUVERT_EVENT = 'nayopro_ciel_ouvert_updated';

export interface CielOuvertRealtimePayload {
  schedule: CielOuvertScheduleConfig;
  marketWindow: CielOuvertMarketWindow;
  source: 'firestore' | 'event';
}

export function parseCielOuvertScheduleDoc(
  raw: Record<string, unknown> | undefined | null
): CielOuvertScheduleConfig | null {
  if (!raw || typeof raw.enabled !== 'boolean') return null;
  return normalizeCielOuvertSchedulePayload(raw);
}

export function broadcastCielOuvertSchedule(
  schedule: CielOuvertScheduleConfig,
  marketWindow?: CielOuvertMarketWindow
): void {
  if (typeof window === 'undefined') return;
  try {
    // Nettoyer tout ancien drapeau localStorage fantôme pour garantir Firestore comme source unique
    window.localStorage.removeItem('nayopro_ciel_ouvert_active');
  } catch {
    // ignore storage errors
  }
  const resolvedWindow = marketWindow || computeCielOuvertMarketWindow(schedule);
  window.dispatchEvent(
    new CustomEvent<CielOuvertRealtimePayload>(CIEL_OUVERT_EVENT, {
      detail: {
        schedule,
        marketWindow: resolvedWindow,
        source: 'event',
      },
    })
  );
}

export function subscribeCielOuvertOnline(
  onUpdate: (payload: CielOuvertRealtimePayload) => void
): () => void {
  const refDoc = doc(firestoreDb, 'parametres', 'ciel_ouvert');
  const unsubSnapshot = onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) return;
      const parsed = parseCielOuvertScheduleDoc(snap.data() as Record<string, unknown>);
      if (!parsed) return;
      onUpdate({
        schedule: parsed,
        marketWindow: computeCielOuvertMarketWindow(parsed),
        source: 'firestore',
      });
    },
    (err) => {
      // Lecture publique : on reste silencieux sur erreur réseau transitoire, sans jamais écraser l'état
      console.warn('Firestore parametres/ciel_ouvert listener notice:', err);
    }
  );

  const onLocalEvent = (ev: Event) => {
    const custom = ev as CustomEvent<Partial<CielOuvertRealtimePayload> | undefined>;
    const schedule = custom?.detail?.schedule;
    if (!schedule || typeof schedule.enabled !== 'boolean') return;
    const marketWindow = custom.detail?.marketWindow || computeCielOuvertMarketWindow(schedule);
    onUpdate({
      schedule,
      marketWindow,
      source: 'event',
    });
  };

  if (typeof window !== 'undefined') {
    window.addEventListener(CIEL_OUVERT_EVENT, onLocalEvent);
  }

  return () => {
    unsubSnapshot();
    if (typeof window !== 'undefined') {
      window.removeEventListener(CIEL_OUVERT_EVENT, onLocalEvent);
    }
  };
}

export { computeCielOuvertMarketWindow, formatKinshasaClockTime, isCielOuvertClientOpen };
