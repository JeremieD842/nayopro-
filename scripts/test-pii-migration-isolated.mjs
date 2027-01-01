#!/usr/bin/env node
/**
 * Test isolé de migration des champs privés (experts / entreprises)
 * Exécuté EXCLUSIVEMENT sur des données fictives dans /tmp.
 * Ne lit ni ne modifie JAMAIS data/nayopro-db.json ni Firestore réel.
 */
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PRIVATE_FIELDS = [
  'phone',
  'telephone',
  'whatsapp',
  'email',
  'idDocumentDataUrl',
  'regulatedCertDataUrl',
  'diplomaDocUrl',
  'verificationVideoDataUrl',
  'idDocPhotoUrl',
  'avenue',
  'parcelNumber',
  'address',
  'voterCardRef',
];

function computeSha256(obj) {
  const ordered = {};
  for (const k of Object.keys(obj).sort()) {
    ordered[k] = obj[k];
  }
  return crypto.createHash('sha256').update(JSON.stringify(ordered)).digest('hex');
}

function extractPrivateFields(doc) {
  const extracted = {};
  for (const f of PRIVATE_FIELDS) {
    if (doc[f] !== undefined && doc[f] !== null && String(doc[f]).trim() !== '') {
      extracted[f] = doc[f];
    }
  }
  return extracted;
}

function countPrivateExposure(docs) {
  let affected = 0;
  const fieldCounts = {};
  for (const doc of docs) {
    const priv = extractPrivateFields(doc);
    const keys = Object.keys(priv);
    if (keys.length === 0) continue;
    affected += 1;
    for (const k of keys) fieldCounts[k] = (fieldCounts[k] || 0) + 1;
  }
  return { totalDocs: docs.length, affectedDocs: affected, fieldCounts };
}

function migrateCollection(publicDocs, privateStore, collectionName) {
  const migratedIds = [];
  for (const doc of publicDocs) {
    const priv = extractPrivateFields(doc);
    if (Object.keys(priv).length === 0) continue;

    // 1. Copie vers le document privé (sans toucher au document public)
    const checksum = computeSha256(priv);
    privateStore[doc.id] = {
      id: doc.id,
      ownerUid: doc.ownerUid || null,
      sourceCollection: collectionName,
      sourceDocId: doc.id,
      payloadSha256: checksum,
      migratedAt: new Date().toISOString(),
      data: { ...priv },
    };

    // 2. Vérification d'intégrité AVANT tout retrait du document public
    const saved = privateStore[doc.id];
    assert.ok(saved && saved.data, `Échec de lecture du document privé ${doc.id}`);
    assert.equal(
      computeSha256(saved.data),
      checksum,
      `Empreinte SHA-256 invalide pour ${doc.id} — retrait annulé`
    );
    for (const [k, v] of Object.entries(priv)) {
      assert.deepEqual(saved.data[k], v, `Perte de champ ${k} détectée pour ${doc.id}`);
    }

    // 3. Retrait des champs privés du document public uniquement après vérification
    for (const k of Object.keys(priv)) {
      delete doc[k];
    }
    migratedIds.push(doc.id);
  }
  return migratedIds;
}

function rollbackCollection(publicDocs, privateStore) {
  let restored = 0;
  for (const doc of publicDocs) {
    const privDoc = privateStore[doc.id];
    if (!privDoc) continue;
    assert.equal(
      computeSha256(privDoc.data),
      privDoc.payloadSha256,
      `Empreinte privée corrompue lors du rollback pour ${doc.id}`
    );
    Object.assign(doc, privDoc.data);
    restored += 1;
  }
  return restored;
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nayopro-pii-migration-test-'));
try {
  // Données synthétiques fictives uniquement
  const fixture = {
    experts: [
      {
        id: 'exp_test_001',
        ownerUid: 'uid_exp_001',
        name: 'Expert Test Alpha',
        category: 'Électricien',
        commune: 'Gombe',
        subscriptionStatus: 'ACTIF',
        phone: '+243800000001',
        whatsapp: '+243800000001',
        email: 'alpha.test@example.invalid',
        address: '10 Avenue Test',
        idDocPhotoUrl: 'data:image/png;base64,iVBORw0KGgo=',
      },
      {
        id: 'exp_test_002',
        ownerUid: 'uid_exp_002',
        name: 'Expert Test Beta',
        category: 'Plombier',
        commune: 'Ngaliema',
        subscriptionStatus: 'ACTIF',
      },
    ],
    entreprises: [
      {
        id: 'ent_test_001',
        ownerUid: 'uid_ent_001',
        name: 'Entreprise Test Gamma',
        category: 'BTP',
        commune: 'Limete',
        subscriptionStatus: 'ACTIF',
        telephone: '+243800000002',
        email: 'gamma.test@example.invalid',
        voterCardRef: 'TEST-KYC-001',
      },
    ],
  };

  const backupPath = path.join(tmpDir, 'backup-before.json');
  fs.writeFileSync(backupPath, JSON.stringify(fixture, null, 2), 'utf8');
  const backupSnapshot = JSON.parse(fs.readFileSync(backupPath, 'utf8'));

  const beforeReport = {
    experts: countPrivateExposure(fixture.experts),
    entreprises: countPrivateExposure(fixture.entreprises),
  };
  assert.equal(beforeReport.experts.affectedDocs, 1);
  assert.equal(beforeReport.entreprises.affectedDocs, 1);

  const privateExperts = {};
  const privateEntreprises = {};

  const migratedExperts = migrateCollection(fixture.experts, privateExperts, 'experts');
  const migratedEntreprises = migrateCollection(fixture.entreprises, privateEntreprises, 'entreprises');

  // Sauvegarde simulée après migration dans /tmp
  const afterPath = path.join(tmpDir, 'after-migration.json');
  fs.writeFileSync(
    afterPath,
    JSON.stringify({ public: fixture, privateExperts, privateEntreprises }, null, 2),
    'utf8'
  );

  const afterReport = {
    experts: countPrivateExposure(fixture.experts),
    entreprises: countPrivateExposure(fixture.entreprises),
  };

  // Vérifications strictes : 0 PII publique résiduelle, 100 % préservé en privé
  assert.equal(afterReport.experts.affectedDocs, 0);
  assert.equal(afterReport.entreprises.affectedDocs, 0);
  assert.equal(privateExperts.exp_test_001.data.phone, '+243800000001');
  assert.equal(privateExperts.exp_test_001.data.email, 'alpha.test@example.invalid');
  assert.equal(privateEntreprises.ent_test_001.data.telephone, '+243800000002');
  assert.equal(privateEntreprises.ent_test_001.data.email, 'gamma.test@example.invalid');
  assert.equal(migratedExperts.length, 1);
  assert.equal(migratedEntreprises.length, 1);

  // Test du rollback complet
  const restoredExperts = rollbackCollection(fixture.experts, privateExperts);
  const restoredEntreprises = rollbackCollection(fixture.entreprises, privateEntreprises);
  assert.equal(restoredExperts, 1);
  assert.equal(restoredEntreprises, 1);
  assert.deepEqual(fixture, backupSnapshot, 'Le rollback doit restaurer exactement les données initiales');

  // Vérification que la copie privée n'est PAS supprimée avant contrôle
  assert.ok(privateExperts.exp_test_001.data.phone);
  assert.ok(privateEntreprises.ent_test_001.data.email);

  console.log(
    JSON.stringify(
      {
        status: 'PASS',
        isolatedTempDirUsed: true,
        realDataTouched: false,
        beforeReport,
        afterReport,
        migratedPrivateDocs: {
          experts_private: Object.keys(privateExperts).length,
          entreprises_private: Object.keys(privateEntreprises).length,
        },
        phoneAndEmailPreserved: true,
        rollbackExactMatch: true,
      },
      null,
      2
    )
  );
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
