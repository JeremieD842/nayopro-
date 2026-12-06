import React from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  Briefcase,
  Building2,
  CheckCircle2,
  Download,
  FileText,
  HelpCircle,
  Info,
  KeyRound,
  MapPin,
  MessageCircle,
  Moon,
  Phone,
  Settings,
  ShieldCheck,
  Store,
  Sun,
  Users,
  Wrench,
  Zap,
} from 'lucide-react';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import { buildWhatsAppLink } from '../lib/api.ts';
import { CurrencySelector } from '../lib/currency.tsx';
import { tx, useLanguage } from '../lib/i18n.tsx';
import { usePWAInstall } from '../lib/usePWAInstall.ts';
import type { AppLanguage, SiteSettings, UserAccount } from '../types.ts';
import { MonetizationTiersStrip, PaymentMethodsPanel } from './PaymentMethodsPanel.tsx';

const LANG_OPTIONS: Array<{ code: AppLanguage; label: string }> = [
  { code: 'fr', label: 'FRANÇAIS' },
  { code: 'ln', label: 'LINGALA' },
  { code: 'en', label: 'ENGLISH' },
];

export const SettingsDrawerView: React.FC<{
  onBackHome: () => void;
  onOpenConditions: () => void;
  onOpenPrivacy: () => void;
}> = ({ onBackHome, onOpenConditions, onOpenPrivacy }) => {
  const { lang, setLang, lightMode, setLightMode, darkMode, setDarkMode, t } = useLanguage();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">
      <div className="bg-[#071A3E] text-white rounded-3xl p-5 sm:p-6 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#FFC107]">nayo.PRO PWA</p>
          <h1 className="font-display font-extrabold text-2xl flex items-center gap-2 mt-0.5">
            <Settings className="w-6 h-6 text-[#00C2A8]" />
            {t.settingsTitle}
          </h1>
        </div>
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold"
        >
          <ArrowLeft className="w-4 h-4 text-[#00C2A8]" />
          {t.navHome}
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-4">
        <div>
          <h2 className="font-display font-bold text-sm text-[#071A3E] dark:text-white mb-2">
            {t.drawerLanguage}
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {LANG_OPTIONS.map((item) => (
              <button
                key={item.code}
                type="button"
                onClick={() => setLang(item.code)}
                className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-black transition-colors ${
                  lang === item.code
                    ? 'bg-[#FFC107] text-[#071A3E] border-[#FFC107]'
                    : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setLightMode(!lightMode)}
            className={`min-h-[52px] px-4 py-3 rounded-2xl border-2 text-left flex items-center justify-between transition-colors ${
              lightMode
                ? 'bg-[#FFC107] text-[#071A3E] border-[#FFC107]'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white border-slate-200 dark:border-slate-700'
            }`}
          >
            <span className="inline-flex items-center gap-2 text-xs font-extrabold">
              <Zap className="w-4 h-4" />
              {t.drawerLightMode} ({tx(lang, '2G rapide', '2G ya mbangu', 'Fast 2G', '2G ya haraka')})
            </span>
            <span className="px-2 py-0.5 rounded-md bg-black/15 text-[11px] font-black">
              {lightMode ? 'ON' : 'OFF'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setDarkMode(!darkMode)}
            className={`min-h-[52px] px-4 py-3 rounded-2xl border-2 text-left flex items-center justify-between transition-colors ${
              darkMode
                ? 'bg-[#071A3E] text-[#FFC107] border-[#00C2A8]'
                : 'bg-slate-50 dark:bg-slate-800 text-slate-800 dark:text-white border-slate-200 dark:border-slate-700'
            }`}
          >
            <span className="inline-flex items-center gap-2 text-xs font-extrabold">
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              {t.drawerDarkMode}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-black/15 text-[11px] font-black">
              {darkMode ? 'ON' : 'OFF'}
            </span>
          </button>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
            {tx(lang, "Devise d'affichage (CDF / USD / EUR)", 'Mbongo ya kolakisa (CDF / USD / EUR)', 'Display currency (CDF / USD / EUR)', 'Sarafu ya kuonyesha (CDF / USD / EUR)')}
          </span>
          <CurrencySelector />
        </div>

        {!isInstalled && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold text-[#071A3E] dark:text-white">{t.installAppBtn}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isInstallable
                  ? t.installAppSubtitle
                  : isIOS
                    ? tx(lang, 'Safari : Partager puis « Sur l’écran d’accueil ».', 'Safari : Kabola mpe tyá « Na ecran ya ndako ».', 'Safari: Share then "Add to Home Screen".', 'Safari: Shiriki kisha "Ongeza kwenye Skrini ya Kwanza".')
                    : tx(lang, 'Menu navigateur ⋮ puis « Installer l’application ».', 'Menu ⋮ mpe « Tyá application ».', 'Browser menu ⋮ then "Install app".', 'Menyu ya kivinjari ⋮ kisha "Sakinisha programu".')}
              </p>
            </div>
            {isInstallable && (
              <button
                type="button"
                onClick={() => void install()}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-black"
              >
                <Download className="w-4 h-4" />
                {t.installAppBtn}
              </button>
            )}
          </div>
        )}

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenConditions}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-[#071A3E] dark:text-white"
          >
            <FileText className="w-4 h-4 text-[#00C2A8]" />
            {t.footerConditions}
          </button>
          <button
            type="button"
            onClick={onOpenPrivacy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-[#071A3E] dark:text-white"
          >
            <ShieldCheck className="w-4 h-4 text-[#00C2A8]" />
            {t.footerPrivacy}
          </button>
        </div>
      </div>
    </div>
  );
};

export const HelpDrawerView: React.FC<{
  siteSettings?: SiteSettings;
  onBackHome: () => void;
}> = ({ siteSettings, onBackHome }) => {
  const { lang, t } = useLanguage();
  const phoneRaw = (siteSettings?.supportWhatsapp || BRAND_INFO.phoneRaw).replace(/[^\d+]/g, '');
  const phoneDisplay = siteSettings?.supportWhatsapp || BRAND_INFO.phoneDisplay;

  const faqs = [
    {
      q: tx(
        lang,
        'Comment trouver un expert à Kinshasa en moins de 30 secondes ?',
        'Ndenge nini ya kozwa mosalisi na Kinshasa na nse ya segonde 30 ?',
        'How to find an expert in Kinshasa in under 30 seconds?',
        'Jinsi ya kupata mtaalamu Kinshasa chini ya sekunde 30?'
      ),
      a: tx(
        lang,
        'Tapez le métier (Plombier, Électricien, Sable...) dans la barre de recherche ou ouvrez « Départements & Services ». Cliquez directement sur Appeler ou WhatsApp.',
        'Koma mosala (Plombier, Mwinda, Zɛlo...) na esika ya koluka to fungola « Bituka & Misala ». Finá mbala moko Benga to WhatsApp.',
        'Type the trade (Plumber, Electrician, Sand...) in the search bar or open "Departments & Services". Tap Call or WhatsApp directly.',
        'Andika kazi (Fundi Bomba, Fundi Umeme, Mchanga...) kwenye utafutaji au fungua "Idara & Huduma". Bofya Piga simu au WhatsApp moja kwa moja.'
      ),
    },
    {
      q: tx(
        lang,
        'Que garantit le Badge Vérifié ?',
        'Badge Vérifié elakisi nini ?',
        'What does the Verified Badge guarantee?',
        'Beji Iliyothibitishwa inahakikisha nini?'
      ),
      a: tx(
        lang,
        'Le Badge Vérifié est strictement réservé aux professionnels ayant fourni une vraie photo, une pièce d’identité vérifiée et un numéro WhatsApp vérifié.',
        'Badge Vérifié epesamaka kaka na basalisisi oyo bapesi fɔtɔ ya solosolo, mokanda ya mboka mpe nimero ya WhatsApp endimami.',
        'The Verified Badge is strictly reserved for professionals who provided a real photo, verified ID, and verified WhatsApp number.',
        'Beji Iliyothibitishwa inatolewa kwa wataalamu waliotoa picha halisi, kitambulisho kilichohakikiwa na namba ya WhatsApp iliyohakikiwa.'
      ),
    },
    {
      q: tx(
        lang,
        'Quels moyens de paiement sont acceptés ?',
        'Ndenge nini ya kofuta mbongo endimami ?',
        'Which payment methods are accepted?',
        'Njia gani za malipo zinakubaliwa?'
      ),
      a: tx(
        lang,
        'Mobile Money en Francs Congolais uniquement (Vodacom M-Pesa, Orange Money, Airtel Money) et Cash après livraison ou travaux selon accord.',
        'Mobile Money kaka na Francs Congolais (Vodacom M-Pesa, Orange Money, Airtel Money) mpe Cash nsima ya mosala to biloko.',
        'Mobile Money in Congolese Francs only (Vodacom M-Pesa, Orange Money, Airtel Money) and Cash upon delivery or work as agreed.',
        'Mobile Money kwa Faranga za Kongo pekee (Vodacom M-Pesa, Orange Money, Airtel Money) na Taslimu baada ya kazi au mzigo.'
      ),
    },
    {
      q: tx(
        lang,
        'Comment économiser mes mégas (Mode Léger 2G) ?',
        'Ndenge nini ya kobomba ba-méga (Mode Léger 2G) ?',
        'How to save mobile data (Light Mode 2G)?',
        'Jinsi ya kuokoa data (Hali Nyepesi 2G)?'
      ),
      a: tx(
        lang,
        'Ouvrez le menu ☰ et activez Mode Léger ON : l’affichage passe en mode texte rapide sans images lourdes.',
        'Fungola menu ☰ mpe tyá Mode Léger ON : site ekokoma ya makomi kaka kozanga bafɔtɔ ya kilo.',
        'Open the ☰ menu and turn Light Mode ON: display switches to fast text mode without heavy images.',
        'Fungua menyu ☰ na uwashe Hali Nyepesi ON: maonyesho hubadilika kuwa maandishi ya haraka bila picha nzito.'
      ),
    },
  ];

  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">
      <div className="bg-[#071A3E] text-white rounded-3xl p-5 sm:p-6 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#FFC107]">
            {tx(lang, 'Support 7j/7 Kinshasa', 'Lisungi 7j/7 Kinshasa', '7/7 Support Kinshasa', 'Msaada 7/7 Kinshasa')}
          </p>
          <h1 className="font-display font-extrabold text-2xl flex items-center gap-2 mt-0.5">
            <HelpCircle className="w-6 h-6 text-[#00C2A8]" />
            {t.helpTitle}
          </h1>
        </div>
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold"
        >
          <ArrowLeft className="w-4 h-4 text-[#00C2A8]" />
          {t.navHome}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <a
          href={`tel:${phoneRaw}`}
          className="min-h-[54px] px-5 py-3.5 rounded-2xl bg-[#00C2A8] text-[#071A3E] font-display font-extrabold text-sm flex items-center justify-center gap-2 hover:bg-[#00b098]"
        >
          <Phone className="w-5 h-5" />
          {t.drawerCallNayo} ({phoneDisplay})
        </a>
        <a
          href={buildWhatsAppLink(
            tx(lang, "Bonjour NAYOpro, j'ai besoin d'aide.", 'Mbote NAYOpro, nazali na mposa ya lisungi.', 'Hello NAYOpro, I need help.', 'Habari NAYOpro, nahitaji msaada.'),
            phoneRaw
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[54px] px-5 py-3.5 rounded-2xl bg-[#FFC107] text-[#071A3E] font-display font-extrabold text-sm flex items-center justify-center gap-2 hover:bg-[#ffca2c]"
        >
          <MessageCircle className="w-5 h-5" />
          {tx(lang, 'WhatsApp Direct', 'WhatsApp Mbala Moko', 'Direct WhatsApp', 'WhatsApp Moja kwa Moja')}
        </a>
      </div>

      <div className="space-y-3">
        {faqs.map((item) => (
          <div
            key={item.q}
            className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-1.5"
          >
            <h2 className="font-display font-extrabold text-sm text-[#071A3E] dark:text-white">{item.q}</h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{item.a}</p>
          </div>
        ))}
      </div>
    </div>
  );
};

export const AboutDrawerView: React.FC<{
  onBackHome: () => void;
  onOpenDeptsServices: () => void;
}> = ({ onBackHome, onOpenDeptsServices }) => {
  const { lang, t } = useLanguage();
  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-5">
      <div className="bg-[#071A3E] text-white rounded-3xl p-5 sm:p-7 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#FFC107]">
            <Info className="w-4 h-4 text-[#00C2A8]" />
            nayo.PRO · RDC
          </span>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold"
          >
            <ArrowLeft className="w-4 h-4 text-[#00C2A8]" />
            {t.navHome}
          </button>
        </div>
        <h1 className="font-display font-extrabold text-2xl sm:text-3xl">{t.aboutTitle}</h1>
        <p className="text-sm text-slate-200 leading-relaxed">
          {tx(
            lang,
            'nayo.PRO connecte en moins de 30 secondes les habitants et entreprises de Kinshasa (Gombe, Bandal, Matonge, Kintambo et 24 communes) et des 26 provinces de la RDC avec des experts vérifiés, fournisseurs de matériaux et engins de chantier.',
            'nayo.PRO ekangisaka na nse ya segonde 30 bafandi mpe bakompanyi ya Kinshasa (Gombe, Bandal, Matonge, Kintambo mpe bakomini 24) mpe bituka 26 ya RDC na basalisisi bandimami, batɛkisi ya biloko mpe bamasini.',
            'nayo.PRO connects residents and companies in Kinshasa (Gombe, Bandal, Matonge, Kintambo & all 24 districts) and all 26 DRC provinces with verified experts, material suppliers, and construction equipment in under 30 seconds.',
            'nayo.PRO inaunganisha wakazi na makampuni ya Kinshasa (Gombe, Bandal, Matonge, Kintambo na wilaya 24) na mikoa 26 ya DRC na wataalamu waliothibitishwa, wauzaji wa vifaa na mitambo chini ya sekunde 30.'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-1.5">
          <BadgeCheck className="w-6 h-6 text-emerald-500" />
          <h2 className="font-display font-extrabold text-sm text-[#071A3E] dark:text-white">
            {tx(lang, 'Badge Vérifié Strict', 'Badge Vérifié ya Solosolo', 'Strict Verified Badge', 'Beji Kali ya Uthibitisho')}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {tx(lang, "3 critères obligatoires : photo réelle, pièce d'identité vérifiée et WhatsApp vérifié.", 'Makambo 3 ya bosɛngi : fɔtɔ ya solosolo, mokanda ya mboka mpe WhatsApp endimami.', '3 mandatory criteria: real photo, verified ID card, and verified WhatsApp.', 'Vigezo 3 vya lazima: picha halisi, kitambulisho kilichohakikiwa na WhatsApp iliyohakikiwa.')}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-1.5">
          <MapPin className="w-6 h-6 text-[#00C2A8]" />
          <h2 className="font-display font-extrabold text-sm text-[#071A3E] dark:text-white">
            {tx(lang, 'Kinshasa & 26 Provinces', 'Kinshasa & Bituka 26', 'Kinshasa & 26 Provinces', 'Kinshasa & Mikoa 26')}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            {tx(lang, 'Gombe, Bandal, Matonge, Kintambo, Ngaliema, Lemba, Lubumbashi, Goma, Matadi et toute la RDC.', 'Gombe, Bandal, Matonge, Kintambo, Ngaliema, Lemba, Lubumbashi, Goma, Matadi mpe RDC mobimba.', 'Gombe, Bandal, Matonge, Kintambo, Ngaliema, Lemba, Lubumbashi, Goma, Matadi and all of DRC.', 'Gombe, Bandal, Matonge, Kintambo, Ngaliema, Lemba, Lubumbashi, Goma, Matadi na DRC nzima.')}
          </p>
        </div>
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-1.5">
          <Wrench className="w-6 h-6 text-[#FFC107]" />
          <h2 className="font-display font-extrabold text-sm text-[#071A3E] dark:text-white">
            20 {t.deptsAndServicesTitle}
          </h2>
          <button
            type="button"
            onClick={onOpenDeptsServices}
            className="text-xs font-extrabold text-[#00C2A8] hover:underline"
          >
            {tx(lang, 'Explorer la grille interactive →', 'Tala misala nyonso →', 'Explore the interactive grid →', 'Chunguza orodha shirikishi →')}
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-4">
        <h2 className="font-display font-extrabold text-sm text-[#071A3E] dark:text-white">
          {tx(lang, 'Formules & Moyens de paiement', 'Bafɔrmili & Ndenge ya kofuta', 'Plans & Payment Methods', 'Mipango & Njia za Malipo')}
        </h2>
        <MonetizationTiersStrip />
        <PaymentMethodsPanel />
      </div>
    </div>
  );
};

export const PrivacyDrawerView: React.FC<{
  onBackHome: () => void;
}> = ({ onBackHome }) => {
  const { lang, t } = useLanguage();
  return (
    <div className="max-w-3xl mx-auto px-4 py-6 space-y-5">
      <div className="bg-[#071A3E] text-white rounded-3xl p-5 sm:p-6 flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#FFC107]">
            {tx(lang, 'Protection & Données', 'Bobateli & Makambo', 'Data & Privacy Protection', 'Ulinzi wa Data & Faragha')}
          </p>
          <h1 className="font-display font-extrabold text-2xl flex items-center gap-2 mt-0.5">
            <ShieldCheck className="w-6 h-6 text-[#00C2A8]" />
            {t.privacyTitle}
          </h1>
        </div>
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold"
        >
          <ArrowLeft className="w-4 h-4 text-[#00C2A8]" />
          {t.navHome}
        </button>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3 text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
        <p className="flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#00C2A8] shrink-0 mt-1" />
          <span>
            <strong>{tx(lang, 'Position limitée au quartier / commune :', 'Esika ekangami na kartiye / komini :', 'Location limited to neighborhood / district:', 'Mahali panapunguzwa kwa mtaa / wilaya:')}</strong>{' '}
            {tx(
              lang,
              "votre adresse exacte et vos données personnelles ne sont jamais affichées publiquement sans votre demande de devis ou d'intervention.",
              'adresi na yo ya solosolo elakisamaka te na bato nyonso soki osɛngi devis to mosala te.',
              'your exact address and personal data are never shown publicly without your quote or service request.',
              'anwani yako halisi na taarifa binafsi hazionyeshwi hadharani bila ombi lako la nukuu au huduma.'
            )}
          </span>
        </p>
        <p className="flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#00C2A8] shrink-0 mt-1" />
          <span>
            <strong>{tx(lang, 'Aucune carte bancaire requise :', 'Karte ya banki esengeli te :', 'No bank cards required:', 'Hakuna kadi ya benki inayohitajika:')}</strong>{' '}
            {tx(
              lang,
              'Paiement en Francs Congolais uniquement par Mobile Money (Vodacom M-Pesa, Orange Money, Airtel Money) ou sur place.',
              'Kofuta na Francs Congolais kaka na Mobile Money (Vodacom M-Pesa, Orange Money, Airtel Money) to na esika ya mosala.',
              'Payment in Congolese Francs only via Mobile Money (Vodacom M-Pesa, Orange Money, Airtel Money) or on site.',
              'Malipo kwa Faranga za Kongo pekee kupitia Mobile Money (Vodacom M-Pesa, Orange Money, Airtel Money) au papo hapo.'
            )}
          </span>
        </p>
        <p className="flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#00C2A8] shrink-0 mt-1" />
          <span>
            <strong>{tx(lang, 'Vérification WhatsApp & SOS :', 'Botali WhatsApp & SOS :', 'WhatsApp Verification & SOS:', 'Uthibitishaji wa WhatsApp & SOS:')}</strong>{' '}
            {tx(
              lang,
              'chaque compte est protégé par code secret personnel et contrôle anti-fraude NAYOpro.',
              'kɔnti nyonso ebatelami na kode ya sekele mpe botali ya bokɛngi NAYOpro.',
              'every account is protected by a personal secret PIN and NAYOpro anti-fraud checks.',
              'kila akaunti inalindwa kwa namba ya siri binafsi na ukaguzi wa kuzuia ulaghai wa NAYOpro.'
            )}
          </span>
        </p>
      </div>
    </div>
  );
};

export const EspaceProLandingView: React.FC<{
  currentUser: UserAccount | null;
  onLogin: () => void;
  onRegister: () => void;
  onOpenUpgrade: (mode: 'expert' | 'seller' | 'company') => void;
  onOpenEspaceNayo: () => void;
}> = ({ currentUser, onLogin, onRegister, onOpenUpgrade, onOpenEspaceNayo }) => {
  const { lang, t } = useLanguage();
  return (
    <div className="max-w-4xl mx-auto px-4 py-6 space-y-5">
      <div className="bg-[#071A3E] text-white rounded-3xl p-6 sm:p-8 space-y-3">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[#FFC107]">
          {tx(lang, 'Espace Professionnel NAYOpro', 'Esika ya Basalisisi NAYOpro', 'NAYOpro Professional Space', 'Eneo la Wataalamu NAYOpro')}
        </p>
        <h1 className="font-display font-extrabold text-2xl sm:text-3xl">{t.drawerEspace}</h1>
        <p className="text-sm text-slate-200 max-w-2xl">
          {tx(
            lang,
            'Pilotez vos demandes clients, votre bouton « Je suis Disponible » ON/OFF, vos gains et votre boutique Marché depuis votre tableau de bord pro.',
            'Tambwisa bosɛngi ya bakiliya, butɔ « Nazali Wana » ON/OFF, mbongo na yo mpe butiki na yo na tableau de bord pro.',
            'Manage client requests, your "I am Available" ON/OFF toggle, earnings, and Market shop from your pro dashboard.',
            'Dhibiti maombi ya wateja, kitufe chako cha "Ninapatikana" ON/OFF, mapato na duka lako la Soko kutoka dashibodi yako ya pro.'
          )}
        </p>
        <div className="flex flex-wrap gap-2.5 pt-2">
          {!currentUser ? (
            <>
              <button
                type="button"
                onClick={onLogin}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold"
              >
                <KeyRound className="w-4 h-4" />
                {t.drawerLoginCode}
              </button>
              <button
                type="button"
                onClick={onRegister}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#FFC107] text-[#071A3E] text-xs font-extrabold"
              >
                {t.registerBtn}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onOpenUpgrade('expert')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold"
              >
                <Wrench className="w-4 h-4" />
                {tx(lang, 'Devenir Expert', 'Kokoma Mosalisi', 'Become an Expert', 'Kuwa Mtaalamu')}
              </button>
              <button
                type="button"
                onClick={() => onOpenUpgrade('seller')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#FFC107] text-[#071A3E] text-xs font-extrabold"
              >
                <Store className="w-4 h-4" />
                {tx(lang, 'Ouvrir ma Boutique', 'Fungola Butiki na ngai', 'Open my Shop', 'Fungua Duka Langu')}
              </button>
              <button
                type="button"
                onClick={() => onOpenUpgrade('company')}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/15 text-white text-xs font-extrabold"
              >
                <Building2 className="w-4 h-4 text-[#00C2A8]" />
                {tx(lang, 'Publier une Entreprise', 'Tyá Kompanyi', 'List a Company', 'Chapisha Kampuni')}
              </button>
            </>
          )}
          <button
            type="button"
            onClick={onOpenEspaceNayo}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 text-white text-xs font-bold hover:bg-white/20"
          >
            <Users className="w-4 h-4 text-[#00C2A8]" />
            {tx(lang, 'Espace NAYO Communauté', 'Espace NAYO Bato nyonso', 'Espace NAYO Community', 'Jamii ya Espace NAYO')}
          </button>
          <button
            type="button"
            onClick={() => onOpenUpgrade('expert')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/20 text-white text-xs font-bold"
          >
            <Briefcase className="w-4 h-4 text-[#FFC107]" />
            {tx(lang, '5.000 Fc / mois · 0% petits travaux', '5.000 Fc / sanza · 0% misala mikɛ', '5,000 Fc / month · 0% small jobs', '5,000 Fc / mwezi · 0% kazi ndogo')}
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3">
        <MonetizationTiersStrip />
      </div>
    </div>
  );
};
