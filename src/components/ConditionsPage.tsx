import React, { useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Mail, MessageCircle, Phone, ShieldCheck } from 'lucide-react';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import { buildWhatsAppLink } from '../lib/api.ts';
import { CONDITIONS_ARTICLES, tx, useLanguage } from '../lib/i18n.tsx';
import type { AppLanguage, SiteSettings } from '../types.ts';

interface ConditionsPageProps {
  siteSettings?: SiteSettings;
  onBackHome: () => void;
  onContinueToAuth?: () => void;
}

const LANG_BUTTONS: Array<{ code: AppLanguage; label: string }> = [
  { code: 'fr', label: 'FR' },
  { code: 'en', label: 'EN' },
  { code: 'ln', label: 'LN' },
  { code: 'sw', label: 'SW' },
  { code: 'pt', label: 'PT' },
  { code: 'es', label: 'ES' },
];

const STORAGE_KEY = 'conditions_acceptees';

function readAcceptedFromStorage(): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(STORAGE_KEY) === 'oui';
  } catch {
    return false;
  }
}

export const ConditionsPage: React.FC<ConditionsPageProps> = ({
  siteSettings,
  onBackHome,
  onContinueToAuth,
}) => {
  const { lang, setLang, t } = useLanguage();
  const content = CONDITIONS_ARTICLES[lang] || CONDITIONS_ARTICLES.fr;
  const supportPhoneRaw = (siteSettings?.supportWhatsapp || BRAND_INFO.phoneRaw).replace(/[^\d+]/g, '');
  const supportPhoneDisplay = siteSettings?.supportWhatsapp || BRAND_INFO.phoneDisplay;

  const [accepted, setAccepted] = useState<boolean>(() => readAcceptedFromStorage());
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [savedOk, setSavedOk] = useState<boolean>(false);

  const handleValidateConditions = () => {
    if (!accepted) {
      setSavedOk(false);
      setErrorMsg(
        tx(
          lang,
          'Tu dois accepter les conditions pour continuer.',
          'Osengeli kondima mibeko mpo na kokoba.',
          'You must accept the terms to continue.',
          'Lazima ukubali masharti ili kuendelea.'
        )
      );
      return;
    }

    setErrorMsg('');
    try {
      window.localStorage.setItem(STORAGE_KEY, 'oui');
    } catch {
      // Ignore storage restrictions in private contexts
    }
    setSavedOk(true);

    if (onContinueToAuth) {
      onContinueToAuth();
    } else {
      onBackHome();
    }
  };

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
            aria-label={tx(lang, 'Langue des Conditions NAYOpro', 'Lokota ya Mibeko ya NAYOpro', 'NAYOpro Terms Language', 'Lugha ya Masharti ya NAYOpro')}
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
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#FFC107] uppercase tracking-wider">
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

      <div className="rounded-2xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs sm:text-sm text-amber-950 font-semibold flex items-start gap-2.5">
        <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
        <div>
          <strong>
            {tx(
              lang,
              'Avertissement : projet à valider juridiquement (non validé par un juriste).',
              'Kebisa : projet oyo esengeli kotalama na juriste.',
              'Notice: draft pending legal review (not approved by a lawyer).',
              'Ilani: rasimu inayohitaji uhakiki wa kisheria (haijathibitishwa na mwanasheria).'
            )}
          </strong>{' '}
          {tx(
            lang,
            'Le français et l’anglais contiennent le texte complet ; les langues régionales affichent un résumé partiel.',
            'Français mpe Anglais ezali na makomi mobimba; minoko mosusu ezali na résumé.',
            'French and English contain the full text; regional languages show a partial summary.',
            'Kifaransa na Kiingereza vina maandishi kamili; lugha nyingine zina muhtasari.'
          )}
        </div>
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
        <label
          htmlFor="accepteConditions"
          className="flex items-start gap-3 cursor-pointer select-none"
        >
          <input
            id="accepteConditions"
            type="checkbox"
            checked={accepted}
            onChange={(e) => {
              setAccepted(e.target.checked);
              if (e.target.checked) setErrorMsg('');
            }}
            className="mt-0.5 w-5 h-5 rounded accent-[#00C2A8] shrink-0 cursor-pointer"
          />
          <span className="font-display font-extrabold text-sm sm:text-base text-[#071A3E] dark:text-white leading-snug">
            {content.closing}
          </span>
        </label>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-center gap-2 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-red-700 dark:text-red-300"
          >
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {savedOk && !errorMsg && (
          <div className="flex items-center gap-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 px-3.5 py-2.5 text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              {tx(
                lang,
                'Conditions acceptées. Redirection vers l’inscription / connexion…',
                'Mibeko endimami. Tokomi na komikomisa / kokota…',
                'Terms accepted. Redirecting to sign up / log in…',
                'Masharti yamekubaliwa. Unaelekezwa kwenye usajili / kuingia…'
              )}
            </span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs font-bold">
          <button
            id="btn-accepter-conditions"
            type="button"
            onClick={handleValidateConditions}
            className="inline-flex items-center justify-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-[#071A3E] text-white text-sm font-extrabold hover:bg-[#0A2A5E] transition-colors cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4 text-[#00C2A8]" />
            {tx(lang, 'Continuer', 'Koba', 'Continue', 'Endelea')}
          </button>

          <a
            href={`tel:${supportPhoneRaw}`}
            className="inline-flex items-center gap-1.5 min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-300 text-[#071A3E] hover:bg-slate-50"
          >
            <Phone className="w-4 h-4 text-[#00C2A8]" />
            {supportPhoneDisplay}
          </a>
          <a
            href={buildWhatsAppLink(
              tx(
                lang,
                'Bonjour NAYOpro, question sur les Conditions d’utilisation.',
                'Mbote NAYOpro, motuna mpo na Mibeko ya NAYOpro.',
                'Hello NAYOpro, question about the Terms of Use.',
                'Habari NAYOpro, swali kuhusu Masharti ya Matumizi.'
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
