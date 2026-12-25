import React, { useState, useEffect } from 'react';
import { ShieldCheck, CheckCircle2, XCircle, AlertTriangle, BookOpen, UserCheck, Calendar } from 'lucide-react';
import { getAuthToken } from '../lib/api.ts';
import { AdminInscrireAuteur } from './AdminInscrireAuteur.tsx';
import { AdminLivresStatsPanel } from './AdminLivresStatsPanel.tsx';
import { AdminExemplesPanel } from './AdminExemplesPanel.tsx';
import { AdminBossPowerPanel } from './AdminBossPowerPanel.tsx';
import { AdminPublicationsVillePanel } from './AdminPublicationsVillePanel.tsx';

interface PendingBook {
  id: string;
  title: string;
  subtitle?: string;
  authorName: string;
  publisher?: string;
  summary: string;
  language: string;
  category: string;
  authorEmail: string;
  authorPhone: string;
  status: string;
  handwrittenSignatureData?: string;
  signatureMeta?: {
    date: string;
    time: string;
    versionDeclaration: string;
    uniqueReference: string;
  };
  createdAt: string;
}

export const AdminBibliothequePanel: React.FC = () => {
  const [pendingBooks, setPendingBooks] = useState<PendingBook[]>([]);
  const [loading, setLoading] = useState(true);
  const [adminComment, setAdminComment] = useState('');
  const [selectedBookId, setSelectedBookId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    void fetchPendingBooks();
  }, []);

  const fetchPendingBooks = async () => {
    try {
      setLoading(true);
      setActionError(null);
      const token = getAuthToken();
      const res = await fetch('/api/admin/bibliotheque/pending', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = await res.json();
        setPendingBooks(Array.isArray(data) ? data : []);
      } else {
        const errData = await res.json().catch(() => ({}));
        setActionError((errData as { error?: string }).error || 'Impossible de charger les dépôts en attente.');
      }
    } catch (err) {
      console.error('Erreur chargement livres en attente:', err);
      setActionError('Erreur réseau lors du chargement des dépôts.');
    } finally {
      setLoading(false);
    }
  };

  const handleValidate = async (bookId: string, action: 'APPROVE' | 'REJECT' | 'REQUEST_CHANGES') => {
    try {
      setActionError(null);
      const token = getAuthToken();
      const res = await fetch('/api/admin/bibliotheque/validate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ bookId, action, adminComment }),
      });
      if (res.ok) {
        setAdminComment('');
        setSelectedBookId(null);
        void fetchPendingBooks();
      } else {
        const data = await res.json().catch(() => ({}));
        setActionError((data as { error?: string }).error || 'Erreur lors de l’action.');
      }
    } catch (err) {
      console.error('Erreur validation admin:', err);
      setActionError('Erreur réseau lors de la validation.');
    }
  };

  return (
    <div className="space-y-6">
      <AdminBossPowerPanel />
      <AdminPublicationsVillePanel />
      <AdminInscrireAuteur />
      <AdminExemplesPanel />
      <AdminLivresStatsPanel />
      <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-2xl">
      <div className="flex items-center justify-between mb-6 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-600 rounded-xl text-white">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-xl font-bold text-white">Administration • Validation Bibliothèque Nayo Pro</h3>
            <p className="text-xs text-slate-400">Examinez et validez les dépôts d'ouvrages avant publication (Phase 1)</p>
          </div>
        </div>
        <span className="text-xs px-3 py-1 bg-amber-500/20 text-amber-300 font-semibold rounded-full border border-amber-500/30">
          {pendingBooks.length} en attente
        </span>
      </div>

      {actionError && (
        <div className="mb-4 rounded-xl border border-red-500/40 bg-red-950/60 px-4 py-2.5 text-xs font-semibold text-red-200">
          {actionError}
        </div>
      )}

      {loading ? (
        <div className="text-center py-12">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-blue-500 mx-auto mb-3"></div>
          <p className="text-sm text-slate-400">Chargement des dépôts en attente...</p>
        </div>
      ) : pendingBooks.length === 0 ? (
        <div className="text-center py-12 bg-slate-950/50 rounded-2xl border border-slate-800">
          <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
          <h4 className="text-base font-bold text-white mb-1">Aucun dépôt en attente</h4>
          <p className="text-xs text-slate-400">Tous les ouvrages soumis ont été traités.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {pendingBooks.map((book) => (
            <div key={book.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-5 shadow-lg space-y-4">
              <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                <div>
                  <span className="text-xs font-bold text-blue-400 uppercase bg-blue-500/10 px-2 py-0.5 rounded border border-blue-500/20">
                    {book.category} • {book.language.toUpperCase()}
                  </span>
                  <h4 className="text-lg font-bold text-white mt-1.5">{book.title}</h4>
                  {book.subtitle && <p className="text-xs text-slate-400">{book.subtitle}</p>}
                </div>
                <div className="text-xs text-slate-400 text-right">
                  <p className="font-semibold text-slate-200">Auteur : {book.authorName}</p>
                  <p>Contact : {book.authorEmail} / {book.authorPhone}</p>
                  {book.signatureMeta && <p className="text-emerald-400 mt-1">Réf: {book.signatureMeta.uniqueReference}</p>}
                </div>
              </div>

              <p className="text-xs text-slate-300 bg-slate-900 p-3 rounded-xl border border-slate-800 leading-relaxed">
                {book.summary}
              </p>

              {/* Signature manuscrite privée (visible uniquement par l'Admin) */}
              {book.handwrittenSignatureData && (
                <div className="bg-slate-900 border border-slate-800 rounded-xl p-4">
                  <span className="block text-xs font-bold text-slate-400 uppercase tracking-wider mb-2">
                    Signature manuscrite certifiée du propriétaire :
                  </span>
                  <div className="bg-slate-950 p-2 rounded-lg inline-block border border-slate-800">
                    <img src={book.handwrittenSignatureData} alt="Signature Auteur" className="h-16 object-contain filter invert" />
                  </div>
                  {book.signatureMeta && (
                    <div className="text-xs text-slate-500 mt-2">
                      Horodatage : {book.signatureMeta.date} à {book.signatureMeta.time} • Version : {book.signatureMeta.versionDeclaration}
                    </div>
                  )}
                </div>
              )}

              {/* Actions de modération admin */}
              <div className="pt-3 border-t border-slate-800 flex flex-col md:flex-row gap-3 items-center justify-between">
                <input
                  type="text"
                  placeholder="Commentaire admin (requis si demande de corrections/rejet)..."
                  value={selectedBookId === book.id ? adminComment : ''}
                  onChange={(e) => {
                    setSelectedBookId(book.id);
                    setAdminComment(e.target.value);
                  }}
                  className="w-full md:w-1/2 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500"
                />

                <div className="flex items-center gap-2 w-full md:w-auto justify-end">
                  <button
                    onClick={() => handleValidate(book.id, 'APPROVE')}
                    className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-xl text-xs transition flex items-center gap-1 shadow"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Approuver
                  </button>
                  <button
                    onClick={() => handleValidate(book.id, 'REQUEST_CHANGES')}
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white font-semibold rounded-xl text-xs transition flex items-center gap-1 shadow"
                  >
                    <AlertTriangle className="w-4 h-4" /> Corrections
                  </button>
                  <button
                    onClick={() => handleValidate(book.id, 'REJECT')}
                    className="px-4 py-2 bg-red-600 hover:bg-red-500 text-white font-semibold rounded-xl text-xs transition flex items-center gap-1 shadow"
                  >
                    <XCircle className="w-4 h-4" /> Rejeter
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
      </div>
    </div>
  );
};
export default AdminBibliothequePanel;
