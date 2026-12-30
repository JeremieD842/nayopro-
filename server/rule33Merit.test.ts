import assert from 'node:assert/strict';
import {
  buildDefaultR32MaintenanceStandbyConfig,
  normalizeR32FetesAnnoncesConfig,
  normalizeR32MaintenanceStandbyConfig,
  stripLiveKinshasaHeadline,
} from '../shared/r32Settings.ts';
import {
  computeRule33MonthlyReport,
  evaluateBestReaderMerit,
  evaluateProviderMerit,
  evaluateRule33CleanupCandidate,
} from '../shared/rule33Merit.ts';

function runTests() {
  const now = Date.parse('2026-12-30T12:00:00.000Z');

  // 1. Headline TV : aucune mention "en direct de Kinshasa"
  assert.equal(stripLiveKinshasaHeadline('NAYO PRO TV — EN DIRECT DE KINSHASA'), 'NAYO PRO TV');
  assert.equal(stripLiveKinshasaHeadline('EN DIRECT DE KINSHASA'), 'NAYO PRO TV');
  assert.equal(buildDefaultR32MaintenanceStandbyConfig().tvConfig.headline, 'NAYO PRO TV');
  const normMaint = normalizeR32MaintenanceStandbyConfig({
    tvConfig: { headline: 'NAYO PRO TV — en direct de Kinshasa' },
  });
  assert.equal(normMaint.tvConfig.headline, 'NAYO PRO TV');

  // 2. Fêtes normalisation (Nouvel An 2027)
  const fetes = normalizeR32FetesAnnoncesConfig({
    enabled: true,
    text: 'Nouvel an 2027 à toute la famille nayo.PRO !',
    type: 'NOUVEL_AN',
    color: 'OR_NOUVEL_AN',
    updatedAt: '2026-12-30T10:00:00.000Z',
  });
  assert.equal(fetes.enabled, true);
  assert.equal(fetes.type, 'NOUVEL_AN');
  assert.equal(fetes.color, 'OR_NOUVEL_AN');
  assert.equal(fetes.text, 'Nouvel an 2027 à toute la famille nayo.PRO !');

  // 3. Règle 33 — Inscription seule sans abonnement payé ni avis = non vérifié & score 0
  const freshSignup = evaluateProviderMerit(
    {
      id: 'new-1',
      name: 'Nouvel Expert',
      profession: 'Électricien',
      category: 'EXPERT',
      subscriptionStatus: 'EN ATTENTE',
      createdAt: '2026-12-28T00:00:00.000Z',
      reviewCount: 0,
      commentsCount: 0,
      ratingAverage: 0,
      likesCount: 0,
    },
    now
  );
  assert.equal(freshSignup.meritScore, 0);
  assert.equal(freshSignup.meritEligibleForVerification, false);
  assert.equal(freshSignup.meritEligibleForBillboard, false);
  assert.equal(freshSignup.paymentState, 'AVERTISSEMENT');

  // 4. Règle 33 — Impayé progressif mais Boss/Admin exempté
  const lateProvider = evaluateProviderMerit(
    {
      id: 'late-1',
      name: 'Impayé Long',
      profession: 'Vendeur',
      category: 'VENDEUR',
      subscriptionStatus: 'EXPIRE',
      subscriptionEndAt: '2026-11-30T00:00:00.000Z',
      reviewCount: 10,
      commentsCount: 5,
      ratingAverage: 5,
      likesCount: 20,
    },
    now
  );
  assert.equal(lateProvider.paymentState, 'DESACTIVE');
  assert.equal(lateProvider.meritScore, 0);

  const bossAccount = evaluateProviderMerit(
    {
      id: 'boss-1',
      name: 'Boss NAYOpro',
      profession: 'Fondateur',
      category: 'ENTREPRISE',
      isBossOrAdmin: true,
      subscriptionStatus: 'EN ATTENTE',
      reviewCount: 2,
      commentsCount: 2,
      ratingAverage: 5,
      likesCount: 3,
    },
    now
  );
  assert.equal(bossAccount.paymentState, 'EXEMPT_ADMIN');
  assert.equal(bossAccount.subscriptionPaidActive, true);

  // 5. Règle 33 — Classement mensuel automatique #1 par catégorie
  const report = computeRule33MonthlyReport({
    nowMs: now,
    providers: [
      {
        id: 'exp-a',
        name: 'Expert A',
        profession: 'Plombier',
        category: 'EXPERT',
        subscriptionStatus: 'ACTIF',
        subscriptionEndAt: '2027-01-30T00:00:00.000Z',
        reviewCount: 3,
        commentsCount: 2,
        ratingAverage: 4.5,
        likesCount: 4,
      },
      {
        id: 'exp-b',
        name: 'Expert B',
        profession: 'Plombier',
        category: 'EXPERT',
        subscriptionStatus: 'ACTIF',
        subscriptionEndAt: '2027-01-30T00:00:00.000Z',
        reviewCount: 10,
        commentsCount: 8,
        ratingAverage: 4.9,
        likesCount: 15,
      },
      {
        id: 'ven-unpaid',
        name: 'Vendeur Sans Abo',
        profession: 'Quincaillerie',
        category: 'VENDEUR',
        subscriptionStatus: 'EN ATTENTE',
        createdAt: '2026-12-29T00:00:00.000Z',
        reviewCount: 25,
        commentsCount: 20,
        ratingAverage: 5,
        likesCount: 100,
      },
    ],
    readers: [
      {
        readerId: 'r-free',
        readerName: 'Sans Abo',
        booksOpened: 20,
        booksCompleted: 10,
        readingSeconds: 36000,
        librarySubscriptionActive: false,
      },
      {
        readerId: 'r-big-book',
        readerName: 'Lecteur Grand Livre',
        booksOpened: 2,
        booksCompleted: 0, // grand livre pas encore fini !
        readingSeconds: 7200, // 120 minutes réelles lues
        librarySubscriptionActive: true,
      },
      {
        readerId: 'r-short',
        readerName: 'Lecteur Rapide',
        booksOpened: 1,
        booksCompleted: 1,
        readingSeconds: 600, // 10 minutes
        librarySubscriptionActive: true,
      },
    ],
  });

  assert.equal(report.winnersByCategory.EXPERT?.id, 'exp-b');
  assert.equal(report.winnersByCategory.VENDEUR, null);
  assert.equal(report.bestReader?.readerId, 'r-big-book');

  const bigReader = evaluateBestReaderMerit({
    readerId: 'r-big-book',
    readerName: 'Lecteur Grand Livre',
    booksOpened: 2,
    booksCompleted: 0,
    readingSeconds: 7200,
    librarySubscriptionActive: true,
  });
  assert.ok(bigReader.scoreBreakdown.timePoints > 0);
  assert.equal(bigReader.readingMinutes, 120);

  // 6. Règle 33 — Nettoyage rétroactif des anciens comptes (validation Boss requise)
  const legacyUnpaidFakeRating = evaluateRule33CleanupCandidate(
    {
      id: 'legacy-1',
      name: 'Jérémie DIMBELE',
      profession: 'Expert',
      category: 'EXPERT',
      subscriptionStatus: 'EN ATTENTE',
      verified: true,
      idVerified: true,
      verificationTier: 'VERIFIE',
      rating: 4.8,
      reviewCount: 0,
    },
    undefined,
    false,
    now
  );
  assert.ok(legacyUnpaidFakeRating);
  assert.equal(legacyUnpaidFakeRating.proposedActions.verified, false);
  assert.equal(legacyUnpaidFakeRating.proposedActions.idVerified, false);
  assert.equal(legacyUnpaidFakeRating.proposedActions.verificationTier, 'NIVEAU_1');
  assert.equal(legacyUnpaidFakeRating.proposedActions.rating, 0);
  assert.equal(legacyUnpaidFakeRating.proposedActions.reviewCount, 0);
  assert.ok(legacyUnpaidFakeRating.reasons.some((r) => r.includes('4.8★')));
  assert.ok(legacyUnpaidFakeRating.reasons.some((r) => r.includes('abonnement payé actif')));

  // Boss/Admin toujours exempté
  const exemptBoss = evaluateRule33CleanupCandidate(
    {
      id: 'boss-prov',
      name: 'Boss Admin',
      category: 'EXPERT',
      subscriptionStatus: 'EN ATTENTE',
      verified: true,
      idVerified: true,
      verificationTier: 'VERIFIE',
      rating: 4.8,
      reviewCount: 0,
    },
    undefined,
    true,
    now
  );
  assert.equal(exemptBoss, null);

  // Compte payé actif avec vrais avis >= 3.5 et note cohérente : intouchable
  const validMerited = evaluateRule33CleanupCandidate(
    {
      id: 'merit-ok',
      name: 'Expert Méritant',
      category: 'EXPERT',
      subscriptionStatus: 'ACTIF',
      subscriptionEndAt: '2027-02-01T00:00:00.000Z',
      verified: true,
      idVerified: true,
      verificationTier: 'VERIFIE',
      rating: 4.6,
      reviewCount: 3,
    },
    { count: 3, sumRating: 13.8 },
    false,
    now
  );
  assert.equal(validMerited, null);

  // 7. Règle d'activation Boss #6 : activé gratuitement par le Boss != vérifié ni panneau
  const bossFreeAccount = evaluateProviderMerit(
    {
      id: 'free-boss-1',
      name: 'Expert Activé Gratuit',
      profession: 'Maçon',
      category: 'EXPERT',
      subscriptionStatus: 'ACTIF',
      activationSource: 'MANUEL_BOSS',
      reviewCount: 12,
      commentsCount: 6,
      ratingAverage: 5,
      likesCount: 20,
    },
    now
  );
  assert.equal(bossFreeAccount.subscriptionPaidActive, false);
  assert.equal(bossFreeAccount.meritEligibleForVerification, false);
  assert.equal(bossFreeAccount.meritEligibleForBillboard, false);
  assert.equal(bossFreeAccount.meritScore, 0);
  assert.ok(bossFreeAccount.reason.includes('gratuitement par le Boss'));

  const bossFreeWithSneakyBadge = evaluateRule33CleanupCandidate(
    {
      id: 'free-boss-2',
      name: 'Expert Gratuit Avec Badge',
      category: 'EXPERT',
      subscriptionStatus: 'ACTIF',
      activationSource: 'MANUEL_BOSS',
      verified: true,
      idVerified: true,
      verificationTier: 'VERIFIE',
      rating: 4.8,
      reviewCount: 5,
    },
    { count: 5, sumRating: 24 },
    false,
    now
  );
  assert.ok(bossFreeWithSneakyBadge);
  assert.equal(bossFreeWithSneakyBadge.proposedActions.verified, false);
  assert.equal(bossFreeWithSneakyBadge.proposedActions.verificationTier, 'NIVEAU_1');

  console.log('rule33Merit.test.ts: PASS');
}

runTests();

