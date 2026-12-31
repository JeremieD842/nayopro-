// RÈGLE 33 — RECONNAISSANCE PAR LE MÉRITE (Le système seul décide ; le Boss consulte)

export type Rule33ProviderCategory = 'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE';

export const RULE33_CATEGORIES: Rule33ProviderCategory[] = [
  'EXPERT',
  'VENDEUR',
  'FOURNISSEUR',
  'ENTREPRISE',
];

export type Rule33AccountPaymentState =
  | 'EXEMPT_ADMIN'
  | 'ACTIF'
  | 'AVERTISSEMENT'
  | 'RESTREINT'
  | 'DESACTIVE';

export interface Rule33ProviderInput {
  id: string;
  userId?: string;
  name: string;
  profession: string;
  category: Rule33ProviderCategory;
  province?: string;
  commune?: string;
  photoUrl?: string;
  isBossOrAdmin?: boolean;
  subscriptionStatus?: string;
  subscriptionEndAt?: string | null;
  activationSource?: string | null;
  createdAt?: string;
  reviewCount: number;
  commentsCount: number;
  ratingAverage: number; // 0..5
  likesCount: number;
}

export interface Rule33ProviderEvaluation {
  id: string;
  name: string;
  profession: string;
  category: Rule33ProviderCategory;
  province: string;
  commune: string;
  photoUrl: string;
  subscriptionPaidActive: boolean;
  paymentState: Rule33AccountPaymentState;
  daysUnpaid: number;
  reviewCount: number;
  commentsCount: number;
  ratingAverage: number;
  likesCount: number;
  meritScore: number;
  meritEligibleForVerification: boolean;
  meritEligibleForBillboard: boolean;
  rankInCategory: number;
  isCategoryWinner: boolean;
  scoreBreakdown: {
    subscriptionPoints: number;
    reviewsPoints: number;
    commentsPoints: number;
    ratingPoints: number;
    likesPoints: number;
  };
  reason: string;
}

export interface Rule33ReaderStatsInput {
  readerId: string;
  readerName: string;
  booksOpened: number;
  booksCompleted: number;
  readingSeconds: number;
  librarySubscriptionActive: boolean;
  lastReadAt?: string;
}

export interface Rule33ReaderEvaluation {
  readerId: string;
  readerName: string;
  booksOpened: number;
  booksCompleted: number;
  readingMinutes: number;
  librarySubscriptionActive: boolean;
  readerScore: number;
  rank: number;
  isBestReader: boolean;
  lastReadAt: string;
  scoreBreakdown: {
    subscriptionPoints: number;
    openedPoints: number;
    completedPoints: number;
    timePoints: number;
  };
  reason: string;
}

export interface Rule33MonthlyReport {
  monthKey: string;
  generatedAtIso: string;
  mode: 'SYSTEME_SEUL_DECIDE';
  winnersByCategory: Record<Rule33ProviderCategory, Rule33ProviderEvaluation | null>;
  rankingsByCategory: Record<Rule33ProviderCategory, Rule33ProviderEvaluation[]>;
  unpaidAlerts: Rule33ProviderEvaluation[];
  bestReader: Rule33ReaderEvaluation | null;
  readerRankings: Rule33ReaderEvaluation[];
  summary: {
    totalProvidersAnalyzed: number;
    eligibleProviders: number;
    warningCount: number;
    restrictedCount: number;
    deactivatedCount: number;
    totalReadersAnalyzed: number;
  };
}

export const RULE33_SCORE_WEIGHTS = {
  subscriptionActive: 25,
  perReview: 4,
  perComment: 2,
  perStar: 10, // up to 50 pts for 5.0★
  perLike: 2,
  readerSubscriptionActive: 20,
  perBookOpened: 5,
  perBookCompleted: 20,
  perReadingMinute: 1.5, // counts even for large unfinished books!
} as const;

export const RULE33_UNPAID_THRESHOLDS_DAYS = {
  warningMax: 7,
  restrictedMax: 21,
} as const;

function daysBetweenIso(fromIso: string | null | undefined, nowMs: number): number {
  if (!fromIso) return 0;
  const t = Date.parse(fromIso);
  if (!Number.isFinite(t)) return 0;
  return Math.max(0, Math.floor((nowMs - t) / 86_400_000));
}

export function normalizeRule33Category(raw?: string | null): Rule33ProviderCategory {
  const val = String(raw || '').trim().toUpperCase();
  if (val === 'VENDEUR' || val === 'SELLER') return 'VENDEUR';
  if (val === 'FOURNISSEUR' || val === 'SUPPLIER') return 'FOURNISSEUR';
  if (val === 'ENTREPRISE' || val === 'COMPANY') return 'ENTREPRISE';
  return 'EXPERT';
}

export function evaluateRule33PaymentState(
  input: Pick<
    Rule33ProviderInput,
    'isBossOrAdmin' | 'subscriptionStatus' | 'subscriptionEndAt' | 'activationSource' | 'createdAt'
  >,
  nowMs = Date.now()
): { state: Rule33AccountPaymentState; subscriptionPaidActive: boolean; daysUnpaid: number } {
  if (input.isBossOrAdmin) {
    return { state: 'EXEMPT_ADMIN', subscriptionPaidActive: true, daysUnpaid: 0 };
  }

  // Règle d'activation Boss #6 : activé gratuitement par le Boss != abonnement payé / vérifié / panneau
  const source = String(input.activationSource || '').trim().toUpperCase();
  if (source === 'MANUEL_BOSS') {
    return { state: 'AVERTISSEMENT', subscriptionPaidActive: false, daysUnpaid: 0 };
  }

  const st = String(input.subscriptionStatus || '').trim().toUpperCase();
  const endMs = input.subscriptionEndAt ? Date.parse(input.subscriptionEndAt) : NaN;
  const hasFutureEnd = Number.isFinite(endMs) && endMs > nowMs;
  const isPaidAndCurrent =
    st === 'ACTIF' && (hasFutureEnd || !input.subscriptionEndAt);

  if (isPaidAndCurrent) {
    return { state: 'ACTIF', subscriptionPaidActive: true, daysUnpaid: 0 };
  }

  const referenceIso = Number.isFinite(endMs) ? input.subscriptionEndAt : input.createdAt;
  const daysUnpaid = daysBetweenIso(referenceIso, nowMs);

  if (daysUnpaid <= RULE33_UNPAID_THRESHOLDS_DAYS.warningMax) {
    return { state: 'AVERTISSEMENT', subscriptionPaidActive: false, daysUnpaid };
  }
  if (daysUnpaid <= RULE33_UNPAID_THRESHOLDS_DAYS.restrictedMax) {
    return { state: 'RESTREINT', subscriptionPaidActive: false, daysUnpaid };
  }
  return { state: 'DESACTIVE', subscriptionPaidActive: false, daysUnpaid };
}

export function evaluateProviderMerit(
  input: Rule33ProviderInput,
  nowMs = Date.now()
): Rule33ProviderEvaluation {
  const category = normalizeRule33Category(input.category);
  const { state: paymentState, subscriptionPaidActive, daysUnpaid } = evaluateRule33PaymentState(input, nowMs);

  const reviewCount = Math.max(0, Math.round(Number(input.reviewCount) || 0));
  const commentsCount = Math.max(0, Math.round(Number(input.commentsCount) || 0));
  const ratingAverage = Math.max(0, Math.min(5, Number(input.ratingAverage) || 0));
  const likesCount = Math.max(0, Math.round(Number(input.likesCount) || 0));

  const subscriptionPoints = subscriptionPaidActive ? RULE33_SCORE_WEIGHTS.subscriptionActive : 0;
  const reviewsPoints = reviewCount * RULE33_SCORE_WEIGHTS.perReview;
  const commentsPoints = commentsCount * RULE33_SCORE_WEIGHTS.perComment;
  const ratingPoints = reviewCount > 0 ? Math.round(ratingAverage * RULE33_SCORE_WEIGHTS.perStar * 10) / 10 : 0;
  const likesPoints = likesCount * RULE33_SCORE_WEIGHTS.perLike;

  const meritScore = subscriptionPaidActive
    ? Math.round((subscriptionPoints + reviewsPoints + commentsPoints + ratingPoints + likesPoints) * 10) / 10
    : 0;

  // Règle 33 : aucun prestataire ne devient vérifié ni affiché au panneau sans abonnement payé + signaux clients réels
  const hasRealClientProof = reviewCount > 0 && ratingAverage >= 3.5;
  const meritEligibleForVerification = subscriptionPaidActive && hasRealClientProof;
  const meritEligibleForBillboard = subscriptionPaidActive && meritScore > RULE33_SCORE_WEIGHTS.subscriptionActive;

  let reason = '';
  const source = String(input.activationSource || '').trim().toUpperCase();
  if (source === 'MANUEL_BOSS' && !input.isBossOrAdmin) {
    reason = 'Activé gratuitement par le Boss — visible sans badge vérifié ni panneau tant qu’aucun abonnement n’est payé';
  } else if (!subscriptionPaidActive) {
    reason =
      paymentState === 'DESACTIVE'
        ? `Désactivé (${daysUnpaid}j sans abonnement payé)`
        : paymentState === 'RESTREINT'
          ? `Restreint (${daysUnpaid}j sans abonnement payé)`
          : `Avertissement (${daysUnpaid}j sans abonnement payé)`;
  } else if (!hasRealClientProof) {
    reason = 'Abonné actif — en attente d’avis clients et d’étoiles (≥ 3,5★) pour le mérite';
  } else {
    reason = `Éligible mérite : ${reviewCount} avis, ${ratingAverage.toFixed(1)}★, ${likesCount} likes`;
  }

  return {
    id: input.id,
    name: input.name,
    profession: input.profession,
    category,
    province: input.province || '',
    commune: input.commune || '',
    photoUrl: input.photoUrl || '',
    subscriptionPaidActive,
    paymentState,
    daysUnpaid,
    reviewCount,
    commentsCount,
    ratingAverage: Math.round(ratingAverage * 10) / 10,
    likesCount,
    meritScore,
    meritEligibleForVerification,
    meritEligibleForBillboard,
    rankInCategory: 0,
    isCategoryWinner: false,
    scoreBreakdown: {
      subscriptionPoints,
      reviewsPoints,
      commentsPoints,
      ratingPoints,
      likesPoints,
    },
    reason,
  };
}

export function evaluateBestReaderMerit(
  input: Rule33ReaderStatsInput
): Rule33ReaderEvaluation {
  const booksOpened = Math.max(0, Math.round(Number(input.booksOpened) || 0));
  const booksCompleted = Math.max(0, Math.round(Number(input.booksCompleted) || 0));
  const readingMinutes = Math.max(0, Math.round((Math.max(0, Number(input.readingSeconds) || 0) / 60) * 10) / 10);
  const subActive = Boolean(input.librarySubscriptionActive);

  const subscriptionPoints = subActive ? RULE33_SCORE_WEIGHTS.readerSubscriptionActive : 0;
  const openedPoints = booksOpened * RULE33_SCORE_WEIGHTS.perBookOpened;
  const completedPoints = booksCompleted * RULE33_SCORE_WEIGHTS.perBookCompleted;
  const timePoints = Math.round(readingMinutes * RULE33_SCORE_WEIGHTS.perReadingMinute * 10) / 10;

  const readerScore = subActive
    ? Math.round((subscriptionPoints + openedPoints + completedPoints + timePoints) * 10) / 10
    : 0;

  const reason = !subActive
    ? 'Non éligible : abonnement bibliothèque requis'
    : `${booksOpened} ouvert(s), ${booksCompleted} terminé(s), ${readingMinutes.toFixed(1)} min lues`;

  return {
    readerId: input.readerId,
    readerName: input.readerName,
    booksOpened,
    booksCompleted,
    readingMinutes,
    librarySubscriptionActive: subActive,
    readerScore,
    rank: 0,
    isBestReader: false,
    lastReadAt: input.lastReadAt || '',
    scoreBreakdown: {
      subscriptionPoints,
      openedPoints,
      completedPoints,
      timePoints,
    },
    reason,
  };
}

export function computeRule33MonthlyReport(params: {
  providers: Rule33ProviderInput[];
  readers: Rule33ReaderStatsInput[];
  nowMs?: number;
}): Rule33MonthlyReport {
  const nowMs = params.nowMs ?? Date.now();
  const nowDate = new Date(nowMs);
  const monthKey = `${nowDate.getUTCFullYear()}-${String(nowDate.getUTCMonth() + 1).padStart(2, '0')}`;

  const rankingsByCategory: Record<Rule33ProviderCategory, Rule33ProviderEvaluation[]> = {
    EXPERT: [],
    VENDEUR: [],
    FOURNISSEUR: [],
    ENTREPRISE: [],
  };

  const winnersByCategory: Record<Rule33ProviderCategory, Rule33ProviderEvaluation | null> = {
    EXPERT: null,
    VENDEUR: null,
    FOURNISSEUR: null,
    ENTREPRISE: null,
  };

  const allEvals = params.providers.map((p) => evaluateProviderMerit(p, nowMs));
  for (const ev of allEvals) {
    rankingsByCategory[ev.category].push(ev);
  }

  for (const cat of RULE33_CATEGORIES) {
    rankingsByCategory[cat].sort((a, b) => {
      if (b.meritScore !== a.meritScore) return b.meritScore - a.meritScore;
      if (b.reviewCount !== a.reviewCount) return b.reviewCount - a.reviewCount;
      if (b.ratingAverage !== a.ratingAverage) return b.ratingAverage - a.ratingAverage;
      return b.likesCount - a.likesCount;
    });
    rankingsByCategory[cat].forEach((ev, idx) => {
      ev.rankInCategory = idx + 1;
      if (idx === 0 && ev.meritEligibleForBillboard) {
        ev.isCategoryWinner = true;
        winnersByCategory[cat] = ev;
      }
    });
  }

  const readerRankings = params.readers
    .map((r) => evaluateBestReaderMerit(r))
    .sort((a, b) => {
      if (b.readerScore !== a.readerScore) return b.readerScore - a.readerScore;
      if (b.readingMinutes !== a.readingMinutes) return b.readingMinutes - a.readingMinutes;
      return b.booksCompleted - a.booksCompleted;
    });

  let bestReader: Rule33ReaderEvaluation | null = null;
  readerRankings.forEach((r, idx) => {
    r.rank = idx + 1;
    if (idx === 0 && r.librarySubscriptionActive && r.readerScore > RULE33_SCORE_WEIGHTS.readerSubscriptionActive) {
      r.isBestReader = true;
      bestReader = r;
    }
  });

  const unpaidAlerts = allEvals
    .filter((e) => e.paymentState === 'AVERTISSEMENT' || e.paymentState === 'RESTREINT' || e.paymentState === 'DESACTIVE')
    .sort((a, b) => b.daysUnpaid - a.daysUnpaid);

  return {
    monthKey,
    generatedAtIso: nowDate.toISOString(),
    mode: 'SYSTEME_SEUL_DECIDE',
    winnersByCategory,
    rankingsByCategory,
    unpaidAlerts,
    bestReader,
    readerRankings,
    summary: {
      totalProvidersAnalyzed: allEvals.length,
      eligibleProviders: allEvals.filter((e) => e.meritEligibleForVerification).length,
      warningCount: allEvals.filter((e) => e.paymentState === 'AVERTISSEMENT').length,
      restrictedCount: allEvals.filter((e) => e.paymentState === 'RESTREINT').length,
      deactivatedCount: allEvals.filter((e) => e.paymentState === 'DESACTIVE').length,
      totalReadersAnalyzed: readerRankings.length,
    },
  };
}

export interface Rule33CleanupProviderInput {
  id: string;
  name: string;
  profession?: string;
  category: Rule33ProviderCategory;
  subscriptionStatus?: string;
  subscriptionEndAt?: string | null;
  activationSource?: string | null;
  createdAt?: string;
  verified?: boolean;
  idVerified?: boolean;
  verificationTier?: string;
  rating?: number;
  reviewCount?: number;
}

export interface Rule33CleanupCandidate {
  id: string;
  name: string;
  profession: string;
  category: Rule33ProviderCategory;
  paymentState: Rule33AccountPaymentState;
  subscriptionPaidActive: boolean;
  current: {
    verified: boolean;
    idVerified: boolean;
    verificationTier: string;
    rating: number;
    reviewCount: number;
  };
  realReviews: {
    reviewCount: number;
    ratingAverage: number;
  };
  proposedActions: {
    verified: boolean;
    idVerified: boolean;
    verificationTier: string;
    rating: number;
    reviewCount: number;
  };
  reasons: string[];
}

export interface Rule33ExemptAdminAccount {
  id: string;
  name: string;
  email: string;
  role: string;
  source: 'USER_ADMIN' | 'PROVIDER_ADMIN';
}

export interface Rule33CleanupPreviewReport {
  generatedAtIso: string;
  totalScanned: number;
  exemptAdminCount: number;
  exemptAdminAccounts?: Rule33ExemptAdminAccount[];
  compliantCount: number;
  flaggedCount: number;
  candidates: Rule33CleanupCandidate[];
}

export type Rule33AccountCategoryLabel =
  | 'EXPERT'
  | 'VENDEUR'
  | 'FOURNISSEUR'
  | 'ENTREPRISE'
  | 'CLIENT';

export interface Rule33PendingAccountItem {
  id: string;
  userId?: string;
  providerId?: string;
  name: string;
  category: Rule33AccountCategoryLabel;
  phone: string;
  email: string;
  province: string;
  commune: string;
  matricule: string;
  createdAt: string;
  subscriptionStatus: string;
  hasPendingPayment: boolean;
  rejectionReason?: string;
}

export interface Rule33UnpaidActiveAuditItem {
  id: string;
  userId?: string;
  providerId?: string;
  name: string;
  category: Rule33AccountCategoryLabel;
  phone: string;
  email: string;
  createdAt: string;
  subscriptionStatus: string;
  activationSource: string;
  verified: boolean;
  rating: number;
  reviewCount: number;
  hasRealPayment: boolean;
  reason: string;
}

export interface AccountActivationLogEntry {
  id: string;
  targetUserId?: string;
  targetProviderId?: string;
  targetName: string;
  targetCategory: string;
  source: 'AUTO_PAIEMENT' | 'ADMIN_MANUAL' | 'MANUEL_BOSS' | 'PASSAGE_EN_ATTENTE' | 'REFUSE_BOSS';
  actorName: string;
  actorEmail?: string;
  reference?: string;
  note?: string;
  createdAtIso: string;
}

export interface Rule33ActivationOverview {
  generatedAtIso: string;
  exemptAdminCount: number;
  exemptAdminAccounts: Rule33ExemptAdminAccount[];
  pendingAccounts: Rule33PendingAccountItem[];
  activeWithoutRealPayment: Rule33UnpaidActiveAuditItem[];
  activeWithRealPaymentCount: number;
  activationLogs: AccountActivationLogEntry[];
}

export function evaluateRule33CleanupCandidate(
  provider: Rule33CleanupProviderInput,
  reviewsStats: { count: number; sumRating: number } | undefined,
  isBossOrAdmin: boolean,
  nowMs = Date.now()
): Rule33CleanupCandidate | null {
  if (isBossOrAdmin) {
    return null;
  }

  const category = normalizeRule33Category(provider.category);
  const { state: paymentState, subscriptionPaidActive } = evaluateRule33PaymentState(
    {
      isBossOrAdmin: false,
      subscriptionStatus: provider.subscriptionStatus,
      subscriptionEndAt: provider.subscriptionEndAt,
      activationSource: provider.activationSource,
      createdAt: provider.createdAt,
    },
    nowMs
  );

  const currentVerified = Boolean(provider.verified);
  const currentIdVerified = Boolean(provider.idVerified);
  const currentTier = String(provider.verificationTier || 'NIVEAU_1').trim().toUpperCase() || 'NIVEAU_1';
  const currentRating = Math.max(0, Math.min(5, Number(provider.rating) || 0));
  const currentReviewCount = Math.max(0, Math.round(Number(provider.reviewCount) || 0));

  const realReviewCount = Math.max(0, Math.round(Number(reviewsStats?.count) || 0));
  const realRatingAverage =
    realReviewCount > 0
      ? Math.round(
          (Math.max(0, Math.min(5 * realReviewCount, Number(reviewsStats?.sumRating) || 0)) / realReviewCount) * 10
        ) / 10
      : 0;

  const meritEligibleForBadge = subscriptionPaidActive && realReviewCount > 0 && realRatingAverage >= 3.5;

  const hasElevatedTier = currentTier !== 'NIVEAU_1' && currentTier !== 'EN_ATTENTE';
  const hasAnyVerifiedFlag = currentVerified || currentIdVerified || hasElevatedTier;
  const hasFabricatedRating = realReviewCount === 0 && currentRating > 0;
  const hasRatingMismatch = realReviewCount > 0 && Math.abs(currentRating - realRatingAverage) > 0.05;
  const hasReviewCountMismatch = currentReviewCount !== realReviewCount;

  const reasons: string[] = [];
  let nextVerified = currentVerified;
  let nextIdVerified = currentIdVerified;
  let nextTier = currentTier;
  let nextRating = currentRating;
  let nextReviewCount = currentReviewCount;

  if (hasAnyVerifiedFlag && !meritEligibleForBadge) {
    nextVerified = false;
    nextIdVerified = false;
    nextTier = 'NIVEAU_1';
    if (!subscriptionPaidActive) {
      reasons.push(`Badge vérifié retiré : aucun abonnement payé actif (${paymentState})`);
    }
    if (realReviewCount === 0) {
      reasons.push('Badge vérifié retiré : 0 avis client réel enregistré');
    } else if (realRatingAverage < 3.5) {
      reasons.push(`Badge vérifié retiré : moyenne réelle insuffisante (${realRatingAverage.toFixed(1)}★ < 3,5★)`);
    }
  }

  if (hasFabricatedRating) {
    nextRating = 0;
    reasons.push(`Fausse note retirée : ${currentRating.toFixed(1)}★ affichée avec 0 avis réel`);
  } else if (hasRatingMismatch) {
    nextRating = realRatingAverage;
    reasons.push(`Note recalculée selon les avis réels (${currentRating.toFixed(1)}★ → ${realRatingAverage.toFixed(1)}★)`);
  }

  if (hasReviewCountMismatch) {
    nextReviewCount = realReviewCount;
    reasons.push(`Compteur d’avis aligné sur les avis réels (${currentReviewCount} → ${realReviewCount})`);
  }

  if (reasons.length === 0) {
    return null;
  }

  return {
    id: provider.id,
    name: provider.name || 'Prestataire',
    profession: provider.profession || '',
    category,
    paymentState,
    subscriptionPaidActive,
    current: {
      verified: currentVerified,
      idVerified: currentIdVerified,
      verificationTier: currentTier,
      rating: Math.round(currentRating * 10) / 10,
      reviewCount: currentReviewCount,
    },
    realReviews: {
      reviewCount: realReviewCount,
      ratingAverage: realRatingAverage,
    },
    proposedActions: {
      verified: nextVerified,
      idVerified: nextIdVerified,
      verificationTier: nextTier,
      rating: Math.round(nextRating * 10) / 10,
      reviewCount: nextReviewCount,
    },
    reasons,
  };
}

