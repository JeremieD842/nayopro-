import React from 'react';
import type { PaymentOperator } from '../types.ts';
import { useLanguage, tx } from '../lib/i18n.tsx';

export interface PaymentMethodsPanelProps {
  selected?: PaymentOperator;
  onSelect?: (op: PaymentOperator) => void;
  includeCash?: boolean;
  cashLabel?: string;
  compact?: boolean;
  showPlans?: boolean;
}

export const PaymentLogoSvg: React.FC<{ operator: PaymentOperator; className?: string }> = ({
  operator,
  className = 'w-9 h-6',
}) => {
  switch (operator) {
    case 'Orange Money':
      return (
        <svg viewBox="0 0 64 40" className={className} aria-label="Orange Money">
          <rect width="64" height="40" rx="6" fill="#FF7900" />
          <rect x="6" y="8" width="22" height="22" rx="3" fill="#111111" />
          <circle cx="44" cy="19" r="9" fill="#FFFFFF" opacity="0.95" />
          <text x="44" y="22.5" textAnchor="middle" fontSize="9" fontWeight="900" fill="#FF7900">
            OM
          </text>
        </svg>
      );
    case 'Airtel Money':
      return (
        <svg viewBox="0 0 64 40" className={className} aria-label="Airtel Money">
          <rect width="64" height="40" rx="6" fill="#E40000" />
          <path
            d="M22 28c-6 0-10-4-10-9.5S16.5 9 23.5 9c5.2 0 9.5 3 10.5 7.5-2.8-2.2-6.5-2.6-9.4-1.2-3.2 1.5-4.7 5.2-3.4 8.3 1 2.4 3.5 3.6 6.8 4.4z"
            fill="#FFFFFF"
          />
          <text x="45" y="24" textAnchor="middle" fontSize="10" fontWeight="900" fill="#FFFFFF">
            AM
          </text>
        </svg>
      );
    case 'M-Pesa':
      return (
        <svg viewBox="0 0 64 40" className={className} aria-label="M-Pesa">
          <rect width="64" height="40" rx="6" fill="#00A859" />
          <rect x="8" y="9" width="16" height="22" rx="3" fill="#FFFFFF" />
          <rect x="11" y="13" width="10" height="12" rx="1" fill="#00A859" />
          <text x="43" y="24" textAnchor="middle" fontSize="10" fontWeight="900" fill="#FFFFFF">
            M-PESA
          </text>
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 64 40" className={className} aria-label="Cash">
          <rect width="64" height="40" rx="6" fill="#047857" />
          <rect x="8" y="9" width="48" height="22" rx="3" fill="none" stroke="#FFFFFF" strokeWidth="2" />
          <text x="32" y="24" textAnchor="middle" fontSize="10" fontWeight="900" fill="#FFFFFF">
            CASH
          </text>
        </svg>
      );
  }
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
}) => {
  const { lang, t } = useLanguage();
  const operators: Array<{ id: PaymentOperator; label: string; sub: string }> = [
    { id: 'Orange Money', label: 'Orange Money', sub: 'Mobile Money RDC (CDF)' },
    { id: 'Airtel Money', label: 'Airtel Money', sub: 'Mobile Money RDC (CDF)' },
    { id: 'M-Pesa', label: 'M-Pesa', sub: 'Vodacom RDC (CDF)' },
  ];

  if (includeCash) {
    operators.push({
      id: 'Cash après livraison',
      label: cashLabel || tx(lang, 'Cash après livraison', 'Mbongo na bokabi', 'Cash on delivery', 'Taslimu baada ya kupokea'),
      sub: tx(lang, 'Paiement sur place', 'Futa na esika', 'Pay on site', 'Malipo papo hapo'),
    });
  }

  return (
    <div className="space-y-3">
      {showPlans && <MonetizationTiersStrip />}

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
            const Wrapper = onSelect ? 'button' : 'div';
            return (
              <Wrapper
                key={op.id}
                {...(onSelect
                  ? {
                      type: 'button' as const,
                      onClick: () => onSelect(op.id),
                    }
                  : {})}
                className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-colors ${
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
              </Wrapper>
            );
          })}
        </div>
      </div>
    </div>
  );
};
