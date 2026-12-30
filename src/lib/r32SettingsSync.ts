import { doc, onSnapshot } from 'firebase/firestore';
import { firestoreDb } from './firebase.ts';
import {
  R32_PARAMETRES_COLLECTION,
  buildDefaultR32AssistantConfig,
  buildDefaultR32BandeAnnoncesConfig,
  buildDefaultR32GlobalMessageConfig,
  buildDefaultR32InscriptionsConfig,
  buildDefaultR32MaintenanceStandbyConfig,
  buildDefaultR32PanneauEtatConfig,
  buildDefaultR32PartenairesConfig,
  buildDefaultR32PricingRatesConfig,
  buildDefaultR32SloganConfig,
  buildDefaultR32TauxConfig,
  formatKinshasaClockOnly,
  normalizeR32AssistantConfig,
  normalizeR32BandeAnnoncesConfig,
  normalizeR32GlobalMessageConfig,
  normalizeR32InscriptionsConfig,
  normalizeR32MaintenanceStandbyConfig,
  normalizeR32PanneauEtatConfig,
  normalizeR32PartenairesConfig,
  normalizeR32PricingRatesConfig,
  normalizeR32SloganConfig,
  normalizeR32TauxConfig,
  type R32AssistantConfig,
  type R32BandeAnnoncesConfig,
  type R32GlobalMessageConfig,
  type R32InscriptionsConfig,
  type R32MaintenanceStandbyConfig,
  type R32PanneauEtatConfig,
  type R32PartenairesConfig,
  type R32PricingRatesConfig,
  type R32SloganConfig,
  type R32TauxConfig,
} from '../../shared/r32Settings.ts';

export function formatR32SuccessMessage(
  label: string,
  res?: { firestoreConfirmed?: boolean; kinshasaTime?: string }
): string {
  if (!res || res.firestoreConfirmed !== true) {
    throw new Error(`${label} : enregistrement Firestore non confirmé.`);
  }
  const timeLabel = res.kinshasaTime || formatKinshasaClockOnly();
  return `${label} — Enregistré pour tout le monde - ${timeLabel}`;
}

function hydrateSloganCacheFromFirestore(slogan: string): void {
  if (typeof window === 'undefined') return;
  try {
    const prev = localStorage.getItem('nayopro_custom_slogan');
    if (prev === slogan) return;
    localStorage.setItem('nayopro_custom_slogan', slogan);
  } catch {
    return;
  }
  window.dispatchEvent(new CustomEvent('nayopro_slogan_updated', { detail: slogan }));
}

function hydrateTvCacheFromFirestore(maint: R32MaintenanceStandbyConfig): void {
  if (typeof window === 'undefined') return;
  const tvPayload = {
    headline: maint.tvConfig.headline,
    tickerText: maint.tvConfig.tickerText,
    standbySeconds: maint.temps_veille_secondes,
    autoPlayVideos: maint.tvConfig.autoPlayVideos,
    showSubscriptionsBar: maint.tvConfig.showSubscriptionsBar,
    updatedAt: maint.updatedAt || '',
  };
  const serialized = JSON.stringify(tvPayload);
  try {
    const prev = localStorage.getItem('nayopro_tv_admin_config');
    if (prev === serialized) return;
    localStorage.setItem('nayopro_tv_admin_config', serialized);
  } catch {
    return;
  }
  window.dispatchEvent(new CustomEvent('nayopro_tv_config_updated', { detail: tvPayload }));
}

export function subscribeR32SloganOnline(
  onUpdate: (cfg: R32SloganConfig) => void
): () => void {
  const refDoc = doc(firestoreDb, R32_PARAMETRES_COLLECTION, 'slogan_defilant');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) return;
      const cfg = normalizeR32SloganConfig(snap.data() as Record<string, unknown>, buildDefaultR32SloganConfig());
      hydrateSloganCacheFromFirestore(cfg.slogan);
      onUpdate(cfg);
    },
    (err) => {
      console.warn('Firestore slogan_defilant listener notice:', err);
    }
  );
}

export function subscribeR32MaintenanceStandbyOnline(
  onUpdate: (cfg: R32MaintenanceStandbyConfig) => void
): () => void {
  const refDoc = doc(firestoreDb, R32_PARAMETRES_COLLECTION, 'maintenance_standby');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) return;
      const cfg = normalizeR32MaintenanceStandbyConfig(
        snap.data() as Record<string, unknown>,
        buildDefaultR32MaintenanceStandbyConfig()
      );
      hydrateTvCacheFromFirestore(cfg);
      onUpdate(cfg);
    },
    (err) => {
      console.warn('Firestore maintenance_standby listener notice:', err);
    }
  );
}

export function subscribeR32PanneauEtatOnline(
  onUpdate: (cfg: R32PanneauEtatConfig) => void
): () => void {
  const refDoc = doc(firestoreDb, R32_PARAMETRES_COLLECTION, 'panneau_etat');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) return;
      onUpdate(normalizeR32PanneauEtatConfig(snap.data() as Record<string, unknown>, buildDefaultR32PanneauEtatConfig()));
    },
    (err) => {
      console.warn('Firestore panneau_etat listener notice:', err);
    }
  );
}

export function subscribeR32PartenairesConfigOnline(
  onUpdate: (cfg: R32PartenairesConfig) => void
): () => void {
  const refDoc = doc(firestoreDb, R32_PARAMETRES_COLLECTION, 'partenaires_config');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) return;
      onUpdate(
        normalizeR32PartenairesConfig(snap.data() as Record<string, unknown>, buildDefaultR32PartenairesConfig())
      );
    },
    (err) => {
      console.warn('Firestore partenaires_config listener notice:', err);
    }
  );
}

export function subscribeR32InscriptionsConfigOnline(
  onUpdate: (cfg: R32InscriptionsConfig) => void
): () => void {
  const refDoc = doc(firestoreDb, R32_PARAMETRES_COLLECTION, 'inscriptions_config');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) return;
      onUpdate(
        normalizeR32InscriptionsConfig(snap.data() as Record<string, unknown>, buildDefaultR32InscriptionsConfig())
      );
    },
    (err) => {
      console.warn('Firestore inscriptions_config listener notice:', err);
    }
  );
}

export function subscribeR32AssistantConfigOnline(
  onUpdate: (cfg: R32AssistantConfig) => void
): () => void {
  const refDoc = doc(firestoreDb, R32_PARAMETRES_COLLECTION, 'assistant_config');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) return;
      onUpdate(normalizeR32AssistantConfig(snap.data() as Record<string, unknown>, buildDefaultR32AssistantConfig()));
    },
    (err) => {
      console.warn('Firestore assistant_config listener notice:', err);
    }
  );
}

export function subscribeR32BandeAnnoncesOnline(
  onUpdate: (cfg: R32BandeAnnoncesConfig) => void
): () => void {
  const refDoc = doc(firestoreDb, R32_PARAMETRES_COLLECTION, 'bande_annonces');
  return onSnapshot(
    refDoc,
    (snap) => {
      if (!snap.exists()) return;
      onUpdate(
        normalizeR32BandeAnnoncesConfig(snap.data() as Record<string, unknown>, buildDefaultR32BandeAnnoncesConfig())
      );
    },
    (err) => {
      console.warn('Firestore bande_annonces listener notice:', err);
    }
  );
}

export function subscribeR32AllLiveOnline(callbacks: {
  onTaux?: (cfg: R32TauxConfig) => void;
  onPricingRates?: (cfg: R32PricingRatesConfig) => void;
  onGlobalMessage?: (cfg: R32GlobalMessageConfig) => void;
  onBandeAnnonces?: (cfg: R32BandeAnnoncesConfig) => void;
  onSlogan?: (cfg: R32SloganConfig) => void;
  onMaintenanceStandby?: (cfg: R32MaintenanceStandbyConfig) => void;
  onPanneauEtat?: (cfg: R32PanneauEtatConfig) => void;
  onPartenairesConfig?: (cfg: R32PartenairesConfig) => void;
  onInscriptionsConfig?: (cfg: R32InscriptionsConfig) => void;
  onAssistantConfig?: (cfg: R32AssistantConfig) => void;
}): () => void {
  const unsubs: Array<() => void> = [];
  if (callbacks.onTaux) {
    unsubs.push(
      onSnapshot(
        doc(firestoreDb, R32_PARAMETRES_COLLECTION, 'taux'),
        (snap) => {
          if (!snap.exists()) return;
          callbacks.onTaux!(normalizeR32TauxConfig(snap.data() as Record<string, unknown>, buildDefaultR32TauxConfig()));
        },
        () => {}
      )
    );
  }
  if (callbacks.onPricingRates) {
    unsubs.push(
      onSnapshot(
        doc(firestoreDb, R32_PARAMETRES_COLLECTION, 'pricing_rates'),
        (snap) => {
          if (!snap.exists()) return;
          callbacks.onPricingRates!(
            normalizeR32PricingRatesConfig(snap.data() as Record<string, unknown>, buildDefaultR32PricingRatesConfig())
          );
        },
        () => {}
      )
    );
  }
  if (callbacks.onGlobalMessage) {
    unsubs.push(
      onSnapshot(
        doc(firestoreDb, R32_PARAMETRES_COLLECTION, 'global_message'),
        (snap) => {
          if (!snap.exists()) return;
          callbacks.onGlobalMessage!(
            normalizeR32GlobalMessageConfig(snap.data() as Record<string, unknown>, buildDefaultR32GlobalMessageConfig())
          );
        },
        () => {}
      )
    );
  }
  if (callbacks.onBandeAnnonces) unsubs.push(subscribeR32BandeAnnoncesOnline(callbacks.onBandeAnnonces));
  if (callbacks.onSlogan) unsubs.push(subscribeR32SloganOnline(callbacks.onSlogan));
  if (callbacks.onMaintenanceStandby) unsubs.push(subscribeR32MaintenanceStandbyOnline(callbacks.onMaintenanceStandby));
  if (callbacks.onPanneauEtat) unsubs.push(subscribeR32PanneauEtatOnline(callbacks.onPanneauEtat));
  if (callbacks.onPartenairesConfig) unsubs.push(subscribeR32PartenairesConfigOnline(callbacks.onPartenairesConfig));
  if (callbacks.onInscriptionsConfig) unsubs.push(subscribeR32InscriptionsConfigOnline(callbacks.onInscriptionsConfig));
  if (callbacks.onAssistantConfig) unsubs.push(subscribeR32AssistantConfigOnline(callbacks.onAssistantConfig));
  return () => {
    unsubs.forEach((fn) => fn());
  };
}
