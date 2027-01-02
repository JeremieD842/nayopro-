import React, { useEffect } from 'react';

const BULLE_BLEUE_SRC = '/assets/splash/bulle-bleue.png';
const BULLE_NOIRE_SRC = '/assets/splash/bulle-noire.png';

interface IntroIconSplashProps {
  onComplete: () => void;
}

/**
 * Splash final nayo.PRO :
 * - Fond blanc pur (#fff), icônes seules (pas de nom, pas de slogan).
 * - Bulle bleue (roue) arrive de gauche en tournant (-720deg).
 * - Bulle noire (mains) arrive de droite en glissant.
 * - Collision avec lumière blanche/bleue (#lumiere) et petites étincelles (#etincelles), puis rebond doux (colle).
 * - Transition automatique après 2800ms vers la 2ème image du site.
 */
export const IntroIconSplash: React.FC<IntroIconSplashProps> = ({ onComplete }) => {
  useEffect(() => {
    const preloadBlue = new Image();
    preloadBlue.src = BULLE_BLEUE_SRC;
    const preloadBlack = new Image();
    preloadBlack.src = BULLE_NOIRE_SRC;
  }, []);

  useEffect(() => {
    const finishTimer = window.setTimeout(() => {
      onComplete();
    }, 3000);

    return () => {
      window.clearTimeout(finishTimer);
    };
  }, [onComplete]);

  return (
    <div
      id="splash"
      role="presentation"
      className="fixed inset-0 z-[9999] bg-white flex items-center justify-center overflow-hidden select-none pt-safe pb-safe"
    >
      <div
        id="scene"
        className="relative w-[300px] h-[220px] animate-nayo-colle"
      >
        <div
          id="bulle-bleue"
          className="absolute left-0 top-[30px] w-[150px] opacity-0 animate-nayo-vient-bleue will-change-transform"
        >
          <img
            src={BULLE_BLEUE_SRC}
            alt=""
            loading="eager"
            decoding="sync"
            className="w-full h-auto object-contain animate-nayo-tv-wheel will-change-transform"
          />
        </div>
        <div
          id="bulle-noire"
          className="absolute right-0 top-[30px] w-[150px] opacity-0 animate-nayo-vient-noire will-change-transform"
        >
          <img
            src={BULLE_NOIRE_SRC}
            alt=""
            loading="eager"
            decoding="sync"
            className="w-full h-auto object-contain animate-nayo-tv-hands will-change-transform"
          />
        </div>
        <div
          id="lumiere"
          aria-hidden="true"
          className="pointer-events-none z-10 nayo-splash-lumiere will-change-transform"
        />
        <div
          id="etincelles"
          aria-hidden="true"
          className="pointer-events-none z-20 nayo-splash-etincelles will-change-transform"
        >
          ✨
        </div>
      </div>
    </div>
  );
};
