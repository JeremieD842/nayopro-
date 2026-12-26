import React, { useCallback, useEffect, useState } from 'react';
import {
  Archive,
  Ban,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Unlock,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import type {
  AdminNotificationInsight,
  RestoreBackupEntry,
  SecurityAttackLog,
  SecurityBanRecord,
} from '../types.ts';

interface AdminSecurityBansPanelProps {
  onDataChanged?: () => void;
}

export const AdminSecurityBansPanel: React.FC<AdminSecurityBansPanelProps> = ({ onDataChanged }) => {
  const [bans, setBans] = useState<SecurityBanRecord[]>([]);
  const [attackLogs, setAttackLogs] = useState<SecurityAttackLog[]>([]);
  const [backups, setBackups] = useState<RestoreBackupEntry[]>([]);
  const [insights, setInsights] = useState<AdminNotificationInsight[]>([]);
  const [loading, setLoading] = useState(false);
  const [banType, setBanType] = useState<SecurityBanRecord['targetType']>('IP');
  const [banTarget, setBanTarget] = useState('');
  const [banReason, setBanReason] = useState('');
  const [backupLabel, setBackupLabel] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadSecurity = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.adminGetSecurityBans();
      setBans(res.securityBans || []);
      setAttackLogs(res.securityAttackLogs || []);
      setBackups(res.adminBackups || []);
      setInsights(res.adminInsights || []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur chargement journal sécurité.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSecurity();
  }, [loadSecurity]);

  const handleManualBan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!banTarget.trim()) return;
    setBusyAction(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await api.adminBanTarget({
        targetType: banType,
        value: banTarget.trim(),
        reason: banReason.trim() || 'Blocage manuel Administrateur',
      });
      setBanTarget('');
      setBanReason('');
      setFeedback('Cible bannie définitivement.');
      await loadSecurity();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors du bannissement.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleUnban = async (id: string) => {
    setBusyAction(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      await api.adminUnbanTarget(id);
      setFeedback('Déblocage appliqué avec succès.');
      await loadSecurity();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur déblocage.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleCreateBackup = async () => {
    setBusyAction(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await api.adminCreateBackup(backupLabel.trim() || undefined);
      setBackupLabel('');
      setFeedback(`Sauvegarde créée (${res.backup?.label || 'Export JSON'}).`);
      await loadSecurity();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur création sauvegarde.');
    } finally {
      setBusyAction(false);
    }
  };

  const [confirmRestoreId, setConfirmRestoreId] = useState<string | null>(null);
  const [confirmRestorePhrase, setConfirmRestorePhrase] = useState('');

  const handleRestoreBackup = async (id: string) => {
    if (confirmRestorePhrase.trim().toUpperCase() !== 'CONFIRMER') {
      setErrorMsg('Confirmation explicite du Boss requise : tapez CONFIRMER.');
      return;
    }
    setBusyAction(true);
    setErrorMsg(null);
    setFeedback(null);
    try {
      const res = await api.adminRestoreBackup(id, true, 'CONFIRMER');
      setConfirmRestoreId(null);
      setConfirmRestorePhrase('');
      setFeedback(`Sauvegarde restaurée (${res.restoredLabel || 'OK'}).`);
      await loadSecurity();
      onDataChanged?.();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur restauration sauvegarde.');
    } finally {
      setBusyAction(false);
    }
  };

  const activeBans = bans.filter((b) => b.active);

  return (
    <div className="space-y-5">
      <div className="bg-[#071A3E] text-white rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-black uppercase tracking-wider text-[#00C2A8]">
            Protection WAF · Auto-Ban Permanent · Sauvegardes Admin
          </p>
          <h3 className="font-display font-black text-lg flex items-center gap-2 mt-0.5">
            <ShieldAlert className="w-5 h-5 text-[#FFC107]" />
            Journal des Attaques, Bans &amp; Restauration
          </h3>
        </div>
        <button
          type="button"
          onClick={() => void loadSecurity()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-300 text-xs font-bold text-red-700">
          {errorMsg}
        </div>
      )}
      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-xs font-bold text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {insights.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3.5 space-y-1.5 text-xs">
          <p className="font-black text-amber-950">Alertes &amp; Notifications Sécurité Admin :</p>
          {insights.slice(0, 4).map((ins) => (
            <div key={ins.id} className="text-amber-900">
              <strong>{ins.title}</strong> — {ins.message}
            </div>
          ))}
        </div>
      )}

      {/* Journal des Attaques Bloquées */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h4 className="font-display font-black text-sm text-[#071A3E]">
          Journal des Attaques Bloquées ({attackLogs.length})
        </h4>
        <div className="overflow-x-auto max-h-64 overflow-y-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-600">
                <th className="py-2 px-2.5">Date &amp; Heure</th>
                <th className="py-2 px-2.5">Type</th>
                <th className="py-2 px-2.5">IP</th>
                <th className="py-2 px-2.5">Ville / Pays</th>
                <th className="py-2 px-2.5">Détail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {attackLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-4 text-center text-slate-500">
                    Aucune tentative d&apos;attaque détectée.
                  </td>
                </tr>
              ) : (
                attackLogs.slice(0, 40).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2 px-2.5 whitespace-nowrap tabular-nums text-slate-600">
                      {log.date} · {log.heure}
                    </td>
                    <td className="py-2 px-2.5">
                      <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 font-black text-[10px]">
                        {log.attackType}
                      </span>
                    </td>
                    <td className="py-2 px-2.5 font-mono-num text-slate-700">{log.ip}</td>
                    <td className="py-2 px-2.5 text-slate-600">
                      {log.ville}, {log.pays}
                    </td>
                    <td className="py-2 px-2.5 text-slate-700 max-w-xs truncate">{log.detail}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bans Permanents + Blocage Manuel */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h4 className="font-display font-black text-sm text-[#071A3E]">
            Bans Actifs ({activeBans.length}) — Déblocage Admin seul
          </h4>
          {activeBans.length === 0 ? (
            <p className="text-xs text-slate-500">Aucun compte, IP ou appareil banni.</p>
          ) : (
            <div className="space-y-2 max-h-60 overflow-y-auto">
              {activeBans.map((b) => (
                <div
                  key={b.id}
                  className="rounded-xl border border-red-200 bg-red-50/50 p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-black text-red-900">
                      [{b.targetType}] <span className="font-mono-num">{b.value}</span>
                    </p>
                    <p className="text-slate-700 truncate">{b.reason}</p>
                    <p className="text-[10px] text-slate-500">
                      {b.ville || 'RDC'}, {b.pays || 'RDC'} · {new Date(b.createdAt || b.bannedAt || Date.now()).toLocaleString('fr-FR')}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() => void handleUnban(b.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] font-black text-[11px] shrink-0"
                  >
                    <Unlock className="w-3.5 h-3.5" />
                    Débloquer
                  </button>
                </div>
              ))}
            </div>
          )}

          <form onSubmit={handleManualBan} className="pt-2 border-t border-slate-200 space-y-2 text-xs">
            <p className="font-black text-[#071A3E]">Bannir manuellement :</p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <select
                value={banType}
                onChange={(e) => setBanType(e.target.value as SecurityBanRecord['targetType'])}
                className="rounded-xl border border-slate-300 px-2.5 py-2 font-bold bg-white"
              >
                <option value="IP">IP</option>
                <option value="USER">ID Utilisateur</option>
                <option value="DEVICE">Appareil</option>
                <option value="PHONE">Téléphone</option>
              </select>
              <input
                type="text"
                required
                value={banTarget}
                onChange={(e) => setBanTarget(e.target.value)}
                placeholder="Valeur IP / User ID / Appareil"
                className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
              />
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Motif du blocage..."
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2"
              />
              <button
                type="submit"
                disabled={busyAction}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-red-600 text-white font-black"
              >
                <Ban className="w-3.5 h-3.5" />
                Bloquer
              </button>
            </div>
          </form>
        </div>

        {/* Sauvegardes & Restauration */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <h4 className="font-display font-black text-sm text-[#071A3E] flex items-center gap-2">
            <Archive className="w-4 h-4 text-[#00C2A8]" />
            Sauvegardes &amp; Restauration ({backups.length})
          </h4>
          <div className="flex gap-2 text-xs">
            <input
              type="text"
              value={backupLabel}
              onChange={(e) => setBackupLabel(e.target.value)}
              placeholder="Nom sauvegarde (optionnel)..."
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2"
            />
            <button
              type="button"
              disabled={busyAction}
              onClick={() => void handleCreateBackup()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] font-black"
            >
              <ShieldCheck className="w-4 h-4" />
              Sauvegarder
            </button>
          </div>
          {backups.length === 0 ? (
            <p className="text-xs text-slate-500">Aucune sauvegarde créée pour le moment.</p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {backups.map((bk) => (
                <div
                  key={bk.id}
                  className="rounded-xl border border-slate-200 bg-slate-50 p-3 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#071A3E] truncate">{bk.label}</p>
                    <p className="text-[11px] text-slate-500">
                      {new Date(bk.createdAt).toLocaleString('fr-FR')} · {bk.counts?.ads ?? 0} pubs · {bk.counts?.users ?? 0} membres
                    </p>
                  </div>
                  {confirmRestoreId === bk.id ? (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <input
                        type="text"
                        value={confirmRestorePhrase}
                        onChange={(e) => setConfirmRestorePhrase(e.target.value)}
                        placeholder="CONFIRMER"
                        className="px-2 py-1 rounded-lg border border-amber-400 text-[11px] font-mono w-24"
                      />
                      <button
                        type="button"
                        disabled={busyAction || confirmRestorePhrase.trim().toUpperCase() !== 'CONFIRMER'}
                        onClick={() => void handleRestoreBackup(bk.id)}
                        className="px-2.5 py-1.5 rounded-lg bg-amber-500 text-[#071A3E] font-black text-[11px] disabled:opacity-45"
                      >
                        Valider
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmRestoreId(null);
                          setConfirmRestorePhrase('');
                        }}
                        className="px-2 py-1.5 rounded-lg bg-slate-200 text-slate-700 font-bold text-[11px]"
                      >
                        Annuler
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => {
                        setConfirmRestoreId(bk.id);
                        setConfirmRestorePhrase('');
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-[#FFC107] text-[#071A3E] font-black text-[11px] shrink-0"
                    >
                      Restaurer
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
