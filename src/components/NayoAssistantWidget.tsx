import React, { useEffect, useRef, useState } from 'react';
import { Bot, CheckCircle2, MapPin, MessageCircle, MessageSquare, Send, Sparkles, Truck, X } from 'lucide-react';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import { api, buildWhatsAppLink, getContactGoUrl } from '../lib/api.ts';
import { useLanguage, tx } from '../lib/i18n.tsx';
import type { ExpertProfile, JobOffer, MachineryItem, MaterialItem, UserAccount } from '../types.ts';

interface ChatItem {
  id: string;
  sender: 'bot' | 'user';
  text: string;
  providers?: Array<{ provider: ExpertProfile; distanceKm: number; etaMinutes: number }>;
  materials?: MaterialItem[];
  machinery?: MachineryItem[];
  jobs?: JobOffer[];
  canLeaveDemand?: boolean;
  canContactFounder?: boolean;
  unknownFallback?: boolean;
  founderWhatsapp?: string;
  originalQuery?: string;
}

interface NayoAssistantWidgetProps {
  currentUser: UserAccount | null;
  userProvince?: string;
  userCommune?: string;
  onSelectProvider: (provider: ExpertProfile) => void;
  onNavigateJobs: () => void;
}

const HISTORY_STORAGE_KEY = 'nayopro_assistant_history_v3';

function getFaqPrompts(lang: 'fr' | 'ln' | 'en' | 'sw'): string[] {
  if (lang === 'ln') {
    return [
      'Ndenge nini kokomisa kombo?',
      'Ndenge nini kozwa expert?',
      'Ndenge nini koteka?',
      'Ndenge nini kofutela engin?',
      'Ndenge nini kokoma partenaire?',
    ];
  }
  if (lang === 'en') {
    return [
      'How do I sign up?',
      'How to find an expert?',
      'How to sell?',
      'How to rent machinery?',
      'How to become a partner?',
    ];
  }
  if (lang === 'sw') {
    return [
      'Ninajisajili vipi?',
      'Kupata mtaalamu vipi?',
      'Ninauzaje?',
      'Kukodi mtambo vipi?',
      'Kuwa mshirika vipi?',
    ];
  }
  return [
    "Comment m'inscrire ?",
    'Comment trouver un expert ?',
    'Comment vendre ?',
    'Comment louer un engin ?',
    'Comment devenir partenaire ?',
  ];
}

function getWelcomeMsg(lang: 'fr' | 'ln' | 'en' | 'sw'): ChatItem {
  return {
    id: 'welcome',
    sender: 'bot',
    text: tx(
      lang,
      'Mbote ! Je suis Assistant NAYO 24/7 (Français, Lingala, Anglais & Swahili). Posez votre question ou touchez un raccourci ci-dessous.',
      'Mbote ! Nazali Mosungi NAYO 24/7. Tuna motuna na yo to finika moko ya ba raccourcis na se.',
      'Hello! I am NAYO Assistant 24/7. Ask your question or tap a shortcut below.',
      'Habari! Mimi ni Msaidizi wa NAYO 24/7. Uliza swali lako au gusa njia ya mkato hapa chini.'
    ),
  };
}

function loadSavedHistory(lang: 'fr' | 'ln' | 'en' | 'sw'): ChatItem[] {
  return [getWelcomeMsg(lang)];
}

export const NayoAssistantWidget: React.FC<NayoAssistantWidgetProps> = ({
  currentUser,
  userProvince = 'Kinshasa',
  userCommune = '',
  onSelectProvider,
  onNavigateJobs,
}) => {
  const { lang, t } = useLanguage();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatItem[]>(() => loadSavedHistory(lang));
  const faqPrompts = getFaqPrompts(lang);

  const [demandPhone, setDemandPhone] = useState(currentUser?.phone || '');
  const [demandSavedMsg, setDemandSavedMsg] = useState('');
  const [isScrollingCompact, setIsScrollingCompact] = useState(false);
  const scrollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const onScroll = () => {
      setIsScrollingCompact(true);
      if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
      scrollTimerRef.current = window.setTimeout(() => {
        setIsScrollingCompact(false);
      }, 3000);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (scrollTimerRef.current) window.clearTimeout(scrollTimerRef.current);
    };
  }, []);

  const handleSend = async (customText?: string) => {
    const query = (customText ?? input).trim();
    if (!query || loading) return;
    if (!customText) setInput('');
    setDemandSavedMsg('');

    const userMsg: ChatItem = { id: `u-${Date.now()}`, sender: 'user', text: query };
    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);
    try {
      const res = await api.queryAssistant({
        message: query,
        province: currentUser?.currentProvince || currentUser?.province || userProvince,
        commune: currentUser?.currentCommune || currentUser?.commune || userCommune,
      });
      const mats = res.materials || [];
      const machs = res.machinery || [];
      const hasResults =
        res.providers.length > 0 || res.jobs.length > 0 || mats.length > 0 || machs.length > 0;
      const botMsg: ChatItem = {
        id: `b-${Date.now()}`,
        sender: 'bot',
        text: res.reply,
        providers: res.providers,
        materials: mats,
        machinery: machs,
        jobs: res.jobs,
        canLeaveDemand: !hasResults && !res.canContactFounder,
        canContactFounder: Boolean(res.canContactFounder || res.unknownFallback),
        unknownFallback: Boolean(res.unknownFallback),
        founderWhatsapp: res.founderWhatsapp || BRAND_INFO.phoneRaw,
        originalQuery: query,
      };
      setMessages((prev) => [...prev, botMsg]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          sender: 'bot',
          text:
            err instanceof Error
              ? err.message
              : tx(lang, 'Erreur de connexion avec NAYO.', 'Libunga ya boyokani na NAYO.', 'Connection error with NAYO.', 'Hitilafu ya muunganisho na NAYO.'),
          canContactFounder: true,
          founderWhatsapp: BRAND_INFO.phoneRaw,
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleLeaveDemand = async (queryText: string) => {
    const phone = demandPhone.trim() || currentUser?.phone || '';
    if (!phone) {
      setDemandSavedMsg(
        tx(
          lang,
          'Entrez votre numéro WhatsApp pour enregistrer la demande.',
          'Kotisa nimero na yo ya WhatsApp mpo na kobomba senga.',
          'Enter your WhatsApp number to save the request.',
          'Weka nambari yako ya WhatsApp ili kuhifadhi ombi.'
        )
      );
      return;
    }
    try {
      const res = await api.createDemand({
        query: queryText,
        service: queryText.slice(0, 80),
        province: currentUser?.currentProvince || currentUser?.province || userProvince,
        commune: currentUser?.currentCommune || currentUser?.commune || userCommune || 'Gombe',
        userName:
          currentUser?.name ||
          tx(lang, 'Visiteur NAYOPRO', 'Mobembi NAYOPRO', 'NAYOPRO Visitor', 'Mgeni wa NAYOPRO'),
        userPhone: phone,
        urgent: true,
      });
      setDemandSavedMsg(
        tx(
          lang,
          `Demande enregistrée ! ${res.pingedCount} expert(s) DISPO ont été notifiés en urgence.`,
          `Senga ebombami ! Ba experts DISPO ${res.pingedCount} bayebisami na mbangu.`,
          `Request saved! ${res.pingedCount} AVAILABLE expert(s) were urgently notified.`,
          `Ombi limehifadhiwa! Wataalamu ${res.pingedCount} WANAOPATIKANA wamearifiwa haraka.`
        )
      );
    } catch (err) {
      setDemandSavedMsg(
        err instanceof Error
          ? err.message
          : tx(lang, "Erreur lors de l'envoi.", 'Libunga na kotinda.', 'Sending error.', 'Hitilafu ya kutuma.')
      );
    }
  };

  return (
    <div className="fixed bottom-[66px] lg:bottom-4 right-2 sm:right-4 z-30">
      {!open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={tx(lang, 'Discuter avec NAYO', 'Solola na NAYO', 'Chat with NAYO', 'Zungumza na NAYO')}
          className={`inline-flex items-center gap-1.5 bg-[#071A3E] hover:bg-[#0A2A5E] text-white border border-[#00C2A8]/70 font-extrabold text-[10px] sm:text-[11px] px-2.5 py-1.5 rounded-xl shadow-lg transition-all duration-300 ${
            isScrollingCompact ? 'opacity-85 scale-95 px-2' : 'opacity-100'
          }`}
        >
          <span className="w-4 h-4 sm:w-5 sm:h-5 rounded-md bg-[#00C2A8] text-[#071A3E] flex items-center justify-center shrink-0">
            <Bot className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
          </span>
          {!isScrollingCompact && <span className="whitespace-nowrap">{tx(lang, 'Discuter avec NAYO', 'Solola na NAYO', 'Chat with NAYO', 'Zungumza na NAYO')}</span>}
        </button>
      ) : (
        <div className="w-[calc(100vw-1.5rem)] sm:w-96 bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[74vh]">
          {/* Header */}
          <div className="bg-[#071A3E] text-white px-4 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#00C2A8] text-[#071A3E] flex items-center justify-center">
                <Bot className="w-5 h-5" />
              </div>
              <div>
                <div className="font-extrabold text-sm flex items-center gap-1.5">
                  {tx(lang, 'Assistant NAYO 24/7', 'Mosungi NAYO 24/7', 'NAYO Assistant 24/7', 'Msaidizi NAYO 24/7')}
                  <Sparkles className="w-3.5 h-3.5 text-[#FFC107]" />
                </div>
                <div className="text-[11px] text-emerald-300">
                  {tx(lang, 'Français · Lingala · English · Swahili · RDC', 'Lingala · Français · English · Swahili · RDC', 'English · Français · Lingala · Swahili · DRC', 'Kiswahili · Français · Lingala · English · DRC')}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="p-1.5 rounded-xl hover:bg-white/10 text-slate-300"
              aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 5 Raccourcis FAQ officiels */}
          <div className="px-3 py-2 bg-slate-50 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {faqPrompts.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => void handleSend(q)}
                className="text-[11px] font-bold bg-white border border-slate-200 text-slate-700 hover:border-[#00C2A8] px-2.5 py-1 rounded-lg whitespace-nowrap shrink-0"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#F5F7FB]">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.sender === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-line ${
                    m.sender === 'user'
                      ? 'bg-[#071A3E] text-white'
                      : 'bg-white border border-slate-200 text-slate-800 shadow-xs'
                  }`}
                >
                  {m.text}
                </div>

                {m.providers && m.providers.length > 0 && (
                  <div className="w-full space-y-2 mt-2">
                    {m.providers.map(({ provider, distanceKm, etaMinutes }) => (
                      <div
                        key={provider.id}
                        className="bg-white border border-slate-200 rounded-2xl p-3 text-xs space-y-1.5 shadow-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-extrabold text-[#071A3E] truncate">
                            {provider.name}
                          </span>
                          {provider.dispoNow && (
                            <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md shrink-0">
                              {tx(lang, 'DISPO MAINTENANT', 'AZALI SIKA OYO', 'AVAILABLE NOW', 'ANAPATIKANA SASA')}
                            </span>
                          )}
                        </div>
                        <div className="text-slate-600 flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#00C2A8] shrink-0" />
                          <span>
                            {provider.profession} · {provider.currentCommune || provider.commune} (~{distanceKm} km · {etaMinutes} min)
                          </span>
                        </div>
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setOpen(false);
                              onSelectProvider(provider);
                            }}
                            className="flex-1 bg-[#071A3E] text-white font-bold py-1.5 rounded-lg text-[11px]"
                          >
                            {tx(lang, 'Voir Fiche', 'Tala Fiche', 'View Profile', 'Tazama Wasifu')}
                          </button>
                          <a
                            href={getContactGoUrl(
                              'provider',
                              provider.id,
                              'whatsapp',
                              `Mbote ${provider.name}, NAYOPRO (www.nayopro.pro).`,
                              'assistant-widget'
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 text-center bg-[#00C2A8] text-[#071A3E] font-extrabold py-1.5 rounded-lg text-[11px]"
                          >
                            WhatsApp
                          </a>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {m.materials && m.materials.length > 0 && (
                  <div className="w-full space-y-1.5 mt-2">
                    {m.materials.map((mat) => (
                      <div key={mat.id} className="bg-white border border-slate-200 rounded-xl p-2.5 text-xs flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-extrabold text-[#071A3E] truncate">{mat.name}</p>
                          <p className="text-slate-500 truncate">
                            {mat.priceCdf.toLocaleString(lang === 'en' ? 'en-US' : lang === 'sw' ? 'sw-KE' : 'fr-FR')} CDF / {mat.unit} · {mat.commune}
                          </p>
                        </div>
                        <a
                          href={getContactGoUrl(
                            'material',
                            mat.id,
                            'whatsapp',
                            tx(
                              lang,
                              `Bonjour, je veux commander : ${mat.name}`,
                              `Mbote, nalingi kosomba : ${mat.name}`,
                              `Hello, I want to order: ${mat.name}`,
                              `Habari, nataka kuagiza: ${mat.name}`
                            ),
                            'assistant-widget'
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] font-extrabold text-[11px] shrink-0"
                        >
                          WhatsApp
                        </a>
                      </div>
                    ))}
                  </div>
                )}

                {m.machinery && m.machinery.length > 0 && (
                  <div className="w-full space-y-1.5 mt-2">
                    {m.machinery.map((eng) => (
                      <div key={eng.id} className="bg-white border border-slate-200 rounded-xl p-2.5 text-xs flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-extrabold text-[#071A3E] flex items-center gap-1 truncate">
                            <Truck className="w-3.5 h-3.5 text-[#00C2A8] shrink-0" />
                            <span>{eng.name}</span>
                          </p>
                          <p className="text-slate-500">
                            {eng.pricePerDayCdf.toLocaleString(lang === 'en' ? 'en-US' : lang === 'sw' ? 'sw-KE' : 'fr-FR')} CDF/{tx(lang, 'jour', 'mokolo', 'day', 'siku')} · {eng.commune} · {eng.status}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {m.jobs && m.jobs.length > 0 && (
                  <div className="w-full mt-2 space-y-1.5">
                    {m.jobs.map((j) => (
                      <button
                        key={j.id}
                        type="button"
                        onClick={() => {
                          setOpen(false);
                          onNavigateJobs();
                        }}
                        className="w-full text-left bg-white border border-slate-200 rounded-xl p-2.5 text-xs hover:border-[#00C2A8]"
                      >
                        <div className="font-extrabold text-[#071A3E]">{j.title}</div>
                        <div className="text-slate-500">
                          {j.companyName} · {j.commune} · {j.type}
                        </div>
                      </button>
                    ))}
                  </div>
                )}

                {m.canContactFounder && (
                  <div className="w-full mt-2">
                    <a
                      href={buildWhatsAppLink(
                        `NAYOPRO: "${m.originalQuery || 'NAYOPRO'}".`,
                        m.founderWhatsapp || BRAND_INFO.phoneRaw
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 bg-[#00C2A8] hover:bg-[#00b098] text-[#071A3E] font-extrabold text-xs py-2.5 px-3 rounded-xl shadow-xs"
                    >
                      <MessageCircle className="w-4 h-4 shrink-0" />
                      <span>
                        {tx(
                          lang,
                          'Contacter NAYOPRO sur WhatsApp',
                          'Solola na NAYOPRO na WhatsApp',
                          'Contact NAYOPRO on WhatsApp',
                          'Wasiliana na NAYOPRO WhatsApp'
                        )}
                      </span>
                    </a>
                  </div>
                )}

                {m.canLeaveDemand && m.originalQuery && (
                  <div className="w-full mt-2 bg-amber-50 border border-amber-200 rounded-2xl p-3 space-y-2 text-xs">
                    <div className="font-bold text-amber-950">
                      {tx(
                        lang,
                        'Laisser ma demande à NAYOPRO (alerte aux experts DISPO) :',
                        'Tika senga na ngai na NAYOPRO (eyebisi ba experts DISPO) :',
                        'Leave my request to NAYOPRO (alerts AVAILABLE experts):',
                        'Acha ombi langu kwa NAYOPRO (taarifa kwa wataalamu):'
                      )}
                    </div>
                    {!currentUser?.phone && (
                      <input
                        type="tel"
                        value={demandPhone}
                        onChange={(e) => setDemandPhone(e.target.value)}
                        placeholder={tx(lang, 'Votre WhatsApp (ex: +243 812...)', 'WhatsApp na yo (ex: +243 812...)', 'Your WhatsApp (e.g., +243 812...)', 'WhatsApp yako (mfano: +243 812...)')}
                        className="w-full rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 text-xs"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => void handleLeaveDemand(m.originalQuery!)}
                      className="w-full bg-[#071A3E] text-white font-extrabold py-2 rounded-xl"
                    >
                      {tx(lang, 'Laisser ma demande à NAYOPRO', 'Tika senga na ngai na NAYOPRO', 'Send request to NAYOPRO', 'Tuma ombi kwa NAYOPRO')}
                    </button>
                    {demandSavedMsg && (
                      <div className="flex items-center gap-1 text-emerald-700 font-bold">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{demandSavedMsg}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}
            {loading && (
              <div className="text-xs text-slate-500 italic flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[#00C2A8]" />
                {tx(lang, 'NAYO recherche les meilleurs profils en RDC...', 'NAYO azoluka ba profils ya malamu na RDC...', 'NAYO is finding the best profiles in DRC...', 'NAYO inatafuta wataalamu bora DRC...')}
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="p-3 bg-white border-t border-slate-200 flex items-center gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={tx(lang, 'Écrivez votre message...', 'Koma sango na yo...', 'Write your message...', 'Andika ujumbe wako...')}
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#00C2A8]"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="p-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] hover:bg-[#00b098] disabled:opacity-50"
              aria-label={tx(lang, 'Envoyer', 'Tinda', 'Send', 'Tuma')}
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
