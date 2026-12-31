import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FileCode2,
  GitBranch,
  History,
  Info,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  api,
  type CodeVersionDiffResponse,
  type CodeVersionEntryDto,
  type CodeVersionsOverviewResponse,
} from '../lib/api.ts';

function formatDateFR(raw?: string): string {
  if (!raw || raw === 'inconnu') return 'inconnu';
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const [y, m, d] = raw.split('-');
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  return dt.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusBadgeStyle(status: CodeVersionEntryDto['status']): string {
  if (status === 'stable') {
    return 'bg-emerald-100 text-emerald-900 border border-emerald-300';
  }
  if (status === 'en_test') {
    return 'bg-amber-100 text-amber-950 border border-amber-300';
  }
  return 'bg-slate-100 text-slate-600 border border-slate-200';
}

function statusLabel(status: CodeVersionEntryDto['status']): string {
  if (status === 'stable') return 'STABLE';
  if (status === 'en_test') return 'EN TEST';
  return 'REMPLACÉE';
}

export const AdminCodeVersionsPanel: React.FC = () => {
  const [overview, setOverview] = useState<CodeVersionsOverviewResponse | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [creating, setCreating] = useState<boolean>(false);
  const [newVersionId, setNewVersionId] = useState<string>('');
  const [newLabel, setNewLabel] = useState<string>('');
  const [newRulesIncluded, setNewRulesIncluded] = useState<string>('');
  const [newFilesText, setNewFilesText] = useState<string>('');
  const [newSummary, setNewSummary] = useState<string>('');
  const [newStatus, setNewStatus] = useState<'en_test' | 'stable'>('en_test');

  const [loadingDiffId, setLoadingDiffId] = useState<string | null>(null);
  const [pendingDiff, setPendingDiff] = useState<CodeVersionDiffResponse | null>(null);
  const [confirmRollbackChecked, setConfirmRollbackChecked] = useState<boolean>(false);
  const [rollingBack, setRollingBack] = useState<boolean>(false);
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  const loadVersions = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.adminGetCodeVersions();
      setOverview(res);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Impossible de charger le registre des versions du code.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadVersions();
  }, [loadVersions]);

  const handleCreateCheckpoint = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    const versionId = newVersionId.trim();
    const label = newLabel.trim();
    if (!versionId || !label) {
      setNotice({ kind: 'err', text: 'Indiquez un numéro de version et un libellé clair.' });
      return;
    }
    setCreating(true);
    try {
      const filesAffected = newFilesText
        .split(/[\n,]/)
        .map((s) => s.trim())
        .filter(Boolean);
      const res = await api.adminCreateCodeCheckpoint({
        versionId,
        label,
        status: newStatus,
        rulesIncluded: newRulesIncluded.trim() || 'Règles 1 à 19',
        summary: newSummary.trim() || label,
        filesAffected,
      });
      setNotice({
        kind: 'ok',
        text: `Point de restauration « ${res.entry.versionId} » créé (${res.entry.fileCount} fichiers code sauvegardés, 0 secret, 0 donnée modifiée).`,
      });
      setShowCreateForm(false);
      setNewVersionId('');
      setNewLabel('');
      setNewRulesIncluded('');
      setNewFilesText('');
      setNewSummary('');
      await loadVersions();
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Échec création du point de restauration.',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleInspectDiff = async (versionId: string) => {
    setNotice(null);
    setLoadingDiffId(versionId);
    setConfirmRollbackChecked(false);
    try {
      const diff = await api.adminGetCodeVersionDiff(versionId);
      setPendingDiff(diff);
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Impossible de calculer les différences.',
      });
    } finally {
      setLoadingDiffId(null);
    }
  };

  const handleConfirmRollback = async () => {
    if (!pendingDiff || !confirmRollbackChecked) return;
    setRollingBack(true);
    setNotice(null);
    try {
      const res = await api.adminRollbackCodeVersion(pendingDiff.targetVersionId, {
        confirmRollback: true,
        acknowledgedDiffHash: pendingDiff.diffHash,
      });
      setPendingDiff(null);
      setConfirmRollbackChecked(false);
      setNotice({
        kind: 'ok',
        text: `Retour arrière du code effectué vers ${res.restoredVersionId} (${res.restoredFilesCount} fichiers restaurés). Sauvegarde données préalable vérifiée : ${res.preDataBackup.filename}. Toutes les données récentes sont restées intactes.`,
      });
      await loadVersions();
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Retour arrière annulé.',
      });
    } finally {
      setRollingBack(false);
    }
  };

  const handleMarkStatus = async (versionId: string, status: CodeVersionEntryDto['status']) => {
    setUpdatingStatusId(versionId);
    setNotice(null);
    try {
      await api.adminUpdateCodeVersionStatus(versionId, status);
      setNotice({
        kind: 'ok',
        text: `Statut de ${versionId} mis à jour : ${statusLabel(status)}.`,
      });
      await loadVersions();
    } catch (err) {
      setNotice({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Impossible de modifier le statut.',
      });
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const stableVersion = overview?.registry.versions.find(
    (v) => v.versionId === overview.registry.currentStableVersionId
  );

  return (
    <section
      aria-label="Registre des versions et sauvegarde du code"
      className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden"
    >
      <div className="bg-gradient-to-r from-[#071A3E] via-[#0B285C] to-[#071A3E] text-white p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#FFC107]/15 text-[#FFC107] flex items-center justify-center shrink-0">
              <GitBranch className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display font-black text-lg">
                  Sauvegarde du code &amp; Registre des versions
                </h3>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/10 text-[#FFC107] text-[10px] font-extrabold uppercase">
                  <Lock className="w-3 h-3" /> Boss uniquement
                </span>
              </div>
              <p className="text-xs text-slate-200 mt-1 leading-relaxed">
                Points de restauration versionnés du code, identification de la dernière version stable et retour arrière contrôlé. Aucune donnée métier ni aucun secret ne sont jamais inclus ou effacés.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadVersions()}
              disabled={loading}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Actualiser
            </button>
            <button
              type="button"
              onClick={() => {
                if (overview?.environment.canCreateRestorePointHere) {
                  setShowCreateForm((v) => !v);
                }
              }}
              disabled={!overview?.environment.canCreateRestorePointHere}
              title={
                overview?.environment.cannotCreateReason ||
                'Créer un point de restauration versionné du code'
              }
              className="px-3.5 py-2 rounded-xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed disabled:hover:bg-[#FFC107]"
            >
              <Plus className="w-3.5 h-3.5" />
              Créer un point de restauration
            </button>
          </div>
        </div>

        {overview && !overview.environment.canCreateRestorePointHere && overview.environment.cannotCreateReason && (
          <div className="mt-3 rounded-xl bg-amber-400/15 border border-amber-300/35 px-3.5 py-2 text-[11px] text-amber-100 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-[#FFC107] shrink-0 mt-0.5" />
            <span>
              <strong>Bouton « Créer un point de restauration » désactivé ici :</strong>{' '}
              {overview.environment.cannotCreateReason}
            </span>
          </div>
        )}

        {stableVersion && (
          <div className="mt-4 rounded-2xl bg-emerald-500/15 border border-emerald-300/30 p-3.5 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
                <span className="font-black text-emerald-200 uppercase">Dernière version stable :</span>
                <code className="px-2 py-0.5 rounded bg-black/30 text-white font-mono font-bold">
                  {stableVersion.versionId}
                </code>
              </div>
              <p className="text-slate-100">
                {stableVersion.rulesIncluded} · Date : {formatDateFR(stableVersion.createdAt)} ·{' '}
                {stableVersion.snapshotState === 'accessible_ici'
                  ? `Snapshot accessible ici : ${stableVersion.fileCount} fichiers, empreinte ${stableVersion.manifestSha256 ? `${stableVersion.manifestSha256.slice(0, 16)}…` : 'inconnue'}`
                  : stableVersion.snapshotState === 'archive_atelier_non_accessible'
                    ? `Snapshot archivé dans l'atelier : ${stableVersion.fileCount} fichiers, empreinte ${stableVersion.manifestSha256 ? `${stableVersion.manifestSha256.slice(0, 16)}…` : 'inconnue'}, non accessible depuis ce serveur`
                    : 'Snapshot absent (aucun snapshot archivé)'}
              </p>
            </div>
            {stableVersion.snapshotState === 'accessible_ici' ? (
              <button
                type="button"
                onClick={() => void handleInspectDiff(stableVersion.versionId)}
                disabled={loadingDiffId === stableVersion.versionId}
                className="px-3 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-extrabold inline-flex items-center gap-1.5 shrink-0"
              >
                <History className="w-3.5 h-3.5" />
                {loadingDiffId === stableVersion.versionId
                  ? 'Analyse…'
                  : 'Voir les changements depuis la stable'}
              </button>
            ) : stableVersion.snapshotState === 'archive_atelier_non_accessible' ? (
              <span className="px-2.5 py-1 rounded-xl bg-amber-400/20 border border-amber-300/40 text-amber-100 text-[11px] font-extrabold shrink-0">
                Diff / retour arrière depuis l’atelier
              </span>
            ) : null}
          </div>
        )}
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        {notice && (
          <div
            role="status"
            className={`rounded-2xl border p-3.5 text-xs font-semibold flex items-start gap-2.5 ${
              notice.kind === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            {notice.kind === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        {errorMsg && (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-xs font-semibold text-red-900 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {showCreateForm && (
          <form
            onSubmit={(e) => void handleCreateCheckpoint(e)}
            className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display font-extrabold text-sm text-[#071A3E]">
                Nouveau point de restauration code (avant modification importante)
              </h4>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="p-1 rounded-lg hover:bg-amber-100 text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Identifiant de version</label>
                <input
                  type="text"
                  required
                  value={newVersionId}
                  onChange={(e) => setNewVersionId(e.target.value)}
                  placeholder="ex: v1.19.1-avant-modif"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">État initial</label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value as 'en_test' | 'stable')}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 font-semibold"
                >
                  <option value="en_test">En test</option>
                  <option value="stable">Stable (valide)</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Libellé</label>
                <input
                  type="text"
                  required
                  value={newLabel}
                  onChange={(e) => setNewLabel(e.target.value)}
                  placeholder="ex: Point de restauration avant ajout fonctionnalité X"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Règles incluses</label>
                <input
                  type="text"
                  value={newRulesIncluded}
                  onChange={(e) => setNewRulesIncluded(e.target.value)}
                  placeholder="ex: Règles 1 à 19"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">
                  Fichiers concernés (séparés par virgule)
                </label>
                <input
                  type="text"
                  value={newFilesText}
                  onChange={(e) => setNewFilesText(e.target.value)}
                  placeholder="ex: server/routes-admin.ts, src/App.tsx"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Résumé</label>
                <textarea
                  rows={2}
                  value={newSummary}
                  onChange={(e) => setNewSummary(e.target.value)}
                  placeholder="Décrivez brièvement ce que couvre ce point de restauration."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 text-xs font-bold"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-extrabold disabled:opacity-50"
              >
                {creating ? 'Archivage en cours…' : 'Enregistrer ce point de restauration'}
              </button>
            </div>
          </form>
        )}

        {/* Mécanismes réels disponibles et limites honnêtes */}
        {overview && (
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
            <h4 className="font-display font-extrabold text-xs uppercase tracking-wide text-[#071A3E] flex items-center gap-1.5">
              <Info className="w-4 h-4 text-[#00C2A8]" />
              Mécanismes de version réellement disponibles dans cet environnement
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {overview.environment.mechanisms.map((m) => (
                <div
                  key={m.name}
                  className="rounded-xl bg-white border border-slate-200 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#071A3E]">{m.name}</span>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-black uppercase shrink-0 ${
                        m.badgeTone === 'ok'
                          ? 'bg-emerald-100 text-emerald-800'
                          : m.badgeTone === 'warn'
                            ? 'bg-amber-100 text-amber-900 border border-amber-300'
                            : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {m.badgeLabel || (m.available ? 'Actif' : 'Absent')}
                    </span>
                  </div>
                  <p className="text-slate-600">{m.scope}</p>
                  <p className="text-[11px] text-amber-900 bg-amber-50 rounded-lg px-2 py-1 border border-amber-100">
                    <strong>Limite :</strong> {m.honestLimit}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Garantie Règle 18 + Règle 19 */}
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-3.5 text-xs text-emerald-950 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          <div>
            <strong className="font-extrabold">Protection absolue des données lors d’un retour arrière :</strong>{' '}
            un retour arrière du code ne touche jamais <code className="font-mono">data/</code>,{' '}
            <code className="font-mono">nayopro-backups-vault/</code>, Firestore ni Cloudinary, et exige
            automatiquement une sauvegarde vérifiée des données + une revue complète des changements récents avant confirmation.
          </div>
        </div>

        {/* Journal des versions */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-display font-extrabold text-sm text-[#071A3E] flex items-center gap-2">
              <FileCode2 className="w-4 h-4 text-[#00C2A8]" />
              Journal des versions ({overview?.registry.versions.length || 0})
            </h4>
            <span className="text-[11px] text-slate-500">
              Fichiers projet : <code>VERSION_REGISTRY.json</code> &amp; <code>VERSIONS_CODE.md</code>
            </span>
          </div>

          {overview?.registry.honestHistoryNote && (
            <p className="text-[11px] text-slate-500 italic">{overview.registry.honestHistoryNote}</p>
          )}

          <div className="space-y-3">
            {(overview?.registry.versions || []).map((v) => (
              <div
                key={v.versionId}
                className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <code className="px-2 py-0.5 rounded-md bg-[#071A3E] text-[#FFC107] text-xs font-mono font-bold">
                        {v.versionId}
                      </code>
                      <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${statusBadgeStyle(v.status)}`}>
                        {statusLabel(v.status)}
                      </span>
                      <span className="text-xs font-extrabold text-[#071A3E]">{v.label}</span>
                    </div>
                    <p className="text-xs text-slate-600">
                      <strong>Date :</strong> {formatDateFR(v.createdAt)} ·{' '}
                      <strong>Règles :</strong> {v.rulesIncluded}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {v.status !== 'stable' && v.archivedInWorkspace && (
                      <button
                        type="button"
                        disabled={updatingStatusId === v.versionId || !overview?.environment.workspaceWritable}
                        onClick={() => void handleMarkStatus(v.versionId, 'stable')}
                        title={
                          !overview?.environment.workspaceWritable
                            ? 'Changement de statut disponible uniquement depuis l’atelier éditable'
                            : 'Promouvoir cette version comme dernière version stable'
                        }
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-900 text-[11px] font-extrabold disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        Marquer stable
                      </button>
                    )}
                    {v.snapshotState === 'accessible_ici' ? (
                      <button
                        type="button"
                        disabled={loadingDiffId === v.versionId}
                        onClick={() => void handleInspectDiff(v.versionId)}
                        className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-300 text-amber-950 text-[11px] font-extrabold inline-flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        {loadingDiffId === v.versionId
                          ? 'Vérification…'
                          : 'Vérifier diff / Retour arrière'}
                      </button>
                    ) : v.snapshotState === 'archive_atelier_non_accessible' ? (
                      <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-900 text-[11px] font-bold">
                        Archivé dans l’atelier (non accessible ici)
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-500 text-[11px] font-semibold">
                        Aucun snapshot créé (antérieur au registre)
                      </span>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed">{v.summary}</p>

                <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-1.5">
                  <strong className="text-slate-800">Fichiers concernés :</strong>
                  {v.filesAffected.length > 0 ? (
                    v.filesAffected.map((f) => (
                      <code
                        key={f}
                        className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-800 font-mono text-[10px]"
                      >
                        {f}
                      </code>
                    ))
                  ) : (
                    <span className="italic text-slate-500">inconnu</span>
                  )}
                </div>

                {v.snapshotState === 'accessible_ici' && (
                  <div className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-1.5 flex flex-wrap gap-3">
                    <span>
                      <strong>Snapshot accessible ici :</strong> <code>{v.snapshotDir}</code> ({v.fileCount} fichiers)
                    </span>
                    {v.manifestSha256 && (
                      <span>
                        Empreinte : <code>{v.manifestSha256.slice(0, 16)}…</code>
                      </span>
                    )}
                  </div>
                )}
                {v.snapshotState === 'archive_atelier_non_accessible' && (
                  <div className="text-[11px] text-amber-950 bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5">
                    <strong>
                      Snapshot archivé dans l&apos;atelier : {v.fileCount} fichiers, empreinte{' '}
                      <code>{v.manifestSha256 ? `${v.manifestSha256.slice(0, 16)}…` : 'inconnue'}</code>, non accessible depuis ce serveur.
                    </strong>{' '}
                    <span className="text-amber-900">
                      (Dossier <code>{v.snapshotDir}</code> conservé dans l&apos;atelier AI Studio, non inclus dans le déploiement publié.)
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Modale obligatoire de revue des changements avant tout retour arrière */}
      {pendingDiff && (
        <div className="fixed inset-0 z-[120] bg-slate-950/70 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-3xl max-w-2xl w-full my-auto max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[88vh] overflow-y-auto overscroll-contain shadow-2xl border border-slate-200 p-5 sm:p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h4 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                  <RotateCcw className="w-5 h-5 text-amber-600" />
                  Vérification obligatoire avant retour arrière
                </h4>
                <p className="text-xs text-slate-600 mt-0.5">
                  Cible : <code>{pendingDiff.targetVersionId}</code> ({pendingDiff.targetLabel}) · Date :{' '}
                  {formatDateFR(pendingDiff.targetCreatedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingDiff(null);
                  setConfirmRollbackChecked(false);
                }}
                className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 space-y-1.5">
              <p className="font-extrabold">
                Changements récents détectés depuis {pendingDiff.targetVersionId} : {pendingDiff.totalChangedFiles} fichier(s)
              </p>
              {pendingDiff.versionsAddedAfterTarget.length > 0 && (
                <div>
                  <strong>Versions / règles ajoutées après cette cible :</strong>
                  <ul className="list-disc pl-5 mt-1 space-y-0.5">
                    {pendingDiff.versionsAddedAfterTarget.map((va) => (
                      <li key={va.versionId}>
                        <code>{va.versionId}</code> — {va.rulesIncluded} ({statusLabel(va.status)})
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="rounded-xl border border-slate-200 p-3 bg-slate-50">
                <p className="font-extrabold text-amber-900 mb-1">
                  Modifiés ({pendingDiff.modifiedSinceTarget.length})
                </p>
                {pendingDiff.modifiedSinceTarget.length === 0 ? (
                  <p className="text-slate-500 italic">Aucun</p>
                ) : (
                  <ul className="space-y-0.5 font-mono text-[10px] max-h-36 overflow-y-auto">
                    {pendingDiff.modifiedSinceTarget.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="rounded-xl border border-slate-200 p-3 bg-slate-50">
                <p className="font-extrabold text-blue-900 mb-1">
                  Ajoutés depuis ({pendingDiff.addedSinceTarget.length})
                </p>
                {pendingDiff.addedSinceTarget.length === 0 ? (
                  <p className="text-slate-500 italic">Aucun</p>
                ) : (
                  <ul className="space-y-0.5 font-mono text-[10px] max-h-36 overflow-y-auto">
                    {pendingDiff.addedSinceTarget.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                )}
              </div>
              <div className="rounded-xl border border-slate-200 p-3 bg-slate-50">
                <p className="font-extrabold text-red-900 mb-1">
                  Supprimés depuis ({pendingDiff.removedSinceTarget.length})
                </p>
                {pendingDiff.removedSinceTarget.length === 0 ? (
                  <p className="text-slate-500 italic">Aucun</p>
                ) : (
                  <ul className="space-y-0.5 font-mono text-[10px] max-h-36 overflow-y-auto">
                    {pendingDiff.removedSinceTarget.map((f) => (
                      <li key={f}>{f}</li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-950">
              {pendingDiff.dataProtectionGuarantee}
            </div>

            {pendingDiff.totalChangedFiles > 0 && overview?.environment.workspaceWritable && (
              <label className="flex items-start gap-2.5 text-xs font-bold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmRollbackChecked}
                  onChange={(e) => setConfirmRollbackChecked(e.target.checked)}
                  className="mt-0.5"
                />
                <span>
                  Je confirme en tant que Boss avoir vérifié tous les changements ci-dessus et j’autorise le retour arrière du code vers{' '}
                  <code>{pendingDiff.targetVersionId}</code> (sauvegarde données + point de sécurité code créés avant exécution).
                </span>
              </label>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => {
                  setPendingDiff(null);
                  setConfirmRollbackChecked(false);
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold"
              >
                Fermer sans modifier
              </button>
              {pendingDiff.totalChangedFiles > 0 && overview?.environment.workspaceWritable && (
                <button
                  type="button"
                  disabled={!confirmRollbackChecked || rollingBack}
                  onClick={() => void handleConfirmRollback()}
                  className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold disabled:opacity-40"
                >
                  {rollingBack ? 'Sauvegarde + retour arrière…' : 'Confirmer le retour arrière du code'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
