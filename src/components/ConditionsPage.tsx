import React from 'react';
import { ArrowLeft, CheckCircle2, Mail, MessageCircle, Phone, ShieldCheck } from 'lucide-react';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import { buildWhatsAppLink } from '../lib/api.ts';
import { CONDITIONS_ARTICLES, tx, useLanguage } from '../lib/i18n.tsx';
import type { AppLanguage, SiteSettings } from '../types.ts';

interface ConditionsPageProps {
  siteSettings?: SiteSettings;
  onBackHome: () => void;
}

const LANG_BUTTONS: Array<{ code: AppLanguage; label: string }> = [
  { code: 'fr', label: 'FR' },
  { code: 'ln', label: 'LINGALA' },
  { code: 'sw', label: 'SWAHILI' },
  { code: 'en', label: 'EN' },
];

export const ConditionsPage: React.FC<ConditionsPageProps> = ({ siteSettings, onBackHome }) => {
  const { lang, setLang, t } = useLanguage();
  const content = CONDITIONS_ARTICLES[lang] || CONDITIONS_ARTICLES.fr;
  const supportPhoneRaw = (siteSettings?.supportWhatsapp || BRAND_INFO.phoneRaw).replace(/[^\d+]/g, '');
  const supportPhoneDisplay = siteSettings?.supportWhatsapp || BRAND_INFO.phoneDisplay;

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 sm:py-10 space-y-6">
      <div className="bg-[#071A3E] text-white rounded-3xl p-5 sm:p-8 space-y-4 shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-extrabold whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4 text-[#00C2A8]" />
            {t.backHomeBtn}
          </button>

          <div
            className="flex items-center gap-1.5"
            role="group"
            aria-label={tx(lang, 'Langue des Conditions NAYOPRO', 'Lokota ya Mibeko ya NAYOPRO', 'NAYOPRO Terms Language', 'Lugha ya Masharti ya NAYOPRO')}
          >
            {LANG_BUTTONS.map((b) => (
              <button
                key={b.code}
                type="button"
                onClick={() => setLang(b.code)}
                className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors ${
                  lang === b.code
                    ? 'bg-[#00C2A8] text-[#071A3E]'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {b.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5 pt-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#00C2A8] uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            {content.subtitle}
          </span>
          <h1 className="font-display font-extrabold text-xl sm:text-3xl leading-tight">
            {content.title}
          </h1>
          <p className="text-xs text-slate-300">{content.updated}</p>
          <p className="text-xs sm:text-sm text-slate-100 pt-1 leading-relaxed">{content.intro}</p>
        </div>
      </div>

      <div className="bg-amber-50 dark:bg-amber-950/30 border-2 border-amber-400/70 rounded-2xl p-4 sm:p-5 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <p className="text-xs sm:text-sm font-extrabold text-amber-950 dark:text-amber-100 leading-relaxed">
          Le logo / la photo de profil est obligatoire selon votre type de compte. Seules les vraies photos prises avec un appareil photo sont acceptées. Les photos générées par IA sont interdites. Un compte sans logo / sans photo peut être suspendu.
        </p>
      </div>

      <div className="space-y-3">
        {content.articles.map((art) => (
          <article
            key={art.num}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 sm:p-5 space-y-2 shadow-xs"
          >
            <h2 className="font-display font-extrabold text-sm sm:text-base text-[#071A3E] dark:text-white">
              {art.title}
            </h2>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed whitespace-pre-line">
              {art.body}
            </p>
          </article>
        ))}
      </div>

      <div className="bg-[#00C2A8]/12 border border-[#00C2A8]/40 rounded-3xl p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-6 h-6 text-[#00C2A8] shrink-0 mt-0.5" />
          <p className="font-display font-extrabold text-sm sm:text-base text-[#071A3E] dark:text-white">
            {content.closing}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs font-bold">
          <a
            href={`tel:${supportPhoneRaw}`}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-[#071A3E] text-white hover:bg-[#0A2A5E]"
          >
            <Phone className="w-4 h-4 text-[#00C2A8]" />
            {supportPhoneDisplay}
          </a>
          <a
            href={buildWhatsAppLink(
              tx(
                lang,
                'Bonjour NAYOPRO, question sur les Conditions Générales.',
                'Mbote NAYOPRO, motuna mpo na Mibeko ya NAYOPRO.',
                'Hello NAYOPRO, question about the Terms & Conditions.',
                'Habari NAYOPRO, swali kuhusu Masharti na Vigezo.'
              ),
              supportPhoneRaw
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] hover:opacity-90"
          >
            <MessageCircle className="w-4 h-4" />
            {tx(lang, 'WhatsApp Support', 'Lisungi ya WhatsApp', 'WhatsApp Support', 'Msaada wa WhatsApp')}
          </a>
          <a
            href={`mailto:${BRAND_INFO.email}`}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-300 text-[#071A3E] hover:bg-slate-50"
          >
            <Mail className="w-4 h-4 text-[#00C2A8]" />
            {BRAND_INFO.email}
          </a>
          <button
            type="button"
            onClick={onBackHome}
            className="ml-auto inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-white border border-[#071A3E] text-[#071A3E] font-extrabold hover:bg-slate-100"
          >
            <ArrowLeft className="w-4 h-4" />
            {t.backHomeBtn}
          </button>
        </div>
      </div>
    </div>
  );
};
