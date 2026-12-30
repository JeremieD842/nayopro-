import React from 'react';
import { useLanguage } from '../lib/i18n.tsx';

export interface NayoWaveSloganProps {
  text?: string;
  className?: string;
}

/**
 * Slogan Vivant officiel NAYOpro au bas de la grande image :
 * - Affiche une seule fois "L'expertise sans frontières" (sans "NAYOPRO -")
 * - Lettres vivantes en vagues douces (montent et descendent lentement comme l'eau)
 * - Dégradé turquoise (#00C2A8) et blanc
 * - Trait ondulé sous le slogan avec turquoise et accent jaune NAYOpro (#FFC107)
 * - En Mode Léger ou prefers-reduced-motion : rendu statique net et performant
 */
export const NayoWaveSlogan: React.FC<NayoWaveSloganProps> = ({
  text = "L'expertise sans frontières",
  className = '',
}) => {
  const { lightMode } = useLanguage();
  const words = text.split(' ');
  let letterCounter = 0;

  return (
    <div className={`flex flex-col items-center justify-center text-center select-none ${className}`}>
      <h2 className="font-display font-black text-2xl sm:text-3xl md:text-4xl tracking-wide leading-tight px-2">
        {words.map((word, wIdx) => (
          <span key={wIdx} className="inline-block whitespace-nowrap mx-1 sm:mx-1.5">
            {word.split('').map((char, cIdx) => {
              const delay = (letterCounter++ * 0.08).toFixed(2);
              return (
                <span
                  key={cIdx}
                  className={`inline-block bg-gradient-to-r from-[#00C2A8] via-white to-[#00C2A8] bg-clip-text text-transparent drop-shadow-[0_2px_12px_rgba(0,194,168,0.55)] will-change-transform ${
                    lightMode ? '' : 'animate-nayo-wave-letter'
                  }`}
                  style={lightMode ? undefined : { animationDelay: `${delay}s` }}
                >
                  {char}
                </span>
              );
            })}
          </span>
        ))}
      </h2>

      {/* Trait ondulé sous le slogan, turquoise et jaune NAYOpro en accent */}
      <svg
        viewBox="0 0 260 20"
        className={`w-52 sm:w-72 h-4 sm:h-5 mt-2.5 overflow-visible ${
          lightMode ? 'opacity-90' : 'animate-nayo-wavy-glow'
        }`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="nayoWaveAccentGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#00C2A8" />
            <stop offset="68%" stopColor="#00C2A8" />
            <stop offset="100%" stopColor="#FFC107" />
          </linearGradient>
        </defs>
        <path
          d="M 6 10 Q 32 3, 58 10 T 110 10 T 162 10 T 214 10 T 254 10"
          fill="none"
          stroke="url(#nayoWaveAccentGrad)"
          strokeWidth="3.2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};
