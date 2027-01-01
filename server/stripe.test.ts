import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import express from 'express';
import http from 'node:http';
import Stripe from 'stripe';

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nayopro-stripe-test-'));
process.env.NAYOPRO_DATA_DIR = tempDir;
process.env.STRIPE_SECRET_KEY = 'sk_test_51MockStripeSecretKeyForLocalTestsOnly00000000';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_test_mock_webhook_secret_for_local_tests_only';
process.env.APP_URL = 'https://www.nayopro.pro';
process.env.APP_HOST = 'www.nayopro.pro';

import {
  computeStripePlanPricing,
  STRIPE_MIN_UNIT_AMOUNT_CENTS,
} from '../shared/stripePricing.ts';

async function runTests(): Promise<void> {
  const { getDb, saveDatabase } = await import('./store.ts');
  const { registerStripeRoutes } = await import('./routes-stripe.ts');
  const db = getDb();

  // 1. Test tarification USD / EUR + plancher minimum Stripe (50 cents)
  const pricing1J = computeStripePlanPricing({
    accountCategory: 'EXPERT',
    planId: '1J',
    currency: 'USD',
    rates: { usdToCdf: 2800, eurToCdf: 3000 },
  });
  assert.equal(pricing1J.unitAmountCents, STRIPE_MIN_UNIT_AMOUNT_CENTS);
  assert.equal(pricing1J.formattedAmount, '$0.50 USD');
  assert.equal(pricing1J.plan.durationHours, 24);

  const pricing1M = computeStripePlanPricing({
    accountCategory: 'ENTREPRISE',
    planId: '1M',
    currency: 'EUR',
    rates: { usdToCdf: 2800, eurToCdf: 3000 },
  });
  assert.equal(pricing1M.amountCdf, 25000);
  assert.equal(pricing1M.unitAmountCents, 833);
  assert.equal(pricing1M.formattedAmount, '8.33 EUR');

  // 2. Préparation utilisateur + prestataire test en base isolée
  const testUserId = 'usr-stripe-test-1';
  const testProviderId = 'exp-stripe-test-1';
  db.users.push({
    id: testUserId,
    name: 'Moussa Diaspora',
    phone: '+33612345678',
    email: 'moussa.diaspora@example.com',
    passwordHash: 'test-hash-placeholder',
    commune: 'Gombe',
    suspended: false,
    role: 'PRESTATAIRE',
    providerId: testProviderId,
    subscriptionStatus: 'INACTIF',
    createdAt: new Date().toISOString(),
  });
  db.providers.push({
    id: testProviderId,
    userId: testUserId,
    accountType: 'PRESTATAIRE',
    accountCategory: 'EXPERT',
    name: 'Moussa Diaspora',
    profession: 'Maçon',
    departmentId: 'dep-1',
    commune: 'Gombe',
    zones: ['Gombe'],
    phone: '+33612345678',
    email: 'moussa.diaspora@example.com',
    priceCdf: null,
    priceLabel: 'Sur devis',
    description: 'Test expert diaspora',
    verified: false,
    availability: 'Disponible',
    rating: 0,
    reviewCount: 0,
    viewsCount: 0,
    requestsCount: 0,
    declaredRevenueCdf: 0,
    avatarKey: 'default',
    realizations: [],
    dispoNow: false,
    subscriptionStatus: 'INACTIF',
    subscriptionStartAt: null,
    subscriptionEndAt: null,
    createdAt: new Date().toISOString(),
  });
  saveDatabase();

  // 3. Monter Express avec corps brut sur /api/stripe/webhook
  const app = express();
  app.use('/api/stripe/webhook', express.raw({ type: 'application/json', limit: '1mb' }));
  app.use(express.json());
  registerStripeRoutes(app);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    // 4. Config endpoint ne doit jamais exposer de secret
    const cfgRes = await fetch(`${baseUrl}/api/stripe/config`);
    assert.equal(cfgRes.status, 200);
    const cfgJson = (await cfgRes.json()) as Record<string, unknown>;
    assert.equal(cfgJson.configured, true);
    assert.equal(cfgJson.webhookConfigured, true);
    assert.deepEqual(cfgJson.currencies, ['USD', 'EUR']);

    // 5. Rejet d'un webhook sans signature valide
    const badSigRes = await fetch(`${baseUrl}/api/stripe/webhook`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'stripe-signature': 't=12345,v1=deadbeef',
      },
      body: JSON.stringify({ id: 'evt_bad', type: 'checkout.session.completed' }),
    });
    assert.equal(badSigRes.status, 400);

    // 6. Webhook signé valide -> activation du compte
    const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
    const sessionId = 'cs_test_a1B2c3D4e5F6g7H8';
    const eventPayload = JSON.stringify({
      id: 'evt_test_stripe_paid_1',
      object: 'event',
      type: 'checkout.session.completed',
      data: {
        object: {
          id: sessionId,
          object: 'checkout.session',
          client_reference_id: testUserId,
          payment_status: 'paid',
          status: 'complete',
          currency: 'usd',
          amount_total: 429,
          payment_intent: 'pi_test_123456',
          customer_details: { name: 'Moussa Diaspora' },
          metadata: {
            userId: testUserId,
            providerId: testProviderId,
            accountCategory: 'EXPERT',
            planId: '1M',
            currency: 'USD',
            amountCdf: '12000',
            unitAmountCents: '429',
            userName: 'Moussa Diaspora',
            userPhone: '+33612345678',
          },
        },
      },
    });

    const sigHeader = stripe.webhooks.generateTestHeaderString({
      payload: eventPayload,
      secret: process.env.STRIPE_WEBHOOK_SECRET!,
    });

    const okRes = await fetch(`${baseUrl}/api/stripe/webhook`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'stripe-signature': sigHeader,
      },
      body: eventPayload,
    });
    assert.equal(okRes.status, 200);
    const okJson = (await okRes.json()) as { received?: boolean };
    assert.equal(okJson.received, true);

    const updatedUser = db.users.find((u) => u.id === testUserId);
    const updatedProvider = db.providers.find((p) => p.id === testProviderId);
    assert.equal(updatedUser?.subscriptionStatus, 'ACTIF');
    assert.equal(updatedProvider?.subscriptionStatus, 'ACTIF');
    assert.equal(updatedProvider?.dispoNow, true);
    const firstEndAt = updatedProvider?.subscriptionEndAt;
    assert.ok(firstEndAt);

    const stripePaymentsAfterFirst = db.payments.filter((p) => p.stripeSessionId === sessionId);
    assert.equal(stripePaymentsAfterFirst.length, 1);

    // 7. Rejouer le même webhook -> idempotence stricte (aucun doublon, aucune double prolongation)
    const sigHeaderReplay = stripe.webhooks.generateTestHeaderString({
      payload: eventPayload,
      secret: process.env.STRIPE_WEBHOOK_SECRET!,
    });
    const replayRes = await fetch(`${baseUrl}/api/stripe/webhook`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'stripe-signature': sigHeaderReplay,
      },
      body: eventPayload,
    });
    assert.equal(replayRes.status, 200);
    assert.equal(db.payments.filter((p) => p.stripeSessionId === sessionId).length, 1);
    assert.equal(db.providers.find((p) => p.id === testProviderId)?.subscriptionEndAt, firstEndAt);

    // 8. Échec asynchrone ne doit pas créer d'abonnement validé
    const failedSessionId = 'cs_test_failed_999';
    const failPayload = JSON.stringify({
      id: 'evt_test_stripe_fail_1',
      object: 'event',
      type: 'checkout.session.async_payment_failed',
      data: {
        object: {
          id: failedSessionId,
          object: 'checkout.session',
          payment_status: 'unpaid',
          metadata: { userName: 'Moussa Diaspora' },
        },
      },
    });
    const failSig = stripe.webhooks.generateTestHeaderString({
      payload: failPayload,
      secret: process.env.STRIPE_WEBHOOK_SECRET!,
    });
    const failRes = await fetch(`${baseUrl}/api/stripe/webhook`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'stripe-signature': failSig,
      },
      body: failPayload,
    });
    assert.equal(failRes.status, 200);
    assert.equal(db.payments.filter((p) => p.stripeSessionId === failedSessionId).length, 0);

    // 9. Rejet d'un POST checkout sans authentification (401)
    const unauthCheckout = await fetch(`${baseUrl}/api/stripe/create-checkout-session`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ planId: '1S', currency: 'USD' }),
    });
    assert.equal(unauthCheckout.status, 401);

    console.log('ALL STRIPE CHECKOUT & WEBHOOK TESTS PASSED');
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
