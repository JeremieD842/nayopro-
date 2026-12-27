import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download, GitMerge, RefreshCw, RotateCcw, ShieldCheck } from 'lucide-react';
import { api } from '../../lib/api.ts';
import { formatDateTimeExactCongo } from '../../lib/currencyMath.ts';
import { collection, getDocs } from 'firebase/firestore';
import { firestoreDb } from '../../lib/firebase.ts';
import { COLLECTIONS } from '../../lib/firestoreSync.ts';

interface AdminMergeToolProps {
  onMerged?: () => void;
}

const DEFAULT_MATRICULES = 'NAYO-CL-0003, NAYO-EX-0022, NAYO-EX-0023';

export const AdminMergeTool: React.FC<AdminMergeToolProps> = ({ onMerged }) => {
  const [open, setOpen] = useState(false);
  const [matriculesInput, setMatriculesInput] = useState(DEFAULT_MATRICULES);
  const [loading, setLoading] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [preview, setPreview] = useState<any | null>(null);
  const [fsMatches, setFsMatches] = useState<Array<{ col: string; id: string; matricule?: string; name?: string; phone?: string; status?: string; endAt?: string }>>([]);
  const [fsError, setFsError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [archives, setArchives] = useState<any[]>([]);

  const parseMats = () =>
    matriculesInput
      .split(/[\s,;]+/)
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean);

  const loadArchives = async () => {
    try {
      const res = await api.adminMergeArchives();
      setArchives(Array.isArray(res?.archives) ? res.archives : []);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (open) void loadArchives();
  }, [open]);

  const handleLoadPreview = async () => {
    const mats = parseMats();
    if (mats.length < 2) {
      setNotice({ type: 'err', text: 'Indiquez au moins 2 matricules à vérifier.' });
      return;
    }
    setLoading(true);
    setNotice(null);
    setConfirmChecked(false);
    setFsError(null);
    setFsMatches([]);
    try {
      const res = await api.adminMergePreview(mats);
      setPreview(res);
      setArchives(Array.isArray(res?.archives) ? res.archives : []);

      // Lecture croisée Firestore réelle (en lecture seule)
      try {
        const shortKeys = mats.map((m) => m.replace(/^NAYO-/, ''));
        const matches: typeof fsMatches = [];
        for (const colName of [COLLECTIONS.utilisateurs, COLLECTIONS.experts]) {
          const snap = await getDocs(collection(firestoreDb, colName));
          for (const d of snap.docs) {
            const data = d.data() as Record<string, any>;
            const mat = String(data.matricule || '').trim().toUpperCase();
            const matShort = mat.replace(/^NAYO-/, '');
            if (mat && (mats.includes(mat) || shortKeys.includes(matShort))) {
              matches.push({
                col: colName,
                id: d.id,
                matricule: mat,
                name: String(data.name || data.nom || ''),
                phone: String(data.phone || data.whatsapp || ''),
                status: String(data.subscriptionStatus || data.status || ''),
                endAt: String(data.subscriptionEndAt || data.expiresAt || ''),
              });
            }
          }
        }
        setFsMatches(matches);
      } catch (fe) {
        setFsError(fe instanceof Error ? fe.message : 'Lecture Firestore indisponible.');
      }

      if (!res?.ok) {
        setNotice({ type: 'err', text: res?.error || 'Fiche(s) manquante(s) — fusion bloquée.' });
      } else if (res?.alreadyMerged) {
        setNotice({ type: 'ok', text: 'Ces fiches sont déjà fusionnées (idempotence vérifiée — rien à modifier).' });
      }
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Erreur lors du chargement de l’aperçu.' });
      setPreview(null);
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadBackup = () => {
    const snap = preview?.backupSnapshot;
    if (!snap) return;
    const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nayopro-backup-fusion-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExecuteMerge = async () => {
    if (!preview?.ok || !confirmChecked) return;
    setExecuting(true);
    setNotice(null);
    try {
      const mats = parseMats();
      const res = await api.adminMergeExecute(mats, true);
      if (res?.alreadyMerged) {
        setNotice({ type: 'ok', text: res.message || 'Déjà fusionné (idempotent).' });
      } else if (res?.ok) {
        setNotice({
          type: 'ok',
          text: `Fusion réussie ! Maître : ${res.masterUser?.matricule} + ${res.masterProvider?.matricule} · Archivé(s) : ${(res.archivedProviderIds || []).join(', ') || 'aucun'} · ${res.relinkedCount || 0} enregistrement(s) rattaché(s) · Archive : ${res.archiveId}`,
        });
        if (res.preview) setPreview(res.preview);
        await loadArchives();
        onMerged?.();
      } else {
        setNotice({ type: 'err', text: res?.error || 'Fusion refusée.' });
      }
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Erreur lors de la fusion.' });
    } finally {
      setExecuting(false);
    }
  };

  const handleRestoreArchive = async (archiveId: string) => {
    setRestoringId(archiveId);
    setNotice(null);
    try {
      await api.adminMergeRestore(archiveId);
      setNotice({ type: 'ok', text: `Archive ${archiveId} restaurée intégralement !` });
      await loadArchives();
      if (preview) await handleLoadPreview();
      onMerged?.();
    } catch (err) {
      setNotice({ type: 'err', text: err instanceof Error ? err.message : 'Impossible de restaurer cette archive.' });
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div className="rounded-3xl border-2 border-indigo-200 dark:border-indigo-800 bg-indigo-50/60 dark:bg-indigo-950/30 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <GitMerge className="w-5 h-5 text-indigo-700 dark:text-indigo-300 shrink-0" />
          <div>
            <h3 className="font-display font-extrabold text-sm sm:text-base text-[#071A3E] dark:text-white">
              Fusion sécurisée de doublons CL / EX (Aperçu réel avant fusion)
            </h3>
            <p className="text-[11px] text-slate-600 dark:text-slate-300">
              Vérifie les données réelles en production + Firestore. Sauvegarde JSON obligatoire, archivage réversible (0 suppression), idempotent.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="px-4 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] text-xs font-extrabold cursor-pointer"
        >
          {open ? 'Fermer l’outil de fusion' : 'Ouvrir l’aperçu de fusion CL/EX'}
        </button>
      </div>

      {open && (
        <div className="space-y-4 pt-2 border-t border-indigo-200 dark:border-indigo-800">
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={matriculesInput}
              onChange={(e) => setMatriculesInput(e.target.value)}
              placeholder="NAYO-CL-0003, NAYO-EX-0022, NAYO-EX-0023"
              className="flex-1 h-10 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 text-xs font-mono-num font-bold text-[#071A3E] dark:text-white"
            />
            <button
              type="button"
              disabled={loading}
              onClick={() => void handleLoadPreview()}
              className="h-10 px-4 rounded-xl bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              {loading ? 'Lecture production...' : 'CHARGER L’APERÇU RÉEL'}
            </button>
          </div>

          {notice && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-bold flex items-start gap-2 ${
                notice.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-700 dark:text-emerald-200'
                  : 'bg-red-50 border-red-300 text-red-900 dark:bg-red-950/40 dark:border-red-700 dark:text-red-200'
              }`}
            >
              {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
              <span>{notice.text}</span>
            </div>
          )}

          {preview && (
            <div className="space-y-4">
              {/* Cartes des 3 fiches lues en production */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {(preview.entries || []).map((entry: any) => {
                  const rec = entry.provider || entry.user;
                  const c = entry.linkedCounts || {};
                  const endIso = entry.provider?.subscriptionEndAt || entry.user?.subscriptionEndAt;
                  return (
                    <div
                      key={entry.requestedMatricule}
                      className={`rounded-2xl border p-3.5 bg-white dark:bg-slate-900 space-y-2 text-xs ${
                        entry.found
                          ? entry.isArchived
                            ? 'border-slate-300 opacity-75'
                            : 'border-indigo-300 dark:border-indigo-700'
                          : 'border-red-400 bg-red-50/70 dark:bg-red-950/30'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-num font-black text-sm text-[#071A3E] dark:text-white">
                          {entry.requestedMatricule}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10px] font-black ${
                            !entry.found
                              ? 'bg-red-600 text-white'
                              : entry.isArchived
                                ? 'bg-slate-200 text-slate-700'
                                : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {!entry.found ? 'INTROUVABLE' : entry.isArchived ? 'ARCHIVÉ' : 'TROUVÉ'}
                        </span>
                      </div>
                      {entry.found ? (
                        <div className="space-y-1 text-[11px] text-slate-700 dark:text-slate-200">
                          <p><strong>Nom :</strong> {rec?.name || '—'}</p>
                          <p><strong>Tél :</strong> <span className="font-mono-num">{entry.user?.phone || entry.provider?.phone || '—'}</span></p>
                          <p><strong>Email :</strong> {entry.user?.email || entry.provider?.email || '—'}</p>
                          <p><strong>Statut :</strong> <strong>{entry.provider?.subscriptionStatus || entry.user?.subscriptionStatus || '—'}</strong></p>
                          <p><strong>Fin :</strong> <span className="font-mono-num">{endIso ? formatDateTimeExactCongo(endIso, 'fr').full : '—'}</span></p>
                          <div className="pt-1.5 mt-1.5 border-t border-slate-200 dark:border-slate-700 grid grid-cols-2 gap-1 text-[10px]">
                            <span>Paiements : <strong>{c.payments || 0}</strong></span>
                            <span>SMS reçus : <strong>{c.paiementsRecus || 0}</strong></span>
                            <span>Réclamations : <strong>{c.reclamations || 0}</strong></span>
                            <span>Devis : <strong>{c.quotes || 0}</strong></span>
                            <span>Avis : <strong>{c.reviews || 0}</strong></span>
                            <span>Messages : <strong>{c.messages || 0}</strong></span>
                            <span>Produits : <strong>{c.materials || 0}</strong></span>
                            <span>Pubs : <strong>{c.billboardAds || 0}</strong></span>
                            <span>KYC : <strong>{c.identityVerifications || 0}</strong></span>
                          </div>
                        </div>
                      ) : (
                        <p className="text-[11px] font-bold text-red-700 dark:text-red-300">
                          Absente de la base serveur de production. Fusion bloquée par sécurité.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Vérification croisée Firestore */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-[11px] space-y-1">
                <p className="font-extrabold text-[#071A3E] dark:text-white flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#00C2A8]" />
                  Lecture croisée Firestore ({fsMatches.length} document(s) trouvé(s))
                </p>
                {fsError && <p className="text-amber-700 font-semibold">Firestore : {fsError}</p>}
                {fsMatches.length > 0 && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {fsMatches.map((m) => (
                      <span key={`${m.col}-${m.id}`} className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono-num">
                        {m.col}/{m.matricule} · {m.status || '—'} {m.phone ? `· ${m.phone}` : ''}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* Résultat proposé & boutons */}
              {preview.ok && (
                <div className="rounded-2xl border-2 border-emerald-300 dark:border-emerald-700 bg-emerald-50/70 dark:bg-emerald-950/30 p-4 space-y-3 text-xs">
                  <p className="font-black text-emerald-950 dark:text-emerald-100">
                    Résultat après fusion :
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-emerald-900 dark:text-emerald-200">
                    <span>Compte maître : <strong className="font-mono-num">{preview.proposedMaster?.masterUserMatricule}</strong></span>
                    <span>Expert maître : <strong className="font-mono-num">{preview.proposedMaster?.masterProviderMatricule}</strong></span>
                    <span>Archivé (réversible) : <strong className="font-mono-num">{(preview.proposedMaster?.archivedProviderMatricules || []).join(', ') || 'aucun'}</strong></span>
                    <span>Téléphone conservé : <strong className="font-mono-num">{preview.proposedMaster?.phone || '—'}</strong></span>
                    <span>Statut final : <strong>{preview.proposedMaster?.subscriptionStatus}</strong></span>
                    <span>Fin conservée : <strong className="font-mono-num">{preview.proposedMaster?.subscriptionEndAt ? formatDateTimeExactCongo(preview.proposedMaster.subscriptionEndAt, 'fr').full : '—'}</strong></span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <button
                      type="button"
                      onClick={handleDownloadBackup}
                      className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-[#071A3E] font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Télécharger sauvegarde JSON
                    </button>

                    {!preview.alreadyMerged && (
                      <>
                        <label className="inline-flex items-center gap-2 text-[11px] font-bold text-[#071A3E] dark:text-white cursor-pointer">
                          <input
                            type="checkbox"
                            checked={confirmChecked}
                            onChange={(e) => setConfirmChecked(e.target.checked)}
                          />
                          Je confirme avoir vérifié l’aperçu réel ci-dessus
                        </label>
                        <button
                          type="button"
                          disabled={!confirmChecked || executing}
                          onClick={() => void handleExecuteMerge()}
                          className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-black text-xs cursor-pointer disabled:opacity-50"
                        >
                          {executing ? 'Fusion en cours...' : 'CONFIRMER LA FUSION (archiver sans supprimer)'}
                        </button>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Archives / restauration en 1 clic */}
          {archives.length > 0 && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3.5 space-y-2 text-xs">
              <p className="font-extrabold text-[#071A3E] dark:text-white">
                Archives de fusion (restauration en 1 clic)
              </p>
              <div className="space-y-2">
                {archives.map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-800 px-3 py-2 text-[11px]">
                    <div>
                      <strong className="font-mono-num">{a.id}</strong> · {(a.matricules || []).join(', ')} · {a.createdAt?.slice(0, 16).replace('T', ' ')}
                      {a.restoredAt && <span className="ml-2 text-emerald-700 font-bold">(Restaurée)</span>}
                    </div>
                    {!a.restoredAt && (
                      <button
                        type="button"
                        disabled={restoringId === a.id}
                        onClick={() => void handleRestoreArchive(a.id)}
                        className="px-3 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-[#071A3E] font-black inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                      >
                        <RotateCcw className="w-3 h-3" />
                        {restoringId === a.id ? 'Restauration...' : 'Restaurer l’archive'}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
