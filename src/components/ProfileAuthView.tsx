import React, { useEffect, useRef, useState } from 'react';
import { validateStrictPhone } from '../../shared/phoneValidation.ts';
import { isRegistrationRoleAllowed, type R32InscriptionsConfig } from '../../shared/r32Settings.ts';
import {
  Award,
  AlertTriangle,
  BadgeCheck,
  Briefcase,
  Building2,
  Camera,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  FileText,
  Heart,
  Image as ImageIcon,
  KeyRound,
  Loader2,
  LogOut,
  MapPin,
  Megaphone,
  MessageCircle,
  MessageSquareText,
  Mic,
  Moon,
  Navigation,
  Settings,
  ShieldCheck,
  Store,
  Sun,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { BRAND_INFO, isExpertVerifiedStrict } from '../data/kinshasaData.ts';
import { upsertKycSubmission } from '../lib/adminLiveBridge.ts';
import { NayoWalletDebtModule } from './NayoWalletDebtModule.tsx';
import { NayoProtectionClaimsModule } from './NayoProtectionClaimsModule.tsx';
import {
  DEFAULT_COUNTRY_CODE,
  findCountryByCode,
  WORLD_COUNTRIES,
} from '../data/worldCountries.ts';
import { api, buildWhatsAppLink, getAuthToken, saveEmployeeSession, setAuthToken } from '../lib/api.ts';
import {
  loginUserWithWhatsappAndSecretCode,
  registerUserWithWhatsappThenFirestore,
} from '../lib/authRegistration.ts';
import { normalizeLoginIdentifierPhone } from '../../shared/phoneValidation.ts';
import {
  AI_PHOTO_REJECT_MESSAGE,
  verifyDocumentAuthenticity,
  verifyRealProfilePhotoFile,
  type ProfilePhotoAuthenticityResult,
} from '../lib/documentAuthenticity.ts';
import {
  fetchBlockedCountriesOnline,
  fetchBroadcastsOnline,
  formatHeureCongo,
  publishProviderAndSubscriberOnline,
  saveEntrepriseOnline,
  saveFournisseurOnline,
  saveUtilisateurOnline,
  saveVendeurOnline,
  subscribeBlockedCountriesOnline,
  syncUserAvatarInFirestoreOnline,
  syncUserPhoneEverywhereOnline,
  type BroadcastMessageRecord,
} from '../lib/firestoreSync.ts';
import { fieldErrorClass, FieldErrorText, focusAndShakeField } from '../lib/formValidation.ts';
import { SITE_LANGUAGES, tx, useLanguage } from '../lib/i18n.tsx';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import { compressPhotoForBillboard, validatePhotoFile } from '../lib/mediaUpload.ts';
import {
  MAX_REGISTRATION_PHOTO_BYTES,
  formatRegistrationPhotoSizeError,
  validateAndCompressRegistrationPhoto,
} from '../lib/v5Assets.ts';
import { Boss2faStepPanel, type Boss2faChallengeState } from './Boss2faStepPanel.tsx';
import type {
  DepartmentItem,
  DocumentAuthenticityResult,
  EmployeeSessionProfile,
  ExpertProfile,
  IdentityDocumentType,
  RegistrationAccountType,
  UserAccount,
} from '../types.ts';
import { NayoLogo } from './BrandVisuals.tsx';
import { DrcLocationFields } from './DrcLocationFields.tsx';
import { MatriculeCard } from './MatriculeCard.tsx';
import { ProviderCompanyDashboard } from './ProviderCompanyDashboard.tsx';
import { SubscriptionStatusWidget } from './SubscriptionStatusWidget.tsx';

const ID_DOCUMENT_OPTIONS: Array<{ value: IdentityDocumentType; label: Record<string, string> }> = [
  {
    value: 'CARTE_ELECTEUR',
    label: {
      fr: "Carte d'Électeur",
      en: 'Voter Card',
      ln: 'Carte ya Électeur',
      sw: 'Kadi ya Mpiga Kura',
      pt: 'Cartão de Eleitor',
      es: 'Tarjeta de Elector',
    },
  },
  {
    value: 'CARTE_IDENTITE',
    label: {
      fr: "Carte d'Identité Nationale",
      en: 'National ID Card',
      ln: 'Carte ya Identité Nationale',
      sw: 'Kitambulisho cha Taifa',
      pt: 'Bilhete de Identidade Nacional',
      es: 'Documento Nacional de Identidad',
    },
  },
  {
    value: 'PASSEPORT',
    label: {
      fr: 'Passeport',
      en: 'Passport',
      ln: 'Passeport',
      sw: 'Pasipoti',
      pt: 'Passaporte',
      es: 'Pasaporte',
    },
  },
  {
    value: 'PERMIS_TRAVAIL',
    label: {
      fr: 'Permis de Travail',
      en: 'Work Permit',
      ln: 'Mokanda ya Mosala',
      sw: 'Kibali cha Kazi',
      pt: 'Autorização de Trabalho',
      es: 'Permiso de Trabajo',
    },
  },
  {
    value: 'PERMIS_CONDUIRE',
    label: {
      fr: 'Permis de Conduire',
      en: 'Driver License',
      ln: 'Permis de Conduire',
      sw: 'Leseni ya Udereva',
      pt: 'Carta de Condução',
      es: 'Licencia de Conducir',
    },
  },
];

export type UpgradeMode = 'expert' | 'seller' | 'company' | 'supplier' | null;

interface ProfileAuthViewProps {
  departments: DepartmentItem[];
  currentUser: UserAccount | null;
  initialAuthMode?: 'client' | 'login' | 'devenir' | 'entreprise';
  initialUpgradeMode?: UpgradeMode;
  onAuthenticated: (token: string, user: UserAccount, provider: ExpertProfile | null, goSubscription?: boolean) => void;
  onUserUpdated?: (user: UserAccount) => void;
  onLogout: () => void;
  onOpenSubscription: () => void;
  onViewPublicProfile: (provider: ExpertProfile) => void;
  onOpenJobs: () => void;
  onOpenJobsPublish: () => void;
  onOpenOrders: () => void;
  onOpenEspace?: () => void;
  onOpenConversations?: () => void;
  onOpenSos?: () => void;
  onOpenConditions?: () => void;
  onOpenSettings?: () => void;
  onDataChanged: () => void;
  onEmployeeLogin?: (session: EmployeeSessionProfile) => void;
  globalMessage?: { title: string; subtitle: string; enabled: boolean };
  inscriptionsConfig?: R32InscriptionsConfig | null;
}

export const ProfileAuthView: React.FC<ProfileAuthViewProps> = ({
  departments,
  currentUser,
  initialAuthMode = 'client',
  initialUpgradeMode = null,
  onAuthenticated,
  onUserUpdated,
  onLogout,
  onOpenSubscription,
  onViewPublicProfile,
  onOpenJobs,
  onOpenJobsPublish,
  onOpenOrders,
  onOpenEspace,
  onOpenConversations,
  onOpenSos,
  onOpenConditions,
  onOpenSettings,
  onDataChanged,
  onEmployeeLogin,
  globalMessage,
  inscriptionsConfig,
}) => {
  const { lang, setLang, enabledLanguages, lightMode, setLightMode, darkMode, setDarkMode, t } = useLanguage();
  const [mode, setMode] = useState<'client' | 'login' | 'devenir'>(() => {
    if (initialAuthMode === 'devenir') return 'devenir';
    if (initialAuthMode === 'entreprise') return 'client';
    return initialAuthMode;
  });
  const [conditionsAccepted, setConditionsAccepted] = useState(false);

  // Inscription Utilisateur NAYOPRO
  const [name, setName] = useState('');
  const [avatarDataUrl, setAvatarDataUrl] = useState('');
  const [avatarAuthResult, setAvatarAuthResult] = useState<ProfilePhotoAuthenticityResult | null>(null);
  const [regCompanyLogoUrl, setRegCompanyLogoUrl] = useState('');
  const [regCompanyLogoAuthResult, setRegCompanyLogoAuthResult] = useState<ProfilePhotoAuthenticityResult | null>(null);
  const [showClientAvatarMenu, setShowClientAvatarMenu] = useState(false);
  const [uploadingClientAvatar, setUploadingClientAvatar] = useState(false);
  const [clientAvatarError, setClientAvatarError] = useState<string | null>(null);
  const [clientAvatarSuccess, setClientAvatarSuccess] = useState<string | null>(null);
  const [profilePhoneInput, setProfilePhoneInput] = useState<string>(currentUser?.phone || '');
  const [profilePhoneSaving, setProfilePhoneSaving] = useState(false);
  const [profilePhoneNotice, setProfilePhoneNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [selectedCountryCode, setSelectedCountryCode] = useState(DEFAULT_COUNTRY_CODE);
  const [blockedCountryCodes, setBlockedCountryCodes] = useState<string[]>([]);
  const [phone, setPhone] = useState('');

  React.useEffect(() => {
    setProfilePhoneInput(currentUser?.phone || '');
  }, [currentUser?.id, currentUser?.phone]);
  const [regEmail, setRegEmail] = useState('');

  const [province, setProvince] = useState('Kinshasa');
  const [commune, setCommune] = useState('Gombe');
  const [quartier, setQuartier] = useState('');
  const [avenue, setAvenue] = useState('');
  const [parcelNumber, setParcelNumber] = useState('');
  const [accountType, setAccountType] = useState<RegistrationAccountType>(() =>
    initialAuthMode === 'entreprise' ? 'ENTREPRISE' : 'CLIENT'
  );
  const [regProfession, setRegProfession] = useState('');
  const [regCvSummary, setRegCvSummary] = useState('');
  const [regDepartmentId, setRegDepartmentId] = useState('dept-01');
  const [regCanTravel, setRegCanTravel] = useState(true);
  const [regCompanyCategory, setRegCompanyCategory] = useState<'VENTE' | 'SERVICE' | 'RECRUTEMENT'>('SERVICE');
  const [regCompanyDesc, setRegCompanyDesc] = useState('');
  const [regCompanyOffers, setRegCompanyOffers] = useState('');
  const [regCompanyPrice, setRegCompanyPrice] = useState('');
  const [regCompanyWebsite, setRegCompanyWebsite] = useState('');
  const [secretCode, setSecretCode] = useState('');
  const [showSecretCode, setShowSecretCode] = useState(false);
  const [registrationKeysBanner, setRegistrationKeysBanner] = useState<{
    token: string;
    user: UserAccount;
    provider: ExpertProfile | null;
    matricule: string;
    secretCode: string;
    firestoreNotice?: string;
  } | null>(null);

  // Documents d'identité & Diplôme (Points 10, 11, 12)
  const [regAddressExact, setRegAddressExact] = useState('');
  const [regIdDocType, setRegIdDocType] = useState<IdentityDocumentType | ''>('');
  const [regIdDocPhotoUrl, setRegIdDocPhotoUrl] = useState('');
  const [regIdScanBusy, setRegIdScanBusy] = useState(false);
  const [regIdAuthResult, setRegIdAuthResult] = useState<DocumentAuthenticityResult | null>(null);
  const [regDiplomaDocUrl, setRegDiplomaDocUrl] = useState('');
  const [regDiplomaFileName, setRegDiplomaFileName] = useState('');
  const [regDiplomaScanBusy, setRegDiplomaScanBusy] = useState(false);
  const [regDiplomaAuthResult, setRegDiplomaAuthResult] = useState<DocumentAuthenticityResult | null>(null);

  // Connexion : Matricule + Code Secret 4 chiffres (ou fallback Téléphone + Mot de passe, ou Code d'Accès Employé)
  const [loginMethod, setLoginMethod] = useState<'code' | 'password' | 'employee'>('code');
  const [loginMatricule, setLoginMatricule] = useState('');
  const [loginSecretCode, setLoginSecretCode] = useState('');
  const [showLoginSecret, setShowLoginSecret] = useState(false);
  const [loginPhone, setLoginPhone] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPassword, setShowLoginPassword] = useState(false);
  const [empAccessCode, setEmpAccessCode] = useState('');
  const [empPassword, setEmpPassword] = useState('');
  const [showEmpPassword, setShowEmpPassword] = useState(false);

  // Mot de passe / Code Secret oublié (WhatsApp OTP)
  const [showForgotSecret, setShowForgotSecret] = useState(false);
  const [forgotPhone, setForgotPhone] = useState('');
  const [forgotOtpSent, setForgotOtpSent] = useState(false);
  const [forgotOtpCode, setForgotOtpCode] = useState('');
  const [forgotOtpHint, setForgotOtpHint] = useState<string | null>(null);
  const [forgotNewSecret, setForgotNewSecret] = useState('');
  const [forgotStatusMsg, setForgotStatusMsg] = useState<string | null>(null);

  // Formulaire Upgrade Client -> Expert / Vendeur / Entreprise
  const [upgradeMode, setUpgradeMode] = useState<UpgradeMode>(initialUpgradeMode);
  const [upName, setUpName] = useState('');
  const [upProvince, setUpProvince] = useState(currentUser?.province || 'Kinshasa');
  const [upCommune, setUpCommune] = useState(currentUser?.commune || 'Gombe');
  const [upQuartier, setUpQuartier] = useState('');
  const [upProfession, setUpProfession] = useState('');
  const [upDepartmentId, setUpDepartmentId] = useState('dept-01');
  const [upPriceCdf, setUpPriceCdf] = useState('');
  const [upDescription, setUpDescription] = useState('');
  const [upActivities, setUpActivities] = useState('');
  const [upServicesList, setUpServicesList] = useState('');
  const [upProductsSummary, setUpProductsSummary] = useState('');
  const [upCommercialOffer, setUpCommercialOffer] = useState('');
  const [upExactAddress, setUpExactAddress] = useState('');
  const [upIdDocType, setUpIdDocType] = useState<IdentityDocumentType | ''>('');
  const [upIdCardPhotoUrl, setUpIdCardPhotoUrl] = useState('');
  const [upIdScanBusy, setUpIdScanBusy] = useState(false);
  const [upIdAuthResult, setUpIdAuthResult] = useState<DocumentAuthenticityResult | null>(null);
  const [upDiplomaDocUrl, setUpDiplomaDocUrl] = useState('');
  const [upDiplomaFileName, setUpDiplomaFileName] = useState('');
  const [upDiplomaScanBusy, setUpDiplomaScanBusy] = useState(false);
  const [upDiplomaAuthResult, setUpDiplomaAuthResult] = useState<DocumentAuthenticityResult | null>(null);
  const [upSelfiePhotoUrl, setUpSelfiePhotoUrl] = useState(currentUser?.avatarDataUrl || '');
  const [upSelfieAuthResult, setUpSelfieAuthResult] = useState<ProfilePhotoAuthenticityResult | null>(null);
  const [upCompanyLogoUrl, setUpCompanyLogoUrl] = useState(currentUser?.companyLogoDataUrl || '');
  const [upCompanyLogoAuthResult, setUpCompanyLogoAuthResult] = useState<ProfilePhotoAuthenticityResult | null>(null);
  const [upConditionsAccepted, setUpConditionsAccepted] = useState(false);
  const [upExtraRoles, setUpExtraRoles] = useState<string[]>(() => {
    const base = new Set<string>(['CLIENT']);
    if (Array.isArray(currentUser?.roles)) {
      for (const r of currentUser.roles) if (r) base.add(String(r).toUpperCase());
    }
    if (currentUser?.role === 'ENTREPRISE') base.add('ENTREPRISE');
    if (!currentUser?.id || typeof localStorage === 'undefined') return Array.from(base);
    try {
      const saved = localStorage.getItem(`nayopro_user_roles_${currentUser.id}`);
      const parsed = saved ? JSON.parse(saved) : [];
      if (Array.isArray(parsed)) {
        for (const r of parsed) if (r) base.add(String(r).toUpperCase());
      }
      return Array.from(base);
    } catch {
      return Array.from(base);
    }
  });
  const [roleSwitchNotice, setRoleSwitchNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [roleSwitchChecking, setRoleSwitchChecking] = useState(false);
  const [activeProfileRole, setActiveProfileRole] = useState<string>('CLIENT');
  const [gpsCoords, setGpsCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'ok' | 'error'>('idle');
  const [gpsMessage, setGpsMessage] = useState<string | null>(null);

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [boss2faChallenge, setBoss2faChallenge] = useState<Boss2faChallengeState | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [broadcasts, setBroadcasts] = useState<BroadcastMessageRecord[]>([]);
  const { isLocked, runLocked } = useActionLock();

  useEffect(() => {
    if (!currentUser || currentUser.role !== 'CLIENT') return;
    let active = true;
    Promise.all([
      fetchBroadcastsOnline().catch(() => [] as BroadcastMessageRecord[]),
      api
        .getPublicBroadcasts()
        .then((r) => r.broadcasts || [])
        .catch(() => [] as BroadcastMessageRecord[]),
    ])
      .then(([fsBc, apiBc]) => {
        if (!active) return;
        const merged = new Map<string, BroadcastMessageRecord>();
        [...fsBc, ...apiBc].forEach((b) => {
          if (!b?.message) return;
          const key = b.id || `${b.sender}:${b.message.slice(0, 40)}`;
          if (!merged.has(key)) merged.set(key, b);
        });
        setBroadcasts(
          Array.from(merged.values()).sort(
            (a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0)
          )
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [currentUser?.id, currentUser?.role]);

  useEffect(() => {
    let active = true;
    fetchBlockedCountriesOnline()
      .then((codes) => {
        if (active) setBlockedCountryCodes(codes);
      })
      .catch(() => {});
    const unsub = subscribeBlockedCountriesOnline((codes) => {
      if (active) setBlockedCountryCodes(codes);
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const selectedCountry = findCountryByCode(selectedCountryCode);
  const isSelectedCountryBlocked = blockedCountryCodes.includes(selectedCountry.code);

  useEffect(() => {
    if (initialAuthMode === 'devenir') {
      setMode('devenir');
      return;
    }
    if (initialAuthMode === 'entreprise') {
      setMode('client');
      setAccountType('ENTREPRISE');
      return;
    }
    setMode(initialAuthMode);
  }, [initialAuthMode]);

  // Enregistrement silencieux du brouillon si inscription incomplète (PARTIE 7)
  useEffect(() => {
    if (mode !== 'client' || currentUser || registrationKeysBanner) return;
    if (name.trim().length < 2 && phone.trim().length < 5 && regEmail.trim().length < 5) return;
    const timer = window.setTimeout(() => {
      api
        .saveRegistrationDraft({
          name: name.trim(),
          phone: phone.trim() || regEmail.trim(),
          province,
          commune,
          accountChoice: accountType,
          profession: regProfession.trim() || undefined,
          stepLabel: 'Formulaire en cours',
        })
        .catch(() => {});
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [mode, currentUser, registrationKeysBanner, name, phone, regEmail, province, commune, accountType, regProfession]);

  useEffect(() => {
    setUpgradeMode(initialUpgradeMode);
    if (currentUser) {
      setUpName(initialUpgradeMode === 'expert' ? currentUser.name : '');
      setUpProvince(currentUser.province || 'Kinshasa');
      setUpCommune(currentUser.commune || 'Gombe');
    }
    setErrorMsg(null);
  }, [initialUpgradeMode, currentUser]);

  const handleCaptureGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('error');
      setGpsMessage(tx(lang, 'GPS indisponible sur cet appareil.', 'GPS ezali te na apareyi oyo.', 'GPS unavailable on this device.', 'GPS haipatikani kwenye kifaa hiki.'));
      return;
    }
    setGpsStatus('loading');
    setGpsMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGpsCoords({
          lat: Number(pos.coords.latitude.toFixed(6)),
          lng: Number(pos.coords.longitude.toFixed(6)),
        });
        setGpsStatus('ok');
        setGpsMessage(tx(lang, 'Position GPS capturée (seul votre quartier reste public).', 'GPS ezwami (kaka quartier na yo ekomonana).', 'GPS captured (only your neighborhood is public).', 'GPS imechukuliwa (mtaa wako pekee utaonekana).'));
      },
      () => {
        setGpsStatus('error');
        setGpsMessage(tx(lang, 'Autorisez la localisation ou saisissez votre quartier manuellement.', 'Pesa nzela ya GPS to koma quartier na yo.', 'Allow location or type your neighborhood manually.', 'Ruhusu mahali au andika mtaa wako.'));
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 60000 }
    );
  };

  const handleAvatarUpload = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: 'PHOTO' | 'LOGO' = accountType === 'ENTREPRISE' ? 'LOGO' : 'PHOTO'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_REGISTRATION_PHOTO_BYTES) {
      const sizeErr = formatRegistrationPhotoSizeError(file.size);
      setAvatarDataUrl('');
      setFieldErrors((prev) => ({ ...prev, regAvatar: sizeErr }));
      setErrorMsg(sizeErr);
      return;
    }
    const authCheck = await verifyRealProfilePhotoFile(file, kind);
    if (!authCheck.allowed) {
      setAvatarDataUrl('');
      setAvatarAuthResult(authCheck);
      setFieldErrors((prev) => ({ ...prev, regAvatar: AI_PHOTO_REJECT_MESSAGE }));
      setErrorMsg(AI_PHOTO_REJECT_MESSAGE);
      return;
    }
    try {
      const compressed = await validateAndCompressRegistrationPhoto(file, 720, 0.72);
      setAvatarDataUrl(compressed);
      setAvatarAuthResult(authCheck);
      setFieldErrors((prev) => ({ ...prev, regAvatar: '' }));
      setErrorMsg(null);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : tx(lang, 'Impossible de charger la photo de profil.', 'Ekokaki kozwa fɔtɔ te.', 'Unable to load profile photo.', 'Imeshindikana kupakia picha ya wasifu.');
      setFieldErrors((prev) => ({ ...prev, regAvatar: msg }));
      setErrorMsg(msg);
    }
  };

  const handleRegCompanyLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_REGISTRATION_PHOTO_BYTES) {
      const sizeErr = formatRegistrationPhotoSizeError(file.size);
      setRegCompanyLogoUrl('');
      setFieldErrors((prev) => ({ ...prev, regCompanyLogo: sizeErr }));
      setErrorMsg(sizeErr);
      return;
    }
    const authCheck = await verifyRealProfilePhotoFile(file, 'LOGO');
    if (!authCheck.allowed) {
      setRegCompanyLogoUrl('');
      setRegCompanyLogoAuthResult(authCheck);
      setFieldErrors((prev) => ({ ...prev, regCompanyLogo: AI_PHOTO_REJECT_MESSAGE }));
      setErrorMsg(AI_PHOTO_REJECT_MESSAGE);
      return;
    }
    try {
      const compressed = await validateAndCompressRegistrationPhoto(file, 720, 0.75);
      setRegCompanyLogoUrl(compressed);
      setRegCompanyLogoAuthResult(authCheck);
      setFieldErrors((prev) => ({ ...prev, regCompanyLogo: '' }));
      setErrorMsg(null);
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : tx(lang, 'Impossible de charger le logo.', 'Ekokaki kozwa logo te.', 'Unable to load logo.', 'Imeshindikana kupakia nembo.');
      setFieldErrors((prev) => ({ ...prev, regCompanyLogo: msg }));
      setErrorMsg(msg);
    }
  };

  const handleRegIdDocFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_REGISTRATION_PHOTO_BYTES) {
      const sizeErr = formatRegistrationPhotoSizeError(file.size);
      setRegIdDocPhotoUrl('');
      setFieldErrors((prev) => ({ ...prev, regIdDocPhoto: sizeErr }));
      setErrorMsg(sizeErr);
      return;
    }
    setRegIdScanBusy(true);
    try {
      const url = await validateAndCompressRegistrationPhoto(file, 1080, 0.82);
      setRegIdDocPhotoUrl(url);
      const resAuth = await verifyDocumentAuthenticity(url, 'IDENTITY', file.name);
      setRegIdAuthResult(resAuth);
      if (resAuth.verdict === 'DOCUMENT_NON_AUTHENTIQUE') {
        setFieldErrors((prev) => ({
          ...prev,
          regIdDocPhoto: 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL',
        }));
      } else {
        setFieldErrors((prev) => ({ ...prev, regIdDocPhoto: '' }));
      }
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : "Impossible de lire la photo du document d'identité.";
      setFieldErrors((prev) => ({ ...prev, regIdDocPhoto: msg }));
      setErrorMsg(msg);
    } finally {
      setRegIdScanBusy(false);
    }
  };

  const handleUpgradeIdCardFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_REGISTRATION_PHOTO_BYTES) {
      const sizeErr = formatRegistrationPhotoSizeError(file.size);
      setUpIdCardPhotoUrl('');
      setFieldErrors((prev) => ({ ...prev, upIdCard: sizeErr }));
      setErrorMsg(sizeErr);
      return;
    }
    setUpIdScanBusy(true);
    try {
      const url = await validateAndCompressRegistrationPhoto(file, 1080, 0.82);
      setUpIdCardPhotoUrl(url);
      const authRes = await verifyDocumentAuthenticity(url, 'IDENTITY', file.name);
      setUpIdAuthResult(authRes);
      if (authRes.verdict === 'DOCUMENT_NON_AUTHENTIQUE') {
        setFieldErrors((prev) => ({
          ...prev,
          upIdCard: 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL',
        }));
      } else {
        setFieldErrors((prev) => ({ ...prev, upIdCard: '' }));
      }
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : 'Impossible de lire la pièce d’identité.';
      setFieldErrors((prev) => ({ ...prev, upIdCard: msg }));
      setErrorMsg(msg);
    } finally {
      setUpIdScanBusy(false);
    }
  };

  const handleUpgradeSelfieFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_REGISTRATION_PHOTO_BYTES) {
      const sizeErr = formatRegistrationPhotoSizeError(file.size);
      setUpSelfiePhotoUrl('');
      setFieldErrors((prev) => ({ ...prev, upSelfie: sizeErr }));
      setErrorMsg(sizeErr);
      return;
    }
    const kind = upgradeMode === 'company' ? 'LOGO' : 'PHOTO';
    const authCheck = await verifyRealProfilePhotoFile(file, kind);
    if (!authCheck.allowed) {
      setUpSelfiePhotoUrl('');
      setUpSelfieAuthResult(authCheck);
      setFieldErrors((prev) => ({ ...prev, upSelfie: AI_PHOTO_REJECT_MESSAGE }));
      setErrorMsg(AI_PHOTO_REJECT_MESSAGE);
      return;
    }
    try {
      const url = await validateAndCompressRegistrationPhoto(file, 720, 0.75);
      setUpSelfiePhotoUrl(url);
      setUpSelfieAuthResult(authCheck);
      if (upgradeMode === 'company') {
        setUpCompanyLogoUrl(url);
        setUpCompanyLogoAuthResult(authCheck);
      }
      setFieldErrors((prev) => ({ ...prev, upSelfie: '' }));
      setErrorMsg(null);
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : 'Impossible de lire votre photo.';
      setFieldErrors((prev) => ({ ...prev, upSelfie: msg }));
      setErrorMsg(msg);
    }
  };

  const handleUpgradeCompanyLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > MAX_REGISTRATION_PHOTO_BYTES) {
      const sizeErr = formatRegistrationPhotoSizeError(file.size);
      setUpCompanyLogoUrl('');
      setFieldErrors((prev) => ({ ...prev, upCompanyLogo: sizeErr }));
      setErrorMsg(sizeErr);
      return;
    }
    const authCheck = await verifyRealProfilePhotoFile(file, 'LOGO');
    if (!authCheck.allowed) {
      setUpCompanyLogoUrl('');
      setUpCompanyLogoAuthResult(authCheck);
      setFieldErrors((prev) => ({ ...prev, upCompanyLogo: AI_PHOTO_REJECT_MESSAGE }));
      setErrorMsg(AI_PHOTO_REJECT_MESSAGE);
      return;
    }
    try {
      const url = await validateAndCompressRegistrationPhoto(file, 720, 0.75);
      setUpCompanyLogoUrl(url);
      setUpCompanyLogoAuthResult(authCheck);
      setFieldErrors((prev) => ({ ...prev, upCompanyLogo: '' }));
      setErrorMsg(null);
    } catch (err) {
      const msg = err instanceof Error && err.message ? err.message : 'Impossible de lire le logo.';
      setFieldErrors((prev) => ({ ...prev, upCompanyLogo: msg }));
      setErrorMsg(msg);
    }
  };

  const handleVoiceNameDictation = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => any; webkitSpeechRecognition?: new () => any }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => any }).webkitSpeechRecognition;
    if (!SpeechRec) return;
    try {
      const rec = new SpeechRec();
      rec.lang = lang === 'en' ? 'en-US' : lang === 'sw' ? 'sw-CD' : 'fr-CD';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (evt: any) => {
        const transcript = String(evt?.results?.[0]?.[0]?.transcript || '').trim();
        if (transcript) {
          setName(transcript);
          if (fieldErrors.regName) setFieldErrors((prev) => ({ ...prev, regName: '' }));
        }
      };
      rec.start();
    } catch {
      // ignore unsupported mic
    }
  };

  if (currentUser?.role === 'ADMIN') {
    return null;
  }

  if (currentUser?.role === 'PRESTATAIRE' || currentUser?.role === 'ENTREPRISE') {
    return (
      <ProviderCompanyDashboard
        currentUser={currentUser}
        onOpenSubscription={onOpenSubscription}
        onViewPublicProfile={onViewPublicProfile}
        onOpenJobsPublish={onOpenJobsPublish}
        onOpenConversations={onOpenConversations}
        onOpenSos={onOpenSos}
        onDataChanged={onDataChanged}
        onLogout={onLogout}
        globalMessage={globalMessage}
      />
    );
  }

  const buildInternationalWhatsappPhone = (dialCode: string, rawInput: string): string => {
    const trimmed = rawInput.trim();
    if (!trimmed) return '';
    const digitsOnly = trimmed.replace(/\D/g, '');
    if (!digitsOnly) return '';
    const dialDigits = dialCode.replace(/\D/g, '');
    if (trimmed.startsWith('+') || trimmed.startsWith('00')) {
      const cleaned = trimmed.startsWith('00') ? digitsOnly.slice(2) : digitsOnly;
      if (cleaned.startsWith('243')) {
        const rest = cleaned.slice(3);
        return `+243${rest.startsWith('0') && rest.length >= 10 ? rest.slice(1) : rest}`;
      }
      return `+${cleaned}`;
    }
    if (dialDigits === '243') {
      const local = digitsOnly.startsWith('0') ? digitsOnly.slice(1) : digitsOnly;
      if (local.startsWith('243') && local.length >= 12) {
        const rest = local.slice(3);
        return `+243${rest.startsWith('0') && rest.length >= 10 ? rest.slice(1) : rest}`;
      }
      return `+243${local}`;
    }
    const localDigits = digitsOnly.startsWith('0') ? digitsOnly.slice(1) : digitsOnly;
    if (localDigits.startsWith(dialDigits) && localDigits.length >= dialDigits.length + 6) {
      return `+${localDigits}`;
    }
    return `+${dialDigits}${localDigits}`;
  };

  const handleUpgradeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!upgradeMode || !currentUser) return;
    setErrorMsg(null);
    const desiredUpgradeRole =
      upgradeMode === 'company'
        ? 'ENTREPRISE'
        : upgradeMode === 'seller'
          ? 'VENDEUR'
          : upgradeMode === 'supplier'
            ? 'FOURNISSEUR'
            : 'EXPERT';
    const upgradeAllowed = isRegistrationRoleAllowed(inscriptionsConfig, desiredUpgradeRole);
    if (!upgradeAllowed.allowed) {
      setErrorMsg(upgradeAllowed.message || 'Ce type de compte est temporairement fermé par l’administration.');
      return;
    }
    const nextErrs: Record<string, string> = {};
    let firstId = '';
    if (!upName.trim() || upName.trim().length < 2) {
      nextErrs.upName = tx(lang, 'Veuillez renseigner ce nom.', 'Pesa nkombo oyo.', 'Please enter this name.', 'Tafadhali weka jina hili.');
      if (!firstId) firstId = 'up-name';
    }
    if (!upProfession.trim() || upProfession.trim().length < 2) {
      nextErrs.upProfession = tx(lang, 'Veuillez préciser votre métier ou activité.', 'Lakisa mosala to makambo osalaka.', 'Please specify your trade or activity.', 'Tafadhali taja kazi au shughuli yako.');
      if (!firstId) firstId = 'up-profession';
    }
    if (!upQuartier.trim()) {
      nextErrs.upQuartier = tx(lang, 'Veuillez indiquer votre quartier.', 'Lakisa quartier na yo.', 'Please indicate your neighborhood.', 'Tafadhali taja mtaa wako.');
      if (!firstId) firstId = 'up-quartier';
    }
    if (!upExactAddress.trim() || upExactAddress.trim().length < 4) {
      nextErrs.upExactAddress = tx(
        lang,
        'Veuillez saisir votre adresse complète exacte.',
        'Koma adresse na yo ya solo.',
        'Please enter your complete residential address.',
        'Tafadhali weka anwani yako kamili.',
        'Introduza o seu endereço completo.',
        'Introduce tu dirección completa.'
      );
      if (!firstId) firstId = 'up-exact-address';
    }
    if (!upIdDocType) {
      nextErrs.upIdDocType = tx(
        lang,
        "Cochez obligatoirement le type de pièce d'identité (Carte d'Électeur, Passeport, etc.).",
        'Pona lolenge ya mokanda ya identité.',
        'Please select one identity document type.',
        'Chagua aina ya kitambulisho kimoja.',
        'Selecione o tipo de documento de identidade.',
        'Selecciona un tipo de documento de identidad.'
      );
      if (!firstId) firstId = 'up-id-doc-type';
    }
    if (!upIdCardPhotoUrl) {
      nextErrs.upIdCard = tx(
        lang,
        "Photo de la pièce d'identité obligatoire avant activation.",
        "Fɔtɔ ya mokanda ya identité esengeli liboso ya kopelisa.",
        'Identity document photo is required before activation.',
        'Picha ya kitambulisho inahitajika kabla ya kuwasha akaunti.',
        'Foto do documento de identidade obrigatória antes da ativação.',
        'Foto del documento de identidad obligatoria antes de activar.'
      );
      if (!firstId) firstId = 'up-id-card';
    }
    if (upIdAuthResult?.verdict === 'DOCUMENT_NON_AUTHENTIQUE') {
      nextErrs.upIdCard = 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL';
      if (!firstId) firstId = 'up-id-card';
    }
    if (upgradeMode === 'expert' && upDiplomaDocUrl && upDiplomaAuthResult?.verdict === 'DOCUMENT_NON_AUTHENTIQUE') {
      nextErrs.upDiploma = 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL';
      if (!firstId) firstId = 'up-diploma';
    }
    if (upgradeMode === 'company') {
      if (upCompanyLogoAuthResult?.isAiSuspected) {
        nextErrs.upSelfie = AI_PHOTO_REJECT_MESSAGE;
        if (!firstId) firstId = 'up-selfie';
      } else if (!upCompanyLogoUrl && !currentUser.companyLogoDataUrl) {
        nextErrs.upSelfie = "Le logo de l'entreprise est obligatoire pour finaliser le profil ENTREPRISE.";
        if (!firstId) firstId = 'up-selfie';
      }
    } else if (upgradeMode === 'supplier') {
      if (upSelfieAuthResult?.isAiSuspected) {
        nextErrs.upSelfie = AI_PHOTO_REJECT_MESSAGE;
        if (!firstId) firstId = 'up-selfie';
      } else if (!upSelfiePhotoUrl && !currentUser.avatarDataUrl) {
        nextErrs.upSelfie = 'Votre photo personnelle est obligatoire pour finaliser le profil FOURNISSEUR.';
        if (!firstId) firstId = 'up-selfie';
      }
      if (upCompanyLogoAuthResult?.isAiSuspected) {
        nextErrs.upCompanyLogo = AI_PHOTO_REJECT_MESSAGE;
        if (!firstId) firstId = 'up-company-logo';
      }
    } else {
      if (upSelfieAuthResult?.isAiSuspected) {
        nextErrs.upSelfie = AI_PHOTO_REJECT_MESSAGE;
        if (!firstId) firstId = 'up-selfie';
      } else if (!upSelfiePhotoUrl && !currentUser.avatarDataUrl) {
        nextErrs.upSelfie =
          upgradeMode === 'seller'
            ? 'Votre photo de profil est obligatoire pour que les clients sachent qui vend.'
            : 'Photo officielle obligatoire avant vérification par l’Admin.';
        if (!firstId) firstId = 'up-selfie';
      }
    }
    if (!upConditionsAccepted) {
      nextErrs.upConditions = t.acceptTermsRequired;
      if (!firstId) firstId = 'up-conditions';
    }
    if (firstId) {
      setFieldErrors(nextErrs);
      setErrorMsg(Object.values(nextErrs)[0]);
      focusAndShakeField(firstId);
      return;
    }
    setFieldErrors({});
    await runLocked('auth-upgrade-submit', async () => {
      setLoading(true);
      try {
        const targetType =
          upgradeMode === 'company'
            ? 'ENTREPRISE'
            : upgradeMode === 'seller'
              ? 'VENDEUR'
              : upgradeMode === 'supplier'
                ? 'FOURNISSEUR'
                : 'EXPERT';
        const parsedCdf = Number(upPriceCdf);
        const res = await api.clientUpgrade({
          targetType,
          name: upName.trim() || currentUser.name,
          province: upProvince,
          commune: upCommune,
          quartier: upQuartier,
          addressExact: upExactAddress.trim(),
          gpsLat: gpsCoords?.lat,
          gpsLng: gpsCoords?.lng,
          profession: upProfession,
          departmentId: upDepartmentId,
          priceCdf: Number.isFinite(parsedCdf) && parsedCdf > 0 ? parsedCdf : undefined,
          priceLabel: Number.isFinite(parsedCdf) && parsedCdf > 0 ? `${parsedCdf} CDF` : tx(lang, 'Prix à débattre', 'Ntalo ya kosolola', 'Price negotiable', 'Bei ya mazungumzo', 'Preço a combinar', 'Precio a convenir'),
          description: upDescription,
          activities: upActivities,
          servicesList: upServicesList,
          productsSummary: upProductsSummary,
          commercialOffer: upCommercialOffer,
          idDocType: upIdDocType || 'CARTE_ELECTEUR',
          idDocPhotoUrl: upIdCardPhotoUrl,
          documentAuthenticity: upIdAuthResult || undefined,
          diplomaDocUrl: upgradeMode === 'expert' ? upDiplomaDocUrl || undefined : undefined,
          diplomaAuthenticity: upgradeMode === 'expert' ? upDiplomaAuthResult || undefined : undefined,
          avatarDataUrl:
            upgradeMode === 'company'
              ? upCompanyLogoUrl || upSelfiePhotoUrl || currentUser.companyLogoDataUrl || currentUser.avatarDataUrl || undefined
              : upSelfiePhotoUrl || currentUser.avatarDataUrl || undefined,
          companyLogoDataUrl: upCompanyLogoUrl || currentUser.companyLogoDataUrl || undefined,
          avatarAuthenticity: upSelfieAuthResult || undefined,
          logoAuthenticity: upCompanyLogoAuthResult || undefined,
          conditionsAccepted: true,
        });

        const syncedAvatar = res.user.avatarDataUrl || upSelfiePhotoUrl || undefined;
        const syncedLogo = res.user.companyLogoDataUrl || upCompanyLogoUrl || undefined;
        void syncUserAvatarInFirestoreOnline(res.user.id, {
          avatarDataUrl: syncedAvatar,
          companyLogoDataUrl: syncedLogo,
        }).catch(() => {});

        if (res.provider) {
          await publishProviderAndSubscriberOnline(res.provider, {
            requireGoogleAuth: false,
            isPublicSignup: true,
          }).catch(() => {});
        }
        if (targetType === 'VENDEUR') {
          await saveVendeurOnline({
            id: res.provider?.id || `vend_${res.user.id}`,
            userId: res.user.id,
            matricule: res.user.matricule,
            name: upName.trim() || currentUser.name,
            phone: currentUser.phone,
            shopName: upName.trim() || currentUser.name,
            specialty: upProfession.trim(),
            commune: upCommune,
            quartier: upQuartier || undefined,
            deliveryToday: true,
            avatarDataUrl: syncedAvatar,
          }).catch(() => {});
        } else if (targetType === 'FOURNISSEUR') {
          await saveFournisseurOnline({
            id: res.provider?.id || `fourn_${res.user.id}`,
            userId: res.user.id,
            matricule: res.user.matricule,
            name: upName.trim() || currentUser.name,
            phone: currentUser.phone,
            companyName: upName.trim() || currentUser.name,
            supplyDomain: upProfession.trim(),
            commune: upCommune,
            deliveryToday: true,
            avatarDataUrl: syncedAvatar,
            companyLogoDataUrl: syncedLogo,
          }).catch(() => {});
        } else if (targetType === 'ENTREPRISE') {
          await saveEntrepriseOnline({
            id: res.provider?.id || `ent_${res.user.id}`,
            userId: res.user.id,
            matricule: res.user.matricule,
            name: upName.trim() || currentUser.name,
            domain: upProfession.trim() || 'Services Entreprise',
            companyCategory: regCompanyCategory,
            commune: upCommune,
            description: upDescription.trim() || undefined,
            offersSummary: upCommercialOffer.trim() || undefined,
            pricingMode:
              regCompanyCategory === 'RECRUTEMENT'
                ? 'NO_PRICE'
                : Number.isFinite(parsedCdf) && parsedCdf > 0
                  ? 'FIXED'
                  : 'NEGOTIABLE',
            priceLabel:
              regCompanyCategory === 'RECRUTEMENT'
                ? undefined
                : Number.isFinite(parsedCdf) && parsedCdf > 0
                  ? `${parsedCdf} CDF`
                  : tx(lang, 'Prix à débattre', 'Ntalo ya kosolola', 'Price negotiable', 'Bei ya mazungumzo'),
            websiteUrl: regCompanyWebsite.trim() || undefined,
            logoDataUrl: syncedLogo || syncedAvatar,
          }).catch(() => {});
        }

        // Enregistrer les rôles cochés (multi-rôles sur 1 seul compte)
        try {
          const nextRoles = Array.from(new Set(['CLIENT', ...upExtraRoles, targetType]));
          setUpExtraRoles(nextRoles);
          localStorage.setItem(`nayopro_user_roles_${res.user.id}`, JSON.stringify(nextRoles));
        } catch {
          // ignore
        }

        // Central KYC liaison: register dossier with real uploaded documents for Founder Admin review and wallet activation
        try {
          upsertKycSubmission({
            id: `kyc-${Date.now()}`,
            userId: res.user.id,
            fullName: upName.trim() || res.user.name,
            role: targetType,
            phone: res.user.phone || currentUser.phone || '',
            email: res.user.email || currentUser.email,
            province: upProvince,
            commune: upCommune,
            quartier: upQuartier,
            addressExact: upExactAddress.trim() || `${upCommune}, Quartier ${upQuartier}`,
            matricule: res.user.matricule || `NAYO-${targetType.slice(0, 2)}-${Date.now().toString().slice(-4)}`,
            idCardPhotoUrl: upIdCardPhotoUrl,
            avatarUrl: upSelfiePhotoUrl || res.user.avatarDataUrl,
            tradeProfession: upProfession,
            submittedAt: new Date().toISOString(),
            status: 'EN_ATTENTE',
            isWalletActivated: false,
          });
        } catch {
          // ignore
        }

        setUpgradeMode(null);
        onAuthenticated(res.token, res.user, res.provider, false);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? `Firestore: ${err.message}`
            : tx(lang, 'Erreur lors de la création de votre profil.', 'Libunga na bokeli ya profil na yo.', 'Error creating your profile.', 'Hitilafu ya kuunda wasifu wako.')
        );
      } finally {
        setLoading(false);
      }
    });
  };

  const handleGenerateJobMatricule = async () => {
    setErrorMsg(null);
    await runLocked('auth-job-mat', async () => {
      setLoading(true);
      try {
        const res = await api.registerJobApplicant();
        onUserUpdated?.(res.user);
        onOpenJobs();
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : tx(lang, 'Erreur lors de la génération du matricule.', 'Libunga na bokeli ya matricule.', 'Error generating ID number.', 'Hitilafu ya kuunda nambari ya kitambulisho.')
        );
      } finally {
        setLoading(false);
      }
    });
  };

  const handleClientAvatarFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    setShowClientAvatarMenu(false);
    if (!file || !currentUser || uploadingClientAvatar) return;

    setClientAvatarError(null);
    setClientAvatarSuccess(null);

    if (!getAuthToken()) {
      setClientAvatarError('Votre session serveur n’est pas active. Veuillez vous reconnecter avec votre code à 4 chiffres.');
      return;
    }

    if (file.size > MAX_REGISTRATION_PHOTO_BYTES) {
      setClientAvatarError(formatRegistrationPhotoSizeError(file.size));
      return;
    }

    const check = validatePhotoFile(file);
    if (!check.ok) {
      setClientAvatarError(check.error || tx(lang, 'Format photo non supporté (JPG, PNG, WEBP).', 'Fɔtɔ esengeli JPG, PNG, WEBP.', 'Unsupported photo format (JPG, PNG, WEBP).', 'Aina ya picha haikubaliwi (JPG, PNG, WEBP).'));
      return;
    }

    const aiCheck = await verifyRealProfilePhotoFile(file, 'PHOTO');
    if (!aiCheck.allowed) {
      setClientAvatarError(AI_PHOTO_REJECT_MESSAGE);
      return;
    }

    setUploadingClientAvatar(true);
    try {
      const prepared = await compressPhotoForBillboard(file);
      const signed = await api.signClientAvatarCloudinaryUpload({
        fileName: prepared.name || file.name,
        mimeType: prepared.type || file.type || 'image/jpeg',
        totalBytes: prepared.size,
      });
      const uploadedUrl = await api.uploadFileToCloudinarySignedUrl({
        signed,
        file: prepared,
        fileName: prepared.name || file.name,
      });
      const res = await api.updateClientProfile({
        avatarDataUrl: uploadedUrl,
        photoAuthenticity: aiCheck,
      });
      void syncUserAvatarInFirestoreOnline(res.user.id, {
        avatarDataUrl: res.user.avatarDataUrl || uploadedUrl,
      }).catch(() => {});
      onUserUpdated?.(res.user);
      setClientAvatarSuccess(tx(lang, 'Photo de profil mise à jour.', 'Fɔtɔ ya profil esalami sika.', 'Profile photo updated.', 'Picha ya wasifu imesasishwa.'));
    } catch (err) {
      setClientAvatarError(
        err instanceof Error
          ? err.message
          : tx(lang, 'Échec de l’envoi de la photo.', 'Kotinda fɔtɔ elongi te.', 'Failed to upload photo.', 'Imeshindwa kupakia picha.')
      );
    } finally {
      setUploadingClientAvatar(false);
    }
  };

  // VUE CLIENT CONNECTÉ
  if (currentUser?.role === 'CLIENT') {
    const isClientStrictlyVerified = isExpertVerifiedStrict(null, currentUser);
    return (
      <div id="profil" className="max-w-4xl mx-auto px-4 py-6 sm:py-8 space-y-6 scroll-mt-24">
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="relative shrink-0">
                <button
                  type="button"
                  onClick={() => setShowClientAvatarMenu((v) => !v)}
                  disabled={uploadingClientAvatar}
                  title={tx(lang, 'Choisir une photo', 'Pona fɔtɔ', 'Choose a photo', 'Chagua picha')}
                  aria-label={tx(lang, 'Choisir une photo', 'Pona fɔtɔ', 'Choose a photo', 'Chagua picha')}
                  className="group relative w-16 h-16 rounded-2xl overflow-hidden focus:outline-none focus:ring-2 focus:ring-[#00C2A8] cursor-pointer disabled:opacity-70"
                >
                  {currentUser.avatarDataUrl ? (
                    <img
                      src={currentUser.avatarDataUrl}
                      alt={currentUser.name}
                      className="w-16 h-16 rounded-2xl object-cover border border-slate-200 dark:border-slate-700"
                    />
                  ) : (
                    <div className="w-16 h-16 rounded-2xl bg-[#071A3E] text-[#FFC107] font-display font-black text-xl flex items-center justify-center">
                      {currentUser.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <span className="absolute inset-0 rounded-2xl bg-black/45 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity flex items-center justify-center text-white">
                    {uploadingClientAvatar ? (
                      <Loader2 className="w-5 h-5 animate-spin" />
                    ) : (
                      <Camera className="w-5 h-5" />
                    )}
                  </span>
                </button>
                <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 w-6 h-6 rounded-full bg-[#071A3E] border-2 border-white dark:border-slate-900 text-[#FFC107] flex items-center justify-center shadow-sm">
                  {uploadingClientAvatar ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Camera className="w-3 h-3" />
                  )}
                </span>
                {showClientAvatarMenu && !uploadingClientAvatar && (
                  <div className="absolute left-0 top-[4.4rem] z-30 w-56 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shadow-xl p-1.5 space-y-1">
                    <label className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-extrabold text-[#071A3E] dark:text-white hover:bg-[#00C2A8]/15 cursor-pointer">
                      <Camera className="w-4 h-4 text-[#00C2A8] shrink-0" />
                      <span>Prendre une photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="user"
                        aria-label="Prendre une photo"
                        className="sr-only"
                        onChange={handleClientAvatarFileChange}
                      />
                    </label>
                    <label className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-left text-xs font-extrabold text-[#071A3E] dark:text-white hover:bg-[#00C2A8]/15 cursor-pointer">
                      <ImageIcon className="w-4 h-4 text-[#00C2A8] shrink-0" />
                      <span>Galerie</span>
                      <input
                        type="file"
                        accept="image/*"
                        aria-label="Galerie"
                        className="sr-only"
                        onChange={handleClientAvatarFileChange}
                      />
                    </label>
                    <p className="px-3 pt-1 pb-0.5 text-[10px] text-slate-500 dark:text-slate-400 leading-tight">
                      Vraie photo uniquement (pas d&apos;image générée par IA).
                    </p>
                  </div>
                )}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs font-bold text-[#00C2A8] uppercase tracking-wide">
                    {tx(lang, 'Compte Utilisateur NAYOPRO · Actif', 'Compte Mosaleli NAYOPRO · Ezali kotambola', 'NAYOPRO User Account · Active', 'Akaunti ya Mtumiaji NAYOPRO · Hai')}
                  </p>
                  {isClientStrictlyVerified ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-[11px] font-extrabold">
                      <BadgeCheck className="w-3.5 h-3.5" />
                      {t.verifiedBadgeLabel}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[11px] font-bold">
                      {currentUser.whatsappVerified || !currentUser.phone
                        ? tx(lang, 'Non vérifié', 'Etalami nanu te', 'Unverified', 'Haijathibitishwa')
                        : tx(
                            lang,
                            'Numéro WhatsApp non vérifié',
                            'Nimero ya WhatsApp etalami te',
                            'WhatsApp number not verified',
                            'Namba ya WhatsApp haijathibitishwa'
                          )}
                    </span>
                  )}
                </div>
                <h1 className="font-display font-extrabold text-2xl text-[#0A2A5E] dark:text-white mt-0.5">
                  {currentUser.name}
                </h1>
                <p className="text-sm text-slate-600 dark:text-slate-300 mt-0.5 font-mono-num">
                  {currentUser.phone
                    ? `${t.profilePhone} : ${currentUser.phone}`
                    : `E-mail : ${currentUser.email || '-'}`}
                  {currentUser.phone && currentUser.email ? ` · ${currentUser.email}` : ''} · {t.profileQuartier} :{' '}
                  {currentUser.quartier || currentUser.commune} ({currentUser.province || 'Kinshasa'})
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onOpenSos && (
                <button
                  type="button"
                  onClick={onOpenSos}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-red-600 text-white text-xs font-extrabold hover:bg-red-700"
                >
                  <AlertTriangle className="w-4 h-4" />
                  {tx(lang, 'SOS Urgence', 'SOS Nokinoki', 'SOS Emergency', 'SOS Dharura')}
                </button>
              )}
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
              >
                <LogOut className="w-4 h-4" />
                {tx(lang, 'Déconnexion', 'Kobima', 'Log out', 'Ondoka')}
              </button>
            </div>
          </div>

          {(currentUser.subscriptionStatus === 'EN ATTENTE' ||
            currentUser.subscriptionStatus === 'INACTIF') && (
            <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-950">
              <div className="space-y-0.5 max-w-2xl">
                <div className="font-display font-black text-sm flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  <span>
                    {currentUser.subscriptionStatus === 'INACTIF'
                      ? tx(lang, 'Compte non activé / refusé', 'Compte efungwami te', 'Account not activated', 'Akaunti haijawashwa')
                      : tx(lang, "En attente d'activation", "Kozela kofungwama (En attente d'activation)", 'Pending activation', 'Inasubiri kuwashwa')}
                  </span>
                </div>
                <p>
                  {tx(
                    lang,
                    "Vos informations sont bien enregistrées. Votre compte reste en attente jusqu'au paiement ou à l'activation manuelle par le Boss.",
                    "Ba infos na yo ekomami. Compte na yo ezali kozela paiement to activation ya Boss.",
                    'Your details are saved. Your account remains pending until payment or manual activation by the Boss.'
                  )}
                </p>
                {currentUser.activationRejectedReason && (
                  <p className="font-bold text-rose-700">
                    Motif : {currentUser.activationRejectedReason}
                  </p>
                )}
              </div>
              {onOpenSubscription && (
                <button
                  type="button"
                  onClick={onOpenSubscription}
                  className="px-4 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] font-black text-xs cursor-pointer shrink-0"
                >
                  {tx(lang, 'Payer et activer directement', 'Futa mpe fungola mbala moko', 'Pay & activate directly')}
                </button>
              )}
            </div>
          )}

          {(clientAvatarError || clientAvatarSuccess) && (
            <p
              className={`text-xs font-semibold ${
                clientAvatarError
                  ? 'text-red-600 dark:text-red-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {clientAvatarError || clientAvatarSuccess}
            </p>
          )}
          {!currentUser.avatarDataUrl && !clientAvatarError && (
            <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
              Photo de profil fortement recommandée (vraie photo prise avec votre appareil photo, pas générée par IA).
            </p>
          )}

          <MatriculeCard
            matricule={currentUser.matricule || 'NAYO-CL-0001'}
            roleLabel={tx(lang, 'Utilisateur', 'Mosaleli', 'User', 'Mtumiaji')}
            status="ACTIF"
            userName={currentUser.name}
          />

          {/* Téléphone / Mobile Money toujours visible et modifiable */}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setProfilePhoneNotice(null);
              const cleaned = profilePhoneInput.trim();
              const phoneCheck = validateStrictPhone(cleaned, { required: false });
              if (!phoneCheck.ok) {
                setProfilePhoneNotice({
                  type: 'err',
                  text: phoneCheck.error || 'Numéro incomplet : 9 chiffres après +243, ex. +243 89 000 00 19',
                });
                return;
              }
              const canonicalToSave = phoneCheck.canonical;
              setProfilePhoneSaving(true);
              try {
                const res = await api.updateClientProfile({ phone: canonicalToSave });
                if (res?.user) {
                  onUserUpdated?.(res.user);
                  await syncUserPhoneEverywhereOnline({
                    userId: res.user.id,
                    providerId: res.provider?.id || res.user.providerId,
                    accountCategory: res.provider?.accountCategory,
                    phone: res.user.phone || canonicalToSave,
                  }).catch(() => {});
                  setProfilePhoneInput(res.user.phone || '');
                }
                setProfilePhoneNotice({
                  type: 'ok',
                  text: cleaned
                    ? 'Numéro enregistré et synchronisé sur tous vos profils.'
                    : 'Numéro mis à jour.',
                });
                onDataChanged();
              } catch (err) {
                setProfilePhoneNotice({
                  type: 'err',
                  text: err instanceof Error ? err.message : 'Erreur lors de la mise à jour du numéro.',
                });
              } finally {
                setProfilePhoneSaving(false);
              }
            }}
            className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 p-4 space-y-2.5"
          >
            <label className="block text-xs font-extrabold text-[#071A3E] dark:text-white">
              {tx(lang, 'Téléphone / Mobile Money', 'Téléphone / Mobile Money', 'Phone / Mobile Money', 'Simu / Mobile Money')}
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="tel"
                value={profilePhoneInput}
                onChange={(e) => setProfilePhoneInput(e.target.value)}
                placeholder="+243 81 000 0000"
                className="flex-1 h-10 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 dark:text-white px-3 text-xs font-mono-num font-bold"
              />
              <button
                type="submit"
                disabled={profilePhoneSaving}
                className="h-10 px-4 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] text-xs font-extrabold shrink-0 disabled:opacity-60"
              >
                {profilePhoneSaving
                  ? tx(lang, 'Enregistrement...', 'Ezali kobomba...', 'Saving...', 'Inahifadhi...')
                  : tx(lang, 'Enregistrer le numéro', 'Bomba nimero', 'Save number', 'Hifadhi namba')}
              </button>
            </div>
            {!currentUser.phone && !profilePhoneNotice && (
              <p className="text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                Aucun numéro enregistré pour ce compte. Ajoutez votre numéro Mobile Money ci-dessus.
              </p>
            )}
            {profilePhoneNotice && (
              <p className={`text-[11px] font-bold ${profilePhoneNotice.type === 'ok' ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-600 dark:text-red-400'}`}>
                {profilePhoneNotice.text}
              </p>
            )}
          </form>

          {/* BASCULE MULTI-RÔLES EN 1 CLIC (1 SEUL COMPTE) */}
          <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs">
              <p className="font-black text-[#071A3E] dark:text-white">
                {tx(lang, 'Mode actif :', 'Mode oyo ezali :', 'Active mode:', 'Hali inayotumika:')}{' '}
                <span className="text-[#00C2A8]">{activeProfileRole}</span>{' '}
                {tx(lang, '(1 seul compte, plusieurs rôles)', '(compte moko, bisika mingi)', '(1 single account, multiple roles)', '(akaunti 1, majukumu mengi)')}
              </p>
              <p className="text-[11px] text-slate-500">
                {tx(
                  lang,
                  'Passez de Client à Vendeur, Fournisseur, Expert ou Entreprise en 1 clic.',
                  'Leka na Client kino Vendeur, Fournisseur, Expert to Entreprise na clic moko.',
                  'Switch from Client to Seller, Supplier, Expert or Company in 1 click.',
                  'Badili kutoka Mteja kwenda Muuzaji, Msambazaji, Mtaalamu au Kampuni kwa kubofya 1.'
                )}
              </p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(['CLIENT', 'VENDEUR', 'FOURNISSEUR', 'EXPERT', 'ENTREPRISE'] as const).map((r) => {
                const isSelected = activeProfileRole === r;
                const isVerifiedRole = upExtraRoles.includes(r) || r === 'CLIENT';
                return (
                  <button
                    key={r}
                    type="button"
                    disabled={roleSwitchChecking}
                    onClick={async () => {
                      setRoleSwitchNotice(null);
                      if (r === 'CLIENT') {
                        setActiveProfileRole('CLIENT');
                        setUpgradeMode(null);
                        return;
                      }
                      // POINT A + CONDITION 2 : vérifier sur le serveur si un profil existe déjà AVANT d'ouvrir "Become an Expert"
                      setRoleSwitchChecking(true);
                      try {
                        const check = await api.checkExistingProvider(r);
                        if (Array.isArray(check?.roles) && check.roles.length > 0) {
                          setUpExtraRoles(check.roles);
                          try {
                            localStorage.setItem(`nayopro_user_roles_${currentUser.id}`, JSON.stringify(check.roles));
                          } catch {
                            // ignore
                          }
                        }
                        if (check?.exists && check.provider) {
                          setActiveProfileRole(check.provider.accountCategory || r);
                          setUpgradeMode(null);
                          setRoleSwitchNotice({
                            type: 'ok',
                            text: `Profil ${check.provider.accountCategory || r} existant retrouvé (${check.provider.matricule || check.provider.id}) — bascule effectuée sans créer de doublon.`,
                          });
                          onDataChanged();
                          return;
                        }
                        if (check?.conflict) {
                          setUpgradeMode(null);
                          setRoleSwitchNotice({
                            type: 'err',
                            text: check.conflictReason || 'Conflit détecté sur ce numéro : validation manuelle Administrateur requise.',
                          });
                          return;
                        }
                      } catch {
                        // Si la vérification échoue hors-ligne, ne pas bloquer le formulaire local
                      } finally {
                        setRoleSwitchChecking(false);
                      }
                      setActiveProfileRole(r);
                      if (!upExtraRoles.includes(r)) {
                        setUpgradeMode(r === 'VENDEUR' ? 'seller' : r === 'FOURNISSEUR' ? 'supplier' : r === 'ENTREPRISE' ? 'company' : 'expert');
                        setUpName(r === 'EXPERT' ? currentUser.name : '');
                        setErrorMsg(null);
                        window.setTimeout(() => {
                          document.getElementById('upgrade-form-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                        }, 60);
                      }
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-black transition-colors disabled:opacity-60 ${
                      isSelected
                        ? 'bg-[#071A3E] text-[#FFC107]'
                        : isVerifiedRole
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {r} {r !== 'CLIENT' && !upExtraRoles.includes(r) ? '+' : ''}
                  </button>
                );
              })}
            </div>
            {roleSwitchNotice && (
              <p className={`w-full text-[11px] font-bold pt-1 ${roleSwitchNotice.type === 'ok' ? 'text-emerald-700 dark:text-emerald-300' : 'text-red-600 dark:text-red-400'}`}>
                {roleSwitchNotice.text}
              </p>
            )}
          </div>

          {currentUser.jobMatricule && (
            <MatriculeCard
              matricule={currentUser.jobMatricule}
              roleLabel={tx(lang, 'Postulant Emploi', 'Moluki Mosala', 'Job Applicant', 'Mwombaji Kazi')}
              status={currentUser.jobStatus || 'EN ATTENTE'}
              userName={currentUser.name}
              compact
            />
          )}

          {broadcasts.length > 0 && (
            <div className="rounded-2xl border border-amber-300 dark:border-amber-700/60 bg-amber-50 dark:bg-amber-950/30 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-[#071A3E] dark:text-[#FFC107] flex items-center gap-1.5 uppercase tracking-wide">
                  <Megaphone className="w-4 h-4 text-amber-600 dark:text-[#FFC107] shrink-0" />
                  {tx(lang, 'Annonces Officielles NAYOPRO', 'Bansango ya Leta ya NAYOPRO', 'NAYOPRO Official Announcements', 'Matangazo Rasmi ya NAYOPRO')}
                </p>
                {onOpenConversations && (
                  <button
                    type="button"
                    onClick={onOpenConversations}
                    className="text-[11px] font-extrabold text-[#0A2A5E] dark:text-[#00C2A8] hover:underline"
                  >
                    {tx(lang, 'Ouvrir mes discussions', 'Fungola masolo na ngai', 'Open my chats', 'Fungua mazungumzo yangu')}
                  </button>
                )}
              </div>
              <div className="space-y-2">
                {broadcasts.slice(0, 4).map((b) => (
                  <div
                    key={b.id}
                    className="rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 px-3 py-2 text-xs space-y-0.5"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="font-bold text-[#071A3E] dark:text-white">{b.sender || 'Direction NAYOPRO'}</span>
                      <span className="font-mono-num">
                        {b.createdAt ? new Date(b.createdAt).toLocaleDateString() : ''}
                      </span>
                    </div>
                    <p className="text-slate-800 dark:text-slate-200 whitespace-pre-line">{b.message}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          <SubscriptionStatusWidget
            currentUser={currentUser}
            showInvoices
            contextLabel="Page Profil"
            onRenewSubscription={() => onOpenSubscription?.()}
          />
          <NayoWalletDebtModule currentUser={currentUser} onOpenSubscription={onOpenSubscription} />
          <NayoProtectionClaimsModule currentUser={currentUser} />

          {/* 4 SECTIONS PROFIL : MES DEMANDES / MES GAINS / MES FAVORIS / MA BOUTIQUE */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={onOpenOrders}
              className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#00C2A8] text-left transition-colors"
            >
              <ClipboardList className="w-5 h-5 text-[#00C2A8] mb-1.5" />
              <div className="font-display font-extrabold text-xs text-[#071A3E] dark:text-white">
                {t.profileRequests}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {tx(lang, 'Devis & Commandes', 'Ba Devis & Komande', 'Quotes & Orders', 'Nukuu & Maagizo')}
              </div>
            </button>

            <button
              id="espace-pro-evoluer"
              type="button"
              onClick={() => {
                setUpgradeMode('expert');
                setUpName(currentUser.name);
                setErrorMsg(null);
              }}
              className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#00C2A8] text-left transition-colors scroll-mt-24"
            >
              <Award className="w-5 h-5 text-emerald-500 mb-1.5" />
              <div className="font-display font-extrabold text-xs text-[#071A3E] dark:text-white">
                {tx(lang, 'Espace Professionnel', 'Esika ya Mosala', 'Pro Space', 'Nafasi ya Kazi')}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {tx(lang, 'Paiement en CDF uniquement', 'Lifuti na CDF kaka', 'CDF payment only', 'Malipo ya CDF pekee')}
              </div>
            </button>

            <button
              type="button"
              onClick={onOpenOrders}
              className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#00C2A8] text-left transition-colors"
            >
              <Heart className="w-5 h-5 text-rose-500 mb-1.5" />
              <div className="font-display font-extrabold text-xs text-[#071A3E] dark:text-white">
                {t.profileFavorites}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {tx(lang, 'Experts & Produits', 'Ba Experts & Biloko', 'Experts & Products', 'Wataalamu & Bidhaa')}
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setUpgradeMode('seller');
                setUpName('');
                setErrorMsg(null);
              }}
              className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-[#FFC107] text-left transition-colors"
            >
              <Store className="w-5 h-5 text-[#FFC107] mb-1.5" />
              <div className="font-display font-extrabold text-xs text-[#071A3E] dark:text-white">
                {t.profileMyShop}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {tx(lang, 'Ouvrir / Vendre', 'Fungola / Teka', 'Open / Sell', 'Fungua / Uza')}
              </div>
            </button>
          </div>

          <div className="p-4 rounded-2xl bg-[#00C2A8]/10 text-xs text-[#0A2A5E] dark:text-slate-200 flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-[#00C2A8] shrink-0" />
            <span>
              {t.profileVerifiedPendingHint} {tx(lang, 'Votre compte Utilisateur reste 100% gratuit dans toute la RDC.', 'Compte na yo ya Mosaleli ezali ofele 100% na RDC mobimba.', 'Your User account remains 100% free across all DRC.', 'Akaunti yako ya Mtumiaji ni bure 100% kote DRC.')}
            </span>
          </div>

          {/* 4 BOUTONS ÉVOLUTIFS */}
          <div className="space-y-2.5">
            <h2 className="font-display font-bold text-sm text-[#0A2A5E] dark:text-white">
              {tx(lang, 'Évoluer avec votre compte :', 'Tombola compte na yo :', 'Grow with your account:', 'Kua na akaunti yako:')}
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setUpgradeMode('expert');
                  setUpName(currentUser.name);
                  setErrorMsg(null);
                  window.setTimeout(() => {
                    document.getElementById('upgrade-form-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 60);
                }}
                className="min-h-[52px] px-4 py-3 rounded-2xl bg-[#00C2A8] text-[#0A2A5E] text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-[#00d4b7]"
              >
                <Wrench className="w-4 h-4 shrink-0" />
                {tx(lang, 'Devenir Expert', 'Koma Expert', 'Become an Expert', 'Kuwa Mtaalamu')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setUpgradeMode('seller');
                  setUpName('');
                  setErrorMsg(null);
                  window.setTimeout(() => {
                    document.getElementById('upgrade-form-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 60);
                }}
                className="min-h-[52px] px-4 py-3 rounded-2xl bg-[#FFC107] text-[#0A2A5E] text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-[#ffca2c]"
              >
                <Store className="w-4 h-4 shrink-0" />
                {tx(lang, 'Devenir Vendeur', 'Koma Motekisi', 'Become a Seller', 'Kuwa Muuzaji')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setUpgradeMode('supplier');
                  setUpName('');
                  setErrorMsg(null);
                  window.setTimeout(() => {
                    document.getElementById('upgrade-form-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 60);
                }}
                className="min-h-[52px] px-4 py-3 rounded-2xl bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-emerald-700"
              >
                <Store className="w-4 h-4 shrink-0" />
                {tx(lang, 'Devenir Fournisseur', 'Koma Motindi Biloko', 'Become a Supplier', 'Kuwa Msambazaji')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setUpgradeMode('company');
                  setUpName('');
                  setErrorMsg(null);
                  window.setTimeout(() => {
                    document.getElementById('upgrade-form-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 60);
                }}
                className="min-h-[52px] px-4 py-3 rounded-2xl bg-[#0A2A5E] text-white text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-[#0D3678]"
              >
                <Building2 className="w-4 h-4 text-[#00C2A8] shrink-0" />
                {tx(lang, 'Inscrire Entreprise', 'Komisa Entreprise', 'Register Company', 'Sajili Kampuni')}
              </button>
              <button
                type="button"
                disabled={loading || isLocked('auth-job-mat')}
                onClick={() => void handleGenerateJobMatricule()}
                className="min-h-[52px] px-4 py-3 rounded-2xl border-2 border-[#0A2A5E] dark:border-slate-500 bg-white dark:bg-slate-800 text-[#0A2A5E] dark:text-white text-xs font-extrabold flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-60"
              >
                <BusyLabel
                  busy={loading || isLocked('auth-job-mat')}
                  label={tx(lang, 'Postuler à un Emploi', 'Senga Mosala', 'Apply for a Job', 'Omba Kazi')}
                  loadingText={tx(lang, 'Chargement...', 'Ezali kokota...', 'Loading...', 'Inapakia...')}
                  icon={<Briefcase className="w-4 h-4 text-[#00C2A8] shrink-0" />}
                />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5">
            {onOpenEspace && (
              <button
                type="button"
                onClick={onOpenEspace}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#00C2A8]/15 text-[#0A2A5E] dark:text-slate-100 text-xs font-bold hover:bg-[#00C2A8]/25"
              >
                <Users className="w-4 h-4 text-[#00C2A8]" />
                {tx(lang, 'Espace NAYO', 'Espace NAYO', 'NAYO Space', 'Espace NAYO')}
              </button>
            )}
            {onOpenConversations && (
              <button
                type="button"
                onClick={onOpenConversations}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#0A2A5E] text-white text-xs font-bold hover:bg-[#0D3678]"
              >
                <MessageSquareText className="w-4 h-4 text-[#00C2A8]" />
                {tx(lang, 'Mes Discussions', 'Masolo na Ngai', 'My Chats', 'Mazungumzo Yangu')}
              </button>
            )}
          </div>

          {/* PARAMÈTRES DIRECTS DANS MON PROFIL */}
          <div className="pt-4 border-t border-slate-200 dark:border-slate-700 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-bold text-sm text-[#071A3E] dark:text-white flex items-center gap-2">
                <Settings className="w-4 h-4 text-[#00C2A8]" />
                {t.drawerSettings}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {SITE_LANGUAGES.filter((item) => enabledLanguages.includes(item.code)).map((item) => (
                <button
                  key={item.code}
                  type="button"
                  onClick={() => setLang(item.code)}
                  className={`px-3 py-2 rounded-xl text-xs font-black border transition-colors ${
                    lang === item.code
                      ? 'bg-[#FFC107] text-[#071A3E] border-[#FFC107]'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {item.flag} {item.short} · {item.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-bold">
              <button
                type="button"
                onClick={() => setLightMode(!lightMode)}
                className={`px-3 py-2.5 rounded-xl border flex items-center justify-center gap-1.5 ${
                  lightMode
                    ? 'bg-[#FFC107] text-[#071A3E] border-[#FFC107]'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                {t.drawerLightMode}: {lightMode ? 'ON' : 'OFF'}
              </button>

              <button
                type="button"
                onClick={() => setDarkMode(!darkMode)}
                className={`px-3 py-2.5 rounded-xl border flex items-center justify-center gap-1.5 ${
                  darkMode
                    ? 'bg-[#071A3E] text-[#FFC107] border-[#00C2A8]'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
              >
                {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                {t.drawerDarkMode}: {darkMode ? 'ON' : 'OFF'}
              </button>

              {onOpenSettings && (
                <button
                  type="button"
                  onClick={onOpenSettings}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5"
                >
                  <Settings className="w-3.5 h-3.5 text-[#00C2A8]" />
                  {t.drawerSettings}
                </button>
              )}

              {onOpenConditions && (
                <button
                  type="button"
                  onClick={onOpenConditions}
                  className="px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center gap-1.5"
                >
                  <FileText className="w-3.5 h-3.5 text-[#00C2A8]" />
                  {t.drawerConditions}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* FORMULAIRE UPGRADE CLIENT -> EXPERT / VENDEUR / FOURNISSEUR / ENTREPRISE */}
        {upgradeMode && (
          <div id="upgrade-form-panel" className="scroll-mt-24">
          <form
            noValidate
            id={upgradeMode === 'seller' ? 'vendeur' : upgradeMode === 'supplier' ? 'fournisseur' : upgradeMode === 'company' ? 'entreprise-form' : undefined}
            onSubmit={handleUpgradeSubmit}
            className="bg-white rounded-3xl border-2 border-[#00C2A8]/50 p-5 sm:p-7 space-y-4 shadow-sm scroll-mt-24"
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-[#00C2A8] uppercase">
                  {tx(lang, 'Activation avec Code Matricule automatique', 'Bopelisi na Code Matricule ya automatique', 'Activation with automatic Member ID', 'Uanzishaji na Nambari ya Kitambulisho kiotomatiki')}
                </p>
                <h2 className="font-display font-extrabold text-xl text-[#0A2A5E]">
                  {upgradeMode === 'expert'
                    ? tx(lang, 'Devenir Expert (NAYO-EX)', 'Koma Expert (NAYO-EX)', 'Become an Expert (NAYO-EX)', 'Kuwa Mtaalamu (NAYO-EX)')
                    : upgradeMode === 'seller'
                      ? tx(lang, 'Devenir Vendeur (NAYO-VD)', 'Koma Motekisi (NAYO-VD)', 'Become a Seller (NAYO-VD)', 'Kuwa Muuzaji (NAYO-VD)')
                      : upgradeMode === 'supplier'
                        ? tx(lang, 'Devenir Fournisseur (NAYO-FO)', 'Koma Motindi (NAYO-FO)', 'Become a Supplier (NAYO-FO)', 'Kuwa Msambazaji (NAYO-FO)')
                        : tx(lang, 'Inscrire mon Entreprise (NAYO-ENT)', 'Komisa Entreprise na ngai (NAYO-ENT)', 'Register my Company (NAYO-ENT)', 'Sajili Kampuni yangu (NAYO-ENT)')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setUpgradeMode(null)}
                aria-label={tx(lang, 'Fermer le formulaire', 'Kanga formilɛrɛ', 'Close form', 'Funga fomu')}
                className="p-2 rounded-xl bg-slate-100 text-slate-600 hover:text-slate-900"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {errorMsg && <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs font-semibold">{errorMsg}</div>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {upgradeMode === 'company'
                    ? tx(lang, 'Nom de la société *', 'Nkombo ya sosiyete *', 'Company name *', 'Jina la kampuni *')
                    : upgradeMode === 'seller'
                      ? tx(lang, 'Nom du dépôt / boutique *', 'Nkombo ya butiki / depo *', 'Shop / depot name *', 'Jina la duka / bohari *')
                      : tx(lang, 'Votre nom professionnel *', 'Nkombo na yo ya mosala *', 'Your professional name *', 'Jina lako la kikazi *')}
                </label>
                <input
                  id="up-name"
                  type="text"
                  required
                  value={upName}
                  onChange={(e) => {
                    setUpName(e.target.value);
                    if (fieldErrors.upName) setFieldErrors((prev) => ({ ...prev, upName: '' }));
                  }}
                  placeholder={
                    upgradeMode === 'company'
                      ? tx(lang, 'Ex. Katanga Construction SARL', 'Ndakisa: Katanga Construction SARL', 'e.g. Katanga Construction SARL', 'Mfano: Katanga Construction SARL')
                      : upgradeMode === 'seller'
                        ? tx(lang, 'Ex. Dépôt Ciment & Fer Goma', 'Ndakisa: Depo Sima & Ebende', 'e.g. Cement & Iron Depot', 'Mfano: Bohari ya Saruji na Chuma')
                        : currentUser.name
                  }
                  className={fieldErrorClass(Boolean(fieldErrors.upName), 'w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm')}
                />
                <FieldErrorText message={fieldErrors.upName} />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {upgradeMode === 'expert'
                    ? tx(lang, 'Métier *', 'Mosala *', 'Trade / Skill *', 'Kazi / Ujuzi *')
                    : upgradeMode === 'seller'
                      ? tx(lang, 'Produits vendus *', 'Biloko otekaka *', 'Products sold *', 'Bidhaa zinazouzwa *')
                      : tx(lang, 'Activités principales *', 'Misala minene *', 'Main activities *', 'Shughuli kuu *')}
                </label>
                <input
                  id="up-profession"
                  type="text"
                  required
                  value={upProfession}
                  onChange={(e) => {
                    setUpProfession(e.target.value);
                    if (fieldErrors.upProfession) setFieldErrors((prev) => ({ ...prev, upProfession: '' }));
                  }}
                  placeholder={
                    upgradeMode === 'expert'
                      ? tx(lang, 'Ex. Plombier, Électricien, Maçon, Mécanicien', 'Ndakisa: Plombier, Électricien, Maçon', 'e.g. Plumber, Electrician, Mason', 'Mfano: Fundi Bomba, Umeme, Ujenzi')
                      : upgradeMode === 'seller'
                        ? tx(lang, 'Ex. Ciment, Sable, Tôles, Fer', 'Ndakisa: Sima, Zelo, Manzele, Ebende', 'e.g. Cement, Sand, Roofing, Iron', 'Mfano: Saruji, Mchanga, Mabati, Chuma')
                        : tx(lang, 'Ex. BTP, Génie Civil, Fournitures', 'Ndakisa: Botongi, Génie Civil', 'e.g. Construction, Engineering, Supplies', 'Mfano: Ujenzi, Uhandisi, Vifaa')
                  }
                  className={fieldErrorClass(Boolean(fieldErrors.upProfession), 'w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm')}
                />
                <FieldErrorText message={fieldErrors.upProfession} />
              </div>
            </div>

            <DrcLocationFields
              province={upProvince}
              commune={upCommune}
              onChangeProvince={setUpProvince}
              onChangeCommune={setUpCommune}
            />

            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold text-[#0A2A5E] flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#00C2A8]" />
                    {tx(lang, 'Quartier & Position GPS (Toute la RDC)', 'Quartier & GPS (RDC mobimba)', 'Neighborhood & GPS Location (All DRC)', 'Mtaa na Mahali pa GPS (DRC nzima)')}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {tx(lang, 'Pour votre sécurité, seul votre Quartier et la distance apparaissent sur la carte.', 'Mpo na bokengi na yo, kaka Quartier na yo mpe mosika nde ekomonana na karte.', 'For your privacy, only your neighborhood and distance appear on the map.', 'Kwa usalama wako, mtaa wako na umbali pekee ndivyo vitaonekana kwenye ramani.')}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCaptureGps}
                  disabled={gpsStatus === 'loading'}
                  className={`inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors ${
                    gpsStatus === 'ok'
                      ? 'bg-[#00C2A8] text-[#0A2A5E]'
                      : 'bg-[#0A2A5E] text-white hover:bg-[#0D3678]'
                  }`}
                >
                  <Navigation className="w-3.5 h-3.5 text-[#FFC107]" />
                  {gpsStatus === 'loading'
                    ? tx(lang, 'Localisation...', 'Ezali koluka...', 'Locating...', 'Inatafuta...')
                    : gpsStatus === 'ok'
                      ? tx(lang, 'Position GPS partagée ✓', 'GPS ekabolami ✓', 'GPS Location Shared ✓', 'GPS Imeshirikiwa ✓')
                      : tx(lang, 'Partager ma position GPS', 'Kabola esika nazali (GPS)', 'Share my GPS location', 'Shiriki mahali pangu pa GPS')}
                </button>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {tx(lang, 'Quartier * (visible aux clients)', 'Quartier * (ekomonana na ba clients)', 'Neighborhood * (visible to clients)', 'Mtaa * (unaonekana kwa wateja)')}
                </label>
                <input
                  id="up-quartier"
                  type="text"
                  required
                  value={upQuartier}
                  onChange={(e) => {
                    setUpQuartier(e.target.value);
                    if (fieldErrors.upQuartier) setFieldErrors((prev) => ({ ...prev, upQuartier: '' }));
                  }}
                  placeholder={tx(lang, 'Ex. Himbi, Bel-Air, Makelele, Plateau...', 'Ndakisa: Matonge, Bandal, Limete...', 'e.g. Gombe, Limete, Bandal...', 'Mfano: Gombe, Limete, Bandal...')}
                  className={fieldErrorClass(Boolean(fieldErrors.upQuartier), 'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm')}
                />
                <FieldErrorText message={fieldErrors.upQuartier} />
              </div>

              {gpsMessage && (
                <p className={`text-[11px] font-semibold ${gpsStatus === 'error' ? 'text-amber-800' : 'text-[#0A2A5E]'}`}>
                  {gpsMessage}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  {t.deptsAndServicesTitle}
                </label>
                <select
                  value={upDepartmentId}
                  onChange={(e) => setUpDepartmentId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-600 px-3.5 py-2.5 text-sm bg-white dark:bg-slate-800 dark:text-white"
                >
                  {departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {tx(lang, 'Tarif indicatif (CDF — facultatif)', 'Talo ya mosala (CDF — soki olingi)', 'Indicative rate (CDF — optional)', 'Bei elekezi (CDF — hiari)')}
                </label>
                <input
                  type="number"
                  min={0}
                  value={upPriceCdf}
                  onChange={(e) => setUpPriceCdf(e.target.value)}
                  placeholder="Ex. 35000"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono-num"
                />
              </div>
            </div>

            {upgradeMode === 'company' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={upActivities}
                  onChange={(e) => setUpActivities(e.target.value)}
                  placeholder={tx(lang, 'Activités (séparées par virgules)', 'Misala (kabola na virgule)', 'Activities (comma-separated)', 'Shughuli (tenganisha kwa mkato)')}
                  className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="text"
                  value={upServicesList}
                  onChange={(e) => setUpServicesList(e.target.value)}
                  placeholder={tx(lang, 'Services proposés (virgules)', 'Bamisala (virgule)', 'Offered services (comma-separated)', 'Huduma zinazotolewa')}
                  className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="text"
                  value={upProductsSummary}
                  onChange={(e) => setUpProductsSummary(e.target.value)}
                  placeholder={tx(lang, 'Produits (virgules)', 'Biloko (virgule)', 'Products (comma-separated)', 'Bidhaa')}
                  className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="text"
                  value={upCommercialOffer}
                  onChange={(e) => setUpCommercialOffer(e.target.value)}
                  placeholder={tx(lang, 'Offre commerciale (facultatif)', 'Offre ya mombongo (soki olingi)', 'Commercial offer (optional)', 'Ofa ya kibiashara (hiari)')}
                  className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {tx(
                  lang,
                  'Adresse complète exacte (Quartier, Avenue, N°) *',
                  'Adresse mobimba ya solo (Quartier, Balabala, Nimero) *',
                  'Complete residential address (Neighborhood, Avenue, No.) *',
                  'Anwani kamili (Mtaa, Barabara, Namba) *',
                  'Endereço completo exato (Bairro, Avenida, N.º) *',
                  'Dirección completa exacta (Barrio, Avenida, N.°) *'
                )}
              </label>
              <input
                id="up-exact-address"
                type="text"
                required
                value={upExactAddress}
                onChange={(e) => {
                  setUpExactAddress(e.target.value);
                  if (fieldErrors.upExactAddress) setFieldErrors((prev) => ({ ...prev, upExactAddress: '' }));
                }}
                placeholder="Ex: Avenue Kasa-Vubu n°24, Réf. Rond-Point..."
                className={fieldErrorClass(Boolean(fieldErrors.upExactAddress), 'w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm')}
              />
              <FieldErrorText message={fieldErrors.upExactAddress} />
            </div>

            {/* RÔLES MULTIPLES COCHABLES SUR CE MÊME COMPTE */}
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
              <p className="text-xs font-extrabold text-[#0A2A5E]">
                Rôles souhaités sur ce compte unique (vous pouvez en cocher plusieurs) :
              </p>
              <div className="flex flex-wrap gap-3 text-xs font-bold text-slate-700">
                {(['VENDEUR', 'FOURNISSEUR', 'EXPERT', 'ENTREPRISE'] as const).map((roleOpt) => {
                  const checked = upExtraRoles.includes(roleOpt);
                  return (
                    <label key={roleOpt} className="inline-flex items-center gap-1.5 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(e) => {
                          setUpExtraRoles((prev) =>
                            e.target.checked
                              ? Array.from(new Set([...prev, roleOpt]))
                              : prev.filter((item) => item !== roleOpt)
                          );
                        }}
                        className="accent-[#00C2A8] w-4 h-4"
                      />
                      <span>{roleOpt}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* DOCUMENTS OBLIGATOIRES + SCAN ANTI-IA AVANT ACTIVATION ADMIN */}
            <div className="space-y-4 p-4 rounded-2xl bg-amber-50/70 border border-amber-300">
              <div id="up-id-doc-type" className="space-y-2">
                <p className="text-xs font-extrabold text-[#0A2A5E]">
                  {tx(
                    lang,
                    "Type de document d'identité officiel (cochez 1 choix obligatoire) *",
                    'Lolenge ya mokanda ya identité (pona 1 esengeli) *',
                    'Official Identity Document Type (select 1 required) *',
                    'Aina ya kitambulisho rasmi (chagua 1 lazima) *',
                    'Tipo de documento de identidade oficial (marque 1 obrigatório) *',
                    'Tipo de documento de identidad oficial (marca 1 obligatorio) *'
                  )}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                  {ID_DOCUMENT_OPTIONS.map((opt) => {
                    const checked = upIdDocType === opt.value;
                    return (
                      <label
                        key={opt.value}
                        className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                          checked
                            ? 'bg-[#071A3E] text-[#FFC107] border-[#071A3E]'
                            : 'bg-white text-slate-700 border-slate-300 hover:border-[#00C2A8]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(ev) => {
                            setUpIdDocType(ev.target.checked ? opt.value : '');
                            if (fieldErrors.upIdDocType) setFieldErrors((prev) => ({ ...prev, upIdDocType: '' }));
                          }}
                          className="accent-[#00C2A8] w-4 h-4 shrink-0"
                        />
                        <span>{opt.label[lang] || opt.label.fr}</span>
                      </label>
                    );
                  })}
                </div>
                <FieldErrorText message={fieldErrors.upIdDocType} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div id="up-id-card">
                  <label className="block text-xs font-extrabold text-[#0A2A5E] mb-1">
                    {tx(
                      lang,
                      "Photo originale du document d'identité *",
                      'Fɔtɔ ya solo ya mokanda ya identité *',
                      'Original photo of identity document *',
                      'Picha halisi ya kitambulisho *',
                      'Foto original do documento de identidade *',
                      'Foto original del documento de identidad *'
                    )}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="h-11 rounded-xl border border-dashed border-[#0A2A5E] bg-white px-2.5 flex items-center justify-center gap-1.5 cursor-pointer text-[11px] font-bold text-[#0A2A5E] hover:border-[#00C2A8]">
                      <Camera className="w-4 h-4 text-[#00C2A8] shrink-0" />
                      <span className="truncate">
                        {upIdScanBusy
                          ? 'Analyse Anti-IA...'
                          : upIdCardPhotoUrl
                            ? 'Reprendre photo ✓'
                            : 'Prendre une photo'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        className="sr-only"
                        onChange={(ev) => void handleUpgradeIdCardFile(ev)}
                      />
                    </label>
                    <label className="h-11 rounded-xl border border-dashed border-[#0A2A5E] bg-white px-2.5 flex items-center justify-center gap-1.5 cursor-pointer text-[11px] font-bold text-[#0A2A5E] hover:border-[#00C2A8]">
                      <ImageIcon className="w-4 h-4 text-[#00C2A8] shrink-0" />
                      <span className="truncate">
                        {upIdCardPhotoUrl ? 'Galerie ✓' : 'Galerie'}
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(ev) => void handleUpgradeIdCardFile(ev)}
                      />
                    </label>
                  </div>
                  {upIdCardPhotoUrl && (
                    <div className="mt-2 flex items-center gap-2">
                      <img src={upIdCardPhotoUrl} alt="Pièce d'identité" className="h-14 w-20 object-cover rounded-lg border border-slate-200" />
                      {upIdAuthResult && (
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[10.5px] font-black leading-tight ${
                            upIdAuthResult.verdict === 'DOCUMENT_AUTHENTIQUE'
                              ? 'bg-emerald-100 text-emerald-800'
                              : upIdAuthResult.verdict === 'DOCUMENT_NON_AUTHENTIQUE'
                                ? 'bg-red-100 text-red-700'
                                : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {upIdAuthResult.verdict === 'DOCUMENT_NON_AUTHENTIQUE'
                            ? 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL'
                            : upIdAuthResult.verdict === 'DOCUMENT_AUTHENTIQUE'
                              ? `✓ DOCUMENT AUTHENTIQUE (${upIdAuthResult.confidence}%)`
                              : `EN ATTENTE VÉRIFICATION MANUELLE (${upIdAuthResult.confidence}%)`}
                        </span>
                      )}
                    </div>
                  )}
                  <FieldErrorText message={fieldErrors.upIdCard} />
                </div>

                <div id="up-selfie" className="space-y-2">
                  <label className="block text-xs font-extrabold text-[#0A2A5E]">
                    {upgradeMode === 'company'
                      ? "Logo de l'entreprise * (OBLIGATOIRE)"
                      : upgradeMode === 'supplier'
                        ? 'Votre photo personnelle * (OBLIGATOIRE)'
                        : upgradeMode === 'seller'
                          ? 'Votre photo de profil * (OBLIGATOIRE)'
                          : 'Votre photo de profil * (OBLIGATOIRE)'}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="h-10 rounded-xl border border-dashed border-[#0A2A5E] bg-white px-2.5 flex items-center justify-center gap-1.5 cursor-pointer text-[11px] font-bold text-[#0A2A5E] hover:border-[#00C2A8]">
                      <Camera className="w-3.5 h-3.5 text-[#00C2A8] shrink-0" />
                      <span className="truncate">Prendre une photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture={upgradeMode === 'company' ? 'environment' : 'user'}
                        className="sr-only"
                        onChange={(ev) => void handleUpgradeSelfieFile(ev)}
                      />
                    </label>
                    <label className="h-10 rounded-xl border border-dashed border-[#0A2A5E] bg-white px-2.5 flex items-center justify-center gap-1.5 cursor-pointer text-[11px] font-bold text-[#0A2A5E] hover:border-[#00C2A8]">
                      <ImageIcon className="w-3.5 h-3.5 text-[#00C2A8] shrink-0" />
                      <span className="truncate">Galerie</span>
                      <input
                        type="file"
                        accept="image/*"
                        className="sr-only"
                        onChange={(ev) => void handleUpgradeSelfieFile(ev)}
                      />
                    </label>
                  </div>
                  {(upSelfiePhotoUrl || (upgradeMode === 'company' && upCompanyLogoUrl)) && (
                    <img
                      src={upgradeMode === 'company' ? upCompanyLogoUrl || upSelfiePhotoUrl : upSelfiePhotoUrl}
                      alt={upgradeMode === 'company' ? 'Logo entreprise' : 'Photo'}
                      className="h-14 w-14 object-cover rounded-lg border border-slate-200"
                    />
                  )}
                  <FieldErrorText message={fieldErrors.upSelfie} />
                </div>

                {upgradeMode === 'supplier' && (
                  <div id="up-company-logo" className="sm:col-span-2 space-y-2 p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <label className="block text-xs font-extrabold text-[#0A2A5E]">
                      Logo d&apos;entreprise (facultatif)
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="h-10 rounded-xl border border-dashed border-slate-300 bg-white px-2.5 flex items-center justify-center gap-1.5 cursor-pointer text-[11px] font-bold text-slate-700 hover:border-[#00C2A8]">
                        <Camera className="w-3.5 h-3.5 text-[#00C2A8] shrink-0" />
                        <span className="truncate">Prendre une photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture="environment"
                          className="sr-only"
                          onChange={(ev) => void handleUpgradeCompanyLogoFile(ev)}
                        />
                      </label>
                      <label className="h-10 rounded-xl border border-dashed border-slate-300 bg-white px-2.5 flex items-center justify-center gap-1.5 cursor-pointer text-[11px] font-bold text-slate-700 hover:border-[#00C2A8]">
                        <ImageIcon className="w-3.5 h-3.5 text-[#00C2A8] shrink-0" />
                        <span className="truncate">Galerie</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(ev) => void handleUpgradeCompanyLogoFile(ev)}
                        />
                      </label>
                    </div>
                    {upCompanyLogoUrl && (
                      <img src={upCompanyLogoUrl} alt="Logo entreprise" className="h-14 w-14 object-cover rounded-lg border border-slate-200" />
                    )}
                    <FieldErrorText message={fieldErrors.upCompanyLogo} />
                  </div>
                )}
              </div>

              {upgradeMode === 'expert' && (
                <div id="up-diploma" className="p-3 rounded-xl bg-white border border-sky-200 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-extrabold text-[#0A2A5E]">
                      {tx(
                        lang,
                        "Diplôme / Attestation / Certificat d'expérience (Facultatif — active le badge [✓ VÉRIFIÉ])",
                        'Diplôme / Certificat ya mosala (Soki olingi — epesaka badge [✓ VÉRIFIÉ])',
                        'Diploma / Experience Certificate (Optional — unlocks [✓ VÉRIFIÉ] badge)',
                        'Shahada / Cheti cha uzoefu (Hiari — huwasha beji [✓ VÉRIFIÉ])',
                        'Diploma / Certificado (Opcional — ativa selo [✓ VÉRIFIÉ])',
                        'Diploma / Certificado (Opcional — activa insignia [✓ VÉRIFIÉ])'
                      )}
                    </label>
                    {upDiplomaDocUrl && upDiplomaAuthResult?.verdict !== 'DOCUMENT_NON_AUTHENTIQUE' && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[11px] font-black">
                        [✓ VÉRIFIÉ]
                      </span>
                    )}
                  </div>
                  <label className="w-full h-10 rounded-xl border border-dashed border-sky-400 bg-sky-50/40 px-3 flex items-center justify-center gap-2 cursor-pointer text-xs font-bold text-[#0A2A5E]">
                    <FileText className="w-4 h-4 text-sky-600" />
                    <span>
                      {upDiplomaScanBusy
                        ? 'Vérification du diplôme...'
                        : upDiplomaFileName || 'Importer diplôme ou attestation (Photo / PDF)'}
                    </span>
                    <input
                      type="file"
                      accept="image/*,.pdf"
                      className="hidden"
                      onChange={async (ev) => {
                        const file = ev.target.files?.[0];
                        if (!file) return;
                        setUpDiplomaScanBusy(true);
                        setUpDiplomaFileName(file.name);
                        try {
                          let url = '';
                          if (file.type.startsWith('image/')) {
                            url = await validateAndCompressRegistrationPhoto(file, 1080, 0.82);
                          } else {
                            url = await new Promise<string>((resolve, reject) => {
                              const reader = new FileReader();
                              reader.onload = () => resolve(String(reader.result || ''));
                              reader.onerror = () => reject(new Error('read error'));
                              reader.readAsDataURL(file);
                            });
                          }
                          setUpDiplomaDocUrl(url);
                          const resAuth = await verifyDocumentAuthenticity(url, 'DIPLOMA', file.name);
                          setUpDiplomaAuthResult(resAuth);
                          if (resAuth.verdict === 'DOCUMENT_NON_AUTHENTIQUE') {
                            setFieldErrors((prev) => ({
                              ...prev,
                              upDiploma: 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL',
                            }));
                          } else {
                            setFieldErrors((prev) => ({ ...prev, upDiploma: '' }));
                          }
                        } catch {
                          setErrorMsg('Impossible de lire le certificat.');
                        } finally {
                          setUpDiplomaScanBusy(false);
                          ev.target.value = '';
                        }
                      }}
                    />
                  </label>
                  <FieldErrorText message={fieldErrors.upDiploma} />
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {tx(lang, 'Présentation rapide', 'Maloba ya mokuse', 'Short bio / description', 'Maelezo mafupi')}
              </label>
              <textarea
                rows={2}
                value={upDescription}
                onChange={(e) => setUpDescription(e.target.value)}
                placeholder={tx(lang, 'Décrivez votre savoir-faire, vos produits ou votre entreprise...', 'Limbola mosala, biloko to entreprise na yo...', 'Describe your skills, products, or company...', 'Eleza ujuzi wako, bidhaa au kampuni yako...')}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
              />
            </div>

            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950">
              {tx(
                lang,
                `Votre dossier (Pièce d’identité + Adresse + Photo) est envoyé directement à l’Admin NAYOPRO pour vérifier et activer votre Wallet officiel.`,
                `Dossier na yo etindami epai ya Admin NAYOPRO mpo na kotala mpe kopelisa Wallet na yo.`,
                `Your documents (ID + Address + Photo) are sent directly to NAYOPRO Admin to verify and activate your official Wallet.`,
                `Nyaraka zako zimetumwa kwa Msimamizi wa NAYOPRO ili kukagua na kuwasha Wallet yako.`
              )}
            </div>

            <div>
              <label
                id="up-conditions"
                className={fieldErrorClass(
                  Boolean(fieldErrors.upConditions),
                  'flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer text-xs text-slate-700'
                )}
              >
                <input
                  type="checkbox"
                  checked={upConditionsAccepted}
                  onChange={(e) => {
                    setUpConditionsAccepted(e.target.checked);
                    if (fieldErrors.upConditions) setFieldErrors((prev) => ({ ...prev, upConditions: '' }));
                  }}
                  className="mt-0.5 w-4 h-4 accent-[#00C2A8] shrink-0"
                />
                <span className="leading-snug">
                  <strong>{t.acceptTermsLabel}.</strong>{' '}
                  {tx(
                    lang,
                    "Logo / photo réelle obligatoire (appareil photo, images IA interdites), pièce ou référence carte d'électeur requise pour Vendeur / Ciel Ouvert (Réserver une table = Devenir Vendeur). Un compte sans photo conforme peut être suspendu.",
                    "Logo / fɔtɔ ya solo esengeli (appareil photo, bilili ya IA te), mokanda to référence ya carte d'électeur esengeli mpo na Vendeur / Ciel Ouvert. Compte oyo ezangi fɔtɔ ya solo ekoki kokangama.",
                    'Real logo / photo required (camera photo, AI images forbidden), ID or voter card reference required for Seller / Open Sky (Reserve a table = Become a Seller). Accounts without a compliant photo may be suspended.',
                    'Nembo / picha halisi inahitajika (kamera, picha za AI zimepigwa marufuku), kitambulisho kinahitajika kwa Muuzaji / Anga Wazi. Akaunti bila picha halisi inaweza kusimamishwa.'
                  )}{' '}
                  {onOpenConditions && (
                    <button
                      type="button"
                      onClick={(ev) => {
                        ev.preventDefault();
                        onOpenConditions();
                      }}
                      className="font-extrabold text-[#071A3E] underline hover:text-[#00C2A8]"
                    >
                      ({t.conditionsBtn})
                    </button>
                  )}
                </span>
              </label>
              <FieldErrorText message={fieldErrors.upConditions} />
            </div>

            <button
              type="submit"
              disabled={loading || isLocked('auth-upgrade-submit') || !upConditionsAccepted}
              className="w-full sm:w-auto min-h-[48px] px-6 rounded-xl bg-[#00C2A8] text-[#0A2A5E] text-sm font-extrabold hover:bg-[#00d4b7] disabled:opacity-60"
            >
              <BusyLabel
                busy={loading || isLocked('auth-upgrade-submit')}
                label={tx(lang, 'Valider et Obtenir mon Code Matricule', 'Ndima mpe Zwa Code Matricule na ngai', 'Submit & Get My Member ID', 'Thibitisha na Pata Kitambulisho')}
                loadingText={tx(lang, 'Création en cours...', 'Ezali kosalema...', 'Creating...', 'Inaunda...')}
              />
            </button>
          </form>
          </div>
        )}
      </div>
    );
  }

  // HANDLERS AUTHENTIFICATION
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (mode === 'client') {
      const nextErrs: Record<string, string> = {};
      let firstId = '';
      const roleCheck = isRegistrationRoleAllowed(
        inscriptionsConfig,
        accountType === 'CV' ? 'CLIENT' : accountType
      );
      if (!roleCheck.allowed) {
        setErrorMsg(roleCheck.message || 'Les inscriptions pour ce type de compte sont actuellement fermées.');
        return;
      }
      if (isSelectedCountryBlocked) {
        const blockedMsg = tx(
          lang,
          'Inscription non disponible pour ce pays',
          'Bokomi ezali te mpo na ekolo oyo',
          'Registration is not available for this country',
          'Usajili haupatikani kwa nchi hii'
        );
        nextErrs.regPhone = blockedMsg;
        setFieldErrors(nextErrs);
        setErrorMsg(blockedMsg);
        focusAndShakeField('reg-country');
        return;
      }
      if (!name.trim() || name.trim().length < 2) {
        nextErrs.regName = tx(lang, 'Veuillez saisir votre nom complet (min. 2 caractères).', 'Koma nkombo na yo mobimba (ba lettres min. 2).', 'Please enter your full name (min. 2 characters).', 'Tafadhali weka jina lako kamili (angalau herufi 2).');
        if (!firstId) firstId = 'reg-name';
      }
      const rawPhone = phone.trim();
      const rawEmail = regEmail.trim().toLowerCase();
      const hasPhoneInput = rawPhone.length > 0;
      const hasEmailInput = rawEmail.length > 0;
      const rawPhoneCheck = hasPhoneInput
        ? validateStrictPhone(rawPhone, {
            required: true,
            countryCode: selectedCountry.code,
            dialCode: selectedCountry.dialCode,
          })
        : null;
      const formattedPhone = rawPhoneCheck?.ok ? rawPhoneCheck.canonical : '';

      if (!hasPhoneInput && !hasEmailInput) {
        const missingContactMsg = tx(
          lang,
          'Veuillez entrer votre téléphone ou votre e-mail',
          'Koma nimero ya telefone to e-mail na yo',
          'Please enter your phone number or email address',
          'Tafadhali weka namba yako ya simu au barua pepe'
        );
        nextErrs.regPhone = missingContactMsg;
        nextErrs.regEmail = missingContactMsg;
        if (!firstId) firstId = 'reg-phone';
      } else {
        if (hasPhoneInput && rawPhoneCheck && !rawPhoneCheck.ok) {
          nextErrs.regPhone =
            rawPhoneCheck.error || 'Numéro incomplet : 9 chiffres après +243, ex. +243 89 000 00 19';
          if (!firstId) firstId = 'reg-phone';
        }
        if (hasEmailInput && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
          nextErrs.regEmail = tx(lang, 'Veuillez saisir une adresse e-mail valide.', 'Koma adresse e-mail ya solo.', 'Please enter a valid email address.', 'Tafadhali weka barua pepe sahihi.');
          if (!firstId) firstId = 'reg-email';
        }
      }
      const isProSignup =
        accountType === 'EXPERT' ||
        accountType === 'VENDEUR' ||
        accountType === 'FOURNISSEUR' ||
        accountType === 'ENTREPRISE';
      if (isProSignup && !regProfession.trim()) {
        nextErrs.regProfession = tx(lang, 'Veuillez renseigner votre métier ou domaine d’activité.', 'Lakisa mosala to makambo osalaka.', 'Please specify your trade or business field.', 'Tafadhali taja kazi au sekta yako.');
        if (!firstId) firstId = 'reg-profession';
      }
      if (isProSignup && !regAddressExact.trim() && !avenue.trim() && !quartier.trim()) {
        nextErrs.regAddressExact = tx(
          lang,
          'Adresse complète obligatoire pour les comptes Expert, Vendeur, Fournisseur et Entreprise.',
          'Adresse mobimba esengeli mpo na Expert, Vendeur, Fournisseur mpe Entreprise.',
          'Complete address is required for Expert, Seller, Supplier and Company accounts.',
          'Anwani kamili inahitajika kwa Mtaalamu, Muuzaji, Msambazaji na Kampuni.',
          'Endereço completo obrigatório para Especialista, Vendedor, Fornecedor e Empresa.',
          'Dirección completa obligatoria para Experto, Vendedor, Proveedor y Empresa.'
        );
        if (!firstId) firstId = 'reg-address-exact';
      }
      if (isProSignup && !regIdDocType) {
        nextErrs.regIdDocType = tx(
          lang,
          "Cochez obligatoirement 1 type de pièce d'identité.",
          'Pona lolenge 1 ya mokanda ya identité.',
          'Select 1 identity document type.',
          'Chagua aina 1 ya kitambulisho.',
          'Marque 1 tipo de documento de identidade.',
          'Marca 1 tipo de documento de identidad.'
        );
        if (!firstId) firstId = 'reg-id-doc-type';
      }
      if (isProSignup && !regIdDocPhotoUrl) {
        nextErrs.regIdDocPhoto = tx(
          lang,
          "Photo obligatoire de votre pièce d'identité.",
          "Fɔtɔ ya mokanda ya identité esengeli.",
          'Photo of your identity document is required.',
          'Picha ya kitambulisho chako inahitajika.',
          'Foto do seu documento de identidade obrigatória.',
          'Foto de tu documento de identidad obligatoria.'
        );
        if (!firstId) firstId = 'reg-id-doc-photo';
      }
      if (isProSignup && regIdAuthResult?.verdict === 'DOCUMENT_NON_AUTHENTIQUE') {
        nextErrs.regIdDocPhoto = 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL';
        if (!firstId) firstId = 'reg-id-doc-photo';
      }
      if (accountType === 'EXPERT' && regDiplomaDocUrl && regDiplomaAuthResult?.verdict === 'DOCUMENT_NON_AUTHENTIQUE') {
        nextErrs.regDiplomaDoc = 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL';
        if (!firstId) firstId = 'reg-diploma-doc';
      }
      if (avatarAuthResult?.isAiSuspected || regCompanyLogoAuthResult?.isAiSuspected) {
        nextErrs.regAvatar = AI_PHOTO_REJECT_MESSAGE;
        if (!firstId) firstId = 'reg-avatar';
      }
      if (accountType === 'ENTREPRISE' && !avatarDataUrl && !regCompanyLogoUrl) {
        nextErrs.regAvatar = "Le logo de l'entreprise est obligatoire pour finaliser l'inscription ENTREPRISE.";
        if (!firstId) firstId = 'reg-avatar';
      }
      if (accountType === 'FOURNISSEUR' && !avatarDataUrl) {
        nextErrs.regAvatar = 'Votre photo personnelle est obligatoire pour finaliser l’inscription FOURNISSEUR.';
        if (!firstId) firstId = 'reg-avatar';
      }
      if (accountType === 'VENDEUR' && !avatarDataUrl) {
        nextErrs.regAvatar = 'Votre photo de profil est obligatoire pour que les gens sachent qui vend.';
        if (!firstId) firstId = 'reg-avatar';
      }
      if (accountType === 'EXPERT' && !avatarDataUrl) {
        nextErrs.regAvatar = 'Votre photo de profil est obligatoire pour finaliser l’inscription EXPERT.';
        if (!firstId) firstId = 'reg-avatar';
      }
      if (accountType === 'ENTREPRISE' && regCompanyCategory === 'VENTE' && !regCompanyPrice.trim()) {
        nextErrs.regCompanyPrice = tx(lang, 'Pour une entreprise en catégorie Vente (Produits), le prix est obligatoire.', 'Mpo na entreprise ya botekisi biloko, talo esengeli.', 'For a Sales (Products) company, price is required.', 'Kwa kampuni ya Mauzo (Bidhaa), bei inahitajika.');
        if (!firstId) firstId = 'reg-company-price';
      }
      if (!/^\d{4}$/.test(secretCode.trim())) {
        nextErrs.regSecretCode = tx(lang, 'Votre Code Secret doit contenir exactement 4 chiffres.', 'Code Secret na yo esengeli kozala kaka na ba chiffres 4.', 'Your Secret Code must contain exactly 4 digits.', 'Nambari yako ya Siri lazima iwe na tarakimu 4 kamili.');
        if (!firstId) firstId = 'reg-secret-code';
      }
      if (!conditionsAccepted) {
        nextErrs.regConditions = t.acceptTermsRequired;
        if (!firstId) firstId = 'reg-conditions';
      }
      if (firstId) {
        setFieldErrors(nextErrs);
        setErrorMsg(Object.values(nextErrs)[0]);
        focusAndShakeField(firstId);
        return;
      }
      setFieldErrors({});
      await runLocked('auth-submit', async () => {
        setLoading(true);
        try {
          const resolvedAddressExact =
            regAddressExact.trim() || [quartier.trim(), avenue.trim(), parcelNumber.trim()].filter(Boolean).join(', ');
          const res = await registerUserWithWhatsappThenFirestore({
            accountType,
            name: name.trim(),
            phone: formattedPhone || undefined,
            email: rawEmail || undefined,
            countryCode: hasPhoneInput ? selectedCountry.code : undefined,
            province,
            commune,
            quartier: quartier.trim() || undefined,
            avenue: avenue.trim() || undefined,
            parcelNumber: parcelNumber.trim() || undefined,
            addressExact: resolvedAddressExact || undefined,
            idDocType: isProSignup && regIdDocType ? regIdDocType : undefined,
            idDocPhotoUrl: isProSignup ? regIdDocPhotoUrl : undefined,
            authenticity: isProSignup && regIdAuthResult ? regIdAuthResult : undefined,
            diplomaDocUrl: accountType === 'EXPERT' && regDiplomaDocUrl ? regDiplomaDocUrl : undefined,
            diplomaAuthenticity: accountType === 'EXPERT' && regDiplomaAuthResult ? regDiplomaAuthResult : undefined,
            avatarDataUrl: avatarDataUrl || undefined,
            companyLogoDataUrl:
              accountType === 'ENTREPRISE'
                ? avatarDataUrl || regCompanyLogoUrl || undefined
                : regCompanyLogoUrl || undefined,
            avatarAuthenticity: avatarAuthResult || undefined,
            logoAuthenticity: regCompanyLogoAuthResult || undefined,
            secretCode: secretCode.trim(),
            otpVerified: false,
            conditionsAccepted: true,
            profession: regProfession.trim() || undefined,
            cvSummary: regCvSummary.trim() || undefined,
            departmentId: regDepartmentId,
            canTravel: regCanTravel,
            gpsLat: gpsCoords?.lat,
            gpsLng: gpsCoords?.lng,
            companyCategory: accountType === 'ENTREPRISE' ? regCompanyCategory : undefined,
            description: regCompanyDesc.trim() || undefined,
            commercialOffer: regCompanyOffers.trim() || undefined,
            priceCdf:
              accountType === 'ENTREPRISE' && Number(regCompanyPrice) > 0
                ? Number(regCompanyPrice)
                : undefined,
            websiteUrl: regCompanyWebsite.trim() || undefined,
          });

          const signupAvatar = res.user.avatarDataUrl || avatarDataUrl || undefined;
          const signupLogo =
            res.user.companyLogoDataUrl ||
            (accountType === 'ENTREPRISE' ? avatarDataUrl || regCompanyLogoUrl || undefined : regCompanyLogoUrl || undefined);

          if (!res.durablePersisted) {
            await saveUtilisateurOnline({
              id: res.user.id,
              matricule: res.user.matricule,
              name: res.user.name,
              phone: res.user.phone || undefined,
              email: res.user.email || undefined,
              countryCode: hasPhoneInput ? selectedCountry.code : undefined,
              role: res.user.role === 'ADMIN' ? 'ENTREPRISE' : res.user.role,
              accountCategory: res.provider?.accountCategory,
              province,
              commune,
              quartier: quartier.trim() || undefined,
              avenue: avenue.trim() || undefined,
              parcelNumber: parcelNumber.trim() || undefined,
              profession: regProfession.trim() || regCvSummary.trim() || undefined,
              avatarDataUrl: signupAvatar,
              companyLogoDataUrl: signupLogo,
              whatsappVerified: false,
            }).catch(() => {});
          }

          if (res.provider) {
            await publishProviderAndSubscriberOnline(
              {
                ...res.provider,
                avatarDataUrl: res.provider.avatarDataUrl || signupAvatar || signupLogo,
                companyLogoDataUrl: res.provider.companyLogoDataUrl || signupLogo,
                companyCategory: accountType === 'ENTREPRISE' ? regCompanyCategory : res.provider.companyCategory,
                pricingMode:
                  accountType === 'ENTREPRISE'
                    ? regCompanyCategory === 'RECRUTEMENT'
                      ? 'NO_PRICE'
                      : regCompanyPrice.trim()
                        ? 'FIXED'
                        : 'NEGOTIABLE'
                    : res.provider.pricingMode,
                websiteUrl: regCompanyWebsite.trim() || res.provider.websiteUrl,
                description: regCompanyDesc.trim() || res.provider.description,
              },
              { requireGoogleAuth: false, isPublicSignup: true }
            ).catch(() => {});
          }

          if (accountType === 'VENDEUR') {
            await saveVendeurOnline({
              id: res.provider?.id || `vend_${res.user.id}`,
              userId: res.user.id,
              matricule: res.user.matricule,
              name: name.trim(),
              phone: formattedPhone || undefined,
              shopName: name.trim(),
              specialty: regProfession.trim() || t.navMarket,
              commune,
              quartier: quartier.trim() || undefined,
              deliveryToday: true,
              avatarDataUrl: signupAvatar,
            }).catch(() => {});
          } else if (accountType === 'FOURNISSEUR') {
            await saveFournisseurOnline({
              id: res.provider?.id || `fourn_${res.user.id}`,
              userId: res.user.id,
              matricule: res.user.matricule,
              name: name.trim(),
              phone: formattedPhone || undefined,
              companyName: name.trim(),
              supplyDomain: regProfession.trim() || 'Wholesale',
              commune,
              deliveryToday: true,
              avatarDataUrl: signupAvatar,
              companyLogoDataUrl: signupLogo,
            }).catch(() => {});
          } else if (accountType === 'ENTREPRISE') {
            const entMatricule = res.user.matricule || 'NAYO-EN-0001';
            await saveEntrepriseOnline({
              id: res.provider?.id || `ent_${res.user.id}`,
              userId: res.user.id,
              matricule: entMatricule,
              name: name.trim(),
              domain: regProfession.trim() || 'Services Entreprise',
              companyCategory: regCompanyCategory,
              commune,
              description: regCompanyDesc.trim() || undefined,
              offersSummary: regCompanyOffers.trim() || undefined,
              pricingMode:
                regCompanyCategory === 'RECRUTEMENT'
                  ? 'NO_PRICE'
                  : regCompanyPrice.trim()
                    ? 'FIXED'
                    : 'NEGOTIABLE',
              priceLabel:
                regCompanyCategory === 'RECRUTEMENT'
                  ? undefined
                  : regCompanyPrice.trim()
                    ? `${Number(regCompanyPrice).toLocaleString()} CDF`
                    : tx(lang, 'Prix à débattre', 'Ntalo ya kosolola', 'Price negotiable', 'Bei ya mazungumzo'),
              websiteUrl: regCompanyWebsite.trim() || undefined,
              logoDataUrl: avatarDataUrl || undefined,
            }).catch(() => {});
          }

          const firestoreNotice = `${tx(lang, 'Enregistré dans Firestore', 'Ebombami na Firestore', 'Saved to Firestore', 'Imehifadhiwa Firestore')} - ${formatHeureCongo()}`;
          setRegistrationKeysBanner({
            token: res.token,
            user: res.user,
            provider: res.provider,
            matricule: res.user.matricule || res.user.jobMatricule || 'NAYO-CL',
            secretCode: secretCode.trim(),
            firestoreNotice,
          });
        } catch (err) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : tx(lang, 'Erreur lors de l’inscription Firestore.', 'Libunga na bokomi na Firestore.', 'Error saving registration.', 'Hitilafu ya kusajili.')
          );
        } finally {
          setLoading(false);
        }
      });
      return;
    }

    if (mode === 'login') {
      if (loginMethod === 'employee') {
        const nextErrs: Record<string, string> = {};
        let firstId = '';
        if (!empAccessCode.trim()) {
          nextErrs.empAccessCode = tx(
            lang,
            "Entrez votre Code d'Accès employé (ex: NAYO-LUB-001).",
            'Koma Code ya Accès na yo (ndakisa: NAYO-LUB-001).',
            'Enter your employee Access Code (e.g. NAYO-LUB-001).',
            'Weka Msimbo wako wa Kazi (mf. NAYO-LUB-001).',
            'Introduza o seu Código de Acesso de colaborador (ex: NAYO-LUB-001).',
            'Introduce tu Código de Acceso de empleado (ej: NAYO-LUB-001).'
          );
          firstId = 'login-emp-code';
        }
        if (!empPassword.trim()) {
          nextErrs.empPassword = tx(
            lang,
            'Entrez votre mot de passe employé.',
            'Koma mot de passe na yo.',
            'Enter your employee password.',
            'Weka nenosiri lako la kazi.',
            'Introduza a sua palavra-passe de colaborador.',
            'Introduce tu contraseña de empleado.'
          );
          if (!firstId) firstId = 'login-emp-password';
        }
        if (firstId) {
          setFieldErrors(nextErrs);
          setErrorMsg(Object.values(nextErrs)[0]);
          focusAndShakeField(firstId);
          return;
        }
        setFieldErrors({});
        await runLocked('auth-submit', async () => {
          setLoading(true);
          try {
            const res = await api.employeeLogin(empAccessCode.trim().toUpperCase(), empPassword);
            saveEmployeeSession(res.token, res.session);
            onEmployeeLogin?.(res.session);
          } catch (err) {
            setErrorMsg(
              err instanceof Error
                ? err.message
                : tx(lang, "Code d'accès ou mot de passe employé invalide.", 'Code to mot de passe ya mosali ezali malamu te.', 'Invalid employee access code or password.', 'Msimbo au nenosiri la mfanyakazi si sahihi.')
            );
          } finally {
            setLoading(false);
          }
        });
        return;
      }

      const nextErrs: Record<string, string> = {};
      let firstId = '';
      if (loginMethod === 'code' || loginMethod === 'password') {
        const idVal = loginMethod === 'code' ? loginMatricule.trim() : loginPhone.trim();
        const codeVal = loginMethod === 'code' ? loginSecretCode.trim() : (loginPassword.trim() || loginSecretCode.trim());
        if (!idVal) {
          nextErrs.loginMatricule = tx(lang, 'Entrez votre numéro WhatsApp, e-mail ou Matricule NAYOPRO.', 'Koma nimero ya WhatsApp, e-mail to Matricule NAYOPRO.', 'Enter your WhatsApp number, email or NAYOPRO ID.', 'Weka namba yako ya WhatsApp, barua pepe au Kitambulisho cha NAYOPRO.');
          if (loginMethod === 'password') {
            nextErrs.loginPhone = nextErrs.loginMatricule;
          }
          if (!firstId) firstId = loginMethod === 'code' ? 'login-matricule' : 'login-phone';
        }
        if (loginMethod === 'code' ? !/^\d{4}$/.test(codeVal) : codeVal.length < 4) {
          const codeErr =
            loginMethod === 'code'
              ? tx(lang, 'Votre Code Secret doit contenir exactement 4 chiffres.', 'Code Secret na yo ezalaka na ba chiffres 4.', 'Your Secret Code must contain exactly 4 digits.', 'Nambari yako ya Siri ina tarakimu 4 kamili.')
              : tx(lang, 'Entrez votre Code Secret (4 chiffres) ou votre mot de passe.', 'Koma Code Secret (4 chiffres) to mot de passe na yo.', 'Enter your 4-digit Secret Code or password.', 'Weka Neno la siri au nenosiri lako.');
          nextErrs.loginSecretCode = codeErr;
          nextErrs.loginPassword = codeErr;
          if (!firstId) firstId = loginMethod === 'code' ? 'login-secret-code' : 'login-password';
        }
      }
      if (firstId) {
        setFieldErrors(nextErrs);
        setErrorMsg(Object.values(nextErrs)[0]);
        focusAndShakeField(firstId);
        return;
      }
      setFieldErrors({});
      await runLocked('auth-submit', async () => {
        setLoading(true);
        try {
          const rawIdVal = loginMethod === 'code' ? loginMatricule.trim() : loginPhone.trim();
          const idVal = normalizeLoginIdentifierPhone(rawIdVal).identifierForLogin;
          const codeVal = loginMethod === 'code' ? loginSecretCode.trim() : (loginPassword.trim() || loginSecretCode.trim());
          const res = /^\d{4}$/.test(codeVal)
            ? await loginUserWithWhatsappAndSecretCode(idVal, codeVal)
            : await api.login(idVal, codeVal).then((r) => {
                if ('token' in r && r.token) {
                  setAuthToken(r.token);
                }
                return r;
              });
          if ('requires2FA' in res && res.requires2FA && res.challengeId) {
            setBoss2faChallenge({
              challengeId: res.challengeId,
              channel: res.channel || 'email',
              expiresAt: Date.now() + (res.expiresInSec || 600) * 1000,
              emailMasked: res.emailMasked,
              requesterLocationLabel: res.requesterLocation?.displayLabel,
              notice: res.notice,
            });
            return;
          }
          if ('token' in res && res.token && res.user) {
            onAuthenticated(res.token, res.user, res.provider || null, false);
          } else {
            setErrorMsg(tx(lang, 'Double vérification 2FA requise.', 'Botali 2FA esengeli.', '2FA verification required.', 'Uthibitisho wa 2FA unahitajika.'));
          }
        } catch (err) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : tx(lang, 'Identifiants incorrects.', 'Bilembo bizali malamu te.', 'Invalid credentials.', 'Taarifa za kuingia si sahihi.')
          );
        } finally {
          setLoading(false);
        }
      });
      return;
    }
  };

  const handleSendForgotOtp = async () => {
    setErrorMsg(null);
    setForgotStatusMsg(null);
    if (!forgotPhone.trim() || forgotPhone.replace(/\D/g, '').length < 8) {
      const msg = tx(lang, 'Entrez votre numéro WhatsApp.', 'Koma nimero na yo ya WhatsApp.', 'Enter your WhatsApp number.', 'Weka namba yako ya WhatsApp.');
      setFieldErrors((prev) => ({ ...prev, forgotPhone: msg }));
      setErrorMsg(msg);
      focusAndShakeField('forgot-phone');
      return;
    }
    setFieldErrors((prev) => ({ ...prev, forgotPhone: '' }));
    await runLocked('auth-forgot-otp', async () => {
      try {
        const res = await api.sendWhatsappOtp(forgotPhone.trim(), 'forgot');
        setForgotOtpSent(true);
        setForgotOtpHint(
          res.sandboxCode ? `Code OTP WhatsApp : ${res.sandboxCode}` : res.message
        );
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : tx(lang, 'Impossible d’envoyer le code WhatsApp.', 'Ekokaki kotinda code WhatsApp te.', 'Unable to send WhatsApp code.', 'Imeshindikana kutuma msimbo wa WhatsApp.')
        );
      }
    });
  };

  const handleResetSecretCodeSubmit = async () => {
    setErrorMsg(null);
    const nextErrs: Record<string, string> = {};
    let firstId = '';
    if (!/^\d{6}$/.test(forgotOtpCode.trim())) {
      nextErrs.forgotOtpCode = tx(lang, 'Entrez le code WhatsApp à 6 chiffres.', 'Koma code WhatsApp ya ba chiffres 6.', 'Enter the 6-digit WhatsApp code.', 'Weka msimbo wa WhatsApp wa tarakimu 6.');
      if (!firstId) firstId = 'forgot-otp-code';
    }
    if (!/^\d{4}$/.test(forgotNewSecret.trim())) {
      nextErrs.forgotNewSecret = tx(lang, 'Le nouveau Code Secret doit contenir exactement 4 chiffres.', 'Code Secret ya sika esengeli kozala na ba chiffres 4.', 'New Secret Code must contain exactly 4 digits.', 'Nambari mpya ya Siri lazima iwe na tarakimu 4.');
      if (!firstId) firstId = 'forgot-new-secret';
    }
    if (firstId) {
      setFieldErrors((prev) => ({ ...prev, ...nextErrs }));
      setErrorMsg(Object.values(nextErrs)[0]);
      focusAndShakeField(firstId);
      return;
    }
    setFieldErrors((prev) => ({ ...prev, forgotOtpCode: '', forgotNewSecret: '' }));
    await runLocked('auth-forgot-reset', async () => {
      setLoading(true);
      try {
        const verified = await api.verifyWhatsappOtp(forgotPhone.trim(), forgotOtpCode.trim(), 'forgot');
        const res = await api.forgotSecretCode(forgotPhone.trim(), verified.verificationToken, forgotNewSecret.trim());
        setForgotStatusMsg(
          tx(
            lang,
            `Code Secret réinitialisé pour ${res.matricule} ! Vous pouvez entrer maintenant.`,
            `Code Secret ebongisami mpo na ${res.matricule} ! Okoki kokota sikoyo.`,
            `Secret Code reset for ${res.matricule}! You can sign in now.`,
            `Nambari ya Siri imewekwa upya kwa ${res.matricule}! Unaweza kuingia sasa.`
          )
        );
        setLoginMethod('code');
        setLoginMatricule(res.matricule);
        setLoginSecretCode(forgotNewSecret.trim());
        setShowForgotSecret(false);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : tx(lang, 'Erreur réinitialisation Code Secret.', 'Libunga na kozongisa Code Secret.', 'Error resetting Secret Code.', 'Hitilafu ya kuweka upya Nambari ya Siri.')
        );
      } finally {
        setLoading(false);
      }
    });
  };

  // ÉCRAN DE CONFIRMATION DES 2 CLÉS APRÈS INSCRIPTION
  if (registrationKeysBanner) {
    const welcomeText =
      lang === 'ln'
        ? `Mbote ${registrationKeysBanner.user.name} ! Kombo na yo na NAYOPRO (${registrationKeysBanner.matricule}) ekomami malamu na RDC mobimba. Code secret na yo : ${registrationKeysBanner.secretCode}.`
        : lang === 'sw'
          ? `Habari ${registrationKeysBanner.user.name} ! Akaunti yako ya NAYOPRO (${registrationKeysBanner.matricule}) iko tayari kote DRC. Namba yako ya siri : ${registrationKeysBanner.secretCode}.`
          : lang === 'en'
            ? `Welcome ${registrationKeysBanner.user.name}! Your NAYOPRO account (${registrationKeysBanner.matricule}) is ready across DRC. Secret code: ${registrationKeysBanner.secretCode}.`
            : `Mbote ${registrationKeysBanner.user.name} ! Ton compte NAYOPRO (${registrationKeysBanner.matricule}) est prêt dans toute la RDC. Code secret : ${registrationKeysBanner.secretCode}.`;
    return (
      <div className="min-h-[80vh] flex items-center justify-center px-4 py-8 bg-[#F5F7FB]">
        <div className="w-full max-w-md bg-[#071A3E] text-white rounded-3xl p-6 sm:p-8 space-y-5 shadow-2xl border border-[#00C2A8]">
          <div className="w-12 h-12 rounded-2xl bg-[#00C2A8]/20 text-[#00C2A8] flex items-center justify-center">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display font-extrabold text-xl">
              {tx(lang, 'Inscription réussie sur NAYOPRO !', 'Bozali na compte na NAYOPRO !', 'Registration successful on NAYOPRO!', 'Usajili umefanikiwa kwenye NAYOPRO!')}
            </h1>
            {registrationKeysBanner.firestoreNotice && (
              <p className="inline-block px-3 py-1 rounded-xl bg-emerald-500/20 text-[#00C2A8] text-xs font-extrabold">
                {registrationKeysBanner.firestoreNotice}
              </p>
            )}
            {globalMessage?.enabled !== false && (
              <p className="inline-block px-3 py-1 rounded-xl bg-[#FFC107] text-[#071A3E] text-[11px] font-extrabold">
                {globalMessage?.subtitle
                  ? `${globalMessage.subtitle} · ${globalMessage.title || 'Statut : Compte Gratuit'}`
                  : tx(
                      lang,
                      'Inscription gratuite · Statut : Compte en attente d\'activation, paiement non effectué',
                      'Bokomi ofele · Compte ezali kozela kofungwama, lifuti esalami nanu te',
                      'Free registration · Status: Account pending activation, payment not completed'
                    )}
              </p>
            )}
            {registrationKeysBanner.user.phone && registrationKeysBanner.user.whatsappVerified === false && (
              <p className="inline-block px-3 py-1 rounded-xl bg-white/10 text-amber-200 text-[11px] font-bold">
                {tx(
                  lang,
                  'Numéro WhatsApp non vérifié',
                  'Nimero ya WhatsApp etalami te',
                  'WhatsApp number not verified',
                  'Namba ya WhatsApp haijathibitishwa'
                )}
              </p>
            )}
            <p className="text-xs text-slate-300 leading-relaxed">
              {tx(lang, 'Conservez précieusement ces 2 clés pour entrer rapidement sur NAYOPRO à tout moment :', 'Bomba malonga bafungola 2 oyo mpo na kokota noki na NAYOPRO ntango nyonso :', 'Keep these 2 keys safe to sign in quickly to NAYOPRO anytime:', 'Hifadhi funguo hizi 2 kwa usalama ili kuingia NAYOPRO haraka muda wowote:')}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/15 p-4 space-y-3">
            <div>
              <p className="text-[11px] text-slate-300">{tx(lang, 'Ton Matricule :', 'Matricule na yo :', 'Your Member ID:', 'Kitambulisho chako:')}</p>
              <p className="font-mono-num font-extrabold text-2xl text-[#FFC107] tracking-wider">
                {registrationKeysBanner.matricule}
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-300">{tx(lang, 'Ton Code Secret :', 'Code Secret na yo :', 'Your Secret Code:', 'Nambari yako ya Siri:')}</p>
              <p className="font-mono-num font-extrabold text-2xl text-[#00C2A8] tracking-widest">
                {registrationKeysBanner.secretCode}
              </p>
            </div>
            <p className="text-xs font-bold text-white">
              {tx(lang, 'Garde-les, ce sont tes 2 clés.', 'Bomba yango, ezali bafungola na yo 2.', 'Save them, these are your 2 keys.', 'Zihifadhi, hizi ndizo funguo zako 2.')}
            </p>
          </div>
          {registrationKeysBanner.user.phone ? (
            <div className="rounded-2xl bg-[#04112B] border border-[#00C2A8]/30 p-3.5 text-xs text-slate-200 space-y-2.5">
              <p className="font-extrabold text-[#00C2A8]">
                {tx(lang, 'Message de bienvenue WhatsApp :', 'Nsango ya boyei malamu na WhatsApp :', 'WhatsApp Welcome Message:', 'Ujumbe wa Karibu wa WhatsApp:')}
              </p>
              <p>{welcomeText}</p>
              <a
                href={buildWhatsAppLink(welcomeText, registrationKeysBanner.user.phone)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[42px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#071A3E] text-xs font-extrabold inline-flex items-center justify-center gap-2"
              >
                <MessageCircle className="w-4 h-4" />
                <span>{tx(lang, 'Recevoir mon message de bienvenue sur WhatsApp', 'Zwa nsango na ngai na WhatsApp', 'Receive my welcome message on WhatsApp', 'Pokea ujumbe wangu wa karibu kwenye WhatsApp')}</span>
              </a>
            </div>
          ) : registrationKeysBanner.user.email ? (
            <div className="rounded-2xl bg-[#04112B] border border-[#00C2A8]/30 p-3.5 text-xs text-slate-200 space-y-1.5">
              <p className="font-extrabold text-[#00C2A8]">
                {tx(lang, 'E-mail enregistré :', 'E-mail ekomami :', 'Registered email:', 'Barua pepe iliyosajiliwa:')}
              </p>
              <p className="font-mono-num text-white">{registrationKeysBanner.user.email}</p>
              <p>{welcomeText}</p>
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => {
              const b = registrationKeysBanner;
              setRegistrationKeysBanner(null);
              onAuthenticated(b.token, b.user, b.provider, false);
            }}
            className="w-full min-h-[48px] rounded-xl bg-[#00C2A8] text-[#071A3E] text-sm font-extrabold hover:bg-[#00d4b7]"
          >
            {tx(lang, 'Entrer dans NAYOPRO maintenant', 'Kota na NAYOPRO sikoyo', 'Enter NAYOPRO now', 'Ingia NAYOPRO sasa')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[82vh] flex flex-col items-center justify-center px-4 py-8 bg-[#F5F7FB]">
      <div className={`w-full ${mode === 'client' ? 'max-w-xl' : 'max-w-md'} space-y-5`}>
        <div className="text-center space-y-2">
          <div className="inline-flex justify-center select-none" aria-label="Logo NAYOPRO">
            <NayoLogo />
          </div>
          <p className="font-display font-bold text-base text-[#0A2A5E]">
            {tx(lang, 'Bienvenue sur NAYOPRO · Toute la RDC', 'Boyei malamu na NAYOPRO · RDC mobimba', 'Welcome to NAYOPRO · All DRC', 'Karibu NAYOPRO · DRC nzima')}
          </p>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-sm space-y-5">
          {mode === 'devenir' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="font-display font-extrabold text-lg sm:text-xl text-[#0A2A5E]">
                  {tx(lang, 'DEVENIR PARTENAIRE SUR NAYOPRO', 'KOMA PARTENAIRE NA NAYOPRO', 'BECOME A PARTNER ON NAYOPRO', 'KUWA MSHIRIKA KWENYE NAYOPRO')}
                </h1>
                <button
                  type="button"
                  onClick={() => setMode('client')}
                  className="text-xs font-extrabold text-[#00C2A8] hover:underline"
                >
                  {tx(lang, 'Autres comptes', 'Bakompte misusu', 'Other accounts', 'Akaunti zingine')}
                </button>
              </div>
              <p className="text-xs text-slate-600">
                {tx(lang, 'Choisissez votre activité commerciale à Kinshasa (aucune liste complexe) :', 'Pona mosala na yo ya mombongo na Kinshasa :', 'Choose your commercial activity in Kinshasa (no complex forms):', 'Chagua shughuli yako ya biashara Kinshasa:')}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(() => {
                  const vendorStatus = isRegistrationRoleAllowed(inscriptionsConfig, 'VENDEUR');
                  const supplierStatus = isRegistrationRoleAllowed(inscriptionsConfig, 'FOURNISSEUR');
                  return (
                    <>
                      <button
                        type="button"
                        disabled={!vendorStatus.allowed}
                        onClick={() => {
                          setAccountType('VENDEUR');
                          setMode('client');
                        }}
                        className="p-5 rounded-2xl border-2 border-[#FFC107] bg-amber-50 hover:bg-[#FFC107]/20 disabled:opacity-50 disabled:cursor-not-allowed text-left space-y-1.5 transition-colors"
                      >
                        <div className="font-display font-extrabold text-base text-[#0A2A5E] flex items-center gap-2">
                          <Store className="w-5 h-5 text-[#FFC107]" />
                          {tx(lang, 'Devenir Vendeur', 'Koma Motekisi', 'Become a Seller', 'Kuwa Muuzaji')}
                          {!vendorStatus.allowed && (
                            <span className="text-[10px] font-black uppercase text-red-700 bg-red-100 px-2 py-0.5 rounded-md">Fermé</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600">
                          {!vendorStatus.allowed
                            ? vendorStatus.message || 'Inscriptions vendeurs fermées.'
                            : tx(lang, 'Vendez vos produits, matériaux et équipements directement dans le Marché NAYOPRO.', 'Teka biloko mpe bisaleli na yo mbala moko na Zando ya NAYOPRO.', 'Sell your products, materials and equipment directly on NAYOPRO Market.', 'Uza bidhaa na vifaa vyako moja kwa moja kwenye Soko la NAYOPRO.')}
                        </p>
                      </button>
                      <button
                        type="button"
                        disabled={!supplierStatus.allowed}
                        onClick={() => {
                          setAccountType('FOURNISSEUR');
                          setMode('client');
                        }}
                        className="p-5 rounded-2xl border-2 border-[#00C2A8] bg-emerald-50 hover:bg-[#00C2A8]/20 disabled:opacity-50 disabled:cursor-not-allowed text-left space-y-1.5 transition-colors"
                      >
                        <div className="font-display font-extrabold text-base text-[#0A2A5E] flex items-center gap-2">
                          <Building2 className="w-5 h-5 text-[#00C2A8]" />
                          {tx(lang, 'Devenir Fournisseur', 'Koma Motindi Biloko', 'Become a Supplier', 'Kuwa Msambazaji')}
                          {!supplierStatus.allowed && (
                            <span className="text-[10px] font-black uppercase text-red-700 bg-red-100 px-2 py-0.5 rounded-md">Fermé</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-600">
                          {!supplierStatus.allowed
                            ? supplierStatus.message || 'Inscriptions fournisseurs fermées.'
                            : tx(lang, 'Fournissez en gros chantiers, dépôts et entreprises à Kinshasa avec livraison rapide.', 'Tinda na gros na ba chantiers, ba dépôts mpe ba entreprises na Kinshasa.', 'Supply construction sites, depots and companies in Kinshasa in bulk with fast delivery.', 'Sambaza kwa jumla kwa maeneo ya ujenzi, bohari na kampuni Kinshasa.')}
                        </p>
                      </button>
                    </>
                  );
                })()}
              </div>
            </div>
          )}

          {mode === 'client' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="font-display font-extrabold text-lg sm:text-xl text-[#0A2A5E]">
                {accountType === 'ENTREPRISE'
                  ? tx(lang, 'INSCRIRE MON ENTREPRISE (NAYO-ENT)', 'KOMISA ENTREPRISE NA NGAI (NAYO-ENT)', 'REGISTER MY COMPANY (NAYO-ENT)', 'SAJILI KAMPUNI YANGU (NAYO-ENT)')
                  : tx(lang, 'INSCRIPTION UTILISATEUR NAYOPRO', 'BOKOMI YA MOSALELI NAYOPRO', 'NAYOPRO USER SIGN UP', 'USAJILI WA MTUMIAJI NAYOPRO')}
              </h1>
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                }}
                className="text-xs font-extrabold text-[#00C2A8] hover:underline whitespace-nowrap"
              >
                {tx(lang, 'ENTRER AVEC MON CODE NAYOPRO', 'KOTA NA CODE NA NGAI YA NAYOPRO', 'SIGN IN WITH MY NAYOPRO CODE', 'INGIA NA MSIMBO WANGU WA NAYOPRO')}
              </button>
            </div>
          )}

          {mode === 'login' && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h1 className="font-display font-extrabold text-lg text-[#0A2A5E] flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#00C2A8]" />
                {tx(lang, 'ENTRER AVEC MON CODE NAYOPRO', 'KOTA NA CODE NA NGAI YA NAYOPRO', 'SIGN IN WITH MY NAYOPRO CODE', 'INGIA NA MSIMBO WANGU WA NAYOPRO')}
              </h1>
              <button
                type="button"
                onClick={() => {
                  setMode('client');
                  setErrorMsg(null);
                }}
                className="text-xs font-extrabold text-[#00C2A8] hover:underline whitespace-nowrap"
              >
                {tx(lang, 'Créer un compte', 'Fungola compte', 'Create an account', 'Fungua akaunti')}
              </button>
            </div>
          )}

          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 text-red-700 text-xs font-semibold">{errorMsg}</div>
          )}
          {forgotStatusMsg && (
            <div className="p-3 rounded-xl bg-[#00C2A8]/15 text-[#071A3E] text-xs font-bold">
              {forgotStatusMsg}
            </div>
          )}

          <form noValidate onSubmit={handleAuthSubmit} className="space-y-4">
            {mode === 'client' && (
              <>
                {globalMessage?.enabled !== false && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs font-extrabold text-amber-950 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {globalMessage?.subtitle || tx(
                        lang,
                        'Inscription gratuite - Abonnement payant à partir de Janvier',
                        'Bokomi ofele - Abonnement ya kofuta ekobanda na Janvier',
                        'Free registration - Paid subscription starts in January'
                      )}
                    </span>
                    <span className="text-[11px] font-bold text-[#071A3E]">
                      {tx(lang, 'Paiement en Francs Congolais uniquement.', 'Lifuti na Franc Congolais kaka.', 'Congolese Francs only.')}
                    </span>
                  </div>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {tx(lang, 'Nom complet *', 'Nkombo mobimba *', 'Full name *', 'Jina kamili *')}
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        id="reg-name"
                        type="text"
                        required
                        value={name}
                        onChange={(e) => {
                          setName(e.target.value);
                          if (fieldErrors.regName) setFieldErrors((prev) => ({ ...prev, regName: '' }));
                        }}
                        placeholder={tx(lang, 'Ex. Jean-Paul Kasereka', 'Ndakisa: Jean-Paul Kasereka', 'e.g. Jean-Paul Kasereka', 'Mfano: Jean-Paul Kasereka')}
                        className={fieldErrorClass(Boolean(fieldErrors.regName), 'flex-1 min-w-0 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm')}
                      />
                      <button
                        type="button"
                        onClick={handleVoiceNameDictation}
                        title={tx(lang, 'Dicter votre nom au micro', 'Loba nkombo na yo na micro', 'Dictate your name by voice', 'Tamka jina lako kwa sauti')}
                        className="px-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#071A3E] text-xs font-bold inline-flex items-center gap-1 shrink-0"
                      >
                        <Mic className="w-4 h-4 text-[#00C2A8]" />
                      </button>
                    </div>
                    <FieldErrorText message={fieldErrors.regName} />
                  </div>
                  <div id="reg-avatar" className="space-y-1.5">
                    <label className="block text-xs font-semibold text-slate-700">
                      {accountType === 'ENTREPRISE'
                        ? "Logo de l'entreprise * (OBLIGATOIRE)"
                        : accountType === 'FOURNISSEUR'
                          ? 'Photo personnelle * (OBLIGATOIRE)'
                          : accountType === 'VENDEUR'
                            ? 'Photo de profil * (OBLIGATOIRE)'
                            : accountType === 'EXPERT'
                              ? 'Photo de profil * (OBLIGATOIRE)'
                              : 'Photo de profil (fortement recommandée)'}
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      <label className="min-h-[40px] rounded-xl border border-dashed border-slate-300 px-2 py-1.5 text-[11px] font-bold text-[#071A3E] flex items-center justify-center gap-1 cursor-pointer hover:border-[#00C2A8]">
                        <Camera className="w-3.5 h-3.5 text-[#00C2A8] shrink-0" />
                        <span className="truncate">Prendre une photo</span>
                        <input
                          type="file"
                          accept="image/*"
                          capture={accountType === 'ENTREPRISE' ? 'environment' : 'user'}
                          onChange={(e) => void handleAvatarUpload(e, accountType === 'ENTREPRISE' ? 'LOGO' : 'PHOTO')}
                          className="sr-only"
                        />
                      </label>
                      <label className="min-h-[40px] rounded-xl border border-dashed border-slate-300 px-2 py-1.5 text-[11px] font-bold text-[#071A3E] flex items-center justify-center gap-1 cursor-pointer hover:border-[#00C2A8]">
                        <ImageIcon className="w-3.5 h-3.5 text-[#00C2A8] shrink-0" />
                        <span className="truncate">Galerie</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => void handleAvatarUpload(e, accountType === 'ENTREPRISE' ? 'LOGO' : 'PHOTO')}
                          className="sr-only"
                        />
                      </label>
                    </div>
                    {avatarDataUrl && (
                      <div className="flex items-center gap-2 pt-0.5">
                        <img src={avatarDataUrl} alt="Aperçu" className="w-9 h-9 rounded-lg object-cover border border-slate-200" />
                        <span className="text-[11px] font-bold text-emerald-700">Ajoutée ✓</span>
                      </div>
                    )}
                    <FieldErrorText message={fieldErrors.regAvatar} />
                    {accountType === 'FOURNISSEUR' && (
                      <div className="pt-2 space-y-1">
                        <label className="block text-[11px] font-semibold text-slate-600">
                          Logo d&apos;entreprise (facultatif)
                        </label>
                        <div className="grid grid-cols-2 gap-1.5">
                          <label className="min-h-[36px] rounded-xl border border-dashed border-slate-300 px-2 py-1 text-[10.5px] font-bold text-slate-600 flex items-center justify-center gap-1 cursor-pointer hover:border-[#00C2A8]">
                            <Camera className="w-3 h-3 text-[#00C2A8] shrink-0" />
                            <span className="truncate">Prendre une photo</span>
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              onChange={(e) => void handleRegCompanyLogoUpload(e)}
                              className="sr-only"
                            />
                          </label>
                          <label className="min-h-[36px] rounded-xl border border-dashed border-slate-300 px-2 py-1 text-[10.5px] font-bold text-slate-600 flex items-center justify-center gap-1 cursor-pointer hover:border-[#00C2A8]">
                            <ImageIcon className="w-3 h-3 text-[#00C2A8] shrink-0" />
                            <span className="truncate">Galerie</span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => void handleRegCompanyLogoUpload(e)}
                              className="sr-only"
                            />
                          </label>
                        </div>
                        {regCompanyLogoUrl && (
                          <div className="flex items-center gap-2 pt-0.5">
                            <img src={regCompanyLogoUrl} alt="Logo" className="w-8 h-8 rounded-lg object-cover border border-slate-200" />
                            <span className="text-[10.5px] font-bold text-emerald-700">Logo ajouté ✓</span>
                          </div>
                        )}
                        <FieldErrorText message={fieldErrors.regCompanyLogo} />
                      </div>
                    )}
                  </div>
                </div>



                {/* WhatsApp / Téléphone (facultatif si e-mail rempli) + Pays du Monde */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2.5">
                  <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-700">
                    {tx(
                      lang,
                      'Numéro WhatsApp / Téléphone (facultatif si e-mail rempli)',
                      'Nimero ya WhatsApp / Telefone (soki okomi e-mail esengeli te)',
                      'WhatsApp / Phone Number (optional if email is filled)',
                      'Namba ya WhatsApp / Simu (si lazima kama barua pepe imejazwa)'
                    )}
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <div className="sm:col-span-5">
                      <select
                        id="reg-country"
                        aria-label="Pays et indicatif téléphonique"
                        value={selectedCountryCode}
                        onChange={(e) => {
                          setSelectedCountryCode(e.target.value);
                          if (fieldErrors.regPhone) setFieldErrors((prev) => ({ ...prev, regPhone: '' }));
                          setErrorMsg(null);
                        }}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-[#071A3E]"
                      >
                        {WORLD_COUNTRIES.map((country) => {
                          const isBlocked = blockedCountryCodes.includes(country.code);
                          return (
                            <option key={country.code} value={country.code}>
                              {country.flag} {country.name} ({country.dialCode}){isBlocked ? ' — Indisponible' : ''}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                    <div className="sm:col-span-7 flex items-center gap-2">
                      <span className="px-3 py-2.5 rounded-xl border border-slate-300 bg-slate-100 text-xs font-mono-num font-extrabold text-[#071A3E] shrink-0">
                        {selectedCountry.dialCode}
                      </span>
                      <input
                        id="reg-phone"
                        type="tel"
                        disabled={isSelectedCountryBlocked}
                        value={phone}
                        onChange={(e) => {
                          setPhone(e.target.value);
                          if (fieldErrors.regPhone || fieldErrors.regEmail) {
                            setFieldErrors((prev) => ({ ...prev, regPhone: '', regEmail: '' }));
                          }
                        }}
                        placeholder="812 345 678"
                        className={fieldErrorClass(Boolean(fieldErrors.regPhone), 'flex-1 min-w-0 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-mono-num disabled:bg-slate-100 disabled:text-slate-400')}
                      />
                    </div>
                  </div>
                  {isSelectedCountryBlocked && (
                    <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-extrabold text-red-700 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>
                        {tx(
                          lang,
                          'Inscription non disponible pour ce pays',
                          'Bokomi ezali te mpo na ekolo oyo',
                          'Registration is not available for this country',
                          'Usajili haupatikani kwa nchi hii'
                        )}
                      </span>
                    </div>
                  )}
                  <FieldErrorText message={fieldErrors.regPhone} />
                </div>

                {/* Adresse e-mail (facultatif si téléphone rempli) */}
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700">
                    {tx(
                      lang,
                      'Adresse e-mail (facultatif si téléphone rempli)',
                      'Adresse e-mail (soki okomi telefone esengeli te)',
                      'Email address (optional if phone is filled)',
                      'Barua pepe (si lazima kama simu imejazwa)'
                    )}
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    value={regEmail}
                    onChange={(e) => {
                      setRegEmail(e.target.value);
                      if (fieldErrors.regEmail || fieldErrors.regPhone) {
                        setFieldErrors((prev) => ({ ...prev, regEmail: '', regPhone: '' }));
                      }
                    }}
                    placeholder="exemple@email.com"
                    className={fieldErrorClass(Boolean(fieldErrors.regEmail), 'w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm')}
                  />
                  <p className="text-[11px] text-slate-500">
                    {tx(
                      lang,
                      'Remplissez au moins un des deux : Téléphone OU E-mail (1 compte par contact).',
                      'Koma ata moko na kati ya mibale : Telefone TO E-mail.',
                      'Fill in at least one: Phone OR Email (1 account per contact).',
                      'Jaza angalau moja kati ya hizi mbili: Simu AU Barua pepe.'
                    )}
                  </p>
                  <FieldErrorText message={fieldErrors.regEmail} />
                </div>

                <DrcLocationFields
                  province={province}
                  commune={commune}
                  onChangeProvince={setProvince}
                  onChangeCommune={setCommune}
                />

                <details className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
                  <summary className="text-xs font-bold text-[#071A3E] cursor-pointer select-none">
                    {tx(lang, 'Quartier / Avenue / N° Parcelle (facultatif — recommandé pour SOS)', 'Quartier / Balabala / Nimero ya Lopango (soki olingi — malamu mpo na SOS)', 'Neighborhood / Avenue / Plot No. (optional — recommended for SOS)', 'Mtaa / Barabara / Namba ya Kiwanja (hiari — inapendekezwa kwa SOS)')}
                  </summary>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {tx(lang, 'Quartier', 'Quartier', 'Neighborhood', 'Mtaa')}
                      </label>
                      <input
                        type="text"
                        value={quartier}
                        onChange={(e) => setQuartier(e.target.value)}
                        placeholder={tx(lang, 'Ex. Golf / Himbi', 'Ndakisa: Matonge / Bandal', 'e.g. Gombe / Limete', 'Mfano: Gombe / Limete')}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {tx(lang, 'Avenue (privé)', 'Balabala (sekele)', 'Avenue (private)', 'Barabara (faragha)')}
                      </label>
                      <input
                        type="text"
                        value={avenue}
                        onChange={(e) => setAvenue(e.target.value)}
                        placeholder={tx(lang, 'Ex. Av. Kasavubu', 'Ndakisa: Av. Kasavubu', 'e.g. Av. Kasavubu', 'Mfano: Av. Kasavubu')}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {tx(lang, 'N° Parcelle (privé)', 'Nimero ya Lopango (sekele)', 'Plot No. (private)', 'Namba ya Kiwanja (faragha)')}
                      </label>
                      <input
                        type="text"
                        value={parcelNumber}
                        onChange={(e) => setParcelNumber(e.target.value)}
                        placeholder="Ex. 42 bis"
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                </details>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {tx(lang, 'Type de Compte *', 'Lolenge ya Compte *', 'Account Type *', 'Aina ya Akaunti *')}
                  </label>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as RegistrationAccountType)}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
                  >
                    <option value="CLIENT">
                      {tx(lang, 'Client — Inscription 30s gratuite (NAYO-CL)', 'Client — Bokomi ofele na seconde 30 (NAYO-CL)', 'Client — Free 30s sign up (NAYO-CL)', 'Mteja — Usajili wa bure wa sekunde 30 (NAYO-CL)')}
                      {!isRegistrationRoleAllowed(inscriptionsConfig, 'CLIENT').allowed ? ' (fermé)' : ''}
                    </option>
                    <option value="EXPERT">
                      {tx(lang, 'Expert / Prestataire Niveau 1 (NAYO-EX)', 'Expert / Mosali Niveau 1 (NAYO-EX)', 'Expert / Provider Level 1 (NAYO-EX)', 'Mtaalamu / Mtoa Huduma Ngazi 1 (NAYO-EX)')}
                      {!isRegistrationRoleAllowed(inscriptionsConfig, 'EXPERT').allowed ? ' (fermé)' : ''}
                    </option>
                    <option value="VENDEUR">
                      {tx(lang, 'Vendeur Matériaux / Boutique (NAYO-VD)', 'Motekisi Biloko / Butiki (NAYO-VD)', 'Seller / Shop (NAYO-VD)', 'Muuzaji Vifaa / Duka (NAYO-VD)')}
                      {!isRegistrationRoleAllowed(inscriptionsConfig, 'VENDEUR').allowed ? ' (fermé)' : ''}
                    </option>
                    <option value="FOURNISSEUR">
                      {tx(lang, 'Fournisseur Grossiste (NAYO-FO)', 'Motindi ya Gros (NAYO-FO)', 'Wholesale Supplier (NAYO-FO)', 'Msambazaji wa Jumla (NAYO-FO)')}
                      {!isRegistrationRoleAllowed(inscriptionsConfig, 'FOURNISSEUR').allowed ? ' (fermé)' : ''}
                    </option>
                    <option value="ENTREPRISE">
                      {tx(lang, 'Entreprise / Société (NAYO-EN)', 'Entreprise / Sosiyete (NAYO-EN)', 'Company / Business (NAYO-EN)', 'Kampuni / Shirika (NAYO-EN)')}
                      {!isRegistrationRoleAllowed(inscriptionsConfig, 'ENTREPRISE').allowed ? ' (fermé)' : ''}
                    </option>
                    <option value="CV">
                      {tx(lang, "Chercheur d'Emploi / CV simple (NAYO-CV)", 'Moluki Mosala / CV ya mokuse (NAYO-CV)', 'Job Seeker / Simple CV (NAYO-CV)', 'Mtafuta Kazi / CV Rahisi (NAYO-CV)')}
                      {!isRegistrationRoleAllowed(inscriptionsConfig, 'CLIENT').allowed ? ' (fermé)' : ''}
                    </option>
                  </select>
                  {(() => {
                    const selectedCheck = isRegistrationRoleAllowed(
                      inscriptionsConfig,
                      accountType === 'CV' ? 'CLIENT' : accountType
                    );
                    if (selectedCheck.allowed) return null;
                    return (
                      <div className="mt-2 p-2.5 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold">
                        {selectedCheck.message || 'Les inscriptions pour ce type de compte sont actuellement fermées.'}
                      </div>
                    );
                  })()}
                </div>

                {accountType === 'CV' && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <label className="block text-xs font-semibold text-slate-700">
                      {tx(lang, 'Ce que je sais faire (CV rapide sans document)', 'Oyo nayebi kosala (CV ya noki kozanga mokanda)', 'What I can do (quick CV without document)', 'Ninachoweza kufanya (CV ya haraka bila hati)')}
                    </label>
                    <input
                      type="text"
                      value={regCvSummary}
                      onChange={(e) => setRegCvSummary(e.target.value)}
                      placeholder={tx(lang, "Ex. Chauffeur permis B, Caissière, Maçon 5 ans d'expérience...", 'Ndakisa: Shofele, Caissière, Maçon...', 'e.g. Driver License B, Cashier, Mason 5 yrs exp...', 'Mfano: Dereva, Keshia, Mjenzi uzoefu wa miaka 5...')}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                )}

                {(accountType === 'EXPERT' || accountType === 'VENDEUR' || accountType === 'FOURNISSEUR' || accountType === 'ENTREPRISE') && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                    <p className="text-[11px] font-bold text-[#071A3E]">
                      {accountType === 'ENTREPRISE'
                        ? tx(lang, 'Inscription Entreprise simple (NAYO-ENT) · Obligatoire : Nom, Téléphone/WhatsApp, Domaine et Code secret.', 'Bokomi ya Entreprise ya pete (NAYO-ENT) · Esengeli : Nkombo, Telefone/WhatsApp, Mosala mpe Code secret.', 'Simple Company Sign Up (NAYO-ENT) · Required: Name, Phone/WhatsApp, Sector and Secret code.', 'Usajili Rahisi wa Kampuni (NAYO-ENT) · Lazima: Jina, Simu/WhatsApp, Sekta na Nambari ya siri.')
                        : tx(lang, 'Niveau 1 rapide (NOUVEAU - À VÉRIFIER) · Vous pourrez ajouter vos preuves Niveau 2 après connexion.', 'Niveau 1 ya noki (YA SIKA - KOTALA) · Okoki kobakisa mikanda ya Niveau 2 nsima ya kokota.', 'Quick Level 1 (NEW - TO VERIFY) · You can add Level 2 documents after signing in.', 'Ngazi 1 ya haraka (MPYA - KUTHIBITISHWA) · Unaweza kuongeza hati za Ngazi 2 baada ya kuingia.')}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 mb-1">
                          {accountType === 'ENTREPRISE'
                            ? tx(lang, 'Domaine d’activité *', 'Mosala ya entreprise *', 'Business sector *', 'Sekta ya biashara *')
                            : tx(lang, 'Métier / Produits / Activité *', 'Mosala / Biloko / Makambo *', 'Trade / Products / Activity *', 'Kazi / Bidhaa / Shughuli *')}
                        </label>
                        <input
                          id="reg-profession"
                          type="text"
                          required
                          value={regProfession}
                          onChange={(e) => {
                            setRegProfession(e.target.value);
                            if (fieldErrors.regProfession) setFieldErrors((prev) => ({ ...prev, regProfession: '' }));
                          }}
                          placeholder={
                            accountType === 'ENTREPRISE'
                              ? tx(lang, 'Ex. Construction, Commerce, Transport, Tech...', 'Ndakisa: Botongi, Mombongo, Transport...', 'e.g. Construction, Trade, Transport, Tech...', 'Mfano: Ujenzi, Biashara, Usafiri, Teknolojia...')
                              : tx(lang, 'Ex. Plombier / Dépôt Ciment', 'Ndakisa: Plombier / Depo Sima', 'e.g. Plumber / Cement Depot', 'Mfano: Fundi Bomba / Bohari ya Saruji')
                          }
                          className={fieldErrorClass(Boolean(fieldErrors.regProfession), 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm')}
                        />
                        <FieldErrorText message={fieldErrors.regProfession} />
                      </div>
                      {accountType === 'ENTREPRISE' ? (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            {tx(lang, 'Catégorie principale *', 'Lolenge ya liboso *', 'Main category *', 'Kategoria kuu *')}
                          </label>
                          <select
                            value={regCompanyCategory}
                            onChange={(e) => setRegCompanyCategory(e.target.value as 'VENTE' | 'SERVICE' | 'RECRUTEMENT')}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                          >
                            <option value="VENTE">{tx(lang, 'Vente (Produits — Prix obligatoire)', 'Botekisi (Biloko — Talo esengeli)', 'Sales (Products — Price required)', 'Mauzo (Bidhaa — Bei inahitajika)')}</option>
                            <option value="SERVICE">{tx(lang, 'Service (Tarif optionnel / À discuter)', 'Mosala (Talo soki olingi / Tokosolola)', 'Service (Rate optional / Negotiable)', 'Huduma (Bei hiari / Mazungumzo)')}</option>
                            <option value="RECRUTEMENT">{tx(lang, 'Recrutement (Aucun prix)', 'Koluka basali (Talo te)', 'Recruitment (No price)', 'Ajira (Hakuna bei)')}</option>
                          </select>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            {t.deptsAndServicesTitle}
                          </label>
                          <select
                            value={regDepartmentId}
                            onChange={(e) => setRegDepartmentId(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 dark:text-white px-3 py-2 text-sm"
                          >
                            {departments.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.name}
                              </option>
                            ))}
                          </select>
                        </div>
                      )}
                    </div>

                    {accountType === 'ENTREPRISE' && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        {regCompanyCategory !== 'RECRUTEMENT' && (
                          <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">
                              {regCompanyCategory === 'VENTE'
                                ? tx(lang, 'Prix produit (CDF) — Obligatoire *', 'Talo ya eloko (CDF) — Esengeli *', 'Product price (CDF) — Required *', 'Bei ya bidhaa (CDF) — Lazima *')
                                : tx(lang, 'Tarif indicatif (CDF — facultatif, sinon Prix à discuter)', 'Talo ya mosala (CDF — soki olingi)', 'Indicative rate (CDF — optional)', 'Bei elekezi (CDF — hiari)')}
                            </label>
                            <input
                              id="reg-company-price"
                              type="number"
                              min={0}
                              required={regCompanyCategory === 'VENTE'}
                              value={regCompanyPrice}
                              onChange={(e) => {
                                setRegCompanyPrice(e.target.value);
                                if (fieldErrors.regCompanyPrice) setFieldErrors((prev) => ({ ...prev, regCompanyPrice: '' }));
                              }}
                              placeholder="Ex. 45000"
                              className={fieldErrorClass(Boolean(fieldErrors.regCompanyPrice), 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono-num')}
                            />
                            <FieldErrorText message={fieldErrors.regCompanyPrice} />
                          </div>
                        )}
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 mb-1">
                            {tx(lang, 'Site web (optionnel)', 'Site web (soki olingi)', 'Website (optional)', 'Tovuti (hiari)')}
                          </label>
                          <input
                            type="url"
                            value={regCompanyWebsite}
                            onChange={(e) => setRegCompanyWebsite(e.target.value)}
                            placeholder="https://monentreprise.cd"
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                          />
                        </div>
                        <input
                          type="text"
                          value={regCompanyOffers}
                          onChange={(e) => setRegCompanyOffers(e.target.value)}
                          placeholder={tx(lang, 'Offres commerciales (optionnel)', 'Ba offres ya mombongo (soki olingi)', 'Commercial offers (optional)', 'Ofa za kibiashara (hiari)')}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          value={regCompanyDesc}
                          onChange={(e) => setRegCompanyDesc(e.target.value)}
                          placeholder={tx(lang, 'Description courte (optionnel)', 'Ndimbola ya mokuse (soki olingi)', 'Short description (optional)', 'Maelezo mafupi (hiari)')}
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                        />
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700">
                        <input
                          type="checkbox"
                          checked={regCanTravel}
                          onChange={(e) => setRegCanTravel(e.target.checked)}
                          className="accent-[#00C2A8]"
                        />
                        {tx(lang, 'Je peux me déplacer dans d’autres communes / provinces', 'Nakoki kokende na ba komini / ba provinces misusu', 'I can travel to other municipalities / provinces', 'Ninaweza kusafiri hadi manispaa / mikoa mingine')}
                      </label>
                      <button
                        type="button"
                        onClick={handleCaptureGps}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold ${
                          gpsStatus === 'ok' ? 'bg-[#00C2A8] text-[#071A3E]' : 'bg-[#071A3E] text-white'
                        }`}
                      >
                        <Navigation className="w-3.5 h-3.5" />
                        {gpsStatus === 'ok'
                          ? tx(lang, 'GPS capturé ✓', 'GPS ezwami ✓', 'GPS captured ✓', 'GPS imehifadhiwa ✓')
                          : tx(lang, 'Partager ma position GPS', 'Kabola esika nazali (GPS)', 'Share GPS location', 'Shiriki mahali pa GPS')}
                      </button>
                    </div>

                    {/* DOCUMENT D'IDENTITÉ + ADRESSE OBLIGATOIRES + SCAN ANTI-IA (POINTS 10, 11, 12) */}
                    <div className="p-3.5 rounded-2xl bg-amber-50/80 border border-amber-300 space-y-3 mt-2">
                      <div>
                        <label className="block text-xs font-extrabold text-[#0A2A5E] mb-1">
                          {tx(
                            lang,
                            'Adresse complète exacte (Quartier, Avenue, N°) *',
                            'Adresse mobimba ya solo (Quartier, Balabala, N°) *',
                            'Complete residential address (Neighborhood, Street, No.) *',
                            'Anwani kamili (Mtaa, Barabara, Namba) *',
                            'Endereço completo exato (Bairro, Avenida, N.º) *',
                            'Dirección completa exacta (Barrio, Avenida, N.°) *'
                          )}
                        </label>
                        <input
                          id="reg-address-exact"
                          type="text"
                          value={regAddressExact}
                          onChange={(e) => {
                            setRegAddressExact(e.target.value);
                            if (fieldErrors.regAddressExact) setFieldErrors((prev) => ({ ...prev, regAddressExact: '' }));
                          }}
                          placeholder="Ex. Q/Matonge, Av. Kasa-Vubu N°24"
                          className={fieldErrorClass(Boolean(fieldErrors.regAddressExact), 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm')}
                        />
                        <FieldErrorText message={fieldErrors.regAddressExact} />
                      </div>

                      <div id="reg-id-doc-type" className="space-y-1.5">
                        <p className="text-xs font-extrabold text-[#0A2A5E]">
                          {tx(
                            lang,
                            "Type de pièce d'identité (cochez 1 choix obligatoire) *",
                            'Lolenge ya mokanda ya identité (pona 1 esengeli) *',
                            'Identity Document Type (check 1 required) *',
                            'Aina ya kitambulisho (chagua 1 lazima) *',
                            'Tipo de documento de identidade (marque 1 obrigatório) *',
                            'Tipo de documento de identidad (marca 1 obligatorio) *'
                          )}
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          {ID_DOCUMENT_OPTIONS.map((opt) => {
                            const checked = regIdDocType === opt.value;
                            return (
                              <label
                                key={opt.value}
                                className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                                  checked
                                    ? 'bg-[#071A3E] text-[#FFC107] border-[#071A3E]'
                                    : 'bg-white text-slate-700 border-slate-300'
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(ev) => {
                                    setRegIdDocType(ev.target.checked ? opt.value : '');
                                    if (fieldErrors.regIdDocType) setFieldErrors((prev) => ({ ...prev, regIdDocType: '' }));
                                  }}
                                  className="accent-[#00C2A8] w-4 h-4 shrink-0"
                                />
                                <span>{opt.label[lang] || opt.label.fr}</span>
                              </label>
                            );
                          })}
                        </div>
                        <FieldErrorText message={fieldErrors.regIdDocType} />
                      </div>

                      <div id="reg-id-doc-photo" className="space-y-1.5">
                        <label className="block text-xs font-extrabold text-[#0A2A5E]">
                          {tx(
                            lang,
                            "Photo réelle du document d'identité original *",
                            'Fɔtɔ ya solo ya mokanda ya identité *',
                            'Real photo of original identity document *',
                            'Picha halisi ya kitambulisho chako *',
                            'Foto real do documento de identidade original *',
                            'Foto real del documento de identidad original *'
                          )}
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          <label className="h-11 rounded-xl border border-dashed border-[#0A2A5E] bg-white px-2.5 flex items-center justify-center gap-1.5 cursor-pointer text-[11px] font-bold text-[#0A2A5E] hover:border-[#00C2A8]">
                            <Camera className="w-4 h-4 text-[#00C2A8] shrink-0" />
                            <span className="truncate">
                              {regIdScanBusy
                                ? 'Vérification...'
                                : regIdDocPhotoUrl
                                  ? 'Reprendre photo ✓'
                                  : 'Prendre une photo'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              capture="environment"
                              className="sr-only"
                              onChange={(ev) => void handleRegIdDocFile(ev)}
                            />
                          </label>
                          <label className="h-11 rounded-xl border border-dashed border-[#0A2A5E] bg-white px-2.5 flex items-center justify-center gap-1.5 cursor-pointer text-[11px] font-bold text-[#0A2A5E] hover:border-[#00C2A8]">
                            <ImageIcon className="w-4 h-4 text-[#00C2A8] shrink-0" />
                            <span className="truncate">
                              {regIdDocPhotoUrl ? 'Galerie ✓' : 'Galerie'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(ev) => void handleRegIdDocFile(ev)}
                            />
                          </label>
                        </div>
                        {regIdDocPhotoUrl && (
                          <div className="flex items-center gap-2 pt-1">
                            <img src={regIdDocPhotoUrl} alt="Pièce ID" className="h-14 w-20 object-cover rounded-lg border border-slate-200" />
                            {regIdAuthResult && (
                              <span
                                className={`px-2.5 py-1 rounded-lg text-[10.5px] font-black leading-tight ${
                                  regIdAuthResult.verdict === 'DOCUMENT_AUTHENTIQUE'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : regIdAuthResult.verdict === 'DOCUMENT_NON_AUTHENTIQUE'
                                      ? 'bg-red-100 text-red-700'
                                      : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {regIdAuthResult.verdict === 'DOCUMENT_NON_AUTHENTIQUE'
                                  ? 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL'
                                  : regIdAuthResult.verdict === 'DOCUMENT_AUTHENTIQUE'
                                    ? `✓ DOCUMENT AUTHENTIQUE (${regIdAuthResult.confidence}%)`
                                    : `EN ATTENTE VÉRIFICATION MANUELLE (${regIdAuthResult.confidence}%)`}
                              </span>
                            )}
                          </div>
                        )}
                        <FieldErrorText message={fieldErrors.regIdDocPhoto} />
                      </div>

                      {accountType === 'EXPERT' && (
                        <div id="reg-diploma-doc" className="p-3 rounded-xl bg-white border border-sky-200 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label className="text-xs font-extrabold text-[#0A2A5E]">
                              {tx(
                                lang,
                                'Diplôme / Attestation / Certificat (Facultatif — active [✓ VÉRIFIÉ])',
                                'Diplôme / Certificat (Soki olingi — epesaka [✓ VÉRIFIÉ])',
                                'Diploma / Certificate (Optional — unlocks [✓ VÉRIFIÉ] badge)',
                                'Shahada / Cheti (Hiari — huwasha [✓ VÉRIFIÉ])',
                                'Diploma / Certificado (Opcional — ativa [✓ VÉRIFIÉ])',
                                'Diploma / Certificado (Opcional — activa [✓ VÉRIFIÉ])'
                              )}
                            </label>
                            {regDiplomaDocUrl && regDiplomaAuthResult?.verdict !== 'DOCUMENT_NON_AUTHENTIQUE' && (
                              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-800 text-[11px] font-black">
                                [✓ VÉRIFIÉ]
                              </span>
                            )}
                          </div>
                          <label className="w-full h-10 rounded-xl border border-dashed border-sky-400 bg-sky-50/40 px-3 flex items-center justify-center gap-2 cursor-pointer text-xs font-bold text-[#0A2A5E]">
                            <FileText className="w-4 h-4 text-sky-600" />
                            <span>
                              {regDiplomaScanBusy
                                ? 'Analyse du certificat...'
                                : regDiplomaFileName || 'Importer diplôme ou certificat (Optionnel)'}
                            </span>
                            <input
                              type="file"
                              accept="image/*,.pdf"
                              className="hidden"
                              onChange={async (ev) => {
                                const file = ev.target.files?.[0];
                                if (!file) return;
                                setRegDiplomaScanBusy(true);
                                setRegDiplomaFileName(file.name);
                                try {
                                  let url = '';
                                  if (file.type.startsWith('image/')) {
                                    url = await validateAndCompressRegistrationPhoto(file, 1080, 0.82);
                                  } else {
                                    url = await new Promise<string>((resolve, reject) => {
                                      const r = new FileReader();
                                      r.onload = () => resolve(String(r.result || ''));
                                      r.onerror = () => reject(new Error('read error'));
                                      r.readAsDataURL(file);
                                    });
                                  }
                                  setRegDiplomaDocUrl(url);
                                  const resAuth = await verifyDocumentAuthenticity(url, 'DIPLOMA', file.name);
                                  setRegDiplomaAuthResult(resAuth);
                                  if (resAuth.verdict === 'DOCUMENT_NON_AUTHENTIQUE') {
                                    setFieldErrors((prev) => ({
                                      ...prev,
                                      regDiplomaDoc: 'DOCUMENT NON AUTHENTIQUE - VEUILLEZ PRENDRE UNE VRAIE PHOTO DE VOTRE DOCUMENT ORIGINAL',
                                    }));
                                  } else {
                                    setFieldErrors((prev) => ({ ...prev, regDiplomaDoc: '' }));
                                  }
                                } catch {
                                  setErrorMsg('Impossible de lire le certificat.');
                                } finally {
                                  setRegDiplomaScanBusy(false);
                                  ev.target.value = '';
                                }
                              }}
                            />
                          </label>
                          <FieldErrorText message={fieldErrors.regDiplomaDoc} />
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {tx(lang, 'Choisis ton Code Secret (4 chiffres) *', 'Pona Code Secret na yo (ba chiffres 4) *', 'Choose your Secret Code (4 digits) *', 'Chagua Nambari yako ya Siri (tarakimu 4) *')}
                  </label>
                  <div className="relative">
                    <input
                      id="reg-secret-code"
                      type={showSecretCode ? 'text' : 'password'}
                      inputMode="numeric"
                      required
                      maxLength={4}
                      minLength={4}
                      value={secretCode}
                      onChange={(e) => {
                        setSecretCode(e.target.value.replace(/\D/g, '').slice(0, 4));
                        if (fieldErrors.regSecretCode) setFieldErrors((prev) => ({ ...prev, regSecretCode: '' }));
                      }}
                      placeholder="Ex. 4582"
                      className={fieldErrorClass(Boolean(fieldErrors.regSecretCode), 'w-full rounded-xl border border-slate-300 pl-3.5 pr-11 py-2.5 text-sm font-mono-num tracking-widest')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecretCode((v) => !v)}
                      aria-label={showSecretCode ? tx(lang, 'Masquer le code', 'Bomba code', 'Hide code', 'Ficha msimbo') : tx(lang, 'Voir le code', 'Tala code', 'Show code', 'Onyesha msimbo')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-[#0A2A5E]"
                    >
                      {showSecretCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <FieldErrorText message={fieldErrors.regSecretCode} />
                </div>

                <div>
                  <label
                    id="reg-conditions"
                    className={fieldErrorClass(
                      Boolean(fieldErrors.regConditions),
                      'flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer text-xs text-slate-700'
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={conditionsAccepted}
                      onChange={(e) => {
                        setConditionsAccepted(e.target.checked);
                        if (fieldErrors.regConditions) setFieldErrors((prev) => ({ ...prev, regConditions: '' }));
                      }}
                      className="mt-0.5 w-4 h-4 accent-[#00C2A8] shrink-0"
                    />
                    <span className="leading-snug">
                      <strong>{t.acceptTermsLabel}.</strong>{' '}
                      Photo réelle prise avec appareil photo (IA interdite), référence carte d&apos;électeur / KYC pour vendeurs et ADEM Ciel Ouvert (Réserver une table = Devenir Vendeur). Un compte non conforme peut être suspendu.{' '}
                      {onOpenConditions && (
                        <button
                          type="button"
                          onClick={(ev) => {
                            ev.preventDefault();
                            onOpenConditions();
                          }}
                          className="font-extrabold text-[#071A3E] underline hover:text-[#00C2A8]"
                        >
                          ({t.conditionsBtn})
                        </button>
                      )}
                    </span>
                  </label>
                  <FieldErrorText message={fieldErrors.regConditions} />
                </div>

                <button
                  type="submit"
                  disabled={
                    loading ||
                    isLocked('auth-submit') ||
                    isSelectedCountryBlocked ||
                    !isRegistrationRoleAllowed(
                      inscriptionsConfig,
                      accountType === 'CV' ? 'CLIENT' : accountType
                    ).allowed
                  }
                  className="w-full min-h-[48px] rounded-xl bg-[#00C2A8] text-[#071A3E] text-sm font-extrabold hover:bg-[#00d4b7] transition-colors disabled:opacity-60"
                >
                  <BusyLabel
                    busy={loading || isLocked('auth-submit')}
                    label={
                      !isRegistrationRoleAllowed(
                        inscriptionsConfig,
                        accountType === 'CV' ? 'CLIENT' : accountType
                      ).allowed
                        ? 'INSCRIPTIONS FERMÉES'
                        : tx(lang, 'INSCRIPTION UTILISATEUR NAYOPRO', 'BOKOMI YA MOSALELI NAYOPRO', 'CREATE MY NAYOPRO ACCOUNT', 'UNDA AKAUNTI YA NAYOPRO')
                    }
                    loadingText={tx(lang, 'Création du compte...', 'Ezali kosala compte...', 'Creating account...', 'Inaunda akaunti...')}
                  />
                </button>
              </>
            )}

            {mode === 'login' && (
              <>
                <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 text-[11px] sm:text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod('code');
                      setErrorMsg(null);
                    }}
                    className={`py-2 px-1 rounded-lg transition-colors truncate ${
                      loginMethod === 'code' ? 'bg-white text-[#071A3E] shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {tx(lang, 'Matricule + Code', 'Matricule + Code', 'ID + Code', 'Nambari + Siri', 'ID + Código', 'ID + Código')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod('password');
                      setErrorMsg(null);
                    }}
                    className={`py-2 px-1 rounded-lg transition-colors truncate ${
                      loginMethod === 'password' ? 'bg-white text-[#071A3E] shadow-sm' : 'text-slate-600'
                    }`}
                  >
                    {tx(lang, 'Téléphone + 4 chiffres', 'Telefone + 4 chiffres', 'Phone + 4 digits', 'Simu + Tarakimu 4', 'Tel + 4 dígitos', 'Tel + 4 dígitos')}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginMethod('employee');
                      setErrorMsg(null);
                    }}
                    className={`py-2 px-1 rounded-lg transition-colors truncate ${
                      loginMethod === 'employee'
                        ? 'bg-[#071A3E] text-[#FFC107] shadow-sm'
                        : 'text-[#071A3E] hover:bg-white/70'
                    }`}
                  >
                    {tx(lang, "Code d'Accès Employé", 'Code ya Mosali', 'Staff Access Code', 'Msimbo wa Kazi', 'Código de Colaborador', 'Código de Empleado')}
                  </button>
                </div>

                {loginMethod === 'employee' ? (
                  <>
                    <div className="p-3 rounded-xl bg-[#071A3E]/5 border border-[#071A3E]/15 text-[11px] font-semibold text-[#071A3E]">
                      {tx(
                        lang,
                        "Espace Personnel NAYOPRO · Saisissez le Code d'Accès et le mot de passe attribués par le Patron.",
                        "Esika ya Basali NAYOPRO · Koma Code ya Accès mpe mot de passe oyo Patron apesi yo.",
                        'NAYOPRO Staff Space · Enter the Access Code and password issued by the Boss.',
                        'Nafasi ya Wafanyakazi NAYOPRO · Weka Msimbo wa Kazi na nenosiri ulilopewa na Bosi.',
                        'Espaço de Colaborador NAYOPRO · Introduza o Código de Acesso e a palavra-passe atribuídos pelo Patrão.',
                        'Espacio de Empleado NAYOPRO · Introduce el Código de Acceso y contraseña asignados por el Patrón.'
                      )}
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {tx(lang, "Code d'Accès Employé *", 'Code ya Accès Employé *', 'Employee Access Code *', 'Msimbo wa Kazi *', 'Código de Acesso de Colaborador *', 'Código de Acceso de Empleado *')}
                      </label>
                      <input
                        id="login-emp-code"
                        type="text"
                        required
                        value={empAccessCode}
                        onChange={(e) => {
                          setEmpAccessCode(e.target.value.toUpperCase());
                          if (fieldErrors.empAccessCode) setFieldErrors((prev) => ({ ...prev, empAccessCode: '' }));
                        }}
                        placeholder="Ex. NAYO-LUB-001"
                        className={fieldErrorClass(Boolean(fieldErrors.empAccessCode), 'w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono-num uppercase')}
                      />
                      <FieldErrorText message={fieldErrors.empAccessCode} />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {tx(lang, 'Mot de passe employé *', 'Mot de passe ya mosali *', 'Employee password *', 'Nenosiri la mfanyakazi *', 'Palavra-passe de colaborador *', 'Contraseña de empleado *')}
                      </label>
                      <div className="relative">
                        <input
                          id="login-emp-password"
                          type={showEmpPassword ? 'text' : 'password'}
                          required
                          value={empPassword}
                          onChange={(e) => {
                            setEmpPassword(e.target.value);
                            if (fieldErrors.empPassword) setFieldErrors((prev) => ({ ...prev, empPassword: '' }));
                          }}
                          placeholder="••••••••"
                          className={fieldErrorClass(Boolean(fieldErrors.empPassword), 'w-full rounded-xl border border-slate-300 pl-3.5 pr-11 py-2.5 text-sm')}
                        />
                        <button
                          type="button"
                          onClick={() => setShowEmpPassword((v) => !v)}
                          aria-label={showEmpPassword ? tx(lang, 'Masquer', 'Bomba', 'Hide', 'Ficha') : tx(lang, 'Voir', 'Tala', 'Show', 'Onyesha')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500"
                        >
                          {showEmpPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <FieldErrorText message={fieldErrors.empPassword} />
                    </div>
                  </>
                ) : loginMethod === 'code' ? (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {tx(lang, 'Téléphone (0853..., 243... ou +243...), Email ou Code Matricule', 'Nimero ya WhatsApp, E-mail to Matricule NAYOPRO *', 'Phone (0853..., 243... or +243...), Email or ID Code', 'Simu (0853..., 243... au +243...), Barua pepe au Kitambulisho')}
                      </label>
                      <input
                        id="login-matricule"
                        type="text"
                        required
                        value={loginMatricule}
                        onChange={(e) => {
                          setLoginMatricule(e.target.value);
                          if (fieldErrors.loginMatricule) setFieldErrors((prev) => ({ ...prev, loginMatricule: '' }));
                        }}
                        placeholder={tx(lang, '0853..., 243..., +243..., email ou NAYO-CL-0001', '0853..., 243..., +243..., email to NAYO-CL-0001', '0853..., 243..., +243..., email or NAYO-CL-0001', '0853..., 243..., +243..., email au NAYO-CL-0001')}
                        className={fieldErrorClass(Boolean(fieldErrors.loginMatricule), 'w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono-num')}
                      />
                      <FieldErrorText message={fieldErrors.loginMatricule} />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {tx(lang, 'Code Secret (4 chiffres) *', 'Code ya sekele (4 chiffres) *', 'Secret Code (4 digits) *', 'Neno la siri (tarakimu 4) *')}
                      </label>
                      <div className="relative">
                        <input
                          id="login-secret-code"
                          type={showLoginSecret ? 'text' : 'password'}
                          inputMode="numeric"
                          required
                          maxLength={4}
                          value={loginSecretCode}
                          onChange={(e) => {
                            setLoginSecretCode(e.target.value.replace(/\D/g, '').slice(0, 4));
                            if (fieldErrors.loginSecretCode) setFieldErrors((prev) => ({ ...prev, loginSecretCode: '' }));
                          }}
                          placeholder={tx(lang, '4 chiffres', '4 chiffres', '4 digits', 'Tarakimu 4')}
                          className={fieldErrorClass(Boolean(fieldErrors.loginSecretCode), 'w-full rounded-xl border border-slate-300 pl-3.5 pr-11 py-2.5 text-sm font-mono-num tracking-widest')}
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginSecret((v) => !v)}
                          aria-label={showLoginSecret ? tx(lang, 'Masquer', 'Bomba', 'Hide', 'Ficha') : tx(lang, 'Voir', 'Tala', 'Show', 'Onyesha')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500"
                        >
                          {showLoginSecret ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <FieldErrorText message={fieldErrors.loginSecretCode} />
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {tx(lang, 'Téléphone (0853..., 243... ou +243...), Email ou Code Matricule', 'Telefone, E-mail to Matricule *', 'Phone (0853..., 243... or +243...), Email or ID Code', 'Simu (0853..., 243... au +243...), Barua pepe au Kitambulisho')}
                      </label>
                      <input
                        id="login-phone"
                        type="text"
                        required
                        value={loginPhone}
                        onChange={(e) => {
                          setLoginPhone(e.target.value);
                          if (fieldErrors.loginPhone) setFieldErrors((prev) => ({ ...prev, loginPhone: '' }));
                        }}
                        placeholder="0853..., 243..., +243..., email ou NAYO-CL-0001"
                        className={fieldErrorClass(Boolean(fieldErrors.loginPhone), 'w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono-num')}
                      />
                      <FieldErrorText message={fieldErrors.loginPhone} />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {tx(lang, 'Code Secret (4 chiffres) ou Mot de passe *', 'Code ya sekele (4 chiffres) to Mot de passe *', 'Secret Code (4 digits) or Password *', 'Neno la siri (tarakimu 4) au Nenosiri *')}
                      </label>
                      <div className="relative">
                        <input
                          id="login-password"
                          type={showLoginPassword ? 'text' : 'password'}
                          required
                          maxLength={64}
                          value={loginPassword}
                          onChange={(e) => {
                            setLoginPassword(e.target.value);
                            if (fieldErrors.loginPassword) setFieldErrors((prev) => ({ ...prev, loginPassword: '' }));
                          }}
                          placeholder="4 chiffres ou mot de passe"
                          className={fieldErrorClass(Boolean(fieldErrors.loginPassword), 'w-full rounded-xl border border-slate-300 pl-3.5 pr-11 py-2.5 text-sm font-mono-num')}
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPassword((v) => !v)}
                          aria-label={showLoginPassword ? tx(lang, 'Masquer', 'Bomba', 'Hide', 'Ficha') : tx(lang, 'Voir', 'Tala', 'Show', 'Onyesha')}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500"
                        >
                          {showLoginPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                      <FieldErrorText message={fieldErrors.loginPassword} />
                    </div>
                  </>
                )}

                <button
                  type="submit"
                  disabled={loading || isLocked('auth-submit')}
                  className="w-full min-h-[46px] rounded-xl bg-[#071A3E] text-white text-sm font-extrabold hover:bg-[#0A2A5E] disabled:opacity-60"
                >
                  <BusyLabel
                    busy={loading || isLocked('auth-submit')}
                    label={
                      loginMethod === 'employee'
                        ? tx(lang, 'OUVRIR MON ESPACE EMPLOYÉ', 'FUNGOLA ESIKA YA MOSALI', 'OPEN MY STAFF WORKSPACE', 'FUNGUA KAZI YANGU', 'ABRIR ESPAÇO DE COLABORADOR', 'ABRIR ESPACIO DE EMPLEADO')
                        : tx(lang, 'ENTRER DANS NAYOPRO', 'KOTA NA NAYOPRO', 'SIGN IN TO NAYOPRO', 'INGIA NAYOPRO')
                    }
                    loadingText={tx(lang, 'Connexion...', 'Ezali kokota...', 'Signing in...', 'Inaingia...')}
                  />
                </button>

                <div className="text-center space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setShowForgotSecret((v) => !v)}
                    className="text-xs font-semibold text-[#0A2A5E] underline"
                  >
                    {tx(lang, 'J’ai oublié mon Code Secret', 'Nabosani Code na ngai ya sekele', 'I forgot my Secret Code', 'Nimesahau Neno langu la siri')}
                  </button>

                  {showForgotSecret && (
                    <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-2.5">
                      <p className="text-xs font-bold text-[#071A3E]">
                        {tx(
                          lang,
                          'Réinitialisation sur votre numéro WhatsApp vérifié',
                          'Bozongisi ya code na nimero na yo ya WhatsApp oyo endimami',
                          'Reset via your verified WhatsApp number',
                          'Weka upya kupitia nambari yako ya WhatsApp iliyothibitishwa'
                        )}
                      </p>
                      <div className="flex gap-2">
                        <input
                          id="forgot-phone"
                          type="tel"
                          value={forgotPhone}
                          onChange={(e) => {
                            setForgotPhone(e.target.value);
                            if (fieldErrors.forgotPhone) setFieldErrors((prev) => ({ ...prev, forgotPhone: '' }));
                          }}
                          placeholder="+243 812 345 678"
                          className={fieldErrorClass(Boolean(fieldErrors.forgotPhone), 'flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono-num')}
                        />
                        <button
                          type="button"
                          disabled={isLocked('auth-forgot-otp')}
                          onClick={() => void handleSendForgotOtp()}
                          className="px-3 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-bold shrink-0 disabled:opacity-60"
                        >
                          <BusyLabel
                            busy={isLocked('auth-forgot-otp')}
                            label={tx(lang, 'Envoyer OTP', 'Tinda OTP', 'Send OTP', 'Tuma OTP')}
                            loadingText={tx(lang, 'Envoi...', 'Ezali kotinda...', 'Sending...', 'Inatuma...')}
                          />
                        </button>
                      </div>
                      <FieldErrorText message={fieldErrors.forgotPhone} />
                      {forgotOtpHint && (
                        <p className="text-[11px] font-bold text-[#0A2A5E] bg-[#00C2A8]/15 px-3 py-1.5 rounded-lg font-mono-num">
                          {forgotOtpHint}
                        </p>
                      )}
                      {forgotOtpSent && (
                        <>
                          <div>
                            <input
                              id="forgot-otp-code"
                              type="text"
                              inputMode="numeric"
                              maxLength={6}
                              value={forgotOtpCode}
                              onChange={(e) => {
                                setForgotOtpCode(e.target.value.replace(/\D/g, ''));
                                if (fieldErrors.forgotOtpCode) setFieldErrors((prev) => ({ ...prev, forgotOtpCode: '' }));
                              }}
                              placeholder={tx(lang, 'Code WhatsApp 6 chiffres', 'Code WhatsApp ya 6 chiffres', '6-digit WhatsApp Code', 'Msimbo wa WhatsApp tarakimu 6')}
                              className={fieldErrorClass(Boolean(fieldErrors.forgotOtpCode), 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono-num')}
                            />
                            <FieldErrorText message={fieldErrors.forgotOtpCode} />
                          </div>
                          <div>
                            <input
                              id="forgot-new-secret"
                              type="text"
                              inputMode="numeric"
                              maxLength={4}
                              value={forgotNewSecret}
                              onChange={(e) => {
                                setForgotNewSecret(e.target.value.replace(/\D/g, '').slice(0, 4));
                                if (fieldErrors.forgotNewSecret) setFieldErrors((prev) => ({ ...prev, forgotNewSecret: '' }));
                              }}
                              placeholder={tx(lang, 'Nouveau Code Secret (4 chiffres)', 'Code ya sekele ya sika (4 chiffres)', 'New Secret Code (4 digits)', 'Neno jipya la siri (tarakimu 4)')}
                              className={fieldErrorClass(Boolean(fieldErrors.forgotNewSecret), 'w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono-num')}
                            />
                            <FieldErrorText message={fieldErrors.forgotNewSecret} />
                          </div>
                          <button
                            type="button"
                            disabled={loading || isLocked('auth-forgot-reset')}
                            onClick={() => void handleResetSecretCodeSubmit()}
                            className="w-full py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold disabled:opacity-60"
                          >
                            <BusyLabel
                              busy={loading || isLocked('auth-forgot-reset')}
                              label={tx(lang, 'Valider nouveau Code Secret', 'Ndima Code ya sekele ya sika', 'Confirm new Secret Code', 'Thibitisha Neno jipya la siri')}
                              loadingText={tx(lang, 'Validation...', 'Ezali kondima...', 'Confirming...', 'Inathibitisha...')}
                            />
                          </button>
                        </>
                      )}
                    </div>
                  )}
                </div>
              </>
            )}
          </form>
        </div>
      </div>

      {boss2faChallenge && (
        <div className="fixed inset-0 z-[90] bg-black/70 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="w-full max-w-md bg-white rounded-3xl border border-slate-200 p-6 shadow-2xl my-auto">
            <Boss2faStepPanel
              challenge={boss2faChallenge}
              onUpdateChallenge={setBoss2faChallenge}
              onVerified={(token, user, provider) => {
                setBoss2faChallenge(null);
                onAuthenticated(token, user, provider, false);
              }}
              onCancel={() => {
                setBoss2faChallenge(null);
                setErrorMsg(null);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
