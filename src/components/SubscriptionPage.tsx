import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  FileText,
  Globe,
  Mail,
  MessageCircle,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import { api, buildWhatsAppLink } from '../lib/api.ts';
import { computeStripePlanPricing, type StripeCardCurrency } from '../../shared/stripePricing.ts';
import { resolveEffectiveSubscription } from '../lib/effectiveSubscription.ts';
import {
  sanitizePayerNameForPrefill,
  sanitizePayerPhoneForPrefill,
  validatePayerIdentity,
} from '../../shared/paymentValidation.ts';
import { formatSpaced, resolveSubscriptionConfig, useCurrency } from '../lib/currency.tsx';
import { PaymentLogo } from './PaymentLogo.tsx';
import {
  CATEGORY_CODES,
  SUBSCRIPTION_CATEGORIES,
  computeRemainingCountdown,
  findCategoryForAmount,
  formatDateTimeExactCongo,
  getCategoryPriceForProfile,
  matchesOfficialRecipient,
  normalizePhoneDigits,
  normalizeRefKey,
  resolvePaymentNumbers,
  sanitizePaymentNumbers,
  validateOperatorReferenceFormat,
} from '../lib/currencyMath.ts';
import { fieldErrorClass, FieldErrorText, focusAndShakeField } from '../lib/formValidation.ts';
import { CONDITIONS_ARTICLES, tx, useLanguage } from '../lib/i18n.tsx';
import { useActionLock, BusyLabel } from '../lib/useActionLock.ts';
import { compressImageFile } from '../lib/v5Assets.ts';
import { MAX_PHOTO_BYTES, MEDIA_UPLOAD_LIMIT_BANNER, PHOTO_ONLY_INPUT_ACCEPT } from '../lib/mediaUpload.ts';
import {
  checkReferenceUsedOnline,
  createAbonnementOnline,
  createBlockedAttemptOnline,
} from '../lib/firestoreSync.ts';
import {
  SUBSCRIPTION_PLANS,
  SUBSCRIPTION_SYSTEM_EVENT,
  activateSubscriptionExact,
  getFourPlanPrice,
  getPawaPayConfig,
  getPlanDef,
  isPawaPayOperational,
  submitManualSubscriptionRequest,
  type SubscriptionPlanId,
} from '../lib/subscriptionSystem.ts';
import type {
  AccountCategory,
  AppLanguage,
  AppSettingsConfig,
  ExpertProfile,
  OcrPaymentExtraction,
  PaymentNumberEntry,
  PaymentOperator,
  SubscriptionCategoryCode,
  SubscriptionConfig,
  SubscriptionPayment,
  TriageColor,
  UserAccount,
} from '../types.ts';
import { MatriculeCard } from './MatriculeCard.tsx';
import { SubscriptionStatusWidget } from './SubscriptionStatusWidget.tsx';

interface SubscriptionPageProps {
  currentUser: UserAccount | null;
  currentProvider: ExpertProfile | null;
  subscriptionConfig: SubscriptionConfig;
  appSettings?: AppSettingsConfig | null;
  paymentNumbers?: PaymentNumberEntry[];
  onProofSubmitted: (updatedProvider: ExpertProfile) => void;
  onGoToProfile: () => void;
  initialTier?: SubscriptionCategoryCode;
  initialPlanId?: SubscriptionPlanId;
  globalMessage?: { title: string; subtitle: string; enabled: boolean };
}

const SEVEN_DAYS_MS = 7 * 86400 * 1000;

async function computeFileSha256(file: File): Promise<string> {
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return `${file.name}-${file.size}-${file.lastModified}`;
}

function verifyImageDimensions(dataUrl: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
    img.onerror = () => reject(new Error('Image illisible'));
    img.src = dataUrl;
  });
}

export const SubscriptionPage: React.FC<SubscriptionPageProps> = ({
  currentUser,
  currentProvider,
  subscriptionConfig,
  appSettings,
  paymentNumbers,
  onProofSubmitted,
  onGoToProfile,
  initialTier,
  initialPlanId,
  globalMessage,
}) => {
  const { lang, setLang } = useLanguage();
  const { rates } = useCurrency();
  const resolvedCfg = useMemo(
    () => resolveSubscriptionConfig(subscriptionConfig, appSettings),
    [subscriptionConfig, appSettings]
  );
  const activeNumbers = useMemo(
    () =>
      paymentNumbers && paymentNumbers.length > 0
        ? sanitizePaymentNumbers(paymentNumbers)
        : resolvePaymentNumbers(resolvedCfg, appSettings),
    [paymentNumbers, resolvedCfg, appSettings]
  );

  const effAccountCategory: AccountCategory = (currentProvider?.accountCategory ||
    ((currentUser as any)?.role === 'ENTREPRISE'
      ? 'ENTREPRISE'
      : (currentUser as any)?.role === 'FOURNISSEUR' || (currentUser as any)?.accountType === 'FOURNISSEUR'
        ? 'FOURNISSEUR'
        : (currentUser as any)?.role === 'VENDEUR' || (currentUser as any)?.accountType === 'VENDEUR'
          ? 'VENDEUR'
          : 'EXPERT')) as AccountCategory;

  const [selectedPlanId, setSelectedPlanId] = useState<SubscriptionPlanId>(
    initialPlanId || (initialTier === 'A' ? '1S' : initialTier === 'C' ? '1M' : '1S')
  );
  useEffect(() => {
    if (initialPlanId) setSelectedPlanId(initialPlanId);
  }, [initialPlanId]);

  const [, setSystemTick] = useState(0);
  useEffect(() => {
    const refresh = () => setSystemTick((t) => t + 1);
    window.addEventListener(SUBSCRIPTION_SYSTEM_EVENT, refresh);
    return () => window.removeEventListener(SUBSCRIPTION_SYSTEM_EVENT, refresh);
  }, []);

  const selectedPlan = getPlanDef(selectedPlanId);
  const selectedPlanPriceCdf = getFourPlanPrice(effAccountCategory, selectedPlanId);

  const [selectedCategoryCode, setSelectedCategoryCode] = useState<SubscriptionCategoryCode>(initialTier || 'C');
  useEffect(() => {
    if (initialTier) {
      setSelectedCategoryCode(initialTier);
    }
  }, [initialTier]);
  const catMeta = SUBSCRIPTION_CATEGORIES[selectedCategoryCode] || SUBSCRIPTION_CATEGORIES.C;

  const expectedAmountCdf = useMemo(() => {
    return getCategoryPriceForProfile(resolvedCfg, effAccountCategory, selectedCategoryCode, appSettings);
  }, [resolvedCfg, effAccountCategory, selectedCategoryCode, appSettings]);

  const [operator, setOperator] = useState<PaymentOperator>('M-Pesa');
  const [payerFullName, setPayerFullName] = useState<string>(() =>
    sanitizePayerNameForPrefill(currentProvider?.name || currentUser?.name)
  );
  const [paidAmountInput, setPaidAmountInput] = useState<string>(() => String(expectedAmountCdf));
  const [payerPhone, setPayerPhone] = useState<string>(() =>
    sanitizePayerPhoneForPrefill(currentProvider?.phone || currentUser?.phone, activeNumbers)
  );
  const [recipientPhone, setRecipientPhone] = useState<string>('');
  const [recipientName, setRecipientName] = useState<string>('');
  const [transactionRef, setTransactionRef] = useState('');
  const [manualSmsRefInput, setManualSmsRefInput] = useState('');
  const [showManualFallback, setShowManualFallback] = useState(false);
  const [showAdvancedScreenshotSecours, setShowAdvancedScreenshotSecours] = useState(false);
  const [pawaPayAlertMsg, setPawaPayAlertMsg] = useState<string | null>(null);
  const [pawaPayBusy, setPawaPayBusy] = useState(false);
  const [pawaPayConfirmOpen, setPawaPayConfirmOpen] = useState(false);
  const [pawaPayConfirmData, setPawaPayConfirmData] = useState<{
    name: string;
    phone: string;
    amountCdf: number;
  } | null>(null);
  const [manualRefBusy, setManualRefBusy] = useState(false);
  const [manualRefNotice, setManualRefNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const SHOW_STRIPE_CARD_PAYMENT = false;
  const [stripeCurrency, setStripeCurrency] = useState<StripeCardCurrency>('USD');
  const [stripeBusy, setStripeBusy] = useState(false);
  const [stripeErrorMsg, setStripeErrorMsg] = useState<string | null>(null);
  const [proofImageName, setProofImageName] = useState('');
  const [proofDataUrl, setProofDataUrl] = useState<string | undefined>(undefined);
  const [proofHash, setProofHash] = useState<string>('');
  const [proofFileModifiedAt, setProofFileModifiedAt] = useState<number | undefined>(undefined);
  const [screenshotDims, setScreenshotDims] = useState<{ width: number; height: number } | null>(null);
  const [analyzingCapture, setAnalyzingCapture] = useState(false);
  const [ocrAnalysis, setOcrAnalysis] = useState<{
    triageColor: TriageColor;
    triageScore: number;
    triageLabel: string;
    ocrSummary: string;
    ocrExtracted: OcrPaymentExtraction | null;
    matchedPaiementRecuId: string | null;
    redReasonCode: string | null;
    redReasonDetail: string | null;
  } | null>(null);
  const [conditionsAccepted, setConditionsAccepted] = useState<boolean>(Boolean(currentUser?.conditionsAccepted));
  const [showConditionsModal, setShowConditionsModal] = useState(false);
  const [existingPayments, setExistingPayments] = useState<SubscriptionPayment[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [confirmationMsg, setConfirmationMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const { isLocked, runLocked } = useActionLock();

  // Mismatch modal state (Point 9A)
  const [mismatchSuggestion, setMismatchSuggestion] = useState<{
    detectedCode: SubscriptionCategoryCode;
    detectedLabel: string;
    amountCdf: number;
  } | null>(null);

  const canPay = Boolean(currentUser && (currentUser.role === 'PRESTATAIRE' || currentUser.role === 'ENTREPRISE'));

  useEffect(() => {
    const safeName = sanitizePayerNameForPrefill(currentProvider?.name || currentUser?.name);
    if (safeName) {
      setPayerFullName((prev) => sanitizePayerNameForPrefill(prev) || safeName);
    } else {
      setPayerFullName((prev) => sanitizePayerNameForPrefill(prev));
    }
    const safePhone = sanitizePayerPhoneForPrefill(
      currentProvider?.phone || currentUser?.phone,
      activeNumbers
    );
    if (safePhone) {
      setPayerPhone((prev) => sanitizePayerPhoneForPrefill(prev, activeNumbers) || safePhone);
    } else {
      setPayerPhone((prev) => sanitizePayerPhoneForPrefill(prev, activeNumbers));
    }
  }, [currentProvider?.name, currentProvider?.phone, currentUser?.name, currentUser?.phone, activeNumbers]);

  const handlePawaPayPrimaryPay = async () => {
    setPawaPayAlertMsg(null);
    setManualRefNotice(null);
    if (!currentUser) {
      onGoToProfile();
      return;
    }
    const identityCheck = validatePayerIdentity({
      fullName: payerFullName,
      phone: payerPhone,
      paymentNumbers: activeNumbers,
    });
    if (!identityCheck.ok) {
      setPawaPayAlertMsg(
        identityCheck.message || 'Veuillez indiquer votre vrai Nom complet et VOTRE numéro Mobile Money valide.'
      );
      return;
    }

    setPawaPayConfirmData({
      name: identityCheck.cleanName || payerFullName.trim(),
      phone: identityCheck.normalizedPhone || payerPhone.trim(),
      amountCdf: selectedPlanPriceCdf,
    });
    setPawaPayConfirmOpen(true);
  };

  const executeConfirmedPawaPay = async () => {
    if (!currentUser || !pawaPayConfirmData) return;
    setPawaPayConfirmOpen(false);
    setPawaPayAlertMsg(null);
    setManualRefNotice(null);

    const cfg = getPawaPayConfig();
    if (!isPawaPayOperational(cfg)) {
      setPawaPayAlertMsg(
        'PawaPay est indisponible pour le moment, utilise le paiement manuel par référence (validation Admin).'
      );
      setShowManualFallback(true);
      return;
    }

    setPawaPayBusy(true);
    try {
      const resp = await fetch('/api/pawapay/initiate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId: selectedPlanId,
          amountCdf: pawaPayConfirmData.amountCdf,
          operator,
          payerName: pawaPayConfirmData.name,
          payerPhone: pawaPayConfirmData.phone,
        }),
      });
      const json = await resp.json().catch(() => ({}));
      setPawaPayAlertMsg(
        json.message ||
          'PawaPay est indisponible pour le moment, utilise le paiement manuel par référence (validation Admin).'
      );
      setShowManualFallback(true);
    } catch {
      setPawaPayAlertMsg(
        'PawaPay est indisponible pour le moment, utilise le paiement manuel par référence (validation Admin).'
      );
      setShowManualFallback(true);
    } finally {
      setPawaPayBusy(false);
    }
  };

  const stripePricing = useMemo(
    () =>
      computeStripePlanPricing({
        accountCategory: effAccountCategory,
        planId: selectedPlanId,
        currency: stripeCurrency,
        rates,
        customPriceCdf: selectedPlanPriceCdf,
      }),
    [effAccountCategory, selectedPlanId, stripeCurrency, rates, selectedPlanPriceCdf]
  );

  const handleStripeCheckout = async () => {
    setStripeErrorMsg(null);
    if (!currentUser) {
      onGoToProfile();
      return;
    }
    setStripeBusy(true);
    try {
      const res = await api.createStripeCheckoutSession({
        planId: selectedPlanId,
        currency: stripeCurrency,
        accountCategory: effAccountCategory,
      });
      if (!res?.url) {
        setStripeErrorMsg('Impossible de démarrer la page de paiement Stripe.');
        return;
      }
      window.location.assign(res.url);
    } catch (err) {
      setStripeErrorMsg(
        err instanceof Error
          ? err.message
          : 'Erreur lors de la connexion au paiement sécurisé Stripe.'
      );
    } finally {
      setStripeBusy(false);
    }
  };

  const handleManualSmsSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualRefNotice(null);
    if (!currentUser) {
      onGoToProfile();
      return;
    }
    const identityCheck = validatePayerIdentity({
      fullName: payerFullName,
      phone: payerPhone,
      paymentNumbers: activeNumbers,
    });
    if (!identityCheck.ok) {
      setManualRefNotice({
        type: 'err',
        text: identityCheck.message || 'Veuillez vérifier votre Nom complet et VOTRE numéro Mobile Money.',
      });
      return;
    }
    const cleanPayPhone = payerPhone.trim();
    const normPayPhone = normalizePhoneDigits(identityCheck.normalizedPhone || cleanPayPhone);
    const cleanRef = normalizeRefKey(manualSmsRefInput.trim()) || manualSmsRefInput.trim().toUpperCase();
    if (cleanRef.length < 4) {
      setManualRefNotice({
        type: 'err',
        text: 'Collez le Code de référence SMS reçu après votre transfert Mobile Money.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const aboId = `abo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const receiptCode = `NAYO-SUB-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;
    const expertId = currentProvider?.id || currentUser.providerId || currentUser.id;
    const nomExpert =
      identityCheck.cleanName ||
      sanitizePayerNameForPrefill(currentProvider?.name) ||
      sanitizePayerNameForPrefill(currentUser.name) ||
      payerFullName.trim();
    const telephoneInscription = currentUser.phone || currentProvider?.phone || '';
    const telephonePaiement = normPayPhone.length >= 9 ? `+${normPayPhone}` : cleanPayPhone;
    const durationDays =
      selectedPlanId === '1J' ? 1 : selectedPlanId === '4J' ? 4 : selectedPlanId === '1S' ? 7 : 30;
    const mappedCategoryCode: SubscriptionCategoryCode =
      durationDays <= 7 ? 'A' : durationDays <= 15 ? 'B' : 'C';

    setManualRefBusy(true);
    try {
      let fsOk = false;
      let fsErrMsg = '';
      try {
        await createAbonnementOnline({
          id: aboId,
          providerId: expertId,
          expertId,
          userId: currentUser.id,
          accountUserId: currentUser.id,
          matricule: currentProvider?.matricule || currentUser.matricule,
          providerName: nomExpert,
          nomExpert,
          accountType: currentUser.role === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE',
          accountCategory: effAccountCategory,
          categoryCode: mappedCategoryCode,
          categoryLabel: selectedPlan.label,
          durationDays,
          operator,
          operateur: operator,
          amountCdf: selectedPlanPriceCdf,
          montant: selectedPlanPriceCdf,
          expectedAmountCdf: selectedPlanPriceCdf,
          paidAmountCdf: selectedPlanPriceCdf,
          payerPhone: telephonePaiement,
          telephonePaiement,
          telephoneInscription: telephoneInscription || undefined,
          recipientPhone: recipientPhone.trim() || undefined,
          recipientName: recipientName.trim() || undefined,
          currency: 'CDF',
          transactionRef: cleanRef,
          referenceTransaction: cleanRef,
          proofDataUrl: proofDataUrl || undefined,
          captureUrl: proofDataUrl || undefined,
          verificationStatus: 'CORRECT',
          verificationCheckSummary: `Référence SMS soumise (${selectedPlan.shortLabel}) — Tél payeur : ${telephonePaiement}`,
          status: 'En attente',
          statut: 'en_attente',
          receiptCode,
          createdAt: nowIso,
          dateSoumission: nowIso,
          submissionMode: 'MANUAL_REF',
        });
        fsOk = true;
      } catch (fsErr) {
        fsErrMsg = fsErr instanceof Error ? fsErr.message : String(fsErr);
      }

      let apiOk = false;
      let apiErrMsg = '';
      let apiRes: { payment?: SubscriptionPayment; provider?: ExpertProfile } | null = null;
      try {
        apiRes = await api.submitSubscriptionProof({
          id: aboId,
          currency: 'CDF',
          operator,
          paidAmountCdf: selectedPlanPriceCdf,
          montant: selectedPlanPriceCdf,
          payerPhone: telephonePaiement,
          telephonePaiement,
          telephoneInscription: telephoneInscription || undefined,
          recipientPhone: recipientPhone.trim() || undefined,
          recipientName: recipientName.trim() || undefined,
          transactionRef: cleanRef,
          referenceTransaction: cleanRef,
          captureUrl: proofDataUrl || undefined,
          proofDataUrl: proofDataUrl || undefined,
          proofImageName: proofImageName || undefined,
          categoryCode: mappedCategoryCode,
          categoryLabel: selectedPlan.label,
          durationDays,
          submissionMode: 'MANUAL_REF',
        });
        apiOk = true;
      } catch (apiErr) {
        apiErrMsg = apiErr instanceof Error ? apiErr.message : String(apiErr);
      }

      if (!fsOk) {
        setManualRefNotice({
          type: 'err',
          text: apiOk
            ? `Référence enregistrée sur le serveur mais ÉCHEC Firestore : ${fsErrMsg}. Transmettez ce message à l'Administrateur.`
            : `Échec de l'envoi de votre référence — Firestore : ${fsErrMsg}${apiErrMsg ? ` | Serveur : ${apiErrMsg}` : ''}`,
        });
        return;
      }

      submitManualSubscriptionRequest({
        userId: currentUser.id,
        userName: nomExpert,
        userPhone: telephonePaiement,
        accountCategory: effAccountCategory,
        planId: selectedPlanId,
        operator,
        smsReference: cleanRef,
        screenshotUrl: proofDataUrl,
        amountCdf: selectedPlanPriceCdf,
      });
      setManualSmsRefInput('');
      setManualRefNotice({
        type: 'ok',
        text: apiOk
          ? `Preuve enregistrée (${aboId}) — Réf : ${cleanRef} | Payé depuis : ${telephonePaiement}. Statut : EN ATTENTE DE VÉRIFICATION Admin.`
          : `Enregistré dans Firestore (${aboId}) — Réf : ${cleanRef} | Payé depuis : ${telephonePaiement}. (Synchro serveur en attente : ${apiErrMsg})`,
      });
      if (apiRes?.payment) {
        const submittedPayment = apiRes.payment;
        setExistingPayments((prev) => [submittedPayment, ...prev]);
      }
      if (apiRes?.provider) {
        onProofSubmitted(apiRes.provider);
      }
    } finally {
      setManualRefBusy(false);
    }
  };

  // Update expected amount when category changes
  useEffect(() => {
    setPaidAmountInput(String(expectedAmountCdf));
  }, [expectedAmountCdf]);

  // Sync recipient phone and name with chosen operator
  useEffect(() => {
    const entry = activeNumbers.find(
      (n) =>
        n.enabled &&
        n.phone.trim().length > 0 &&
        n.operator === operator
    );
    if (entry) {
      setRecipientPhone(entry.phone);
      setRecipientName(entry.acceptedName);
    } else if (operator === 'Orange Money') {
      setRecipientPhone('+243 85 35 96 856');
      setRecipientName('Jérémie D.');
    } else if (operator === 'Airtel Money') {
      setRecipientPhone('');
      setRecipientName('');
    } else {
      setRecipientPhone('+243 82 13 38 794');
      setRecipientName('GADI EZRA');
    }
  }, [operator, activeNumbers]);

  useEffect(() => {
    if (!canPay) return;
    api
      .getProviderDashboard()
      .then((res) => {
        setExistingPayments(res.payments || []);
      })
      .catch(() => {});
  }, [canPay, currentUser?.id]);

  const copyToClipboard = (text: string, key: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(null), 2500);
      });
    }
  };

  const handleFileChange = async (file: File | null) => {
    if (!file) return;
    setErrorMsg(null);
    if (file.size > MAX_PHOTO_BYTES) {
      setErrorMsg(
        tx(
          lang,
          `L'image de capture doit faire maximum 50 Mo (${MEDIA_UPLOAD_LIMIT_BANNER}).`,
          `Fɔtɔ ya elembo esengeli kozala na nse ya 50 Mo (${MEDIA_UPLOAD_LIMIT_BANNER}).`,
          `Screenshot image must be under 50 MB (${MEDIA_UPLOAD_LIMIT_BANNER}).`
        )
      );
      return;
    }

    // Point 9D : Date de la capture <= 7 jours
    const fileAgeMs = Date.now() - file.lastModified;
    if (file.lastModified > 0 && fileAgeMs > SEVEN_DAYS_MS) {
      const expiredMsg = tx(
        lang,
        'FACTURE EXPIRÉE : La capture date de plus de 7 jours. Envoyez un paiement récent.',
        'FAKTIRE ESILI : Fɔtɔ eleki mikolo 7. Tinda lifuti ya sika.',
        'EXPIRED RECEIPT: Screenshot is older than 7 days. Send a recent payment.'
      );
      setErrorMsg(expiredMsg);
      setProofImageName('');
      setProofDataUrl(undefined);
      setProofHash('');
      setProofFileModifiedAt(file.lastModified);
      void createBlockedAttemptOnline({
        id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: currentUser?.id,
        userName: currentProvider?.name || currentUser?.name || 'Membre',
        userPhone: payerPhone,
        accountCategory: effAccountCategory,
        operator,
        transactionRef: transactionRef.trim() || 'EXP-CAPTURE',
        paidAmountCdf: Math.round(Number(paidAmountInput)) || expectedAmountCdf,
        recipientPhone: recipientPhone.trim(),
        reasonCode: 'EXPIRED_RECEIPT',
        detail: expiredMsg,
        createdAt: new Date().toISOString(),
      }).catch(() => {});
      return;
    }

    try {
      const hash = await computeFileSha256(file);
      const duplicateHash = existingPayments.some(
        (p) => p.status !== 'Rejeté' && p.proofHash && p.proofHash === hash
      );
      if (duplicateHash) {
        const dupMsg = tx(
          lang,
          'FACTURE DÉJÀ UTILISÉE : Cette capture a déjà été soumise sur NAYOPRO.',
          'FAKTIRE ESALELAMI KALA : Fɔtɔ oyo etindamaki kala na NAYOPRO.',
          'RECEIPT ALREADY USED: This screenshot was already submitted on NAYOPRO.'
        );
        setErrorMsg(dupMsg);
        setProofImageName('');
        setProofDataUrl(undefined);
        setProofHash('');
        void createBlockedAttemptOnline({
          id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: currentUser?.id,
          userName: currentProvider?.name || currentUser?.name || 'Membre',
          userPhone: payerPhone,
          accountCategory: effAccountCategory,
          operator,
          transactionRef: transactionRef.trim() || 'DUP-HASH',
          paidAmountCdf: Math.round(Number(paidAmountInput)) || expectedAmountCdf,
          recipientPhone: recipientPhone.trim(),
          reasonCode: 'DUPLICATE_REF',
          detail: dupMsg,
          createdAt: new Date().toISOString(),
        }).catch(() => {});
        return;
      }

      const compressed = await compressImageFile(file, 1200, 0.85);

      // Point 9C : Vérifier intégrité (dimensions minimales de capture non rognée >= 220x220px)
      const dims = await verifyImageDimensions(compressed);
      if (dims.width < 220 || dims.height < 220) {
        const incompleteMsg = tx(
          lang,
          'CAPTURE INCOMPLÈTE : L’image est rognée ou trop petite pour lire les détails du SMS.',
          'FƆTƆ EKOKANI TE : Fɔtɔ ekatami to ezali moke mingi.',
          'INCOMPLETE CAPTURE: Image is cropped or too small to read SMS details.'
        );
        setErrorMsg(incompleteMsg);
        setProofImageName('');
        setProofDataUrl(undefined);
        setProofHash('');
        void createBlockedAttemptOnline({
          id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          userId: currentUser?.id,
          userName: currentProvider?.name || currentUser?.name || 'Membre',
          userPhone: payerPhone,
          accountCategory: effAccountCategory,
          operator,
          transactionRef: transactionRef.trim() || 'INCOMPLETE',
          paidAmountCdf: Math.round(Number(paidAmountInput)) || expectedAmountCdf,
          recipientPhone: recipientPhone.trim(),
          reasonCode: 'INCOMPLETE_CAPTURE',
          detail: `${incompleteMsg} (${dims.width}x${dims.height}px)`,
          createdAt: new Date().toISOString(),
        }).catch(() => {});
        return;
      }

      setProofImageName(file.name);
      setProofDataUrl(compressed);
      setProofHash(hash);
      setProofFileModifiedAt(file.lastModified);
      setScreenshotDims(dims);
      setOcrAnalysis(null);
      setFieldErrors((prev) => ({ ...prev, 'sub-proof-file': '' }));

      // Section 19 : Analyse OCR & triage automatique en ~3 secondes (sans jamais auto-valider)
      setAnalyzingCapture(true);
      try {
        const analysisRes = await api.analyzeSubscriptionCapture({
          operator,
          categoryCode: selectedCategoryCode,
          paidAmountCdf: Math.round(Number(paidAmountInput)) || expectedAmountCdf,
          recipientPhone: recipientPhone.trim(),
          recipientName: recipientName.trim(),
          transactionRef: transactionRef.trim(),
          proofDataUrl: compressed,
          proofHash: hash,
          proofFileModifiedAt: file.lastModified,
          screenshotWidth: dims.width,
          screenshotHeight: dims.height,
        });
        setOcrAnalysis({
          triageColor: analysisRes.triageColor,
          triageScore: analysisRes.triageScore,
          triageLabel: analysisRes.triageLabel,
          ocrSummary: analysisRes.ocrSummary,
          ocrExtracted: analysisRes.ocrExtracted,
          matchedPaiementRecuId: analysisRes.matchedPaiementRecuId,
          redReasonCode: analysisRes.redReasonCode,
          redReasonDetail: analysisRes.redReasonDetail,
        });
        if (!transactionRef.trim() && analysisRes.ocrExtracted?.transactionRef) {
          setTransactionRef(analysisRes.ocrExtracted.transactionRef);
        }
        if (analysisRes.categoryMismatch && analysisRes.categoryMismatch.detectedCode !== selectedCategoryCode) {
          setMismatchSuggestion(analysisRes.categoryMismatch);
        }
        if (analysisRes.triageColor === 'ROUGE') {
          const redMsg = analysisRes.redReasonDetail || analysisRes.triageLabel;
          setErrorMsg(redMsg);
          void createBlockedAttemptOnline({
            id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            userId: currentUser?.id,
            userName: currentProvider?.name || currentUser?.name || 'Membre',
            userPhone: payerPhone,
            accountCategory: effAccountCategory,
            operator,
            transactionRef: (transactionRef.trim() || analysisRes.ocrExtracted?.transactionRef || 'OCR-ROUGE').slice(0, 80),
            paidAmountCdf: Math.round(Number(paidAmountInput)) || expectedAmountCdf,
            recipientPhone: recipientPhone.trim(),
            reasonCode: (analysisRes.redReasonCode as 'DUPLICATE_REF' | 'WRONG_RECIPIENT' | 'INCOMPLETE_CAPTURE' | 'EXPIRED_RECEIPT' | 'PIRACY_ATTEMPT' | 'INVALID_FORMAT' | 'WRONG_AMOUNT') || 'PIRACY_ATTEMPT',
            detail: redMsg,
            createdAt: new Date().toISOString(),
          }).catch(() => {});
        }
      } catch {
        // Repli silencieux : la vérification côté serveur à l'envoi reste active
      } finally {
        setAnalyzingCapture(false);
      }
    } catch {
      setErrorMsg(
        tx(
          lang,
          'Impossible de lire cette image. Vérifiez le format (JPG/PNG).',
          'Ekoki kotanga fɔtɔ oyo te.',
          'Unable to read this image.'
        )
      );
    }
  };

  // Point 9 : 4-Check Verification
  const preValidationResult = useMemo(() => {
    const cleanRef = transactionRef.trim();
    const numericPaid = Math.round(Number(paidAmountInput));

    // Duplicate check in existing payments
    if (proofHash && existingPayments.some((p) => p.status !== 'Rejeté' && p.proofHash === proofHash)) {
      return { ok: false as const, label: 'FACTURE DÉJÀ UTILISÉE' };
    }
    if (
      cleanRef.length >= 4 &&
      existingPayments.some((p) => p.status !== 'Rejeté' && normalizeRefKey(p.transactionRef) === normalizeRefKey(cleanRef))
    ) {
      return { ok: false as const, label: 'RÉFÉRENCE DÉJÀ UTILISÉE' };
    }

    // Expiry check
    if (proofFileModifiedAt && Date.now() - proofFileModifiedAt > SEVEN_DAYS_MS) {
      return { ok: false as const, label: 'FACTURE EXPIRÉE' };
    }

    // Reference format check (Point 8)
    const refFormatCheck = validateOperatorReferenceFormat(operator, cleanRef);
    if (cleanRef.length >= 4 && !refFormatCheck.valid) {
      return {
        ok: false as const,
        label: `FORMAT RÉFÉRENCE INVALIDE (${operator === 'M-Pesa' ? 'Vodacom M-Pesa' : operator})`,
      };
    }

    // Amount vs category check (Point 9A)
    if (!Number.isFinite(numericPaid) || numericPaid <= 0) {
      return { ok: false as const, label: 'MONTANT INCORRECT' };
    }
    if (numericPaid !== expectedAmountCdf) {
      const detectedCat = findCategoryForAmount(resolvedCfg, effAccountCategory, numericPaid, appSettings);
      if (detectedCat && detectedCat !== selectedCategoryCode) {
        const meta = SUBSCRIPTION_CATEGORIES[detectedCat];
        return {
          ok: false as const,
          label: `MONTANT CORRESPOND À CATÉGORIE ${detectedCat} (${meta.shortCode})`,
          isCategoryMismatch: true,
          detectedCat,
        };
      }
      return {
        ok: false as const,
        label: `MONTANT INCORRECT, attendu ${formatSpaced(expectedAmountCdf)} CDF`,
      };
    }

    if (!proofDataUrl) {
      return {
        ok: false as const,
        label: tx(
          lang,
          "Capture d'écran obligatoire",
          'Bakisa fɔtɔ ya lifuti (esengeli)',
          'Payment screenshot required'
        ),
      };
    }

    if (payerPhone.replace(/\D/g, '').length < 8 || cleanRef.length < 4) {
      return {
        ok: false as const,
        label: tx(
          lang,
          'Numéro et référence requis',
          'Nimero mpe referansi esengeli',
          'Phone and reference required'
        ),
      };
    }

    return {
      ok: true as const,
      label: `MONTANT CORRECT - Catégorie ${selectedCategoryCode} confirmée`,
    };
  }, [
    appSettings,
    effAccountCategory,
    expectedAmountCdf,
    existingPayments,
    lang,
    operator,
    paidAmountInput,
    payerPhone,
    proofDataUrl,
    proofFileModifiedAt,
    proofHash,
    resolvedCfg,
    selectedCategoryCode,
    transactionRef,
  ]);

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const nextErrors: Record<string, string> = {};
    let firstInvalidId = '';

    const paidAmountCdf = Math.round(Number(paidAmountInput));
    if (!Number.isFinite(paidAmountCdf) || paidAmountCdf <= 0) {
      nextErrors['sub-paid-amount'] = tx(lang, 'Montant invalide.', 'Motango ezali malamu te.', 'Invalid amount.');
      if (!firstInvalidId) firstInvalidId = 'sub-paid-amount';
    }

    // Check category mismatch interactively (Point 9A)
    if (paidAmountCdf !== expectedAmountCdf) {
      const detectedCat = findCategoryForAmount(resolvedCfg, effAccountCategory, paidAmountCdf, appSettings);
      if (detectedCat && detectedCat !== selectedCategoryCode) {
        const meta = SUBSCRIPTION_CATEGORIES[detectedCat];
        setMismatchSuggestion({
          detectedCode: detectedCat,
          detectedLabel: meta.shortCode,
          amountCdf: paidAmountCdf,
        });
        return;
      } else {
        const msg = `MONTANT INCORRECT, attendu ${formatSpaced(expectedAmountCdf)} CDF pour Catégorie ${selectedCategoryCode}.`;
        nextErrors['sub-paid-amount'] = msg;
        if (!firstInvalidId) firstInvalidId = 'sub-paid-amount';
      }
    }

    const proofPhoneCheck = validatePayerIdentity({
      fullName: payerFullName,
      phone: payerPhone,
      paymentNumbers: activeNumbers,
      requireName: false,
    });
    if (!proofPhoneCheck.ok) {
      const msg =
        proofPhoneCheck.phoneError ||
        tx(lang, 'Entrez votre numéro Mobile Money.', 'Koma nimero ya solo ya Mobile Money.', 'Enter a valid Mobile Money number.');
      nextErrors['sub-payer-phone'] = msg;
      if (!firstInvalidId) firstInvalidId = 'sub-payer-phone';
    }

    const refCheckFormat = validateOperatorReferenceFormat(operator, transactionRef.trim());
    if (transactionRef.trim().length < 4) {
      const msg = tx(lang, 'Entrez la référence SMS exacte.', 'Koma referansi ya solo ya SMS.', 'Enter exact SMS transaction reference.');
      nextErrors['sub-tx-ref'] = msg;
      if (!firstInvalidId) firstInvalidId = 'sub-tx-ref';
    } else if (!refCheckFormat.valid) {
      const msg = `Format de référence non conforme (${refCheckFormat.expectedHint}).`;
      nextErrors['sub-tx-ref'] = msg;
      if (!firstInvalidId) firstInvalidId = 'sub-tx-ref';
    }

    if (!proofDataUrl) {
      const msg = tx(lang, "Capture d'écran OBLIGATOIRE.", 'Fɔtɔ ya lifuti ESENGELI.', 'Payment screenshot is MANDATORY.');
      nextErrors['sub-proof-file'] = msg;
      if (!firstInvalidId) firstInvalidId = 'sub-proof-file';
    }

    if (ocrAnalysis?.triageColor === 'ROUGE') {
      const msg = ocrAnalysis.redReasonDetail || ocrAnalysis.triageLabel || 'Capture détectée ROUGE — paiement invalide.';
      setErrorMsg(msg);
      return;
    }

    // Section 18 : Case obligatoire Conditions Générales NAYO PRO
    if (!conditionsAccepted) {
      const msg = tx(
        lang,
        "Tu dois cocher « J'AI LU ET J'ACCEPTE LES CONDITIONS GÉNÉRALES NAYO PRO » avant d'envoyer ta capture.",
        'Osengeli kotia elembo na « NATANGI MPE NANDIMI MIBEKO YA NAYO PRO » liboso ya kotinda fɔtɔ.',
        'You must check « I HAVE READ AND ACCEPT THE NAYO PRO TERMS & CONDITIONS » before sending.'
      );
      nextErrors['sub-conditions-checkbox'] = msg;
      if (!firstInvalidId) firstInvalidId = 'sub-conditions-checkbox';
    }

    // Point 9C : Destinataire officiel
    const recipientMatchRes = matchesOfficialRecipient(activeNumbers, operator, recipientPhone, recipientName);
    if (!recipientMatchRes.ok) {
      const fraudMsg = tx(
        lang,
        'PAIEMENT ENVOYÉ AU MAUVAIS NUMÉRO : Vous devez envoyer les fonds uniquement au numéro officiel NAYOPRO.',
        'LIFUTI ETINDAMI NA NIMERO YA MABE : Tinda mbongo KAKA na nimero ya Leta ya NAYOPRO.',
        'PAYMENT SENT TO WRONG NUMBER: Send funds strictly to the official NAYOPRO number.'
      );
      setErrorMsg(fraudMsg);
      void createBlockedAttemptOnline({
        id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        userId: currentUser?.id,
        userName: currentProvider?.name || currentUser?.name || 'Inconnu',
        userPhone: payerPhone,
        accountCategory: effAccountCategory,
        operator,
        transactionRef: transactionRef.trim() || 'WRONG-RECIPIENT',
        paidAmountCdf,
        recipientPhone: recipientPhone.trim(),
        reasonCode: 'WRONG_RECIPIENT',
        detail: fraudMsg,
        createdAt: new Date().toISOString(),
      }).catch(() => {});
      return;
    }

    if (firstInvalidId) {
      setFieldErrors(nextErrors);
      setErrorMsg(Object.values(nextErrors)[0]);
      focusAndShakeField(firstInvalidId);
      return;
    }

    setFieldErrors({});

    await runLocked('sub-submit', async () => {
      setSubmitting(true);
      try {
        // Point 9B : Vérification en ligne de la référence avant tout
        const refCheck = await checkReferenceUsedOnline(transactionRef.trim());
        if (refCheck.used) {
          const usedDate = formatDateTimeExactCongo(refCheck.usedAtIso, lang).full;
          const fraudMsg = `RÉFÉRENCE DÉJÀ UTILISÉE par ${refCheck.subscriberName || 'un membre'} le ${usedDate} - TENTATIVE DE FRAUDE`;
          setErrorMsg(fraudMsg);
          await createBlockedAttemptOnline({
            id: `blk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            userId: currentUser?.id,
            userName: currentProvider?.name || currentUser?.name || 'Inconnu',
            userPhone: payerPhone,
            accountCategory: effAccountCategory,
            operator,
            transactionRef: transactionRef.trim(),
            paidAmountCdf,
            recipientPhone: recipientPhone.trim(),
            reasonCode: 'DUPLICATE_REF',
            detail: fraudMsg,
            createdAt: new Date().toISOString(),
          }).catch(() => {});
          await api.reportFraudAttempt({
            transactionRef: transactionRef.trim(),
            fraudReason: 'DUPLICATE_REF',
            reasonMessage: fraudMsg,
            operator,
            amountCdf: paidAmountCdf,
            rawProofDataUrl: proofDataUrl,
          }).catch(() => {});
          return;
        }

        const nowIso = new Date().toISOString();
        const aboId = `abo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const receiptCode = `NAYO-SUB-${Date.now().toString(36).toUpperCase()}-${Math.floor(100 + Math.random() * 899)}`;

        const expertId = currentProvider?.id || currentUser?.providerId || currentUser?.id || '';
        const nomExpert = currentProvider?.name || currentUser?.name || 'Membre NAYOPRO';
        const telephoneInscription = currentUser?.phone || currentProvider?.phone || '';
        const normPayDigits = normalizePhoneDigits(payerPhone.trim());
        const telephonePaiement = normPayDigits.length >= 9 ? `+${normPayDigits}` : payerPhone.trim();
        const cleanTxRef = normalizeRefKey(transactionRef.trim()) || transactionRef.trim().toUpperCase();

        // Point 15 : Écriture Firestore OBLIGATOIRE EN PREMIER (erreur réelle affichée si échec)
        try {
          await createAbonnementOnline({
            id: aboId,
            userId: currentUser?.id || '',
            accountUserId: currentUser?.id || '',
            providerId: expertId,
            expertId,
            matricule: currentProvider?.matricule || currentUser?.matricule,
            providerName: nomExpert,
            nomExpert,
            accountType: currentUser?.role === 'ENTREPRISE' ? 'ENTREPRISE' : 'PRESTATAIRE',
            accountCategory: effAccountCategory,
            categoryCode: selectedCategoryCode,
            categoryLabel: catMeta.shortLabel,
            durationDays: catMeta.durationDays,
            operator,
            operateur: operator,
            amountCdf: paidAmountCdf,
            montant: paidAmountCdf,
            expectedAmountCdf,
            paidAmountCdf,
            payerPhone: telephonePaiement,
            telephonePaiement,
            telephoneInscription: telephoneInscription || undefined,
            recipientPhone: recipientPhone.trim(),
            recipientName: recipientName.trim(),
            currency: 'CDF',
            transactionRef: cleanTxRef,
            referenceTransaction: cleanTxRef,
            proofImageName,
            proofDataUrl,
            captureUrl: proofDataUrl,
            proofHash,
            proofFileModifiedAt,
            screenshotWidth: screenshotDims?.width,
            screenshotHeight: screenshotDims?.height,
            conditionsAccepted: true,
            conditionsAcceptedAt: nowIso,
            triageColor: ocrAnalysis?.triageColor || 'ORANGE',
            triageScore: ocrAnalysis?.triageScore ?? 65,
            triageLabel: ocrAnalysis?.triageLabel || '🟡 ORANGE (À vérifier par Admin)',
            ocrSummary: ocrAnalysis?.ocrSummary,
            matchedPaiementRecuId: ocrAnalysis?.matchedPaiementRecuId || undefined,
            verificationStatus: 'CORRECT',
            verificationCheckSummary: `MONTANT CORRECT (${formatSpaced(paidAmountCdf)} CDF) · Catégorie ${selectedCategoryCode}`,
            status: 'En attente',
            statut: 'en_attente',
            receiptCode,
            createdAt: nowIso,
            dateSoumission: nowIso,
            submissionMode: 'SCREENSHOT',
          });
        } catch (fsErr) {
          // Ne jamais afficher "Envoyé" si l'écriture Firestore échoue — afficher l'erreur réelle
          setErrorMsg(
            fsErr instanceof Error
              ? fsErr.message
              : `Échec écriture Firestore : ${String(fsErr)}`
          );
          return;
        }

        // Send to Express Backend to update local server state & admin dashboard
        const res = await api.submitSubscriptionProof({
          id: aboId,
          currency: 'CDF',
          operator,
          paidAmountCdf,
          montant: paidAmountCdf,
          payerPhone: telephonePaiement,
          telephonePaiement,
          telephoneInscription: telephoneInscription || undefined,
          recipientPhone: recipientPhone.trim(),
          recipientName: recipientName.trim(),
          transactionRef: cleanTxRef,
          referenceTransaction: cleanTxRef,
          proofImageName,
          proofDataUrl,
          captureUrl: proofDataUrl,
          proofHash,
          proofFileModifiedAt,
          screenshotWidth: screenshotDims?.width,
          screenshotHeight: screenshotDims?.height,
          submissionMode: 'SCREENSHOT',
          conditionsAccepted: true,
          conditionsAcceptedAt: nowIso,
          categoryCode: selectedCategoryCode,
          categoryLabel: catMeta.shortLabel,
          durationDays: catMeta.durationDays,
        });

        setConfirmationMsg(res.message);
        setExistingPayments((prev) => [res.payment, ...prev]);
        setTransactionRef('');
        setProofImageName('');
        setProofDataUrl(undefined);
        setProofHash('');
        setProofFileModifiedAt(undefined);
        setScreenshotDims(null);
        setOcrAnalysis(null);
        onProofSubmitted(res.provider);
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : tx(lang, "Erreur lors de l'envoi de la capture.", 'Libunga ntango ya kotinda fɔtɔ ya lifuti.', 'Error sending screenshot.')
        );
      } finally {
        setSubmitting(false);
      }
    });
  };

  // Point 16 : Les 5 Statuts Exacts du Compte (Source unique Condition 3)
  const effectiveSub = useMemo(
    () => resolveEffectiveSubscription(currentUser, currentProvider),
    [currentUser, currentProvider]
  );

  const exactStatusInfo = useMemo(() => {
    if (!currentProvider && !currentUser) return null;

    if (currentUser?.suspended) {
      return {
        tone: 'bg-red-500 text-white border-red-600',
        text: tx(
          lang,
          'Compte Bloqué - Tentative de fraude',
          'Compte Ekangami - Momekano ya kobuba',
          'Account Blocked - Fraud attempt'
        ),
        isBlocked: true,
      };
    }

    if (effectiveSub.isActive) {
      const endFormatted = effectiveSub.endAt
        ? formatDateTimeExactCongo(effectiveSub.endAt, lang).full
        : '—';
      const countdown = effectiveSub.endAt
        ? computeRemainingCountdown(effectiveSub.endAt, lang)
        : { expired: false, days: 0, hours: 0, minutes: 0, totalHours: 0, text: '—' };
      const catCode = effectiveSub.category || 'C';
      const catLabel = catCode === 'A' ? 'A = 1S' : catCode === 'B' ? 'B = 15 JRS' : 'C = 1 MOIS';
      return {
        tone: 'bg-emerald-50 border-emerald-300 text-emerald-950 dark:bg-emerald-950/40 dark:border-emerald-700 dark:text-emerald-200',
        text: effectiveSub.endAt
          ? `Abonnement Validé - Catégorie ${catLabel} jusqu'au ${endFormatted} - Compte Actif`
          : `Abonnement Validé - Catégorie ${catLabel} - Compte Actif`,
        countdownText: effectiveSub.endAt
          ? `Ton abonnement Catégorie ${catLabel} finit le ${endFormatted} - Il te reste ${countdown.days} Jours et ${countdown.hours} Heures`
          : undefined,
        isActive: true,
        daysRemaining: countdown.days,
        hoursRemaining: countdown.hours,
        endFormatted,
        catLabel,
      };
    }

    const hasPendingProof =
      effectiveSub.status === 'EN ATTENTE' &&
      existingPayments.some((p) => p.status === 'En attente');
    if (hasPendingProof) {
      return {
        tone: 'bg-amber-50 border-amber-300 text-amber-950 dark:bg-amber-950/40 dark:border-amber-700 dark:text-amber-200',
        text: tx(
          lang,
          'Abonnement en attente de validation',
          'Abonnement ezali kozela kondimama',
          'Subscription pending validation'
        ),
        isPending: true,
      };
    }

    if (effectiveSub.status === 'EXPIRÉ' || effectiveSub.status === 'INACTIF') {
      return {
        tone: 'bg-red-50 border-red-300 text-red-900 dark:bg-red-950/40 dark:border-red-700 dark:text-red-200',
        text: tx(
          lang,
          'Abonnement Expiré - Payez pour réactiver',
          'Abonnement Esili - Futa mpo na kofungola lisusu',
          'Subscription Expired - Pay to reactivate'
        ),
        isExpired: true,
      };
    }

    if (resolvedCfg.freeUntilJanuary) {
      return {
        tone: 'bg-amber-50 border-amber-300 text-amber-950 dark:bg-amber-950/40 dark:border-amber-700 dark:text-amber-200',
        text: tx(
          lang,
          "Compte en attente d'activation, paiement non effectué",
          "Compte ezali kozela kofungwama, lifuti esalami nanu te",
          'Account pending activation, payment not completed'
        ),
        isFree: true,
      };
    }

    return {
      tone: 'bg-amber-50 border-amber-300 text-amber-950',
      text: tx(
        lang,
        'Abonnement en attente de validation',
        'Abonnement ezali kozela kondimama',
        'Subscription pending validation'
      ),
      isPending: true,
    };
  }, [currentProvider, currentUser, existingPayments, lang, resolvedCfg.freeUntilJanuary]);

  const profilesTable = [
    { key: 'EXPERT', label: tx(lang, 'EXPERT', 'EXPERT', 'EXPERT') },
    { key: 'VENDEUR', label: tx(lang, 'VENDEUR', 'MOTEKISI', 'SELLER') },
    { key: 'FOURNISSEUR', label: tx(lang, 'FOURNISSEUR', 'FOURNISSEUR', 'SUPPLIER') },
    { key: 'ENTREPRISE', label: tx(lang, 'ENTREPRISE', 'ENTREPRISE', 'COMPANY') },
  ] as const;

  const isBusyDraftingProof = submitting || Boolean(proofDataUrl) || transactionRef.trim().length > 0;

  return (
    <div
      data-nayopro-busy={isBusyDraftingProof ? 'true' : undefined}
      className="max-w-5xl mx-auto px-4 lg:px-8 py-6 space-y-6"
    >
      {/* Header Banner */}
      <div className="bg-[#071A3E] text-white rounded-3xl p-6 sm:p-8 space-y-3 shadow-lg border border-[#00C2A8]/30">
        {globalMessage?.enabled !== false && (
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#FFC107] text-[#071A3E] text-xs font-extrabold">
            <BadgeCheck className="w-4 h-4 shrink-0" />
            <span>
              {tx(
                lang,
                globalMessage?.subtitle || 'Inscription gratuite - Abonnement payant à partir de Janvier',
                globalMessage?.subtitle || 'Bokomi ofele - Abonnement ya kofuta ekobanda na Janvier',
                globalMessage?.subtitle || 'Free registration - Paid subscription starts in January'
              )}
            </span>
          </div>
        )}

        <h1 className="font-display font-extrabold text-2xl sm:text-3xl text-white">
          {SHOW_STRIPE_CARD_PAYMENT
            ? tx(lang, 'Abonnement NAYO PRO (Mobile Money CDF · Carte Stripe USD/EUR)', 'Abonnement NAYO PRO (Mobile Money CDF · Carte Stripe USD/EUR)', 'NAYO PRO Subscription (Mobile Money CDF · Stripe Card USD/EUR)', 'Usajili wa NAYO PRO (Mobile Money CDF · Kadi ya Stripe USD/EUR)')
            : tx(lang, 'Abonnement NAYO PRO (Mobile Money CDF)', 'Abonnement NAYO PRO (Mobile Money CDF)', 'NAYO PRO Subscription (Mobile Money CDF)', 'Usajili wa NAYO PRO (Mobile Money CDF)')}
        </h1>

        <p className="text-sm text-slate-200 max-w-3xl leading-relaxed">
          {SHOW_STRIPE_CARD_PAYMENT
            ? tx(
                lang,
                '4 durées exactes à la seconde : 1 Jour (24 heures), 4 Jours, 1 Semaine (7 Jours), 1 Mois (30 Jours). Payez en RDC via Mobile Money (PawaPay ou référence SMS manuelle) ou depuis la diaspora par Carte Bancaire internationale (USD / EUR via Stripe, activation automatique immédiate).',
                'Ntango 4 ya sikisiki : Mokolo 1 (24h), Mikolo 4, Poso 1 (7J), Sanza 1 (30J). Futa na RDC na Mobile Money (PawaPay to SMS) to na Carte Bancaire (USD / EUR na Stripe).',
                '4 exact durations: 1 Day (24 hours), 4 Days, 1 Week (7 Days), 1 Month (30 Days). Pay in DRC via Mobile Money (PawaPay or manual SMS reference) or from abroad by international Card (USD / EUR via Stripe, instant auto-activation).',
                'Muda 4 kamili: Siku 1 (Saa 24), Siku 4, Wiki 1 (Siku 7), Mwezi 1 (Siku 30). Lipa DRC kupitia Mobile Money (PawaPay au SMS) au Kadi ya kimataifa (USD / EUR kupitia Stripe).'
              )
            : tx(
                lang,
                '4 durées exactes à la seconde : 1 Jour (24 heures), 4 Jours, 1 Semaine (7 Jours), 1 Mois (30 Jours). Payez via PawaPay (Mobile Money) ou par référence SMS manuelle.',
                'Ntango 4 ya sikisiki : Mokolo 1 (24h), Mikolo 4, Poso 1 (7J), Sanza 1 (30J). Futa na PawaPay (Mobile Money) to na SMS.',
                '4 exact durations: 1 Day (24 hours), 4 Days, 1 Week (7 Days), 1 Month (30 Days). Pay via PawaPay (Mobile Money) or manual SMS reference.',
                'Muda 4 kamili: Siku 1 (Saa 24), Siku 4, Wiki 1 (Siku 7), Mwezi 1 (Siku 30). Lipa kupitia PawaPay (Mobile Money) au SMS.'
              )}
        </p>

        <p className="text-xs font-bold text-[#00C2A8]">
          {tx(
            lang,
            `Taux de change indicatif : 1 $ = ${formatSpaced(rates.usdToCdf)} CDF · 1 € = ${formatSpaced(rates.eurToCdf)} CDF`,
            `Taux ya lelo : 1 $ = ${formatSpaced(rates.usdToCdf)} CDF · 1 € = ${formatSpaced(rates.eurToCdf)} CDF`,
            `Daily exchange rates: $1 = ${formatSpaced(rates.usdToCdf)} CDF · €1 = ${formatSpaced(rates.eurToCdf)} CDF`
          )}
        </p>
      </div>

      {/* WIDGET STATUT LIVE + 4 DURÉES EXACTES + FACTURES COPIABLES & PNG */}
      <SubscriptionStatusWidget
        currentUser={currentUser}
        currentProvider={currentProvider}
        showInvoices
        contextLabel={tx(lang, 'Statut & Factures', 'Statut & Ba Factures', 'Status & Invoices', 'Hali & Ankara')}
        onRenewSubscription={(planId) => {
          if (planId) setSelectedPlanId(planId);
          document.getElementById('pawapay-primary-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }}
      />

      {/* SYSTÈME N°1 PRINCIPAL : PAWAPAY AUTOMATIQUE (+ SECOURS MANUEL CACHÉ PAR DÉFAUT) */}
      <div
        id="pawapay-primary-panel"
        className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-[#071A3E] dark:border-[#00C2A8]/50 p-6 sm:p-8 space-y-6 shadow-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[#00C2A8]/15 text-[#071A3E] dark:text-[#00C2A8] text-[11px] font-black uppercase">
              {tx(lang, 'Système Principal N°1 · Automatique', 'Système N°1 · Automatique', 'Primary System #1 · Automatic', 'Mfumo Mkuu #1 · Otomatiki')}
            </span>
            <h2 className="font-display font-black text-xl text-[#071A3E] dark:text-white mt-1.5">
              {tx(lang, 'Activer ou Renouveler mon Abonnement via PawaPay', 'Fungola to Futela Abonnement na PawaPay', 'Activate or Renew My Subscription via PawaPay', 'Washa au Sasisha Usajili Wangu kupitia PawaPay')}
            </h2>
          </div>
          <span className="px-3.5 py-1.5 rounded-xl bg-[#071A3E] text-[#FFC107] font-mono-num text-sm font-black">
            {formatSpaced(selectedPlanPriceCdf)} CDF
          </span>
        </div>

        {/* Étape 1 : Choix parmi les 4 durées exactes */}
        <div className="space-y-2">
          <label className="block text-xs font-black text-slate-700 dark:text-slate-200 uppercase">
            {tx(lang, "1. Choisissez votre durée d'abonnement :", '1. Pona ntango ya abonnement na yo :', '1. Choose your subscription duration:', '1. Chagua muda wa usajili wako:')}
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {SUBSCRIPTION_PLANS.map((plan) => {
              const pPrice = getFourPlanPrice(effAccountCategory, plan.id);
              const active = selectedPlanId === plan.id;
              return (
                <button
                  key={plan.id}
                  type="button"
                  onClick={() => setSelectedPlanId(plan.id)}
                  className={`p-3.5 rounded-2xl border-2 text-left transition-all cursor-pointer ${
                    active
                      ? 'border-[#00C2A8] bg-[#00C2A8]/10 ring-2 ring-[#00C2A8]/40'
                      : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:border-slate-400'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] font-black px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107]">
                      {plan.id}
                    </span>
                    <span className="text-[10px] font-bold text-slate-500">{plan.badge}</span>
                  </div>
                  <p className="font-display font-black text-xs sm:text-sm text-[#071A3E] dark:text-white mt-1.5">
                    {plan.label}
                  </p>
                  <p className="font-mono-num font-black text-base text-emerald-700 dark:text-[#00C2A8] mt-1">
                    {formatSpaced(pPrice)} CDF
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">{plan.description}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Étape 2 : Réseau & Coordonnées */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              2. Réseau Mobile Money *
            </label>
            <div className="grid grid-cols-3 gap-1.5">
              {(['M-Pesa', 'Orange Money', 'Airtel Money'] as PaymentOperator[]).map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => setOperator(op)}
                  className={`py-2 px-1.5 rounded-xl border text-[11px] font-black transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                    operator === op
                      ? 'bg-[#071A3E] text-[#FFC107] border-[#071A3E]'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  <PaymentLogo operator={op} size="sm" />
                  <span className="truncate">{op}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Nom complet *
            </label>
            <input
              type="text"
              value={payerFullName}
              onChange={(e) => setPayerFullName(e.target.value)}
              placeholder="Ex. Jean Kabamba (votre vrai nom)"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 dark:text-white px-3.5 py-2.5 text-sm font-bold placeholder:text-slate-400 placeholder:font-normal"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
              Numéro Mobile Money *
            </label>
            <input
              type="tel"
              value={payerPhone}
              onChange={(e) => setPayerPhone(e.target.value)}
              placeholder="Votre numéro (ex. +243 81 234 56 78)"
              className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 dark:text-white px-3.5 py-2.5 text-sm font-mono-num font-bold placeholder:text-slate-400 placeholder:font-normal"
            />
          </div>
        </div>

        {/* Alerte PawaPay Indisponible / Message Confirmation */}
        {pawaPayAlertMsg && (
          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-400 text-amber-950 dark:text-amber-100 text-xs sm:text-sm font-black flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <span>{pawaPayAlertMsg}</span>
          </div>
        )}

        {manualRefNotice && (
          <div
            className={`p-4 rounded-2xl border-2 text-xs sm:text-sm font-black flex items-start gap-2.5 ${
              manualRefNotice.type === 'ok'
                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-950 dark:text-emerald-100'
                : 'bg-red-50 border-red-400 text-red-800'
            }`}
          >
            <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
            <span>{manualRefNotice.text}</span>
          </div>
        )}

        {/* Bouton PawaPay N°1 + Lien caché vers Système de Secours N°2 */}
        <div className="space-y-3">
          <button
            type="button"
            disabled={pawaPayBusy}
            onClick={() => void handlePawaPayPrimaryPay()}
            className="w-full min-h-[54px] rounded-2xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-display font-black text-sm sm:text-base shadow-md flex items-center justify-center gap-2 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <Smartphone className="w-5 h-5" />
            <span>
              {pawaPayBusy
                ? 'Connexion à PawaPay en cours...'
                : `Payer avec PawaPay (Automatique N°1) · ${formatSpaced(selectedPlanPriceCdf)} CDF`}
            </span>
          </button>

          {/* PAIEMENT CARTE BANCAIRE DIASPORA (STRIPE · USD / EUR) — Masqué tant que Stripe est désactivé */}
          {SHOW_STRIPE_CARD_PAYMENT && (
            <div
              id="stripe-diaspora-panel"
              className="mt-4 rounded-2xl border-2 border-indigo-500/40 dark:border-indigo-400/40 bg-gradient-to-br from-slate-50 via-indigo-50/40 to-emerald-50/40 dark:from-slate-800/90 dark:via-indigo-950/30 dark:to-slate-900 p-4 sm:p-5 space-y-3.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#071A3E] text-[#FFC107] text-[10px] font-black uppercase tracking-wider">
                    <Globe className="w-3.5 h-3.5 text-[#00C2A8]" />
                    Diaspora &amp; International · Activation Automatique
                  </span>
                  <h3 className="font-display font-black text-base sm:text-lg text-[#071A3E] dark:text-white flex items-center gap-2">
                    <CreditCard className="w-5 h-5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    <span>Payer par Carte Bancaire (Visa / Mastercard · Stripe)</span>
                  </h3>
                </div>
                <div className="inline-flex items-center rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 p-1 gap-1">
                  {(['USD', 'EUR'] as const).map((cur) => {
                    const active = stripeCurrency === cur;
                    return (
                      <button
                        key={cur}
                        type="button"
                        onClick={() => {
                          setStripeCurrency(cur);
                          setStripeErrorMsg(null);
                        }}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#071A3E] text-[#FFC107]'
                            : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {cur === 'USD' ? '$ USD' : '€ EUR'}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300">
                <span>
                  Formule : <strong className="text-[#071A3E] dark:text-white">{selectedPlan.label}</strong> ({effAccountCategory})
                </span>
                <span className="font-mono-num font-black text-sm text-indigo-700 dark:text-indigo-300">
                  {stripePricing.formattedAmount} <span className="text-[11px] font-semibold text-slate-500">({formatSpaced(selectedPlanPriceCdf)} CDF)</span>
                </span>
              </div>

              {stripeErrorMsg && (
                <div className="p-3 rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-300 dark:border-red-700 text-red-800 dark:text-red-200 text-xs font-bold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{stripeErrorMsg}</span>
                </div>
              )}

              <button
                type="button"
                disabled={stripeBusy}
                onClick={() => void handleStripeCheckout()}
                className="w-full min-h-[52px] rounded-2xl bg-[#071A3E] hover:bg-[#0B2A63] text-[#FFC107] font-display font-black text-sm sm:text-base shadow-md flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60 cursor-pointer border border-[#FFC107]/30"
              >
                <CreditCard className="w-5 h-5 text-[#00C2A8]" />
                <span>
                  {stripeBusy
                    ? 'Ouverture du paiement sécurisé Stripe...'
                    : `Payer par Carte (${stripeCurrency}) · ${stripePricing.formattedAmount}`}
                </span>
              </button>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Paiement 100 % sécurisé par Stripe Checkout (Visa, Mastercard, Apple Pay). Votre compte est activé automatiquement dès confirmation.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setPawaPayAlertMsg('PawaPay est indisponible pour le moment, utilise le paiement manuel par référence.');
                setShowManualFallback(true);
              }}
              className="text-xs font-extrabold text-[#071A3E] dark:text-[#FFC107] underline hover:text-[#00C2A8] cursor-pointer"
            >
              PawaPay ne marche pas chez moi → Utiliser le paiement manuel par référence (Secours N°2)
            </button>
            {showManualFallback && (
              <button
                type="button"
                onClick={() => setShowManualFallback(false)}
                className="text-[11px] font-bold text-slate-500 hover:underline cursor-pointer"
              >
                Masquer le secours manuel
              </button>
            )}
          </div>
        </div>

        {/* SYSTÈME DE SECOURS N°2 : CACHÉ PAR DÉFAUT — S'AFFICHE SEULEMENT SI PAWAPAY INDISPONIBLE OU CLIQUÉ */}
        {showManualFallback && (
          <div className="mt-4 pt-5 border-t-2 border-dashed border-amber-300 space-y-5">
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 p-4 sm:p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-lg bg-[#FFC107] text-[#071A3E] text-[10px] font-black uppercase">
                    Système de Secours N°2 · En attendant PawaPay
                  </span>
                  <h3 className="font-display font-black text-base sm:text-lg text-[#071A3E] dark:text-white mt-1">
                    Paiement Manuel M-Pesa / Orange Money / Airtel par Référence SMS
                  </h3>
                </div>
                <span className="font-mono-num font-black text-sm text-emerald-700 dark:text-[#00C2A8]">
                  {selectedPlan.shortLabel} · {formatSpaced(selectedPlanPriceCdf)} CDF
                </span>
              </div>

              <ol className="list-decimal list-inside text-xs text-slate-700 dark:text-slate-300 space-y-1 font-medium">
                <li>
                  Envoyez exactement <strong className="font-mono-num">{formatSpaced(selectedPlanPriceCdf)} CDF</strong> sur le numéro officiel NAYO PRO ci-dessous ({operator}).
                </li>
                <li>Recevez le SMS de confirmation de votre opérateur.</li>
                <li>Revenez ici sur NAYO PRO, collez le <strong>Code de référence SMS</strong> et envoyez.</li>
                <li>
                  Votre demande passe en <strong>EN ATTENTE DE VÉRIFICATION</strong> et l&apos;Admin clique sur <strong>ACTIVER</strong> (avec votre facture officielle).
                </li>
              </ol>

              {/* Numéros Officiels */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {activeNumbers
                  .filter((n) => n.enabled && n.phone.trim().length > 0)
                  .map((num) => (
                    <div
                      key={num.id}
                      className="rounded-xl border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 p-3 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-black text-[#071A3E] dark:text-emerald-300 flex items-center gap-1.5">
                          <PaymentLogo operator={num.operator} size="sm" />
                          <span>{num.label || num.operator}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => copyToClipboard(num.phone, `fallback-${num.id}`)}
                          className="text-[11px] font-bold text-emerald-700 dark:text-[#00C2A8] inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedKey === `fallback-${num.id}` ? 'Copié !' : 'Copier'}</span>
                        </button>
                      </div>
                      <p className="font-mono-num font-black text-sm text-[#071A3E] dark:text-white">{num.phone}</p>
                      {num.acceptedName && <p className="text-[11px] text-slate-500">Nom : {num.acceptedName}</p>}
                    </div>
                  ))}
              </div>

              {/* Formulaire Référence SMS Manuel */}
              <form onSubmit={handleManualSmsSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-black text-[#071A3E] dark:text-white mb-1.5">
                    Numéro Mobile Money qui a payé ({operator}) *
                  </label>
                  <input
                    type="tel"
                    required
                    value={payerPhone}
                    onChange={(e) => setPayerPhone(e.target.value)}
                    placeholder="Ex. +243 81 000 0000 (même si différent du numéro du compte)"
                    className="w-full rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 dark:text-white px-4 py-2.5 text-sm font-mono-num font-bold"
                  />
                  {(currentUser?.phone || currentProvider?.phone) && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      Téléphone d&apos;inscription : <strong className="font-mono-num">{currentUser?.phone || currentProvider?.phone}</strong>
                    </p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-black text-[#071A3E] dark:text-white mb-1.5">
                    Collez votre Code de référence SMS ({operator}) *
                  </label>
                  <input
                    type="text"
                    required
                    value={manualSmsRefInput}
                    onChange={(e) => setManualSmsRefInput(e.target.value)}
                    placeholder={
                      operator === 'M-Pesa'
                        ? 'Ex. DL156RYIX6L'
                        : operator === 'Orange Money'
                          ? 'Ex. CI261127.1905.C24032'
                          : 'Ex. CI261201.1003.B28614'
                    }
                    className="w-full rounded-xl border-2 border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 dark:text-white px-4 py-3 text-sm font-mono-num font-black uppercase"
                  />
                </div>

                <button
                  type="submit"
                  disabled={manualRefBusy}
                  className="w-full min-h-[48px] rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] font-black text-xs sm:text-sm shadow-sm cursor-pointer disabled:opacity-60"
                >
                  {manualRefBusy
                    ? 'Envoi à l’Administrateur...'
                    : `ENVOYER MA RÉFÉRENCE SMS (${formatSpaced(selectedPlanPriceCdf)} CDF)`}
                </button>
              </form>

              {canPay && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedScreenshotSecours((v) => !v)}
                    className="text-xs font-extrabold text-[#008f7a] dark:text-[#00C2A8] hover:underline cursor-pointer"
                  >
                    {showAdvancedScreenshotSecours
                      ? 'Masquer le formulaire complet avec Capture d’écran SMS'
                      : '+ Ouvrir le formulaire complet avec Capture d’écran SMS (Système de secours complet)'}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Point 16 : Exact Account Status Card */}
      {exactStatusInfo && (
        <div className={`rounded-2xl border p-4 sm:p-5 text-xs font-extrabold space-y-2 ${exactStatusInfo.tone} shadow-sm`}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-black">{exactStatusInfo.text}</span>
            {currentProvider?.subscriptionRejectionReason && (
              <span className="text-red-700 font-bold bg-white/80 px-2.5 py-1 rounded-lg">
                {tx(lang, 'Motif :', 'Ntina :', 'Reason:')} {currentProvider.subscriptionRejectionReason}
              </span>
            )}
          </div>
          {exactStatusInfo.countdownText && (
            <p className="text-xs font-bold text-emerald-800 dark:text-emerald-200">
              {exactStatusInfo.countdownText}
            </p>
          )}

          {/* Point 13 : Relances WhatsApp à J-2 et Jour J */}
          {exactStatusInfo.isActive && exactStatusInfo.daysRemaining <= 2 && (
            <div className="pt-2 border-t border-emerald-300 dark:border-emerald-700 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-bold text-emerald-950 dark:text-emerald-100">
                {exactStatusInfo.daysRemaining === 0
                  ? "Ton abonnement expire AUJOURD'HUI. Renouvelle maintenant pour ne pas perdre ta visibilité."
                  : `Il te reste seulement ${exactStatusInfo.daysRemaining} jour(s). Pense à renouveler pour rester visible.`}
              </span>
              <a
                href={buildWhatsAppLink(
                  `Bonjour Administrateur NAYOPRO, je souhaite renouveler mon abonnement ${exactStatusInfo.catLabel} pour mon profil ${currentProvider?.name}. Mon Matricule : ${currentProvider?.matricule}.`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#071A3E] text-white text-xs font-bold hover:bg-[#0A2A5E]"
              >
                <MessageCircle className="w-4 h-4 text-[#00C2A8]" />
                Renouveler sur WhatsApp
              </a>
            </div>
          )}
        </div>
      )}

      {canPay && (currentProvider?.matricule || currentUser?.matricule) && (
        <MatriculeCard
          matricule={currentProvider?.matricule || currentUser?.matricule || ''}
          roleLabel={
            effAccountCategory === 'ENTREPRISE'
              ? tx(lang, 'Entreprise', 'Kompanyi', 'Company')
              : effAccountCategory === 'FOURNISSEUR'
                ? tx(lang, 'Fournisseur', 'Fournisseur', 'Supplier')
                : effAccountCategory === 'VENDEUR'
                  ? tx(lang, 'Vendeur', 'Motɛkisi', 'Seller')
                  : tx(lang, 'Expert', 'Mosalisi', 'Expert')
          }
          status={effectiveSub.status}
          userName={currentProvider?.name || currentUser?.name}
          compact
        />
      )}

      {/* Point 3 : NUMÉROS OFFICIELS DE PAIEMENT NAYOPRO */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 space-y-4 shadow-sm overflow-hidden">
        <div className="flex flex-wrap items-start sm:items-center justify-between gap-2">
          <div className="flex items-start sm:items-center gap-2 min-w-0 flex-1">
            <Smartphone className="w-5 h-5 text-[#00C2A8] shrink-0 mt-0.5 sm:mt-0" />
            <h2 className="font-display font-extrabold text-sm sm:text-base text-[#071A3E] dark:text-white uppercase tracking-wide sm:tracking-wider leading-snug break-words min-w-0">
              {tx(
                lang,
                'Numéros Officiels de Paiement NAYOPRO',
                'Ba Nimero ya Leta ya NAYOPRO',
                'Official NAYOPRO Payment Numbers'
              )}
            </h2>
          </div>
          <span className="text-[11px] sm:text-xs font-bold text-[#FFC107] bg-[#071A3E] px-2.5 sm:px-3 py-1 rounded-xl shrink-0 whitespace-nowrap">
            CDF UNIQUEMENT
          </span>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-300">
          {tx(
            lang,
            'Envoyez votre paiement STRICTEMENT aux numéros ci-dessous et vérifiez scrupuleusement le nom du compte avant de valider votre code PIN :',
            'Tinda lifuti na yo KAKA na ba nimero oyo ezali awa na nse mpe tala kombo malamu liboso ya kofuta :',
            'Send your payment STRICTLY to the numbers below and carefully verify the account name before confirming your PIN:'
          )}
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {activeNumbers
            .filter((n) => n.enabled && n.phone.trim().length > 0)
            .map((num) => (
              <div
                key={num.id}
                className="p-4 rounded-2xl border-2 border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 space-y-2 relative"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase text-[#071A3E] dark:text-emerald-300">
                    {num.label || num.operator}
                  </span>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(num.phone, num.id)}
                    className="p-1 rounded-lg hover:bg-emerald-200 dark:hover:bg-emerald-900 text-emerald-800 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1"
                    title={tx(lang, 'Copier le numéro', 'Kopier nimero', 'Copy number')}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>
                      {copiedKey === num.id
                        ? tx(lang, 'Copié !', 'Ekopiami !', 'Copied!')
                        : tx(lang, 'Copier', 'Kopier', 'Copy')}
                    </span>
                  </button>
                </div>
                <p className="font-mono-num font-black text-base text-[#071A3E] dark:text-white">
                  {num.phone}
                </p>
                {num.acceptedName && (
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    <span className="text-slate-500 text-[11px]">
                      {tx(lang, 'Nom accepté : ', 'Kombo ya solo : ', 'Account name: ')}
                    </span>
                    <strong>{num.acceptedName}</strong>
                  </p>
                )}
              </div>
            ))}
        </div>
      </div>

      {/* GRILLE OFFICIELLE 4 PROFILS × 4 DURÉES (1J 24h / 4J / 1S 7J / 1M 30J) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-sm overflow-x-auto">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-extrabold text-base text-[#071A3E] dark:text-white uppercase tracking-wider">
            {tx(lang, 'Grille Officielle des Tarifs d’Abonnement (4 Durées · CDF uniquement)', 'Talo ya Abonnement (Ntango 4 · CDF kaka)', 'Official Subscription Pricing Table (4 Durations · CDF only)', 'Jedwali Rasmi la Bei za Usajili (Muda 4 · CDF pekee)')}
          </h2>
          <span className="text-xs text-slate-500">
            {tx(lang, '1 Jour (24h) · 4 Jours · 1 Semaine (7J) · 1 Mois (30J)', 'Mokolo 1 (24h) · Mikolo 4 · Poso 1 (7J) · Sanza 1 (30J)', '1 Day (24h) · 4 Days · 1 Week (7D) · 1 Month (30D)', 'Siku 1 (24h) · Siku 4 · Wiki 1 (7D) · Mwezi 1 (30D)')}
          </span>
        </div>

        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500 font-bold">
              <th className="py-2.5 px-3">{tx(lang, 'PROFIL', 'PROFIL', 'PROFILE', 'WASIFU')}</th>
              <th className="py-2.5 px-3">{tx(lang, '1 Jour (24 heures)', 'Mokolo 1 (24h)', '1 Day (24 hours)', 'Siku 1 (saa 24)')}</th>
              <th className="py-2.5 px-3">{tx(lang, '4 Jours', 'Mikolo 4', '4 Days', 'Siku 4')}</th>
              <th className="py-2.5 px-3">{tx(lang, '1 Semaine (7 Jours)', 'Poso 1 (7 Jours)', '1 Week (7 Days)', 'Wiki 1 (Siku 7)')}</th>
              <th className="py-2.5 px-3">{tx(lang, '1 Mois (30 Jours)', 'Sanza 1 (30 Jours)', '1 Month (30 Days)', 'Mwezi 1 (Siku 30)')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
            {profilesTable.map((p) => {
              const isMine = effAccountCategory === p.key;
              return (
                <tr
                  key={p.key}
                  className={
                    isMine
                      ? 'bg-[#00C2A8]/10 font-extrabold text-[#071A3E] dark:text-white'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-800/50'
                  }
                >
                  <td className="py-3 px-3 flex items-center gap-2">
                    <span>{p.label}</span>
                    {isMine && (
                      <span className="px-2 py-0.5 rounded-md bg-[#071A3E] text-white text-[10px] font-black">
                        MON PROFIL
                      </span>
                    )}
                  </td>
                  {SUBSCRIPTION_PLANS.map((plan) => (
                    <td key={plan.id} className="py-3 px-3 font-mono-num font-bold text-slate-800 dark:text-slate-200">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedPlanId(plan.id);
                          document.getElementById('pawapay-primary-panel')?.scrollIntoView({ behavior: 'smooth' });
                        }}
                        className="hover:underline text-left cursor-pointer"
                      >
                        {formatSpaced(getFourPlanPrice(p.key, plan.id))} CDF
                      </button>
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {showManualFallback && showAdvancedScreenshotSecours && !canPay ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4">
          <ShieldAlert className="w-12 h-12 text-[#FFC107] mx-auto" />
          <h2 className="font-display font-extrabold text-lg text-[#071A3E] dark:text-white">
            Créez d’abord votre profil Professionnel pour envoyer une capture
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            Vous pouvez déjà payer directement via le formulaire Référence SMS ci-dessus, ou créer votre profil Expert, Vendeur, Fournisseur ou Entreprise.
          </p>
          <button
            type="button"
            onClick={onGoToProfile}
            className="px-6 py-3 rounded-2xl bg-[#071A3E] text-white text-sm font-extrabold hover:bg-[#0A2A5E]"
          >
            Créer mon profil Professionnel
          </button>
        </div>
      ) : showManualFallback && showAdvancedScreenshotSecours && canPay ? (
        /* SOUMISSION PAR CAPTURE FORM (SECOURS AVANCÉ CONSERVÉ) */
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6 shadow-sm">
          {/* Mismatch interactive warning dialog (Point 9A) */}
          {mismatchSuggestion && (
            <div className="p-5 rounded-2xl bg-amber-50 border-2 border-amber-400 text-amber-950 space-y-3">
              <div className="flex items-start gap-3">
                <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-extrabold text-sm">
                    ATTENTION - Discordance entre le montant et la catégorie choisie
                  </p>
                  <p className="text-xs leading-relaxed">
                    Tu as sélectionné <strong>Catégorie {selectedCategoryCode} ({catMeta.shortCode})</strong> à {formatSpaced(expectedAmountCdf)} CDF, mais le montant saisi ({formatSpaced(mismatchSuggestion.amountCdf)} CDF) correspond exactement à la <strong>Catégorie {mismatchSuggestion.detectedCode} ({mismatchSuggestion.detectedLabel})</strong>.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoryCode(mismatchSuggestion.detectedCode);
                    setMismatchSuggestion(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-black hover:bg-[#0A2A5E]"
                >
                  OUI, CHANGER POUR CATÉGORIE {mismatchSuggestion.detectedCode} ({mismatchSuggestion.detectedLabel})
                </button>
                <button
                  type="button"
                  onClick={() => setMismatchSuggestion(null)}
                  className="px-4 py-2 rounded-xl border border-amber-600 text-xs font-bold text-amber-900 bg-white"
                >
                  NON, RENVOYER UNE AUTRE CAPTURE
                </button>
              </div>
            </div>
          )}

          {confirmationMsg ? (
            <div className="p-6 rounded-2xl bg-[#00C2A8]/15 border-2 border-[#00C2A8] space-y-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-8 h-8 text-[#071A3E] shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h3 className="font-display font-extrabold text-lg text-[#071A3E] dark:text-white">
                    {tx(lang, 'Capture enregistrée avec succès !', 'Fɔtɔ ebombami malamu !', 'Screenshot saved successfully!')}
                  </h3>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                    {confirmationMsg}
                  </p>
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {tx(
                  lang,
                  'L’Administrateur va valider votre paiement en 1 clic. Vous pouvez aussi le notifier immédiatement sur WhatsApp avec vos identifiants :',
                  'Admin akondima lifuti na yo na clic 1. Okoki mpe koyebisa ye na WhatsApp sikoyo :',
                  'The Admin will validate your payment in 1 click. You can also notify them on WhatsApp immediately:'
                )}
              </p>
              <div className="flex flex-wrap gap-3 pt-2">
                <a
                  href={buildWhatsAppLink(
                    `Bonjour Administrateur NAYOPRO, j'ai soumis ma capture de paiement pour mon profil ${currentProvider?.name}. Matricule : ${currentProvider?.matricule || currentUser?.matricule}. Catégorie : ${selectedCategoryCode} (${catMeta.shortCode} - ${formatSpaced(expectedAmountCdf)} CDF). Merci de valider.`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#071A3E] text-white text-xs font-black hover:bg-[#0A2A5E]"
                >
                  <MessageCircle className="w-4 h-4 text-[#00C2A8]" />
                  {tx(lang, "Notifier l'Admin sur WhatsApp", 'Yebisa Admin na WhatsApp', 'Notify Admin on WhatsApp')}
                </a>
                <button
                  type="button"
                  onClick={onGoToProfile}
                  className="px-4 py-2.5 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 dark:text-slate-200"
                >
                  {tx(lang, 'Retour à mon Tableau de Bord', 'Zonga na Tableau de Bord', 'Back to my Dashboard')}
                </button>
              </div>
            </div>
          ) : (
            <form noValidate onSubmit={handleSubmitProof} className="space-y-6">
              <div>
                <h3 className="font-display font-black text-lg text-[#071A3E] dark:text-white">
                  {tx(
                    lang,
                    'Formulaire d’Envoi de Capture (Paiement en CDF uniquement)',
                    'Fɔrmulɛr ya Kotinda Fɔtɔ (Lifuti na CDF kaka)',
                    'Screenshot Submission Form (CDF Payment Only)'
                  )}
                </h3>
                <p className="text-xs text-slate-500">
                  {tx(
                    lang,
                    'Remplissez avec précision les informations telles qu’elles apparaissent sur votre reçu SMS.',
                    'Koma na bosolo bansango ndenge emonani na SMS na yo.',
                    'Enter the exact details as shown on your SMS receipt.'
                  )}
                </p>
              </div>

              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-300 text-red-700 text-xs font-black flex items-center gap-2.5">
                  <AlertTriangle className="w-5 h-5 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Point 2 : 3 BOUTONS DE CATÉGORIE DE DURÉE */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  1. {tx(lang, 'Choisissez votre Catégorie de Durée :', 'Pona Katégorie ya Mikolo :', 'Choose your Duration Category:')}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {CATEGORY_CODES.map((code) => {
                    const meta = SUBSCRIPTION_CATEGORIES[code];
                    const isSelected = selectedCategoryCode === code;
                    const price = getCategoryPriceForProfile(resolvedCfg, effAccountCategory, code, appSettings);
                    const durationText =
                      lang === 'ln'
                        ? meta.durationLabelLn
                        : lang === 'en'
                          ? meta.durationLabelEn
                          : meta.durationLabelFr;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setSelectedCategoryCode(code)}
                        className={`p-3.5 rounded-2xl border-2 text-left transition-all ${
                          isSelected
                            ? 'border-[#00C2A8] bg-[#00C2A8]/10 text-[#071A3E] dark:text-white ring-2 ring-[#00C2A8]'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-black uppercase">
                            {tx(lang, `Catégorie ${code}`, `Katégorie ${code}`, `Category ${code}`)}
                          </span>
                          <span className="text-[11px] font-bold text-slate-500">
                            {meta.shortCode}
                          </span>
                        </div>
                        <p className="font-mono-num font-black text-base text-[#071A3E] dark:text-white mt-1">
                          {formatSpaced(price)} CDF
                        </p>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          {durationText}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Opérateur de Paiement */}
              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  2. {tx(lang, 'Choisissez votre Opérateur Mobile Money :', 'Pona Opérateur Mobile Money :', 'Select Mobile Money Operator:')}
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {(
                    [
                      { value: 'M-Pesa' as PaymentOperator, label: 'Vodacom M-Pesa' },
                      { value: 'Orange Money' as PaymentOperator, label: 'Orange Money' },
                      { value: 'Airtel Money' as PaymentOperator, label: 'Airtel Money' },
                    ]
                  ).map((opItem) => {
                    const isSelected = operator === opItem.value;
                    return (
                      <button
                        key={opItem.value}
                        type="button"
                        onClick={() => setOperator(opItem.value)}
                        className={`p-3 rounded-2xl border-2 text-center text-xs font-extrabold transition-all flex items-center justify-center gap-2 ${
                          isSelected
                            ? 'border-[#071A3E] bg-[#071A3E] text-white'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <PaymentLogo operator={opItem.value} size="md" />
                        <span>{opItem.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Montant & Numéro expéditeur */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="sub-paid-amount" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Montant payé (en Francs Congolais uniquement) *
                  </label>
                  <input
                    id="sub-paid-amount"
                    type="number"
                    min={100}
                    required
                    value={paidAmountInput}
                    onChange={(e) => {
                      setPaidAmountInput(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, 'sub-paid-amount': '' }));
                    }}
                    className={fieldErrorClass(
                      Boolean(fieldErrors['sub-paid-amount']),
                      'w-full rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:text-white px-3.5 py-2.5 text-sm font-mono-num font-bold'
                    )}
                  />
                  <FieldErrorText message={fieldErrors['sub-paid-amount']} />
                  <p className="text-[11px] text-slate-500 mt-1">
                    Montant officiel pour Catégorie {selectedCategoryCode} : {formatSpaced(expectedAmountCdf)} CDF
                  </p>
                </div>

                <div>
                  <label htmlFor="sub-payer-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Numéro de l'expéditeur (qui a payé) *
                  </label>
                  <input
                    id="sub-payer-phone"
                    type="tel"
                    required
                    value={payerPhone}
                    onChange={(e) => {
                      setPayerPhone(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, 'sub-payer-phone': '' }));
                    }}
                    placeholder="+243 82 000 0000"
                    className={fieldErrorClass(
                      Boolean(fieldErrors['sub-payer-phone']),
                      'w-full rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:text-white px-3.5 py-2.5 text-sm font-mono-num'
                    )}
                  />
                  <FieldErrorText message={fieldErrors['sub-payer-phone']} />
                </div>
              </div>

              {/* Numéro et nom du destinataire */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="sub-recipient-phone" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Numéro du destinataire NAYOPRO officiel *
                  </label>
                  <input
                    id="sub-recipient-phone"
                    type="text"
                    required
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 dark:text-white px-3.5 py-2.5 text-sm font-mono-num font-bold text-[#071A3E]"
                  />
                </div>

                <div>
                  <label htmlFor="sub-recipient-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    Nom du compte destinataire officiel *
                  </label>
                  <input
                    id="sub-recipient-name"
                    type="text"
                    required
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-600 bg-slate-100 dark:bg-slate-800 dark:text-white px-3.5 py-2.5 text-sm font-bold text-[#071A3E]"
                  />
                </div>
              </div>

              {/* Point 8 : Référence exacte avec format SMS */}
              <div>
                <label htmlFor="sub-tx-ref" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Référence exacte / ID Transaction SMS *
                </label>
                <input
                  id="sub-tx-ref"
                  type="text"
                  required
                  value={transactionRef}
                  onChange={(e) => {
                    setTransactionRef(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, 'sub-tx-ref': '' }));
                  }}
                  placeholder={
                    operator === 'M-Pesa'
                      ? 'Ex. DL156RYIX6L'
                      : operator === 'Orange Money'
                        ? 'Ex. CI261127.1905.C24032'
                        : 'Ex. CI261201.1003.B28614'
                  }
                  className={fieldErrorClass(
                    Boolean(fieldErrors['sub-tx-ref']),
                    'w-full rounded-xl border border-slate-300 dark:border-slate-600 dark:bg-slate-800 dark:text-white px-3.5 py-2.5 text-sm font-mono-num uppercase'
                  )}
                />
                <FieldErrorText message={fieldErrors['sub-tx-ref']} />
                <p className="text-[11px] text-slate-500 mt-1">
                  Format Vodacom : <code>DL156RYIX6L</code> | Orange Money : <code>CI261127.1905.C24032</code> | Airtel Money : <code>CI261201.1003.B28614</code>
                </p>
              </div>

              {/* Téléversement de la capture SMS */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  {tx(
                    lang,
                    "Capture d'écran OBLIGATOIRE du SMS de confirmation Mobile Money *",
                    'Fɔtɔ ya SMS ya Mobile Money ESENGELI *',
                    'MANDATORY Mobile Money confirmation SMS screenshot *'
                  )}
                </label>
                <label
                  id="sub-proof-file"
                  className={`w-full flex items-center justify-center gap-2 px-4 py-4 rounded-2xl border-2 border-dashed text-xs font-bold cursor-pointer transition-colors ${
                    fieldErrors['sub-proof-file']
                      ? 'border-red-500 bg-red-50 text-red-700'
                      : proofDataUrl
                        ? 'border-[#00C2A8] bg-emerald-50 text-[#071A3E]'
                        : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800 text-[#071A3E] dark:text-white hover:border-[#00C2A8]'
                  }`}
                >
                  <Upload className="w-5 h-5 text-[#00C2A8]" />
                  <span className="text-center">
                    {proofImageName
                      ? `${tx(lang, 'Capture prête', 'Fɔtɔ ebongami', 'Screenshot ready')} : ${proofImageName}`
                      : tx(lang, "Sélectionner la capture d'écran SMS (JPG, PNG, WEBP)", 'Pona fɔtɔ ya SMS (JPG, PNG, WEBP)', 'Select SMS screenshot (JPG, PNG, WEBP)')}
                  </span>
                  <input
                    type="file"
                    accept={PHOTO_ONLY_INPUT_ACCEPT}
                    onChange={(e) => void handleFileChange(e.target.files?.[0] || null)}
                    className="hidden"
                  />
                </label>
                <p className="mt-1.5 text-[11px] font-black text-[#071A3E] dark:text-[#FFC107]">
                  {MEDIA_UPLOAD_LIMIT_BANNER}
                </p>
                <FieldErrorText message={fieldErrors['sub-proof-file']} />

                {proofDataUrl && (
                  <div className="mt-3 p-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 space-y-2">
                    <div className="flex items-center gap-3">
                      <img
                        src={proofDataUrl}
                        alt="Aperçu capture"
                        className="w-16 h-16 rounded-xl object-cover border border-slate-300 shrink-0"
                      />
                      <div className="text-xs space-y-0.5">
                        <p className="font-bold text-[#071A3E] dark:text-white">{proofImageName}</p>
                        <p className="text-[11px] text-emerald-700 dark:text-emerald-300 font-bold">
                          {preValidationResult.label}
                        </p>
                      </div>
                    </div>

                    {analyzingCapture && (
                      <div className="text-[11px] font-bold text-[#071A3E] dark:text-[#00C2A8] flex items-center gap-2 bg-[#00C2A8]/10 px-3 py-2 rounded-xl">
                        <Clock className="w-3.5 h-3.5 animate-spin" />
                        <span>Analyse automatique OCR & anti-doublon en cours (3 sec)...</span>
                      </div>
                    )}

                    {ocrAnalysis && !analyzingCapture && (
                      <div
                        className={`text-[11px] font-bold px-3 py-2 rounded-xl border ${
                          ocrAnalysis.triageColor === 'VERT'
                            ? 'bg-emerald-50 border-emerald-300 text-emerald-800 dark:bg-emerald-950/50 dark:border-emerald-700 dark:text-emerald-200'
                            : ocrAnalysis.triageColor === 'ROUGE'
                              ? 'bg-red-50 border-red-300 text-red-700 dark:bg-red-950/50 dark:border-red-700 dark:text-red-200'
                              : 'bg-amber-50 border-amber-300 text-amber-900 dark:bg-amber-950/50 dark:border-amber-700 dark:text-amber-200'
                        }`}
                      >
                        <p className="font-black">{ocrAnalysis.triageLabel}</p>
                        {ocrAnalysis.ocrSummary && <p className="mt-0.5 font-medium">{ocrAnalysis.ocrSummary}</p>}
                        {ocrAnalysis.triageColor !== 'ROUGE' && (
                          <p className="mt-0.5 text-[10px] opacity-80">
                            {tx(
                              lang,
                              "Votre profil devient visible dès que l'Administrateur clique sur [ VALIDER ].",
                              'Profil na yo ekomonana ntango Admin akofina [ VALIDER ].',
                              'Your profile becomes visible as soon as Admin clicks [ VALIDATE ].'
                            )}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Section 18 : Conditions Générales NAYO PRO + Case obligatoire */}
              <div
                id="sub-conditions-checkbox"
                className={`rounded-2xl border p-4 space-y-3 ${
                  fieldErrors['sub-conditions-checkbox']
                    ? 'border-red-500 bg-red-50 dark:bg-red-950/40'
                    : conditionsAccepted
                      ? 'border-[#00C2A8] bg-[#00C2A8]/10'
                      : 'border-slate-300 dark:border-slate-600 bg-slate-50 dark:bg-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-black text-[#071A3E] dark:text-white uppercase">
                    <ShieldCheck className="w-4 h-4 text-[#00C2A8]" />
                    CONDITIONS GÉNÉRALES NAYO PRO (FR / LN / EN)
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowConditionsModal(true)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#071A3E] text-white text-[11px] font-black hover:bg-[#0A2A5E]"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#00C2A8]" />
                    [ CONDITIONS GÉNÉRALES NAYO PRO ]
                  </button>
                </div>

                <p className="text-[11px] font-bold text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-950/40 border border-amber-300/70 rounded-xl p-2.5 leading-snug">
                  Le logo / la photo de profil est obligatoire selon votre type de compte. Seules les vraies photos prises avec un appareil photo sont acceptées. Les photos générées par IA sont interdites. Un compte sans logo / sans photo peut être suspendu.
                </p>

                <label className="flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={conditionsAccepted}
                    onChange={(e) => {
                      setConditionsAccepted(e.target.checked);
                      setFieldErrors((prev) => ({ ...prev, 'sub-conditions-checkbox': '' }));
                    }}
                    className="mt-0.5 w-5 h-5 accent-[#00C2A8] rounded cursor-pointer shrink-0"
                  />
                  <span className="text-xs font-extrabold text-[#071A3E] dark:text-white leading-snug">
                    {tx(
                      lang,
                      "J'AI LU ET J'ACCEPTE LES CONDITIONS GÉNÉRALES NAYO PRO",
                      'NATANGI MPE NANDIMI MIBEKO YA NAYO PRO',
                      'I HAVE READ AND ACCEPT THE NAYO PRO TERMS & CONDITIONS'
                    )}
                  </span>
                </label>
                <FieldErrorText message={fieldErrors['sub-conditions-checkbox']} />
              </div>

              {/* Bouton de soumission */}
              <button
                type="submit"
                disabled={submitting || isLocked('sub-submit')}
                className="w-full min-h-[52px] rounded-2xl bg-[#00C2A8] text-[#071A3E] text-sm font-black hover:bg-[#00d4b7] disabled:opacity-60 transition-all shadow-md inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Smartphone className="w-5 h-5" />
                <BusyLabel
                  busy={submitting || isLocked('sub-submit')}
                  label={`J'AI PAYÉ ${formatSpaced(expectedAmountCdf)} CDF - ENVOYER MA CAPTURE`}
                  loadingText={tx(lang, 'Vérification & Enregistrement en cours...', 'Ezali kotala mpe kobomba...', 'Verifying & Saving...')}
                />
              </button>
            </form>
          )}

          {/* Modale Conditions Générales NAYO PRO */}
          {showConditionsModal && (
            <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4 pt-safe pb-safe overscroll-contain">
              <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-700 max-w-2xl w-full max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[85vh] flex flex-col overflow-hidden shadow-2xl">
                <div className="bg-[#071A3E] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-2 shrink-0">
                  <div>
                    <h4 className="font-display font-black text-base">
                      {(CONDITIONS_ARTICLES[lang] || CONDITIONS_ARTICLES.fr).title}
                    </h4>
                    <p className="text-[11px] text-[#00C2A8] font-bold">
                      {(CONDITIONS_ARTICLES[lang] || CONDITIONS_ARTICLES.fr).subtitle}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {(['fr', 'ln', 'sw', 'en'] as AppLanguage[]).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setLang(code)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase ${
                          lang === code ? 'bg-[#00C2A8] text-[#071A3E]' : 'bg-white/15 text-white'
                        }`}
                      >
                        {code}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setShowConditionsModal(false)}
                      aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
                      className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white ml-1"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="p-5 overflow-y-auto overscroll-contain space-y-3 text-xs text-slate-700 dark:text-slate-300">
                  <p className="font-bold text-[#071A3E] dark:text-white">
                    {(CONDITIONS_ARTICLES[lang] || CONDITIONS_ARTICLES.fr).intro}
                  </p>
                  {(CONDITIONS_ARTICLES[lang] || CONDITIONS_ARTICLES.fr).articles.map((art) => (
                    <div key={art.num} className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      <p className="font-black text-[#071A3E] dark:text-white mb-1">{art.title}</p>
                      <p className="whitespace-pre-line leading-relaxed">{art.body}</p>
                    </div>
                  ))}
                  <p className="font-black text-emerald-700 dark:text-emerald-300">
                    {(CONDITIONS_ARTICLES[lang] || CONDITIONS_ARTICLES.fr).closing}
                  </p>
                </div>
                <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-700 flex flex-wrap justify-end gap-2 bg-slate-50 dark:bg-slate-800 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowConditionsModal(false)}
                    className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold text-slate-700 dark:text-slate-200"
                  >
                    Fermer
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConditionsAccepted(true);
                      setFieldErrors((prev) => ({ ...prev, 'sub-conditions-checkbox': '' }));
                      setShowConditionsModal(false);
                    }}
                    className="px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-black"
                  >
                    ✓ {tx(lang, "J'ACCEPTE LES CONDITIONS", 'NANDIMI MIBEKO', 'I ACCEPT THE TERMS')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Historique des captures soumises */}
          {existingPayments.length > 0 && (
            <div className="pt-6 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <h3 className="font-display font-extrabold text-xs text-[#071A3E] dark:text-white uppercase tracking-wider">
                {tx(lang, 'Mes 5 dernières captures soumises', 'Bafɔtɔ 5 ya suka etindami', 'My last 5 submitted screenshots')}
              </h3>
              <div className="space-y-2">
                {existingPayments.slice(0, 5).map((pay) => (
                  <div
                    key={pay.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-black text-[#071A3E] dark:text-white font-mono-num">
                        {formatSpaced(pay.amountCdf)} CDF · {pay.categoryLabel || `Catégorie ${pay.categoryCode || 'C'}`} · {pay.operator} · Réf: {pay.transactionRef}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Soumis le {formatDateTimeExactCongo(pay.createdAt, lang).full}
                      </p>
                      {pay.rejectionReason && (
                        <p className="text-red-600 font-bold mt-0.5">Motif refus : {pay.rejectionReason}</p>
                      )}
                    </div>
                    <span
                      className={`px-3 py-1 rounded-xl font-black text-xs ${
                        pay.status === 'Validé'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : pay.status === 'Rejeté'
                            ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                            : 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                      }`}
                    >
                      {pay.status}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* Support NAYOPRO */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3 text-xs">
        <span className="text-slate-600 dark:text-slate-300 flex items-start gap-1.5 font-medium">
          <Clock className="w-4 h-4 text-[#00C2A8] shrink-0 mt-0.5" />
          <span className="flex flex-col leading-snug">
            <span>Assistance &amp; Validation NAYOPRO — {BRAND_INFO.founder}</span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400">Fondateur &amp; CEO de NAYOpro</span>
          </span>
        </span>
        <div className="flex flex-wrap items-center gap-4 font-semibold text-[#071A3E] dark:text-white">
          <a href={`mailto:${BRAND_INFO.email}`} className="inline-flex items-center gap-1.5 hover:underline">
            <Mail className="w-4 h-4 text-[#00C2A8]" />
            {BRAND_INFO.email}
          </a>
          <a href={`tel:${BRAND_INFO.phoneRaw}`} className="inline-flex items-center gap-1.5 hover:underline">
            <Phone className="w-4 h-4 text-[#00C2A8]" />
            {BRAND_INFO.phoneDisplay}
          </a>
        </div>
      </div>
      {pawaPayConfirmOpen && pawaPayConfirmData && (
        <div className="fixed inset-0 z-[100] bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-[#071A3E] dark:border-[#00C2A8] max-w-md w-full p-6 space-y-4 shadow-2xl my-auto">
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display font-black text-lg text-[#071A3E] dark:text-white">
                Confirmer votre paiement
              </h3>
              <button
                type="button"
                onClick={() => setPawaPayConfirmOpen(false)}
                className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer"
                aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed">
              Vous allez payer{' '}
              <strong className="font-mono-num text-[#071A3E] dark:text-[#FFC107]">
                {formatSpaced(pawaPayConfirmData.amountCdf)} CDF
              </strong>{' '}
              depuis le numéro{' '}
              <strong className="font-mono-num text-[#071A3E] dark:text-[#00C2A8]">
                {pawaPayConfirmData.phone}
              </strong>{' '}
              au nom de{' '}
              <strong className="text-[#071A3E] dark:text-white">
                {pawaPayConfirmData.name}
              </strong>
              . Confirmer ?
            </p>
            <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl p-3">
              Vérifiez que c&apos;est bien <strong>VOTRE</strong> numéro Mobile Money qui recevra la demande de code PIN ({operator}).
            </p>
            <div className="flex flex-col-reverse sm:flex-row gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setPawaPayConfirmOpen(false)}
                className="flex-1 min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-600 font-bold text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
              >
                Modifier
              </button>
              <button
                type="button"
                disabled={pawaPayBusy}
                onClick={() => void executeConfirmedPawaPay()}
                className="flex-1 min-h-[46px] rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-black text-sm shadow-sm cursor-pointer disabled:opacity-60"
              >
                Confirmer et payer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
