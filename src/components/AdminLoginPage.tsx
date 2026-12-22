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
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { fieldErrorClass, FieldErrorText, focusAndShakeField } from '../lib/formValidation.ts';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import type { UserAccount } from '../types.ts';

interface AdminLoginPageProps {
  onAuthenticated: (token: string, user: UserAccount) => void;
}

type LoginStep = 'credentials' | 'twofa' | 'recovery' | 'forgot-start' | 'forgot-complete' | 'emergency-email-setup';

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({ onAuthenticated }) => {
  const [step, setStep] = useState<LoginStep>('credentials');
  const [emailInput, setEmailInput] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  // Configuration d'urgence de la clé email Resend (Base de données)
  const [emergencyBossPassword, setEmergencyBossPassword] = useState('');
  const [emergencyBossEmail, setEmergencyBossEmail] = useState('dimbelejeremie50@gmail.com');
  const [emergencyUnlockToken, setEmergencyUnlockToken] = useState<string | null>(null);
  const [emergencyResendApiKey, setEmergencyResendApiKey] = useState('');
  const [emergencyResendFromEmail, setEmergencyResendFromEmail] = useState('contact@nayopro.pro');
  const [unlockingEmergency, setUnlockingEmergency] = useState(false);
  const [savingEmergency, setSavingEmergency] = useState(false);
  const [canConfigureEmailKey, setCanConfigureEmailKey] = useState(false);

  const [challengeId, setChallengeId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [twoFaNotice, setTwoFaNotice] = useState<string | null>(null);
  const [maskedEmailTarget, setMaskedEmailTarget] = useState<string | undefined>(undefined);
  const [requesterLocationLabel, setRequesterLocationLabel] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<number>(0);
  const [remainingSec, setRemainingSec] = useState<number>(0);

  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryAnswer, setRecoveryAnswer] = useState('');
  const [loadingRecoveryInfo, setLoadingRecoveryInfo] = useState(false);
  const [showSetRecoveryForm, setShowSetRecoveryForm] = useState(false);
  const [newRecoveryQuestion, setNewRecoveryQuestion] = useState('');
  const [newRecoveryAnswer, setNewRecoveryAnswer] = useState('');
  const [newRecoveryBossPassword, setNewRecoveryBossPassword] = useState('');
  const [savingNewRecovery, setSavingNewRecovery] = useState(false);

  // J'ai oublié mon code (Boss seulement — Email uniquement, jamais de code affiché à l'écran)
  const [recoveryInfo, setRecoveryInfo] = useState<{
    question: string;
    answerConfigured: boolean;
    emailMasked: string;
  } | null>(null);
  const [forgotEmail, setForgotEmail] = useState('');
  const [forgotAnswer, setForgotAnswer] = useState('');
  const [forgotChallengeId, setForgotChallengeId] = useState('');
  const [forgotOtpCode, setForgotOtpCode] = useState('');
  const [forgotNewCode, setForgotNewCode] = useState('');
  const [forgotNewSecretAnswer, setForgotNewSecretAnswer] = useState('');
  const [showForgotNewCode, setShowForgotNewCode] = useState(false);
  const [forgotNotice, setForgotNotice] = useState<string | null>(null);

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
              ? "Accès bloqué pendant 24 heures suite à plusieurs tentatives échouées. Utilisez « J'ai oublié mon code » pour débloquer par Email."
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

  const openRecoveryFlow = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setRecoveryAnswer('');
    setShowSetRecoveryForm(false);
    if (emailInput.trim().includes('@') && !recoveryEmail.trim()) {
      setRecoveryEmail(emailInput.trim());
    }
    setStep('recovery');
    setLoadingRecoveryInfo(true);
    try {
      const info = await api.adminGetRecoveryInfo();
      setRecoveryInfo(info);
    } catch (err) {
      setErrorMsg((err as Error).message || 'Impossible de charger votre question secrète.');
    } finally {
      setLoadingRecoveryInfo(false);
    }
  };

  const handleSetupRecoveryQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const targetEmail = (recoveryEmail || emailInput).trim();
    if (!targetEmail || !targetEmail.includes('@')) {
      setErrorMsg('Entrez votre adresse Email Boss (dimbelejeremie50@gmail.com).');
      return;
    }
    if (!newRecoveryBossPassword.trim()) {
      setErrorMsg('Entrez votre code ou mot de passe Boss pour valider.');
      return;
    }
    if (newRecoveryQuestion.trim().length < 5) {
      setErrorMsg('La question secrète doit contenir au moins 5 caractères.');
      return;
    }
    if (newRecoveryAnswer.trim().length < 3) {
      setErrorMsg('La réponse secrète doit contenir au moins 3 caractères.');
      return;
    }
    setSavingNewRecovery(true);
    try {
      const res = await api.adminSetupRecoveryQuestion({
        email: targetEmail,
        password: newRecoveryBossPassword,
        question: newRecoveryQuestion.trim(),
        answer: newRecoveryAnswer.trim(),
      });
      setRecoveryInfo({
        question: res.question,
        answerConfigured: true,
        emailMasked: res.emailMasked,
      });
      setShowSetRecoveryForm(false);
      setNewRecoveryBossPassword('');
      setNewRecoveryQuestion('');
      setNewRecoveryAnswer('');
      setInfoMsg(res.message || 'Question secrète enregistrée. Vous pouvez maintenant y répondre.');
    } catch (err) {
      setErrorMsg((err as Error).message || 'Impossible d’enregistrer la question secrète.');
    } finally {
      setSavingNewRecovery(false);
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

    const activeEmail = emailInput.trim();
    const nextErrs: Record<string, string> = {};
    let firstId = '';

    if (!activeEmail || !activeEmail.includes('@')) {
      nextErrs.adminIdentifier = 'Entrez votre adresse Email Boss (ex : dimbelejeremie50@gmail.com).';
      firstId = 'admin-email-input';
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
          mode: 'email',
          identifier: activeEmail,
          password: adminPassword,
          channel: 'email',
        });
        if (res.requires2FA && res.challengeId) {
          setChallengeId(res.challengeId);
          setExpiresAt(Date.now() + (res.expiresInSec || 600) * 1000);
          setMaskedEmailTarget(res.emailMasked);
          setRequesterLocationLabel(res.requesterLocation?.displayLabel || null);
          setTwoFaNotice(
            res.notice ||
              'Code envoyé par Email à dimbelejeremie50@gmail.com, valable 10 minutes. Va ouvrir ton Email pour voir le code.'
          );
          setOtpCode('');
          setAdminPassword('');
          setStep('twofa');
          setInfoMsg(
            res.notice ||
              'Code envoyé par Email à dimbelejeremie50@gmail.com, valable 10 minutes. Va ouvrir ton Email pour voir le code.'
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
          canConfigureKey?: boolean;
          emailConfigured?: boolean;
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
        const msg = typedErr.message || 'Code incorrect.';
        if (
          typedErr.canConfigureKey ||
          typedErr.emailConfigured === false ||
          msg.toLowerCase().includes('email non configur')
        ) {
          setCanConfigureEmailKey(true);
        }
        setErrorMsg(msg);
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

  const handleResend2FA = async () => {
    if (!challengeId) return;
    setErrorMsg(null);
    setInfoMsg(null);
    await runLocked('boss-2fa-resend', async () => {
      setLoading(true);
      try {
        const res = await api.adminResend2FA(challengeId, 'email');
        setExpiresAt(Date.now() + (res.expiresInSec || 600) * 1000);
        if (res.requesterLocation?.displayLabel) {
          setRequesterLocationLabel(res.requesterLocation.displayLabel);
        }
        setTwoFaNotice(
          res.notice ||
            'Nouveau code envoyé par Email à dimbelejeremie50@gmail.com, valable 10 minutes. Va ouvrir ton Email pour voir le code.'
        );
        setOtpCode('');
        setInfoMsg(
          res.notice ||
            'Nouveau code envoyé par Email à dimbelejeremie50@gmail.com, valable 10 minutes. Va ouvrir ton Email pour voir le code.'
        );
      } catch (err) {
        const msg =
          (err as Error).message ||
          'Email non configuré. Va dans Réglages Boss > Email, entre ta clé Resend une fois.';
        if (msg.toLowerCase().includes('email non configur')) {
          setCanConfigureEmailKey(true);
        }
        setErrorMsg(msg);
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
        setMaskedEmailTarget(res.emailMasked);
        setRequesterLocationLabel(res.requesterLocation?.displayLabel || null);
        setExpiresAt(Date.now() + (res.expiresInSec || 600) * 1000);
        setForgotNotice(
          res.notice ||
            'Code pour RÉINITIALISER ton code Boss envoyé par Email à dimbelejeremie50@gmail.com, valable 10 minutes. Va ouvrir ton Email pour voir le code.'
        );
        setStep('forgot-complete');
        setInfoMsg(
          res.notice ||
            'Code pour RÉINITIALISER ton code Boss envoyé par Email à dimbelejeremie50@gmail.com, valable 10 minutes. Va ouvrir ton Email pour voir le code.'
        );
      } catch (err) {
        const msg =
          (err as Error).message ||
          'Email non configuré. Va dans Réglages Boss > Email, entre ta clé Resend une fois.';
        if (msg.toLowerCase().includes('email non configur')) {
          setCanConfigureEmailKey(true);
        }
        setErrorMsg(msg);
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

  const handleUnlockEmergencyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    const targetEmail = (emergencyBossEmail || emailInput).trim();
    const pass = emergencyBossPassword.trim() || adminPassword.trim();
    if (!targetEmail || !targetEmail.includes('@')) {
      setErrorMsg('Entrez votre adresse Email Boss (dimbelejeremie50@gmail.com).');
      return;
    }
    if (!pass) {
      setErrorMsg('Entrez votre code ou mot de passe Boss pour débloquer la configuration.');
      return;
    }
    setUnlockingEmergency(true);
    try {
      const res = await api.adminEmailSetupUnlock({
        email: targetEmail,
        password: pass,
      });
      setEmergencyUnlockToken(res.unlockToken);
      setInfoMsg(res.message || 'Authentification Boss réussie. Saisissez votre clé API Resend.');
    } catch (err) {
      setErrorMsg((err as Error).message || 'Code Boss incorrect.');
    } finally {
      setUnlockingEmergency(false);
    }
  };

  const handleSaveEmergencyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);
    if (!emergencyUnlockToken) {
      setErrorMsg('Veuillez d’abord débloquer la configuration avec votre code Boss.');
      return;
    }
    if (!emergencyResendApiKey.trim() || emergencyResendApiKey.trim().length < 10) {
      setErrorMsg('Entrez une clé API Resend valide (au moins 10 caractères, ex: re_123456789...).');
      return;
    }
    setSavingEmergency(true);
    try {
      const res = await api.adminEmailSetupSave({
        unlockToken: emergencyUnlockToken,
        resendApiKey: emergencyResendApiKey.trim(),
        resendFromEmail: emergencyResendFromEmail.trim() || 'contact@nayopro.pro',
      });
      setInfoMsg(
        res.message ||
          'Clé Resend enregistrée dans la base de données avec succès ! Vous pouvez maintenant vous connecter.'
      );
      setEmergencyUnlockToken(null);
      setEmergencyResendApiKey('');
      setEmergencyBossPassword('');
      setCanConfigureEmailKey(false);
      setStep('credentials');
    } catch (err) {
      setErrorMsg((err as Error).message || 'Erreur lors de l’enregistrement de la clé.');
    } finally {
      setSavingEmergency(false);
    }
  };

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
            Sécurité Max — Email uniquement + Code + 2FA Email (10 min)
          </p>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-8 shadow-2xl space-y-5">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-[#00C2A8] shrink-0" />
            <h1 className="font-display font-extrabold text-lg sm:text-xl text-[#0A2A5E]">
              {step === 'credentials'
                ? 'Connexion Boss (Email uniquement)'
                : step === 'twofa'
                  ? 'CODE POUR TE CONNECTER'
                  : step === 'forgot-start' || step === 'forgot-complete'
                    ? 'CODE POUR RÉINITIALISER TON CODE BOSS'
                    : step === 'emergency-email-setup'
                      ? 'RÉGLAGES EMAIL BOSS (BASE DE DONNÉES)'
                      : 'Accès secours Boss (Question secrète)'}
            </h1>
          </div>

          {errorMsg && (
            <div role="alert" className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-sm font-bold space-y-2.5">
              <p>{errorMsg}</p>
              {(canConfigureEmailKey || errorMsg.toLowerCase().includes('email non configur')) &&
                step !== 'emergency-email-setup' && (
                  <button
                    type="button"
                    onClick={() => {
                      setEmergencyBossEmail(emailInput.trim() || 'dimbelejeremie50@gmail.com');
                      setEmergencyBossPassword(adminPassword);
                      setErrorMsg(null);
                      setInfoMsg(null);
                      setStep('emergency-email-setup');
                    }}
                    className="w-full py-2.5 px-3 rounded-xl bg-[#0A2A5E] hover:bg-[#0D3678] text-white text-xs font-black transition-colors"
                  >
                    Configurer la clé Email maintenant
                  </button>
                )}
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
              <div>
                <label htmlFor="admin-email-input" className="block text-sm font-bold text-slate-800 mb-1.5">
                  Adresse Email du Boss *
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

              <div>
                <label htmlFor="admin-password" className="block text-sm font-bold text-slate-800 mb-1.5">
                  Code / Mot de passe Boss *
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

              <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-bold text-[#0A2A5E]">
                <Mail className="w-4 h-4 text-[#00C2A8] shrink-0" />
                <span>Code 2FA à 6 chiffres envoyé uniquement dans votre Email (jamais affiché à l&apos;écran).</span>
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
                  onClick={() => void openRecoveryFlow()}
                  className="text-xs font-semibold text-slate-600 hover:text-[#0A2A5E] hover:underline py-1"
                >
                  Accès secours (question secrète)
                </button>
              </div>
            </form>
          )}

          {step === 'twofa' && (
            <form onSubmit={handleVerify2FA} className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#071A3E] text-white text-xs space-y-1.5">
                <p className="font-extrabold text-sm text-[#00C2A8]">
                  Code envoyé par Email à dimbelejeremie50@gmail.com
                </p>
                <p className="text-xs text-slate-200 leading-relaxed">
                  Canal unique : <strong>EMAIL</strong> {maskedEmailTarget ? `(${maskedEmailTarget})` : ''}. Valable 10 minutes. Va ouvrir ton Email pour voir le code.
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

              {twoFaNotice && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
                  {twoFaNotice}
                </div>
              )}

              <div>
                <label htmlFor="boss-2fa-code" className="block text-sm font-bold text-slate-800 mb-1.5">
                  Code à 6 chiffres reçu par Email *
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

              <button
                type="button"
                disabled={loading || isLocked('boss-2fa-resend')}
                onClick={() => void handleResend2FA()}
                className="w-full min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-[#0A2A5E] flex items-center justify-center gap-1.5 disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Renvoyer le code par Email
              </button>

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
                  Réservé uniquement au Boss ({recoveryInfo?.emailMasked || 'dim***@gmail.com'}). Un code pour RÉINITIALISER ton code Boss (6 chiffres, valable 10 minutes) sera envoyé uniquement sur votre Email.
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
                  Code pour RÉINITIALISER ton code Boss envoyé par Email ({maskedEmailTarget || 'dimbelejeremie50@gmail.com'})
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

              {forgotNotice && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">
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
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-1">
                <p className="font-extrabold text-sm">Récupération sécurisée par Email Boss</p>
                <p>
                  Fonctionne uniquement avec l’email officiel du Boss (dimbelejeremie50@gmail.com) et votre réponse secrète personnelle.
                </p>
              </div>

              {loadingRecoveryInfo ? (
                <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-center text-sm font-bold text-slate-600">
                  Chargement de votre question secrète...
                </div>
              ) : recoveryInfo?.answerConfigured && recoveryInfo?.question?.trim() ? (
                <form onSubmit={handleRecover2FA} className="space-y-4">
                  <div
                    data-testid="boss-recovery-question-box"
                    className="p-4 sm:p-5 rounded-2xl bg-[#071A3E] text-white border-2 border-[#00C2A8] space-y-1.5 shadow-md"
                  >
                    <p className="text-[11px] font-black uppercase tracking-wider text-[#00C2A8]">
                      Question secrète enregistrée
                    </p>
                    <p className="text-lg sm:text-xl font-black leading-snug text-white">
                      Question : {recoveryInfo.question}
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
                      Ta réponse *
                    </label>
                    <input
                      id="boss-recovery-answer"
                      type="password"
                      required
                      value={recoveryAnswer}
                      onChange={(e) => setRecoveryAnswer(e.target.value)}
                      placeholder="Entrez ta réponse à la question ci-dessus"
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
                </form>
              ) : !showSetRecoveryForm ? (
                <div className="p-5 rounded-2xl bg-slate-50 border-2 border-dashed border-slate-300 text-center space-y-3">
                  <p className="text-sm font-bold text-slate-800">
                    Aucune question secrète n&apos;est encore enregistrée pour ce compte Boss.
                  </p>
                  <button
                    type="button"
                    data-testid="boss-define-recovery-question-btn"
                    onClick={() => {
                      setErrorMsg(null);
                      setInfoMsg(null);
                      setNewRecoveryQuestion(recoveryInfo?.question || '');
                      setShowSetRecoveryForm(true);
                    }}
                    className="w-full min-h-[52px] rounded-2xl bg-[#00C2A8] text-[#04112B] text-sm font-black hover:bg-[#00a993] transition-colors"
                  >
                    Définir ma question secrète
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSetupRecoveryQuestion} className="space-y-4">
                  <div>
                    <label htmlFor="new-recovery-email" className="block text-sm font-bold text-slate-800 mb-1.5">
                      Email du Boss *
                    </label>
                    <input
                      id="new-recovery-email"
                      type="email"
                      required
                      value={recoveryEmail}
                      onChange={(e) => setRecoveryEmail(e.target.value)}
                      placeholder="dimbelejeremie50@gmail.com"
                      className="w-full min-h-[50px] rounded-2xl border-2 border-slate-300 focus:border-[#0A2A5E] outline-none px-4 py-3 text-sm font-semibold text-slate-900 bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="new-recovery-boss-pass" className="block text-sm font-bold text-slate-800 mb-1.5">
                      Code / Mot de passe Boss *
                    </label>
                    <input
                      id="new-recovery-boss-pass"
                      type="password"
                      required
                      value={newRecoveryBossPassword}
                      onChange={(e) => setNewRecoveryBossPassword(e.target.value)}
                      placeholder="Votre code ou mot de passe Boss"
                      className="w-full min-h-[50px] rounded-2xl border-2 border-slate-300 focus:border-[#0A2A5E] outline-none px-4 py-3 text-sm font-semibold text-slate-900 bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="new-recovery-question" className="block text-sm font-bold text-slate-800 mb-1.5">
                      Votre nouvelle question secrète *
                    </label>
                    <input
                      id="new-recovery-question"
                      type="text"
                      required
                      value={newRecoveryQuestion}
                      onChange={(e) => setNewRecoveryQuestion(e.target.value)}
                      placeholder="Ex : Quel est le nom de votre plateforme mondiale ?"
                      className="w-full min-h-[50px] rounded-2xl border-2 border-slate-300 focus:border-[#0A2A5E] outline-none px-4 py-3 text-sm font-semibold text-slate-900 bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="new-recovery-answer" className="block text-sm font-bold text-slate-800 mb-1.5">
                      Votre réponse secrète *
                    </label>
                    <input
                      id="new-recovery-answer"
                      type="password"
                      required
                      value={newRecoveryAnswer}
                      onChange={(e) => setNewRecoveryAnswer(e.target.value)}
                      placeholder="Votre réponse (minimum 3 caractères)"
                      className="w-full min-h-[50px] rounded-2xl border-2 border-slate-300 focus:border-[#0A2A5E] outline-none px-4 py-3 text-sm font-semibold text-slate-900 bg-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingNewRecovery}
                    className="w-full min-h-[52px] rounded-2xl bg-[#00C2A8] text-[#04112B] text-sm font-black hover:bg-[#00a993] disabled:opacity-60"
                  >
                    {savingNewRecovery ? 'Enregistrement...' : 'ENREGISTRER MA QUESTION SECRÈTE'}
                  </button>
                </form>
              )}

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setInfoMsg(null);
                  setShowSetRecoveryForm(false);
                  setStep('credentials');
                }}
                className="w-full text-center text-xs font-bold text-slate-600 hover:text-[#0A2A5E] flex items-center justify-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Retour à la connexion
              </button>
            </div>
          )}

          {step === 'emergency-email-setup' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold leading-relaxed">
                Enregistrez votre clé <strong>RESEND_API_KEY</strong> une seule fois directement dans la base de données sécurisée (chiffrée AES-256). Elle restera active sur Développement et sur Publié sans repasser par les Secrets Publish.
              </div>

              {!emergencyUnlockToken ? (
                <form onSubmit={handleUnlockEmergencyEmail} className="space-y-4">
                  <div>
                    <label htmlFor="emergency-boss-email" className="block text-sm font-bold text-slate-800 mb-1.5">
                      Email du Boss *
                    </label>
                    <input
                      id="emergency-boss-email"
                      type="email"
                      required
                      value={emergencyBossEmail}
                      onChange={(e) => setEmergencyBossEmail(e.target.value)}
                      placeholder="dimbelejeremie50@gmail.com"
                      className="w-full min-h-[50px] rounded-2xl border-2 border-slate-300 focus:border-[#0A2A5E] outline-none px-4 py-3 text-sm font-semibold text-slate-900 bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="emergency-boss-pass" className="block text-sm font-bold text-slate-800 mb-1.5">
                      Code / Mot de passe Boss *
                    </label>
                    <input
                      id="emergency-boss-pass"
                      type="password"
                      required
                      value={emergencyBossPassword}
                      onChange={(e) => setEmergencyBossPassword(e.target.value)}
                      placeholder="Votre code ou mot de passe Boss"
                      className="w-full min-h-[50px] rounded-2xl border-2 border-slate-300 focus:border-[#0A2A5E] outline-none px-4 py-3 text-sm font-semibold text-slate-900 bg-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={unlockingEmergency}
                    className="w-full min-h-[52px] rounded-2xl bg-[#0A2A5E] text-white text-sm font-black hover:bg-[#0D3678] disabled:opacity-60"
                  >
                    {unlockingEmergency ? 'Vérification...' : 'DÉBLOQUER LES RÉGLAGES EMAIL'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleSaveEmergencyEmail} className="space-y-4">
                  <div>
                    <label htmlFor="emergency-resend-key" className="block text-sm font-bold text-slate-800 mb-1.5">
                      Clé API Resend (RESEND_API_KEY) *
                    </label>
                    <input
                      id="emergency-resend-key"
                      type="password"
                      required
                      value={emergencyResendApiKey}
                      onChange={(e) => setEmergencyResendApiKey(e.target.value)}
                      placeholder="re_..."
                      className="w-full min-h-[50px] rounded-2xl border-2 border-slate-300 focus:border-[#0A2A5E] outline-none px-4 py-3 text-sm font-mono-num font-semibold text-slate-900 bg-white"
                    />
                  </div>
                  <div>
                    <label htmlFor="emergency-resend-from" className="block text-sm font-bold text-slate-800 mb-1.5">
                      Email expéditeur (RESEND_FROM_EMAIL)
                    </label>
                    <input
                      id="emergency-resend-from"
                      type="email"
                      value={emergencyResendFromEmail}
                      onChange={(e) => setEmergencyResendFromEmail(e.target.value)}
                      placeholder="contact@nayopro.pro"
                      className="w-full min-h-[50px] rounded-2xl border-2 border-slate-300 focus:border-[#0A2A5E] outline-none px-4 py-3 text-sm font-semibold text-slate-900 bg-white"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingEmergency}
                    className="w-full min-h-[52px] rounded-2xl bg-[#00C2A8] text-[#04112B] text-sm font-black hover:bg-[#00a993] disabled:opacity-60"
                  >
                    {savingEmergency ? 'Enregistrement...' : 'ENREGISTRER DANS LA BASE DE DONNÉES'}
                  </button>
                </form>
              )}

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
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
