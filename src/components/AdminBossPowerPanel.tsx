import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Crown,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Tv,
  Unlock,
  X,
} from 'lucide-react';
import {
  ADMIN_COLLECTIONS,
  adminAjouter,
  adminBloquerCompte,
  type AdminCollectionName,
  adminDebloquerCompte,
  adminListCollection,
  adminModifier,
  adminPublierAutomatiqueTrimestre,
  adminRemplacerPanneauManuel,
  adminSupprimer,
} from '../lib/adminBossService.ts';
import { isFirebaseAdminSignedIn, waitForFirebaseAuthReady } from '../lib/firebase.ts';

interface FieldRow {
  key: string;
  value: string;
  type: 'string' | 'number' | 'boolean';
}

function serializeValue(val: unknown): FieldRow['value'] {
  if (val === null || val === undefined) return '';
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (typeof val === 'number') return String(val);
  if (typeof val === 'string') return val;
  if (
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

function inferType(val: unknown): FieldRow['type'] {
  if (typeof val === 'boolean') return 'boolean';
  if (typeof val === 'number') return 'number';
  return 'string';
}

function parseFieldRows(rows: FieldRow[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const row of rows) {
    const k = row.key.trim();
    if (!k) continue;
    // Ne pas écraser les métadonnées Timestamp brutes déjà sérialisées en ISO si non modifiables
    if (k === 'date_creation' || k === 'date_modif' || k === 'date' || k === 'date_inscription' || k === 'date_ajout') {
      continue;
    }
    if (row.type === 'number') {
      const n = Number(row.value);
      out[k] = Number.isFinite(n) ? n : 0;
    } else if (row.type === 'boolean') {
      out[k] = row.value === 'true';
    } else {
      out[k] = row.value;
    }
  }
  return out;
}

function getDisplayTitle(col: AdminCollectionName, id: string, data: Record<string, unknown>): string {
  return String(
    data.titre || data.title || data.nom || data.auteurNom || data.email || data.texte || id
  ).slice(0, 70);
}

function getDisplaySub(col: AdminCollectionName, data: Record<string, unknown>): string {
  if (col === 'livres') {
    return `${String(data.auteur || 'Auteur')} • ${Number(data.vues_total) || 0} vues • $${Number(data.prixUSD) || 0} / ${Number(data.prixCDF) || 0} FC`;
  }
  if (col === 'auteurs') {
    return `${String(data.email || '')} • ${String(data.pays || '')} • ${String(data.statut || 'actif')}`;
  }
  if (col === 'communaute_groupes') {
    return `${String(data.theme || '')} • ${Number(data.membres) || 0} membres`;
  }
  if (col === 'communaute_publications' || col === 'communaute_commentaires') {
    return String(data.texte || '').slice(0, 100);
  }
  if (col === 'marche_services') {
    return `${String(data.categorie || 'Service')} • ${String(data.description || '').slice(0, 80)}`;
  }
  if (col === 'publications_ville') {
    return `${String(data.ville || '')} • ${String(data.statut || 'en_attente_paiement')} • ${data.visible ? 'Visible' : 'Bloquée'}`;
  }
  if (col === 'paiements_recus') {
    return `Réf : ${String(data.reference || '')} • ${String(data.montant || '')} • ${String(data.statut || '')}`;
  }
  if (col === 'livres_vues_stats') {
    return `Livre : ${String(data.livreId || '')} • ${String(data.trimestre || '')} • ${Number(data.nombre_vues) || 0} vues`;
  }
  if (col === 'assistant_messages') {
    return String(data.message || '').slice(0, 100);
  }
  if (col === 'conditions') {
    return `v${String(data.version || '2026-12')} • ${String(data.contenu || '').slice(0, 80)}`;
  }
  if (col === 'langues') {
    return `${String(data.code || '').toUpperCase()} • Portée : ${String(data.portee || 'les_deux')}`;
  }
  if (col === 'utilisateurs') {
    return `${String(data.email || '')} • Statut : ${String(data.statut || 'actif')}${
      data.raison_blocage ? ` (${String(data.raison_blocage)})` : ''
    }`;
  }
  return `${String(data.auteur || data.badge || '')} • Actif : ${data.actif === false ? 'Non' : 'Oui'}`;
}

export const AdminBossPowerPanel: React.FC = () => {
  const [activeCol, setActiveCol] = useState<AdminCollectionName>('livres');
  const [items, setItems] = useState<Array<{ id: string; data: Record<string, unknown> }>>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [canWrite, setCanWrite] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);

  // Éditeur champ par champ (Ajouter / Modifier)
  const [editorMode, setEditorMode] = useState<'none' | 'add' | 'edit'>('none');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fieldRows, setFieldRows] = useState<FieldRow[]>([]);
  const [newFieldKey, setNewFieldKey] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [blockTargetId, setBlockTargetId] = useState<string | null>(null);
  const [blockReason, setBlockReason] = useState('');

  const loadList = useCallback(async (col: AdminCollectionName) => {
    setLoading(true);
    try {
      const user = await waitForFirebaseAuthReady();
      setCanWrite(isFirebaseAdminSignedIn(user));
      const rows = await adminListCollection(col, 50);
      setItems(rows);
    } catch {
      setItems([]);
      setFeedback({ text: `Lecture impossible pour "${col}".`, ok: false });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setEditorMode('none');
    setEditingId(null);
    setConfirmDeleteId(null);
    setBlockTargetId(null);
    void loadList(activeCol);
  }, [activeCol, loadList]);

  const openAdd = () => {
    const cfg = ADMIN_COLLECTIONS.find((c) => c.id === activeCol)!;
    const rows: FieldRow[] = Object.entries(cfg.defaultFields).map(([key, value]) => ({
      key,
      value: serializeValue(value),
      type: inferType(value),
    }));
    setFieldRows(rows);
    setEditingId(null);
    setEditorMode('add');
    setFeedback(null);
  };

  const openEdit = (id: string, data: Record<string, unknown>) => {
    const rows: FieldRow[] = Object.entries(data).map(([key, value]) => ({
      key,
      value: serializeValue(value),
      type: inferType(value),
    }));
    setFieldRows(rows);
    setEditingId(id);
    setEditorMode('edit');
    setFeedback(null);
  };

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const payload = parseFieldRows(fieldRows);
      if (editorMode === 'add') {
        await adminAjouter(activeCol, payload);
        setFeedback({ text: `Élément ajouté dans ${activeCol}.`, ok: true });
      } else if (editorMode === 'edit' && editingId) {
        await adminModifier(activeCol, editingId, payload);
        setFeedback({ text: `Fiche ${editingId} modifiée.`, ok: true });
      }
      setEditorMode('none');
      setEditingId(null);
      await loadList(activeCol);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors de l’enregistrement.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(true);
    setConfirmDeleteId(null);
    setFeedback(null);
    try {
      await adminSupprimer(activeCol, id);
      setFeedback({ text: `Fiche ${id} supprimée.`, ok: true });
      await loadList(activeCol);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors de la suppression.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleBlockUser = async (userId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await adminBloquerCompte(userId, blockReason);
      setBlockTargetId(null);
      setBlockReason('');
      setFeedback({ text: `Compte ${userId} bloqué.`, ok: true });
      await loadList(activeCol);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors du blocage.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleUnblockUser = async (userId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await adminDebloquerCompte(userId);
      setFeedback({ text: `Compte ${userId} débloqué.`, ok: true });
      await loadList(activeCol);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors du déblocage.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReplaceBillboard = async (livreId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await adminRemplacerPanneauManuel(livreId);
      setFeedback({
        text: `Panneau + NAYOpro TV remplacés manuellement par « ${res.titre} » jusqu’au ${res.dateFin.toLocaleDateString('fr-FR')}. Le système automatique reprendra au trimestre suivant.`,
        ok: true,
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur remplacement Panneau + TV.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAutoPublishWinner = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await adminPublierAutomatiqueTrimestre();
      setFeedback({
        text: `Publication automatique effectuée en ${res.latenceMs} ms : « ${res.titre} » (${res.vues} vues) affiché sur Panneau + NAYOpro TV jusqu’au ${res.dateFin.toLocaleDateString('fr-FR')}.`,
        ok: true,
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur publication automatique.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddCustomField = () => {
    const key = newFieldKey.trim();
    if (!key) return;
    if (fieldRows.some((r) => r.key === key)) return;
    setFieldRows((prev) => [...prev, { key, value: '', type: 'string' }]);
    setNewFieldKey('');
  };

  return (
    <div className="bg-slate-900/90 border border-[#FFC107]/30 rounded-3xl p-6 md:p-8 shadow-2xl space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-[#FFC107]/20 text-[#FFC107] rounded-xl border border-[#FFC107]/40">
            <Crown className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-black text-white">
              Admin Boss — Plein Pouvoir (Modifier / Ajouter / Supprimer)
            </h3>
            <p className="text-xs text-slate-400">
              Édition champ par champ de chaque fiche, blocage/déblocage de compte et remplacement manuel du Panneau + TV.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            id="btn-admin-publier-automatique"
            type="button"
            disabled={busy || !canWrite}
            onClick={() => void handleAutoPublishWinner()}
            className="px-3.5 py-2 rounded-xl bg-[#FFC107] hover:bg-amber-400 text-[#071A3E] text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Tv className="w-3.5 h-3.5" />
            Publier Auto (7j)
          </button>
          <button
            id="btn-actualiser-admin"
            type="button"
            disabled={loading || busy}
            onClick={() => void loadList(activeCol)}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 border border-slate-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualiser
          </button>
          <button
            id="btn-admin-ajouter"
            type="button"
            disabled={busy || !canWrite}
            onClick={openAdd}
            className="px-4 py-2 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            Ajouter
          </button>
        </div>
      </div>

      {!canWrite && (
        <div className="rounded-xl bg-amber-950/40 border border-amber-500/30 px-4 py-2.5 text-xs text-amber-200 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          Connecte le compte Admin Firebase pour activer les modifications Plein Pouvoir.
        </div>
      )}

      {/* Onglets de collections (les 15 sites obligatoires) */}
      <div className="flex flex-wrap gap-2">
        {ADMIN_COLLECTIONS.map((col) => {
          const active = activeCol === col.id;
          const shortcutId =
            col.id === 'livres'
              ? 'btn-admin-voir-livres'
              : col.id === 'communaute_publications'
              ? 'btn-admin-voir-communaute'
              : col.id === 'paiements_recus'
              ? 'btn-admin-voir-paiements'
              : undefined;
          return (
            <button
              key={col.id}
              id={shortcutId}
              type="button"
              onClick={() => setActiveCol(col.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition border ${
                active
                  ? 'bg-[#FFC107] text-[#071A3E] border-[#FFC107]'
                  : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
              }`}
            >
              {col.label}
            </button>
          );
        })}
      </div>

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

      {/* Éditeur champ par champ */}
      {editorMode !== 'none' && (
        <form
          onSubmit={(e) => void handleSaveEditor(e)}
          className="bg-slate-950 border border-[#00C2A8]/40 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-black text-[#00C2A8]">
              {editorMode === 'add'
                ? `Ajouter dans « ${activeCol} »`
                : `Modifier la fiche « ${editingId} » champ par champ`}
            </h4>
            <button
              type="button"
              onClick={() => {
                setEditorMode('none');
                setEditingId(null);
              }}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
            {fieldRows.map((row, idx) => (
              <div key={`${row.key}-${idx}`} className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-black text-blue-300 uppercase tracking-wide truncate">
                    {row.key}
                  </label>
                  <select
                    value={row.type}
                    onChange={(e) => {
                      const nextType = e.target.value as FieldRow['type'];
                      setFieldRows((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, type: nextType } : item))
                      );
                    }}
                    className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[10px] text-slate-300"
                  >
                    <option value="string">texte</option>
                    <option value="number">nombre</option>
                    <option value="boolean">bool</option>
                  </select>
                </div>

                {row.type === 'boolean' ? (
                  <select
                    value={row.value}
                    onChange={(e) =>
                      setFieldRows((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item))
                      )
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="true">true (Oui)</option>
                    <option value="false">false (Non)</option>
                  </select>
                ) : (
                  <input
                    type={row.type === 'number' ? 'number' : 'text'}
                    value={row.value}
                    onChange={(e) =>
                      setFieldRows((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item))
                      )
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#00C2A8]"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
            <input
              type="text"
              placeholder="Ajouter un nouveau champ (ex: badge, ville...)"
              value={newFieldKey}
              onChange={(e) => setNewFieldKey(e.target.value)}
              className="flex-1 min-w-[200px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <button
              type="button"
              onClick={handleAddCustomField}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
            >
              + Champ
            </button>
            <button
              type="submit"
              disabled={busy}
              className="ml-auto px-5 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Enregistrer
            </button>
          </div>
        </form>
      )}

      {/* Liste des fiches avec 3 boutons : Modifier / Ajouter / Supprimer */}
      {loading ? (
        <div className="py-10 text-center text-xs text-slate-400">
          Chargement de « {activeCol} »…
        </div>
      ) : items.length === 0 ? (
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-400 space-y-3">
          <p>Aucune fiche dans « {activeCol} » pour le moment.</p>
          <button
            type="button"
            disabled={!canWrite}
            onClick={openAdd}
            className="px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] font-black text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" /> Ajouter la première fiche
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item, idx) => {
            const isBlocked = String(item.data.statut || '').toLowerCase() === 'bloque';
            const isFirst = idx === 0;
            return (
              <div
                key={item.id}
                className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-black text-white truncate">
                      {getDisplayTitle(activeCol, item.id, item.data)}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">{item.id}</span>
                    {Boolean(item.data.exemple) && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-[#FFC107] text-[10px] font-bold">
                        Exemple
                      </span>
                    )}
                    {activeCol === 'utilisateurs' && isBlocked && (
                      <span className="px-2 py-0.5 rounded bg-red-600/25 text-red-300 text-[10px] font-bold">
                        Bloqué
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-400 truncate">
                    {getDisplaySub(activeCol, item.data)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {activeCol === 'livres' && (
                    <button
                      id={isFirst ? 'btn-admin-remplacer-panneau' : undefined}
                      type="button"
                      disabled={busy || !canWrite}
                      onClick={() => void handleReplaceBillboard(item.id)}
                      className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-[#FFC107] border border-amber-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <Tv className="w-3.5 h-3.5" /> Panneau + TV
                    </button>
                  )}

                  {activeCol === 'utilisateurs' && !isBlocked && (
                    <button
                      id={isFirst ? 'btn-admin-bloquer' : undefined}
                      type="button"
                      disabled={busy || !canWrite}
                      onClick={() => {
                        setBlockTargetId(item.id);
                        setBlockReason('');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <Ban className="w-3.5 h-3.5" /> Bloquer
                    </button>
                  )}

                  {activeCol === 'utilisateurs' && isBlocked && (
                    <button
                      id={isFirst ? 'btn-admin-debloquer' : undefined}
                      type="button"
                      disabled={busy || !canWrite}
                      onClick={() => void handleUnblockUser(item.id)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <Unlock className="w-3.5 h-3.5" /> Débloquer
                    </button>
                  )}

                  <button
                    id={isFirst ? 'btn-admin-modifier' : undefined}
                    type="button"
                    disabled={busy || !canWrite}
                    onClick={() => openEdit(item.id, item.data)}
                    className="px-3 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Modifier
                  </button>

                  {confirmDeleteId === item.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleDelete(item.id)}
                        className="px-2.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-[11px] font-black"
                      >
                        Oui, supprimer
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-[11px] font-bold"
                      >
                        Non
                      </button>
                    </div>
                  ) : (
                    <button
                      id={isFirst ? 'btn-admin-supprimer' : undefined}
                      type="button"
                      disabled={busy || !canWrite}
                      onClick={() => setConfirmDeleteId(item.id)}
                      className="px-3 py-1.5 rounded-xl bg-red-600/15 hover:bg-red-600/25 text-red-400 border border-red-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Supprimer
                    </button>
                  )}
                </div>

                {blockTargetId === item.id && (
                  <div className="w-full md:w-auto flex items-center gap-2 pt-2 md:pt-0">
                    <input
                      type="text"
                      placeholder="Raison du blocage…"
                      value={blockReason}
                      onChange={(e) => setBlockReason(e.target.value)}
                      className="bg-slate-900 border border-red-500/40 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleBlockUser(item.id)}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-black"
                    >
                      Valider
                    </button>
                    <button
                      type="button"
                      onClick={() => setBlockTargetId(null)}
                      className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold"
                    >
                      Annuler
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AdminBossPowerPanel;
