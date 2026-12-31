import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Store,
  XCircle,
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import type { CielOuvertOrderRecord, CielOuvertTableRecord } from '../../types.ts';

interface AdminCielOuvertPendingPaymentsPanelProps {
  onDecisionDone?: (message: string) => void;
}

type FilterMode = 'PENDING' | 'ALL';

type ConfirmState = {
  kind: 'TABLE' | 'ORDER';
  id: string;
  decision: 'VALIDER' | 'REFUSER';
} | null;

function formatShortDate(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('fr-FR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatCdf(value?: number): string {
  const num = Number(value) || 0;
  return `${Math.round(num).toLocaleString('fr-FR')} FC`;
}

function isPendingTable(table: CielOuvertTableRecord): boolean {
  return table.paymentStatus === 'EN ATTENTE' || table.status === 'EN ATTENTE';
}

function isPendingOrder(order: CielOuvertOrderRecord): boolean {
  return order.paymentStatus === 'EN ATTENTE';
}

function paymentStatusBadgeClass(status?: string): string {
  if (status === 'PAYÉ') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  if (status === 'REFUSÉ') return 'bg-rose-100 text-rose-800 border-rose-200';
  return 'bg-amber-100 text-amber-800 border-amber-200';
}

export const AdminCielOuvertPendingPaymentsPanel: React.FC<
  AdminCielOuvertPendingPaymentsPanelProps
> = ({ onDecisionDone }) => {
  const [tables, setTables] = useState<CielOuvertTableRecord[]>([]);
  const [orders, setOrders] = useState<CielOuvertOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<FilterMode>('PENDING');

  const [refDrafts, setRefDrafts] = useState<Record<string, string>>({});
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmState>(null);

  const loadState = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getCielOuvertState();
      const allTables = Array.isArray(res?.myTables) ? res.myTables : [];
      const allOrders = Array.isArray(res?.sellerOrders) ? res.sellerOrders : [];
      setTables(allTables);
      setOrders(allOrders);
      setRefDrafts((prev) => {
        const next = { ...prev };
        for (const t of allTables) {
          const key = `table:${t.id}`;
          if (next[key] === undefined) next[key] = t.transactionRef || '';
        }
        for (const o of allOrders) {
          const key = `order:${o.id}`;
          if (next[key] === undefined) next[key] = o.transactionRef || '';
        }
        return next;
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de charger les réservations et commandes Ciel Ouvert.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadState();
  }, [loadState]);

  const pendingTablesCount = useMemo(
    () => tables.filter(isPendingTable).length,
    [tables]
  );
  const pendingOrdersCount = useMemo(
    () => orders.filter(isPendingOrder).length,
    [orders]
  );

  const visibleTables = useMemo(
    () => (filterMode === 'PENDING' ? tables.filter(isPendingTable) : tables),
    [tables, filterMode]
  );
  const visibleOrders = useMemo(
    () => (filterMode === 'PENDING' ? orders.filter(isPendingOrder) : orders),
    [orders, filterMode]
  );

  const submitTableDecision = useCallback(
    async (table: CielOuvertTableRecord, decision: 'VALIDER' | 'REFUSER') => {
      const key = `table:${table.id}`;
      const transactionRef = (refDrafts[key] ?? table.transactionRef ?? '').trim();
      const note = (noteDrafts[key] ?? '').trim();

      if (decision === 'VALIDER' && transactionRef.length < 4) {
        setError(
          `Référence Mobile Money valide (min. 4 caractères) requise pour valider la Table ${table.tableNumber}.`
        );
        setConfirmState(null);
        return;
      }

      setBusyKey(key);
      setError(null);
      setNotice(null);
      try {
        const res = await api.adminValidateCielOuvertTablePayment(table.id, {
          decision,
          transactionRef: transactionRef || undefined,
          note: note || undefined,
        });
        setTables((prev) =>
          prev.map((item) => (item.id === table.id ? res.table : item))
        );
        setConfirmState(null);
        const msg =
          decision === 'VALIDER'
            ? `Table ${table.tableNumber} (${table.sellerName}) validée manuellement [ADMIN_MANUAL].`
            : `Table ${table.tableNumber} (${table.sellerName}) refusée.`;
        setNotice(msg);
        onDecisionDone?.(msg);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : `Échec de la décision sur la Table ${table.tableNumber}.`
        );
        setConfirmState(null);
      } finally {
        setBusyKey(null);
      }
    },
    [refDrafts, noteDrafts, onDecisionDone]
  );

  const submitOrderDecision = useCallback(
    async (order: CielOuvertOrderRecord, decision: 'VALIDER' | 'REFUSER') => {
      const key = `order:${order.id}`;
      const transactionRef = (refDrafts[key] ?? order.transactionRef ?? '').trim();
      const note = (noteDrafts[key] ?? '').trim();

      if (decision === 'VALIDER' && transactionRef.length < 4) {
        setError(
          `Référence Mobile Money valide (min. 4 caractères) requise pour valider la commande ${order.orderNumber}.`
        );
        setConfirmState(null);
        return;
      }

      setBusyKey(key);
      setError(null);
      setNotice(null);
      try {
        const res = await api.adminValidateCielOuvertOrderPayment(order.id, {
          decision,
          transactionRef: transactionRef || undefined,
          note: note || undefined,
        });
        setOrders((prev) =>
          prev.map((item) => (item.id === order.id ? res.order : item))
        );
        setConfirmState(null);
        const msg =
          decision === 'VALIDER'
            ? `Commande ${order.orderNumber} (${order.buyerName}) validée manuellement [ADMIN_MANUAL].`
            : `Commande ${order.orderNumber} (${order.buyerName}) refusée.`;
        setNotice(msg);
        onDecisionDone?.(msg);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : `Échec de la décision sur la commande ${order.orderNumber}.`
        );
        setConfirmState(null);
      } finally {
        setBusyKey(null);
      }
    },
    [refDrafts, noteDrafts, onDecisionDone]
  );

  return (
    <section
      aria-label="Validation manuelle paiements Ciel Ouvert"
      className="bg-white rounded-3xl border-2 border-[#071A3E]/20 shadow-sm overflow-hidden"
    >
      <div className="bg-[#071A3E] text-white px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-[#FFC107]">
              <ShieldCheck className="w-3.5 h-3.5" />
              Boss uniquement · Traçabilité ADMIN_MANUAL
            </span>
          </div>
          <h3 className="font-display font-black text-base sm:text-lg">
            Validation manuelle Ciel Ouvert (Tables &amp; Commandes)
          </h3>
          <p className="text-xs text-slate-300">
            Contrôle global anti-doublon des références Mobile Money. Aucun stock ni statut actif n’est libéré avant votre validation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-xl bg-white/10 p-1 text-[11px] font-black">
            <button
              type="button"
              onClick={() => setFilterMode('PENDING')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                filterMode === 'PENDING'
                  ? 'bg-[#FFC107] text-[#071A3E]'
                  : 'text-white hover:bg-white/10'
              }`}
            >
              En attente ({pendingTablesCount + pendingOrdersCount})
            </button>
            <button
              type="button"
              onClick={() => setFilterMode('ALL')}
              className={`px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                filterMode === 'ALL'
                  ? 'bg-[#00C2A8] text-[#071A3E]'
                  : 'text-white hover:bg-white/10'
              }`}
            >
              Tout ({tables.length + orders.length})
            </button>
          </div>
          <button
            type="button"
            onClick={() => void loadState()}
            disabled={loading}
            className="px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-60 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-5">
        {error && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {notice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-bold text-emerald-800 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{notice}</span>
          </div>
        )}

        {/* 1. RÉSERVATIONS DE TABLES */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-display font-black text-sm text-[#071A3E] flex items-center gap-2">
              <Store className="w-4 h-4 text-[#009482]" />
              Réservations de tables ({visibleTables.length})
            </h4>
            <span className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-0.5 inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {pendingTablesCount} en attente
            </span>
          </div>

          {loading && tables.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-4 text-xs font-semibold text-slate-500">
              Chargement des réservations de tables…
            </div>
          ) : visibleTables.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-4 text-xs font-semibold text-slate-600">
              {filterMode === 'PENDING'
                ? 'Aucune réservation de table en attente de validation.'
                : 'Aucune réservation de table enregistrée.'}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-[#071A3E]">
                    <th className="py-2.5 px-3">Table / Vendeur</th>
                    <th className="py-2.5 px-3">Formule / Montant</th>
                    <th className="py-2.5 px-3">Statut</th>
                    <th className="py-2.5 px-3">Référence &amp; Note Boss</th>
                    <th className="py-2.5 px-3 text-right">Décision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleTables.map((t) => {
                    const key = `table:${t.id}`;
                    const pending = isPendingTable(t);
                    const isBusy = busyKey === key;
                    const confirmingValider =
                      confirmState?.kind === 'TABLE' &&
                      confirmState.id === t.id &&
                      confirmState.decision === 'VALIDER';
                    const confirmingRefuser =
                      confirmState?.kind === 'TABLE' &&
                      confirmState.id === t.id &&
                      confirmState.decision === 'REFUSER';
                    const effectivePayStatus = t.paymentStatus || (t.status === 'ACTIF' ? 'PAYÉ' : t.status);

                    return (
                      <tr key={t.id} className="align-top hover:bg-slate-50/70">
                        <td className="py-2.5 px-3">
                          <div className="font-black text-[#071A3E]">
                            Table {t.tableNumber} · {t.sellerName}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {t.sellerPhone || '—'} · {[t.province, t.commune].filter(Boolean).join(', ') || '—'}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono-num">
                            {formatShortDate(t.assignedAt)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-bold text-[#071A3E]">
                            {t.formulaLabel || t.formulaId}
                          </div>
                          <div className="font-mono-num font-black text-emerald-700">
                            {formatCdf(t.pricePaidCdf)}
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono-num">
                            {Number(t.pricePaidUsd || 0).toLocaleString('fr-FR')} $ · {t.operator || 'Opérateur non précisé'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap space-y-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-black ${paymentStatusBadgeClass(
                              effectivePayStatus
                            )}`}
                          >
                            {effectivePayStatus}
                          </span>
                          <div className="text-[10px] font-bold text-slate-500">
                            Table : {t.status}
                          </div>
                          {t.activationSource === 'ADMIN_MANUAL' && (
                            <span className="inline-block px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-[9px] font-black">
                              ADMIN_MANUAL
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 min-w-[210px] space-y-1.5">
                          {pending ? (
                            <>
                              <input
                                type="text"
                                value={refDrafts[key] ?? t.transactionRef ?? ''}
                                onChange={(e) =>
                                  setRefDrafts((prev) => ({
                                    ...prev,
                                    [key]: e.target.value,
                                  }))
                                }
                                placeholder="Référence Mobile Money *"
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-mono-num font-bold text-[#071A3E] focus:outline-none focus:border-[#00C2A8]"
                              />
                              <input
                                type="text"
                                value={noteDrafts[key] ?? ''}
                                onChange={(e) =>
                                  setNoteDrafts((prev) => ({
                                    ...prev,
                                    [key]: e.target.value,
                                  }))
                                }
                                placeholder="Note / motif (optionnel)"
                                className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] text-slate-700 focus:outline-none focus:border-[#00C2A8]"
                              />
                            </>
                          ) : (
                            <div className="text-[11px] text-slate-700 space-y-0.5">
                              <div className="font-mono-num font-bold">
                                Réf : {t.transactionRef || '—'}
                              </div>
                              {t.validatedAt && (
                                <div className="text-[10px] text-slate-500">
                                  {t.validatedBy || 'Boss'} · {formatShortDate(t.validatedAt)}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {pending ? (
                            confirmingValider ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void submitTableDecision(t, 'VALIDER')}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-black cursor-pointer"
                                >
                                  {isBusy ? 'Validation…' : 'Confirmer'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmState(null)}
                                  className="px-2 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-[11px] font-bold cursor-pointer"
                                >
                                  Annuler
                                </button>
                              </div>
                            ) : confirmingRefuser ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void submitTableDecision(t, 'REFUSER')}
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-black cursor-pointer"
                                >
                                  {isBusy ? 'Refus…' : 'Confirmer refus'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmState(null)}
                                  className="px-2 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-[11px] font-bold cursor-pointer"
                                >
                                  Annuler
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setConfirmState({ kind: 'TABLE', id: t.id, decision: 'VALIDER' })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-[#00C2A8] hover:bg-emerald-400 disabled:opacity-50 text-[#071A3E] text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Valider
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setConfirmState({ kind: 'TABLE', id: t.id, decision: 'REFUSER' })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Refuser
                                </button>
                              </div>
                            )
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-400">
                              Traitée
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* 2. COMMANDES CIEL OUVERT */}
        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-display font-black text-sm text-[#071A3E] flex items-center gap-2">
              <ShoppingBag className="w-4 h-4 text-[#009482]" />
              Commandes Ciel Ouvert ({visibleOrders.length})
            </h4>
            <span className="text-[11px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2 py-0.5 inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              {pendingOrdersCount} en attente
            </span>
          </div>

          {loading && orders.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-4 text-xs font-semibold text-slate-500">
              Chargement des commandes…
            </div>
          ) : visibleOrders.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-4 text-xs font-semibold text-slate-600">
              {filterMode === 'PENDING'
                ? 'Aucune commande Ciel Ouvert en attente de validation.'
                : 'Aucune commande Ciel Ouvert enregistrée.'}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-[#071A3E]">
                    <th className="py-2.5 px-3">Commande / Acheteur</th>
                    <th className="py-2.5 px-3">Produit / Montant</th>
                    <th className="py-2.5 px-3">Statut</th>
                    <th className="py-2.5 px-3">Référence &amp; Note Boss</th>
                    <th className="py-2.5 px-3 text-right">Décision</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleOrders.map((o) => {
                    const key = `order:${o.id}`;
                    const pending = isPendingOrder(o);
                    const isBusy = busyKey === key;
                    const confirmingValider =
                      confirmState?.kind === 'ORDER' &&
                      confirmState.id === o.id &&
                      confirmState.decision === 'VALIDER';
                    const confirmingRefuser =
                      confirmState?.kind === 'ORDER' &&
                      confirmState.id === o.id &&
                      confirmState.decision === 'REFUSER';

                    return (
                      <tr key={o.id} className="align-top hover:bg-slate-50/70">
                        <td className="py-2.5 px-3">
                          <div className="font-black text-[#071A3E]">
                            {o.orderNumber} · {o.buyerName}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {o.buyerPhone || '—'} · Table {o.tableNumber} ({o.sellerName})
                          </div>
                          <div className="text-[10px] text-slate-500 font-mono-num">
                            {formatShortDate(o.createdAt)}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          <div className="font-bold text-[#071A3E]">
                            {o.productName} × {o.quantity}
                          </div>
                          <div className="font-mono-num font-black text-emerald-700">
                            {formatCdf(o.totalAmountCdf)}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {o.operator || 'Opérateur non précisé'}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap space-y-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md border text-[10px] font-black ${paymentStatusBadgeClass(
                              o.paymentStatus
                            )}`}
                          >
                            {o.paymentStatus}
                          </span>
                          {o.validationSource === 'ADMIN_MANUAL' && (
                            <div>
                              <span className="inline-block px-1.5 py-0.5 rounded bg-teal-100 text-teal-800 text-[9px] font-black">
                                ADMIN_MANUAL
                              </span>
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 min-w-[210px] space-y-1.5">
                          {pending ? (
                            <>
                              <input
                                type="text"
                                value={refDrafts[key] ?? o.transactionRef ?? ''}
                                onChange={(e) =>
                                  setRefDrafts((prev) => ({
                                    ...prev,
                                    [key]: e.target.value,
                                  }))
                                }
                                placeholder="Référence Mobile Money *"
                                className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-[11px] font-mono-num font-bold text-[#071A3E] focus:outline-none focus:border-[#00C2A8]"
                              />
                              <input
                                type="text"
                                value={noteDrafts[key] ?? ''}
                                onChange={(e) =>
                                  setNoteDrafts((prev) => ({
                                    ...prev,
                                    [key]: e.target.value,
                                  }))
                                }
                                placeholder="Note / motif (optionnel)"
                                className="w-full rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] text-slate-700 focus:outline-none focus:border-[#00C2A8]"
                              />
                            </>
                          ) : (
                            <div className="text-[11px] text-slate-700 space-y-0.5">
                              <div className="font-mono-num font-bold">
                                Réf : {o.transactionRef || '—'}
                              </div>
                              {o.validatedAt && (
                                <div className="text-[10px] text-slate-500">
                                  {o.validatedBy || 'Boss'} · {formatShortDate(o.validatedAt)}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap">
                          {pending ? (
                            confirmingValider ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void submitOrderDecision(o, 'VALIDER')}
                                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-black cursor-pointer"
                                >
                                  {isBusy ? 'Validation…' : 'Confirmer'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmState(null)}
                                  className="px-2 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-[11px] font-bold cursor-pointer"
                                >
                                  Annuler
                                </button>
                              </div>
                            ) : confirmingRefuser ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void submitOrderDecision(o, 'REFUSER')}
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-black cursor-pointer"
                                >
                                  {isBusy ? 'Refus…' : 'Confirmer refus'}
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => setConfirmState(null)}
                                  className="px-2 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-700 text-[11px] font-bold cursor-pointer"
                                >
                                  Annuler
                                </button>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setConfirmState({ kind: 'ORDER', id: o.id, decision: 'VALIDER' })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-[#00C2A8] hover:bg-emerald-400 disabled:opacity-50 text-[#071A3E] text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Valider
                                </button>
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    setConfirmState({ kind: 'ORDER', id: o.id, decision: 'REFUSER' })
                                  }
                                  className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  Refuser
                                </button>
                              </div>
                            )
                          ) : (
                            <span className="text-[11px] font-semibold text-slate-400">
                              Traitée
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
