import React, { useEffect, useState } from 'react';
import { AlertTriangle, Eye, EyeOff, Lock, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api.ts';
import { fieldErrorClass, FieldErrorText, focusAndShakeField } from '../lib/formValidation.ts';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import type { UserAccount } from '../types.ts';

interface AdminLoginPageProps {
  onAuthenticated: (token: string, user: UserAccount) => void;
}

export const AdminLoginPage: React.FC<AdminLoginPageProps> = ({ onAuthenticated }) => {
  const [adminWhatsapp, setAdminWhatsapp] = useState('');
  const [adminPassword, setAdminPassword] = useState('');
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [adminBlockedState, setAdminBlockedState] = useState<{
    tier: '30m' | '24h';
    until: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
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

  const isCurrentlyBlocked = Boolean(adminBlockedState && adminBlockedState.until > Date.now());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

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
        const res = await api.adminLogin(adminWhatsapp.trim(), adminPassword);
        if (res.token && res.user?.role === 'ADMIN') {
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
            Connexion Admin — Bureau du Fondateur
          </p>
        </div>

        <div className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-2xl space-y-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#00C2A8] shrink-0" />
            <h1 className="font-display font-extrabold text-lg text-[#0A2A5E]">
              Connexion Admin NAYOPRO
            </h1>
          </div>

          <div className="p-3.5 rounded-2xl bg-[#071A3E] text-white text-xs space-y-1">
            <p className="font-extrabold text-[#00C2A8] flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              Accès Fondateur protégé côté serveur
            </p>
            <p className="text-[11px] text-slate-200 leading-relaxed">
              Numéro WhatsApp du Fondateur et Mot de passe Admin requis. Blocage automatique après 3 échecs (30 min) puis 5 échecs (IP 24h) et expiration après 1 heure d&apos;inactivité.
            </p>
          </div>

          {errorMsg && (
            <div role="alert" className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
              {errorMsg}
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

          <form noValidate onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="admin-whatsapp" className="block text-xs font-semibold text-slate-700 mb-1">
                Numéro WhatsApp du Fondateur *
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
                placeholder="+243 ..."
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

            <button
              type="submit"
              disabled={loading || isLocked('founder-admin-login') || isCurrentlyBlocked}
              className="w-full min-h-[46px] rounded-xl bg-[#0A2A5E] text-white text-sm font-extrabold hover:bg-[#0D3678] transition-colors disabled:opacity-60"
            >
              <BusyLabel
                busy={loading || isLocked('founder-admin-login')}
                label="Entrer dans mon Bureau"
                loadingText="Vérification serveur..."
              />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
