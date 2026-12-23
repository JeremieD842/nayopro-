import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isSamePhoneNumber, normalizeBossPhoneDigits } from '../shared/boss.ts';
import { NAYO_PERMANENT_RULES } from '../shared/permanentRules.ts';
import { normalizeKinshasaPhone } from '../src/lib/geo.ts';

const ROOT = process.cwd();

function readText(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function walkFiles(dir: string): string[] {
  const results: string[] = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

function checkRule1UnitNormalization() {
  const variants = [
    '0812345678',
    '812345678',
    '243812345678',
    '+243812345678',
    '+243 081 234 5678',
    '00243812345678',
  ];
  for (const v of variants) {
    assert.equal(normalizeKinshasaPhone(v), '243812345678', `normalizeKinshasaPhone failed for ${v}`);
    assert.equal(normalizeBossPhoneDigits(v), '243812345678', `normalizeBossPhoneDigits failed for ${v}`);
    assert.equal(isSamePhoneNumber(variants[0], v), true, `isSamePhoneNumber failed for ${v}`);
  }
  const variants818 = ['0818123456', '818123456', '243818123456', '+243818123456'];
  for (const v of variants818) {
    assert.equal(normalizeKinshasaPhone(v), '243818123456', `818 normalization failed for ${v}`);
    assert.equal(isSamePhoneNumber('818123456', v), true, `818 equivalence failed for ${v}`);
  }
  console.log('✓ Règle 1 (Unitaire) : Normalisation téléphone 081 / 818 / 243 / +243 validée.');
}

function checkRule2NoCheckFinal7InProd() {
  assert.equal(NAYO_PERMANENT_RULES.NO_CHECK_FINAL_7_IN_PROD, true);
  assert.equal(
    fs.existsSync(path.join(ROOT, 'src/components/AdminCheckFinal7Panel.tsx')),
    false,
    'AdminCheckFinal7Panel.tsx ne doit JAMAIS exister en production'
  );
  const forbidden = [/Check Final 7/i, /AdminCheckFinal7/i, /Lancer Check Final/i];
  for (const file of [...walkFiles(path.join(ROOT, 'src')), ...walkFiles(path.join(ROOT, 'server'))]) {
    const content = fs.readFileSync(file, 'utf8');
    for (const pat of forbidden) {
      assert.equal(
        pat.test(content),
        false,
        `Bouton/outil de test interdit (${pat}) détecté dans ${path.relative(ROOT, file)}`
      );
    }
  }
  console.log('✓ Règle 2 : Aucune trace de « Check Final 7 / Audit en direct » en production.');
}

function checkRule3AdminCommunauteAlwaysVisible() {
  assert.equal(NAYO_PERMANENT_RULES.ADMIN_COMMUNAUTE_TAB_ALWAYS_VISIBLE, true);
  const shared = readText('src/components/admin/AdminShared.ts');
  const dash = readText('src/components/AdminDashboard.tsx');
  const bossPower = readText('src/components/AdminBossPowerPanel.tsx');

  assert.match(shared, /'communaute-admin'/);
  assert.match(dash, /'communaute-admin'/);
  assert.match(dash, /menu === 'communaute-admin'/);
  assert.match(bossPower, /useState<AdminTabSelection>\('communaute_hub'\)/);
  assert.match(bossPower, /id="btn-admin-voir-communaute"/);
  assert.match(bossPower, />[\s\S]*Communauté[\s\S]*<\/button>/);
  console.log('✓ Règle 3 : Onglet « Communauté » toujours visible dans AdminDashboard & AdminBossPowerPanel.');
}

function checkRule4CielOuvertManualOnly() {
  assert.equal(NAYO_PERMANENT_RULES.CIEL_OUVERT_MANUAL_CLICK_ONLY, true);
  const store = readText('server/store.ts');
  const founder = readText('src/components/FounderAdminPanel.tsx');
  const autoUpdate = readText('src/lib/appAutoUpdate.ts');
  const app = readText('src/App.tsx');

  assert.match(store, /export function getDefaultCielOuvertSchedule[\s\S]*enabled:\s*false[\s\S]*mode:\s*'FERME'/);
  assert.match(founder, /saved !== 'ciel-ouvert'/);
  assert.match(autoUpdate, /page !== 'ciel-ouvert'/);
  assert.match(app, /if \(isHiddenAdminUrl\(nextPath\)\)[\s\S]*if \(nextHash === '#ciel-ouvert'\)/);
  console.log('✓ Règle 4 (Code) : Ciel Ouvert / Marché jamais activé automatiquement au chargement / actualisation.');
}

function checkRule5CameraCaptureVsGallery() {
  assert.equal(NAYO_PERMANENT_RULES.CAMERA_CAPTURE_SEPARATE_FROM_GALLERY, true);

  const srcFiles = walkFiles(path.join(ROOT, 'src'));
  for (const file of srcFiles) {
    const content = fs.readFileSync(file, 'utf8');
    const rel = path.relative(ROOT, file);
    assert.equal(
      /capture\s*=\s*["'](?:user|environment)["']/.test(content),
      false,
      `Ancien attribut capture="user|environment" détecté dans ${rel} (utiliser capture="camera")`
    );
    assert.equal(
      /capture=\{[^}]*['"](?:user|environment)['"][^}]*\}/.test(
        content.replace(/as unknown as 'environment'/g, '')
      ),
      false,
      `Expression capture="user|environment" détectée dans ${rel}`
    );
  }

  const targetFiles = [
    'src/components/ProfileAuthView.tsx',
    'src/components/CielOuvertMarketView.tsx',
    'src/components/ProblemPhotoModal.tsx',
    'src/components/ExpertsView.tsx',
  ];

  for (const rel of targetFiles) {
    const content = readText(rel);
    // Vérifier qu'aucun input avec capture n'utilise image/jpeg,image/png,image/webp
    assert.equal(
      /<input[\s\S]{0,250}accept="image\/jpeg,image\/png,image\/webp"[\s\S]{0,120}capture=/.test(content),
      false,
      `MIME list avec capture détecté dans ${rel} (utiliser accept="image/*")`
    );

    // Extraire tous les blocs <label>...</label>
    const labelBlocks = content.match(/<label\b[\s\S]*?<\/label>/g) || [];
    const cameraLabels = labelBlocks.filter((blk) => blk.includes('Prendre une photo') && blk.includes('<input'));
    const galleryLabels = labelBlocks.filter((blk) => blk.includes('Galerie') && blk.includes('<input'));

    if (rel !== 'src/components/ExpertsView.tsx') {
      assert.equal(cameraLabels.length > 0, true, `Bouton "Prendre une photo" manquant dans ${rel}`);
      assert.equal(galleryLabels.length > 0, true, `Bouton "Galerie" manquant dans ${rel}`);
    } else {
      assert.equal(cameraLabels.length > 0 || content.includes("capture={'camera'"), true, `Caméra manquante dans ${rel}`);
      assert.equal(galleryLabels.length > 0, true, `Bouton "Galerie" manquant dans ${rel}`);
    }

    for (const blk of cameraLabels) {
      assert.match(blk, /accept="image\/\*"/, `Bouton caméra sans accept="image/*" dans ${rel}`);
      assert.match(blk, /capture=\{['"]camera['"]/, `Bouton caméra sans capture="camera" dans ${rel}`);
      assert.match(blk, /className="sr-only"/, `Input caméra doit utiliser sr-only dans <label> (${rel})`);
    }
    for (const blk of galleryLabels) {
      assert.match(blk, /accept="image\/\*"/, `Bouton galerie sans accept="image/*" dans ${rel}`);
      assert.equal(/capture=/.test(blk), false, `Bouton galerie NE DOIT PAS avoir capture dans ${rel}`);
      assert.match(blk, /className="sr-only"/, `Input galerie doit utiliser sr-only dans <label> (${rel})`);
    }
  }

  console.log('✓ Règle 5 : Boutons « Prendre une photo » (capture="camera" + accept="image/*") et « Galerie » (accept="image/*" sans capture) vérifiés partout.');
}

async function checkLiveEndToEnd(baseUrl: string) {
  const suffix = String(Date.now()).slice(-6);
  const testAccounts = [
    {
      label: 'Compte 1 (081...)',
      digits9: `81${suffix}1`.slice(0, 9),
      registerFormat: `0${`81${suffix}1`.slice(0, 9)}`,
      name: `Test Reg ${suffix} Un`,
      secretCode: '1357',
    },
    {
      label: 'Compte 2 (818...)',
      digits9: `818${suffix}`.slice(0, 9),
      registerFormat: `818${suffix}`.slice(0, 9),
      name: `Test Reg ${suffix} Deux`,
      secretCode: '2468',
    },
    {
      label: 'Compte 3 (243...)',
      digits9: `89${suffix}3`.slice(0, 9),
      registerFormat: `243${`89${suffix}3`.slice(0, 9)}`,
      name: `Test Reg ${suffix} Trois`,
      secretCode: '3579',
    },
  ];

  // 1. Vérifier que Ciel Ouvert est fermé par défaut via /api/public/bootstrap
  const bootRes = await fetch(`${baseUrl}/api/public/bootstrap`);
  assert.equal(bootRes.ok, true, '/api/public/bootstrap doit répondre 200');
  const bootJson = (await bootRes.json()) as {
    cielOuvert?: { isOpen?: boolean; schedule?: { enabled?: boolean; mode?: string } };
  };
  if (bootJson.cielOuvert) {
    assert.equal(
      Boolean(bootJson.cielOuvert.schedule?.enabled === false || bootJson.cielOuvert.isOpen === false),
      true,
      'Ciel Ouvert ne doit pas être activé seul par défaut'
    );
  }

  // 2. Tester inscription + unicité + connexion multi-formats pour 3 comptes distincts
  for (const acc of testAccounts) {
    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: acc.name,
        phone: acc.registerFormat,
        province: 'Kinshasa',
        commune: 'Gombe',
        secretCode: acc.secretCode,
        conditionsAccepted: true,
        accountChoice: 'CLIENT',
      }),
    });
    const regJson = (await regRes.json()) as { token?: string; user?: { id?: string; phone?: string }; error?: string };
    assert.equal(regRes.status, 201, `Inscription échouée pour ${acc.label}: ${regJson.error}`);
    assert.equal(regJson.user?.phone, `+243${acc.digits9}`, `Téléphone stocké non normalisé pour ${acc.label}`);

    // Vérifier qu'une réinscription avec +243... renvoie 409 (même compte)
    const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: `${acc.name} Dup`,
        phone: `+243${acc.digits9}`,
        province: 'Kinshasa',
        commune: 'Gombe',
        secretCode: acc.secretCode,
        conditionsAccepted: true,
        accountChoice: 'CLIENT',
      }),
    });
    assert.equal(dupRes.status, 409, `Doublon non bloqué pour +243${acc.digits9}`);

    // Tester connexion dans les 4 formats : 081.../0..., 818.../8..., 243..., +243...
    const loginFormats = [
      `0${acc.digits9}`,
      acc.digits9,
      `243${acc.digits9}`,
      `+243${acc.digits9}`,
    ];
    for (const fmt of loginFormats) {
      const codeLoginRes = await fetch(`${baseUrl}/api/auth/code-login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: fmt, secretCode: acc.secretCode }),
      });
      const codeLoginJson = (await codeLoginRes.json()) as { token?: string; user?: { id?: string }; error?: string };
      assert.equal(codeLoginRes.status, 200, `code-login échoué pour ${acc.label} avec format "${fmt}": ${codeLoginJson.error}`);
      assert.equal(codeLoginJson.user?.id, regJson.user?.id, `Mauvais compte connecté pour "${fmt}"`);

      const passLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: fmt, password: acc.secretCode }),
      });
      const passLoginJson = (await passLoginRes.json()) as { token?: string; user?: { id?: string }; error?: string };
      assert.equal(passLoginRes.status, 200, `login échoué pour ${acc.label} avec format "${fmt}": ${passLoginJson.error}`);
      assert.equal(passLoginJson.user?.id, regJson.user?.id, `Mauvais compte sur /login pour "${fmt}"`);
    }
    console.log(`✓ ${acc.label} : Inscription + détection doublon + connexion 4 formats (0 / local9 / 243 / +243) OK.`);
  }
}

async function main() {
  console.log('=== TEST DE NON-RÉGRESSION NAYO PRO (5 RÈGLES PERMANENTES) ===');
  checkRule1UnitNormalization();
  checkRule2NoCheckFinal7InProd();
  checkRule3AdminCommunauteAlwaysVisible();
  checkRule4CielOuvertManualOnly();
  checkRule5CameraCaptureVsGallery();

  const liveUrl = process.env.NAYO_TEST_URL?.trim();
  if (liveUrl) {
    await checkLiveEndToEnd(liveUrl.replace(/\/$/, ''));
  }
  console.log('=== TOUTES LES 5 RÈGLES PERMANENTES SONT 100% VALIDÉES ===');
}

main().catch((err) => {
  console.error('❌ ÉCHEC TEST DE NON-RÉGRESSION :', err);
  process.exit(1);
});
