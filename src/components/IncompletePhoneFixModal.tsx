import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, Phone } from 'lucide-react';
import { api } from '../lib/api.ts';
import { syncUserPhoneEverywhereOnline } from '../lib/firestoreSync.ts';
import {
  classifyPhoneForAudit,
  maskPhoneForDisplay,
  RDC_PHONE_ERROR_MESSAGE,
  validateStrictPhone,
} from '../../shared/phoneValidation.ts';
import type { ExpertProfile, UserAccount } from '../types.ts';

interface IncompletePhoneFixModalProps {
  user: UserAccount;
  provider?: ExpertProfile | null;
  onUpdated: (user: UserAccount, provider?: ExpertProfile | null) => void;
  onLater: () => void;
}

/**
 * Écran simple affiché juste après connexion lorsque le téléphone stocké est un
 * numéro RDC (+243) incomplet ou anormal selon classifyPhoneForAudit.
 * Le bouton « Plus tard » ferme uniquement pour la session en cours et réapparaît
 * à la prochaine connexion tant que le numéro n'est pas corrigé.
 */
export const IncompletePhoneFixModal: React.FC<IncompletePhoneFixModalProps> = ({
  user,
  provider,
  onUpdated,
  onLater,
}) => {
  const [localDigits, setLocalDigits] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [pendingApproval, setPendingApproval] = useState(false);
  const [pendingResult, setPendingResult] = useState<{
    user: UserAccount;
    provider?: ExpertProfile | null;
  } | null>(null);

  const auditInfo = classifyPhoneForAudit(user.phone);
  const hasLocalPhone = Boolean(user.phone && user.phone.trim().length > 0);
  const displayLength = auditInfo.digitsLength > 0 ? auditInfo.digitsLength : (user.phoneDigitsLength || 11);
  const maskedPhone = hasLocalPhone ? maskPhoneForDisplay(user.phone) : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const rawTyped = localDigits.trim();
    const check = validateStrictPhone(rawTyped, {
      required: true,
      countryCode: 'CD',
      dialCode: '+243',
    });
    if (!check.ok) {
      setErrorMsg(check.error || RDC_PHONE_ERROR_MESSAGE);
      return;
    }

    setBusy(true);
    try {
      const res = await api.fixIncompletePhone(check.canonical);
      if (res?.user) {
        if (res.pendingAdminSync) {
          // Ne jamais annoncer une correction effective avant l'APPLIQUER Admin
          setPendingApproval(true);
          setPendingResult({
            user: { ...res.user, pendingPhoneFix: true },
            provider: res.provider ?? provider ?? null,
          });
          setSuccessMsg(
            'Numéro reçu, activation sous peu. En attendant, connectez-vous avec votre matricule ou email.'
          );
          return;
        }

        // Firestore auth_lookup synchronisé immédiatement
        await syncUserPhoneEverywhereOnline({
          userId: res.user.id,
          providerId: res.provider?.id || res.user.providerId || provider?.id,
          accountCategory: res.provider?.accountCategory || provider?.accountCategory,
          phone: res.user.phone || check.canonical,
        }).catch(() => {});

        setSuccessMsg(
          `Numéro enregistré : ${maskPhoneForDisplay(res.user.phone || check.canonical)}. Vous pouvez maintenant vous connecter par téléphone.`
        );
        setTimeout(() => {
          onUpdated(res.user, res.provider ?? provider ?? null);
        }, 700);
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Impossible de mettre à jour votre numéro.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[240] bg-slate-950/75 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="incomplete-phone-title"
    >
      <div className="w-full max-w-md rounded-3xl bg-white dark:bg-slate-900 border-2 border-[#00C2A8] shadow-2xl p-6 space-y-4 my-auto">
        <div className="flex items-start gap-3">
          <div className="w-11 h-11 rounded-2xl bg-amber-100 dark:bg-amber-500/20 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h2
              id="incomplete-phone-title"
              className="font-display font-black text-lg leading-snug text-[#071A3E] dark:text-white"
            >
              Votre numéro est incomplet, confirmez vos 9 chiffres après +243
            </h2>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {maskedPhone ? (
                <>
                  Numéro actuel enregistré :{' '}
                  <strong className="font-mono-num text-[#071A3E] dark:text-amber-300">
                    {maskedPhone}
                  </strong>{' '}
                  ({displayLength} chiffres au lieu de 12).
                </>
              ) : (
                <>
                  Numéro actuel enregistré :{' '}
                  <strong className="text-[#071A3E] dark:text-amber-300">incomplet</strong>{' '}
                  ({displayLength} chiffres au lieu de 12).
                </>
              )}
            </p>
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
            {errorMsg}
          </div>
        )}

        {successMsg && (
          <div
            className={`p-3 rounded-xl border text-xs font-bold flex items-start gap-2 ${
              pendingApproval
                ? 'bg-amber-50 border-amber-300 text-amber-950'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        {pendingApproval && pendingResult ? (
          <div className="pt-1">
            <button
              type="button"
              onClick={() => onUpdated(pendingResult.user, pendingResult.provider)}
              className="w-full h-11 rounded-xl bg-[#071A3E] text-[#FFC107] font-display font-black text-sm hover:opacity-95"
            >
              Compris
            </button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-3">
            <div>
              <label
                htmlFor="fix-phone-input"
                className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1.5"
              >
                Nouveau numéro WhatsApp / Téléphone (+243)
              </label>
              <div className="flex items-center gap-2">
                <span className="h-11 px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-mono-num font-black text-[#071A3E] dark:text-white flex items-center shrink-0">
                  +243
                </span>
                <div className="relative flex-1 min-w-0">
                  <Phone className="w-4 h-4 text-[#00C2A8] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="fix-phone-input"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel"
                    value={localDigits}
                    onChange={(e) => {
                      setLocalDigits(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="89 000 00 19"
                    disabled={busy || Boolean(successMsg)}
                    className="w-full h-11 pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono-num text-[#071A3E] dark:text-white focus:outline-none focus:ring-2 focus:ring-[#00C2A8]"
                  />
                </div>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Exemple : <strong>0890000019</strong> ou <strong>89 000 00 19</strong>. Vos accès par matricule et email restent inchangés.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="submit"
                disabled={busy || Boolean(successMsg)}
                className="flex-1 h-11 rounded-xl bg-[#071A3E] text-[#FFC107] font-display font-black text-sm hover:opacity-95 disabled:opacity-60 flex items-center justify-center gap-2"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                <span>{busy ? 'Enregistrement...' : 'Confirmer mon numéro'}</span>
              </button>
              <button
                type="button"
                onClick={onLater}
                disabled={busy}
                className="h-11 px-4 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-sm hover:bg-slate-100 dark:hover:bg-slate-700"
              >
                Plus tard
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
