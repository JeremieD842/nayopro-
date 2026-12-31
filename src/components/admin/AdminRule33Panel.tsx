import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  History,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  ThumbsUp,
  Trophy,
  UserCheck,
  XCircle,
} from 'lucide-react';
import type {
  Rule33ActivationOverview,
  Rule33CleanupPreviewReport,
  Rule33MonthlyReport,
  Rule33PendingAccountItem,
  Rule33ProviderCategory,
} from '../../../shared/rule33Merit.ts';
import { getAuthToken, getOptionalBossFirebaseIdToken } from '../../lib/api.ts';

const CATEGORY_LABELS: Record<Rule33ProviderCategory, string> = {
  EXPERT: 'Experts',
  VENDEUR: 'Vendeurs',
  FOURNISSEUR: 'Fournisseurs',
  ENTREPRISE: 'Entreprises',
};

const ALL_CATEGORY_LABELS: Record<string, string> = {
  EXPERT: 'Expert',
  VENDEUR: 'Vendeur',
  FOURNISSEUR: 'Fournisseur',
  ENTREPRISE: 'Entreprise',
  CLIENT: 'Client',
};

const PAYMENT_BADGE_STYLE: Record<string, string> = {
  EXEMPT_ADMIN: 'bg-indigo-100 text-indigo-800',
  ACTIF: 'bg-emerald-100 text-emerald-800',
  AVERTISSEMENT: 'bg-amber-100 text-amber-800',
  RESTREINT: 'bg-orange-100 text-orange-800',
  DESACTIVE: 'bg-rose-100 text-rose-800',
};

const ACTIVATION_SOURCE_BADGE: Record<string, { label: string; cls: string }> = {
  AUTO_PAIEMENT: { label: 'AUTO · Paiement', cls: 'bg-emerald-100 text-emerald-800' },
  ADMIN_MANUAL: { label: 'MANUEL · Admin (paiement vérifié)', cls: 'bg-teal-100 text-teal-800' },
  MANUEL_BOSS: { label: 'MANUEL · Boss (gratuit)', cls: 'bg-indigo-100 text-indigo-800' },
  PASSAGE_EN_ATTENTE: { label: 'EN ATTENTE', cls: 'bg-amber-100 text-amber-800' },
  REFUSE_BOSS: { label: 'REFUSÉ · Boss', cls: 'bg-rose-100 text-rose-800' },
};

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

export const AdminRule33Panel: React.FC = () => {
  const [report, setReport] = useState<Rule33MonthlyReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeCat, setActiveCat] = useState<Rule33ProviderCategory>('EXPERT');

  const [overview, setOverview] = useState<Rule33ActivationOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);
  const [overviewError, setOverviewError] = useState<string | null>(null);
  const [overviewNotice, setOverviewNotice] = useState<string | null>(null);
  const [busyAccountId, setBusyAccountId] = useState<string | null>(null);
  const [auditChoices, setAuditChoices] = useState<
    Record<string, 'GARDER_BOSS_GRATUIT' | 'PASSER_EN_ATTENTE'>
  >({});
  const [auditConfirmed, setAuditConfirmed] = useState(false);
  const [auditApplying, setAuditApplying] = useState(false);

  const [cleanupPreview, setCleanupPreview] = useState<Rule33CleanupPreviewReport | null>(null);
  const [cleanupLoading, setCleanupLoading] = useState(false);
  const [cleanupApplying, setCleanupApplying] = useState(false);
  const [cleanupConfirmed, setCleanupConfirmed] = useState(false);
  const [cleanupError, setCleanupError] = useState<string | null>(null);
  const [cleanupNotice, setCleanupNotice] = useState<string | null>(null);

  const fetchReport = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = getAuthToken();
      const res = await fetch('/api/admin/rule33/ranking', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { ok?: boolean; report?: Rule33MonthlyReport };
      if (!data.report) throw new Error('Rapport Règle 33 absent.');
      setReport(data.report);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur chargement classement Règle 33.');
    } finally {
      setLoading(false);
    }
  }, []);

  const fetchActivationOverview = useCallback(async () => {
    setOverviewLoading(true);
    setOverviewError(null);
    try {
      const token = getAuthToken();
      const res = await fetch('/api/admin/rule33/activation-overview', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { ok?: boolean; overview?: Rule33ActivationOverview };
      if (!data.overview) throw new Error('Vue activation absente.');
      setOverview(data.overview);
      setAuditChoices((prev) => {
        const next = { ...prev };
        for (const item of data.overview!.activeWithoutRealPayment) {
          if (!next[item.id]) {
            next[item.id] = 'GARDER_BOSS_GRATUIT';
          }
        }
        return next;
      });
    } catch (err) {
      setOverviewError(
        err instanceof Error ? err.message : 'Erreur chargement des comptes EN ATTENTE.'
      );
    } finally {
      setOverviewLoading(false);
    }
  }, []);

  const handlePendingDecision = useCallback(
    async (item: Rule33PendingAccountItem, decision: 'ACTIVER_GRATUIT' | 'REFUSER') => {
      setBusyAccountId(item.id);
      setOverviewError(null);
      setOverviewNotice(null);
      try {
        const token = getAuthToken();
        const fbToken = await getOptionalBossFirebaseIdToken(false);
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers.Authorization = `Bearer ${token}`;
        if (fbToken) headers['X-Firebase-Id-Token'] = fbToken;
        const res = await fetch('/api/admin/rule33/accounts/decision', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            userId: item.userId,
            providerId: item.providerId,
            decision,
          }),
        });
        if (!res.ok) {
          const body = (await res.json().catch(() => null)) as { error?: string } | null;
          throw new Error(body?.error || `HTTP ${res.status}`);
        }
        const data = (await res.json()) as { overview?: Rule33ActivationOverview };
        if (data.overview) setOverview(data.overview);
        setOverviewNotice(
          decision === 'ACTIVER_GRATUIT'
            ? `${item.name} activé gratuitement par le Boss (visible sans badge vérifié ni panneau).`
            : `${item.name} refusé.`
        );
        await fetchReport();
      } catch (err) {
        setOverviewError(err instanceof Error ? err.message : 'Action impossible.');
      } finally {
        setBusyAccountId(null);
      }
    },
    [fetchReport]
  );

  const handleApplyUnpaidAudit = useCallback(async () => {
    if (!overview || overview.activeWithoutRealPayment.length === 0 || !auditConfirmed) return;
    setAuditApplying(true);
    setOverviewError(null);
    setOverviewNotice(null);
    try {
      const token = getAuthToken();
      const res = await fetch('/api/admin/rule33/unpaid-active/apply', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({
          confirmBossValidation: true,
          decisions: overview.activeWithoutRealPayment.map((item) => ({
            userId: item.userId,
            providerId: item.providerId,
            action: auditChoices[item.id] || 'GARDER_BOSS_GRATUIT',
          })),
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        keptFreeCount?: number;
        movedPendingCount?: number;
        overview?: Rule33ActivationOverview;
      };
      if (data.overview) setOverview(data.overview);
      setAuditConfirmed(false);
      setOverviewNotice(
        `Décision appliquée : ${data.keptFreeCount || 0} gardé(s) activé(s) gratuitement par le Boss (sans badge), ${data.movedPendingCount || 0} passé(s) EN ATTENTE.`
      );
      await fetchReport();
    } catch (err) {
      setOverviewError(err instanceof Error ? err.message : 'Erreur application audit.');
    } finally {
      setAuditApplying(false);
    }
  }, [overview, auditChoices, auditConfirmed, fetchReport]);

  const fetchCleanupPreview = useCallback(async () => {
    setCleanupLoading(true);
    setCleanupError(null);
    setCleanupNotice(null);
    setCleanupConfirmed(false);
    try {
      const token = getAuthToken();
      const res = await fetch('/api/admin/rule33/cleanup-preview', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as { ok?: boolean; report?: Rule33CleanupPreviewReport };
      if (!data.report) throw new Error('Rapport d’analyse absent.');
      setCleanupPreview(data.report);
    } catch (err) {
      setCleanupError(
        err instanceof Error ? err.message : 'Erreur lors de l’analyse des anciens comptes.'
      );
    } finally {
      setCleanupLoading(false);
    }
  }, []);

  const applyCleanup = useCallback(async () => {
    if (!cleanupPreview || cleanupPreview.candidates.length === 0 || !cleanupConfirmed) return;
    setCleanupApplying(true);
    setCleanupError(null);
    setCleanupNotice(null);
    try {
      const token = getAuthToken();
      const fbToken = await getOptionalBossFirebaseIdToken(false);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) headers.Authorization = `Bearer ${token}`;
      if (fbToken) headers['X-Firebase-Id-Token'] = fbToken;

      const res = await fetch('/api/admin/rule33/cleanup-apply', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          confirmBossValidation: true,
          selectedIds: cleanupPreview.candidates.map((c) => c.id),
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error || `HTTP ${res.status}`);
      }
      const data = (await res.json()) as {
        ok?: boolean;
        updatedCount?: number;
        auditConfirmed?: boolean;
        auditError?: string;
      };
      const count = Number(data.updatedCount || 0);
      const journalNote = data.auditConfirmed
        ? ' · Trace écrite dans journal_admin_r32.'
        : data.auditError
          ? ` · Trace serveur enregistrée (journal Firestore non confirmé : ${data.auditError}).`
          : ' · Trace serveur enregistrée.';
      setCleanupNotice(`${count} compte(s) nettoyé(s) selon la Règle 33${journalNote}`);
      setCleanupConfirmed(false);
      await Promise.all([fetchCleanupPreview(), fetchReport()]);
    } catch (err) {
      setCleanupError(
        err instanceof Error ? err.message : 'Échec du nettoyage rétroactif Règle 33.'
      );
    } finally {
      setCleanupApplying(false);
    }
  }, [cleanupPreview, cleanupConfirmed, fetchCleanupPreview, fetchReport]);

  useEffect(() => {
    void fetchReport();
    void fetchActivationOverview();
  }, [fetchReport, fetchActivationOverview]);

  return (
    <section
      id="admin-regle-33-merite"
      className="bg-white rounded-2xl border-2 border-[#071A3E]/15 p-5 space-y-4 shadow-sm"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-[#009482]">
            <Trophy className="w-3.5 h-3.5" />
            Règle 33 · Reconnaissance par le mérite (lecture seule)
          </span>
          <h3 className="font-display font-black text-base sm:text-lg text-[#071A3E]">
            Classement mensuel automatique &amp; Meilleur Lecteur
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Le Boss consulte, <strong>le système seul décide</strong>. Aucun compte n&apos;est vérifié ni affiché au panneau à l&apos;inscription.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            void fetchReport();
            void fetchActivationOverview();
          }}
          disabled={loading || overviewLoading}
          className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 disabled:opacity-60 text-[#071A3E] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading || overviewLoading ? 'animate-spin' : ''}`} />
          <span>Actualiser</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-bold text-rose-800">
          ✕ {error}
        </div>
      )}

      {report && (
        <>
          {/* Critères officiels + résumé */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            <div className="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div className="text-[10px] font-bold text-slate-500">Mois analysé</div>
              <div className="font-black text-[#071A3E] font-mono-num">{report.monthKey}</div>
            </div>
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3">
              <div className="text-[10px] font-bold text-emerald-700">Éligibles mérite</div>
              <div className="font-black text-emerald-900 font-mono-num">{report.summary.eligibleProviders}</div>
            </div>
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3">
              <div className="text-[10px] font-bold text-amber-700">Avertissements</div>
              <div className="font-black text-amber-900 font-mono-num">{report.summary.warningCount}</div>
            </div>
            <div className="rounded-xl bg-orange-50 border border-orange-200 p-3">
              <div className="text-[10px] font-bold text-orange-700">Restreints</div>
              <div className="font-black text-orange-900 font-mono-num">{report.summary.restrictedCount}</div>
            </div>
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3">
              <div className="text-[10px] font-bold text-rose-700">Désactivés (impayés)</div>
              <div className="font-black text-rose-900 font-mono-num">{report.summary.deactivatedCount}</div>
            </div>
          </div>

          <p className="text-[11px] font-semibold text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
            Barème système : abonnement payé actif (+25 pts) + avis clients (+4 pts/avis) + commentaires (+2 pts) + étoiles (note × 10, max 50 pts) + likes (+2 pts). Comptes Boss/Admin exemptés de désactivation impayée.
          </p>

          {/* Gagnants du mois par catégorie */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {(['EXPERT', 'VENDEUR', 'FOURNISSEUR', 'ENTREPRISE'] as Rule33ProviderCategory[]).map((cat) => {
              const w = report.winnersByCategory[cat];
              return (
                <div
                  key={cat}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between text-[10px] font-black uppercase text-slate-500">
                    <span>{CATEGORY_LABELS[cat]}</span>
                    <Award className="w-3.5 h-3.5 text-[#FFC107]" />
                  </div>
                  {w ? (
                    <>
                      <div className="text-sm font-black text-[#071A3E] truncate">{w.name}</div>
                      <div className="text-[11px] font-bold text-emerald-700 font-mono-num">
                        {w.meritScore} pts · {w.ratingAverage.toFixed(1)}★ · {w.reviewCount} avis
                      </div>
                    </>
                  ) : (
                    <div className="text-[11px] font-semibold text-slate-500 italic">
                      Aucun lauréat éligible ce mois-ci
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Onglets par catégorie */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-2">
              {(['EXPERT', 'VENDEUR', 'FOURNISSEUR', 'ENTREPRISE'] as Rule33ProviderCategory[]).map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCat(cat)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-black cursor-pointer transition-colors ${
                    activeCat === cat
                      ? 'bg-[#071A3E] text-[#FFC107]'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {CATEGORY_LABELS[cat]} ({report.rankingsByCategory[cat].length})
                </button>
              ))}
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
                    <th className="py-2 px-3">#</th>
                    <th className="py-2 px-3">Nom</th>
                    <th className="py-2 px-3">Abonnement</th>
                    <th className="py-2 px-3">Avis / Note</th>
                    <th className="py-2 px-3">Likes</th>
                    <th className="py-2 px-3">Score</th>
                    <th className="py-2 px-3">Décision système</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.rankingsByCategory[activeCat].slice(0, 25).map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50">
                      <td className="py-2 px-3 font-mono-num font-black text-[#071A3E]">
                        {row.rankInCategory}
                      </td>
                      <td className="py-2 px-3">
                        <div className="font-bold text-[#071A3E]">{row.name}</div>
                        <div className="text-[10px] text-slate-500">{row.profession}</div>
                      </td>
                      <td className="py-2 px-3">
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${PAYMENT_BADGE_STYLE[row.paymentState] || 'bg-slate-100 text-slate-700'}`}>
                          {row.paymentState}
                        </span>
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-mono-num">
                        {row.reviewCount > 0 && row.ratingAverage > 0 ? (
                          <span className="inline-flex items-center gap-1">
                            <Star className="w-3 h-3 text-[#FFC107] fill-[#FFC107]" />
                            {row.ratingAverage.toFixed(1)} ({row.reviewCount})
                          </span>
                        ) : (
                          <span className="text-slate-400">Aucun avis</span>
                        )}
                      </td>
                      <td className="py-2 px-3 whitespace-nowrap font-mono-num">
                        <span className="inline-flex items-center gap-1">
                          <ThumbsUp className="w-3 h-3 text-[#009482]" />
                          {row.likesCount}
                        </span>
                      </td>
                      <td className="py-2 px-3 font-mono-num font-black text-[#071A3E]">
                        {row.meritScore}
                      </td>
                      <td className="py-2 px-3 text-[11px] text-slate-600">
                        {row.isCategoryWinner ? '🏆 #1 Panneau mensuel · ' : ''}
                        {row.reason}
                      </td>
                    </tr>
                  ))}
                  {report.rankingsByCategory[activeCat].length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-6 text-center text-slate-500">
                        Aucun compte dans cette catégorie.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bibliothèque — Meilleur Lecteur */}
          <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-4 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h4 className="font-display font-black text-sm text-[#071A3E] flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-blue-600" />
                Bibliothèque · Meilleur Lecteur du mois
              </h4>
              <span className="text-[10px] font-bold text-blue-700">
                Temps de lecture pris en compte même si un livre n&apos;est pas terminé
              </span>
            </div>
            {report.bestReader ? (
              <p className="text-xs font-bold text-[#071A3E]">
                🏆 {report.bestReader.readerName} — {report.bestReader.readerScore} pts ({report.bestReader.booksOpened} ouvert(s), {report.bestReader.booksCompleted} terminé(s), {report.bestReader.readingMinutes.toFixed(1)} min lues)
              </p>
            ) : (
              <p className="text-xs text-slate-600 italic">
                Aucun lecteur abonné avec session de lecture enregistrée pour le moment.
              </p>
            )}
          </div>

          {report.unpaidAlerts.length > 0 && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 space-y-1">
              <div className="text-xs font-black text-amber-900 flex items-center gap-1.5">
                <ShieldAlert className="w-4 h-4" />
                Suivi impayés progressif ({report.unpaidAlerts.length} compte(s), Boss/Admin toujours exemptés)
              </div>
              <p className="text-[11px] text-amber-800">
                0–7 jours : Avertissement · 8–21 jours : Restreint · +21 jours : Désactivé jusqu&apos;au paiement de l&apos;abonnement.
              </p>
            </div>
          )}
        </>
      )}

      {/* Nettoyage rétroactif des anciens comptes — validation Boss obligatoire */}
      <div className="rounded-2xl border-2 border-amber-300 bg-amber-50/60 p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <h4 className="font-display font-black text-sm text-[#071A3E] flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-600" />
              Nettoyage rétroactif anciens comptes (validation Boss requise)
            </h4>
            <p className="text-[11px] text-slate-700">
              Détecte les anciens comptes affichant un badge vérifié ou une fausse note (ex. 4,8★ avec 0 avis) sans abonnement payé actif ni avis clients réels.{' '}
              <strong>Aucune modification n&apos;est appliquée avant votre clic de validation.</strong>{' '}
              Les comptes Boss/Admin sont toujours exemptés.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchCleanupPreview()}
            disabled={cleanupLoading || cleanupApplying}
            className="px-3.5 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0c2758] disabled:opacity-60 text-[#FFC107] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <Search className={`w-3.5 h-3.5 ${cleanupLoading ? 'animate-pulse' : ''}`} />
            <span>{cleanupLoading ? 'Analyse…' : 'Analyser les anciens comptes'}</span>
          </button>
        </div>

        {cleanupError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
            ✕ {cleanupError}
          </div>
        )}

        {cleanupNotice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{cleanupNotice}</span>
          </div>
        )}

        {cleanupPreview && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="rounded-xl bg-white border border-slate-200 p-2.5">
                <div className="text-[10px] font-bold text-slate-500">Comptes analysés</div>
                <div className="font-black text-[#071A3E] font-mono-num">{cleanupPreview.totalScanned}</div>
              </div>
              <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-2.5">
                <div className="text-[10px] font-bold text-indigo-700">Boss/Admin exemptés</div>
                <div className="font-black text-indigo-900 font-mono-num">{cleanupPreview.exemptAdminCount}</div>
              </div>
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5">
                <div className="text-[10px] font-bold text-emerald-700">Déjà conformes</div>
                <div className="font-black text-emerald-900 font-mono-num">{cleanupPreview.compliantCount}</div>
              </div>
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5">
                <div className="text-[10px] font-bold text-rose-700">À nettoyer</div>
                <div className="font-black text-rose-900 font-mono-num">{cleanupPreview.flaggedCount}</div>
              </div>
            </div>

            {Array.isArray(cleanupPreview.exemptAdminAccounts) &&
              cleanupPreview.exemptAdminAccounts.length > 0 && (
                <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2 text-[11px] text-indigo-900">
                  <strong>Comptes Boss/Admin exemptés ({cleanupPreview.exemptAdminAccounts.length}) :</strong>{' '}
                  {cleanupPreview.exemptAdminAccounts
                    .map((a) => `${a.name}${a.email ? ` (${a.email})` : ''}`)
                    .join(', ')}
                </div>
              )}

            {cleanupPreview.candidates.length === 0 ? (
              <div className="rounded-xl border border-emerald-200 bg-white px-3 py-3 text-xs font-bold text-emerald-800">
                Aucun ancien compte non conforme détecté.
              </div>
            ) : (
              <>
                <div className="overflow-x-auto rounded-xl border border-amber-200 bg-white">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-amber-100/70 border-b border-amber-200 text-[10px] font-black uppercase text-[#071A3E]">
                        <th className="py-2 px-3">Compte</th>
                        <th className="py-2 px-3">État actuel</th>
                        <th className="py-2 px-3">Raisons précises</th>
                        <th className="py-2 px-3">Après correction</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {cleanupPreview.candidates.map((cand) => (
                        <tr key={cand.id} className="align-top hover:bg-amber-50/40">
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-[#071A3E]">{cand.name}</div>
                            <div className="text-[10px] text-slate-500">
                              {CATEGORY_LABELS[cand.category]} · {cand.profession || '—'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-[11px] whitespace-nowrap">
                            <div>
                              Abo : <strong>{cand.paymentState}</strong>
                            </div>
                            <div>
                              Badge : <strong>{cand.current.verified || cand.current.idVerified ? 'OUI' : 'NON'}</strong> ({cand.current.verificationTier})
                            </div>
                            <div>
                              Note : <strong>{cand.current.rating > 0 ? `${cand.current.rating.toFixed(1)}★` : 'Aucune'}</strong> ({cand.current.reviewCount} avis stocké / {cand.realReviews.reviewCount} réel)
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-rose-800 space-y-0.5">
                            {cand.reasons.map((reason, idx) => (
                              <div key={idx}>• {reason}</div>
                            ))}
                          </td>
                          <td className="py-2.5 px-3 text-[11px] text-slate-700 whitespace-nowrap">
                            <div>
                              Badge : <strong>{cand.proposedActions.verified ? 'OUI' : 'RETIRÉ'}</strong> ({cand.proposedActions.verificationTier})
                            </div>
                            <div>
                              Note : <strong>{cand.proposedActions.rating > 0 ? `${cand.proposedActions.rating.toFixed(1)}★` : 'Masquée (0)'}</strong> ({cand.proposedActions.reviewCount} avis)
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <label className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-white px-3 py-2.5 text-xs text-[#071A3E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={cleanupConfirmed}
                    onChange={(e) => setCleanupConfirmed(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#071A3E] shrink-0"
                  />
                  <span>
                    Je valide en tant que Boss le nettoyage des{' '}
                    <strong>{cleanupPreview.candidates.length} compte(s)</strong> listés ci-dessus conformément à la Règle 33 (les comptes Boss/Admin restent exemptés).
                  </span>
                </label>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={!cleanupConfirmed || cleanupApplying}
                    onClick={() => void applyCleanup()}
                    className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-black cursor-pointer transition-colors"
                  >
                    {cleanupApplying
                      ? 'Application en cours…'
                      : `Valider et appliquer le nettoyage (${cleanupPreview.candidates.length})`}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* CENTRE D'ACTIVATION DES COMPTES — PAIEMENT AUTO SINON DÉCISION DU BOSS */}
      <div className="rounded-2xl border-2 border-[#071A3E]/20 bg-slate-50/70 p-4 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-0.5">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-indigo-700">
              <ShieldCheck className="w-3.5 h-3.5" />
              Règle d’activation Boss · Le paiement active, sinon le Boss décide
            </span>
            <h4 className="font-display font-black text-sm sm:text-base text-[#071A3E]">
              Comptes EN ATTENTE, Audit ACTIF sans paiement &amp; Journal des activations
            </h4>
            <p className="text-[11px] text-slate-600">
              Un compte activé gratuitement par le Boss peut travailler sur la plateforme,{' '}
              <strong>mais sans badge vérifié ni panneau</strong> tant qu’il n’a pas payé et mérité (Règle 33).
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchActivationOverview()}
            disabled={overviewLoading}
            className="px-3 py-1.5 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${overviewLoading ? 'animate-spin' : ''}`} />
            <span>Recharger</span>
          </button>
        </div>

        {overviewError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">
            ✕ {overviewError}
          </div>
        )}
        {overviewNotice && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{overviewNotice}</span>
          </div>
        )}

        {overview && (
          <div className="space-y-4">
            {/* Résumé chiffré */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
              <div className="rounded-xl bg-indigo-50 border border-indigo-200 p-2.5">
                <div className="text-[10px] font-bold text-indigo-700">Boss/Admin exemptés</div>
                <div className="font-black text-indigo-900 font-mono-num">{overview.exemptAdminCount}</div>
              </div>
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5">
                <div className="text-[10px] font-bold text-amber-700">Comptes EN ATTENTE</div>
                <div className="font-black text-amber-900 font-mono-num">{overview.pendingAccounts.length}</div>
              </div>
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2.5">
                <div className="text-[10px] font-bold text-emerald-700">ACTIF avec paiement réel</div>
                <div className="font-black text-emerald-900 font-mono-num">{overview.activeWithRealPaymentCount}</div>
              </div>
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-2.5">
                <div className="text-[10px] font-bold text-rose-700">ACTIF sans paiement réel</div>
                <div className="font-black text-rose-900 font-mono-num">{overview.activeWithoutRealPayment.length}</div>
              </div>
            </div>

            {overview.exemptAdminAccounts.length > 0 && (
              <div className="rounded-xl border border-indigo-200 bg-white px-3 py-2 text-[11px] text-indigo-900">
                <strong>Exemptés partout (nettoyage, impayés, désactivation) :</strong>{' '}
                {overview.exemptAdminAccounts
                  .map((a) => `${a.name}${a.email ? ` (${a.email})` : ''}`)
                  .join(', ')}
              </div>
            )}

            {/* 1. Liste des comptes EN ATTENTE */}
            <div className="space-y-2">
              <h5 className="text-xs font-black text-[#071A3E] flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-amber-600" />
                Comptes EN ATTENTE d’activation ({overview.pendingAccounts.length})
              </h5>
              {overview.pendingAccounts.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-xs text-slate-600">
                  Aucun compte en attente d’activation actuellement.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-amber-200 bg-white">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-amber-50 border-b border-amber-200 text-[10px] font-black uppercase text-[#071A3E]">
                        <th className="py-2 px-3">Nom / Matricule</th>
                        <th className="py-2 px-3">Catégorie</th>
                        <th className="py-2 px-3">Inscription</th>
                        <th className="py-2 px-3">Coordonnées</th>
                        <th className="py-2 px-3 text-right">Décision Boss</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overview.pendingAccounts.map((acc) => (
                        <tr key={acc.id} className="align-top hover:bg-amber-50/40">
                          <td className="py-2 px-3">
                            <div className="font-bold text-[#071A3E]">{acc.name}</div>
                            <div className="text-[10px] text-slate-500 font-mono-num">
                              {acc.matricule || acc.id}
                              {acc.hasPendingPayment ? ' · Preuve paiement en attente' : ''}
                            </div>
                          </td>
                          <td className="py-2 px-3">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-800 text-[10px] font-black">
                              {ALL_CATEGORY_LABELS[acc.category] || acc.category}
                            </span>
                          </td>
                          <td className="py-2 px-3 text-[11px] font-mono-num whitespace-nowrap">
                            {formatShortDate(acc.createdAt)}
                          </td>
                          <td className="py-2 px-3 text-[11px] text-slate-700">
                            <div>{acc.phone || '—'}</div>
                            <div className="text-slate-500">{acc.email || '—'}</div>
                            <div className="text-[10px] text-slate-500">
                              {[acc.province, acc.commune].filter(Boolean).join(' · ') || '—'}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-right whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              disabled={busyAccountId === acc.id}
                              onClick={() => void handlePendingDecision(acc, 'ACTIVER_GRATUIT')}
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                              Activer
                            </button>
                            <button
                              type="button"
                              disabled={busyAccountId === acc.id}
                              onClick={() => void handlePendingDecision(acc, 'REFUSER')}
                              className="px-2.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              Refuser
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* 2. Audit des comptes existants ACTIF sans paiement réel */}
            <div className="space-y-2">
              <h5 className="text-xs font-black text-[#071A3E] flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-rose-600" />
                Comptes ACTIF sans paiement réel ({overview.activeWithoutRealPayment.length})
              </h5>
              {overview.activeWithoutRealPayment.length === 0 ? (
                <div className="rounded-xl border border-emerald-200 bg-white px-3 py-3 text-xs font-bold text-emerald-800">
                  Tous les comptes actifs ont un paiement réel confirmé.
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="overflow-x-auto rounded-xl border border-rose-200 bg-white">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="bg-rose-50 border-b border-rose-200 text-[10px] font-black uppercase text-[#071A3E]">
                          <th className="py-2 px-3">Compte</th>
                          <th className="py-2 px-3">Coordonnées</th>
                          <th className="py-2 px-3">Statut actuel</th>
                          <th className="py-2 px-3">Choix du Boss</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {overview.activeWithoutRealPayment.map((item) => (
                          <tr key={item.id} className="align-top hover:bg-slate-50">
                            <td className="py-2 px-3">
                              <div className="font-bold text-[#071A3E]">{item.name}</div>
                              <div className="text-[10px] text-slate-500">
                                {ALL_CATEGORY_LABELS[item.category] || item.category}
                              </div>
                            </td>
                            <td className="py-2 px-3 text-[11px] text-slate-700">
                              <div>{item.phone || '—'}</div>
                              <div className="text-slate-500">{item.email || '—'}</div>
                            </td>
                            <td className="py-2 px-3 text-[11px]">
                              <div>{item.reason}</div>
                              {item.verified && (
                                <div className="text-rose-700 font-bold text-[10px]">
                                  Badge vérifié sera retiré (gratuit ≠ vérifié)
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-3">
                              <select
                                value={auditChoices[item.id] || 'GARDER_BOSS_GRATUIT'}
                                onChange={(e) =>
                                  setAuditChoices((prev) => ({
                                    ...prev,
                                    [item.id]: e.target.value as
                                      | 'GARDER_BOSS_GRATUIT'
                                      | 'PASSER_EN_ATTENTE',
                                  }))
                                }
                                className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-[#071A3E]"
                              >
                                <option value="GARDER_BOSS_GRATUIT">
                                  Garder activé (gratuit Boss, sans badge)
                                </option>
                                <option value="PASSER_EN_ATTENTE">
                                  Passer EN ATTENTE (paiement requis)
                                </option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <label className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs text-[#071A3E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={auditConfirmed}
                      onChange={(e) => setAuditConfirmed(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-[#071A3E] shrink-0"
                    />
                    <span>
                      Je confirme mes choix ci-dessus pour les{' '}
                      <strong>{overview.activeWithoutRealPayment.length} compte(s)</strong> ACTIF sans paiement réel. Aucun compte n’est modifié sans mon clic.
                    </span>
                  </label>

                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={!auditConfirmed || auditApplying}
                      onClick={() => void handleApplyUnpaidAudit()}
                      className="px-4 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0c2758] disabled:opacity-50 disabled:cursor-not-allowed text-[#FFC107] text-xs font-black cursor-pointer"
                    >
                      {auditApplying ? 'Application…' : 'Appliquer mes décisions Boss'}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 3. Journal des activations */}
            <div className="space-y-2">
              <h5 className="text-xs font-black text-[#071A3E] flex items-center gap-1.5">
                <History className="w-4 h-4 text-[#009482]" />
                Journal des activations ({overview.activationLogs.length})
              </h5>
              {overview.activationLogs.length === 0 ? (
                <div className="rounded-xl border border-slate-200 bg-white px-3 py-3 text-xs text-slate-500">
                  Aucune activation enregistrée depuis la mise en place du journal.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] font-black uppercase text-slate-600">
                        <th className="py-2 px-3">Date</th>
                        <th className="py-2 px-3">Compte</th>
                        <th className="py-2 px-3">Origine</th>
                        <th className="py-2 px-3">Acteur / Détail</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {overview.activationLogs.slice(0, 40).map((entry) => {
                        const badge = ACTIVATION_SOURCE_BADGE[entry.source] || {
                          label: entry.source,
                          cls: 'bg-slate-100 text-slate-700',
                        };
                        return (
                          <tr key={entry.id} className="hover:bg-slate-50">
                            <td className="py-2 px-3 font-mono-num text-[11px] whitespace-nowrap">
                              {formatShortDate(entry.createdAtIso)}
                            </td>
                            <td className="py-2 px-3">
                              <div className="font-bold text-[#071A3E]">{entry.targetName}</div>
                              <div className="text-[10px] text-slate-500">
                                {ALL_CATEGORY_LABELS[entry.targetCategory] || entry.targetCategory}
                              </div>
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${badge.cls}`}>
                                {badge.label}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-[11px] text-slate-700">
                              <span className="font-bold">{entry.actorName}</span>
                              {entry.reference ? ` · Réf ${entry.reference}` : ''}
                              {entry.note ? ` — ${entry.note}` : ''}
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
        )}
      </div>
    </section>
  );
};

