import React, { useState, useEffect } from 'react';
import { BookMarked, BookOpen, ShieldCheck, ShoppingBag } from 'lucide-react';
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
  status?: string;
  vues_total?: number;
}

interface MesLivresProps {
  userEmail: string;
  onReadBook: (book: BookItem) => void;
}

export const MesLivres: React.FC<MesLivresProps> = ({ userEmail, onReadBook }) => {
  const { lang } = useLanguage();
  const [myBooks, setMyBooks] = useState<BookItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMyBooks();
  }, [userEmail]);

  const fetchMyBooks = async () => {
    const token = getAuthToken();
    if (!token) {
      setMyBooks([]);
      setLoading(false);
      return;
    }
    try {
      setLoading(true);
      const res = await fetch(`/api/bibliotheque/my-books?email=${encodeURIComponent(userEmail)}`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      if (res.ok) {
        const data = await res.json();
        setMyBooks(data);
      } else {
        setMyBooks([]);
      }
    } catch (err) {
      console.error('Erreur chargement mes livres:', err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 md:p-10 shadow-2xl">
      <div className="flex items-center gap-4 mb-8 pb-6 border-b border-slate-800">
        <div className="p-3.5 bg-blue-600 rounded-2xl text-white shadow-xl shadow-blue-600/30">
          <BookMarked className="w-8 h-8" />
        </div>
        <div>
          <h2 className="text-2xl font-extrabold text-white">{tx(lang, 'Mes Livres & Bibliothèque Personnelle', 'Buku na Ngai & Bibliothèque', 'My Books & Personal Library', 'Vitabu Vyangu & Maktaba Binafsi')}</h2>
          <p className="text-sm text-slate-400">{tx(lang, "Retrouvez tous vos ouvrages achetés ou déposés en tant qu'auteur", 'Buku nyonso osombi to otindi lokola mokomi', 'Find all your purchased or author-submitted books', 'Pata vitabu vyako vyote ulivyonunua au kuwasilisha')}</p>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-20">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500 mx-auto mb-4"></div>
          <p className="text-slate-400">{tx(lang, 'Chargement de vos ouvrages...', 'Kotia buku na yo...', 'Loading your books...', 'Inapakia vitabu vyako...')}</p>
        </div>
      ) : myBooks.length === 0 ? (
        <div className="text-center py-16 bg-slate-950/50 rounded-2xl border border-slate-800">
          <BookMarked className="w-16 h-16 text-slate-600 mx-auto mb-3" />
          <h3 className="text-lg font-bold text-white mb-1">{tx(lang, 'Votre bibliothèque est vide', 'Bibliothèque na yo ezali mpamba', 'Your library is empty', 'Maktaba yako haina vitabu')}</h3>
          <p className="text-sm text-slate-400 mb-6">{tx(lang, "Vous n'avez pas encore acquis ou déposé d'ouvrages.", 'Ozwi to otindi nanu buku te.', 'You have not acquired or submitted any books yet.', 'Bado hujanunua au kuwasilisha kitabu chochote.')}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {myBooks.map((book) => (
            <div key={book.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-5 shadow-xl flex flex-col justify-between">
              <div>
                <span className="text-xs font-bold text-blue-400 uppercase bg-blue-500/10 px-2.5 py-1 rounded-full border border-blue-500/20">
                  {book.category} • {book.language.toUpperCase()}
                </span>
                <h4 className="text-lg font-bold text-white mt-3">{book.title}</h4>
                <p className="text-sm text-slate-300 mt-1">{tx(lang, 'Par', 'Na', 'By', 'Na')} {book.authorName}</p>
                <p className="text-xs font-semibold text-amber-300 mt-1">👁️ {book.vues_total ?? 0} {tx(lang, 'vues', 'botali', 'views', 'maoni')}</p>
                <p className="text-xs text-slate-400 mt-2 line-clamp-3">{book.summary}</p>
              </div>

              <div className="pt-4 mt-4 border-t border-slate-800 flex justify-end">
                <button
                  onClick={() => onReadBook(book)}
                  className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl font-bold text-xs transition flex items-center gap-2 shadow-lg shadow-blue-600/30"
                >
                  <BookOpen className="w-4 h-4" /> {tx(lang, "Lire l'ouvrage", 'Tanga buku', 'Read book', 'Soma kitabu')}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
export default MesLivres;
