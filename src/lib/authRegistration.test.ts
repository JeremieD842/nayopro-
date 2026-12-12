import assert from 'node:assert/strict';
import {
  registerUserWithWhatsappThenFirestore,
} from './authRegistration.ts';

async function runTests() {
  // 1. Both phone and email empty -> exact required error message
  await assert.rejects(
    () =>
      registerUserWithWhatsappThenFirestore({
        accountType: 'CLIENT',
        name: 'Test User',
        province: 'Kinshasa',
        commune: 'Gombe',
        secretCode: '1234',
        otpVerified: false,
        conditionsAccepted: true,
      }),
    /Veuillez entrer votre téléphone ou votre e-mail/
  );

  // 2. Invalid email format when email provided without phone
  await assert.rejects(
    () =>
      registerUserWithWhatsappThenFirestore({
        accountType: 'CLIENT',
        name: 'Test User',
        email: 'email-invalide',
        province: 'Kinshasa',
        commune: 'Gombe',
        secretCode: '1234',
        otpVerified: false,
        conditionsAccepted: true,
      }),
    /adresse e-mail valide/
  );

  // 3. Invalid phone when phone provided without email
  await assert.rejects(
    () =>
      registerUserWithWhatsappThenFirestore({
        accountType: 'CLIENT',
        name: 'Test User',
        phone: '1234',
        province: 'Kinshasa',
        commune: 'Gombe',
        secretCode: '1234',
        otpVerified: false,
        conditionsAccepted: true,
      }),
    /numéro WhatsApp valide/
  );

  // 4. Email-only succeeds past contact validation (reaches secretCode check without requiring phone)
  await assert.rejects(
    () =>
      registerUserWithWhatsappThenFirestore({
        accountType: 'CLIENT',
        name: 'Test User',
        email: 'user@nayopro.pro',
        province: 'Kinshasa',
        commune: 'Gombe',
        secretCode: '123',
        otpVerified: false,
        conditionsAccepted: true,
      }),
    /exactement 4 chiffres/
  );

  // 5. Phone-only succeeds past contact validation (reaches secretCode check without requiring email)
  await assert.rejects(
    () =>
      registerUserWithWhatsappThenFirestore({
        accountType: 'CLIENT',
        name: 'Test User',
        phone: '+243812345678',
        province: 'Kinshasa',
        commune: 'Gombe',
        secretCode: '123', // invalid 3 digits
        otpVerified: false,
        conditionsAccepted: true,
      }),
    /exactement 4 chiffres/
  );

  console.log('ALL authRegistration tests passed (phone OR email + 4-digit code)');
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
