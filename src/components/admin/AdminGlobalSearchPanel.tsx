import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Briefcase,
  FileSpreadsheet,
  FileText,
  MapPin,
  Phone,
  Search,
  ShoppingBag,
  User,
  X,
} from 'lucide-react';
import type { AdminGlobalSearchResult, AdminSearchEntityKind } from '../../lib/adminGlobalSearch.ts';
import type { AdminMenu } from './AdminShared.ts';

interface AdminGlobalSearchPanelProps {
  query: string;
  results: AdminGlobalSearchResult[];
  onClear: () => void;
  onSelectResult: (result: AdminGlobalSearchResult) => void;
  selectedDetail: AdminGlobalSearchResult | null;
  onCloseDetail: () => void;
  onOpenSectionForDetail: (result: AdminGlobalSearchResult) => void;
  onOpenMemberDossier?: (userId: string) => void;
}

const KIND_ORDER: Array<{ id: 'ALL' | AdminSearchEntityKind; label: string }> = [
  { id: 'ALL', label: 'Tout' },
  { id: 'membre', label: 'Membres' },
  { id: 'devis', label: 'Devis' },
  { id: 'facture', label: 'Factures' },
  { id: 'commande', label: 'Commandes' },
  { id: 'candidature', label: 'CV' },
  { id: 'demande', label: 'Demandes' },
  { id: 'autre', label: 'Autres' },
];

const MENU_LABELS: Partial<Record<AdminMenu, string>> = {
  members: 'Membres',
  quotes: 'Devis',
  invoices: 'Factures',
  'orders-market': 'Commandes Marché',
  'demandes-photo': 'Demandes',
  subscriptions: 'Abonnements / Paiements',
  ads: 'Panneau Publicitaire',
  machinery: 'Engins & Locations',
  security: 'Sécurité & Signalements',
  dashboard: 'Bureau',
};

function renderKindIcon(kind: AdminSearchEntityKind) {
  switch (kind) {
    case 'membre':
      return <User className="w-4 h-4 text-[#071A3E]" />;
    case 'devis':
      return <FileSpreadsheet className="w-4 h-4 text-blue-700" />;
    case 'facture':
      return <FileText className="w-4 h-4 text-emerald-700" />;
    case 'commande':
      return <ShoppingBag className="w-4 h-4 text-amber-700" />;
    case 'candidature':
      return <Briefcase className="w-4 h-4 text-purple-700" />;
    case 'demande':
      return <AlertTriangle className="w-4 h-4 text-orange-700" />;
    default:
      return <Search className="w-4 h-4 text-slate-600" />;
  }
}

export const AdminGlobalSearchPanel: React.FC<AdminGlobalSearchPanelProps> = ({
  query,
  results,
  onClear,
  onSelectResult,
  selectedDetail,
  onCloseDetail,
  onOpenSectionForDetail,
  onOpenMemberDossier,
}) => {
  const [kindFilter, setKindFilter] = useState<'ALL' | AdminSearchEntityKind>('ALL');

  const countsByKind = useMemo(() => {
    const map: Record<string, number> = { ALL: results.length };
    for (const r of results) {
      map[r.kind] = (map[r.kind] || 0) + 1;
    }
    return map;
  }, [results]);

  const visibleResults = useMemo(() => {
    if (kindFilter === 'ALL') return results;
    return results.filter((r) => r.kind === kindFilter);
  }, [results, kindFilter]);

  const trimmed = query.trim();

  return (
    <>
      {trimmed.length > 0 && (
        <section
          aria-label="Résultats de recherche Fouiller tout"
          className="bg-white rounded-2xl border-2 border-[#071A3E]/15 shadow-md overflow-hidden"
        >
          <div className="px-4 py-3 bg-[#071A3E] text-white flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Search className="w-4 h-4 text-[#00C2A8] shrink-0" />
              <p className="text-xs sm:text-sm font-extrabold truncate">
                Résultats « Fouiller tout » pour « {trimmed} »
              </p>
              <span className="px-2 py-0.5 rounded-md bg-[#00C2A8] text-[#071A3E] font-mono-num text-[11px] font-black shrink-0">
                {results.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setKindFilter('ALL');
                onClear();
              }}
              className="text-xs font-bold text-slate-200 hover:text-white inline-flex items-center gap-1"
            >
              <X className="w-3.5 h-3.5" />
              <span>Fermer</span>
            </button>
          </div>

          {results.length > 0 && (
            <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center gap-1.5">
              {KIND_ORDER.filter((k) => k.id === 'ALL' || (countsByKind[k.id] || 0) > 0).map((k) => {
                const active = kindFilter === k.id;
                const count = countsByKind[k.id] || 0;
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => setKindFilter(k.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-extrabold transition-colors border ${
                      active
                        ? 'bg-[#071A3E] text-white border-[#071A3E]'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-[#00C2A8]'
                    }`}
                  >
                    {k.label} ({count})
                  </button>
                );
              })}
            </div>
          )}

          {visibleResults.length === 0 ? (
            <div className="px-5 py-8 text-center space-y-2">
              <p className="text-sm font-extrabold text-[#071A3E]">
                Aucun résultat pour cette recherche
              </p>
              <p className="text-xs text-slate-500">
                Vérifiez l’orthographe, le numéro WhatsApp, le quartier ou essayez un préfixe (NAYO-CL, EX, VD, FO, EN, CV, DEV, FAC, DEM).
              </p>
              <button
                type="button"
                onClick={() => {
                  setKindFilter('ALL');
                  onClear();
                }}
                className="mt-2 px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-bold text-[#071A3E]"
              >
                Effacer la recherche
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[420px] overflow-y-auto">
              {visibleResults.map((item) => {
                const locationText = [item.quartier, item.commune]
                  .filter((v, idx, arr) => Boolean(v) && arr.indexOf(v) === idx)
                  .join(' · ');
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => onSelectResult(item)}
                    className="w-full text-left px-4 py-3 hover:bg-[#00C2A8]/8 transition-colors flex items-start justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <span className="mt-0.5 w-8 h-8 rounded-xl bg-slate-100 border border-slate-200 flex items-center justify-center shrink-0">
                        {renderKindIcon(item.kind)}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="text-[10px] font-black uppercase tracking-wide px-2 py-0.5 rounded bg-[#071A3E]/10 text-[#071A3E]">
                            {item.typeLabel}
                            {item.subTypeLabel ? ` · ${item.subTypeLabel}` : ''}
                          </span>
                          <span className="font-mono-num text-xs font-black text-[#00897B]">
                            {item.reference}
                          </span>
                          {item.status && (
                            <span className="text-[10px] font-bold text-slate-500">
                              · {item.status}
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-extrabold text-[#071A3E] truncate">
                          {item.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                          {locationText && (
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-slate-400 shrink-0" />
                              <span>{locationText}</span>
                            </span>
                          )}
                          {item.whatsapp && (
                            <span className="inline-flex items-center gap-1 font-mono-num">
                              <Phone className="w-3 h-3 text-slate-400 shrink-0" />
                              <span>{item.whatsapp}</span>
                            </span>
                          )}
                          {item.subtitle && (
                            <span className="truncate text-slate-500">{item.subtitle}</span>
                          )}
                        </div>
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] font-extrabold text-[#071A3E] inline-flex items-center gap-1 mt-1">
                      <span>Ouvrir</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-[#00C2A8]" />
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Fiche détaillée exacte pour les éléments hors Dossier Membre (Devis, Facture, Commande, CV, Demande, Autre) */}
      {selectedDetail && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain"
          role="dialog"
          aria-modal="true"
          aria-label={`Fiche ${selectedDetail.typeLabel} ${selectedDetail.reference}`}
        >
          <div className="bg-white rounded-3xl max-w-lg w-full border border-slate-200 shadow-2xl overflow-hidden my-auto max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[90vh] flex flex-col">
            <div className="bg-[#071A3E] text-white px-5 py-4 flex items-start justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="text-[11px] font-black uppercase tracking-wider text-[#00C2A8]">
                  {selectedDetail.typeLabel}
                  {selectedDetail.subTypeLabel ? ` · ${selectedDetail.subTypeLabel}` : ''}
                </p>
                <h3 className="font-display font-black text-base sm:text-lg truncate mt-0.5">
                  {selectedDetail.name}
                </h3>
                <p className="font-mono-num text-xs text-[#FFC107] font-bold mt-0.5">
                  Réf : {selectedDetail.reference}
                </p>
              </div>
              <button
                type="button"
                onClick={onCloseDetail}
                aria-label="Fermer la fiche"
                className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-2.5 flex-1 min-h-0 overflow-y-auto overscroll-contain">
              {selectedDetail.details.map((row, idx) => (
                <div
                  key={`${row.label}-${idx}`}
                  className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1 py-2 border-b border-slate-100 last:border-b-0"
                >
                  <span className="text-[11px] font-bold uppercase text-slate-500 shrink-0">
                    {row.label}
                  </span>
                  <span className="text-xs sm:text-sm font-bold text-[#071A3E] sm:text-right break-words">
                    {row.value}
                  </span>
                </div>
              ))}
            </div>

            <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2 shrink-0">
              {selectedDetail.userId && onOpenMemberDossier && (
                <button
                  type="button"
                  onClick={() => {
                    const uid = selectedDetail.userId!;
                    onCloseDetail();
                    onOpenMemberDossier(uid);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 hover:border-[#071A3E] text-xs font-extrabold text-[#071A3E]"
                >
                  Fiche membre liée
                </button>
              )}
              <button
                type="button"
                onClick={() => onOpenSectionForDetail(selectedDetail)}
                className="px-4 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
              >
                <span>Ouvrir dans {MENU_LABELS[selectedDetail.targetMenu] || 'Admin'}</span>
                <ArrowUpRight className="w-3.5 h-3.5 text-[#00C2A8]" />
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
