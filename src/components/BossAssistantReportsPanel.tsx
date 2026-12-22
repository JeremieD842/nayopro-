import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldAlert,
  MessageSquare,
  Clock,
  CheckCircle2,
  XCircle,
  Unlock,
  RefreshCw,
  ShoppingBag,
  Scale,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import type { ChatRemarqueClient, ChatSignalement, CommerceDispute, CommerceOrder, CommerceProduct } from '../types.ts';

export const BossAssistantReportsPanel: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [summary, setSummary] = useState<{
    scheduledHour: string;
    generatedAt: string;
    totalConversationsToday: number;
    totalConversationsAll: number;
    signalementsToday: number;
    handoffCount: number;
    misunderstoodCount: number;
    topQuestions: Array<{ question: string; count: number }>;
    advantages: string[];
    disadvantages: string[];
    remarksToFix: Array<{ id: string; question: string; userName: string; createdAt: string }>;
  } | null>(null);
  const [remarks, setRemarks] = useState<ChatRemarqueClient[]>([]);
  const [signalements, setSignalements] = useState<ChatSignalement[]>([]);
  const [blocked, setBlocked] = useState<
    Array<{ key: string; strikes: number; blocked: boolean; blockedAt?: string; reason?: string; userName?: string; userEmail?: string }>
  >([]);

  const [products, setProducts] = useState<CommerceProduct[]>([]);
  const [orders, setOrders] = useState<CommerceOrder[]>([]);
  const [disputes, setDisputes] = useState<CommerceDispute[]>([]);
  const [kycList, setKycList] = useState<
    Array<{
      userId: string;
      userName: string;
      userEmail: string;
      roleCategory: string;
      country: string;
      city: string;
      address: string;
      status: 'EN_COURS' | 'VALIDE' | 'REFUSE';
      submittedAt: string;
    }>
  >([]);
  const [commissionTotal, setCommissionTotal] = useState(0);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [chatRes, comRes] = await Promise.all([
        api.adminGetChatReports(),
        api.adminCommerceOverview(),
      ]);
      setSummary(chatRes.summary21h);
      setRemarks(chatRes.remarquesClients || []);
      setSignalements(chatRes.signalements || []);
      setBlocked(chatRes.blockedIdentities || []);
      setProducts(comRes.products || []);
      setOrders(comRes.orders || []);
      setDisputes(comRes.disputes || []);
      setKycList(comRes.kycList || []);
      setCommissionTotal(comRes.nayoCommissionTotalUsd || 0);
    } catch (err: unknown) {
      setError((err as Error)?.message || 'Erreur chargement rapports Boss.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(''), 4000);
  };

  return (
    <div className="space-y-6">
      <div
        className="rounded-3xl p-5 text-white flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        style={{ background: 'linear-gradient(135deg, #0A8CA6 0%, #1A1A1A 100%)' }}
      >
        <div>
          <h2 className="text-xl font-black tracking-tight">ASSISTANT & SIGNALEMENTS — Résumé 21h (Boss)</h2>
          <p className="text-xs text-cyan-50/90 mt-0.5">
            Remarques clients, tentatives suspectes (3 coups), modération Commerce Mondial & litiges 72h.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold cursor-pointer self-start"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Actualiser
        </button>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold">
          {notice}
        </div>
      )}
      {error && (
        <div className="px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs font-bold">
          {error}
        </div>
      )}

      {/* RÉSUMÉ 21H */}
      {summary && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2">
            <div className="flex items-center gap-2 text-[#0A8CA6] font-black text-sm">
              <Clock className="w-4 h-4" />
              Synthèse du jour ({summary.scheduledHour})
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="p-2.5 rounded-xl bg-slate-50">
                <div className="text-slate-500">Discussions aujourd&apos;hui</div>
                <div className="text-xl font-black text-[#1A1A1A]">{summary.totalConversationsToday}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50">
                <div className="text-slate-500">Total archivé</div>
                <div className="text-xl font-black text-[#1A1A1A]">{summary.totalConversationsAll}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-red-50">
                <div className="text-red-700">Signalements</div>
                <div className="text-xl font-black text-red-700">{summary.signalementsToday}</div>
              </div>
              <div className="p-2.5 rounded-xl bg-amber-50">
                <div className="text-amber-800">Vers WhatsApp</div>
                <div className="text-xl font-black text-amber-800">{summary.handoffCount}</div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2">
            <div className="font-black text-sm text-emerald-700">Avantages constatés</div>
            <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
              {summary.advantages.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
            <div className="font-black text-sm text-amber-700 pt-2">Points à améliorer</div>
            <ul className="space-y-1 text-xs text-slate-700 list-disc pl-4">
              {summary.disadvantages.map((d, i) => (
                <li key={i}>{d}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2">
            <div className="font-black text-sm text-[#1A1A1A]">Questions les plus posées</div>
            {summary.topQuestions.length === 0 ? (
              <p className="text-xs text-slate-500">Aucune question enregistrée aujourd&apos;hui.</p>
            ) : (
              <div className="space-y-1.5">
                {summary.topQuestions.map((q, i) => (
                  <div key={i} className="flex items-center justify-between gap-2 text-xs bg-slate-50 px-2.5 py-1.5 rounded-lg">
                    <span className="truncate text-slate-800">{q.question}</span>
                    <span className="font-black text-[#0A8CA6] shrink-0">×{q.count}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SIGNALEMENTS & BLOQUÉS */}
      <div className="rounded-2xl bg-white border border-red-200 p-4 space-y-3">
        <div className="flex items-center gap-2 font-black text-sm text-red-700">
          <ShieldAlert className="w-4 h-4" />
          Gardien Anti-Arnaque — Signalements ({signalements.length}) & Comptes bloqués ({blocked.filter((b) => b.blocked).length})
        </div>

        {blocked.length > 0 && (
          <div className="space-y-2">
            {blocked.map((b) => (
              <div key={b.key} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-red-50 border border-red-200 text-xs">
                <div>
                  <strong>{b.userName || 'Visiteur'}</strong> ({b.userEmail || b.key}) — Coup {b.strikes}/3 —{' '}
                  <span className="font-black">{b.blocked ? 'BLOQUÉ' : 'AVERTI'}</span>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    await api.adminUnblockChatIdentity(b.key);
                    showToast('Compte / visiteur débloqué.');
                    await loadAll();
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 font-bold text-slate-800 cursor-pointer"
                >
                  <Unlock className="w-3 h-3" /> Débloquer
                </button>
              </div>
            ))}
          </div>
        )}

        {signalements.length === 0 ? (
          <p className="text-xs text-slate-500">Aucun signalement suspect enregistré.</p>
        ) : (
          <div className="max-h-56 overflow-y-auto space-y-1.5">
            {signalements.slice(0, 30).map((s) => (
              <div key={s.id} className="text-xs p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="flex justify-between font-bold">
                  <span>{s.userName} ({s.userEmail})</span>
                  <span className="text-red-700">Coup {s.strikeCount}/3 • {s.action}</span>
                </div>
                <div className="text-slate-700 mt-0.5">{s.question}</div>
                <div className="text-[10px] text-slate-400">{s.ip} • {s.country} • {new Date(s.createdAt).toLocaleString('fr-FR')}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* REMARQUES CLIENTS */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
        <div className="flex items-center gap-2 font-black text-sm text-[#1A1A1A]">
          <MessageSquare className="w-4 h-4 text-[#0A8CA6]" />
          Remarques Clients (historique complet : {remarks.length})
        </div>
        {remarks.length === 0 ? (
          <p className="text-xs text-slate-500">Aucune conversation enregistrée pour le moment.</p>
        ) : (
          <div className="max-h-64 overflow-y-auto space-y-2">
            {remarks.slice(0, 50).map((r) => (
              <div key={r.id} className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-0.5">
                <div className="flex items-center justify-between gap-2">
                  <strong>{r.userName}</strong>
                  <span className="px-2 py-0.5 rounded bg-cyan-100 text-cyan-900 font-bold text-[10px]">{r.category}</span>
                </div>
                <div className="text-[#1A1A1A]">Client : {r.question}</div>
                <div className="text-slate-600">Assistant : {r.reply}</div>
                <div className="text-[10px] text-slate-400">{new Date(r.createdAt).toLocaleString('fr-FR')} • {r.country}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* MODÉRATION COMMERCE MONDIAL + LITIGES 72H + COMMISSION 20% */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-black text-sm text-[#1A1A1A]">
              <ShoppingBag className="w-4 h-4 text-[#0A8CA6]" />
              Produits Commerce Mondial ({products.length})
            </div>
            <span className="text-xs font-black px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-900">
              Commissions 20% : {commissionTotal.toFixed(2)} $
            </span>
          </div>
          {products.length === 0 ? (
            <p className="text-xs text-slate-500">Aucun produit soumis.</p>
          ) : (
            <div className="max-h-60 overflow-y-auto space-y-2">
              {products.map((p) => (
                <div key={p.id} className="p-2.5 rounded-xl border border-slate-200 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-bold truncate">{p.name} ({p.priceUsd} $)</div>
                    <div className="text-slate-500">{p.sellerName} • {p.country} • <strong>{p.status}</strong></div>
                  </div>
                  <div className="flex gap-1 shrink-0">
                    {p.status !== 'ONLINE' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminCommerceSetProductStatus(p.id, 'ONLINE');
                          showToast('Produit mis en ligne.');
                          await loadAll();
                        }}
                        className="p-1.5 rounded-lg bg-emerald-600 text-white cursor-pointer"
                        title="Valider et mettre en ligne"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    {p.status !== 'REJECTED' && (
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminCommerceSetProductStatus(p.id, 'REJECTED');
                          showToast('Produit refusé.');
                          await loadAll();
                        }}
                        className="p-1.5 rounded-lg bg-red-600 text-white cursor-pointer"
                        title="Refuser"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
          <div className="flex items-center gap-2 font-black text-sm text-[#1A1A1A]">
            <Scale className="w-4 h-4 text-red-600" />
            Litiges Escrow 72h ({disputes.length}) • Commandes ({orders.length})
          </div>
          {disputes.length === 0 ? (
            <p className="text-xs text-slate-500">Aucun litige en cours.</p>
          ) : (
            <div className="max-h-60 overflow-y-auto space-y-2">
              {disputes.map((d) => (
                <div key={d.id} className="p-2.5 rounded-xl bg-red-50/60 border border-red-200 text-xs space-y-1.5">
                  <div className="flex justify-between font-bold">
                    <span>{d.orderNumber} — {d.reason}</span>
                    <span>{d.status}</span>
                  </div>
                  <div className="text-slate-700">Client : {d.buyerName} vs Vendeur : {d.sellerName}</div>
                  <div className="text-slate-600">{d.explanation}</div>
                  {d.status === 'OPEN' && (
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminCommerceResolveDispute(d.id, { decision: 'REFUND_BUYER' });
                          showToast('Client remboursé (100%). +1 litige perdu pour le vendeur.');
                          await loadAll();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                      >
                        Rembourser 100% client
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.adminCommerceResolveDispute(d.id, { decision: 'RELEASE_SELLER' });
                          showToast('Fonds libérés au vendeur (80%/20%).');
                          await loadAll();
                        }}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold cursor-pointer"
                      >
                        Libérer au vendeur
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* VÉRIFICATIONS KYC (BADGE BLEU VENDEUR / FOURNISSEUR / ENTREPRISE / EXPERT) */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3">
        <div className="flex items-center gap-2 font-black text-sm text-[#0A8CA6]">
          <CheckCircle2 className="w-4 h-4" />
          Dossiers KYC Identité — Badge Bleu ({kycList.length})
        </div>
        {kycList.length === 0 ? (
          <p className="text-xs text-slate-500">Aucun dossier KYC en attente.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {kycList.map((k) => (
              <div key={k.userId} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold truncate">{k.userName} ({k.roleCategory})</div>
                  <div className="text-slate-500 truncate">{k.userEmail} • {k.country} / {k.city}</div>
                  <div className="text-slate-600 truncate">Adresse : {k.address} • <strong>{k.status}</strong></div>
                </div>
                <div className="flex gap-1 shrink-0">
                  {k.status !== 'VALIDE' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.adminCommerceKycDecision(k.userId, { decision: 'VALIDE' });
                        showToast('Compte vérifié (badge bleu accordé).');
                        await loadAll();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-[#0A8CA6] text-white font-bold cursor-pointer"
                    >
                      Valider
                    </button>
                  )}
                  {k.status !== 'REFUSE' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await api.adminCommerceKycDecision(k.userId, { decision: 'REFUSE' });
                        showToast('Dossier KYC refusé.');
                        await loadAll();
                      }}
                      className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold cursor-pointer"
                    >
                      Refuser
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
