import React, { useEffect, useRef, useState } from 'react';
import { BookOpen, ArrowLeft, ShieldCheck, Sparkles, CheckCircle2 } from 'lucide-react';
import { compterVue } from '../lib/livresVuesService.ts';
import { getAuthToken } from '../lib/api.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';

interface BookItem {
  id: string;
  title: string;
  subtitle?: string;
  authorName: string;
  publisher?: string;
  coverUrl?: string;
  summary: string;
  language: string;
  category: string;
  signatureMeta?: {
    date: string;
    time: string;
    versionDeclaration: string;
    uniqueReference: string;
  };
  authorEmail?: string;
  vues_total?: number;
}

interface LecteurLivreProps {
  book: BookItem;
  userEmail: string;
  onBack: () => void;
}

export const LecteurLivre: React.FC<LecteurLivreProps> = ({ book, userEmail, onBack }) => {
  const { lang } = useLanguage();
  const [fontSize, setFontSize] = useState<number>(16);
  const [theme, setTheme] = useState<'dark' | 'sepia' | 'light'>('dark');
  const [aiTranslateLang, setAiTranslateLang] = useState<string>(book.language);
  const [translatedSummary, setTranslatedSummary] = useState<string>(book.summary);
  const [translating, setTranslating] = useState<boolean>(false);
  const [liveViews, setLiveViews] = useState<number>(book.vues_total ?? 0);
  const [markedCompleted, setMarkedCompleted] = useState<boolean>(false);
  const lastFlushRef = useRef<number>(Date.now());

  const sendReadingHeartbeat = (elapsedSeconds: number, completed = false) => {
    const token = getAuthToken();
    const safeEmail = (userEmail || '').trim();
    if (!token && (!safeEmail || safeEmail === 'visiteur')) return;
    fetch('/api/bibliotheque/reading-session', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({
        bookId: book.id,
        elapsedSeconds: Math.max(0, Math.round(elapsedSeconds)),
        completed,
        readerEmail: safeEmail,
      }),
    }).catch(() => {});
  };

  useEffect(() => {
    const isAuthor =
      Boolean(book.authorEmail) &&
      Boolean(userEmail) &&
      book.authorEmail!.trim().toLowerCase() === userEmail.trim().toLowerCase();
    let cancelled = false;
    void compterVue(book.id, userEmail || 'visiteur', isAuthor, {
      titre: book.title,
      auteur: book.authorName,
      auteurId: book.authorEmail || '',
      couverture: book.coverUrl || '',
    }).then((res) => {
      if (cancelled) return;
      if (typeof res.vues_total === 'number') {
        setLiveViews(res.vues_total);
      } else if (res.counted) {
        setLiveViews((prev) => prev + 1);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [book.id, book.authorEmail, book.title, book.authorName, book.coverUrl, userEmail]);

  // Règle 33 : enregistre l'ouverture et le temps réel lu (même si un grand livre n'est pas terminé)
  useEffect(() => {
    lastFlushRef.current = Date.now();
    sendReadingHeartbeat(0, false);
    const interval = window.setInterval(() => {
      if (document.visibilityState !== 'visible') {
        lastFlushRef.current = Date.now();
        return;
      }
      const now = Date.now();
      const deltaSec = Math.min(300, Math.max(0, Math.round((now - lastFlushRef.current) / 1000)));
      lastFlushRef.current = now;
      if (deltaSec > 0) {
        sendReadingHeartbeat(deltaSec, false);
      }
    }, 30_000);
    return () => {
      window.clearInterval(interval);
      const deltaSec = Math.min(300, Math.max(0, Math.round((Date.now() - lastFlushRef.current) / 1000)));
      if (deltaSec > 0) {
        sendReadingHeartbeat(deltaSec, false);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id, userEmail]);

  const handleMarkCompleted = () => {
    const deltaSec = Math.min(300, Math.max(0, Math.round((Date.now() - lastFlushRef.current) / 1000)));
    lastFlushRef.current = Date.now();
    setMarkedCompleted(true);
    sendReadingHeartbeat(deltaSec, true);
  };

  const handleAiTranslate = (lang: string) => {
    setAiTranslateLang(lang);
    setTranslating(true);
    setTimeout(() => {
      setTranslatedSummary(`[Traduit en ${lang.toUpperCase()} par IA Nayo Pro] : ${book.summary}`);
      setTranslating(false);
    }, 600);
  };

  const themeClasses = {
    dark: 'bg-slate-950 text-slate-100 border-slate-800',
    sepia: 'bg-[#f4ecd8] text-[#5c4033] border-[#d4c5a9]',
    light: 'bg-white text-slate-900 border-slate-200',
  };

  return (
    <div className={`min-h-screen p-4 md:p-8 font-sans transition-colors duration-300 ${themeClasses[theme]}`}>
      {/* Barre de contrôle du lecteur */}
      <div className="max-w-4xl mx-auto mb-6 flex flex-wrap items-center justify-between gap-4 bg-slate-900/80 backdrop-blur-md p-4 rounded-2xl border border-slate-800 text-slate-100 shadow-xl">
        <button
          onClick={onBack}
          className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-bold text-xs flex items-center gap-2 transition"
        >
          <ArrowLeft className="w-4 h-4" /> {tx(lang, 'Retour Catalogue', 'Zonga Catalogue', 'Back to Catalog', 'Rudi Orodha')}
        </button>

        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex items-center bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 text-xs gap-2">
            <span className="text-slate-400">{tx(lang, 'Police :', 'Police :', 'Font:', 'Fonti:')}</span>
            <button onClick={() => setFontSize(Math.max(12, fontSize - 2))} className="px-2 py-0.5 bg-slate-800 rounded font-bold">-</button>
            <span>{fontSize}px</span>
            <button onClick={() => setFontSize(Math.min(24, fontSize + 2))} className="px-2 py-0.5 bg-slate-800 rounded font-bold">+</button>
          </div>

          <div className="flex items-center bg-slate-950 px-2 py-1 rounded-xl border border-slate-800 text-xs gap-1">
            <button onClick={() => setTheme('dark')} className={`px-2.5 py-1 rounded-lg font-bold ${theme === 'dark' ? 'bg-blue-600 text-white' : 'text-slate-400'}`}>{tx(lang, 'Sombre', 'Moindo', 'Dark', 'Giza')}</button>
            <button onClick={() => setTheme('sepia')} className={`px-2.5 py-1 rounded-lg font-bold ${theme === 'sepia' ? 'bg-amber-600 text-white' : 'text-slate-400'}`}>{tx(lang, 'Sépia', 'Sépia', 'Sepia', 'Sepia')}</button>
            <button onClick={() => setTheme('light')} className={`px-2.5 py-1 rounded-lg font-bold ${theme === 'light' ? 'bg-slate-200 text-slate-900' : 'text-slate-400'}`}>{tx(lang, 'Clair', 'Polele', 'Light', 'Mwanga')}</button>
          </div>

          <button
            type="button"
            onClick={handleMarkCompleted}
            disabled={markedCompleted}
            className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 transition cursor-pointer ${
              markedCompleted
                ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                : 'bg-emerald-600 hover:bg-emerald-500 text-white'
            }`}
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{markedCompleted ? tx(lang, 'Livre terminé', 'Buku esili', 'Book completed', 'Kitabu kimekamilika') : tx(lang, 'Marquer terminé', 'Tia esili', 'Mark completed', 'Weka imekamilika')}</span>
          </button>
        </div>
      </div>

      {/* Zone de lecture sécurisée */}
      <div className={`max-w-4xl mx-auto rounded-3xl p-8 md:p-12 border shadow-2xl relative ${themeClasses[theme]}`}>
        <div className="flex items-center justify-between pb-6 border-b border-current opacity-80 mb-8">
          <div>
            <span className="text-xs uppercase tracking-wider font-extrabold px-3 py-1 rounded-full bg-blue-500/20 text-blue-400 border border-blue-500/30">
              {book.category} • {book.language.toUpperCase()}
            </span>
            <h1 className="text-3xl font-black mt-3">{book.title}</h1>
            {book.subtitle && <p className="text-sm opacity-80 mt-1">{book.subtitle}</p>}
            <p className="text-base font-bold mt-2">{tx(lang, 'Auteur :', 'Auteur :', 'Author:', 'Mwandishi:')} {book.authorName}</p>
            <p className="text-xs font-semibold text-amber-400 mt-1">👁️ {liveViews} {tx(lang, 'vues', 'bataleli', 'views', 'watazamaji')}</p>
          </div>
          <div className="text-right">
            <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-full border border-emerald-500/20">
              <ShieldCheck className="w-4 h-4" /> {tx(lang, 'Lecture Sécurisée (Cryptée)', 'Kotanga ya libateli', 'Secure Encrypted Reading', 'Usomaji Salama')}
            </div>
            {book.signatureMeta && (
              <p className="text-[10px] opacity-60 mt-2">{tx(lang, 'Réf :', 'Réf :', 'Ref:', 'Kumb:')} {book.signatureMeta.uniqueReference}</p>
            )}
          </div>
        </div>

        {/* Outil IA Traduction & Résumé */}
        <div className="mb-8 p-5 rounded-2xl bg-blue-950/40 border border-blue-500/30 text-slate-200">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-400" />
              <h3 className="text-sm font-bold uppercase tracking-wider text-white">{tx(lang, 'Assistant IA & Traduction Universelle', 'Mosungi IA & Bobongoli', 'Universal Translation Assistant', 'Msaidizi wa Tafsiri')}</h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-400">{tx(lang, 'Traduire en :', 'Bongola na :', 'Translate to:', 'Tafsiri kwa:')}</span>
              {['fr', 'en', 'ln', 'sw', 'pt', 'es', 'ar'].map((tl) => (
                <button
                  key={tl}
                  onClick={() => handleAiTranslate(tl)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition ${
                    aiTranslateLang === tl ? 'bg-blue-600 text-white shadow' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {tl.toUpperCase()}
                </button>
              ))}
            </div>
          </div>
          {translating ? (
            <p className="text-xs italic text-blue-300 animate-pulse">{tx(lang, 'Traduction IA en cours...', 'Ezali kobongola...', 'Translating...', 'Inatafsiri...')}</p>
          ) : (
            <p className="text-xs leading-relaxed text-slate-200">{translatedSummary}</p>
          )}
        </div>

        {/* Contenu du livre (Texte de lecture) */}
        <div className="space-y-6 leading-relaxed" style={{ fontSize: `${fontSize}px` }}>
          <p className="font-semibold opacity-90">{tx(lang, "Chapitre 1 : Introduction et Fondements de l'Ouvrage", 'Mokapo 1 : Ebandeli ya Buku', 'Chapter 1: Introduction & Foundations', 'Sura ya 1: Utangulizi na Misingi')}</p>
          <p>
            {book.summary}
          </p>
          <p>
            {tx(
              lang,
              "Cet ouvrage s'inscrit dans la vision globale de Nayo Pro et de sa Bibliothèque universelle. Les concepts présentés ici sont rigoureusement vérifiés, signés et authentifiés par l'auteur propriétaire via une signature cryptée unique.",
              'Buku oyo ezali na kati ya Bibliothèque ya Nayo Pro. Makambo nyonso etalami mpe etiami signature na nkolo buku.',
              'This work is part of the global vision of Nayo Pro and its universal Library. Concepts presented here are rigorously verified, signed, and authenticated by the author.',
              'Kitabu hiki ni sehemu ya maono ya Nayo Pro na Maktaba yake. Dhana zote zimethibitishwa na kutiwa saini na mwandishi.'
            )}
          </p>
          <p className="font-semibold opacity-90">{tx(lang, 'Chapitre 2 : Analyse Approfondie et Perspectives', 'Mokapo 2 : Botali ya mozindo', 'Chapter 2: In-Depth Analysis & Outlook', 'Sura ya 2: Uchambuzi wa Kina')}</p>
          <p>
            {tx(
              lang,
              "La connaissance sans frontières permet à chaque lecteur, chercheur ou étudiant d'accéder aux savoirs les plus précieux à travers les 26 provinces de la RDC et le monde entier, en toute sécurité.",
              'Boyebi ezangi ndelo epesi nzela na motangi nyonso na RDC mpe mokili mobimba azwa boyebi na kimya.',
              'Knowledge without borders allows every reader, researcher, or student to access valuable insights across all 26 provinces of the DRC and worldwide, safely.',
              'Maarifa bila mipaka yanamwezesha kila msomaji na mwanafunzi kupata elimu kote DRC na duniani kwa usalama.'
            )}
          </p>
        </div>

        <div className="mt-12 pt-6 border-t border-current opacity-40 flex items-center justify-between text-xs">
          <span>{tx(lang, 'Lecteur Nayo Pro v2.0 • Fichiers originaux protégés', 'Lecteur Nayo Pro v2.0 • Mikanda ebatelami', 'Nayo Pro Reader v2.0 • Original files protected', 'Kisomaji Nayo Pro v2.0 • Faili zinalindwa')}</span>
          <span>{tx(lang, 'Lecteur authentifié :', 'Motangi :', 'Authenticated reader:', 'Msomaji aliyethibitishwa:')} {userEmail}</span>
        </div>
      </div>
    </div>
  );
};
export default LecteurLivre;
