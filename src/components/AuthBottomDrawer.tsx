import React, { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { api, setAuthToken } from '../lib/api.ts';
import {
  loginUserWithWhatsappAndSecretCode,
  registerUserWithWhatsappThenFirestore,
} from '../lib/authRegistration.ts';
import { saveUtilisateurOnline } from '../lib/firestoreSync.ts';
import { normalizeKinshasaPhone } from '../lib/geo.ts';
import { normalizeLoginIdentifierPhone, validateStrictPhone } from '../../shared/phoneValidation.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';
import { Boss2faStepPanel, type Boss2faChallengeState } from './Boss2faStepPanel.tsx';
import type { ExpertProfile, UserAccount } from '../types.ts';
import { isRegistrationRoleAllowed, type R32InscriptionsConfig } from '../../shared/r32Settings.ts';

interface AuthBottomDrawerProps {
  isOpen: boolean;
  initialMode?: 'client' | 'login';
  onClose: () => void;
  onAuthenticated: (
    token: string,
    user: UserAccount,
    provider: ExpertProfile | null,
    goSubscription?: boolean
  ) => void;
  onOpenConditions?: () => void;
  inscriptionsConfig?: R32InscriptionsConfig | null;
}

export const AuthBottomDrawer: React.FC<AuthBottomDrawerProps> = ({
  isOpen,
  initialMode = 'client',
  onClose,
  onAuthenticated,
  onOpenConditions,
  inscriptionsConfig,
}) => {
  const clientSignupStatus = isRegistrationRoleAllowed(inscriptionsConfig, 'CLIENT');
  const { lang } = useLanguage();
  const [mode, setMode] = useState<'client' | 'login'>(initialMode);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [secretCode, setSecretCode] = useState('');
  const [showCode, setShowCode] = useState(false);
  const [conditionsAccepted, setConditionsAccepted] = useState(false);
  const [loginIdentifier, setLoginIdentifier] = useState('');
  const [loginSecret, setLoginSecret] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [boss2faChallenge, setBoss2faChallenge] = useState<Boss2faChallengeState | null>(null);

  React.useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setErrorMsg(null);
      setBoss2faChallenge(null);
    }
  }, [isOpen, initialMode]);

  if (!isOpen) return null;

  const normalizePhone = (raw: string): string => {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    const norm = normalizeKinshasaPhone(trimmed);
    if (norm.length >= 9) return `+${norm}`;
    const digits = trimmed.replace(/\D/g, '');
    if (!digits) return '';
    return `+${digits}`;
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!clientSignupStatus.allowed) {
      setErrorMsg(clientSignupStatus.message || 'Les inscriptions clients sont actuellement fermées.');
      return;
    }

    const hasPhone = phone.trim().length > 0;
    const hasEmail = email.trim().length > 0;
    if (!hasPhone && !hasEmail) {
      setErrorMsg(
        tx(
          lang,
          'Veuillez entrer votre numéro de téléphone (+243...) OU votre e-mail.',
          'Koma nimero ya telefone (+243...) TO e-mail na yo.',
          'Please enter your phone number (+243...) OR your email.',
          'Tafadhali weka nambari yako ya simu (+243...) AU barua pepe.'
        )
      );
      return;
    }

    let formattedPhone = '';
    if (hasPhone) {
      const phoneCheck = validateStrictPhone(phone, { required: true, countryCode: 'CD' });
      if (!phoneCheck.ok) {
        setErrorMsg(phoneCheck.error || 'Numéro incomplet : 9 chiffres après +243, ex. +243 89 000 00 19');
        return;
      }
      formattedPhone = phoneCheck.canonical;
    }
    if (hasEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setErrorMsg('Adresse e-mail invalide.');
      return;
    }
    if (!/^\d{4}$/.test(secretCode.trim())) {
      setErrorMsg('Votre mot de passe / Code Secret doit contenir exactement 4 chiffres (ex: 1234).');
      return;
    }
    if (!conditionsAccepted) {
      setErrorMsg("Vous devez cocher la case « J'ai lu et j'approuve les Conditions NAYO PRO » pour vous inscrire.");
      return;
    }

    const fallbackName =
      name.trim() ||
      (hasEmail ? email.trim().split('@')[0] : `Client ${formattedPhone.slice(-4)}`);

    setBusy(true);
    try {
      const res = await registerUserWithWhatsappThenFirestore({
        accountType: 'CLIENT',
        name: fallbackName,
        phone: formattedPhone || undefined,
        email: email.trim().toLowerCase() || undefined,
        countryCode: hasPhone ? 'CD' : undefined,
        province: 'Kinshasa',
        commune: 'Gombe',
        secretCode: secretCode.trim(),
        otpVerified: false,
        conditionsAccepted: true,
      });

      if (!res.durablePersisted) {
        await saveUtilisateurOnline({
          id: res.user.id,
          matricule: res.user.matricule,
          name: res.user.name,
          phone: res.user.phone || undefined,
          email: res.user.email || undefined,
          countryCode: hasPhone ? 'CD' : undefined,
          role: 'CLIENT',
          province: 'Kinshasa',
          commune: 'Gombe',
          whatsappVerified: false,
        }).catch(() => {});
      }

      onClose();
      onAuthenticated(res.token, res.user, res.provider, false);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de finaliser votre inscription pour le moment.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleanId = loginIdentifier.trim();
    const cleanSecret = loginSecret.trim();
    if (!cleanId) {
      setErrorMsg('Entrez votre Téléphone (0853..., 243... ou +243...), Email ou Code Matricule.');
      return;
    }
    if (cleanSecret.length < 4) {
      setErrorMsg('Entrez votre Code Secret (4 chiffres) ou mot de passe.');
      return;
    }
    setBusy(true);
    try {
      const normalizedLoginId = normalizeLoginIdentifierPhone(cleanId).identifierForLogin;
      const res = /^\d{4}$/.test(cleanSecret)
        ? await loginUserWithWhatsappAndSecretCode(normalizedLoginId, cleanSecret)
        : await api.login(normalizedLoginId, cleanSecret).then((r) => {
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
        onClose();
        onAuthenticated(res.token, res.user, res.provider || null, false);
      } else {
        setErrorMsg('Double vérification requise.');
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Identifiants incorrects.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/60 backdrop-blur-xs pt-safe overscroll-contain">
      <div className="absolute inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-lg bg-white dark:bg-slate-900 rounded-t-3xl border-t-4 border-[#00C2A8] shadow-2xl p-5 sm:p-6 pb-safe max-h-[calc(100dvh-env(safe-area-inset-top,0px))] sm:max-h-[90vh] overflow-y-auto overscroll-contain space-y-4">
        <div className="w-12 h-1.5 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto -mt-2" />

        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-black text-[#00C2A8] uppercase tracking-wider">
              {mode === 'client' ? '1 seul compte · Départ Client gratuit' : 'Accès sécurisé'}
            </p>
            <h2 className="font-display font-black text-xl text-[#071A3E] dark:text-white">
              {mode === 'client' ? "S'inscrire sur NAYO PRO" : 'Se connecter à NAYO PRO'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
            aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
            {errorMsg}
          </div>
        )}

        {mode === 'client' ? (
          <form onSubmit={(e) => void handleSignup(e)} className="space-y-3">
            {!clientSignupStatus.allowed && (
              <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold">
                {clientSignupStatus.message || 'Les inscriptions clients sont temporairement fermées par l’administration.'}
              </div>
            )}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Nom complet (facultatif)
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex: Jean Kasongo"
                  className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Téléphone +243 {email.trim() ? '(facultatif)' : '(ou Email)'}
                </label>
                <div className="relative">
                  <Phone className="w-4 h-4 text-[#00C2A8] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+243 8XX XXX XXX"
                    className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white text-sm font-mono-num"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Email {phone.trim() ? '(facultatif)' : '(ou Téléphone)'}
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-[#00C2A8] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="exemple@mail.com"
                    className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white text-sm"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Mot de passe / Code Secret à 4 chiffres *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showCode ? 'text' : 'password'}
                  inputMode="numeric"
                  maxLength={4}
                  required
                  value={secretCode}
                  onChange={(e) => setSecretCode(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="4 chiffres (ex: 1234)"
                  className="w-full h-11 pl-9 pr-10 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white text-sm font-mono-num tracking-widest"
                />
                <button
                  type="button"
                  onClick={() => setShowCode((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                >
                  {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {/* Case Conditions obligatoire */}
            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer text-xs">
              <input
                type="checkbox"
                checked={conditionsAccepted}
                onChange={(e) => setConditionsAccepted(e.target.checked)}
                className="accent-[#00C2A8] w-4 h-4 mt-0.5 shrink-0"
              />
              <span className="text-slate-700 dark:text-slate-200 leading-snug">
                <strong>J&apos;ai lu et j&apos;accepte les Conditions NAYO PRO.</strong>{' '}
                Le logo / la photo de profil est obligatoire selon votre type de compte. Seules les vraies photos prises avec un appareil photo sont acceptées. Les photos générées par IA sont interdites. Un compte sans logo / sans photo peut être suspendu.{' '}
                {onOpenConditions && (
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenConditions();
                    }}
                    className="underline text-[#00C2A8] font-bold"
                  >
                    Lire les Conditions
                  </button>
                )}
              </span>
            </label>

            <button
              type="submit"
              disabled={busy || !conditionsAccepted || !clientSignupStatus.allowed}
              className="w-full min-h-[48px] rounded-2xl bg-[#00C2A8] hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-[#071A3E] font-black text-sm shadow-md flex items-center justify-center gap-2 transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {!clientSignupStatus.allowed
                  ? 'INSCRIPTIONS FERMÉES'
                  : busy
                    ? 'Inscription en cours...'
                    : "S'INSCRIRE"}
              </span>
            </button>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMsg(null);
                }}
                className="text-xs font-extrabold text-[#071A3E] dark:text-[#FFC107] hover:underline"
              >
                Tu as déjà un compte ? Se connecter →
              </button>
            </div>
          </form>
        ) : boss2faChallenge ? (
          <Boss2faStepPanel
            challenge={boss2faChallenge}
            onUpdateChallenge={setBoss2faChallenge}
            onVerified={(token, user, provider) => {
              setBoss2faChallenge(null);
              onClose();
              onAuthenticated(token, user, provider, false);
            }}
            onCancel={() => {
              setBoss2faChallenge(null);
              setErrorMsg(null);
            }}
          />
        ) : (
          <form onSubmit={(e) => void handleLogin(e)} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Téléphone (0853..., 243... ou +243...), Email ou Code Matricule
              </label>
              <div className="relative">
                <KeyRound className="w-4 h-4 text-[#00C2A8] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={loginIdentifier}
                  onChange={(e) => setLoginIdentifier(e.target.value)}
                  placeholder="0853..., 243..., +243..., email ou NAYO-CL-..."
                  className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Mot de passe / Code Secret (4 chiffres) *
              </label>
              <div className="relative">
                <ShieldCheck className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showCode ? 'text' : 'password'}
                  maxLength={64}
                  required
                  value={loginSecret}
                  onChange={(e) => setLoginSecret(e.target.value)}
                  placeholder="Code (4 chiffres) ou mot de passe"
                  className="w-full h-11 pl-9 pr-10 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white text-sm font-mono-num"
                />
                <button
                  type="button"
                  onClick={() => setShowCode((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400"
                >
                  {showCode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              id="btn-connexion"
              type="submit"
              disabled={busy}
              className="w-full min-h-[48px] rounded-2xl bg-[#071A3E] hover:bg-[#0A2A5E] disabled:opacity-50 text-[#FFC107] font-black text-sm shadow-md transition-colors"
            >
              {busy ? 'Connexion...' : 'Se connecter'}
            </button>

            <div className="text-center pt-1">
              <button
                type="button"
                onClick={() => {
                  setMode('client');
                  setErrorMsg(null);
                }}
                className="text-xs font-extrabold text-[#00C2A8] hover:underline"
              >
                Pas encore de compte ? S&apos;inscrire sur NAYO PRO →
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
