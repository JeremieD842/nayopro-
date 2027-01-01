import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  CreditCard,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatDateTimeExactCongo } from '../lib/currencyMath.ts';
import { useLanguage } from '../lib/i18n.tsx';
import type { ExpertProfile, UserAccount } from '../types.ts';

interface StripeReturnPageProps {
  currentUser: UserAccount | null;
  onActivated: (payload: {
    user: UserAccount | null;
    provider: ExpertProfile | null;
  }) => void;
  onGoToSubscription: () => void;
  onGoToProfile: () => void;
  onGoHome: () => void;
}

type ReturnPhase = 'loading' | 'success' | 'pending' | 'cancelled' | 'error';

export const StripeReturnPage: React.FC<StripeReturnPageProps> = ({
  currentUser,
  onActivated,
  onGoToSubscription,
  onGoToProfile,
  onGoHome,
}) => {
  const { lang } = useLanguage();
  const [phase, setPhase] = useState<ReturnPhase>('loading');
  const [detailMsg, setDetailMsg] = useState<string>('');
  const [paidInfo, setPaidInfo] = useState<{
    planLabel: string;
    formattedAmount: string;
    expiresAt: string;
    receiptCode: string;
    sessionId: string;
  } | null>(null);

  const onActivatedRef = useRef(onActivated);
  onActivatedRef.current = onActivated;
  const lastVerifiedKeyRef = useRef<string>('');

  const readParams = () => {
    if (typeof window === 'undefined') {
      return { status: '', sessionId: '', plan: '', currency: '' };
    }
    const sp = new URLSearchParams(window.location.search);
    return {
      status: (sp.get('status') || sp.get('stripe_status') || '').toLowerCase(),
      sessionId: (sp.get('session_id') || '').trim(),
      plan: (sp.get('plan') || '').trim(),
      currency: (sp.get('currency') || '').trim(),
    };
  };

  const currentUserId = currentUser?.id || '';

  const verifySession = useCallback(async (forceRefresh = false) => {
    const { status, sessionId } = readParams();
    if (status === 'cancel' || status === 'cancelled' || status === 'failed') {
      setPhase('cancelled');
      setDetailMsg(
        'Le paiement par carte bancaire a été annulé avant confirmation. Aucun montant n’a été débité de votre carte.'
      );
      return;
    }

    if (!sessionId) {
      setPhase('error');
      setDetailMsg('Identifiant de transaction Stripe introuvable dans l’URL de retour.');
      return;
    }

    if (!currentUserId) {
      setPhase('pending');
      setDetailMsg(
        'Reconnectez-vous à votre compte NAYOpro pour finaliser et afficher la confirmation de votre paiement Stripe.'
      );
      return;
    }

    const verifyKey = `${sessionId}::${currentUserId}`;
    if (!forceRefresh && lastVerifiedKeyRef.current === verifyKey) {
      return;
    }
    lastVerifiedKeyRef.current = verifyKey;

    setPhase('loading');
    setDetailMsg('');
    try {
      const res = await api.getStripeSessionStatus(sessionId);
      if (res.activated && res.status === 'paid') {
        setPaidInfo({
          planLabel: res.planLabel || `Plan ${res.planId}`,
          formattedAmount: res.formattedAmount || res.currency,
          expiresAt: res.expiresAt || '',
          receiptCode: res.receiptCode || '',
          sessionId: res.sessionId,
        });
        setPhase('success');
        onActivatedRef.current({
          user: res.user || null,
          provider: res.provider || null,
        });
      } else if (res.status === 'expired') {
        setPhase('cancelled');
        setDetailMsg('Cette session de paiement Stripe a expiré. Vous pouvez relancer un nouveau paiement.');
      } else {
        lastVerifiedKeyRef.current = '';
        setPhase('pending');
        setDetailMsg(
          'Votre paiement est en cours de confirmation auprès de Stripe. Patientez quelques secondes puis actualisez.'
        );
      }
    } catch (err) {
      lastVerifiedKeyRef.current = '';
      setPhase('error');
      setDetailMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de vérifier la session Stripe pour le moment.'
      );
    }
  }, [currentUserId]);

  useEffect(() => {
    void verifySession(false);
  }, [verifySession]);

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 sm:py-12">
      <div className="bg-white dark:bg-slate-900 rounded-3xl border-2 border-[#071A3E] dark:border-[#00C2A8]/50 shadow-xl overflow-hidden">
        <div className="bg-[#071A3E] text-white px-6 py-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <CreditCard className="w-6 h-6 text-[#FFC107]" />
            <div>
              <p className="text-[11px] font-black uppercase tracking-wider text-[#00C2A8]">
                Paiement Carte Diaspora · Stripe
              </p>
              <h1 className="font-display font-black text-lg sm:text-xl">
                Confirmation de paiement NAYOpro
              </h1>
            </div>
          </div>
          <ShieldCheck className="w-6 h-6 text-[#00C2A8] shrink-0" />
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          {phase === 'loading' && (
            <div className="text-center py-6 space-y-3">
              <Loader2 className="w-12 h-12 text-[#00C2A8] animate-spin mx-auto" />
              <h2 className="font-display font-black text-lg text-[#071A3E] dark:text-white">
                Vérification sécurisée du paiement Stripe...
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                Nous confirmons la transaction auprès de Stripe et activons votre abonnement.
              </p>
            </div>
          )}

          {phase === 'success' && paidInfo && (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border-2 border-emerald-400 flex items-start gap-3">
                <CheckCircle2 className="w-8 h-8 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white text-[10px] font-black uppercase">
                    <BadgeCheck className="w-3.5 h-3.5" />
                    Paiement confirmé · Compte ACTIF
                  </div>
                  <h2 className="font-display font-black text-xl text-[#071A3E] dark:text-white">
                    Merci ! Votre abonnement NAYOpro est activé.
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                    Votre profil est désormais actif automatiquement sans attente de validation manuelle.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <p className="text-slate-500 font-bold">Formule activée</p>
                  <p className="font-display font-black text-sm text-[#071A3E] dark:text-white mt-0.5">
                    {paidInfo.planLabel}
                  </p>
                </div>
                <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                  <p className="text-slate-500 font-bold">Montant payé par carte</p>
                  <p className="font-mono-num font-black text-sm text-emerald-700 dark:text-[#00C2A8] mt-0.5">
                    {paidInfo.formattedAmount}
                  </p>
                </div>
                {paidInfo.expiresAt && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <p className="text-slate-500 font-bold">Valable jusqu&apos;au</p>
                    <p className="font-mono-num font-black text-sm text-[#071A3E] dark:text-white mt-0.5">
                      {formatDateTimeExactCongo(paidInfo.expiresAt, lang).full}
                    </p>
                  </div>
                )}
                {paidInfo.receiptCode && (
                  <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                    <p className="text-slate-500 font-bold">Référence reçu NAYOpro</p>
                    <p className="font-mono-num font-black text-sm text-[#071A3E] dark:text-white mt-0.5">
                      {paidInfo.receiptCode}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-3 pt-2">
                <button
                  type="button"
                  onClick={onGoToSubscription}
                  className="flex-1 min-w-[200px] min-h-[48px] px-5 py-3 rounded-2xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-black text-sm cursor-pointer"
                >
                  Voir mon Abonnement actif
                </button>
                <button
                  type="button"
                  onClick={onGoToProfile}
                  className="flex-1 min-w-[180px] min-h-[48px] px-5 py-3 rounded-2xl bg-[#071A3E] hover:bg-[#0B2A63] text-[#FFC107] font-black text-sm cursor-pointer"
                >
                  Mon Tableau de bord
                </button>
              </div>
            </div>
          )}

          {phase === 'pending' && (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-400 flex items-start gap-3">
                <AlertTriangle className="w-7 h-7 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h2 className="font-display font-black text-lg text-[#071A3E] dark:text-white">
                    Confirmation en attente
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200">
                    {detailMsg}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                {currentUser ? (
                  <button
                    type="button"
                    onClick={() => void verifySession(true)}
                    className="flex-1 min-h-[48px] px-5 py-3 rounded-2xl bg-[#00C2A8] text-[#071A3E] font-black text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <RefreshCw className="w-4 h-4" />
                    <span>Actualiser le statut</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onGoToProfile}
                    className="flex-1 min-h-[48px] px-5 py-3 rounded-2xl bg-[#071A3E] text-[#FFC107] font-black text-sm cursor-pointer"
                  >
                    Me connecter pour vérifier
                  </button>
                )}
                <button
                  type="button"
                  onClick={onGoToSubscription}
                  className="px-5 py-3 rounded-2xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  Retour à la page Abonnement
                </button>
              </div>
            </div>
          )}

          {(phase === 'cancelled' || phase === 'error') && (
            <div className="space-y-5">
              <div className="p-5 rounded-2xl bg-red-50 dark:bg-red-950/40 border-2 border-red-300 dark:border-red-700 flex items-start gap-3">
                <XCircle className="w-8 h-8 text-red-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <h2 className="font-display font-black text-lg text-red-900 dark:text-red-200">
                    {phase === 'cancelled'
                      ? 'Paiement par carte annulé'
                      : 'Paiement par carte non confirmé'}
                  </h2>
                  <p className="text-xs sm:text-sm text-red-800 dark:text-red-100 leading-relaxed">
                    {detailMsg}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={onGoToSubscription}
                  className="flex-1 min-w-[200px] min-h-[48px] px-5 py-3 rounded-2xl bg-[#071A3E] hover:bg-[#0B2A63] text-[#FFC107] font-black text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <CreditCard className="w-4 h-4" />
                  <span>Réessayer le paiement par carte</span>
                </button>
                <button
                  type="button"
                  onClick={onGoHome}
                  className="px-5 py-3 rounded-2xl border border-slate-300 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Accueil</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
