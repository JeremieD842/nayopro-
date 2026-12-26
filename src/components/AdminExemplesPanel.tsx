import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Database,
  Loader2,
  MessageSquare,
  RefreshCw,
  Trash2,
  Users,
} from 'lucide-react';
import {
  chargerExemples,
  type ExempleCollection,
  type ExemplesSnapshot,
  fetchExemples,
  supprimerExemple,
  supprimerTousExemples,
} from '../lib/exemplesService.ts';
import { isFirebaseAdminSignedIn, waitForFirebaseAuthReady } from '../lib/firebase.ts';

export const AdminExemplesPanel: React.FC = () => {
  const [data, setData] = useState<ExemplesSnapshot>({
    livres: [],
    groupes: [],
    publications: [],
  });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [clearPhrase, setClearPhrase] = useState('');
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const [canWrite, setCanWrite] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const user = await waitForFirebaseAuthReady();
      setCanWrite(isFirebaseAdminSignedIn(user));
      const snap = await fetchExemples();
      setData(snap);
    } catch {
      setFeedback({ text: 'Impossible de charger les exemples Firestore.', ok: false });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleLoadExemples = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await chargerExemples();
      const total = res.addedLivres + res.addedGroupes + res.addedPublications;
      setFeedback({
        text:
          total > 0
            ? `Exemples chargés : ${res.addedLivres} livres, ${res.addedGroupes} groupes, ${res.addedPublications} publications.`
            : 'Les exemples sont déjà présents dans Firestore (aucun doublon ajouté).',
        ok: true,
      });
      await load();
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors du chargement des exemples.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteOne = async (col: ExempleCollection, id: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await supprimerExemple(col, id);
      setFeedback({ text: 'Exemple supprimé.', ok: true });
      await load();
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors de la suppression.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleClearAll = async () => {
    if (clearPhrase.trim().toUpperCase() !== 'SUPPRIMER EXEMPLES') {
      setFeedback({
        text: 'Tapez exactement "SUPPRIMER EXEMPLES" pour confirmer la suppression.',
        ok: false,
      });
      return;
    }
    setBusy(true);
    setConfirmClearAll(false);
    setClearPhrase('');
    setFeedback(null);
    try {
      const count = await supprimerTousExemples('SUPPRIMER EXEMPLES');
      setFeedback({ text: `${count} exemple(s) supprimé(s).`, ok: true });
      await load();
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors de la suppression groupée.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const totalCount = data.livres.length + data.groupes.length + data.publications.length;

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-2xl space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-amber-500/20 text-[#FFC107] rounded-xl border border-amber-500/30">
            <Database className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-black text-white">
              Exemples de lancement (exemple: true)
            </h3>
            <p className="text-xs text-slate-400">
              6 livres, 4 groupes et 3 publications d’exemple pour remplir le site au démarrage. Supprimables à tout moment.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading || busy}
            onClick={() => void load()}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 border border-slate-700 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualiser
          </button>

          <button
            type="button"
            disabled={busy || !canWrite}
            onClick={() => void handleLoadExemples()}
            className="px-4 py-2 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Database className="w-3.5 h-3.5" />}
            Charger les exemples
          </button>

          {totalCount > 0 && !confirmClearAll && (
            <button
              type="button"
              disabled={busy || !canWrite}
              onClick={() => setConfirmClearAll(true)}
              className="px-3.5 py-2 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/30 text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Supprimer tous ({totalCount})
            </button>
          )}

          {confirmClearAll && (
            <div className="flex flex-wrap items-center gap-1.5">
              <input
                type="text"
                value={clearPhrase}
                onChange={(e) => setClearPhrase(e.target.value)}
                placeholder="Taper SUPPRIMER EXEMPLES"
                className="px-2.5 py-1.5 rounded-xl bg-slate-950 border border-red-500/50 text-white text-xs w-48"
              />
              <button
                type="button"
                disabled={busy || clearPhrase.trim().toUpperCase() !== 'SUPPRIMER EXEMPLES'}
                onClick={() => void handleClearAll()}
                className="px-3 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-black disabled:opacity-40"
              >
                Confirmer suppression
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmClearAll(false);
                  setClearPhrase('');
                }}
                className="px-3 py-2 rounded-xl bg-slate-800 text-slate-300 text-xs font-bold"
              >
                Annuler
              </button>
            </div>
          )}
        </div>
      </div>

      {!canWrite && (
        <div className="rounded-xl bg-amber-950/40 border border-amber-500/30 px-4 py-2.5 text-xs text-amber-200 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          Connecte le compte Admin Firebase pour charger ou supprimer les exemples dans Firestore.
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-2 border ${
            feedback.ok
              ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
              : 'bg-red-950/40 border-red-500/30 text-red-300'
          }`}
        >
          {feedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-black text-blue-300 uppercase">
            <span className="inline-flex items-center gap-1.5">
              <BookOpen className="w-4 h-4" /> Livres ({data.livres.length})
            </span>
          </div>
          {data.livres.length === 0 ? (
            <p className="text-xs text-slate-500">Aucun livre exemple actif.</p>
          ) : (
            <ul className="space-y-2">
              {data.livres.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-2 bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-white truncate">{item.label}</p>
                    <p className="text-slate-400 truncate">{item.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busy || !canWrite}
                    onClick={() => void handleDeleteOne('livres', item.id)}
                    aria-label={`Supprimer ${item.label}`}
                    className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/20 disabled:opacity-40 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-black text-[#00C2A8] uppercase">
            <span className="inline-flex items-center gap-1.5">
              <Users className="w-4 h-4" /> Groupes ({data.groupes.length})
            </span>
          </div>
          {data.groupes.length === 0 ? (
            <p className="text-xs text-slate-500">Aucun groupe exemple actif.</p>
          ) : (
            <ul className="space-y-2">
              {data.groupes.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-2 bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-white truncate">{item.label}</p>
                    <p className="text-slate-400 truncate">{item.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busy || !canWrite}
                    onClick={() => void handleDeleteOne('communaute_groupes', item.id)}
                    aria-label={`Supprimer ${item.label}`}
                    className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/20 disabled:opacity-40 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-black text-[#FFC107] uppercase">
            <span className="inline-flex items-center gap-1.5">
              <MessageSquare className="w-4 h-4" /> Publications ({data.publications.length})
            </span>
          </div>
          {data.publications.length === 0 ? (
            <p className="text-xs text-slate-500">Aucune publication exemple active.</p>
          ) : (
            <ul className="space-y-2">
              {data.publications.map((item) => (
                <li
                  key={item.id}
                  className="flex items-start justify-between gap-2 bg-slate-900 border border-slate-800 rounded-xl p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-white truncate">{item.label}</p>
                    <p className="text-slate-400 line-clamp-2">{item.subtitle}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busy || !canWrite}
                    onClick={() => void handleDeleteOne('communaute_publications', item.id)}
                    aria-label={`Supprimer ${item.label}`}
                    className="p-1.5 rounded-lg text-red-400 hover:bg-red-500/20 disabled:opacity-40 shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminExemplesPanel;
