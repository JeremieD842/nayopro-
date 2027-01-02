import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BadgeCheck,
  Check,
  Clock,
  Copy,
  Download,
  FileText,
  Lock,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { formatSpaced } from '../lib/currency.tsx';
import { PaymentLogo } from './PaymentLogo.tsx';
import {
  SUBSCRIPTION_PLANS,
  SUBSCRIPTION_SYSTEM_EVENT,
  computeExactRemaining,
  downloadInvoiceAsPng,
  formatExactSubDateTime,
  formatInvoiceText,
  getFourPlanPrice,
  getManualSubscriptionRequests,
  getPawaPayConfig,
  getUserSubscriptionForUser,
  getUserSubscriptionInvoices,
  normalizePhoneKey,
  type SubscriptionInvoice,
  type SubscriptionPlanId,
} from '../lib/subscriptionSystem.ts';
import { resolveEffectiveSubscription } from '../lib/effectiveSubscription.ts';
import type { AccountCategory, ExpertProfile, UserAccount } from '../types.ts';
import { useLanguage, tx } from '../lib/i18n.tsx';

interface SubscriptionStatusWidgetProps {
  currentUser?: UserAccount | null;
  currentProvider?: ExpertProfile | null;
  onRenewSubscription: (planId?: SubscriptionPlanId) => void;
  compact?: boolean;
  showInvoices?: boolean;
  contextLabel?: string;
}

export const SubscriptionStatusWidget: React.FC<SubscriptionStatusWidgetProps> = ({
  currentUser,
  currentProvider,
  onRenewSubscription,
  compact = false,
  showInvoices = false,
  contextLabel,
}) => {
  const { lang } = useLanguage();
  const [tick, setTick] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setTick((t) => t + 1);
    window.addEventListener(SUBSCRIPTION_SYSTEM_EVENT, refresh);
    const timer = window.setInterval(refresh, 1000);
    return () => {
      window.removeEventListener(SUBSCRIPTION_SYSTEM_EVENT, refresh);
      window.clearInterval(timer);
    };
  }, []);

  void tick;

  const accountCat: AccountCategory =
    (currentUser as any)?.role === 'ENTREPRISE'
      ? 'ENTREPRISE'
      : (currentUser as any)?.role === 'FOURNISSEUR' || (currentUser as any)?.accountType === 'FOURNISSEUR'
        ? 'FOURNISSEUR'
        : (currentUser as any)?.role === 'VENDEUR' || (currentUser as any)?.accountType === 'VENDEUR'
          ? 'VENDEUR'
          : 'EXPERT';

  const effectiveSub = resolveEffectiveSubscription(currentUser, currentProvider);
  const localActiveSub = effectiveSub.localFallbackRecord || getUserSubscriptionForUser(currentUser);
  const activeSub =
    effectiveSub.status === 'ACTIF' || effectiveSub.status === 'EXPIRÉ'
      ? {
          id: localActiveSub?.id || `srv-${currentProvider?.id || currentUser?.id || 'sub'}`,
          planId: (localActiveSub?.planId || (effectiveSub.category === 'A' ? '1S' : effectiveSub.category === 'B' ? '1S' : '1M')) as SubscriptionPlanId,
          planLabel:
            localActiveSub?.planLabel ||
            (effectiveSub.category === 'A'
              ? '1 Semaine (Cat. A)'
              : effectiveSub.category === 'B'
                ? '15 Jours (Cat. B)'
                : '1 Mois (Cat. C)'),
          amountCdf: localActiveSub?.amountCdf || 0,
          activatedAt: effectiveSub.startAt || localActiveSub?.activatedAt || new Date().toISOString(),
          expiresAt: effectiveSub.endAt || localActiveSub?.expiresAt || '',
        }
      : null;
  const pawapayCfg = getPawaPayConfig();

  const pendingReq = !effectiveSub.isActive && currentUser
    ? getManualSubscriptionRequests().find((r) => {
        if (r.status !== 'EN ATTENTE DE VÉRIFICATION') return false;
        if (r.userId === currentUser.id) return true;
        const pKey = normalizePhoneKey(currentUser.phone);
        const rKey = normalizePhoneKey(r.userPhone);
        return Boolean(pKey && rKey && pKey === rKey);
      })
    : undefined;

  const invoices: SubscriptionInvoice[] = showInvoices ? getUserSubscriptionInvoices(currentUser) : [];
  const remaining = activeSub?.expiresAt ? computeExactRemaining(activeSub.expiresAt) : null;
  const isExpiredOrBlocked = Boolean(effectiveSub.isExpired || (activeSub && activeSub.expiresAt && remaining?.expired));

  const handleCopyInvoice = (inv: SubscriptionInvoice) => {
    const text = formatInvoiceText(inv);
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text).then(() => {
        setCopiedId(inv.id);
        window.setTimeout(() => setCopiedId(null), 2200);
      });
    }
  };

  return (
    <section
      aria-label="Système Abonnement NAYO PRO"
      className="rounded-3xl border-2 border-[#071A3E]/15 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm overflow-hidden"
    >
      {/* En-tête Statut Abonnement */}
      <div className="bg-gradient-to-r from-[#071A3E] via-[#0B2A63] to-[#071A3E] text-white px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-[#FFC107] text-[#071A3E] text-[10px] font-black uppercase tracking-wider">
              <Sparkles className="w-3 h-3" />
              {tx(lang, 'Abonnement NAYO PRO', 'Abonnement NAYO PRO', 'NAYO PRO Subscription', 'Suscripción NAYO PRO')} {contextLabel ? `· ${contextLabel}` : ''}
            </span>
            <span className="text-[11px] font-bold text-[#00C2A8]">
              {pawapayCfg.mode === 'PAWAPAY_AUTO'
                ? tx(lang, 'PawaPay Automatique (N°1)', 'PawaPay Automatique (N°1)', 'Automatic PawaPay (#1)', 'PawaPay Automático (N°1)')
                : tx(lang, 'Paiement M-Pesa / Orange / Airtel (Secours Manuel)', 'Paiement M-Pesa / Orange / Airtel', 'Manual Mobile Money Backup', 'Pago M-Pesa / Orange / Airtel')}
            </span>
          </div>
          <p className="font-display font-black text-sm sm:text-base text-white">
            {tx(
              lang,
              '4 Formules Exactes : 1 Jour (24h) · 4 Jours · 1 Semaine (7J) · 1 Mois (30J)',
              'Formules 4 : 1 Mokolo · 4 Mikolo · 1 Mpɔtɔ · 1 Sanza',
              '4 Exact Plans: 1 Day (24h) · 4 Days · 1 Week (7D) · 1 Month (30D)',
              '4 Planes Exactos: 1 Día (24h) · 4 Días · 1 Semana (7D) · 1 Mes (30D)'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onRenewSubscription(activeSub?.planId || '1S')}
          className="px-4 py-2.5 rounded-xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] font-black text-xs sm:text-sm inline-flex items-center gap-2 shadow-md transition-colors shrink-0 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4" />
          <span>{tx(lang, 'RENOUVELER', 'BONGISA', 'RENEW', 'RENOVAR')}</span>
        </button>
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        {/* Bandeau Statut Actuel : Activé le · Expire le · Temps restant */}
        {currentUser ? (
          activeSub ? (
            <div
              className={`rounded-2xl border p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 ${
                isExpiredOrBlocked
                  ? 'bg-red-50 dark:bg-red-950/40 border-red-300 dark:border-red-700 text-red-950 dark:text-red-100'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700 text-emerald-950 dark:text-emerald-100'
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  {isExpiredOrBlocked ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-red-600 text-white text-[10px] font-black">
                      <Lock className="w-3 h-3" />
                      {tx(lang, 'EXPIRÉ — BLOQUÉ AUTOMATIQUEMENT', 'ESILI — EKANGAMI', 'EXPIRED — AUTOMATICALLY LOCKED', 'EXPIRADO — BLOQUEADO')}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-emerald-600 text-white text-[10px] font-black">
                      <BadgeCheck className="w-3 h-3" />
                      {tx(lang, 'ABONNEMENT ACTIF', 'ABONNEMENT EZALI', 'ACTIVE SUBSCRIPTION', 'SUSCRIPCIÓN ACTIVA')} · {activeSub.planLabel}
                    </span>
                  )}
                  {activeSub.amountCdf > 0 && (
                    <span className="text-xs font-mono-num font-bold opacity-85">
                      {formatSpaced(activeSub.amountCdf)} CDF
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-xs font-mono-num">
                  <div className="rounded-xl bg-white/80 dark:bg-slate-900/70 px-3 py-1.5 border border-black/5">
                    <span className="block text-[10px] font-sans font-bold uppercase opacity-70">
                      {tx(lang, 'Activé le', 'Efungwaki na', 'Activated on', 'Activado el')}
                    </span>
                    <strong className="font-black">{activeSub.activatedAt ? formatExactSubDateTime(activeSub.activatedAt) : '—'}</strong>
                  </div>
                  <div className="rounded-xl bg-white/80 dark:bg-slate-900/70 px-3 py-1.5 border border-black/5">
                    <span className="block text-[10px] font-sans font-bold uppercase opacity-70">
                      {tx(lang, 'Expire le', 'Esila na', 'Expires on', 'Expira el')}
                    </span>
                    <strong className="font-black">{activeSub.expiresAt ? formatExactSubDateTime(activeSub.expiresAt) : '—'}</strong>
                  </div>
                  <div className="rounded-xl bg-white/80 dark:bg-slate-900/70 px-3 py-1.5 border border-black/5">
                    <span className="block text-[10px] font-sans font-bold uppercase opacity-70">
                      {tx(lang, 'Temps restant', 'Ntango etikala', 'Time remaining', 'Tiempo restante')}
                    </span>
                    <strong className={`font-black ${isExpiredOrBlocked ? 'text-red-600' : 'text-emerald-700 dark:text-emerald-300'}`}>
                      {remaining?.label || (isExpiredOrBlocked ? tx(lang, 'Expiré', 'Esili', 'Expired', 'Expirado') : tx(lang, 'Actif', 'Ezali', 'Active', 'Activo'))}
                    </strong>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onRenewSubscription(activeSub.planId)}
                className={`px-4 py-2.5 rounded-xl font-black text-xs shrink-0 inline-flex items-center justify-center gap-2 shadow-sm cursor-pointer ${
                  isExpiredOrBlocked
                    ? 'bg-red-600 hover:bg-red-700 text-white'
                    : 'bg-[#071A3E] hover:bg-[#0B2A63] text-[#FFC107]'
                }`}
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{isExpiredOrBlocked ? tx(lang, 'RENOUVELER MAINTENANT', 'BONGISA SIKOYO', 'RENEW NOW', 'RENOVAR AHORA') : tx(lang, 'RENOUVELER', 'BONGISA', 'RENEW', 'RENOVAR')}</span>
              </button>
            </div>
          ) : pendingReq ? (
            <div className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="space-y-1">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-lg bg-amber-500 text-[#071A3E] text-[10px] font-black uppercase">
                  <Clock className="w-3 h-3" />
                  {tx(lang, 'EN ATTENTE DE VÉRIFICATION', 'EZALI KOZELA', 'PENDING VERIFICATION', 'PENDIENTE DE VERIFICACIÓN')}
                </span>
                <p className="font-bold text-amber-950 dark:text-amber-100 flex items-center gap-1.5 flex-wrap">
                  <span>{pendingReq.planLabel} · {formatSpaced(pendingReq.amountCdf)} CDF · {tx(lang, 'Réf :', 'Réf :', 'Ref:', 'Ref:')}</span>
                  <span className="font-mono-num">{pendingReq.smsReference}</span>
                  <span className="inline-flex items-center gap-1">
                    <PaymentLogo operator={pendingReq.operator} size="sm" />
                    <span>({pendingReq.operator})</span>
                  </span>
                </p>
                <p className="text-[11px] text-amber-800 dark:text-amber-200">
                  {tx(
                    lang,
                    'L’Administrateur vérifie votre référence SMS. Dès qu’il clique sur ACTIVER, votre durée exacte démarre immédiatement avec votre facture.',
                    'Bakambi bazali kotala reference na yo.',
                    'The Administrator is verifying your SMS reference. Once activated, your exact duration starts immediately with your receipt.',
                    'El Administrador está verificando su referencia SMS.'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onRenewSubscription(pendingReq.planId)}
                className="px-3.5 py-2 rounded-xl bg-[#071A3E] text-white font-black text-xs cursor-pointer"
              >
                {tx(lang, 'Voir Abonnement', 'Tala Abonnement', 'View Subscription', 'Ver Suscripción')}
              </button>
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0" />
                <div>
                  <p className="font-black text-[#071A3E] dark:text-white">
                    {tx(lang, 'Aucun abonnement actif pour', 'Abonnement ezali te mpo na', 'No active subscription for', 'Ninguna suscripción activa para')} {currentUser.name}
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    {tx(
                      lang,
                      'Activé le : — · Expire le : — · Temps restant : 0h 00m (Choisissez 1 Jour 24h, 4 Jours, 1 Semaine ou 1 Mois)',
                      'Abonnement ezali te',
                      'Activated on: — · Expires on: — · Time remaining: 0h 00m',
                      'Activado el: — · Expira el: —'
                    )}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onRenewSubscription('1S')}
                className="px-4 py-2 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-black text-xs cursor-pointer"
              >
                {tx(lang, 'RENOUVELER / ACTIVER', 'BONGISA / FUNGOLA', 'RENEW / ACTIVATE', 'RENOVAR / ACTIVAR')}
              </button>
            </div>
          )
        ) : (
          <div className="rounded-2xl border border-[#00C2A8]/35 bg-[#00C2A8]/10 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-bold text-[#071A3E] dark:text-slate-100">
              {tx(
                lang,
                "Durées exactes à la seconde près (Ex : activé aujourd'hui à 14h00 → expire demain à 14h00 pour 1 Jour 24h).",
                'Ntango ya sikisiki (Ndakisa: lelo 14h00 → lobi 14h00 mpo na 1 Mokolo 24h).',
                'Exact durations to the second (e.g. activated today at 2:00 PM → expires tomorrow at 2:00 PM for 1 Day 24h).',
                'Muda kamili kwa sekunde (Mfano: imewashwa leo saa 8:00 → itaisha kesho saa 8:00).'
              )}
            </span>
            <button
              type="button"
              onClick={() => onRenewSubscription('1S')}
              className="px-3.5 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] font-black text-xs cursor-pointer"
            >
              {tx(lang, 'RENOUVELER', 'BONGISA', 'RENEW', 'RENOVAR')}
            </button>
          </div>
        )}

        {/* Grille des 4 Abonnements : 1 Jour (24h), 4 Jours, 1 Semaine (7J), 1 Mois (30J) */}
        <div className={`grid grid-cols-2 ${compact ? 'lg:grid-cols-4' : 'sm:grid-cols-4'} gap-2.5`}>
          {SUBSCRIPTION_PLANS.map((plan) => {
            const price = getFourPlanPrice(accountCat, plan.id);
            const isCurrentPlan = activeSub?.planId === plan.id && !isExpiredOrBlocked;
            const planLabelLocalized =
              plan.id === '1J'
                ? tx(lang, '1 Jour (24h)', '1 Mokolo (24h)', '1 Day (24h)', 'Siku 1 (24h)')
                : plan.id === '4J'
                  ? tx(lang, '4 Jours', '4 Mikolo', '4 Days', 'Siku 4')
                  : plan.id === '1S'
                    ? tx(lang, '1 Semaine (7J)', '1 Mpɔtɔ (7J)', '1 Week (7D)', 'Wiki 1 (7S)')
                    : plan.id === '1M'
                      ? tx(lang, '1 Mois (30J)', '1 Sanza (30J)', '1 Month (30D)', 'Mwezi 1 (30S)')
                      : plan.label;
            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => onRenewSubscription(plan.id)}
                className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                  isCurrentPlan
                    ? 'border-[#00C2A8] bg-[#00C2A8]/10 ring-2 ring-[#00C2A8]/40'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:border-[#FFC107]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107]">
                    {plan.id}
                  </span>
                  <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                    {plan.durationHours}{tx(lang, 'h exactes', 'h sikisiki', 'h exact', 'h kamili')}
                  </span>
                </div>
                <p className="font-display font-black text-xs sm:text-sm text-[#071A3E] dark:text-white leading-tight">
                  {planLabelLocalized}
                </p>
                <div className="flex items-center justify-between gap-1 pt-1">
                  <span className="font-mono-num font-black text-sm text-emerald-700 dark:text-[#00C2A8]">
                    {formatSpaced(price)} CDF
                  </span>
                  <span className="text-[10px] font-black text-[#071A3E] dark:text-[#FFC107] underline">
                    {tx(lang, 'RENOUVELER →', 'BONGISA →', 'RENEW →', 'RENOVAR →')}
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Mes Factures Officielles (Profil & Wallet) */}
        {showInvoices && (
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-black text-xs sm:text-sm text-[#071A3E] dark:text-white flex items-center gap-1.5 uppercase">
                <FileText className="w-4 h-4 text-[#00C2A8]" />
                <span>{tx(lang, "Mes Factures d'Abonnement", 'Ba Factures ya Abonnement', 'My Subscription Invoices', 'Ankara Zangu za Usajili')} ({invoices.length})</span>
              </h3>
            </div>

            {invoices.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3">
                {tx(lang, 'Aucune facture générée pour le moment. Votre facture officielle apparaîtra automatiquement dès activation de votre abonnement.', 'Facture moko ezali nanu te.', 'No invoice generated yet. Your official receipt will appear automatically once your subscription is activated.', 'Hakuna ankara iliyotolewa bado.')}
              </p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {invoices.slice(0, 6).map((inv) => (
                  <div
                    key={inv.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num font-black text-[#071A3E] dark:text-[#FFC107]">
                        {inv.invoiceNumber}
                      </span>
                      <span className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-[10px] font-black">
                        {formatSpaced(inv.amountCdf)} CDF
                      </span>
                    </div>
                    <div className="space-y-0.5 text-[11px] text-slate-700 dark:text-slate-300">
                      <p>
                        <strong>{tx(lang, 'Nom :', 'Kombo :', 'Name:', 'Jina:')}</strong> {inv.userName} ({inv.userPhone})
                      </p>
                      <p>
                        <strong>{tx(lang, 'Abonnement :', 'Abonnement :', 'Subscription:', 'Usajili:')}</strong> {inv.planLabel}
                      </p>
                      <p className="font-mono-num">
                        <strong>{tx(lang, 'Activé le :', 'Efungwaki na :', 'Activated on:', 'Imewashwa tarehe:')}</strong> {formatExactSubDateTime(inv.activatedAt)}
                      </p>
                      <p className="font-mono-num">
                        <strong>{tx(lang, 'Expire le :', 'Esila na :', 'Expires on:', 'Inaisha tarehe:')}</strong> {formatExactSubDateTime(inv.expiresAt)}
                      </p>
                      <p className="font-mono-num text-[10px] opacity-80 flex items-center gap-1.5">
                        <span>{tx(lang, 'Réf :', 'Réf :', 'Ref:', 'Ref:')} {inv.transactionRef} ·</span>
                        <PaymentLogo operator={inv.operator} size="sm" />
                        <span>{inv.operator}</span>
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => handleCopyInvoice(inv)}
                        className="flex-1 min-w-[110px] py-2 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 font-black text-[11px] text-[#071A3E] dark:text-white inline-flex items-center justify-center gap-1.5 hover:border-[#00C2A8] cursor-pointer"
                      >
                        {copiedId === inv.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{copiedId === inv.id ? tx(lang, 'Copié ✓', 'Ekopami ✓', 'Copied ✓', 'Imenakiliwa ✓') : tx(lang, 'Copier Facture', 'Kopia Facture', 'Copy Invoice', 'Nakili Ankara')}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadInvoiceAsPng(inv)}
                        className="flex-1 min-w-[130px] py-2 px-3 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] font-black text-[11px] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>{tx(lang, 'Télécharger Image', 'Kamata Image', 'Download Image', 'Pakua Picha')}</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
