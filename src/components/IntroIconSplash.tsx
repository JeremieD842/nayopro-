import React, { useEffect, useState } from 'react';

const SPLASH_IMAGES = [
  '/assets/splash/image1.png',
  '/assets/splash/image2.png',
  '/assets/splash/image3.png',
];

interface IntroIconSplashProps {
  onComplete: () => void;
}

/**
 * Splash d'ouverture nayo.PRO :
 * - Fond blanc pur (#fff), icônes seules (pas de nom, pas de slogan).
 * - Séquence : image1 (tourne) -> image2 (mains qui se croisent) -> image3 (2 collées comme logo).
 * - Animation bouge (0.6s ease-in-out), 700ms par image, puis 500ms avant la 2ème image du site.
 */
export const IntroIconSplash: React.FC<IntroIconSplashProps> = ({ onComplete }) => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    // Préchargement immédiat des 3 images pour éviter tout clignotement
    SPLASH_IMAGES.forEach((src) => {
      const preload = new Image();
      preload.src = src;
    });
  }, []);

  useEffect(() => {
    let finishTimer: number | undefined;
    let current = 0;

    const timer = window.setInterval(() => {
      current += 1;
      if (current < SPLASH_IMAGES.length) {
        setIndex(current);
      } else {
        window.clearInterval(timer);
        finishTimer = window.setTimeout(() => {
          onComplete();
        }, 500);
      }
    }, 700);

    return () => {
      window.clearInterval(timer);
      if (finishTimer !== undefined) {
        window.clearTimeout(finishTimer);
      }
    };
  }, [onComplete]);

  return (
    <div
      id="splash"
      role="presentation"
      className="fixed inset-0 z-[9999] bg-white flex items-center justify-center select-none"
    >
      <img
        key={index}
        id="splash-img"
        src={SPLASH_IMAGES[index]}
        alt="nayo.PRO"
        className="w-[220px] max-w-[70vw] h-auto object-contain animate-nayo-bouge"
      />
    </div>
  );
};
