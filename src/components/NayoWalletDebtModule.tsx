import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  DollarSign,
  Lock,
  Wallet,
  X,
} from 'lucide-react';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import { syncVendorDebtsLiveState, type VendorDebt } from '../lib/adminLiveBridge.ts';
import { validateMobileMoneyCapture } from '../lib/captureValidation.ts';
import { compressImageFile } from '../lib/v5Assets.ts';
import type { SubscriptionPlanId } from '../lib/subscriptionSystem.ts';
import type { UserAccount } from '../types.ts';
import { SubscriptionStatusWidget } from './SubscriptionStatusWidget.tsx';

export interface VendorDebtRecord {
  id: string;
  vendorId: string;
  vendorName: string;
  vendorPhone?: string;
  vendorMatricule?: string;
  orderNumber: string;
  saleAmountUsd: number;
  debtUsd: number;
  createdAt: string;
  hoursElapsed: number;
  status: 'IMPAYEE' | 'EN_VERIFICATION' | 'PAYEE' | 'BLOQUE_24H';
  reminderCount: number;
  blocked: boolean;
}

interface NayoWalletDebtModuleProps {
  currentUser: UserAccount | null;
  isAdmin?: boolean;
  onOpenSubscription?: (planId?: SubscriptionPlanId) => void;
}

function getCurrentLocalDateTimeInput(): string {
  const now = new Date();
  const offsetMs = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offsetMs).toISOString().slice(0, 16);
}

export const NayoWalletDebtModule: React.FC<NayoWalletDebtModuleProps> = ({
  currentUser,
  isAdmin = false,
  onOpenSubscription,
}) => {
  const loadNormalizedDebts = (): VendorDebtRecord[] => {
    const saved = localStorage.getItem('nayopro_vendor_debts');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return syncVendorDebtsLiveState(parsed as VendorDebt[]);
        }
      } catch {
        // fallback
      }
    }
    return syncVendorDebtsLiveState([
      {
        id: 'debt-1',
        vendorId: 'v-001',
        vendorName: 'Quincaillerie Centrale Kinshasa',
        vendorPhone: '+243 821 338 794',
        vendorMatricule: 'NAYO-VD-2025-014',
        orderNumber: 'NAYO-FAC-001',
        saleAmountUsd: 100,
        debtUsd: 20,
        createdAt: new Date(Date.now() - 7 * 3600000).toISOString(),
        hoursElapsed: 7,
        status: 'IMPAYEE',
        reminderCount: 1,
        blocked: false,
      },
    ]);
  };

  const [debts, setDebts] = useState<VendorDebtRecord[]>(loadNormalizedDebts);
  const [selectedDebt, setSelectedDebt] = useState<VendorDebtRecord | null>(null);
  const [proofImage, setProofImage] = useState('');
  const [proofReference, setProofReference] = useState('');
  const [proofPaymentDate, setProofPaymentDate] = useState(getCurrentLocalDateTimeInput);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [proofStatusMsg, setProofStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    const refreshDebts = () => setDebts(loadNormalizedDebts());
    window.addEventListener('nayopro_debts_updated', refreshDebts);
    const interval = window.setInterval(() => {
      setDebts((prev) => syncVendorDebtsLiveState(prev as VendorDebt[]));
    }, 60000);
    return () => {
      window.removeEventListener('nayopro_debts_updated', refreshDebts);
      window.clearInterval(interval);
    };
  }, [currentUser?.id]);

  const handleProofUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file, 800, 0.8);
      setProofImage(compressed);
      setProofStatusMsg(null);
    } catch {
      setProofStatusMsg({ type: 'err', text: 'Impossible de lire la capture de paiement.' });
    }
  };

  const handlePayDebtSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedDebt) return;
    setProofStatusMsg(null);

    setUploadingProof(true);
    window.setTimeout(() => {
      const check = validateMobileMoneyCapture({
        screenshotUrl: proofImage,
        transactionRef: proofReference,
        paymentDate: proofPaymentDate,
        amount: selectedDebt.debtUsd,
        expectedAmount: selectedDebt.debtUsd,
      });

      if (!check.valid) {
        setProofStatusMsg({
          type: 'err',
          text: check.reason || 'Capture refusée : preuve Mobile Money non authentique.',
        });
        setUploadingProof(false);
        return;
      }

      const normalizedRef = check.normalizedRef || proofReference.trim().toUpperCase();
      const updated = debts.map((d) =>
        d.id === selectedDebt.id ? { ...d, status: 'PAYEE' as const, blocked: false } : d
      );
      setDebts(updated);
      localStorage.setItem('nayopro_vendor_debts', JSON.stringify(updated));
      window.dispatchEvent(new CustomEvent('nayopro_debts_updated', { detail: updated }));

      try {
        const capturesRaw = localStorage.getItem('nayopro_payment_captures');
        const captures = capturesRaw ? JSON.parse(capturesRaw) : [];
        const newCap = {
          id: `pay-cap-debt-${Date.now()}`,
          submittedAt: new Date().toISOString(),
          payerName: currentUser?.name || selectedDebt.vendorName,
          payerPhone: currentUser?.phone || selectedDebt.vendorPhone || '+243 821 338 794',
          beneficiaryName: 'NAYO PRO Plateforme (Commission 20%)',
          beneficiaryPhone: BRAND_INFO.phoneDisplay,
          targetType: 'COMMISSION_20',
          targetRef: selectedDebt.orderNumber,
          amount: selectedDebt.debtUsd,
          currency: 'USD',
          operator: 'M-Pesa',
          transactionRef: normalizedRef,
          screenshotUrl: proofImage,
          status: 'VALIDE',
          verifiedAt: new Date().toISOString(),
        };
        captures.unshift(newCap);
        localStorage.setItem('nayopro_payment_captures', JSON.stringify(captures));
        window.dispatchEvent(new CustomEvent('nayopro_captures_updated', { detail: captures }));
      } catch {
        // ignore storage errors
      }

      setProofStatusMsg({
        type: 'ok',
        text: 'Vraie capture acceptée ! Dette de 20% réglée et boutique débloquée immédiatement.',
      });
      setUploadingProof(false);
      window.setTimeout(() => {
        setSelectedDebt(null);
        setProofImage('');
        setProofReference('');
        setProofPaymentDate(getCurrentLocalDateTimeInput());
        setProofStatusMsg(null);
      }, 1600);
    }, 500);
  };

  const myDebts = useMemo(() => {
    if (!currentUser) return [];
    const normalizedPhone = (currentUser.phone || '').replace(/\D/g, '');
    return debts.filter((d) => {
      if (isAdmin) return true;
      if (d.vendorId === currentUser.id) return true;
      if (currentUser.matricule && d.vendorMatricule === currentUser.matricule) return true;
      const debtPhone = (d.vendorPhone || '').replace(/\D/g, '');
      if (normalizedPhone && debtPhone && normalizedPhone === debtPhone) return true;
      return false;
    });
  }, [debts, currentUser, isAdmin]);

  const hasBlockedDebt = myDebts.some((d) => d.status !== 'PAYEE' && (d.blocked || d.hoursElapsed >= 24));
  const unpaidCount = myDebts.filter((d) => d.status !== 'PAYEE').length;

  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-6 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-900 dark:text-amber-200 text-xs font-black uppercase tracking-wider">
            <Wallet className="w-3.5 h-3.5 text-amber-600" />
            <span>Système Wallet NAYO PRO &amp; Dette 20%</span>
          </div>
          <h2 className="font-display font-black text-xl sm:text-2xl text-[#071A3E] dark:text-white mt-1">
            Gestion des Paiements &amp; Dettes Vendeurs
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
            Chaque facture NAYO PRO génère 20% de commission obligatoire. Rappel automatique dès 6h puis toutes les 3h ; blocage automatique strict à 24h.
          </p>
        </div>

        <div className="bg-slate-50 dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-right">
          <p className="text-[11px] font-bold text-slate-500">Numéro Wallet Officiel</p>
          <p className="font-mono-num font-black text-sm text-[#071A3E] dark:text-yellow-300">{BRAND_INFO.phoneDisplay}</p>
        </div>
      </div>

      {hasBlockedDebt && (
        <div className="rounded-2xl bg-red-600 text-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-md">
          <div className="flex items-start gap-3">
            <Lock className="w-6 h-6 shrink-0 mt-0.5" />
            <div>
              <p className="font-display font-black text-sm sm:text-base uppercase">
                BOUTIQUE BLOQUÉE AUTOMATIQUEMENT (DÉLAI 24H DÉPASSÉ)
              </p>
              <p className="text-xs text-red-100 mt-0.5">
                Réglez votre dette de 20% en envoyant votre capture Mobile Money ci-dessous pour réactiver votre compte immédiatement.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* STATUT ABONNEMENT & FACTURES DIRECTEMENT DANS LE WALLET */}
      {onOpenSubscription && (
        <SubscriptionStatusWidget
          currentUser={currentUser}
          showInvoices
          contextLabel="Wallet"
          onRenewSubscription={(planId) => onOpenSubscription(planId)}
        />
      )}

      {/* LISTE DES DETTES 20% */}
      <div className="space-y-4">
        <h3 className="font-display font-black text-sm sm:text-base text-[#071A3E] dark:text-white flex items-center gap-2">
          <DollarSign className="w-4 h-4 text-emerald-500" />
          <span>Dettes 20% en Cours ({unpaidCount})</span>
        </h3>

        {myDebts.length === 0 ? (
          <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/60 text-center text-xs text-slate-500 font-bold">
            Aucune dette active. Toutes vos ventes sont à jour !
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myDebts.map((debt) => {
              const isPaid = debt.status === 'PAYEE';
              const isBlocked24h = !isPaid && (debt.blocked || debt.hoursElapsed >= 24 || debt.status === 'BLOQUE_24H');
              const hoursLeft = Math.max(0, 24 - debt.hoursElapsed);
              const nextReminderIn = debt.hoursElapsed < 6 ? 6 - debt.hoursElapsed : 3 - ((debt.hoursElapsed - 6) % 3);

              return (
                <div
                  key={debt.id}
                  className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 transition-all ${
                    isPaid
                      ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800'
                      : isBlocked24h
                        ? 'bg-red-50 dark:bg-red-950/40 border-red-400 dark:border-red-700 shadow-sm'
                        : 'bg-white dark:bg-slate-800 border-amber-300 dark:border-amber-700 shadow-sm'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num font-extrabold text-xs text-slate-500">{debt.orderNumber}</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                          isPaid
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-200'
                            : isBlocked24h
                              ? 'bg-red-600 text-white'
                              : 'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-200'
                        }`}
                      >
                        {isPaid
                          ? 'Dette Réglée ✓'
                          : isBlocked24h
                            ? `BLOQUÉ 24H · ${debt.debtUsd} $`
                            : `Dette : ${debt.debtUsd} $ (20%)`}
                      </span>
                    </div>

                    <div>
                      <h4 className="font-display font-black text-base text-slate-900 dark:text-white">{debt.vendorName}</h4>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                        Vente totale : <strong className="font-mono-num">{debt.saleAmountUsd} $</strong> · Écoulé :{' '}
                        <strong className="font-mono-num">{debt.hoursElapsed}h / 24h</strong>
                      </p>
                    </div>

                    {!isPaid && (
                      <div
                        className={`p-3 rounded-xl border text-xs space-y-1 ${
                          isBlocked24h
                            ? 'bg-red-100 dark:bg-red-950/70 border-red-300 dark:border-red-700 text-red-950 dark:text-red-100'
                            : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-950 dark:text-amber-200'
                        }`}
                      >
                        <p className="font-black flex items-center gap-1.5">
                          {isBlocked24h ? (
                            <AlertTriangle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                          ) : (
                            <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          )}
                          <span>
                            {isBlocked24h
                              ? `Boutique bloquée · ${debt.reminderCount} rappel(s) envoyé(s)`
                              : debt.hoursElapsed >= 6
                                ? `Rappel NAYO PRO (${debt.reminderCount}e alerte · toutes les 3h)`
                                : `Premier rappel auto dans ${6 - debt.hoursElapsed}h (puis toutes les 3h)`}
                          </span>
                        </p>
                        <p>
                          {isBlocked24h
                            ? `Délai de 24h dépassé (${debt.hoursElapsed}h écoulées). Payez ${debt.debtUsd} $ maintenant pour débloquer votre boutique.`
                            : `Il vous reste ${hoursLeft}h avant blocage automatique à 24h. Prochain rappel dans ${nextReminderIn}h.`}
                        </p>
                      </div>
                    )}
                  </div>

                  {!isPaid && (
                    <button
                      type="button"
                      onClick={() => {
                        setProofStatusMsg(null);
                        setProofPaymentDate(getCurrentLocalDateTimeInput());
                        setSelectedDebt(debt);
                      }}
                      className={`w-full min-h-[42px] rounded-xl font-black text-xs flex items-center justify-center gap-2 shadow-sm ${
                        isBlocked24h
                          ? 'bg-red-600 hover:bg-red-700 text-white'
                          : 'bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E]'
                      }`}
                    >
                      <Wallet className="w-4 h-4" />
                      <span>
                        {isBlocked24h
                          ? `PAYER MA DETTE & DÉBLOQUER (${debt.debtUsd} $)`
                          : `PAYER MA DETTE (${debt.debtUsd} $)`}
                      </span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* MODAL PAIEMENT DETTE & PREUVE CAPTURE */}
      {selectedDebt && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 pt-safe pb-safe overscroll-contain">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 sm:p-7 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-black text-[#00C2A8] uppercase">Paiement 20% Obligatoire</p>
                <h3 className="font-display font-black text-lg text-[#071A3E] dark:text-white">
                  Régler la dette : {selectedDebt.debtUsd} $
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDebt(null)}
                aria-label="Fermer"
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs space-y-2">
              <p className="font-bold text-slate-900 dark:text-white">Instructions de paiement :</p>
              <ol className="list-decimal list-inside space-y-1 text-slate-600 dark:text-slate-300">
                <li>
                  Envoyez exactement <strong className="font-mono-num text-emerald-600">{selectedDebt.debtUsd} $</strong> sur le numéro officiel NAYO PRO :{' '}
                  <strong className="font-mono-num text-[#071A3E] dark:text-yellow-300">{BRAND_INFO.phoneDisplay}</strong> (M-Pesa / Airtel / Orange).
                </li>
                <li>Prenez une capture d’écran réelle de la transaction (date, heure, référence visible).</li>
                <li>Joignez la capture réelle ci-dessous (les fausses captures sont refusées).</li>
              </ol>
            </div>

            {proofStatusMsg && (
              <div
                className={`p-3.5 rounded-xl text-xs font-bold ${
                  proofStatusMsg.type === 'ok'
                    ? 'bg-emerald-50 border border-emerald-300 text-emerald-900'
                    : 'bg-red-50 border border-red-300 text-red-700'
                }`}
              >
                {proofStatusMsg.text}
              </div>
            )}

            <form onSubmit={handlePayDebtSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Référence Transaction Mobile Money *
                </label>
                <input
                  type="text"
                  required
                  value={proofReference}
                  onChange={(e) => setProofReference(e.target.value)}
                  placeholder="Ex. MP261215.1234.F5892"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm font-mono-num dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Date et heure sur la capture *
                </label>
                <input
                  type="datetime-local"
                  required
                  value={proofPaymentDate}
                  onChange={(e) => setProofPaymentDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm font-mono-num dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Capture d’écran du Paiement (Preuve réelle) *
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleProofUpload}
                  className="w-full text-xs text-slate-500 file:mr-4 file:py-2 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-black file:bg-[#071A3E] file:text-white hover:file:bg-[#0A2A5E]"
                />
                {proofImage && (
                  <div className="mt-2 relative w-24 h-24 rounded-xl overflow-hidden border border-slate-300">
                    <img src={proofImage} alt="Preuve" className="w-full h-full object-cover" />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={uploadingProof}
                className="w-full min-h-[46px] rounded-xl bg-[#00C2A8] text-[#071A3E] font-black text-sm hover:bg-emerald-400 shadow-md disabled:opacity-60"
              >
                {uploadingProof ? 'Vérification de la capture...' : 'Envoyer la Preuve & Effacer la Dette'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

