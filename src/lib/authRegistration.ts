import {
  addDoc,
  collection,
  getDocs,
  limit,
  query,
  serverTimestamp,
  where,
} from 'firebase/firestore';
import { api, type AuthResponse } from './api.ts';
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

  const token = `nayotoken_${userId}_${Date.now()}`;
  const userAccount: UserAccount = {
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

  return {
    token,
    user: userAccount,
    provider: fallbackProvider,
    userId,
  };
}

export async function loginUserWithWhatsappAndSecretCode(
  identifier: string,
  secretCode: string
): Promise<AuthResponse> {
  const cleanId = identifier.trim();
  const cleanCode = secretCode.trim();

  if (!cleanId) {
    throw new Error('Veuillez saisir votre numéro WhatsApp, e-mail ou Matricule NAYOPRO.');
  }
  if (!/^\d{4}$/.test(cleanCode)) {
    throw new Error('Le Code Secret doit contenir exactement 4 chiffres.');
  }

  let profileData: Record<string, unknown> | null = null;
  let foundId = '';

  try {
    const qMat = query(collection(firestoreDb, 'users'), where('matricule', '==', cleanId.toUpperCase()), limit(1));
    const snapMat = await getDocs(qMat);
    if (!snapMat.empty) {
      profileData = snapMat.docs[0].data() as Record<string, unknown>;
      foundId = snapMat.docs[0].id;
    }

    if (!profileData) {
      const cleanPhoneSearch = cleanId.replace(/\s+/g, '');
      const qPhone = query(collection(firestoreDb, 'users'), where('telephone', '==', cleanPhoneSearch), limit(1));
      const snapPhone = await getDocs(qPhone);
      if (!snapPhone.empty) {
        profileData = snapPhone.docs[0].data() as Record<string, unknown>;
        foundId = snapPhone.docs[0].id;
      }
    }

    if (!profileData && cleanId.includes('@')) {
      const qEmail = query(collection(firestoreDb, 'users'), where('email', '==', cleanId.toLowerCase()), limit(1));
      const snapEmail = await getDocs(qEmail);
      if (!snapEmail.empty) {
        profileData = snapEmail.docs[0].data() as Record<string, unknown>;
        foundId = snapEmail.docs[0].id;
      }
    }
  } catch {
    // fallback api
  }

  if (!profileData || !foundId) {
    try {
      const apiRes = await api.codeLogin(cleanId, cleanCode);
      return apiRes;
    } catch {
      throw new Error('Compte introuvable. Vérifiez votre téléphone, e-mail ou Matricule.');
    }
  }

  const storedSecret = String(profileData.codeSecret || profileData.secretCode || '');
  if (storedSecret && storedSecret !== cleanCode) {
    throw new Error('Code Secret incorrect (4 chiffres).');
  }

  const nowIso = new Date().toISOString();
  const roleRaw = String(profileData.role || 'client').toUpperCase();
  const role: UserRole =
    roleRaw === 'ENTREPRISE'
      ? 'ENTREPRISE'
      : roleRaw === 'PRESTATAIRE'
        ? 'PRESTATAIRE'
        : 'CLIENT';

  const user: UserAccount = {
    id: foundId,
    role,
    name: String(profileData.nom || profileData.name || cleanId),
    email: String(profileData.email || ''),
    phone: String(profileData.telephone || profileData.phone || ''),
    whatsappVerified: Boolean(profileData.whatsappVerified),
    conditionsAccepted: true,
    province: String(profileData.province || 'Kinshasa'),
    commune: String(profileData.commune || 'Gombe'),
    matricule: profileData.matricule ? String(profileData.matricule) : 'NAYO-CL',
    suspended: Boolean(profileData.suspended),
    createdAt: typeof profileData.createdAt === 'string' ? profileData.createdAt : nowIso,
  };

  return {
    token: `nayotoken_${foundId}_${Date.now()}`,
    user,
    provider: null,
  };
}
