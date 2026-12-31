import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Lock,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';
import type { UserAccount } from '../types.ts';

export interface ClaimRecord {
  id: string;
  vendorId: string;
  vendorName: string;
  clientName: string;
  reason: string;
  severity: 'PETITE' | 'GROSSE';
  deadlineHours: number; // 72h or 168h (7 days)
  createdAt: string;
  hoursElapsed: number;
  status: 'OUVERTE' | 'RESOLUE' | 'BLOQUEE';
  verifiedCount: number;
}

interface NayoProtectionClaimsModuleProps {
  currentUser?: UserAccount | null;
  isAdmin?: boolean;
}

export const NayoProtectionClaimsModule: React.FC<NayoProtectionClaimsModuleProps> = ({
  currentUser,
  isAdmin = false,
}) => {
  const { lang, lightMode } = useLanguage();

  const [claims, setClaims] = useState<ClaimRecord[]>(() => {
    const saved = localStorage.getItem('nayopro_vendor_claims');
    if (saved) {
      try { return JSON.parse(saved); } catch { /* fallback */ }
    }
    return [
      {
        id: 'claim-1',
        vendorId: currentUser?.id || 'v-demo',
        vendorName: currentUser?.name || 'Boutique Exemple Kinshasa',
        clientName: 'Client Nayo',
        reason: 'Retard de livraison et article non conforme',
        severity: 'PETITE',
        deadlineHours: 72,
        createdAt: new Date(Date.now() - 20 * 3600000).toISOString(),
        hoursElapsed: 20,
        status: 'OUVERTE',
        verifiedCount: 1,
      },
    ];
  });

  const [showNewClaimModal, setShowNewClaimModal] = useState(false);
  const [newReason, setNewReason] = useState('');
  const [newSeverity, setNewSeverity] = useState<'PETITE' | 'GROSSE'>('PETITE');
  const [claimSuccessMsg, setClaimSuccessMsg] = useState<string | null>(null);

  const handleCreateClaim = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReason.trim()) return;

    const deadline = newSeverity === 'PETITE' ? 72 : 168; // 72h or 7 days
    const newClaim: ClaimRecord = {
      id: `claim-${Date.now()}`,
      vendorId: currentUser?.id || 'v-demo',
      vendorName: currentUser?.name || 'Boutique Cible',
      clientName: currentUser?.name || 'Client',
      reason: newReason.trim(),
      severity: newSeverity,
      deadlineHours: deadline,
      createdAt: new Date().toISOString(),
      hoursElapsed: 0,
      status: 'OUVERTE',
      verifiedCount: 1,
    };

    const updated = [newClaim, ...claims];
    setClaims(updated);
    localStorage.setItem('nayopro_vendor_claims', JSON.stringify(updated));
    window.dispatchEvent(new CustomEvent('nayopro_claims_updated', { detail: updated }));
    setNewReason('');
    setShowNewClaimModal(false);
    setClaimSuccessMsg(
      tx(
        lang,
        'Réclamation enregistrée ! Message automatique envoyé au vendeur : "Tu as une réclamation. Tu dois passer au Centre NAYO PRO pour régler."',
        'Réclamation enregistrée.',
        'Claim registered! Automatic message sent to vendor.',
        'Malalamishi yamesajiliwa!'
      )
    );
  };

  return (
    <div className="space-y-6">
      {/* BANNIÈRE PROTECTION & COMMISSION 20% */}
      <div className="rounded-3xl bg-gradient-to-r from-[#071A3E] via-[#0A2A5E] to-[#071A3E] text-white p-6 sm:p-8 shadow-xl border-2 border-[#00C2A8]/50 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-[#00C2A8] text-[#071A3E] flex items-center justify-center shrink-0 shadow">
              <ShieldCheck className="w-7 h-7" />
            </div>
            <div>
              <p className="text-xs font-black text-[#00C2A8] uppercase tracking-widest">Garantie & Protection NAYO PRO</p>
              <h2 className="font-display font-black text-xl sm:text-2xl">Commission 20% & Sécurité des Transactions</h2>
            </div>
          </div>
          <span className="px-4 py-2 rounded-2xl bg-[#FFC107] text-[#071A3E] font-black text-xs">
            100% Sécurisé RDC
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
          <div className="p-4 rounded-2xl bg-emerald-950/60 border border-emerald-500/50 space-y-1">
            <p className="font-black text-emerald-300 text-sm flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>PAYE PAR NAYO PRO = TU ES PROTÉGÉ</span>
            </p>
            <p className="text-xs text-emerald-100/90 leading-relaxed">
              Facture enregistrée dans NAYO PRO (20% pour la plateforme, 80% pour le vendeur). En cas de litige, NAYO PRO intervient et rembourse ou règle immédiatement.
            </p>
          </div>

          <div className="p-4 rounded-2xl bg-red-950/60 border border-red-500/50 space-y-1">
            <p className="font-black text-red-300 text-sm flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-red-400" />
              <span>PAYE DEHORS = C’EST TON RISQUE</span>
            </p>
            <p className="text-xs text-red-100/90 leading-relaxed">
              Si le client paye en dehors de NAYO PRO sans facture officielle, la plateforme ne peut en aucun cas intervenir en cas d’arnaque ou de problème.
            </p>
          </div>
        </div>
      </div>

      {/* SECTION RÉCLAMATIONS & BLOCAGE VENDEUR */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="font-display font-black text-lg text-[#071A3E] dark:text-white flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-red-600" />
              <span>Gestion des Réclamations & Passage au Centre ({claims.length})</span>
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
              Délai : 72h (petites réclamations) ou 7 jours (gros litiges). Absence au Centre = Blocage automatique de la boutique. 3 plaintes = Blocage définitif.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowNewClaimModal(true)}
            className="px-5 py-3 rounded-2xl bg-red-600 hover:bg-red-700 text-white text-xs font-black shadow-md shrink-0"
          >
            Déposer une Réclamation
          </button>
        </div>

        {claimSuccessMsg && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-emerald-900 dark:text-emerald-200 text-xs font-bold flex items-center justify-between gap-3">
            <span>{claimSuccessMsg}</span>
            <button
              type="button"
              onClick={() => setClaimSuccessMsg(null)}
              aria-label="Fermer"
              className="p-1 rounded-lg hover:bg-emerald-100 dark:hover:bg-emerald-900"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        <div className="space-y-3">
          {claims.map((claim) => (
            <div key={claim.id} className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/60 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                    claim.severity === 'GROSSE' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'
                  }`}>
                    {claim.severity} réclamation ({claim.deadlineHours}h)
                  </span>
                  <span className="font-mono-num text-xs font-bold text-slate-500">{claim.vendorName}</span>
                </div>
                <p className="text-sm font-bold text-slate-900 dark:text-white">{claim.reason}</p>
                <p className="text-xs text-red-600 dark:text-red-400 font-semibold">
                  Alerte envoyée : "Tu as une réclamation. Tu dois passer au Centre NAYO PRO pour régler." (Plainte n°{claim.verifiedCount}/3)
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="px-3 py-1.5 rounded-xl bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300 text-xs font-extrabold">
                  {claim.hoursElapsed >= claim.deadlineHours ? 'Boutique Bloquée (Délai dépassé)' : `En attente au Centre (${claim.deadlineHours - claim.hoursElapsed}h restantes)`}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* MODAL NOUVELLE RÉCLAMATION */}
      {showNewClaimModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 border border-slate-200 dark:border-slate-800 shadow-2xl space-y-4 my-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-black text-lg text-[#071A3E] dark:text-white">Nouvelle Réclamation NAYO PRO</h3>
              <button type="button" onClick={() => setShowNewClaimModal(false)} className="p-2 rounded-xl hover:bg-slate-100">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateClaim} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Gravité de la réclamation *</label>
                <select
                  value={newSeverity}
                  onChange={(e) => setNewSeverity(e.target.value as any)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm dark:bg-slate-800 dark:text-white"
                >
                  <option value="PETITE">Petite réclamation (Délai : 72 heures / 3 jours)</option>
                  <option value="GROSSE">Gros litige / Arnaque (Délai : 1 semaine / 7 jours)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">Description du problème *</label>
                <textarea
                  rows={3}
                  required
                  value={newReason}
                  onChange={(e) => setNewReason(e.target.value)}
                  placeholder="Décrivez précisément le problème rencontré avec le vendeur..."
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm dark:bg-slate-800 dark:text-white"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[46px] rounded-xl bg-red-600 text-white font-black text-sm hover:bg-red-700 shadow-md"
              >
                Soumettre la Réclamation & Alerter le Vendeur
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
