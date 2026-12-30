import React, { useMemo } from 'react';
import { ExternalLink, ShieldCheck } from 'lucide-react';
import type { PartnerItem } from '../types.ts';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import { useLanguage, tx } from '../lib/i18n.tsx';
import { sanitizeSafeHttpUrl } from '../lib/security.ts';

interface PartnersBannerProps {
  partners: PartnerItem[];
  seamlessTop?: boolean;
}

function resolvePartnerHref(partner: PartnerItem, lang: 'fr' | 'ln' | 'en' | 'sw' | 'pt' | 'es'): string {
  const rawWa = (partner.whatsappUrl || partner.whatsapp || '').trim();
  const safeWaUrl = sanitizeSafeHttpUrl(rawWa);
  if (safeWaUrl) {
    return safeWaUrl;
  }
  const digits = rawWa.replace(/[^\d]/g, '');
  if (digits.length >= 8) {
    const normalized = digits.startsWith('0') && digits.length === 10 ? `243${digits.slice(1)}` : digits;
    return `https://wa.me/${normalized}?text=${encodeURIComponent(
      tx(
        lang,
        `Bonjour ${partner.name}, je viens depuis la bannière Partenaires NAYOPRO.`,
        `Mbote ${partner.name}, nawuti na bannière ya Baninga NAYOPRO.`,
        `Hello ${partner.name}, I am reaching out from the NAYOPRO Partners banner.`,
        `Habari ${partner.name}, nawasiliana kutoka kwenye bango la Washirika wa NAYOPRO.`,
        `Olá ${partner.name}, venho através do banner de Parceiros NAYOPRO.`,
        `Hola ${partner.name}, te escribo desde el banner de Socios NAYOPRO.`
      )
    )}`;
  }
  const safePartnerSite = sanitizeSafeHttpUrl(partner.url);
  if (safePartnerSite) {
    return safePartnerSite;
  }
  return `https://wa.me/${BRAND_INFO.phoneRaw}?text=${encodeURIComponent(
    tx(
      lang,
      `Bonjour NAYOPRO, je souhaite contacter le partenaire ${partner.name}.`,
      `Mbote NAYOPRO, nalingi kosolola na moninga ${partner.name}.`,
      `Hello NAYOPRO, I would like to contact partner ${partner.name}.`,
      `Habari NAYOPRO, nataka kuwasiliana na mshirika ${partner.name}.`
    )
  )}`;
}

export const PartnersBanner: React.FC<PartnersBannerProps> = ({ partners, seamlessTop = false }) => {
  const { lang, lightMode } = useLanguage();

  const activePartners = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    return (partners || [])
      .filter((p) => {
        const st = p.status || (p.active ? 'ACTIF' : 'EN_PAUSE');
        if (!p.active || st !== 'ACTIF') return false;
        if (p.contractEndDate && p.contractEndDate < todayIso) return false;
        return true;
      })
      .sort((a, b) => (a.order || 1) - (b.order || 1));
  }, [partners]);

  if (activePartners.length === 0) {
    return null;
  }

  // Duplication pour boucle marquee horizontale continue sans coupure
  const marqueeList =
    activePartners.length === 1
      ? [...activePartners, ...activePartners, ...activePartners, ...activePartners]
      : [...activePartners, ...activePartners];

  return (
    <section
      id="partenaires"
      aria-label={tx(lang, 'Nos partenaires de confiance', 'Baninga na biso ya motema', 'Our trusted partners', 'Washirika wetu wa kuaminika')}
      className="w-full max-w-[1000px] mx-auto scroll-mt-24"
    >
      <div
        className={`w-full border-2 border-[#071A3E]/20 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-sm overflow-hidden ${
          seamlessTop ? 'rounded-b-2xl border-t border-t-slate-200 dark:border-t-slate-700' : 'rounded-2xl'
        }`}
      >
        <div className="px-3 sm:px-5 pt-2.5 pb-1.5 flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/60">
          <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-black tracking-wider uppercase text-[#071A3E] dark:text-[#FFC107]">
            <ShieldCheck className="w-3.5 h-3.5 text-[#00C2A8] shrink-0" />
            {tx(
              lang,
              'Nos partenaires de confiance',
              'Baninga na biso ya motema',
              'Our trusted partners',
              'Washirika wetu wa kuaminika'
            )}
          </span>
          <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
            {activePartners.length}{' '}
            {activePartners.length > 1
              ? tx(lang, 'partenaires', 'baninga', 'partners', 'washirika')
              : tx(lang, 'partenaire', 'moninga', 'partner', 'mshirika')}
          </span>
        </div>

        <div className="relative w-full overflow-hidden py-2.5 bg-white dark:bg-slate-900">
          <div className={lightMode ? 'flex items-center gap-3 overflow-x-auto px-3 no-scrollbar' : 'animate-nayo-marquee inline-flex flex-nowrap items-center gap-3 px-3 w-max'}>
            {marqueeList.map((partner, idx) => {
              const href = resolvePartnerHref(partner, lang);
              return (
                <a
                  key={`${partner.id}-${idx}`}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="shrink-0 inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-slate-50 hover:bg-[#FFC107]/15 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-colors"
                >
                  {!lightMode && partner.logoDataUrl ? (
                    <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                      <img
                        src={partner.logoDataUrl}
                        alt={partner.name}
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : partner.name.toLowerCase().includes('m-pesa') || partner.logoKey === 'mpesa' ? (
                    <div className="w-8 h-8 rounded-lg bg-white border border-red-200 p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                      <img
                        src="/assets/aistudio/IMG_fd09ada4-7b1a-4f4c-8ef5-400716a7bbb8_8ded92c5.png"
                        alt="M-Pesa"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : partner.name.toLowerCase().includes('airtel') || partner.logoKey === 'airtel' ? (
                    <div className="w-8 h-8 rounded-lg bg-white border border-red-200 p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                      <img
                        src="/assets/aistudio/IMG_049e2729-3b37-4ddb-a20a-c4750b7f7bbe_99394369.png"
                        alt="Airtel Money"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : partner.name.toLowerCase().includes('orange') || partner.logoKey === 'orange' ? (
                    <div className="w-8 h-8 rounded-lg bg-white border border-orange-200 p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
                      <img
                        src="/assets/aistudio/IMG_539d528e-d1a4-4c89-998f-0a86d47512aa_a0e1595c.png"
                        alt="Orange Money"
                        className="w-full h-full object-contain"
                      />
                    </div>
                  ) : (
                    <div className="w-8 h-8 rounded-lg bg-[#071A3E] text-[#FFC107] font-black text-xs flex items-center justify-center shrink-0">
                      {partner.name.slice(0, 2).toUpperCase()}
                    </div>
                  )}
                  <span className="font-display font-extrabold text-xs sm:text-sm text-[#071A3E] dark:text-white whitespace-nowrap">
                    {partner.name}
                  </span>
                  <ExternalLink className="w-3 h-3 text-[#00C2A8] shrink-0 opacity-75" />
                </a>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
