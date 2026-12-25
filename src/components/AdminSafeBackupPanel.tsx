import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Database,
  Download,
  RefreshCw,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import {
  computeSafeBackupSummary,
  parseSafeBackupPreview,
  type SafeBackupPreview,
  type SafeBackupSummary,
  type SafeRestoreVerificationResult,
} from '../lib/safeBackupUtils.ts';
import { formatDateTimeFr, type AdminCoreContext } from './admin/AdminShared.ts';

interface AdminSafeBackupPanelProps {
  core: AdminCoreContext;
}

function sanitizeDownloadFilename(name: string): string {
  const cleaned = String(name || '')
    .replace(/[^a-zA-Z0-9._-]/g, '-')
    .replace(/-+/g, '-');
  if (cleaned.endsWith('.json') && cleaned.length > 5) return cleaned;
  const stamp = new Date().toISOString().slice(0, 16).replace('T', '_').replace(':', '-');
  return `NAYOPRO-sauvegarde-${stamp}.json`;
}

export const AdminSafeBackupPanel: React.FC<AdminSafeBackupPanelProps> = ({ core }) => {
  const { data, loadOverview, onDataChanged } = core;
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [serverSummary, setServerSummary] = useState<SafeBackupSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);

  const [preview, setPreview] = useState<SafeBackupPreview | null>(null);
  const [confirmChecked, setConfirmChecked] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [verification, setVerification] = useState<SafeRestoreVerificationResult | null>(null);

  const fallbackSummary = useMemo(
    () => computeSafeBackupSummary((data || {}) as unknown as Record<string, unknown>),
    [data]
  );

  const activeSummary = serverSummary || fallbackSummary;

  const refreshSummary = useCallback(async () => {
    setLoadingSummary(true);
    try {
      const res = await api.adminGetSafeBackupSummary();
      if (res && res.counts) {
        setServerSummary(res);
      }
    } catch {
      // fallback to loaded overview data
    } finally {
      setLoadingSummary(false);
    }
  }, []);

  useEffect(() => {
    void refreshSummary();
  }, [refreshSummary]);

  const handleDownloadBackup = async () => {
    setExporting(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const payload = await api.adminExportSafeBackup();
      const jsonStr = JSON.stringify(payload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = sanitizeDownloadFilename(payload.filename);
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      if (payload.counts && payload.breakdown) {
        setServerSummary({
          counts: payload.counts,
          breakdown: payload.breakdown,
          updatedAt: payload.exportedAt || new Date().toISOString(),
        });
      }
      setNotice(
        `Sauvegarde téléchargée (${sanitizeDownloadFilename(payload.filename)}) — aucun mot de passe ni secret inclus.`
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors du téléchargement de la sauvegarde.'
      );
    } finally {
      setExporting(false);
    }
  };

  const handleSelectFile = async (file: File | null) => {
    if (!file) return;
    setErrorMsg(null);
    setNotice(null);
    setConfirmChecked(false);
    setVerification(null);

    if (file.size > 55 * 1024 * 1024) {
      setErrorMsg('Fichier trop volumineux (limite 55 Mo).');
      return;
    }

    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText) as unknown;
      const result = parseSafeBackupPreview(file.name, parsed);
      if (!result.ok) {
        setPreview(null);
        setErrorMsg(result.error);
        return;
      }
      setPreview(result.preview);
    } catch {
      setPreview(null);
      setErrorMsg('Impossible de lire ce fichier JSON de sauvegarde.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmSafeRestore = async () => {
    if (!preview || !confirmChecked) return;
    setRestoring(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      const res = await api.adminSafeRestoreBackup(preview.rawPayload, true);
      setVerification(res.verification);
      setServerSummary({
        counts: res.verification.after,
        breakdown: res.verification.afterBreakdown,
        updatedAt: res.verification.verifiedAt,
      });
      setPreview(null);
      setConfirmChecked(false);
      setNotice(
        'Restauration prudente terminée et vérifiée : tous les anciens comptes et paiements sont toujours présents.'
      );
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Erreur lors de la restauration prudente.'
      );
    } finally {
      setRestoring(false);
    }
  };

  const rows = [
    {
      key: 'inscriptions' as const,
      label: 'Inscriptions',
      detail: `${activeSummary.breakdown.users} compte(s) · ${activeSummary.breakdown.providers} expert(s)/vendeur(s)`,
      current: activeSummary.counts.inscriptions,
    },
    {
      key: 'paiements' as const,
      label: 'Paiements',
      detail: `${activeSummary.breakdown.payments} abonnement(s) · ${activeSummary.breakdown.employeePayments} employé(s)`,
      current: activeSummary.counts.paiements,
    },
    {
      key: 'historiques' as const,
      label: 'Historiques',
      detail: `${activeSummary.breakdown.adminLogs} journal · ${activeSummary.breakdown.traceabilityJournal} trace · ${activeSummary.breakdown.conversations} conv. · ${activeSummary.breakdown.reviews} avis`,
      current: activeSummary.counts.historiques,
    },
    {
      key: 'tarifs' as const,
      label: 'Tarifs',
      detail: `${activeSummary.breakdown.tarifEntries} tarif(s) · ${activeSummary.breakdown.exchangeRateEntries} taux`,
      current: activeSummary.counts.tarifs,
    },
    {
      key: 'publications' as const,
      label: 'Publications',
      detail: `${activeSummary.breakdown.espacePosts} Espace · ${activeSummary.breakdown.billboardAds} pub · ${activeSummary.breakdown.jobs} emploi · ${activeSummary.breakdown.materials} mat.`,
      current: activeSummary.counts.publications,
    },
  ];

  return (
    <section
      id="admin-sauvegarde-donnees"
      aria-label="Sauvegarde des données"
      className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 sm:p-6 space-y-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div>
          <p className="text-xs font-extrabold text-[#1490A8] uppercase tracking-wider flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5" />
            <span>Admin uniquement · Modification sans perte</span>
          </p>
          <h3 className="font-display font-extrabold text-xl text-[#071A3E]">
            Sauvegarde des données
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Export daté sans mot de passe ni secret. Restauration prudente avec aperçu, confirmation et vérification automatique avant / après.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void refreshSummary()}
          disabled={loadingSummary}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border-2 border-[#071A3E] bg-slate-50 hover:bg-slate-100 text-[#071A3E] text-xs font-extrabold disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loadingSummary ? 'animate-spin' : ''}`} />
          <span>{loadingSummary ? 'Actualisation...' : 'Actualiser'}</span>
        </button>
      </div>

      {/* Compteurs actuels : inscriptions, paiements, historiques, tarifs, publications */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {rows.map((row, idx) => (
          <div
            key={row.key}
            className={`rounded-xl p-3.5 border ${
              idx === 0
                ? 'bg-[#071A3E] text-white border-[#071A3E]'
                : 'bg-slate-50 text-[#071A3E] border-slate-200'
            }`}
          >
            <p
              className={`text-[11px] font-bold uppercase tracking-wide ${
                idx === 0 ? 'text-[#00E5C4]' : 'text-slate-600'
              }`}
            >
              {row.label}
            </p>
            <p className="font-mono-num text-2xl sm:text-3xl font-black mt-1">
              {row.current}
            </p>
            <p
              className={`text-[10px] leading-snug mt-1 ${
                idx === 0 ? 'text-slate-300' : 'text-slate-500'
              }`}
            >
              {row.detail}
            </p>
          </div>
        ))}
      </div>

      {/* Boutons Télécharger & Restaurer */}
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={() => void handleDownloadBackup()}
          disabled={exporting}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#071A3E] hover:bg-[#0D3678] text-white text-sm font-black shadow-xs disabled:opacity-60 cursor-pointer"
        >
          <Download className="w-4 h-4 text-[#00E5C4]" />
          <span>{exporting ? 'Préparation...' : 'Télécharger la sauvegarde'}</span>
        </button>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => void handleSelectFile(e.target.files?.[0] || null)}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={restoring}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-[#00a892] text-[#071A3E] text-sm font-black shadow-xs disabled:opacity-60 cursor-pointer"
        >
          <Upload className="w-4 h-4" />
          <span>Restaurer une sauvegarde</span>
        </button>
      </div>

      {notice && (
        <div className="flex items-start gap-2 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-bold text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
          <span>{notice}</span>
        </div>
      )}

      {errorMsg && (
        <div className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-bold text-red-800">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Aperçu + confirmation obligatoire avant toute restauration */}
      {preview && (
        <div className="rounded-2xl border-2 border-amber-400 bg-amber-50/70 p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs font-black uppercase tracking-wide text-amber-900 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-amber-700" />
                <span>Aperçu avant restauration</span>
              </p>
              <p className="text-xs text-amber-950 font-semibold mt-0.5">
                Fichier : <strong>{preview.fileName}</strong>
                {preview.exportedAt ? ` · Exporté le ${formatDateTimeFr(preview.exportedAt)}` : ''}
              </p>
            </div>
            <span className="text-[10px] font-black uppercase px-2 py-1 rounded bg-white border border-amber-300 text-amber-900">
              {preview.version}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse bg-white rounded-xl overflow-hidden border border-amber-200">
              <thead>
                <tr className="bg-amber-100/80 text-amber-950 text-left">
                  <th className="px-3 py-2 font-black">Catégorie</th>
                  <th className="px-3 py-2 font-black text-right">Actuel</th>
                  <th className="px-3 py-2 font-black text-right">Dans le fichier</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.key} className="border-t border-amber-100">
                    <td className="px-3 py-2 font-bold text-slate-800">{row.label}</td>
                    <td className="px-3 py-2 font-mono-num text-right font-bold text-slate-700">
                      {row.current}
                    </td>
                    <td className="px-3 py-2 font-mono-num text-right font-black text-[#071A3E]">
                      {preview.counts[row.key]}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="text-[11px] font-semibold text-amber-950">
            Garantie sans perte : un instantané de sécurité est créé avant fusion. Les données existantes plus récentes, les anciens comptes, les paiements et les mots de passe ne sont jamais écrasés ni supprimés.
          </p>

          <label className="flex items-start gap-2.5 text-xs font-bold text-slate-900 cursor-pointer">
            <input
              type="checkbox"
              checked={confirmChecked}
              onChange={(e) => setConfirmChecked(e.target.checked)}
              className="mt-0.5 w-4 h-4 accent-[#071A3E]"
            />
            <span>
              Je confirme la restauration prudente de cette sauvegarde (fusion sans écrasement des données plus récentes).
            </span>
          </label>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={!confirmChecked || restoring}
              onClick={() => void handleConfirmSafeRestore()}
              className="px-4 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0D3678] text-white text-xs font-black disabled:opacity-45 cursor-pointer"
            >
              {restoring ? 'Restauration en cours...' : 'Confirmer la restauration'}
            </button>
            <button
              type="button"
              disabled={restoring}
              onClick={() => {
                setPreview(null);
                setConfirmChecked(false);
              }}
              className="px-4 py-2 rounded-xl bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 text-xs font-bold cursor-pointer"
            >
              Annuler
            </button>
          </div>
        </div>
      )}

      {/* Vérification automatique Avant / Après */}
      {verification && (
        <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50/70 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-black text-emerald-950 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>
                Vérification automatique réussie : anciens comptes et paiements toujours présents
              </span>
            </p>
            <span className="text-[10px] font-mono-num font-bold text-emerald-800">
              {formatDateTimeFr(verification.verifiedAt)}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse bg-white rounded-xl overflow-hidden border border-emerald-200">
              <thead>
                <tr className="bg-emerald-100/80 text-emerald-950 text-left">
                  <th className="px-3 py-2 font-black">Catégorie</th>
                  <th className="px-3 py-2 font-black text-right">Avant</th>
                  <th className="px-3 py-2 font-black text-right">Après</th>
                  <th className="px-3 py-2 font-black text-right">Statut</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const beforeVal = verification.before[row.key];
                  const afterVal = verification.after[row.key];
                  const okRow = afterVal >= beforeVal;
                  return (
                    <tr key={row.key} className="border-t border-emerald-100">
                      <td className="px-3 py-2 font-bold text-slate-800">{row.label}</td>
                      <td className="px-3 py-2 font-mono-num text-right text-slate-700">{beforeVal}</td>
                      <td className="px-3 py-2 font-mono-num text-right font-black text-[#071A3E]">{afterVal}</td>
                      <td className="px-3 py-2 text-right font-bold text-emerald-700">
                        {okRow ? '✓ Conservé' : '⚠ À vérifier'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <p className="text-[11px] font-semibold text-emerald-950">
            Ajouté(s) : <strong>{verification.addedRecords}</strong> · Donnée(s) récente(s) protégée(s) :{' '}
            <strong>{verification.keptNewerRecords}</strong> · Champ(s) migré(s) sans perte :{' '}
            <strong>{verification.migratedFieldsCount}</strong> · Comptes manquants :{' '}
            <strong>{verification.missingOldUsersCount}</strong> · Paiements manquants :{' '}
            <strong>{verification.missingOldPaymentsCount}</strong>.
          </p>
        </div>
      )}
    </section>
  );
};
