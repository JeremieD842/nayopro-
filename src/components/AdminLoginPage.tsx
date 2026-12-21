import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  Phone,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import { fieldErrorClass, FieldErrorText, focusAndShakeField } from '../lib/formValidation.ts';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import type { UserAccount } from '../types.ts';

interface AdminLoginPageProps {
  onAuthenticated: (token: string, user: UserAccount) => void;
}

type TwoFaChannel = 'whatsapp' | 'email' | 'sms';
type ActiveTwoFaChannel = TwoFaChannel | 'screen';
type LoginMode = 'phone' | 'email';
type LoginStep = 'credentials' | 'twofa' | 'recovery' | 'forgot-start' | 'forgot-complete';

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({ onAuthenticated }) => {
  const [step, setStep] = useState<LoginStep>('credentials');
  const [loginMode, setLoginMode] = useState<LoginMode>('phone');
  const [phoneInput, setPhoneInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [selectedChannel, setSelectedChannel] = useState<TwoFaChannel>('whatsapp');
  const [activeTwoFaChannel, setActiveTwoFaChannel] = useState<ActiveTwoFaChannel>('whatsapp');
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  const [challengeId, setChallengeId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [bossScreenCode, setBossScreenCode] = useState<string | null>(null);
  const [twoFaNotice, setTwoFaNotice] = useState<string | null>(null);
  const [maskedTarget, setMaskedTarget] = useState<{ email?: string; phone?: string }>({});
  const [requesterLocationLabel, setRequesterLocationLabel] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number>(0);
  const [remainingSec, setRemainingSec] = useState<number>(0);

  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryAnswer, setRecoveryAnswer] = useState('');

  // J'ai oublié mon code (Boss seulement)
  const [recoveryInfo, setRecoveryInfo] = useState<{
    question: string;
    answerConfigured: boolean;
    emailMasked: string;
  } | null>(null);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotAnswer, setForgotAnswer] = useState('');
  const [forgotChallengeId, setForgotChallengeId] = useState('');
  const [forgotOtpCode, setForgotOtpCode] = useState('');
  const [forgotScreenCode, setForgotScreenCode] = useState<string | null>(null);
  const [forgotNewCode, setForgotNewCode] = useState('');
  const [forgotNewSecretAnswer, setForgotNewSecretAnswer] = useState('');
  const [showForgotNewCode, setShowForgotNewCode] = useState(false);
  const [forgotNotice, setForgotNotice] = useState<string | null>(null);
  const [forgotDeliveryStatus, setForgotDeliveryStatus] = useState<string | null>(null);

  const [adminBlockedState, setAdminBlockedState] = useState<{
    tier: '30m' | '24h';
    until: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { isLocked, runLocked } = useActionLock();

  useEffect(() => {
    let active = true;
    api
      .getAdminStatus()
      .then((status) => {
        if (!active) return;
        if (status.blockedTier && status.retryUntil && status.retryUntil > Date.now()) {
          setAdminBlockedState({ tier: status.blockedTier, until: status.retryUntil });
          setErrorMsg(
            status.blockedTier === '24h'
              ? "Accès bloqué pendant 24 heures suite à plusieurs tentatives échouées. Utilisez « J'ai oublié mon code » pour débloquer."
              : "Page bloquée pendant 30 minutes suite à plusieurs tentatives échouées. Utilisez « J'ai oublié mon code » si besoin."
          );
        } else {
          setAdminBlockedState(null);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if ((step !== 'twofa' && step !== 'forgot-complete') || !expiresAt) {
      setRemainingSec(0);
      return;
    }
    const update = () => {
      const diff = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    update();
    const id = window.setInterval(update, 1000);
    return () => window.clearInterval(id);
  }, [step, expiresAt]);

  const isCurrentlyBlocked = Boolean(adminBlockedState && adminBlockedState.until > Date.now());
  const formatMmSs = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const openForgotCodeFlow = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setForgotNotice(null);
    setForgotDeliveryStatus(null);
    setForgotAnswer('');
    setForgotOtpCode('');
    setForgotNewCode('');
    setForgotNewSecretAnswer('');
    if (emailInput.trim().includes('@') && !forgotEmail.trim()) {
      setForgotEmail(emailInput.trim());
    }
    setStep('forgot-start');
    try {
      const info = await api.adminGetRecoveryInfo();
      setRecoveryInfo(info);
    } catch {
      // keep fallback UI
    }
  };

  const handleSubmitCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (isCurrentlyBlocked) {
      setErrorMsg(
        adminBlockedState?.tier === '24h'
          ? "Accès bloqué pendant 24 heures. Cliquez sur « J'ai oublié mon code » ci-dessous pour débloquer par Email Boss."
          : "Page bloquée pendant 30 minutes. Cliquez sur « J'ai oublié mon code » ci-dessous si besoin."
      );
      return;
    }

    const activeIdentifier = loginMode === 'email' ? emailInput.trim() : phoneInput.trim();
    const nextErrs: Record<string, string> = {};
    let firstId = '';

    if (!activeIdentifier) {
      nextErrs.adminIdentifier =
        loginMode === 'email'
          ? 'Entrez votre adresse Email Boss.'
          : 'Entrez votre numéro de téléphone (243... ou +243...).';
      firstId = loginMode === 'email' ? 'admin-email-input' : 'admin-phone-input';
    }
    if (!adminPassword) {
      nextErrs.adminPassword = 'Entrez votre code / mot de passe.';
      if (!firstId) firstId = 'admin-password';
    }
    if (firstId) {
      setFieldErrors(nextErrs);
      setErrorMsg(Object.values(nextErrs)[0]);
      focusAndShakeField(firstId);
      return;
    }
    setFieldErrors({});

    await runLocked('founder-admin-login', async () => {
      setLoading(true);
      try {
        const res = await api.adminLogin({
          mode: loginMode,
          identifier: activeIdentifier,
          password: adminPassword,
          channel: selectedChannel,
        });
        if (res.requires2FA && res.challengeId) {
          const ch = res.channel || selectedChannel;
          setChallengeId(res.challengeId);
          setActiveTwoFaChannel(ch);
          if (ch !== 'screen') setSelectedChannel(ch);
          setExpiresAt(Date.now() + (res.expiresInSec || 600) * 1000);
          setMaskedTarget({ email: res.emailMasked, phone: res.phoneMasked });
          setRequesterLocationLabel(res.requesterLocation?.displayLabel || null);
          setBossScreenCode(res.bossScreenCode || null);
          setTwoFaNotice(res.notice || null);
          setOtpCode('');
          setAdminPassword('');
          setStep('twofa');
          setInfoMsg(
            ch === 'screen'
              ? res.notice ||
                  'Code NON envoyé, canal WhatsApp / Email / SMS non configuré. Voici ton code à l’écran pour entrer (valable 10 minutes), le temps de configurer la clé.'
              : res.notice ||
                  `Code pour TE CONNECTER envoyé via ${ch === 'email' ? 'Email' : ch === 'whatsapp' ? 'WhatsApp' : 'SMS'}. Valable 10 minutes.`
          );
        } else if (res.token && res.user?.role === 'ADMIN') {
          setAdminPassword('');
          setAdminBlockedState(null);
          onAuthenticated(res.token, res.user);
        } else {
          setErrorMsg('Code incorrect.');
        }
      } catch (err) {
        const typedErr = err as Error & {
          blockTier?: '30m' | '24h';
          lockedUntil?: number | null;
          bannedUntil?: number | null;
        };
        if (typedErr.blockTier === '24h') {
          setAdminBlockedState({
            tier: '24h',
            until: typedErr.bannedUntil || Date.now() + 24 * 60 * 60 * 1000,
          });
        } else if (typedErr.blockTier === '30m') {
          setAdminBlockedState({
            tier: '30m',
            until: typedErr.lockedUntil || Date.now() + 30 * 60 * 1000,
          });
        }
        setErrorMsg(typedErr.message || 'Code incorrect.');
      } finally {
        setLoading(false);
      }
    });
  };

  const handleVerify2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleaned = otpCode.replace(/\D/g, '').trim();
    if (cleaned.length !== 6) {
      setErrorMsg('Entrez le code à 6 chiffres.');
      return;
    }
    await runLocked('boss-2fa-verify', async () => {
      setLoading(true);
      try {
        const res = await api.adminVerify2FA(challengeId, cleaned);
        if (res.token && res.user?.role === 'ADMIN') {
          setOtpCode('');
          setChallengeId('');
          setPhoneInput('');
          setEmailInput('');
          onAuthenticated(res.token, res.user);
        } else {
          setErrorMsg('Vérification 2FA refusée.');
        }
      } catch (err) {
        setErrorMsg((err as Error).message || 'Code 2FA incorrect.');
      } finally {
        setLoading(false);
      }
    });
  };

  const handleResend2FA = async (channel: TwoFaChannel) => {
    if (!challengeId) return;
    setErrorMsg(null);
    setInfoMsg(null);
    await runLocked('boss-2fa-resend', async () => {
      setLoading(true);
      try {
        const res = await api.adminResend2FA(challengeId, channel);
        setActiveTwoFaChannel(res.channel);
        if (res.channel !== 'screen') setSelectedChannel(res.channel);
        setBossScreenCode(res.bossScreenCode || null);
        setExpiresAt(Date.now() + (res.expiresInSec || 600) * 1000);
        if (res.requesterLocation?.displayLabel) {
          setRequesterLocationLabel(res.requesterLocation.displayLabel);
        }
        setTwoFaNotice(res.notice || null);
        setOtpCode('');
        setInfoMsg(
          res.channel === 'screen'
            ? res.notice ||
                'Code NON envoyé, canal non configuré. Voici ton nouveau code à l’écran pour entrer (valable 10 minutes), le temps de configurer la clé.'
            : res.notice ||
                `Nouveau code pour TE CONNECTER envoyé via ${res.channel === 'email' ? 'Email' : res.channel === 'whatsapp' ? 'WhatsApp' : 'SMS'}. Valable 10 minutes.`
        );
      } catch (err) {
        setErrorMsg((err as Error).message || 'Impossible de renvoyer le code.');
      } finally {
        setLoading(false);
      }
    });
  };

  const handleRecover2FA = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (!recoveryEmail.trim() || !recoveryAnswer.trim()) {
      setErrorMsg('Entrez votre email Boss et votre réponse secrète.');
      return;
    }
    await runLocked('boss-2fa-recover', async () => {
      setLoading(true);
      try {
        const res = await api.adminRecover2FA(recoveryEmail.trim(), recoveryAnswer.trim());
        if (res.token && res.user?.role === 'ADMIN') {
          setRecoveryAnswer('');
          onAuthenticated(res.token, res.user);
        } else {
          setErrorMsg('Récupération refusée.');
        }
      } catch (err) {
        setErrorMsg((err as Error).message || 'Réponse secrète incorrecte.');
      } finally {
        setLoading(false);
      }
    });
  };

  const handleStartForgotCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    setForgotNotice(null);
    if (!forgotEmail.trim()) {
      setErrorMsg('Entrez votre adresse Email Boss (dimbelejeremie50@gmail.com).');
      return;
    }
    if (recoveryInfo?.answerConfigured && !forgotAnswer.trim()) {
      setErrorMsg('Entrez la réponse à votre question secrète.');
      return;
    }
    await runLocked('boss-forgot-start', async () => {
      setLoading(true);
      try {
        const res = await api.adminForgotCodeStart(forgotEmail.trim(), forgotAnswer.trim());
        setForgotChallengeId(res.challengeId);
        setMaskedTarget({ email: res.emailMasked });
        setRequesterLocationLabel(res.requesterLocation?.displayLabel || null);
        setExpiresAt(Date.now() + (res.expiresInSec || 600) * 1000);
        setForgotScreenCode(res.bossScreenCode || null);
        setForgotNotice(res.notice || null);
        setForgotDeliveryStatus(res.deliveryStatus || null);
        setStep('forgot-complete');
        setInfoMsg(
          res.bossScreenCode
            ? res.notice ||
                'Code NON envoyé, canal Email non configuré. Voici ton code à l’écran pour réinitialiser (valable 10 minutes), le temps de configurer la clé.'
            : res.deliveryStatus === 'sent'
              ? `Code pour RÉINITIALISER ton code Boss envoyé via ${(res.channel || 'email').toUpperCase()}. Valable 10 minutes.`
              : res.notice ||
                  'Code NON envoyé : canal Email / WhatsApp / SMS non configuré et aucune question secrète enregistrée.'
        );
      } catch (err) {
        setErrorMsg((err as Error).message || "Impossible d'envoyer le code par Email.");
      } finally {
        setLoading(false);
      }
    });
  };

  const handleCompleteForgotCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const cleanedOtp = forgotOtpCode.replace(/\D/g, '').trim();
    if (cleanedOtp.length !== 6) {
      setErrorMsg('Entrez le code à 6 chiffres reçu sur votre Email.');
      return;
    }
    if (forgotNewCode.trim().length < 4) {
      setErrorMsg('Le nouveau code doit contenir au moins 4 caractères (ou 4 chiffres).');
      return;
    }
    await runLocked('boss-forgot-complete', async () => {
      setLoading(true);
      try {
        const res = await api.adminForgotCodeComplete({
          challengeId: forgotChallengeId,
          code: cleanedOtp,
          newCode: forgotNewCode.trim(),
          ...(forgotNewSecretAnswer.trim().length >= 2
            ? { newSecretAnswer: forgotNewSecretAnswer.trim() }
            : {}),
        });
        if (res.token && res.user?.role === 'ADMIN') {
          setAdminBlockedState(null);
          onAuthenticated(res.token, res.user);
        } else {
          setErrorMsg('Réinitialisation refusée.');
        }
      } catch (err) {
        setErrorMsg((err as Error).message || 'Code 2FA incorrect ou expiré.');
      } finally {
        setLoading(false);
      }
    });
  };

  const waDigits = (BRAND_INFO.phoneRaw || '243821338794').replace(/[^\d]/g, '');

  return (
    <div
      data-testid="founder-admin-login-page"
      className="min-h-screen flex flex-col items-center justify-center px-4 py-8 bg-[#04112B]"
    >
      <div className="w-full max-w-lg space-y-5">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#0A2A5E] border border-[#00C2A8]/40 text-[#00C2A8] flex items-center justify-center shadow-lg">
            <Lock className="w-7 h-7" />
          </div>
          <p className="font-display font-black text-2xl tracking-tight text-white">
            NAYOPRO <span className="text-[#00C2A8]">ADMIN BOSS</span>
          </p>
          <p className="text-xs font-semibold text-slate-300">
            Accès Fondateur — Numéro ou Email + Code + 2FA
          </p>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-2xl space-y-5">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#00C2A8] shrink-0" />
            <h1 className="font-display font-extrabold text-lg sm:text-xl text-[#0A2A5E]">
              {step === 'credentials'
                ? 'Connexion Boss'
                : step === 'twofa'
                  ? 'Code pour TE CONNECTER'
                  : step === 'forgot-start' || step === 'forgot-complete'
                    ? 'Code pour RÉINITIALISER ton code Boss'
                    : 'Récupération Boss (téléphone perdu)'}
            </h1>
          </div>

          {step === 'credentials' && (
            <div
              role="tablist"
              aria-label="Méthode de connexion Boss"
              className="grid grid-cols-2 gap-2 p-1.5 rounded-2xl bg-slate-100 border border-slate-200"
            >
              <button
                type="button"
                role="tab"
                aria-selected={loginMode === 'phone'}
                data-testid="boss-login-tab-phone"
                onClick={() => {
                  setLoginMode('phone');
                  setErrorMsg(null);
                  setFieldErrors({});
                }}
                className={`min-h-[48px] rounded-xl text-sm font-black tracking-wide flex items-center justify-center gap-2 transition-all ${
                  loginMode === 'phone'
                    ? 'bg-[#0A2A5E] text-white shadow-md'
                    : 'text-slate-700 hover:bg-white/70'
                }`}
              >
                <Phone className="w-4 h-4 shrink-0" />
                NUMÉRO
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={loginMode === 'email'}
                data-testid="boss-login-tab-email"
                onClick={() => {
                  setLoginMode('email');
                  setErrorMsg(null);
                  setFieldErrors({});
                }}
                className={`min-h-[48px] rounded-xl text-sm font-black tracking-wide flex items-center justify-center gap-2 transition-all ${
                  loginMode === 'email'
                    ? 'bg-[#0A2A5E] text-white shadow-md'
                    : 'text-slate-700 hover:bg-white/70'
                }`}
              >
                <Mail className="w-4 h-4 shrink-0" />
                EMAIL
              </button>
            </div>
          )}

          {errorMsg && (
            <div role="alert" className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-bold">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm font-bold">
              {infoMsg}
            </div>
          )}

          {isCurrentlyBlocked && step === 'credentials' && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {adminBlockedState?.tier === '24h'
                  ? "IP bloquée pendant 24 heures suite à trop d'échecs. Cliquez sur « J'ai oublié mon code » ci-dessous pour débloquer par Email."
                  : "Page bloquée pendant 30 minutes suite à plusieurs échecs. Cliquez sur « J'ai oublié mon code » si besoin."}
              </span>
            </div>
          )}

          {step === 'credentials' && (
            <form noValidate onSubmit={handleSubmitCredentials} className="space-y-4">
              {loginMode === 'phone' ? (
                <div>
                  <label htmlFor="admin-phone-input" className="block text-sm font-bold text-slate-800 mb-1.5">
                    Numéro de téléphone du Boss
                  </label>
                  <input
                    id="admin-phone-input"
                    name="adminPhone"
                    type="tel"
                    inputMode="tel"
                    required
                    disabled={isCurrentlyBlocked}
                    value={phoneInput}
                    onChange={(e) => {
                      setPhoneInput(e.target.value);
                      if (fieldErrors.adminIdentifier) {
                        setFieldErrors((prev) => ({ ...prev, adminIdentifier: '' }));
                      }
                    }}
                    placeholder="243... ou +243... ou 08..."
                    autoComplete="tel"
                    className={fieldErrorClass(
                      Boolean(fieldErrors.adminIdentifier),
                      'w-full min-h-[54px] rounded-2xl border-2 border-slate-300 focus:border-[#0A2A5E] outline-none px-4 py-3.5 text-base font-mono-num font-semibold text-slate-900 bg-white disabled:bg-slate-100 disabled:text-slate-400'
                    )}
                  />
                  <FieldErrorText message={fieldErrors.adminIdentifier} />
                </div>
              ) : (
                <div>
                  <label htmlFor="admin-email-input" className="block text-sm font-bold text-slate-800 mb-1.5">
                    Adresse Email du Boss
                  </label>
                  <input
                    id="admin-email-input"
                    name="adminEmail"
                    type="email"
                    inputMode="email"
                    required
                    disabled={isCurrentlyBlocked}
                    value={emailInput}
                    onChange={(e) => {
                      setEmailInput(e.target.value);
                      if (fieldErrors.adminIdentifier) {
                        setFieldErrors((prev) => ({ ...prev, adminIdentifier: '' }));
                      }
                    }}
                    placeholder="dimbelejeremie50@gmail.com"
                    autoComplete="email"
                    className={fieldErrorClass(
                      Boolean(fieldErrors.adminIdentifier),
                      'w-full min-h-[54px] rounded-2xl border-2 border-slate-300 focus:border-[#0A2A5E] outline-none px-4 py-3.5 text-base font-semibold text-slate-900 bg-white disabled:bg-slate-100 disabled:text-slate-400'
                    )}
                  />
                  <FieldErrorText message={fieldErrors.adminIdentifier} />
                </div>
              )}

              <div>
                <label htmlFor="admin-password" className="block text-sm font-bold text-slate-800 mb-1.5">
                  Code / Mot de passe Boss
                </label>
                <div className="relative">
                  <input
                    id="admin-password"
                    name="adminPassword"
                    type={showAdminPassword ? 'text' : 'password'}
                    required
                    disabled={isCurrentlyBlocked}
                    value={adminPassword}
                    onChange={(e) => {
                      setAdminPassword(e.target.value);
                      if (fieldErrors.adminPassword) setFieldErrors((prev) => ({ ...prev, adminPassword: '' }));
                    }}
                    placeholder="Entrez votre code ou mot de passe"
                    autoComplete="current-password"
                    className={fieldErrorClass(
                      Boolean(fieldErrors.adminPassword),
                      'w-full min-h-[54px] rounded-2xl border-2 border-slate-300 focus:border-[#0A2A5E] outline-none pl-4 pr-12 py-3.5 text-base font-semibold text-slate-900 bg-white disabled:bg-slate-100 disabled:text-slate-400'
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPassword((v) => !v)}
                    aria-label={showAdminPassword ? 'Masquer le code' : 'Voir le code'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-[#0A2A5E]"
                  >
                    {showAdminPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                <FieldErrorText message={fieldErrors.adminPassword} />
              </div>

              <div>
                <p className="text-xs font-bold text-slate-600 mb-1.5">
                  Recevoir le 2ème code 2FA par (WhatsApp par défaut) :
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'whatsapp', label: 'WhatsApp', icon: <MessageCircle className="w-4 h-4" /> },
                      { id: 'email', label: 'Email', icon: <Mail className="w-4 h-4" /> },
                      { id: 'sms', label: 'SMS', icon: <Smartphone className="w-4 h-4" /> },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedChannel(opt.id)}
                      className={`min-h-[42px] flex items-center justify-center gap-1.5 px-2 rounded-xl text-xs font-bold border transition-colors ${
                        selectedChannel === opt.id
                          ? 'bg-[#0A2A5E] text-white border-[#0A2A5E]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {opt.icon}
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="submit"
                data-testid="boss-login-submit"
                disabled={loading || isLocked('founder-admin-login') || isCurrentlyBlocked}
                className="w-full min-h-[56px] rounded-2xl bg-[#0A2A5E] text-white text-base font-black tracking-wide hover:bg-[#0D3678] shadow-lg transition-colors disabled:opacity-60"
              >
                <BusyLabel
                  busy={loading || isLocked('founder-admin-login')}
                  label="SE CONNECTER"
                  loadingText="Vérification..."
                />
              </button>

              <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  data-testid="boss-forgot-code-btn"
                  onClick={() => void openForgotCodeFlow()}
                  className="text-xs font-extrabold text-[#0A2A5E] hover:underline flex items-center gap-1.5 py-1"
                >
                  <KeyRound className="w-4 h-4 text-[#00C2A8]" />
                  J&apos;ai oublié mon code
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setInfoMsg(null);
                    setStep('recovery');
                  }}
                  className="text-xs font-semibold text-slate-600 hover:text-[#0A2A5E] hover:underline py-1"
                >
                  Téléphone perdu ?
                </button>
              </div>

              <div className="pt-2 text-center">
                <a
                  href={`https://wa.me/${waDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <MessageCircle className="w-3 h-3" />
                  WhatsApp du fondateur
                </a>
              </div>
            </form>
          )}

          {step === 'twofa' && (
            <form onSubmit={handleVerify2FA} className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#071A3E] text-white text-xs space-y-1.5">
                <p className="font-extrabold text-sm text-[#00C2A8]">
                  {activeTwoFaChannel === 'screen'
                    ? 'Mode déblocage Boss — Code NON envoyé (affiché à l’écran)'
                    : 'Code pour TE CONNECTER (valable 10 minutes)'}
                </p>
                <p className="text-xs text-slate-200">
                  Canal actif :{' '}
                  <strong>
                    {activeTwoFaChannel === 'screen'
                      ? 'ÉCRAN BOSS (canaux externes non configurés)'
                      : activeTwoFaChannel.toUpperCase()}
                  </strong>{' '}
                  {activeTwoFaChannel === 'email' && maskedTarget.email
                    ? `(${maskedTarget.email})`
                    : (activeTwoFaChannel === 'whatsapp' || activeTwoFaChannel === 'sms') && maskedTarget.phone
                      ? `(${maskedTarget.phone})`
                      : ''}
                </p>
                {requesterLocationLabel && (
                  <p className="text-xs text-slate-300">
                    Origine : <strong className="text-white">{requesterLocationLabel}</strong>
                  </p>
                )}
                <p className="text-xs font-mono-num text-amber-300 font-bold">
                  Valable 10 minutes · Expire dans : {remainingSec > 0 ? formatMmSs(remainingSec) : 'Expiré — demandez un nouveau code'}
                </p>
              </div>

              {bossScreenCode && (
                <div
                  data-testid="boss-2fa-screen-code-box"
                  className="p-4 rounded-2xl bg-emerald-50 border-2 border-[#00C2A8] text-[#04112B] space-y-2"
                >
                  <p className="text-xs font-black uppercase tracking-wide text-emerald-900">
                    Code NON envoyé, canal non configuré — Code Boss à l&apos;écran (valable 10 minutes)
                  </p>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-3xl font-mono-num font-black tracking-[0.25em] text-[#0A2A5E]">
                      {bossScreenCode}
                    </span>
                    <button
                      type="button"
                      data-testid="boss-2fa-fill-code-btn"
                      onClick={() => setOtpCode(bossScreenCode)}
                      className="px-3.5 py-2.5 rounded-xl bg-[#0A2A5E] text-white text-xs font-black hover:bg-[#0D3678]"
                    >
                      Remplir ce code
                    </button>
                  </div>
                  <p className="text-[11px] text-emerald-800 font-semibold">
                    {twoFaNotice ||
                      "Code NON envoyé (WhatsApp, Email et SMS non configurés). Voici ton code à l'écran pour entrer, le temps de configurer la clé."}
                  </p>
                </div>
              )}

              {twoFaNotice && !bossScreenCode && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
                  {twoFaNotice}
                </div>
              )}

              <div>
                <label htmlFor="boss-2fa-code" className="block text-sm font-bold text-slate-800 mb-1.5">
                  Code à 6 chiffres *
                </label>
                <input
                  id="boss-2fa-code"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full min-h-[60px] rounded-2xl border-2 border-[#0A2A5E]/30 px-4 py-3 text-center text-2xl font-mono-num font-black tracking-[0.4em] text-[#0A2A5E] bg-white focus:border-[#00C2A8] outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading || isLocked('boss-2fa-verify') || otpCode.length !== 6}
                className="w-full min-h-[54px] rounded-2xl bg-[#00C2A8] text-[#04112B] text-base font-black hover:bg-[#00a993] transition-colors disabled:opacity-60"
              >
                <BusyLabel
                  busy={loading || isLocked('boss-2fa-verify')}
                  label="VALIDER ET ENTRER"
                  loadingText="Vérification du code..."
                />
              </button>

              <div className="space-y-2 pt-1">
                <p className="text-xs font-semibold text-slate-600 text-center">
                  Renvoyer ou changer de canal :
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(['whatsapp', 'email', 'sms'] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      disabled={loading || isLocked('boss-2fa-resend')}
                      onClick={() => void handleResend2FA(ch)}
                      className="min-h-[42px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-[#0A2A5E] flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      {ch === 'email' ? 'Email' : ch === 'whatsapp' ? 'WhatsApp' : 'SMS'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setErrorMsg(null);
                    setInfoMsg(null);
                    setStep('credentials');
                  }}
                  className="font-bold text-slate-600 hover:text-[#0A2A5E] flex items-center gap-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Retour
                </button>
                <button
                  type="button"
                  onClick={() => void openForgotCodeFlow()}
                  className="font-bold text-[#0A2A5E] hover:underline"
                >
                  J&apos;ai oublié mon code
                </button>
              </div>
            </form>
          )}

          {step === 'forgot-start' && (
            <form onSubmit={handleStartForgotCode} className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#071A3E] text-white text-xs space-y-1.5">
                <p className="font-extrabold text-sm text-[#00C2A8]">
                  RÉINITIALISER ton code Boss — Email + Question secrète + Code 2FA
                </p>
                <p className="text-slate-200 leading-relaxed">
                  Réservé uniquement au Boss ({recoveryInfo?.emailMasked || 'dim***@gmail.com'}). Un code pour RÉINITIALISER ton code Boss (6 chiffres, valable 10 minutes) sera envoyé sur votre Email.
                </p>
              </div>

              <div>
                <label htmlFor="boss-forgot-email" className="block text-sm font-bold text-slate-800 mb-1.5">
                  Email du Boss *
                </label>
                <input
                  id="boss-forgot-email"
                  type="email"
                  required
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  placeholder="dimbelejeremie50@gmail.com"
                  className="w-full min-h-[54px] rounded-2xl border-2 border-slate-300 focus:border-[#0A2A5E] outline-none px-4 py-3.5 text-base font-semibold text-slate-900 bg-white"
                />
              </div>

              {recoveryInfo?.answerConfigured && (
                <div>
                  <label htmlFor="boss-forgot-answer" className="block text-sm font-bold text-slate-800 mb-1.5">
                    Question secrète : {recoveryInfo.question} *
                  </label>
                  <input
                    id="boss-forgot-answer"
                    type="password"
                    required
                    value={forgotAnswer}
                    onChange={(e) => setForgotAnswer(e.target.value)}
                    placeholder="Votre réponse secrète"
                    className="w-full min-h-[54px] rounded-2xl border-2 border-slate-300 focus:border-[#0A2A5E] outline-none px-4 py-3.5 text-base font-semibold text-slate-900 bg-white"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading || isLocked('boss-forgot-start')}
                className="w-full min-h-[54px] rounded-2xl bg-[#0A2A5E] text-white text-base font-black hover:bg-[#0D3678] disabled:opacity-60"
              >
                <BusyLabel
                  busy={loading || isLocked('boss-forgot-start')}
                  label="ENVOYER LE CODE SUR MON EMAIL"
                  loadingText="Envoi du code Email..."
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setInfoMsg(null);
                  setStep('credentials');
                }}
                className="w-full text-center text-xs font-bold text-slate-600 hover:text-[#0A2A5E] flex items-center justify-center gap-1 py-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Retour à la connexion
              </button>
            </form>
          )}

          {step === 'forgot-complete' && (
            <form onSubmit={handleCompleteForgotCode} className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#071A3E] text-white text-xs space-y-1">
                <p className="font-extrabold text-sm text-[#00C2A8] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" />
                  {forgotScreenCode
                    ? 'Mode déblocage Boss — Code NON envoyé (affiché à l’écran)'
                    : forgotDeliveryStatus === 'sent'
                      ? `Code pour RÉINITIALISER ton code Boss envoyé sur ${maskedTarget.email || 'dimbelejeremie50@gmail.com'}`
                      : 'Code NON envoyé : canal Email non configuré'}
                </p>
                {requesterLocationLabel && (
                  <p className="text-xs text-slate-300">
                    Origine : <strong className="text-white">{requesterLocationLabel}</strong>
                  </p>
                )}
                <p className="font-mono-num text-amber-300 font-bold">
                  Valable 10 minutes · Expire dans : {remainingSec > 0 ? formatMmSs(remainingSec) : 'Expiré — recommencez'}
                </p>
              </div>

              {forgotScreenCode && (
                <div className="p-4 rounded-2xl bg-emerald-50 border-2 border-[#00C2A8] text-[#04112B] space-y-2">
                  <p className="text-xs font-black uppercase text-emerald-900">
                    Code NON envoyé, canal Email non configuré — Code à l&apos;écran (valable 10 minutes)
                  </p>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-2xl font-mono-num font-black tracking-[0.25em] text-[#0A2A5E]">
                      {forgotScreenCode}
                    </span>
                    <button
                      type="button"
                      onClick={() => setForgotOtpCode(forgotScreenCode)}
                      className="px-3 py-2 rounded-xl bg-[#0A2A5E] text-white text-xs font-black"
                    >
                      Remplir ce code
                    </button>
                  </div>
                </div>
              )}

              {forgotNotice && !forgotScreenCode && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold">
                  {forgotNotice}
                </div>
              )}

              <div>
                <label htmlFor="boss-forgot-otp" className="block text-sm font-bold text-slate-800 mb-1.5">
                  Code à 6 chiffres reçu par Email *
                </label>
                <input
                  id="boss-forgot-otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  autoFocus
                  value={forgotOtpCode}
                  onChange={(e) => setForgotOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  className="w-full min-h-[58px] rounded-2xl border-2 border-[#0A2A5E]/30 px-4 py-3 text-center text-2xl font-mono-num font-black tracking-[0.4em] text-[#0A2A5E] bg-white focus:border-[#00C2A8] outline-none"
                />
              </div>

              <div>
                <label htmlFor="boss-forgot-new-code" className="block text-sm font-bold text-slate-800 mb-1.5">
                  Nouveau code Boss (min. 4 caractères ou 4 chiffres) *
                </label>
                <div className="relative">
                  <input
                    id="boss-forgot-new-code"
                    type={showForgotNewCode ? 'text' : 'password'}
                    required
                    value={forgotNewCode}
                    onChange={(e) => setForgotNewCode(e.target.value)}
                    placeholder="Choisissez votre nouveau code"
                    className="w-full min-h-[54px] rounded-2xl border-2 border-slate-300 focus:border-[#0A2A5E] outline-none pl-4 pr-12 py-3.5 text-base font-semibold text-slate-900 bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowForgotNewCode((v) => !v)}
                    aria-label={showForgotNewCode ? 'Masquer le nouveau code' : 'Voir le nouveau code'}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-[#0A2A5E]"
                  >
                    {showForgotNewCode ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
              </div>

              {!recoveryInfo?.answerConfigured && (
                <div>
                  <label htmlFor="boss-forgot-set-answer" className="block text-xs font-bold text-slate-700 mb-1">
                    Réponse secrète personnelle à enregistrer (optionnel)
                  </label>
                  <input
                    id="boss-forgot-set-answer"
                    type="text"
                    value={forgotNewSecretAnswer}
                    onChange={(e) => setForgotNewSecretAnswer(e.target.value)}
                    placeholder={recoveryInfo?.question || 'Ex : NAYOPRO'}
                    className="w-full min-h-[48px] rounded-xl border border-slate-300 px-4 py-2.5 text-sm text-slate-900 bg-white"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={loading || isLocked('boss-forgot-complete') || forgotOtpCode.length !== 6}
                className="w-full min-h-[54px] rounded-2xl bg-[#00C2A8] text-[#04112B] text-base font-black hover:bg-[#00a993] disabled:opacity-60"
              >
                <BusyLabel
                  busy={loading || isLocked('boss-forgot-complete')}
                  label="CHANGER MON CODE ET ENTRER"
                  loadingText="Mise à jour..."
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setInfoMsg(null);
                  setStep('forgot-start');
                }}
                className="w-full text-center text-xs font-bold text-slate-600 hover:text-[#0A2A5E] flex items-center justify-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Retour
              </button>
            </form>
          )}

          {step === 'recovery' && (
            <form onSubmit={handleRecover2FA} className="space-y-4">
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-1">
                <p className="font-extrabold text-sm">Récupération sécurisée (téléphone perdu)</p>
                <p>
                  Fonctionne uniquement avec l’email officiel du Boss (dimbelejeremie50@gmail.com) et votre réponse secrète personnelle.
                </p>
              </div>

              <div>
                <label htmlFor="boss-recovery-email" className="block text-sm font-bold text-slate-800 mb-1.5">
                  Email du Boss *
                </label>
                <input
                  id="boss-recovery-email"
                  type="email"
                  required
                  value={recoveryEmail}
                  onChange={(e) => setRecoveryEmail(e.target.value)}
                  placeholder="dimbelejeremie50@gmail.com"
                  className="w-full min-h-[54px] rounded-2xl border-2 border-slate-300 focus:border-[#0A2A5E] outline-none px-4 py-3.5 text-base font-semibold text-slate-900 bg-white"
                />
              </div>

              <div>
                <label htmlFor="boss-recovery-answer" className="block text-sm font-bold text-slate-800 mb-1.5">
                  Réponse à votre question secrète *
                </label>
                <input
                  id="boss-recovery-answer"
                  type="password"
                  required
                  value={recoveryAnswer}
                  onChange={(e) => setRecoveryAnswer(e.target.value)}
                  placeholder="Votre réponse secrète"
                  className="w-full min-h-[54px] rounded-2xl border-2 border-slate-300 focus:border-[#0A2A5E] outline-none px-4 py-3.5 text-base font-semibold text-slate-900 bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={loading || isLocked('boss-2fa-recover')}
                className="w-full min-h-[54px] rounded-2xl bg-[#0A2A5E] text-white text-base font-black hover:bg-[#0D3678] disabled:opacity-60"
              >
                <BusyLabel
                  busy={loading || isLocked('boss-2fa-recover')}
                  label="RÉCUPÉRER MON ACCÈS BOSS"
                  loadingText="Vérification..."
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setInfoMsg(null);
                  setStep('credentials');
                }}
                className="w-full text-center text-xs font-bold text-slate-600 hover:text-[#0A2A5E] flex items-center justify-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Retour à la connexion
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
