import React, { useEffect, useState } from 'react';
import { ArrowLeft, Mail, MessageCircle, RefreshCw, ShieldCheck, Smartphone } from 'lucide-react';
import { api, setAuthToken } from '../lib/api.ts';
import type { ExpertProfile, UserAccount } from '../types.ts';

export interface Boss2faChallengeState {
  challengeId: string;
  channel: 'whatsapp' | 'email' | 'sms' | 'screen';
  expiresAt: number;
  emailMasked?: string;
  phoneMasked?: string;
  requesterLocationLabel?: string;
  bossScreenCode?: string;
  notice?: string;
}

interface Boss2faStepPanelProps {
  challenge: Boss2faChallengeState;
  onUpdateChallenge: (next: Boss2faChallengeState) => void;
  onVerified: (token: string, user: UserAccount, provider: ExpertProfile | null) => void;
  onCancel: () => void;
}

export const Boss2faStepPanel: React.FC<Boss2faStepPanelProps> = ({
  challenge,
  onUpdateChallenge,
  onVerified,
  onCancel,
}) => {
  const [otpCode, setOtpCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);

  useEffect(() => {
    const tick = () => {
      setRemainingSec(Math.max(0, Math.ceil((challenge.expiresAt - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [challenge.expiresAt]);

  const mm = String(Math.floor(remainingSec / 60)).padStart(2, '0');
  const ss = String(remainingSec % 60).padStart(2, '0');

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const cleaned = otpCode.replace(/\D/g, '').trim();
    if (cleaned.length !== 6) {
      setErrorMsg('Entrez le code à 6 chiffres.');
      return;
    }
    setBusy(true);
    try {
      const res = await api.adminVerify2FA(challenge.challengeId, cleaned);
      if (res.token && res.user) {
        setAuthToken(res.token);
        onVerified(res.token, res.user, res.provider || null);
      } else {
        setErrorMsg('Vérification 2FA refusée.');
      }
    } catch (err) {
      setErrorMsg((err as Error).message || 'Code 2FA incorrect.');
    } finally {
      setBusy(false);
    }
  };

  const handleResend = async (channel: 'whatsapp' | 'email' | 'sms') => {
    setErrorMsg(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      const res = await api.adminResend2FA(challenge.challengeId, channel);
      onUpdateChallenge({
        ...challenge,
        channel: res.channel,
        expiresAt: Date.now() + (res.expiresInSec || 600) * 1000,
        requesterLocationLabel: res.requesterLocation?.displayLabel || challenge.requesterLocationLabel,
        bossScreenCode: res.bossScreenCode,
        notice: res.notice,
      });
      setOtpCode('');
      setInfoMsg(
        res.channel === 'screen'
          ? res.notice ||
              'Code NON envoyé, canal non configuré. Voici ton nouveau code à l’écran pour entrer (valable 10 minutes), le temps de configurer la clé.'
          : res.notice ||
              `Nouveau code pour TE CONNECTER envoyé via ${res.channel.toUpperCase()}. Valable 10 minutes.`
      );
    } catch (err) {
      setErrorMsg((err as Error).message || 'Impossible de renvoyer le code.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void handleVerify(e)} className="space-y-4">
      <div className="p-3.5 rounded-2xl bg-[#071A3E] text-white text-xs space-y-1">
        <p className="font-extrabold text-[#00C2A8] flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          {challenge.channel === 'screen'
            ? 'Mode déblocage Boss — Code NON envoyé (affiché à l’écran)'
            : 'Code 2FA pour TE CONNECTER (valable 10 minutes)'}
        </p>
        <p className="text-[11px] text-slate-200 leading-relaxed">
          {challenge.channel === 'screen' ? (
            <>
              Code NON envoyé, canal WhatsApp / Email / SMS non configuré. Voici ton <strong>code à l’écran</strong> pour entrer, le temps de configurer la clé.
            </>
          ) : (
            <>
              1er code validé. Entrez le <strong>2ème code à 6 chiffres</strong> envoyé sur{' '}
              <strong>{challenge.channel.toUpperCase()}</strong>{' '}
              {challenge.channel === 'email' && challenge.emailMasked
                ? `(${challenge.emailMasked})`
                : challenge.phoneMasked
                  ? `(${challenge.phoneMasked})`
                  : ''}{' '}
              pour entrer.
            </>
          )}
        </p>
        {challenge.requesterLocationLabel && (
          <p className="text-[11px] text-slate-300">
            Origine : <strong className="text-white">{challenge.requesterLocationLabel}</strong>
          </p>
        )}
        <p className="text-[11px] font-mono-num text-amber-300 font-bold">
          Valable 10 minutes · Expire dans : {remainingSec > 0 ? `${mm}:${ss}` : 'Expiré — renvoyez un code'}
        </p>
      </div>

      {challenge.bossScreenCode && (
        <div
          data-testid="boss-2fa-screen-code-box"
          className="p-4 rounded-2xl bg-emerald-50 border-2 border-[#00C2A8] text-[#04112B] space-y-2"
        >
          <p className="text-xs font-black uppercase tracking-wide text-emerald-900">
            Code NON envoyé, canal non configuré — Code Boss à l’écran (valable 10 minutes)
          </p>
          <div className="flex items-center justify-between gap-3">
            <span className="text-3xl font-mono-num font-black tracking-[0.25em] text-[#0A2A5E]">
              {challenge.bossScreenCode}
            </span>
            <button
              type="button"
              data-testid="boss-2fa-fill-code-btn"
              onClick={() => setOtpCode(challenge.bossScreenCode || '')}
              className="px-3 py-2 rounded-xl bg-[#0A2A5E] text-white text-xs font-black hover:bg-[#0D3678]"
            >
              Remplir ce code
            </button>
          </div>
          <p className="text-[11px] text-emerald-800 font-semibold">
            {challenge.notice ||
              'Code NON envoyé (WhatsApp, Email et SMS non configurés). Voici ton code à l’écran pour entrer, le temps de configurer la clé.'}
          </p>
        </div>
      )}

      {challenge.notice && !challenge.bossScreenCode && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-semibold">
          {challenge.notice}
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

      <div>
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-200 mb-1">
          Code 2FA à 6 chiffres *
        </label>
        <input
          type="text"
          inputMode="numeric"
          maxLength={6}
          autoFocus
          value={otpCode}
          onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="000000"
          className="w-full rounded-xl border-2 border-[#0A2A5E]/40 px-4 py-3 text-center text-2xl font-mono-num font-black tracking-[0.4em] text-[#0A2A5E] bg-white focus:border-[#00C2A8] outline-none"
        />
      </div>

      <button
        type="submit"
        disabled={busy || otpCode.length !== 6}
        className="w-full min-h-[46px] rounded-xl bg-[#00C2A8] hover:bg-[#00a993] text-[#04112B] text-sm font-black disabled:opacity-60 transition-colors"
      >
        {busy ? 'Vérification du code...' : 'Valider le code 2FA et entrer'}
      </button>

      <div className="space-y-1.5">
        <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 text-center">
          Renvoyer le code sur :
        </p>
        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: 'whatsapp', label: 'WhatsApp', icon: <MessageCircle className="w-3 h-3" /> },
              { id: 'email', label: 'Email', icon: <Mail className="w-3 h-3" /> },
              { id: 'sms', label: 'SMS', icon: <Smartphone className="w-3 h-3" /> },
            ] as const
          ).map((ch) => (
            <button
              key={ch.id}
              type="button"
              disabled={busy}
              onClick={() => void handleResend(ch.id)}
              className="py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-[11px] font-bold text-[#0A2A5E] flex items-center justify-center gap-1 disabled:opacity-50"
            >
              <RefreshCw className="w-3 h-3" />
              {ch.label}
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={onCancel}
        className="w-full text-center text-xs font-bold text-slate-600 dark:text-slate-300 hover:text-[#0A2A5E] flex items-center justify-center gap-1 pt-1"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Retour
      </button>
    </form>
  );
};
