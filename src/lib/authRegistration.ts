import {
  addDoc,
  collection,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { api, setAuthToken, type AuthResponse } from './api.ts';
import { firestoreDb } from './firebase.ts';
import type {
  AccountCategory,
  DocumentAuthenticityResult,
  ExpertProfile,
  IdentityDocumentType,
  RegistrationAccountType,
  UserAccount,
  UserRole,
} from '../types.ts';
import { upsertAdminRegisteredAccount } from './adminLiveBridge.ts';
import { AI_PHOTO_REJECT_MESSAGE, type ProfilePhotoAuthenticityResult } from './documentAuthenticity.ts';

export interface WhatsappRegistrationInput {
  accountType: RegistrationAccountType;
  name: string;
  phone?: string;
  email?: string;
  countryCode?: string;
  province: string;
  commune: string;
  quartier?: string;
  avenue?: string;
  parcelNumber?: string;
  avatarDataUrl?: string;
  companyLogoDataUrl?: string;
  avatarAuthenticity?: ProfilePhotoAuthenticityResult;
  logoAuthenticity?: ProfilePhotoAuthenticityResult;
  secretCode: string;
  verificationToken?: string;
  otpVerified: boolean;
  conditionsAccepted: boolean;
  profession?: string;
  cvSummary?: string;
  departmentId?: string;
  canTravel?: boolean;
  gpsLat?: number;
  gpsLng?: number;
  companyCategory?: 'VENTE' | 'SERVICE' | 'RECRUTEMENT';
  description?: string;
  commercialOffer?: string;
  priceCdf?: number;
  websiteUrl?: string;
  addressExact?: string;
  idDocType?: IdentityDocumentType;
  idDocPhotoUrl?: string;
  authenticity?: DocumentAuthenticityResult;
  diplomaDocUrl?: string;
  diplomaAuthenticity?: DocumentAuthenticityResult;
}

function buildLocalMatricule(accountType: RegistrationAccountType): string {
  const prefix =
    accountType === 'ENTREPRISE'
      ? 'EN'
      : accountType === 'EXPERT'
        ? 'EX'
        : accountType === 'VENDEUR'
          ? 'VD'
          : accountType === 'FOURNISSEUR'
            ? 'FO'
            : accountType === 'CV'
              ? 'CV'
              : 'CL';
  const suffix = String(Date.now()).slice(-4);
  const rand = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `NAYO-${prefix}-${suffix}${rand}`;
}

export async function registerUserWithWhatsappThenFirestore(
  input: WhatsappRegistrationInput
): Promise<AuthResponse & { userId: string }> {
  const cleanName = input.name.trim();
  const cleanPhone = (input.phone || '').trim().replace(/\s+/g, '');
  const cleanEmail = (input.email || '').trim().toLowerCase();
  const cleanSecretCode = input.secretCode.trim();
  const cleanProvince = (input.province || 'Kinshasa').trim();
  const cleanCommune = (input.commune || 'Gombe').trim();

  if (cleanName.length < 2) {
    throw new Error('Veuillez saisir votre nom complet (min. 2 caractères).');
  }

  const hasPhoneInput = cleanPhone.length > 0;
  const hasEmailInput = cleanEmail.length > 0;

  if (!hasPhoneInput && !hasEmailInput) {
    throw new Error('Veuillez entrer votre téléphone ou votre e-mail');
  }
  if (hasPhoneInput && cleanPhone.replace(/\D/g, '').length < 8) {
    throw new Error('Veuillez saisir un numéro WhatsApp valide.');
  }
  if (hasEmailInput && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Veuillez saisir une adresse e-mail valide.');
  }
  if (!/^\d{4}$/.test(cleanSecretCode)) {
    throw new Error('Votre Code Secret doit contenir exactement 4 chiffres.');
  }
  if (!input.conditionsAccepted) {
    throw new Error('Veuillez accepter les Conditions NAYOPRO.');
  }

  const isProType =
    input.accountType === 'EXPERT' ||
    input.accountType === 'VENDEUR' ||
    input.accountType === 'FOURNISSEUR' ||
    input.accountType === 'ENTREPRISE';

  if (isProType) {
    if (!input.idDocType || !input.idDocPhotoUrl) {
      throw new Error(
        "Pièce d'identité obligatoire : sélectionnez un type de pièce et importez la photo pour activer votre compte."
      );
    }
    if (input.authenticity?.verdict === 'DOCUMENT_NON_AUTHENTIQUE') {
      throw new Error(
        'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL'
      );
    }
    if (
      input.accountType === 'EXPERT' &&
      input.diplomaDocUrl &&
      input.diplomaAuthenticity?.verdict === 'DOCUMENT_NON_AUTHENTIQUE'
    ) {
      throw new Error(
        'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL'
      );
    }
  }

  if (input.avatarAuthenticity?.isAiSuspected || input.logoAuthenticity?.isAiSuspected) {
    throw new Error(AI_PHOTO_REJECT_MESSAGE);
  }
  if (input.accountType === 'ENTREPRISE' && !input.companyLogoDataUrl && !input.avatarDataUrl) {
    throw new Error("Le logo de l'entreprise est obligatoire pour finaliser votre inscription ENTREPRISE.");
  }
  if (input.accountType === 'FOURNISSEUR' && !input.avatarDataUrl) {
    throw new Error('Votre photo personnelle est obligatoire pour finaliser votre inscription FOURNISSEUR.');
  }
  if (input.accountType === 'VENDEUR' && !input.avatarDataUrl) {
    throw new Error('Votre photo de profil est obligatoire pour finaliser votre inscription VENDEUR.');
  }
  if (input.accountType === 'EXPERT' && !input.avatarDataUrl) {
    throw new Error('Votre photo de profil est obligatoire pour finaliser votre inscription EXPERT.');
  }

  // Vérification unicité : 1 WhatsApp = 1 compte, 1 Email = 1 compte
  if (hasPhoneInput) {
    let duplicatePhoneFound = false;
    try {
      const qPhone = query(collection(firestoreDb, 'users'), where('telephone', '==', cleanPhone), limit(1));
      const snapPhone = await getDocs(qPhone);
      if (!snapPhone.empty) {
        duplicatePhoneFound = true;
      }
    } catch {
      // ignorer erreur réseau ponctuelle
    }
    if (duplicatePhoneFound) {
      throw new Error('Ce numéro WhatsApp est déjà utilisé par un compte NAYOPRO (1 WhatsApp = 1 compte).');
    }
  }

  if (hasEmailInput) {
    let duplicateEmailFound = false;
    try {
      const qEmail = query(collection(firestoreDb, 'users'), where('email', '==', cleanEmail), limit(1));
      const snapEmail = await getDocs(qEmail);
      if (!snapEmail.empty) {
        duplicateEmailFound = true;
      }
    } catch {
      // ignorer erreur réseau ponctuelle
    }
    if (duplicateEmailFound) {
      throw new Error('Cette adresse e-mail est déjà utilisée par un compte NAYOPRO (1 E-mail = 1 compte).');
    }
  }

  const localMatricule = buildLocalMatricule(input.accountType);
  const nowIso = new Date().toISOString();

  const role: UserRole =
    input.accountType === 'ENTREPRISE'
      ? 'ENTREPRISE'
      : input.accountType === 'CLIENT' || input.accountType === 'CV'
        ? 'CLIENT'
        : 'PRESTATAIRE';

  const accountCategory: AccountCategory | undefined =
    input.accountType === 'EXPERT' ||
    input.accountType === 'VENDEUR' ||
    input.accountType === 'FOURNISSEUR' ||
    input.accountType === 'ENTREPRISE'
      ? input.accountType
      : undefined;

  // Enregistrer dans Firestore exactement ce que l'utilisateur a rempli (téléphone et/ou e-mail)
  const userDocPayload: Record<string, unknown> = {
    nom: cleanName,
    ...(hasPhoneInput ? { telephone: cleanPhone } : {}),
    ...(hasEmailInput ? { email: cleanEmail } : {}),
    ...(input.countryCode ? { countryCode: input.countryCode.slice(0, 12) } : {}),
    codeSecret: cleanSecretCode,
    matricule: localMatricule,
    role: role.toLowerCase(),
    province: cleanProvince,
    commune: cleanCommune,
    status: 'EN ATTENTE',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  let docRef;
  try {
    docRef = await addDoc(collection(firestoreDb, 'users'), userDocPayload);
  } catch (err) {
    throw new Error(err instanceof Error ? err.message : 'Erreur lors de la création du document dans users.');
  }

  const userId = docRef.id;

  let fallbackProvider: ExpertProfile | null = null;
  if (accountCategory) {
    const providerPrefix =
      accountCategory === 'ENTREPRISE'
        ? 'comp'
        : accountCategory === 'VENDEUR'
          ? 'ven'
          : accountCategory === 'FOURNISSEUR'
            ? 'fou'
            : 'exp';
    fallbackProvider = {
      id: `${providerPrefix}-${userId}`,
      userId,
      accountType: role === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE',
      accountCategory,
      companyCategory: input.accountType === 'ENTREPRISE' ? input.companyCategory : undefined,
      matricule: localMatricule,
      name: cleanName,
      profession: input.profession?.trim() || 'Professionnel NAYOPRO',
      departmentId: input.departmentId || 'dept-01',
      province: cleanProvince,
      commune: cleanCommune,
      quartier: input.quartier?.trim() || undefined,
      currentProvince: cleanProvince,
      currentCommune: cleanCommune,
      zones: [cleanCommune],
      canTravel: input.canTravel,
      dispoNow: false,
      gpsLat: typeof input.gpsLat === 'number' ? input.gpsLat : null,
      gpsLng: typeof input.gpsLng === 'number' ? input.gpsLng : null,
      phone: cleanPhone,
      email: cleanEmail,
      priceCdf: typeof input.priceCdf === 'number' ? input.priceCdf : null,
      priceLabel:
        typeof input.priceCdf === 'number' && input.priceCdf > 0
          ? `${input.priceCdf.toLocaleString('fr-FR')} CDF`
          : 'Prix sur devis',
      websiteUrl: input.websiteUrl?.trim() || undefined,
      description: input.description?.trim() || `${cleanName} — ${cleanCommune} (${cleanProvince})`,
      verified:
        accountCategory === 'EXPERT' &&
        Boolean(input.diplomaDocUrl) &&
        input.diplomaAuthenticity?.verdict !== 'DOCUMENT_NON_AUTHENTIQUE',
      idVerified: false,
      whatsappVerified: Boolean(input.otpVerified),
      verificationTier:
        accountCategory === 'EXPERT' &&
        Boolean(input.diplomaDocUrl) &&
        input.diplomaAuthenticity?.verdict !== 'DOCUMENT_NON_AUTHENTIQUE'
          ? 'NIVEAU_2'
          : 'NIVEAU_1',
      availability: 'Disponible',
      rating: 0,
      reviewCount: 0,
      viewsCount: 0,
      requestsCount: 0,
      declaredRevenueCdf: 0,
      avatarKey: accountCategory === 'EXPERT' ? 'plombier' : 'entreprise',
      avatarDataUrl: input.avatarDataUrl || undefined,
      realizations: [],
      idDocumentDataUrl: input.idDocPhotoUrl,
      idDocType: input.idDocType,
      diplomaDocUrl: input.diplomaDocUrl,
      diplomaAutoVerified:
        accountCategory === 'EXPERT' &&
        Boolean(input.diplomaDocUrl) &&
        input.diplomaAuthenticity?.verdict !== 'DOCUMENT_NON_AUTHENTIQUE',
      subscriptionStatus: 'EN ATTENTE',
      subscriptionStartAt: null,
      subscriptionEndAt: null,
      createdAt: nowIso,
    };
  }

  let serverAuth: AuthResponse | null = null;
  try {
    serverAuth = await api.register({
      name: cleanName,
      phone: cleanPhone || undefined,
      email: cleanEmail || undefined,
      province: cleanProvince,
      commune: cleanCommune,
      quartier: input.quartier?.trim() || undefined,
      avenue: input.avenue?.trim() || undefined,
      parcelNumber: input.parcelNumber?.trim() || undefined,
      addressExact: input.addressExact?.trim() || undefined,
      secretCode: cleanSecretCode,
      conditionsAccepted: true,
      accountChoice: input.accountType,
      profession: input.profession?.trim() || undefined,
      cvSummary: input.cvSummary?.trim() || undefined,
      departmentId: input.departmentId,
      canTravel: input.canTravel,
      gpsLat: input.gpsLat,
      gpsLng: input.gpsLng,
      avatarDataUrl: input.avatarDataUrl || undefined,
      companyLogoDataUrl: input.companyLogoDataUrl || undefined,
      avatarAuthenticity: input.avatarAuthenticity,
      logoAuthenticity: input.logoAuthenticity,
      idDocType: input.idDocType,
      idDocPhotoUrl: input.idDocPhotoUrl,
      documentAuthenticity: input.authenticity,
      diplomaDocUrl: input.diplomaDocUrl,
      diplomaAuthenticity: input.diplomaAuthenticity,
      description: input.description?.trim() || undefined,
    });
  } catch {
    try {
      const fallback = await api.codeLogin(cleanPhone || cleanEmail || localMatricule, cleanSecretCode);
      if (fallback.requires2FA) {
        throw new Error('Double vérification 2FA requise pour le compte Boss.');
      }
      serverAuth = fallback.token && fallback.user ? (fallback as AuthResponse) : null;
    } catch (fallbackErr) {
      if (fallbackErr instanceof Error && fallbackErr.message.includes('2FA')) {
        throw fallbackErr;
      }
      serverAuth = null;
    }
  }

  const token = serverAuth?.token || '';
  if (!token) {
    throw new Error('Impossible d’initialiser votre session sécurisée sur le serveur. Veuillez vous reconnecter.');
  }
  const userAccount: UserAccount = serverAuth?.user
    ? {
        ...serverAuth.user,
        avatarDataUrl: serverAuth.user.avatarDataUrl || input.avatarDataUrl || undefined,
        companyLogoDataUrl:
          serverAuth.user.companyLogoDataUrl ||
          input.companyLogoDataUrl ||
          (input.accountType === 'ENTREPRISE' ? input.avatarDataUrl || undefined : undefined),
      }
    : {
    id: userId,
    role,
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    countryCode: input.countryCode,
    whatsappVerified: Boolean(input.otpVerified),
    hasSecretCode: true,
    conditionsAccepted: true,
    conditionsAcceptedAt: nowIso,
    province: cleanProvince,
    commune: cleanCommune,
    quartier: input.quartier?.trim() || undefined,
    avenue: input.avenue?.trim() || undefined,
    parcelNumber: input.parcelNumber?.trim() || undefined,
    currentProvince: cleanProvince,
    currentCommune: cleanCommune,
    canTravel: input.canTravel,
    gpsLat: typeof input.gpsLat === 'number' ? input.gpsLat : null,
    gpsLng: typeof input.gpsLng === 'number' ? input.gpsLng : null,
    avatarDataUrl: input.avatarDataUrl || undefined,
    matricule: localMatricule,
    jobMatricule: input.accountType === 'CV' ? localMatricule : undefined,
    jobStatus: input.accountType === 'CV' ? 'EN ATTENTE' : undefined,
    cvSummary: input.cvSummary?.trim() || undefined,
    providerId: fallbackProvider?.id,
    companyId: input.accountType === 'ENTREPRISE' ? fallbackProvider?.id : undefined,
    suspended: false,
    lastActiveAt: nowIso,
    createdAt: nowIso,
  };

  try {
    const roleTypeAdmin =
      input.accountType === 'ENTREPRISE'
        ? 'ENTREPRISE'
        : input.accountType === 'EXPERT'
          ? 'EXPERT'
          : input.accountType === 'VENDEUR'
            ? 'VENDEUR'
            : input.accountType === 'FOURNISSEUR'
              ? 'FOURNISSEUR'
              : 'CLIENT';
    upsertAdminRegisteredAccount({
      id: userId,
      roleType: roleTypeAdmin,
      name: cleanName,
      phone: cleanPhone,
      email: cleanEmail,
      category: input.accountType,
      province: cleanProvince,
      commune: cleanCommune,
      matricule: localMatricule,
      secretCode: cleanSecretCode,
      status: 'ACTIF',
      walletActivated: true,
      createdAt: nowIso,
    });
  } catch {}

  // Soumettre le dossier de vérification d'identité au serveur NAYOpro pour visibilité immédiate côté Patron
  if (isProType && input.idDocPhotoUrl && input.idDocType) {
    api
      .submitIdentityVerification({
        userId,
        providerId: fallbackProvider?.id,
        matricule: localMatricule,
        fullName: cleanName,
        phone: cleanPhone,
        email: cleanEmail || undefined,
        accountType: input.accountType as 'EXPERT' | 'VENDEUR' | 'FOURNISSEUR' | 'ENTREPRISE',
        province: cleanProvince,
        commune: cleanCommune,
        addressExact:
          input.addressExact?.trim() ||
          [input.quartier, input.avenue, input.parcelNumber].filter(Boolean).join(', ') ||
          undefined,
        idDocType: input.idDocType,
        idDocPhotoUrl: input.idDocPhotoUrl,
        diplomaDocUrl: input.diplomaDocUrl,
        diplomaAutoVerified:
          input.accountType === 'EXPERT' &&
          Boolean(input.diplomaDocUrl) &&
          input.diplomaAuthenticity?.verdict !== 'DOCUMENT_NON_AUTHENTIQUE',
        authenticity: input.authenticity,
      })
      .catch(() => {});
  }

  setAuthToken(token);
  return {
    token,
    user: userAccount,
    provider: serverAuth?.provider || fallbackProvider,
    userId: userAccount.id,
  };
}

export type CodeLoginResult = Partial<AuthResponse> & {
  requires2FA?: boolean;
  challengeId?: string;
  channel?: 'whatsapp' | 'email' | 'sms' | 'screen';
  expiresInSec?: number;
  deliveryStatus?: string;
  emailMasked?: string;
  phoneMasked?: string;
  requesterLocation?: {
    ip: string;
    isTest: boolean;
    countryCode: string;
    countryName: string;
    city: string;
    displayLabel: string;
  };
  bossScreenCode?: string;
  notice?: string;
};

export async function loginUserWithWhatsappAndSecretCode(
  identifier: string,
  secretCode: string,
  channel: 'whatsapp' | 'email' | 'sms' = 'whatsapp'
): Promise<CodeLoginResult> {
  const cleanId = identifier.trim();
  const cleanCode = secretCode.trim();

  if (!cleanId) {
    throw new Error('Veuillez saisir votre numéro WhatsApp (243... ou +243...), e-mail ou Matricule NAYOPRO.');
  }
  if (!/^\d{4}$/.test(cleanCode)) {
    throw new Error('Le Code Secret doit contenir exactement 4 chiffres.');
  }

  // Toujours passer par le serveur NAYOpro (vérifie db.users ET Firestore `users`).
  // Si c'est le Boss, le serveur exige OBLIGATOIREMENT le code 2FA à 6 chiffres avant d'émettre le jeton.
  try {
    const apiRes = await api.codeLogin(cleanId, cleanCode, channel);
    if (apiRes.requires2FA && apiRes.challengeId) {
      return apiRes;
    }
    if (apiRes.token) {
      setAuthToken(apiRes.token);
    }
    return apiRes;
  } catch (serverErr) {
    const msg = serverErr instanceof Error ? serverErr.message : '';
    if (
      msg.includes('Code Secret incorrect') ||
      msg.includes('Identifiant ou Code Secret incorrect') ||
      msg.includes('bloqué') ||
      msg.includes('3 tentatives')
    ) {
      throw serverErr;
    }
    throw new Error(msg || 'Compte introuvable ou serveur indisponible. Vérifiez votre téléphone, e-mail ou Matricule.');
  }
}
