import React, { useState, useEffect } from 'react';
import { BookOpen, Search, Filter, ShieldCheck, UserCheck, Calendar, BookMarked, ArrowLeft, Sparkles, ShoppingBag, Globe, CheckCircle, Users } from 'lucide-react';
import EspaceAuteur from './EspaceAuteur';
import LecteurLivre from './LecteurLivre';
import MesLivres from './MesLivres';
import { INITIAL_DEPARTMENTS } from '../data/kinshasaData.ts';
import { suggererGroupe } from '../lib/communauteService.ts';
import { fetchLivresFirestorePublicSafe } from '../lib/exemplesService.ts';
import {
  filterRealPublicItems,
  mergePreserveRealOnEmptyOrError,
} from '../lib/publicationsResilience.ts';
import { formatDecimalFr, formatSpaced, useCurrency } from '../lib/currency.tsx';
import { getAuthToken } from '../lib/api.ts';
import { tx, useLanguage, translateDynamicContent } from '../lib/i18n.tsx';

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
  departmentId?: string;
  subServiceId?: string;
  priceCdf?: number;
  priceUsd?: number;
  signatureMeta?: {
    date: string;
    time: string;
    versionDeclaration: string;
    uniqueReference: string;
  };
  authorEmail?: string;
  vues_total?: number;
  exemple?: boolean;
}

interface BibliothequeViewProps {
  onBackToMain?: () => void;
  onOpenCommunaute?: (theme?: string) => void;
  onOpenMarket?: () => void;
  onOpenEspaceNayo?: () => void;
  isAdmin?: boolean;
  currentUserEmail?: string;
}

export const BibliothequeView: React.FC<BibliothequeViewProps> = ({
  onBackToMain,
  onOpenCommunaute,
  onOpenMarket,
  onOpenEspaceNayo,
  isAdmin = false,
  currentUserEmail = '',
}) => {
  const { rates } = useCurrency();
  const { lang } = useLanguage();
  const [books, setBooks] = useState<BookItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadErrorNotice, setLoadErrorNotice] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('TOUS');
  const [selectedLanguage, setSelectedLanguage] = useState('TOUS');
  const [selectedDepartment, setSelectedDepartment] = useState('TOUS');
  const [activeTab, setActiveTab] = useState<'catalogue' | 'espace_auteur' | 'mes_livres'>('catalogue');
  const [readingBook, setReadingBook] = useState<BookItem | null>(null);
  const [customLanguages, setCustomLanguages] = useState<string[]>(['fr', 'en', 'ln', 'sw', 'pt', 'es', 'ar']);
  const [newLangInput, setNewLangInput] = useState('');
  const [aiInsights, setAiInsights] = useState<string | null>(null);
  const [suggestedGroupNames, setSuggestedGroupNames] = useState<Record<string, string>>({});
  const [bestReader, setBestReader] = useState<{
    readerName: string;
    booksOpened: number;
    booksCompleted: number;
    readingMinutes: number;
    readerScore: number;
  } | null>(null);

  useEffect(() => {
    fetchBooks();
    let cancelled = false;
    fetch('/api/public/rule33/winners')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (cancelled || !data?.bestReader) return;
        setBestReader(data.bestReader);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const uniqueThemes = Array.from(new Set(books.map((b) => b.category).filter(Boolean)));
    if (uniqueThemes.length === 0) return;
    let cancelled = false;
    Promise.all(
      uniqueThemes.slice(0, 8).map(async (theme) => {
        const list = await suggererGroupe(theme);
        return [theme, list[0]?.nom || 'Entrepreneurs et PME'] as const;
      })
    )
      .then((pairs) => {
        if (cancelled) return;
        const map: Record<string, string> = {};
        for (const [theme, grpName] of pairs) map[theme] = grpName;
        setSuggestedGroupNames(map);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [books]);

  const fetchBooks = async () => {
    try {
      setLoading(true);
      let apiOk = false;
      const [apiBooks, fsRes] = await Promise.all([
        fetch('/api/bibliotheque/books')
          .then(async (res) => {
            if (!res.ok) return [] as BookItem[];
            apiOk = true;
            const parsed = await res.json();
            return Array.isArray(parsed) ? (parsed as BookItem[]) : [];
          })
          .catch(() => [] as BookItem[]),
        fetchLivresFirestorePublicSafe(50),
      ]);

      const merged: BookItem[] = Array.isArray(apiBooks) ? [...apiBooks] : [];
      const seenIds = new Set(merged.map((b) => b.id));
      for (const fb of fsRes.items) {
        if (seenIds.has(fb.id)) continue;
        seenIds.add(fb.id);
        merged.push({
          id: fb.id,
          title: fb.titre,
          authorName: fb.auteur,
          coverUrl: fb.couverture,
          summary: fb.resume,
          language: 'fr',
          category: fb.categorie,
          priceCdf: fb.prixCDF,
          priceUsd: fb.prixUSD,
          vues_total: fb.vues_total,
          exemple: fb.exemple,
        });
      }

      const realBooks = filterRealPublicItems(merged);
      const bothFailed = !apiOk && !fsRes.ok;

      setBooks((prev) => {
        const res = mergePreserveRealOnEmptyOrError(prev, realBooks, {
          loadFailed: bothFailed,
          allowIntentionalEmpty: !bothFailed && realBooks.length === 0,
          cacheKey: 'livres',
        });
        if (bothFailed) {
          setLoadErrorNotice(
            res.items.length > 0
              ? 'Connexion temporairement indisponible : affichage des derniers ouvrages réels connus (aucun exemple démo).'
              : 'Impossible de charger le catalogue de la bibliothèque depuis Firebase/serveur pour le moment.'
          );
        } else {
          setLoadErrorNotice(null);
        }
        return res.items;
      });
    } catch (err) {
      console.error('Erreur chargement catalogue:', err);
      setLoadErrorNotice('Erreur lors du chargement de la bibliothèque. Les derniers ouvrages réels connus sont conservés.');
    } finally {
      setLoading(false);
    }
  };

  const categories = [
    'TOUS',
    'Science & Technologie',
    'Littérature & Romans',
    'Économie & Gestion',
    'Histoire & Philosophie',
    'Droit & Politique',
    'Santé & Sciences Médicales',
    'Jeunesse & Éducation',
  ];

  const handleAddLanguage = (e: React.FormEvent) => {
    e.preventDefault();
    if (newLangInput.trim() && !customLanguages.includes(newLangInput.trim().toLowerCase())) {
      setCustomLanguages([...customLanguages, newLangInput.trim().toLowerCase()]);
      setSelectedLanguage(newLangInput.trim().toLowerCase());
      setNewLangInput('');
    }
  };

  const handleBuyBook = async (book: BookItem) => {
    const token = getAuthToken();
    if (!token) {
      setLoadErrorNotice('Veuillez vous connecter à votre compte NAYOpro pour acquérir cet ouvrage.');
      return;
    }
    try {
      const res = await fetch('/api/bibliotheque/buy', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          bookId: book.id,
          userEmail: currentUserEmail,
          currency: 'USD',
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setLoadErrorNotice(data.message || tx(lang, 'Ouvrage gratuit ajouté à "Mes Livres".', 'Buku ya ofele ebakisami na "Buku na Ngai".', 'Free book added to "My Books".', 'Kitabu cha bure kimeongezwa kwenye "Vitabu Vyangu".'));
        setActiveTab('mes_livres');
      } else {
        setLoadErrorNotice(data.error || tx(lang, 'Paiement vérifié requis avant l’acquisition de cet ouvrage.', 'Futa ya solo esengeli liboso ya kozwa buku oyo.', 'Verified payment required before acquiring this book.', 'Malipo yaliyothibitishwa yanahitajika kabla ya kupata kitabu hiki.'));
      }
    } catch (err) {
      console.error('Erreur achat:', err);
      setLoadErrorNotice(tx(lang, 'Connexion interrompue. Veuillez réessayer.', 'Connexion ekatanaki. Meka lisusu.', 'Connection interrupted. Please try again.', 'Muunganisho umekatika. Tafadhali jaribu tena.'));
    }
  };

  const filteredBooks = books.filter((b) => {
    if (b.exemple === true) return false;
    const matchesSearch =
      b.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      b.authorName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (b.summary && b.summary.toLowerCase().includes(searchQuery.toLowerCase()));
    const matchesCat = selectedCategory === 'TOUS' || b.category === selectedCategory;
    const matchesLang = selectedLanguage === 'TOUS' || b.language.toLowerCase() === selectedLanguage.toLowerCase();
    const matchesDept = selectedDepartment === 'TOUS' || b.departmentId === selectedDepartment;
    return matchesSearch && matchesCat && matchesLang && matchesDept;
  });

  if (readingBook) {
    return <LecteurLivre book={readingBook} userEmail={currentUserEmail} onBack={() => setReadingBook(null)} />;
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8 font-sans">
      {/* Navigation séparée : Bibliothèque | Communauté | Marché */}
      <nav className="max-w-7xl mx-auto mb-5 flex flex-wrap items-center gap-2.5 bg-slate-900/90 border border-slate-800 p-3 rounded-2xl shadow-lg">
        <button
          type="button"
          aria-current="page"
          className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-black flex items-center gap-1.5 shadow"
        >
          <BookOpen className="w-4 h-4" /> NAYOpro {tx(lang, 'Bibliothèque', 'Bibliothèque', 'Library', 'Maktaba')}
        </button>
        {onOpenCommunaute && (
          <button
            type="button"
            onClick={() => onOpenCommunaute()}
            className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-teal-900/40 text-[#00C2A8] border border-[#00C2A8]/30 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Users className="w-4 h-4" /> NAYOpro {tx(lang, 'Communauté', 'Communauté', 'Community', 'Jamii')}
          </button>
        )}
        {onOpenMarket && (
          <button
            type="button"
            onClick={onOpenMarket}
            className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-amber-900/30 text-[#FFC107] border border-amber-500/30 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <ShoppingBag className="w-4 h-4" /> {tx(lang, 'Marché NAYOpro', 'Zando NAYOpro', 'NAYOpro Market', 'Soko ya NAYOpro')}
          </button>
        )}
        {onOpenEspaceNayo && (
          <button
            type="button"
            onClick={onOpenEspaceNayo}
            className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-teal-900/40 text-[#00C2A8] border border-[#00C2A8]/30 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Sparkles className="w-4 h-4 text-[#FFC107]" /> {tx(lang, 'Espace Nayo', 'Espace Nayo', 'NAYO Space', 'Eneo la Nayo')}
          </button>
        )}
      </nav>
      {/* En-tête de la Bibliothèque Nayo Pro V9 */}
      <div className="max-w-7xl mx-auto mb-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 bg-gradient-to-r from-blue-900/70 via-indigo-950/90 to-slate-900 p-6 md:p-8 rounded-3xl border border-blue-500/30 shadow-2xl">
          <div className="flex items-center gap-4">
            <div className="p-3.5 bg-blue-600 rounded-2xl text-white shadow-xl shadow-blue-600/30">
              <BookOpen className="w-8 h-8" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs uppercase tracking-wider bg-blue-500/20 text-blue-300 px-3 py-1 rounded-full border border-blue-500/30 font-bold">
                  NAYO PRO {tx(lang, 'BIBLIOTHÈQUE V9', 'BIBLIOTHÈQUE V9', 'LIBRARY V9', 'MAKTABA V9')}
                </span>
                <span className="text-xs text-emerald-400 font-semibold flex items-center gap-1">
                  <ShieldCheck className="w-4 h-4" /> {tx(lang, 'Certifié & Sécurisé', 'Endimami & Ebatelami', 'Certified & Secure', 'Imethibitishwa & Salama')}
                </span>
              </div>
              <h1 className="text-2xl md:text-4xl font-black text-white mt-1.5">
                {tx(lang, 'La Connaissance sans Frontières', 'Boyebi Kozanga Ndelo', 'Knowledge Without Borders', 'Maarifa Bila Mipaka')}
              </h1>
              <p className="text-sm text-slate-300">
                {tx(
                  lang,
                  'Relié aux 20 départements et sous-services Nayo Pro • Multilingue sans limite',
                  'Esalisami mpo na ba départements 20 • Multilingue',
                  'Connected to the 20 departments & sub-services • Unlimited Multilingual',
                  'Imeunganishwa na idara 20 • Lugha nyingi bila kikomo'
                )}
              </p>
              {bestReader && (
                <div className="mt-3 inline-flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-xl bg-amber-400/15 border border-amber-400/40 text-amber-200 text-xs font-bold">
                  <span>{tx(lang, '🏆 MEILLEUR LECTEUR DU MOIS :', '🏆 MOTEKI BUKU YA MALAMU :', '🏆 TOP READER OF THE MONTH:', '🏆 MSOMAJI BORA WA MWEZI:')}</span>
                  <strong className="text-white">{bestReader.readerName}</strong>
                  <span className="text-amber-300/90">
                    ({bestReader.booksOpened} {tx(lang, 'ouvert(s)', 'efungwama', 'opened', 'imefunguliwa')} · {bestReader.booksCompleted} {tx(lang, 'terminé(s)', 'esila', 'completed', 'imekamilika')} · {bestReader.readingMinutes.toFixed(1)} {tx(lang, 'min lues', 'min etangama', 'min read', 'dak zilisomwa')})
                  </span>
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            {onBackToMain && (
              <button
                onClick={onBackToMain}
                className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-xl font-semibold text-sm flex items-center gap-2 transition border border-slate-700"
              >
                <ArrowLeft className="w-4 h-4" /> {tx(lang, 'Retour NAYOpro', 'Zonga NAYOpro', 'Back to NAYOpro', 'Rudi NAYOpro')}
              </button>
            )}
            <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800">
              <button
                onClick={() => setActiveTab('catalogue')}
                className={`px-4 py-2 rounded-lg text-sm font-bold transition ${
                  activeTab === 'catalogue' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                {tx(lang, 'Catalogue Public', 'Katalogi ya Bato Nyonso', 'Public Catalog', 'Katalogi ya Umma')}
              </button>
              <button
                onClick={() => setActiveTab('mes_livres')}
                className={`px-4 py-2 rounded-lg text-sm font-bold transition flex items-center gap-1.5 ${
                  activeTab === 'mes_livres' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                <BookMarked className="w-4 h-4" /> {tx(lang, 'Mes Livres', 'Buku na Ngai', 'My Books', 'Vitabu Vyangu')}
              </button>
              <button
                onClick={() => setActiveTab('espace_auteur')}
                className={`px-4 py-2 rounded-lg text-sm font-bold transition flex items-center gap-1.5 ${
                  activeTab === 'espace_auteur' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-white'
                }`}
              >
                <UserCheck className="w-4 h-4" /> {tx(lang, 'Espace Auteur', 'Esika ya Mokomi', 'Author Space', 'Eneo la Mwandishi')}
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto">
        {loadErrorNotice && (
          <div className="mb-5 rounded-2xl border border-amber-500/40 bg-amber-950/50 px-4 py-3 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold">{loadErrorNotice}</span>
            <button
              type="button"
              onClick={() => void fetchBooks()}
              className="px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 font-bold"
            >
              {tx(lang, 'Réessayer', 'Meka lisusu', 'Retry', 'Jaribu tena')}
            </button>
          </div>
        )}
        {activeTab === 'catalogue' ? (
          <div>
            {/* Recherche & Filtres avancés */}
            <div className="bg-slate-900/90 backdrop-blur-md p-5 rounded-3xl border border-slate-800 mb-8 grid grid-cols-1 md:grid-cols-5 gap-4 shadow-2xl">
              <div className="relative">
                <Search className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
                <input
                  type="text"
                  placeholder={tx(lang, 'Rechercher titre, auteur, résumé...', 'Luka titre, mokomi...', 'Search title, author, summary...', 'Tafuta kichwa, mwandishi, muhtasari...')}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-2xl pl-12 pr-4 py-3 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 transition"
                />
              </div>

              <div>
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500 transition"
                >
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat === 'TOUS' ? tx(lang, 'Toutes les catégories', 'Ba catégories nyonso', 'All categories', 'Kategoria zote') : translateDynamicContent(cat, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <select
                  value={selectedLanguage}
                  onChange={(e) => setSelectedLanguage(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500 transition"
                >
                  <option value="TOUS">{tx(lang, 'Toutes les langues', 'Minoko nyonso', 'All languages', 'Lugha zote')} ({customLanguages.length})</option>
                  {customLanguages.map((l) => (
                    <option key={l} value={l}>
                      {tx(lang, 'Langue', 'Monoko', 'Language', 'Lugha')}: {l.toUpperCase()}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <select
                  value={selectedDepartment}
                  onChange={(e) => setSelectedDepartment(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-4 py-3 text-sm text-slate-100 focus:outline-none focus:border-blue-500 transition"
                >
                  <option value="TOUS">{tx(lang, 'Tous les départements (20)', 'Ba départements nyonso (20)', 'All departments (20)', 'Idara zote (20)')}</option>
                  {INITIAL_DEPARTMENTS.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {translateDynamicContent(dept.name, lang)}
                    </option>
                  ))}
                </select>
              </div>

              {/* Ajout de langue sans limite depuis l'interface */}
              <form onSubmit={handleAddLanguage} className="flex gap-2">
                <input
                  type="text"
                  placeholder={tx(lang, 'Ajouter langue (ex: zh, de...)', 'Bakisa monoko (ex: zh, de...)', 'Add language (e.g. zh, de...)', 'Ongeza lugha (mfano: zh, de...)')}
                  value={newLangInput}
                  onChange={(e) => setNewLangInput(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-2xl px-3 py-3 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />
                <button type="submit" className="px-3 bg-blue-600 hover:bg-blue-500 rounded-2xl text-white font-bold text-xs transition">
                  +
                </button>
              </form>
            </div>

            {/* Grille des livres V9 */}
            {loading ? (
              <div className="text-center py-24">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
                <p className="text-slate-400">{tx(lang, 'Chargement de la bibliothèque officielle...', 'Kotia bibliothèque...', 'Loading the official library...', 'Inapakia maktaba rasmi...')}</p>
              </div>
            ) : filteredBooks.length === 0 ? (
              <div className="bg-slate-900/50 border border-slate-800 rounded-3xl p-16 text-center max-w-lg mx-auto shadow-xl">
                <BookMarked className="w-16 h-16 text-slate-600 mx-auto mb-4" />
                <h3 className="text-xl font-bold text-white mb-2">{tx(lang, 'Aucun ouvrage trouvé', 'Buku moko emonani te', 'No books found', 'Hakuna vitabu vilivyopatikana')}</h3>
                <p className="text-sm text-slate-400 mb-6">{tx(lang, 'Aucun livre validé ne correspond à votre recherche dans la bibliothèque.', 'Buku moko ekokani na boluki na yo te.', 'No verified book matches your search in the library.', 'Hakuna kitabu kilichothibitishwa kinacholingana na utafutaji wako.')}</p>
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('TOUS');
                    setSelectedLanguage('TOUS');
                    setSelectedDepartment('TOUS');
                  }}
                  className="px-6 py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-2xl text-sm transition shadow-lg shadow-blue-600/30"
                >
                  {tx(lang, 'Réinitialiser les filtres', 'Longola ba filtres', 'Reset filters', 'Weka upya vichujio')}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                {filteredBooks.map((book, idx) => (
                  <div
                    key={book.id}
                    className="bg-slate-900/90 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl hover:border-blue-500/50 transition duration-300 flex flex-col justify-between group"
                  >
                    <div>
                      <div className="h-60 bg-slate-950 relative overflow-hidden flex items-center justify-center border-b border-slate-800">
                        {book.coverUrl ? (
                          <img src={book.coverUrl} alt={book.title} className="w-full h-full object-cover group-hover:scale-105 transition duration-500" />
                        ) : (
                          <div className="text-center p-6">
                            <BookOpen className="w-16 h-16 text-blue-500/40 mx-auto mb-3" />
                            <span className="text-xs text-slate-400 uppercase font-black tracking-wider">{translateDynamicContent(book.category, lang)}</span>
                          </div>
                        )}
                        {book.exemple && (
                          <span className="absolute top-4 left-4 bg-slate-950/85 backdrop-blur-md text-[#FFC107] border border-amber-500/40 text-[10px] px-2.5 py-1 rounded-full font-black shadow-lg">
                            {tx(lang, 'Exemple', 'Ndakisa', 'Sample', 'Mfano')}
                          </span>
                        )}
                        <span className="absolute top-4 right-4 bg-blue-600/90 backdrop-blur-md text-white text-xs px-3 py-1 rounded-full font-black shadow-lg">
                          {book.language.toUpperCase()}
                        </span>
                      </div>
                      <div className="p-6">
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="text-xs text-blue-400 font-bold uppercase">{translateDynamicContent(book.category, lang)}</span>
                          <span className="text-xs font-black text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                            {book.priceUsd ? `${formatDecimalFr(book.priceUsd, 2)} $ / ${formatSpaced(book.priceCdf || Math.round(book.priceUsd * (rates.usdToCdf || 2300)))} FC` : tx(lang, 'Gratuit', 'Ofele', 'Free', 'Bure')}
                          </span>
                        </div>
                        <h3 className="text-lg font-black text-white line-clamp-1 group-hover:text-blue-400 transition">{book.title}</h3>
                        {book.subtitle && <p className="text-xs text-slate-400 line-clamp-1 mt-1">{book.subtitle}</p>}
                        <p className="text-sm font-bold text-slate-300 mt-2">{tx(lang, 'Par', 'Na', 'By', 'Na')} {book.authorName}</p>
                        <button
                          id={idx === 0 ? 'btn-voir-vues' : undefined}
                          type="button"
                          onClick={() => setReadingBook(book)}
                          className="text-xs font-semibold text-amber-300 hover:text-amber-200 mt-1 inline-flex items-center gap-1"
                        >
                          👁️ {book.vues_total ?? 0} {tx(lang, 'vues', 'botali', 'views', 'maoni')}
                        </button>
                        {book.publisher && <p className="text-xs text-slate-500">{tx(lang, 'Édition', 'Édition', 'Publisher', 'Mchapishaji')}: {book.publisher}</p>}
                        <p className="text-xs text-slate-400 mt-3 line-clamp-3 leading-relaxed">{book.summary}</p>
                      </div>
                    </div>

                    <div className="p-6 pt-0 space-y-2.5">
                      {onOpenCommunaute && (
                        <button
                          type="button"
                          onClick={() => onOpenCommunaute(book.category)}
                          className="w-full py-2 px-3 bg-teal-950/60 hover:bg-teal-900/60 border border-[#00C2A8]/30 text-[#00C2A8] rounded-xl text-[11px] font-bold flex items-center justify-center gap-1.5 transition text-center"
                        >
                          <Users className="w-3.5 h-3.5 shrink-0" />
                          <span className="truncate">
                            {tx(
                              lang,
                              `Ce livre parle de ${book.category} → Rejoindre le groupe ${suggestedGroupNames[book.category] || 'Entrepreneurs et PME'}`,
                              `Buku oyo elobeli ${book.category} → Kota na groupe ${suggestedGroupNames[book.category] || 'Entrepreneurs et PME'}`,
                              `About ${translateDynamicContent(book.category, lang)} → Join group ${suggestedGroupNames[book.category] || 'Entrepreneurs & SMEs'}`,
                              `Kuhusu ${book.category} → Jiunge na kikundi ${suggestedGroupNames[book.category] || 'Wajasiriamali na SME'}`
                            )}
                          </span>
                        </button>
                      )}
                      <div className="flex gap-2">
                        <button
                          id={idx === 0 ? 'btn-lire-livre' : undefined}
                          onClick={() => setReadingBook(book)}
                          className="flex-1 py-3 bg-blue-600 hover:bg-blue-500 text-white rounded-2xl font-bold text-sm transition flex items-center justify-center gap-2 shadow-xl shadow-blue-600/30"
                        >
                          <BookOpen className="w-4 h-4" /> {tx(lang, 'Lire', 'Tanga', 'Read', 'Soma')}
                        </button>
                        <button
                          id={idx === 0 ? 'btn-acheter-livre' : undefined}
                          onClick={() => handleBuyBook(book)}
                          title={tx(lang, "Acquérir l'ouvrage", 'Zwa buku', 'Get this book', 'Pata kitabu')}
                          className="px-4 py-3 bg-emerald-600 hover:bg-emerald-500 text-white rounded-2xl font-bold text-sm transition shadow-xl shadow-emerald-600/30 flex items-center justify-center"
                        >
                          <ShoppingBag className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : activeTab === 'mes_livres' ? (
          <MesLivres userEmail={currentUserEmail} onReadBook={(b) => setReadingBook(b)} />
        ) : (
          <EspaceAuteur onSubmitted={() => setActiveTab('catalogue')} />
        )}
      </div>
    </div>
  );
};
export default BibliothequeView;
