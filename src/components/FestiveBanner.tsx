import React from 'react';
import type {
  FestiveAnnouncementConfig,
  FestiveColorTheme,
  FestiveEventType,
} from '../lib/adminLiveBridge.ts';
import { translateDynamicContent, tx, useLanguage } from '../lib/i18n.tsx';

export const FESTIVE_TYPE_OPTIONS: Array<{
  value: FestiveEventType;
  label: string;
  leftIcon: string;
  rightIcon: string;
  leftAnim: string;
  rightAnim: string;
}> = [
  {
    value: 'NOEL',
    label: 'Noël',
    leftIcon: '🎄',
    rightIcon: '❄️',
    leftAnim: 'animate-festive-sway',
    rightAnim: 'animate-festive-float',
  },
  {
    value: 'NOUVEL_AN',
    label: 'Nouvel An',
    leftIcon: '⭐',
    rightIcon: '🎆',
    leftAnim: 'animate-festive-float',
    rightAnim: 'animate-festive-sway',
  },
  {
    value: 'ANNIVERSAIRE',
    label: 'Anniversaire',
    leftIcon: '🎂',
    rightIcon: '🎉',
    leftAnim: 'animate-festive-float',
    rightAnim: 'animate-festive-sway',
  },
  {
    value: 'ANNONCE_SIMPLE',
    label: 'Annonce simple',
    leftIcon: '📢',
    rightIcon: '✨',
    leftAnim: 'animate-festive-sway',
    rightAnim: 'animate-festive-float',
  },
];

export const FESTIVE_COLOR_OPTIONS: Array<{
  value: FestiveColorTheme;
  label: string;
  swatchClass: string;
  bannerClass: string;
  textClass: string;
}> = [
  {
    value: 'BLEU_NAYOPRO',
    label: 'Bleu NAYOpro',
    swatchClass: 'bg-[#071A3E]',
    bannerClass: 'bg-gradient-to-r from-[#071A3E] via-[#0B2D66] to-[#1490A8] border-[#00C2A8]/70',
    textClass: 'text-white',
  },
  {
    value: 'ROUGE_NOEL',
    label: 'Rouge Noël',
    swatchClass: 'bg-[#B91C1C]',
    bannerClass: 'bg-gradient-to-r from-[#7F1D1D] via-[#B91C1C] to-[#071A3E] border-[#FFC107]/80',
    textClass: 'text-white',
  },
  {
    value: 'OR_NOUVEL_AN',
    label: 'Or Nouvel An',
    swatchClass: 'bg-[#FFC107]',
    bannerClass: 'bg-gradient-to-r from-[#FDE68A] via-[#FFC107] to-[#F59E0B] border-[#071A3E]/30',
    textClass: 'text-[#071A3E]',
  },
  {
    value: 'VERT',
    label: 'Vert',
    swatchClass: 'bg-[#059669]',
    bannerClass: 'bg-gradient-to-r from-[#065F46] via-[#059669] to-[#00C2A8] border-[#FFC107]/70',
    textClass: 'text-white',
  },
];

interface FestiveBannerProps {
  config: FestiveAnnouncementConfig;
  /** Mode aperçu dans Admin : affiche même si désactivé si forceShow est true */
  forceShow?: boolean;
  /** Classe additionnelle pour le conteneur */
  className?: string;
}

export const FestiveBanner: React.FC<FestiveBannerProps> = ({
  config,
  forceShow = false,
  className = '',
}) => {
  const { lang } = useLanguage();
  const cleanText = (config.text || '').trim();
  if (!forceShow && (!config.enabled || !cleanText)) {
    return null;
  }

  const typeMeta =
    FESTIVE_TYPE_OPTIONS.find((opt) => opt.value === config.type) || FESTIVE_TYPE_OPTIONS[3];
  const colorMeta =
    FESTIVE_COLOR_OPTIONS.find((opt) => opt.value === config.color) || FESTIVE_COLOR_OPTIONS[0];

  const displayText = cleanText
    ? translateDynamicContent(cleanText, lang)
    : tx(
        lang,
        'Aperçu de votre annonce de fête NAYOpro',
        'Elakiseli ya nsango ya fɛti na yo NAYOpro',
        'Preview of your NAYOpro festive announcement',
        'Mwonekano wa tangazo lako la sherehe NAYOpro'
      );

  return (
    <div
      role="status"
      aria-live="polite"
      className={`animate-festive-glow inline-flex items-center justify-center gap-2 rounded-xl border-2 px-3 py-1.5 shadow-sm max-w-full overflow-hidden ${colorMeta.bannerClass} ${colorMeta.textClass} ${className}`}
    >
      <span aria-hidden="true" className={`text-sm sm:text-base shrink-0 leading-none ${typeMeta.leftAnim}`}>
        {typeMeta.leftIcon}
      </span>
      <span className="text-[11px] sm:text-xs font-extrabold tracking-tight leading-snug text-center break-words line-clamp-2 min-w-0">
        {displayText}
      </span>
      <span aria-hidden="true" className={`text-sm sm:text-base shrink-0 leading-none ${typeMeta.rightAnim}`}>
        {typeMeta.rightIcon}
      </span>
    </div>
  );
};
