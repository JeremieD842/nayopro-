import React, { useState } from 'react';
import type { PaymentOperator } from '../types.ts';
import { useLanguage, tx } from '../lib/i18n.tsx';
import {
  ORANGE_MONEY_LOGO_PATH,
  MPESA_LOGO_PATH,
  AIRTEL_MONEY_LOGO_PATH,
  CASH_WALLET_LOGO_PATH,
  PaymentLogo
} from './PaymentLogo.tsx';
import { Copy, X, CheckCircle2, ShieldCheck, ArrowRight, CreditCard } from 'lucide-react';
import { formatSpaced } from '../lib/currency.tsx';

export interface PaymentMethodsPanelProps {
  selected?: PaymentOperator;
  onSelect?: (op: PaymentOperator) => void;
  includeCash?: boolean;
  cashLabel?: string;
  compact?: boolean;
  showPlans?: boolean;
  allowPaymentCase?: boolean;
}

export const PaymentLogoSvg: React.FC<{ operator: PaymentOperator | string; className?: string }> = ({
  operator,
  className = 'w-9 h-6',
}) => {
  if (operator === 'Orange Money') {
    return (
      <img
        src={ORANGE_MONEY_LOGO_PATH}
        alt="Orange Money"
        className={`${className} object-contain rounded bg-white p-0.5 border border-orange-200 shrink-0`}
      />
    );
  }

  if (operator === 'M-Pesa') {
    return (
      <img
        src={MPESA_LOGO_PATH}
        alt="M-Pesa"
        className={`${className} object-contain rounded bg-white p-0.5 border border-red-200 shrink-0`}
      />
    );
  }

  if (operator === 'Airtel Money') {
    return (
      <img
        src={AIRTEL_MONEY_LOGO_PATH}
        alt="Airtel Money"
        className={`${className} object-contain rounded bg-white p-0.5 border border-red-200 shrink-0`}
      />
    );
  }

  if (operator === 'Carte Bancaire (Stripe)') {
    return (
      <div
        className={`${className} rounded bg-[#071A3E] text-[#FFC107] border border-[#00C2A8]/50 flex items-center justify-center shrink-0`}
      >
        <CreditCard className="w-4 h-4" />
      </div>
    );
  }

  return (
    <img
      src={CASH_WALLET_LOGO_PATH}
      alt="Cash Wallet"
      className={`${className} object-cover rounded border border-cyan-300 shrink-0`}
    />
  );
};

export const MonetizationTiersStrip: React.FC = () => {
  const { t } = useLanguage();
  const tiers = [
    { label: t.planFreeLabel, tone: 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700' },
    { label: t.planExpertLabel, tone: 'bg-[#071A3E] text-white border-[#071A3E]' },
    { label: t.planShopLabel, tone: 'bg-[#FFC107] text-[#071A3E] border-amber-400' },
    { label: `${t.planPartnerWeekLabel} · ${t.planPartnerMonthLabel}`, tone: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-900 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800' },
    { label: t.planCommissionLabel, tone: 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700' },
  ];
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
      {tiers.map((tier) => (
        <div
          key={tier.label}
          className={`px-3 py-2 rounded-xl border text-xs font-extrabold leading-snug ${tier.tone}`}
        >
          {tier.label}
        </div>
      ))}
    </div>
  );
};

export const PaymentMethodsPanel: React.FC<PaymentMethodsPanelProps> = ({
  selected,
  onSelect,
  includeCash = false,
  cashLabel,
  compact = false,
  showPlans = false,
  allowPaymentCase = true,
}) => {
  const { lang, t } = useLanguage();

  // Modal case de paiement state
  const [activeModalOp, setActiveModalOp] = useState<PaymentOperator | null>(null);
  const [modalAction, setModalAction] = useState<'Abonnement' | 'Achat' | 'Vendre'>('Abonnement');
  const [modalCurrency, setModalCurrency] = useState<'CDF' | 'USD'>('CDF');
  const [refInput, setRefInput] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [copiedNumber, setCopiedNumber] = useState(false);
  const [submitSuccess, setSubmitSuccess] = useState(false);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const SHOW_STRIPE_CARD_OPTION = false;
  // Subtitle is strictly "Mobile Money" (not "Mobile Money RDC")
  const operators: Array<{ id: PaymentOperator; label: string; sub: string }> = [
    { id: 'Orange Money', label: 'Orange Money', sub: 'Mobile Money' },
    { id: 'Airtel Money', label: 'Airtel Money', sub: 'Mobile Money' },
    { id: 'M-Pesa', label: 'M-Pesa', sub: 'Mobile Money' },
    ...(SHOW_STRIPE_CARD_OPTION
      ? [
          {
            id: 'Carte Bancaire (Stripe)' as PaymentOperator,
            label: tx(
              lang,
              'Carte Bancaire (Stripe)',
              'Karte ya Banki (Stripe)',
              'Bank Card (Stripe)',
              'Kadi ya Benki (Stripe)'
            ),
            sub: 'USD / EUR · Diaspora',
          },
        ]
      : []),
  ];

  if (includeCash) {
    operators.push({
      id: 'Cash après livraison',
      label: cashLabel || tx(lang, 'Cash après livraison', 'Mbongo na bokabi', 'Cash on delivery', 'Taslimu baada ya kupokea'),
      sub: tx(lang, 'Paiement sur place', 'Futa na esika', 'Pay on site', 'Malipo papo hapo'),
    });
  }

  // Official Founder Numbers
  const officialFounderNumbers: Record<string, { phone: string; name: string }> = {
    'M-Pesa': { phone: '+243 82 13 38 794', name: 'GADI EZRA / NAYOPRO Direction' },
    'Orange Money': { phone: '+243 85 35 96 856', name: 'Jérémie D. — Fondateur & CEO de NAYOpro' },
    'Airtel Money': { phone: '+243 99 91 23 456', name: 'NAYOPRO / Direction Générale' },
    'Cash après livraison': { phone: '+243 85 35 96 856', name: 'Siège NAYO PRO - Kinshasa Gombe' },
  };

  const handleOperatorClick = (opId: PaymentOperator) => {
    setAuthNotice(null);
    if (onSelect) {
      onSelect(opId);
    }

    if (!allowPaymentCase) return;

    // Check if user is registered
    const storedUserRaw = typeof window !== 'undefined' ? localStorage.getItem('nayopro_user_account') : null;
    const hasRegisteredUser = Boolean(storedUserRaw && storedUserRaw !== 'null');

    if (!hasRegisteredUser) {
      setAuthNotice(
        tx(
          lang,
          "Tu n'es pas encore inscrit. Inscris-toi d'abord en tant que client, après tu pourras choisir Abonnement / Achat / Vendre.",
          "Okomami nanu te. Koma liboso lokola client, sima okoki kopona Abonnement / Kosomba / Koteka.",
          "You are not registered yet. Sign up as a client first, then you can choose Subscription / Buy / Sell.",
          "Hujajisajili bado. Jisajili kwanza kama mteja, kisha unaweza kuchagua Usajili / Nunua / Uza."
        )
      );
      if (typeof window !== 'undefined') {
        window.location.hash = '#profil';
        window.dispatchEvent(new CustomEvent('nayopro_goto_register'));
      }
      return;
    }

    if (opId === 'Carte Bancaire (Stripe)') {
      if (typeof window !== 'undefined') {
        window.location.hash = '#abonnement';
      }
      return;
    }

    // User is registered, open Payment Case
    setActiveModalOp(opId);
    setSubmitSuccess(false);
    setModalError(null);
    setRefInput('');
  };

  const handleCopyNumber = (phone: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(phone).then(() => {
        setCopiedNumber(true);
        setTimeout(() => setCopiedNumber(false), 2000);
      });
    }
  };

  return (
    <div className="space-y-3">
      {showPlans && <MonetizationTiersStrip />}

      {authNotice && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs font-bold flex items-center justify-between gap-2">
          <span>{authNotice}</span>
          <button type="button" onClick={() => setAuthNotice(null)} className="p-1 text-amber-800 hover:bg-amber-100 rounded">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div>
        <div className="text-xs font-extrabold uppercase tracking-wide text-slate-600 dark:text-slate-300 mb-2">
          {t.paymentMethodsTitle}
        </div>
        <div
          className={`grid ${
            compact ? 'grid-cols-2 sm:grid-cols-3 gap-2' : 'grid-cols-2 sm:grid-cols-3 gap-2.5'
          }`}
        >
          {operators.map((op) => {
            const isSelected = selected === op.id;
            return (
              <button
                key={op.id}
                type="button"
                onClick={() => handleOperatorClick(op.id)}
                className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'border-[#00C2A8] bg-emerald-50 dark:bg-emerald-950/60 ring-2 ring-[#00C2A8]/40'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <PaymentLogoSvg operator={op.id} className="w-10 h-7 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-black text-slate-900 dark:text-white truncate">
                    {op.label}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate">
                    {op.sub}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* CASE DE PAIEMENT MODAL (ABONNEMENT / ACHAT / VENDRE) */}
      {activeModalOp && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 shadow-2xl border-2 border-[#071A3E] my-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <PaymentLogoSvg operator={activeModalOp} className="w-10 h-7" />
                <h3 className="font-display font-black text-base text-[#071A3E] dark:text-white">
                  {tx(lang, 'Case de Paiement', 'Esika ya kofuta', 'Payment Window', 'Dirisha la Malipo')} · {activeModalOp}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveModalOp(null)}
                className="p-1 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
                aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* CHOIX : ABONNEMENT / ACHAT / VENDRE */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {tx(lang, "Type d'opération :", 'Lolenge ya mosala :', 'Operation type:', 'Aina ya muamala:')}
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {(['Abonnement', 'Achat', 'Vendre'] as const).map((act) => (
                  <button
                    key={act}
                    type="button"
                    onClick={() => setModalAction(act)}
                    className={`py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                      modalAction === act
                        ? 'bg-[#071A3E] text-[#FFC107]'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
                    }`}
                  >
                    {act === 'Abonnement'
                      ? tx(lang, 'Abonnement', 'Abonnement', 'Subscription', 'Usajili')
                      : act === 'Achat'
                        ? tx(lang, 'Achat', 'Kosomba', 'Purchase', 'Ununuzi')
                        : tx(lang, 'Vendre', 'Koteka', 'Sell', 'Uza')}
                  </button>
                ))}
              </div>
            </div>

            {/* CHOIX DE DEVISE : FRANC OU DOLLAR (INTERNATIONAL) */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                {tx(lang, 'Choix de la devise :', 'Pona mbongo :', 'Currency:', 'Sarafu:')}
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setModalCurrency('CDF')}
                  className={`py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    modalCurrency === 'CDF'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {tx(lang, 'Franc Congolais (CDF)', 'Franc Congolais (CDF)', 'Congolese Franc (CDF)', 'Faranga ya Kongo (CDF)')}
                </button>
                <button
                  type="button"
                  onClick={() => setModalCurrency('USD')}
                  className={`py-2 rounded-xl text-xs font-black transition-all cursor-pointer ${
                    modalCurrency === 'USD'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {tx(lang, 'Dollar Américain (USD)', 'Dollar Américain (USD)', 'US Dollar (USD)', 'Dola ya Marekani (USD)')}
                </button>
              </div>
            </div>

            {/* NUMÉRO OFFICIEL DE L'ADMINISTRATEUR / FONDATEUR */}
            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1.5">
              <span className="text-[10px] font-black uppercase text-[#00C2A8]">
                {tx(lang, 'Numéro Officiel Administrateur', 'Nimero ya mokambi', 'Official Admin Number', 'Namba Rasmi ya Msimamizi')} ({activeModalOp}) :
              </span>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-num font-black text-base text-[#071A3E] dark:text-white">
                  {officialFounderNumbers[activeModalOp]?.phone || '+243 85 35 96 856'}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopyNumber(officialFounderNumbers[activeModalOp]?.phone || '+243 85 35 96 856')}
                  className="px-2.5 py-1 rounded-lg bg-[#071A3E] text-[#FFC107] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedNumber ? tx(lang, 'Copié !', 'Ekopiami !', 'Copied!', 'Imenakiliwa!') : tx(lang, 'Copier', 'Kopia', 'Copy', 'Nakili')}</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500">
                {tx(lang, 'Titulaire', 'Nkolo', 'Holder', 'Mmiliki')} : {officialFounderNumbers[activeModalOp]?.name || 'Direction NAYOPRO'}
              </p>
            </div>

            {/* MONTANT & RÉFÉRENCE SMS */}
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {tx(lang, 'Montant à payer', 'Mbongo ya kofuta', 'Amount to pay', 'Kiasi cha kulipa')} ({modalCurrency}) *
                </label>
                <input
                  type="text"
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder={modalCurrency === 'CDF' ? 'Ex. 25 000 CDF' : 'Ex. 10 USD'}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs font-mono-num font-bold bg-white dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {tx(lang, 'Référence du paiement SMS *', 'Référence ya paiement SMS *', 'SMS Payment Reference *', 'Kumbukumbu ya malipo ya SMS *')}
                </label>
                <input
                  type="text"
                  value={refInput}
                  onChange={(e) => {
                    setRefInput(e.target.value);
                    if (modalError) setModalError(null);
                  }}
                  placeholder={
                    activeModalOp === 'M-Pesa'
                      ? 'Ex. DL156RYIX6L'
                      : activeModalOp === 'Orange Money'
                        ? 'Ex. CI261127.1905.C24032'
                        : 'Ex. CI261201.1003.B28614'
                  }
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-xs font-mono-num font-black uppercase bg-white dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            {modalError && (
              <div className="p-3 rounded-xl bg-red-50 text-red-700 border border-red-200 text-xs font-bold">
                {modalError}
              </div>
            )}

            {submitSuccess && (
              <div className="p-3 rounded-xl bg-emerald-50 text-emerald-900 border border-emerald-300 text-xs font-bold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{tx(lang, "Paiement transmis avec succès à l'Administrateur pour validation !", 'Paiement etindami na mokambi mpo na kondima !', 'Payment successfully submitted to the Administrator for validation!', 'Malipo yametumwa kwa Msimamizi kwa uthibitisho!')}</span>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                if (!refInput.trim()) {
                  setModalError(tx(lang, 'Veuillez saisir votre référence SMS de paiement.', 'Koma référence SMS ya paiement na yo.', 'Please enter your SMS payment reference.', 'Tafadhali weka kumbukumbu yako ya malipo ya SMS.'));
                  return;
                }
                setModalError(null);
                setSubmitSuccess(true);
                setTimeout(() => {
                  setActiveModalOp(null);
                }, 1500);
              }}
              className="w-full py-3 rounded-2xl bg-[#00C2A8] text-[#071A3E] font-black text-xs hover:bg-[#00b098] cursor-pointer shadow-md inline-flex items-center justify-center gap-2"
            >
              <span>{tx(lang, 'Valider & Transmettre', 'Ndima & Tinda', 'Confirm & Submit', 'Thibitisha & Tuma')}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
