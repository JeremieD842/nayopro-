import React from 'react';
import { useLanguage } from '../lib/i18n.tsx';

const BULLE_BLEUE_SRC = '/assets/splash/bulle-bleue.png';
const BULLE_NOIRE_SRC = '/assets/splash/bulle-noire.png';

export interface NayoLivingLogoProps {
  size?: 'splash' | 'header' | 'sm' | 'icon-only' | 'lg-icon';
  variant?: 'splash' | 'light' | 'dark';
  showText?: boolean;
  className?: string;
  disableAnimation?: boolean;
}

/**
 * Logo Vivant officiel NAYOpro :
 * - Bulle turquoise avec la roue (bulle-bleue.png)
 * - Bulle noire avec la poignée de main (bulle-noire.png)
 * - Les deux se rejoignent et forment le logo officiel
 * - Clignotement / respiration douce en continu avec halo turquoise léger
 * - À côté : nayo.PRO ("nayo" en minuscules blanches grasses, ".PRO" en majuscules turquoises)
 * - Allumage doux synchronisé
 * - En Mode Léger ou prefers-reduced-motion : logo fixe optimisé sans ralentissement
 */
export const NayoLivingLogo: React.FC<NayoLivingLogoProps> = ({
  size = 'splash',
  variant = 'splash',
  showText = true,
  className = '',
  disableAnimation = false,
}) => {
  const { lightMode } = useLanguage();
  const isReduced = disableAnimation || lightMode;

  // Configuration des dimensions selon le contexte
  const iconConfig = {
    splash: {
      box: 'w-14 sm:w-16 h-8 sm:h-9',
      blue: 'w-7 h-7 sm:w-8 sm:h-8',
      black: 'w-7 h-7 sm:w-8 sm:h-8 -ml-2.5 sm:-ml-3',
      text: 'text-2xl sm:text-3xl',
    },
    header: {
      box: 'w-12 sm:w-14 h-7 sm:h-8',
      blue: 'w-6 h-6 sm:w-7 sm:h-7',
      black: 'w-6 h-6 sm:w-7 sm:h-7 -ml-2 sm:-ml-2.5',
      text: 'text-base sm:text-lg',
    },
    sm: {
      box: 'w-10 h-6',
      blue: 'w-5 h-5',
      black: 'w-5 h-5 -ml-2',
      text: 'text-sm font-black',
    },
    'icon-only': {
      box: 'w-12 h-7',
      blue: 'w-6 h-6',
      black: 'w-6 h-6 -ml-2',
      text: '',
    },
    'lg-icon': {
      box: 'w-20 h-12',
      blue: 'w-10 h-10',
      black: 'w-10 h-10 -ml-3.5',
      text: '',
    },
  }[size];

  const textColorClass =
    variant === 'light'
      ? {
          nayo: 'text-[#071A3E] dark:text-white',
          pro: 'text-[#00C2A8]',
        }
      : {
          nayo: 'text-white',
          pro: 'text-[#00C2A8]',
        };

  return (
    <div
      className={`inline-flex items-center gap-2 sm:gap-2.5 shrink-0 ${className}`}
      role="img"
      aria-label="nayo.PRO"
    >
      {/* Les deux bulles qui se rejoignent et respirent */}
      <div
        className={`relative flex items-center shrink-0 ${iconConfig.box} ${
          isReduced ? '' : 'animate-nayo-living-glow'
        }`}
      >
        <span
          className={`shrink-0 z-10 flex items-center justify-center ${iconConfig.blue} ${
            isReduced ? '' : 'animate-nayo-living-blue'
          }`}
        >
          <img
            src={BULLE_BLEUE_SRC}
            alt=""
            loading="eager"
            decoding="sync"
            className={`w-full h-full object-contain select-none will-change-transform ${
              isReduced ? '' : 'animate-nayo-living-wheel'
            }`}
          />
        </span>
        <span
          className={`shrink-0 z-0 flex items-center justify-center ${iconConfig.black} ${
            isReduced ? '' : 'animate-nayo-living-black'
          }`}
        >
          <img
            src={BULLE_NOIRE_SRC}
            alt=""
            loading="eager"
            decoding="sync"
            className={`w-full h-full object-contain select-none will-change-transform ${
              isReduced ? '' : 'animate-nayo-living-hands'
            }`}
          />
        </span>
      </div>

      {/* Nom exact demandé par le Boss : nayo.PRO */}
      {showText && (
        <div
          className={`leading-none select-none flex items-baseline tracking-tight ${
            isReduced ? '' : 'animate-nayo-living-text'
          }`}
        >
          <span className={`font-display font-black lowercase ${textColorClass.nayo} ${iconConfig.text}`}>
            nayo
          </span>
          <span className={`font-display font-black uppercase ${textColorClass.pro} ${iconConfig.text}`}>
            .PRO
          </span>
        </div>
      )}
    </div>
  );
};
