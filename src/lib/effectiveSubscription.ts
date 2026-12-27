import type { ExpertProfile, SubscriptionCategoryCode, SubscriptionStatus, UserAccount } from '../types.ts';
import { getUserSubscriptionForUser, type UserSubscriptionRecord } from './subscriptionSystem.ts';

export type EffectiveSubscriptionSource =
  | 'provider'
  | 'user'
  | 'merged'
  | 'localStorage'
  | 'none';

export interface EffectiveSubscriptionResult {
  status: SubscriptionStatus;
  startAt: string | null;
  endAt: string | null;
  category: SubscriptionCategoryCode;
  isActive: boolean;
  isExpired: boolean;
  source: EffectiveSubscriptionSource;
  conflict: boolean;
  conflictNote: string | null;
  localFallbackRecord: UserSubscriptionRecord | null;
}

/**
 * CONDITION 3 — RÈGLE DE PRIORITÉ DU STATUT D'ABONNEMENT (SOURCE UNIQUE)
 * ---------------------------------------------------------------------
 * 1. Les données SERVEUR / FIRESTORE (`provider` et `user`) priment TOUJOURS
 *    sur `localStorage`. `localStorage` ne sert qu'en DERNIER RECOURS hors-ligne
 *    (uniquement quand NI `provider` NI `user` n'a de statut/date serveur).
 * 2. Un abonnement `ACTIF` avec une date de fin future (`endMs > now`), validé
 *    par l'Admin, NE PEUT JAMAIS être écrasé par un `EN ATTENTE`, `EXPIRÉ` ou
 *    `INACTIF` plus ancien (même si l'un des deux objets `user`/`provider` est
 *    resté bloqué sur `EN ATTENTE`).
 * 3. En cas de conflit entre deux sources `ACTIF`, la date de fin LA PLUS TARDIVE
 *    est retenue.
 * 4. Si `user` et `provider` se contredisent (ex. `EN ATTENTE` vs `ACTIF`, ou
 *    dates de fin différentes), le conflit est journalisé (`console.warn`) et
 *    exposé dans `conflict` / `conflictNote`.
 * 5. Un `ACTIF` dont la date de fin est strictement dépassée (`endMs <= now`)
 *    est automatiquement normalisé en `EXPIRÉ`.
 */
export function resolveEffectiveSubscription(
  user?: Pick<
    UserAccount,
    | 'id'
    | 'phone'
    | 'matricule'
    | 'subscriptionStatus'
    | 'subscriptionStartAt'
    | 'subscriptionEndAt'
    | 'subscriptionCategory'
    | 'suspended'
  > | null,
  provider?: Pick<
    ExpertProfile,
    | 'id'
    | 'matricule'
    | 'subscriptionStatus'
    | 'subscriptionStartAt'
    | 'subscriptionEndAt'
    | 'subscriptionCategory'
  > | null,
  options?: { allowLocalFallback?: boolean; nowMs?: number; silent?: boolean }
): EffectiveSubscriptionResult {
  const nowMs = options?.nowMs ?? Date.now();
  const allowLocalFallback = options?.allowLocalFallback ?? true;

  if (user?.suspended) {
    return {
      status: 'SUSPENDU',
      startAt: provider?.subscriptionStartAt || user?.subscriptionStartAt || null,
      endAt: provider?.subscriptionEndAt || user?.subscriptionEndAt || null,
      category: provider?.subscriptionCategory || user?.subscriptionCategory || 'C',
      isActive: false,
      isExpired: false,
      source: provider ? 'provider' : 'user',
      conflict: false,
      conflictNote: null,
      localFallbackRecord: null,
    };
  }

  const parseMs = (iso?: string | null): number => {
    if (!iso) return 0;
    const ms = Date.parse(iso);
    return Number.isFinite(ms) ? ms : 0;
  };

  interface Candidate {
    source: 'provider' | 'user';
    status: SubscriptionStatus;
    startAt: string | null;
    endAt: string | null;
    endMs: number;
    isFutureActive: boolean;
    category: SubscriptionCategoryCode;
  }

  const candidates: Candidate[] = [];
  if (provider && (provider.subscriptionStatus || provider.subscriptionEndAt)) {
    const rawStatus: SubscriptionStatus = provider.subscriptionStatus || 'EN ATTENTE';
    const endAt = provider.subscriptionEndAt || null;
    const endMs = parseMs(endAt);
    const isFutureActive = rawStatus === 'ACTIF' && (endMs === 0 || endMs > nowMs);
    candidates.push({
      source: 'provider',
      status: rawStatus === 'ACTIF' && endMs > 0 && endMs <= nowMs ? 'EXPIRÉ' : rawStatus,
      startAt: provider.subscriptionStartAt || null,
      endAt,
      endMs,
      isFutureActive,
      category: provider.subscriptionCategory || user?.subscriptionCategory || 'C',
    });
  }

  if (user && (user.subscriptionStatus || user.subscriptionEndAt)) {
    const rawStatus: SubscriptionStatus = user.subscriptionStatus || 'EN ATTENTE';
    const endAt = user.subscriptionEndAt || null;
    const endMs = parseMs(endAt);
    const isFutureActive = rawStatus === 'ACTIF' && (endMs === 0 || endMs > nowMs);
    candidates.push({
      source: 'user',
      status: rawStatus === 'ACTIF' && endMs > 0 && endMs <= nowMs ? 'EXPIRÉ' : rawStatus,
      startAt: user.subscriptionStartAt || null,
      endAt,
      endMs,
      isFutureActive,
      category: user.subscriptionCategory || provider?.subscriptionCategory || 'C',
    });
  }

  if (candidates.length > 0) {
    let conflict = false;
    let conflictNote: string | null = null;
    if (candidates.length === 2) {
      const [a, b] = candidates;
      if (a.status !== b.status || a.endMs !== b.endMs) {
        conflict = true;
        conflictNote = `Conflit de statut détecté (${a.source}: ${a.status}${a.endAt ? ` jusqu'au ${a.endAt.slice(0, 10)}` : ''} vs ${b.source}: ${b.status}${b.endAt ? ` jusqu'au ${b.endAt.slice(0, 10)}` : ''}) — priorité donnée à ACTIF / date la plus tardive.`;
        if (!options?.silent && typeof console !== 'undefined') {
          console.warn('[NAYOPRO][resolveEffectiveSubscription]', conflictNote, {
            userId: user?.id,
            providerId: provider?.id,
            userMatricule: user?.matricule,
            providerMatricule: provider?.matricule,
          });
        }
      }
    }

    const futureActives = candidates
      .filter((c) => c.isFutureActive)
      .sort((a, b) => b.endMs - a.endMs);

    if (futureActives.length > 0) {
      const winner = futureActives[0];
      return {
        status: 'ACTIF',
        startAt: winner.startAt || candidates.find((c) => c.startAt)?.startAt || null,
        endAt: winner.endAt,
        category: winner.category,
        isActive: true,
        isExpired: false,
        source: candidates.length === 2 && conflict ? 'merged' : winner.source,
        conflict,
        conflictNote,
        localFallbackRecord: null,
      };
    }

    // Aucun ACTIF futur : priorité à SUSP > EXPIRÉ > EN ATTENTE > INACTIF, puis date la plus récente
    const rank = (s: SubscriptionStatus) =>
      s === 'SUSPENDU' ? 5 : s === 'ACTIF' ? 4 : s === 'EXPIRÉ' ? 3 : s === 'EN ATTENTE' ? 2 : 1;
    const sorted = [...candidates].sort((a, b) => {
      const diff = rank(b.status) - rank(a.status);
      return diff !== 0 ? diff : b.endMs - a.endMs;
    });
    const winner = sorted[0];
    return {
      status: winner.status,
      startAt: winner.startAt,
      endAt: winner.endAt,
      category: winner.category,
      isActive: false,
      isExpired: winner.status === 'EXPIRÉ',
      source: candidates.length === 2 && conflict ? 'merged' : winner.source,
      conflict,
      conflictNote,
      localFallbackRecord: null,
    };
  }

  // DERNIER RECOURS HORS-LIGNE UNIQUEMENT : aucune donnée serveur présente
  if (allowLocalFallback && user) {
    const localSub = getUserSubscriptionForUser(user);
    if (localSub) {
      const endMs = parseMs(localSub.expiresAt);
      const isExpired = endMs > 0 && endMs <= nowMs;
      return {
        status: isExpired ? 'EXPIRÉ' : localSub.status === 'ACTIF' ? 'ACTIF' : 'EN ATTENTE',
        startAt: localSub.activatedAt || null,
        endAt: localSub.expiresAt || null,
        category: 'C',
        isActive: localSub.status === 'ACTIF' && !isExpired,
        isExpired,
        source: 'localStorage',
        conflict: false,
        conflictNote: null,
        localFallbackRecord: localSub,
      };
    }
  }

  return {
    status: 'INACTIF',
    startAt: null,
    endAt: null,
    category: 'C',
    isActive: false,
    isExpired: false,
    source: 'none',
    conflict: false,
    conflictNote: null,
    localFallbackRecord: null,
  };
}
