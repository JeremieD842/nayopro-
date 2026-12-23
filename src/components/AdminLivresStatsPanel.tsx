import React, { useCallback, useEffect, useState } from 'react';
import { Award, CheckCircle2, Clock, Eye, RefreshCw, Tv, AlertCircle } from 'lucide-react';
import { getAuthToken } from '../lib/api.ts';
import {
  getTrimestreActuel,
  getTrimestrePrecedent,
  publierGagnantTrimestre,
  verifierExpiration,
} from '../lib/livresVuesService.ts';

interface RankedBook {
  id: string;
  title: string;
  authorName: string;
  category: string;
  status: string;
  vues_total: number;
  vues_trimestre?: number;
}

export const AdminLivresStatsPanel: React.FC = () => {
  const [books, setBooks] = useState<RankedBook[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const trimestreActuel = getTrimestreActuel();
  const trimestrePrecedent = getTrimestrePrecedent();

  const loadRanking = useCallback(async () => {
    setLoading(true);
    try {
      const token = getAuthToken();
      const res = await fetch('/api/admin/bibliotheque/ranking', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (res.ok) {
        const data = (await res.json()) as RankedBook[];
        setBooks(Array.isArray(data) ? data : []);
      }
    } catch {
      // ignore quietly
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRanking();
  }, [loadRanking]);

  const handlePublishWinner = async (targetTrimestre: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      // 1. Publier dans Firestore (Panneau + NAYOpro TV + notification auteur)
      let fsResult: { ok: boolean; message: string } | null = null;
      try {
        fsResult = await publierGagnantTrimestre(targetTrimestre);
      } catch {
        // fallback to server endpoint below
      }

      // 2. Enregistrer côté serveur Admin (ne supprime aucune vidéo existante)
      const token = getAuthToken();
      const res = await fetch('/api/admin/bibliotheque/publish-winner', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ trimestre: targetTrimestre }),
      });
      const srvData = (await res.json().catch(() => ({}))) as { ok?: boolean; message?: string; error?: string };

      if (fsResult?.ok) {
        setFeedback({ text: fsResult.message, ok: true });
      } else if (res.ok && srvData.ok) {
        setFeedback({ text: srvData.message || 'Gagnant publié pour 7 jours.', ok: true });
      } else {
        setFeedback({
          text: fsResult?.message || srvData.error || 'Aucun gagnant trouvé pour ce trimestre.',
          ok: false,
        });
      }
    } finally {
      setBusy(false);
    }
  };

  const handleCheckExpiration = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const fsRes = await verifierExpiration();
      const token = getAuthToken();
      await fetch('/api/admin/bibliotheque/check-expiration', {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      }).catch(() => {});
      setFeedback({ text: fsRes.message, ok: true });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-2xl space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-500 text-[#071A3E] rounded-xl">
            <Award className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg md:text-xl font-bold text-white">
              Classement des Livres & Gagnant du Trimestre
            </h3>
            <p className="text-xs text-slate-400">
              1 vue / lecteur / jour (hors auteur) • Trimestre actuel : {trimestreActuel} • Publication Panneau + NAYOpro TV (7 jours)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePublishWinner(trimestrePrecedent)}
            className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-[#071A3E] text-xs font-black flex items-center gap-1.5 transition"
          >
            <Tv className="w-4 h-4" /> Publier gagnant ({trimestrePrecedent})
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handlePublishWinner(trimestreActuel)}
            className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Award className="w-4 h-4" /> Publier top ({trimestreActuel})
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleCheckExpiration()}
            className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 border border-slate-700 transition"
          >
            <Clock className="w-4 h-4" /> Vérifier expiration
          </button>
          <button
            type="button"
            onClick={() => void loadRanking()}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700"
            title="Actualiser le classement"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold flex items-center gap-2 border ${
            feedback.ok
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
          }`}
        >
          {feedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <p className="text-xs text-slate-400">Chargement du classement...</p>
      ) : books.length === 0 ? (
        <p className="text-xs text-slate-500">Aucun livre enregistré pour le classement.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="text-slate-400 border-b border-slate-800">
                <th className="py-2 pr-3">#</th>
                <th className="py-2 pr-3">Titre</th>
                <th className="py-2 pr-3">Auteur</th>
                <th className="py-2 pr-3">Catégorie</th>
                <th className="py-2 pr-3">Statut</th>
                <th className="py-2 text-right">Vues totales</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {books.map((b, idx) => (
                <tr key={b.id} className="hover:bg-slate-950/50">
                  <td className="py-2.5 pr-3 font-black text-amber-400">{idx + 1}</td>
                  <td className="py-2.5 pr-3 font-bold text-white">{b.title}</td>
                  <td className="py-2.5 pr-3 text-slate-300">{b.authorName}</td>
                  <td className="py-2.5 pr-3 text-slate-400">{b.category}</td>
                  <td className="py-2.5 pr-3">
                    <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 font-semibold">
                      {b.status}
                    </span>
                  </td>
                  <td className="py-2.5 text-right font-black text-emerald-400 inline-flex items-center justify-end gap-1 w-full">
                    <Eye className="w-3.5 h-3.5" /> {b.vues_total ?? 0} vues
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default AdminLivresStatsPanel;
