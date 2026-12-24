import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Globe2,
  Megaphone,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import {
  type DemandeElargissementDoc,
  fetchDemandesElargissementAdmin,
  fetchToutesPublicationsVilleAdmin,
  type PublicationVilleDoc,
  refuserPublicationVille,
  timestampToDate,
  traiterDemandeElargissementAdmin,
  validerPublicationVille,
} from '../lib/publicationsVilleService.ts';

export const AdminPublicationsVillePanel: React.FC = () => {
  const [tab, setTab] = useState<'pubs' | 'demandes'>('pubs');
  const [pubs, setPubs] = useState<PublicationVilleDoc[]>([]);
  const [demandes, setDemandes] = useState<DemandeElargissementDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [raisonMap, setRaisonMap] = useState<Record<string, string>>({});
  const [noteMap, setNoteMap] = useState<Record<string, string>>({});
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [pList, dList] = await Promise.all([
        fetchToutesPublicationsVilleAdmin(),
        fetchDemandesElargissementAdmin(),
      ]);
      setPubs(pList);
      setDemandes(dList);
    } catch (err) {
      setFeedback({
        ok: false,
        text: err instanceof Error ? err.message : 'Erreur chargement modération ville.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleValider = async (id: string) => {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await validerPublicationVille(id);
      setFeedback({ ok: res.ok, text: res.message });
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleRefuser = async (id: string) => {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await refuserPublicationVille(id, raisonMap[id] || '');
      setFeedback({ ok: res.ok, text: res.message });
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const handleTraiterDemande = async (id: string, statut: 'traitee' | 'refusee') => {
    setBusyId(id);
    setFeedback(null);
    try {
      const res = await traiterDemandeElargissementAdmin(id, statut, noteMap[id] || '');
      setFeedback({ ok: res.ok, text: res.message });
      await loadAll();
    } finally {
      setBusyId(null);
    }
  };

  const pendingPubsCount = pubs.filter((p) => p.statut === 'en_attente_paiement').length;
  const pendingDemandesCount = demandes.filter((d) => d.statut === 'en_attente').length;

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-6 md:p-8 shadow-2xl space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-teal-600 rounded-xl text-white">
            <Megaphone className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-lg font-bold text-white">Modération • Publications par Ville & Élargissements</h3>
            <p className="text-xs text-slate-400">
              Validez après paiement (re-contrôle automatique des mots interdits) et fixez manuellement les tarifs provinciaux, nationaux ou internationaux.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 w-fit"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Actualiser
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('pubs')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
            tab === 'pubs'
              ? 'bg-[#00C2A8] text-[#071A3E]'
              : 'bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
          }`}
        >
          Publications par ville ({pubs.length}) • {pendingPubsCount} en attente
        </button>
        <button
          type="button"
          onClick={() => setTab('demandes')}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition ${
            tab === 'demandes'
              ? 'bg-[#FFC107] text-slate-950'
              : 'bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800'
          }`}
        >
          <Globe2 className="w-3.5 h-3.5" />
          Demandes élargissement ({demandes.length}) • {pendingDemandesCount} en attente
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-2 border ${
            feedback.ok
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-red-500/10 border-red-500/30 text-red-300'
          }`}
        >
          {feedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {loading ? (
        <p className="text-xs text-slate-400 text-center py-8">Chargement...</p>
      ) : tab === 'pubs' ? (
        pubs.length === 0 ? (
          <p className="text-xs text-slate-400 text-center py-8 bg-slate-950/60 rounded-2xl border border-slate-800">
            Aucune publication par ville enregistrée pour le moment.
          </p>
        ) : (
          <div className="space-y-4">
            {pubs.map((pub) => {
              const fin = timestampToDate(pub.date_fin);
              const sub = timestampToDate(pub.date_soumission);
              return (
                <div key={pub.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3 text-xs">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 font-bold">
                          {pub.ville}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-semibold">
                          {pub.typeCompte}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-slate-800 text-amber-300 font-semibold">
                          {pub.duree} {pub.unite}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded font-bold ${
                            pub.statut === 'publiee'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : pub.statut === 'refusee'
                              ? 'bg-red-500/20 text-red-300'
                              : 'bg-amber-500/20 text-amber-300'
                          }`}
                        >
                          {pub.statut} {pub.visible ? '(visible)' : '(bloquée)'}
                        </span>
                      </div>
                      <h4 className="text-sm font-bold text-white">{pub.titre}</h4>
                      <p className="text-slate-300 mt-1 whitespace-pre-line">{pub.texte}</p>
                      {(pub.videoNom || pub.videoDureeSecondes || pub.videoTailleOctets) && (
                        <p className="text-slate-400 mt-1">
                          Vidéo : {pub.videoNom || 'lien'}
                          {typeof pub.videoDureeSecondes === 'number' ? ` • ${pub.videoDureeSecondes}s` : ''}
                          {typeof pub.videoTailleOctets === 'number'
                            ? ` • ${(pub.videoTailleOctets / (1024 * 1024)).toFixed(1)} Mo`
                            : ''}
                        </p>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 sm:text-right shrink-0">
                      {sub && <p>Soumise : {sub.toLocaleDateString('fr-FR')}</p>}
                      {fin && <p className="text-emerald-400">Expire : {fin.toLocaleDateString('fr-FR')}</p>}
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-800">
                    <input
                      type="text"
                      value={raisonMap[pub.id] || ''}
                      onChange={(e) => setRaisonMap((prev) => ({ ...prev, [pub.id]: e.target.value }))}
                      placeholder="Motif si refus..."
                      className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-red-500"
                    />
                    <button
                      type="button"
                      disabled={busyId === pub.id}
                      onClick={() => void handleValider(pub.id)}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" /> Approuver et Publier
                    </button>
                    <button
                      type="button"
                      disabled={busyId === pub.id}
                      onClick={() => void handleRefuser(pub.id)}
                      className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" /> Refuser
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : demandes.length === 0 ? (
        <p className="text-xs text-slate-400 text-center py-8 bg-slate-950/60 rounded-2xl border border-slate-800">
          Aucune demande d&apos;élargissement pour le moment.
        </p>
      ) : (
        <div className="space-y-4">
          {demandes.map((d) => {
            const dt = timestampToDate(d.date_demande);
            return (
              <div key={d.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-4 space-y-3 text-xs">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 text-[#FFC107] font-bold uppercase">
                      {d.porteeDemandee}
                    </span>
                    <span className="text-slate-300 font-semibold">Ville actuelle : {d.villeActuelle}</span>
                    <span
                      className={`px-2 py-0.5 rounded font-bold ${
                        d.statut === 'traitee'
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : d.statut === 'refusee'
                          ? 'bg-red-500/20 text-red-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {d.statut}
                    </span>
                  </div>
                  {dt && <span className="text-[11px] text-slate-400">{dt.toLocaleDateString('fr-FR')}</span>}
                </div>
                <p className="text-slate-200 whitespace-pre-line">{d.message}</p>
                {d.prixFixeNote && (
                  <p className="text-emerald-300 text-[11px]">Note / tarif fixé : {d.prixFixeNote}</p>
                )}
                <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-800">
                  <input
                    type="text"
                    value={noteMap[d.id] || ''}
                    onChange={(e) => setNoteMap((prev) => ({ ...prev, [d.id]: e.target.value }))}
                    placeholder="Tarif fixé manuellement par l'Admin / note de validation..."
                    className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    disabled={busyId === d.id}
                    onClick={() => void handleTraiterDemande(d.id, 'traitee')}
                    className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold disabled:opacity-50"
                  >
                    Marquer traitée
                  </button>
                  <button
                    type="button"
                    disabled={busyId === d.id}
                    onClick={() => void handleTraiterDemande(d.id, 'refusee')}
                    className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white font-bold disabled:opacity-50"
                  >
                    Refuser
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AdminPublicationsVillePanel;
