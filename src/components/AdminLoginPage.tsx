import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { fieldErrorClass, FieldErrorText, focusAndShakeField } from '../lib/formValidation.ts';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import type { UserAccount } from '../types.ts';

interface AdminLoginPageProps {
  onAuthenticated: (token: string, user: UserAccount) => void;
}

type TwoFaChannel = 'email' | 'whatsapp' | 'sms';
type LoginStep = 'credentials' | 'twofa' | 'recovery';

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({ onAuthenticated }) => {
  const [step, setStep] = useState<LoginStep>('credentials');
  const [adminWhatsapp, setAdminWhatsapp] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [selectedChannel, setSelectedChannel] = useState<TwoFaChannel>('email');
  const [showAdminPassword, setShowAdminPassword] = useState(false);

  const [challengeId, setChallengeId] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [twoFaNotice, setTwoFaNotice] = useState<string | null>(null);
  const [maskedTarget, setMaskedTarget] = useState<{ email?: string; phone?: string }>({});
  const [expiresAt, setExpiresAt] = useState<number>(0);
  const [remainingSec, setRemainingSec] = useState<number>(0);

  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [recoveryAnswer, setRecoveryAnswer] = useState('');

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
              ? 'Accès bloqué pendant 24 heures suite à plusieurs tentatives échouées.'
              : 'Page bloquée pendant 30 minutes suite à plusieurs tentatives échouées.'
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
    if (step !== 'twofa' || !expiresAt) {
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

  const handleSubmitCredentials = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (isCurrentlyBlocked) {
      setErrorMsg(
        adminBlockedState?.tier === '24h'
          ? 'Accès bloqué pendant 24 heures suite à plusieurs tentatives échouées.'
          : 'Page bloquée pendant 30 minutes suite à plusieurs tentatives échouées.'
      );
      return;
    }

    const nextErrs: Record<string, string> = {};
    let firstId = '';
    if (!adminWhatsapp.trim()) {
      nextErrs.adminWhatsapp = 'Entrez le numéro WhatsApp du Fondateur.';
      if (!firstId) firstId = 'admin-whatsapp';
    }
    if (!adminPassword) {
      nextErrs.adminPassword = 'Entrez le mot de passe Admin.';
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
        const res = await api.adminLogin(adminWhatsapp.trim(), adminPassword, selectedChannel);
        if (res.requires2FA && res.challengeId) {
          setChallengeId(res.challengeId);
          setSelectedChannel(res.channel || selectedChannel);
          setExpiresAt(Date.now() + (res.expiresInSec || 300) * 1000);
          setMaskedTarget({ email: res.emailMasked, phone: res.phoneMasked });
          setTwoFaNotice(res.notice || null);
          setOtpCode('');
          setAdminPassword('');
          setStep('twofa');
          setInfoMsg(
            `Code 2FA envoyé via ${(res.channel || selectedChannel).toUpperCase()}. Valable 5 minutes.`
          );
        } else if (res.token && res.user?.role === 'ADMIN') {
          setAdminPassword('');
          setAdminWhatsapp('');
          setAdminBlockedState(null);
          onAuthenticated(res.token, res.user);
        } else {
          setErrorMsg('Identifiants incorrects.');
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
        setErrorMsg(typedErr.message || 'Identifiants incorrects.');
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
          setAdminWhatsapp('');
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
        setSelectedChannel(res.channel);
        setExpiresAt(Date.now() + (res.expiresInSec || 300) * 1000);
        setTwoFaNotice(res.notice || null);
        setOtpCode('');
        setInfoMsg(`Nouveau code envoyé via ${res.channel.toUpperCase()} (valable 5 minutes).`);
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

  return (
    <div
      data-testid="founder-admin-login-page"
      className="min-h-screen flex flex-col items-center justify-center px-4 py-10 bg-[#04112B]"
    >
      <div className="w-full max-w-md space-y-5">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#0A2A5E] border border-[#00C2A8]/40 text-[#00C2A8] flex items-center justify-center shadow-lg">
            <Lock className="w-7 h-7" />
          </div>
          <p className="font-display font-black text-xl tracking-tight text-white">
            NAYOPRO <span className="text-[#00C2A8]">ADMIN</span>
          </p>
          <p className="text-xs font-semibold text-slate-300">
            Connexion Boss — Double vérification 2FA obligatoire
          </p>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-2xl space-y-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#00C2A8] shrink-0" />
            <h1 className="font-display font-extrabold text-lg text-[#0A2A5E]">
              {step === 'credentials'
                ? 'Connexion Boss NAYOPRO'
                : step === 'twofa'
                  ? 'Double vérification (2FA)'
                  : 'Récupération Boss (téléphone perdu)'}
            </h1>
          </div>

          {step === 'credentials' && (
            <div className="p-3.5 rounded-2xl bg-[#071A3E] text-white text-xs space-y-1">
              <p className="font-extrabold text-[#00C2A8] flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Mot de passe + 2ème code (5 minutes)
              </p>
              <p className="text-[11px] text-slate-200 leading-relaxed">
                Double vérification réservée uniquement au Boss. Les clients gardent une connexion simple.
                Blocage 30 min après 3 échecs et alerte Boss + IP bannie 24h après 5 échecs.
              </p>
            </div>
          )}

          {errorMsg && (
            <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
              {errorMsg}
            </div>
          )}

          {infoMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
              {infoMsg}
            </div>
          )}

          {isCurrentlyBlocked && (
            <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                {adminBlockedState?.tier === '24h'
                  ? 'Adresse IP bloquée pendant 24 heures suite à trop d’échecs de connexion.'
                  : 'Page bloquée pendant 30 minutes suite à plusieurs échecs de connexion.'}
              </span>
            </div>
          )}

          {step === 'credentials' && (
            <form noValidate onSubmit={handleSubmitCredentials} className="space-y-4">
              <div>
                <label htmlFor="admin-whatsapp" className="block text-xs font-semibold text-slate-700 mb-1">
                  Numéro WhatsApp / Téléphone du Fondateur (243... ou +243...) *
                </label>
                <input
                  id="admin-whatsapp"
                  name="adminWhatsapp"
                  type="tel"
                  required
                  disabled={isCurrentlyBlocked}
                  value={adminWhatsapp}
                  onChange={(e) => {
                    setAdminWhatsapp(e.target.value);
                    if (fieldErrors.adminWhatsapp) setFieldErrors((prev) => ({ ...prev, adminWhatsapp: '' }));
                  }}
                  placeholder="243... ou +243..."
                  autoComplete="off"
                  className={fieldErrorClass(
                    Boolean(fieldErrors.adminWhatsapp),
                    'w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono-num text-slate-900 bg-white disabled:bg-slate-100 disabled:text-slate-400'
                  )}
                />
                <FieldErrorText message={fieldErrors.adminWhatsapp} />
              </div>

              <div>
                <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-700 mb-1">
                  Mot de passe Admin *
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
                    placeholder="Mot de passe Admin"
                    autoComplete="current-password"
                    className={fieldErrorClass(
                      Boolean(fieldErrors.adminPassword),
                      'w-full rounded-xl border border-slate-300 pl-3.5 pr-11 py-2.5 text-sm text-slate-900 bg-white disabled:bg-slate-100 disabled:text-slate-400'
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowAdminPassword((v) => !v)}
                    aria-label={showAdminPassword ? 'Masquer le mot de passe' : 'Voir le mot de passe'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 text-slate-500 hover:text-[#0A2A5E]"
                  >
                    {showAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                <FieldErrorText message={fieldErrors.adminPassword} />
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-1.5">
                  Recevoir le 2ème code 2FA par :
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'email', label: 'Email', icon: <Mail className="w-3.5 h-3.5" /> },
                      { id: 'whatsapp', label: 'WhatsApp', icon: <MessageCircle className="w-3.5 h-3.5" /> },
                      { id: 'sms', label: 'SMS', icon: <Smartphone className="w-3.5 h-3.5" /> },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedChannel(opt.id)}
                      className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold border transition-colors ${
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
                disabled={loading || isLocked('founder-admin-login') || isCurrentlyBlocked}
                className="w-full min-h-[46px] rounded-xl bg-[#0A2A5E] text-white text-sm font-extrabold hover:bg-[#0D3678] transition-colors disabled:opacity-60"
              >
                <BusyLabel
                  busy={loading || isLocked('founder-admin-login')}
                  label="Continuer vers le code 2FA"
                  loadingText="Vérification serveur..."
                />
              </button>

              <button
                type="button"
                onClick={() => {
                  setErrorMsg(null);
                  setInfoMsg(null);
                  setStep('recovery');
                }}
                className="w-full text-center text-xs font-bold text-[#0A2A5E] hover:underline flex items-center justify-center gap-1.5 pt-1"
              >
                <KeyRound className="w-3.5 h-3.5" />
                Téléphone perdu ? Récupérer l’accès Boss
              </button>
            </form>
          )}

          {step === 'twofa' && (
            <form onSubmit={handleVerify2FA} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-[#071A3E] text-white text-xs space-y-1">
                <p className="font-extrabold text-[#00C2A8]">
                  Étape 2/2 — Entrez le code à 6 chiffres
                </p>
                <p className="text-[11px] text-slate-200">
                  Canal : <strong>{selectedChannel.toUpperCase()}</strong>{' '}
                  {selectedChannel === 'email' && maskedTarget.email
                    ? `(${maskedTarget.email})`
                    : maskedTarget.phone
                      ? `(${maskedTarget.phone})`
                      : ''}
                </p>
                <p className="text-[11px] font-mono-num text-amber-300 font-bold">
                  Expiration : {remainingSec > 0 ? formatMmSs(remainingSec) : 'Expiré — demandez un nouveau code'}
                </p>
              </div>

              {twoFaNotice && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold">
                  {twoFaNotice}
                </div>
              )}

              <div>
                <label htmlFor="boss-2fa-code" className="block text-xs font-semibold text-slate-700 mb-1">
                  Code de vérification (6 chiffres) *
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
                  className="w-full rounded-xl border-2 border-[#0A2A5E]/30 px-4 py-3 text-center text-2xl font-mono-num font-black tracking-[0.4em] text-[#0A2A5E] bg-white focus:border-[#00C2A8] outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loading || isLocked('boss-2fa-verify') || otpCode.length !== 6}
                className="w-full min-h-[46px] rounded-xl bg-[#00C2A8] text-[#04112B] text-sm font-black hover:bg-[#00a993] transition-colors disabled:opacity-60"
              >
                <BusyLabel
                  busy={loading || isLocked('boss-2fa-verify')}
                  label="Valider le code 2FA et entrer"
                  loadingText="Vérification du code..."
                />
              </button>

              <div className="space-y-2 pt-1">
                <p className="text-[11px] font-semibold text-slate-600 text-center">
                  Renvoyer ou changer de canal :
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {(['email', 'whatsapp', 'sms'] as const).map((ch) => (
                    <button
                      key={ch}
                      type="button"
                      disabled={loading || isLocked('boss-2fa-resend')}
                      onClick={() => void handleResend2FA(ch)}
                      className="py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-[#0A2A5E] flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <RefreshCw className="w-3 h-3" />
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
                  onClick={() => {
                    setErrorMsg(null);
                    setInfoMsg(null);
                    setStep('recovery');
                  }}
                  className="font-bold text-[#0A2A5E] hover:underline"
                >
                  Téléphone perdu ?
                </button>
              </div>
            </form>
          )}

          {step === 'recovery' && (
            <form onSubmit={handleRecover2FA} className="space-y-4">
              <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-1">
                <p className="font-extrabold">Récupération sécurisée du compte Boss</p>
                <p className="text-[11px]">
                  Fonctionne uniquement avec l’email officiel du Boss (dimbelejeremie50@gmail.com) et votre réponse secrète personnelle.
                </p>
              </div>

              <div>
                <label htmlFor="boss-recovery-email" className="block text-xs font-semibold text-slate-700 mb-1">
                  Email du Boss *
                </label>
                <input
                  id="boss-recovery-email"
                  type="email"
                  required
                  value={recoveryEmail}
                  onChange={(e) => setRecoveryEmail(e.target.value)}
                  placeholder="dimbelejeremie50@gmail.com"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 bg-white"
                />
              </div>

              <div>
                <label htmlFor="boss-recovery-answer" className="block text-xs font-semibold text-slate-700 mb-1">
                  Réponse à votre question secrète *
                </label>
                <input
                  id="boss-recovery-answer"
                  type="password"
                  required
                  value={recoveryAnswer}
                  onChange={(e) => setRecoveryAnswer(e.target.value)}
                  placeholder="Votre réponse secrète"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={loading || isLocked('boss-2fa-recover')}
                className="w-full min-h-[46px] rounded-xl bg-[#0A2A5E] text-white text-sm font-extrabold hover:bg-[#0D3678] disabled:opacity-60"
              >
                <BusyLabel
                  busy={loading || isLocked('boss-2fa-recover')}
                  label="Récupérer mon accès Boss"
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
