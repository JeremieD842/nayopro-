import assert from 'node:assert/strict';
import {
  OFFICIAL_RECEIVING_PHONE_ERROR,
  isMatriculePattern,
  isOfficialReceivingNumber,
  isValidMobileMoneyPhone,
  normalizeMobileMoneyDigits,
  sanitizePayerNameForPrefill,
  sanitizePayerPhoneForPrefill,
  validatePayerIdentity,
} from '../shared/paymentValidation.ts';

// 1. Normalization
assert.equal(normalizeMobileMoneyDigits('+243 85 35 96 856'), '243853596856');
assert.equal(normalizeMobileMoneyDigits('0853596856'), '243853596856');
assert.equal(normalizeMobileMoneyDigits('821338794'), '243821338794');
assert.equal(normalizeMobileMoneyDigits('00243 082 13 38 794'), '243821338794');

// 2. Matricule detection
assert.equal(isMatriculePattern('NAYO-CL-0022'), true);
assert.equal(isMatriculePattern('NAYO-EX-0025'), true);
assert.equal(isMatriculePattern('nayo_vd_0007'), true);
assert.equal(isMatriculePattern('Jean Kabamba'), false);
assert.equal(isMatriculePattern('Jérémie Dimbele'), false);

// 3. Pre-fill sanitizer strips matricules and official Boss receiving numbers
assert.equal(sanitizePayerNameForPrefill('NAYO-CL-0022'), '');
assert.equal(sanitizePayerNameForPrefill('NAYO-EX-0025'), '');
assert.equal(sanitizePayerNameForPrefill('Client NAYOPRO'), '');
assert.equal(sanitizePayerNameForPrefill('Jean Kabamba'), 'Jean Kabamba');

assert.equal(sanitizePayerPhoneForPrefill('+243 85 35 96 856'), '');
assert.equal(sanitizePayerPhoneForPrefill('0853596856'), '');
assert.equal(sanitizePayerPhoneForPrefill('+243 82 13 38 794'), '');
assert.equal(sanitizePayerPhoneForPrefill('+243 81 234 56 78'), '+243 81 234 56 78');

// 4. Custom dynamic receiving number from Admin paymentNumbers
const customNums = [{ phone: '+243 97 11 22 333', enabled: true }];
assert.equal(isOfficialReceivingNumber('0971122333', customNums), true);
assert.equal(sanitizePayerPhoneForPrefill('+243971122333', customNums), '');

// 5. Validation blocks matricule name and official receiving numbers with exact message
const matriculeCheck = validatePayerIdentity({
  fullName: 'NAYO-CL-0022',
  phone: '+243 81 234 56 78',
});
assert.equal(matriculeCheck.ok, false);
assert.match(matriculeCheck.message || '', /matricule/i);

const officialPhoneCheck = validatePayerIdentity({
  fullName: 'Jean Kabamba',
  phone: '+243 85 35 96 856',
});
assert.equal(officialPhoneCheck.ok, false);
assert.equal(officialPhoneCheck.message, OFFICIAL_RECEIVING_PHONE_ERROR);

const officialMpesaLocalCheck = validatePayerIdentity({
  fullName: 'Jean Kabamba',
  phone: '0821338794',
});
assert.equal(officialMpesaLocalCheck.ok, false);
assert.equal(officialMpesaLocalCheck.message, OFFICIAL_RECEIVING_PHONE_ERROR);

const badPhoneCheck = validatePayerIdentity({
  fullName: 'Jean Kabamba',
  phone: '+243 12 34',
});
assert.equal(badPhoneCheck.ok, false);
assert.equal(isValidMobileMoneyPhone('+243 12 34'), false);

// 6. Valid Congolese payer passes
const validCheck = validatePayerIdentity({
  fullName: 'Jean Kabamba',
  phone: '0812345678',
});
assert.equal(validCheck.ok, true);
assert.equal(validCheck.cleanName, 'Jean Kabamba');
assert.equal(validCheck.normalizedPhone, '+243812345678');

// 7. Phone-only mode (screenshot/market flow) still blocks official receiving numbers
const phoneOnlyOfficial = validatePayerIdentity({
  phone: '+243 85 35 96 856',
  requireName: false,
});
assert.equal(phoneOnlyOfficial.ok, false);
assert.equal(phoneOnlyOfficial.phoneError, OFFICIAL_RECEIVING_PHONE_ERROR);

console.log('paymentValidation.test.ts: PASS');
