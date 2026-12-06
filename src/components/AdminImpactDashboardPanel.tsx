import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Download,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { api, type BillboardImpactResponse } from '../lib/api.ts';
import { formatViewsCountFr } from '../lib/geoZone.ts';

function impactBadgeClasses(verdict: 'BON' | 'MOYEN' | 'FAIBLE'): string {
  if (verdict === 'BON') return 'bg-emerald-100 text-emerald-900 border border-emerald-300';
  if (verdict === 'MOYEN') return 'bg-amber-100 text-amber-900 border border-amber-300';
  return 'bg-red-100 text-red-900 border border-red-300';
}

function formatDateFrShort(iso?: string): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  const dd = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const yyyy = d.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function recordToSortedList(map: Record<string, number> | undefined): Array<{ label: string; count: number }> {
  if (!map) return [];
  return Object.entries(map)
    .map(([label, count]) => ({ label, count: Number(count) || 0 }))
    .filter((item) => item.label && item.count > 0)
    .sort((a, b) => b.count - a.count);
}

export const AdminImpactDashboardPanel: React.FC = () => {
  const [impact, setImpact] = useState<BillboardImpactResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [purging, setPurging] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const loadImpact = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const res = await api.adminGetImpactStats();
      setImpact(res);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur chargement statistiques Impact.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadImpact();
  }, [loadImpact]);

  const handlePurgeExpired = async () => {
    setPurging(true);
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      const res = await api.adminPurgeImpactStats();
      setStatusMsg(`${res.purgedCount} archive(s) expirée(s) depuis plus de 7 jours supprimée(s).`);
      if (res.impact) {
        setImpact(res.impact);
      } else {
        await loadImpact();
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur lors du nettoyage.');
    } finally {
      setPurging(false);
    }
  };

  const summary = useMemo(() => {
    const rows = impact?.adsImpact || [];
    let totalViews = 0;
    let todayViews = 0;
    let yesterdayViews = 0;
    let weekViews = 0;
    let totalClicks = 0;
    let totalContacts = 0;
    for (const r of rows) {
      totalViews += r.vues_totales || 0;
      todayViews += r.vues_aujourdhui || 0;
      yesterdayViews += r.vues_hier || 0;
      weekViews += r.vues_semaine || 0;
      totalClicks += r.clics_totaux || 0;
      totalContacts += (r.contacts_whatsapp || 0) + (r.contacts_appel || 0) + (r.contacts_message || 0);
    }
    return {
      totalViews,
      todayViews,
      yesterdayViews,
      weekViews,
      totalClicks,
      totalContacts,
    };
  }, [impact]);

  const byProvinceList = useMemo(() => recordToSortedList(impact?.viewsByProvince), [impact?.viewsByProvince]);
  const byCityList = useMemo(() => recordToSortedList(impact?.viewsByCity), [impact?.viewsByCity]);
  const byCountryList = useMemo(() => recordToSortedList(impact?.viewsByCountry), [impact?.viewsByCountry]);

  const purgeTomorrowWarnings = useMemo(() => {
    const nowMs = Date.now();
    const fortyEightHoursMs = 48 * 3600 * 1000;
    return (impact?.archives || [])
      .filter((arc) => {
        const pMs = Date.parse(arc.purgeAt);
        return Number.isFinite(pMs) && pMs - nowMs <= fortyEightHoursMs;
      })
      .map((arc) => ({
        adId: arc.adId,
        message: `Attention : les statistiques de « ${arc.title} » seront effacées le ${formatDateFrShort(arc.purgeAt)} — Exportez CSV/JSON si nécessaire.`,
      }));
  }, [impact?.archives]);

  const handleExportCsv = () => {
    if (!impact) return;
    const headers = [
      'ID',
      'Titre',
      'Publieur',
      'DateDebut',
      'DateFin',
      'ZoneSecrete',
      'ProvinceSecrete',
      'PaysSecret',
      'VilleSecrete',
      'VuesTotales',
      'VuesAujourdhui',
      'VuesHier',
      'VuesSemaine',
      'ClicsTotaux',
      'ContactsWhatsApp',
      'ContactsAppel',
      'ContactsMessage',
      'Verdict',
    ];
    const rows = impact.adsImpact.map((row) =>
      [
        row.adId,
        `"${String(row.title || '').replace(/"/g, '""')}"`,
        `"${String(row.publieurNom || '').replace(/"/g, '""')}"`,
        row.dateDebut || '',
        row.dateFin || '',
        row.zone_secrete,
        `"${String(row.province_secrete || '').replace(/"/g, '""')}"`,
        `"${String(row.pays_secret || '').replace(/"/g, '""')}"`,
        `"${String(row.ville_secrete || '').replace(/"/g, '""')}"`,
        row.vues_totales,
        row.vues_aujourdhui,
        row.vues_hier,
        row.vues_semaine,
        row.clics_totaux,
        row.contacts_whatsapp,
        row.contacts_appel,
        row.contacts_message,
        row.verdict,
      ].join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nayopro-impact-pubs-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleExportJson = () => {
    if (!impact) return;
    const blob = new Blob([JSON.stringify(impact, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nayopro-impact-pubs-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const renderHorizontalBars = (
    title: string,
    items: Array<{ label: string; count: number }>,
    barColorClass: string
  ) => {
    const max = Math.max(1, ...items.map((i) => i.count));
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <h4 className="font-display font-black text-xs uppercase text-[#071A3E]">{title}</h4>
        {items.length === 0 ? (
          <p className="text-xs text-slate-500">Aucune donnée enregistrée pour le moment.</p>
        ) : (
          <div className="space-y-2">
            {items.slice(0, 8).map((item) => {
              const pct = Math.max(6, Math.round((item.count / max) * 100));
              return (
                <div key={item.label} className="space-y-1 text-xs">
                  <div className="flex justify-between font-bold text-slate-700">
                    <span className="truncate">{item.label}</span>
                    <span className="tabular-nums text-[#071A3E]">{formatViewsCountFr(item.count)}</span>
                  </div>
                  <div className="w-full h-2.5 rounded-full bg-slate-100 overflow-hidden">
                    <div className={`h-full rounded-full ${barColorClass}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // Donut SVG pour Zone Breakdown
  const zoneData = impact?.viewsByZone || { PROVINCE: 0, PAYS: 0, INTERNATIONAL: 0 };
  const totalZoneViews = Math.max(1, (zoneData.PROVINCE || 0) + (zoneData.PAYS || 0) + (zoneData.INTERNATIONAL || 0));
  const provRatio = (zoneData.PROVINCE || 0) / totalZoneViews;
  const paysRatio = (zoneData.PAYS || 0) / totalZoneViews;
  const intlRatio = (zoneData.INTERNATIONAL || 0) / totalZoneViews;
  const r = 46;
  const circ = 2 * Math.PI * r;
  const dashProv = provRatio * circ;
  const dashPays = paysRatio * circ;
  const dashIntl = intlRatio * circ;

  // Courbe SVG 14 jours
  const curvePoints = impact?.dailyCurve || [];
  const curveMax = Math.max(1, ...curvePoints.map((p) => p.vues ?? p.count ?? 0));
  const svgWidth = 520;
  const svgHeight = 140;
  const polylinePts =
    curvePoints.length > 0
      ? curvePoints
          .map((pt, idx) => {
            const val = pt.vues ?? pt.count ?? 0;
            const x = curvePoints.length === 1 ? svgWidth / 2 : (idx / (curvePoints.length - 1)) * (svgWidth - 28) + 14;
            const y = svgHeight - 20 - (val / curveMax) * (svgHeight - 36);
            return `${x.toFixed(1)},${y.toFixed(1)}`;
          })
          .join(' ')
      : '';

  return (
    <div className="space-y-5">
      {/* En-tête + Actions */}
      <div className="bg-[#071A3E] text-white rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-black uppercase tracking-wider text-[#00C2A8]">
            Analytics Secrètes Admin · Anti-Triche (&gt; 2s · 1 vue/jour/visiteur)
          </p>
          <h3 className="font-display font-black text-lg sm:text-xl flex items-center gap-2 mt-0.5">
            <BarChart3 className="w-5 h-5 text-[#FFC107]" />
            IMPACT DES PUBS &amp; RÉTENTION 7 JOURS
          </h3>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void loadImpact()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualiser
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={!impact}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-black disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Exporter CSV
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            disabled={!impact}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#FFC107] text-[#071A3E] text-xs font-black disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Exporter JSON
          </button>
          <button
            type="button"
            onClick={() => void handlePurgeExpired()}
            disabled={purging}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {purging ? 'Nettoyage...' : 'Purger archives > 7 jrs'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-300 text-xs font-bold text-red-700">
          {errorMsg}
        </div>
      )}
      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-xs font-bold text-emerald-800">
          {statusMsg}
        </div>
      )}

      {/* Alerte J-1 avant effacement 7 jours */}
      {purgeTomorrowWarnings.length > 0 && (
        <div className="rounded-2xl bg-amber-50 border-2 border-amber-400 p-4 space-y-1.5">
          {purgeTomorrowWarnings.map((w) => (
            <p key={w.adId} className="text-xs font-black text-amber-950 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>{w.message}</span>
            </p>
          ))}
        </div>
      )}

      {/* Résumé KPI + Alerte Ville Top 1 */}
      {impact && (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-[11px] font-bold text-slate-500">Vues Totales Cumulées</p>
              <p className="font-display font-black text-2xl text-[#071A3E] tabular-nums mt-1">
                👁️ {formatViewsCountFr(summary.totalViews)}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-[11px] font-bold text-slate-500">Vues Aujourd&apos;hui / Hier</p>
              <p className="font-display font-black text-lg text-[#071A3E] tabular-nums mt-1">
                {formatViewsCountFr(summary.todayViews)} / {formatViewsCountFr(summary.yesterdayViews)}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-[11px] font-bold text-slate-500">Vues 7 Derniers Jours</p>
              <p className="font-display font-black text-2xl text-[#00C2A8] tabular-nums mt-1">
                {formatViewsCountFr(summary.weekViews)}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-[11px] font-bold text-slate-500">Clics + Contacts</p>
              <p className="font-display font-black text-2xl text-[#071A3E] tabular-nums mt-1">
                {formatViewsCountFr(summary.totalClicks + summary.totalContacts)}
              </p>
            </div>
          </div>

          {(impact.topCityAlert || (impact.topCities && impact.topCities.length > 0)) && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-300 px-4 py-3 text-xs font-black text-emerald-950 flex flex-wrap items-center justify-between gap-2">
              <span>
                🏆{' '}
                {impact.topCityAlert ||
                  `La ville qui voit le plus est ${impact.topCities?.[0]?.ville || impact.topCities?.[0]?.city || 'Kinshasa'} avec ${formatViewsCountFr(impact.topCities?.[0]?.vues ?? impact.topCities?.[0]?.count ?? 0)} vues`}
              </span>
              {byProvinceList[0] && (
                <span>
                  Top Province : <strong>{byProvinceList[0].label}</strong> (
                  <span className="tabular-nums">{formatViewsCountFr(byProvinceList[0].count)}</span>)
                </span>
              )}
            </div>
          )}

          {/* Tableau complet IMPACT DES PUBS */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h4 className="font-display font-black text-sm text-[#071A3E]">
                Tableau IMPACT DES PUBS ({impact.adsImpact.length} campagnes)
              </h4>
              <span className="text-[11px] text-slate-500 font-semibold">
                Zone secrète visible Admin uniquement
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] font-bold text-slate-600 bg-slate-50/70">
                    <th className="py-2.5 px-3">Publicité</th>
                    <th className="py-2.5 px-3">Publieur</th>
                    <th className="py-2.5 px-3">Dates</th>
                    <th className="py-2.5 px-3">Zone Secrète</th>
                    <th className="py-2.5 px-3 text-right">👁️ Vues (Auj/Hier/Sem)</th>
                    <th className="py-2.5 px-3 text-right">Clics</th>
                    <th className="py-2.5 px-3 text-right">Contacts (WA/App/Msg)</th>
                    <th className="py-2.5 px-3 text-right">Top Prov / Pays</th>
                    <th className="py-2.5 px-3 text-center">Verdict</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {impact.adsImpact.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-6 text-center text-slate-500">
                        Aucune statistique publicitaire enregistrée pour le moment.
                      </td>
                    </tr>
                  ) : (
                    impact.adsImpact.map((row) => {
                      const topProv = recordToSortedList(row.parProvince)[0];
                      const topPay = recordToSortedList(row.parPays)[0];
                      return (
                        <tr key={row.adId} className="hover:bg-slate-50">
                          <td className="py-2.5 px-3">
                            <div className="flex items-center gap-2.5">
                              {row.photoUrl && (
                                <img
                                  src={row.photoUrl}
                                  alt={row.title}
                                  className="w-10 h-8 rounded object-cover border border-slate-200 shrink-0"
                                />
                              )}
                              <span className="font-bold text-[#071A3E] max-w-[180px] truncate">{row.title}</span>
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 max-w-[140px] truncate">{row.publieurNom}</td>
                          <td className="py-2.5 px-3 text-[11px] text-slate-600 whitespace-nowrap tabular-nums">
                            {formatDateFrShort(row.dateDebut)} → {row.dateFin ? formatDateFrShort(row.dateFin) : '∞'}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="px-2 py-0.5 rounded bg-slate-100 text-[#071A3E] font-bold text-[10px]">
                              {row.zone_secrete}
                              {row.zone_secrete === 'PROVINCE' && row.province_secrete ? ` (${row.province_secrete})` : ''}
                              {row.zone_secrete === 'PAYS' && row.pays_secret ? ` (${row.pays_secret})` : ''}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums">
                            <strong className="text-[#071A3E]">👁️ {formatViewsCountFr(row.vues_totales)}</strong>
                            <span className="block text-[10px] text-slate-500">
                              {row.vues_aujourdhui} / {row.vues_hier} / {row.vues_semaine}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right font-bold tabular-nums">{row.clics_totaux}</td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-[11px]">
                            <strong>{row.contacts_whatsapp + row.contacts_appel + row.contacts_message}</strong>
                            <span className="block text-[10px] text-slate-500">
                              {row.contacts_whatsapp}/{row.contacts_appel}/{row.contacts_message}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-[11px]">
                            {topProv ? `${topProv.label} (${topProv.count})` : '-'} /{' '}
                            {topPay ? `${topPay.label} (${topPay.count})` : '-'}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${impactBadgeClasses(row.verdict || 'MOYEN')}`}>
                              {row.verdict || 'MOYEN'}
                            </span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* 5 Graphiques + TOP 10 Villes */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {renderHorizontalBars('1. Vues par Province', byProvinceList, 'bg-[#071A3E]')}
            {renderHorizontalBars('2. Vues par Ville (TOP)', byCityList, 'bg-[#00C2A8]')}
            {renderHorizontalBars('3. Vues par Pays', byCountryList, 'bg-[#FFC107]')}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* 4. Donut SVG Répartition Zone */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h4 className="font-display font-black text-xs uppercase text-[#071A3E]">
                4. Répartition Province / Pays / International
              </h4>
              <div className="flex items-center gap-4">
                <svg width="118" height="118" viewBox="0 0 120 120" className="shrink-0">
                  <circle cx="60" cy="60" r={r} fill="none" stroke="#E2E8F0" strokeWidth="18" />
                  <circle
                    cx="60"
                    cy="60"
                    r={r}
                    fill="none"
                    stroke="#071A3E"
                    strokeWidth="18"
                    strokeDasharray={`${dashProv} ${circ}`}
                    transform="rotate(-90 60 60)"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r={r}
                    fill="none"
                    stroke="#00C2A8"
                    strokeWidth="18"
                    strokeDasharray={`${dashPays} ${circ}`}
                    strokeDashoffset={-dashProv}
                    transform="rotate(-90 60 60)"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r={r}
                    fill="none"
                    stroke="#FFC107"
                    strokeWidth="18"
                    strokeDasharray={`${dashIntl} ${circ}`}
                    strokeDashoffset={-(dashProv + dashPays)}
                    transform="rotate(-90 60 60)"
                  />
                  <text x="60" y="64" textAnchor="middle" className="fill-[#071A3E] text-[11px] font-black">
                    {formatViewsCountFr((zoneData.PROVINCE || 0) + (zoneData.PAYS || 0) + (zoneData.INTERNATIONAL || 0))}
                  </text>
                </svg>
                <div className="space-y-1.5 text-xs">
                  <p className="flex items-center gap-2 font-bold">
                    <span className="w-3 h-3 rounded bg-[#071A3E] inline-block" />
                    PROVINCE : <span className="tabular-nums">{formatViewsCountFr(zoneData.PROVINCE || 0)}</span>
                  </p>
                  <p className="flex items-center gap-2 font-bold">
                    <span className="w-3 h-3 rounded bg-[#00C2A8] inline-block" />
                    PAYS : <span className="tabular-nums">{formatViewsCountFr(zoneData.PAYS || 0)}</span>
                  </p>
                  <p className="flex items-center gap-2 font-bold">
                    <span className="w-3 h-3 rounded bg-[#FFC107] inline-block" />
                    INTL : <span className="tabular-nums">{formatViewsCountFr(zoneData.INTERNATIONAL || 0)}</span>
                  </p>
                </div>
              </div>
            </div>

            {/* 5. Courbe Vues par Jour (14 jours) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 lg:col-span-2">
              <h4 className="font-display font-black text-xs uppercase text-[#071A3E]">
                5. Courbe des vues par jour (14 derniers jours)
              </h4>
              <div className="w-full overflow-x-auto">
                <svg viewBox={`0 0 ${svgWidth} ${svgHeight}`} className="w-full h-36">
                  <line x1="14" y1={svgHeight - 20} x2={svgWidth - 14} y2={svgHeight - 20} stroke="#CBD5E1" strokeWidth="1" />
                  {polylinePts && (
                    <polyline
                      fill="none"
                      stroke="#00C2A8"
                      strokeWidth="3"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      points={polylinePts}
                    />
                  )}
                  {curvePoints.map((pt, idx) => {
                    const val = pt.vues ?? pt.count ?? 0;
                    const x = curvePoints.length === 1 ? svgWidth / 2 : (idx / (curvePoints.length - 1)) * (svgWidth - 28) + 14;
                    const y = svgHeight - 20 - (val / curveMax) * (svgHeight - 36);
                    return (
                      <g key={pt.date}>
                        <circle cx={x} cy={y} r="3.5" fill="#071A3E" />
                        {idx % 2 === 0 && (
                          <text x={x} y={svgHeight - 6} textAnchor="middle" fontSize="9" fill="#64748B">
                            {pt.label || pt.date.slice(5)}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </svg>
              </div>
            </div>
          </div>

          {/* TOP 10 Villes + Notifications Automatiques + Archives 7 jours */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
              <h4 className="font-display font-black text-xs uppercase text-[#071A3E]">
                TOP 10 Villes qui voient le plus
              </h4>
              {(!impact.topCities || impact.topCities.length === 0) ? (
                <p className="text-xs text-slate-500">Aucune ville enregistrée.</p>
              ) : (
                <div className="divide-y divide-slate-100 text-xs">
                  {impact.topCities.slice(0, 10).map((c, idx) => {
                    const cityName = c.ville || c.city || `Ville ${idx + 1}`;
                    const cityViews = c.vues ?? c.count ?? 0;
                    return (
                      <div key={cityName} className="py-1.5 flex items-center justify-between">
                        <span className="font-bold text-slate-800">
                          #{idx + 1} · {cityName}
                        </span>
                        <span className="font-black text-[#071A3E] tabular-nums">
                          👁️ {formatViewsCountFr(cityViews)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
              <h4 className="font-display font-black text-xs uppercase text-[#071A3E]">
                Notifications Automatiques Admin &amp; Archives (7 jours)
              </h4>
              {(impact.insights || []).slice(0, 6).map((ins, idx) => {
                const item = typeof ins === 'string' ? { id: `ins-${idx}`, title: 'Info', message: ins } : ins;
                return (
                  <div key={item.id || `ins-${idx}`} className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
                    {item.title && <p className="font-bold text-[#071A3E]">{item.title}</p>}
                    {item.message && <p className="text-slate-600">{item.message}</p>}
                  </div>
                );
              })}
              {(impact.archives || []).length > 0 && (
                <div className="pt-2 border-t border-slate-200 space-y-1.5">
                  <p className="text-[11px] font-black text-slate-700">
                    Archives post-expiration ({(impact.archives || []).length}) :
                  </p>
                  {(impact.archives || []).slice(0, 5).map((arc) => (
                    <div key={arc.id || arc.adId} className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-1.5 text-[11px] flex justify-between gap-2">
                      <span className="font-bold text-amber-950 truncate">{arc.title}</span>
                      <span className="tabular-nums text-amber-900">
                        👁️ {formatViewsCountFr(arc.vues_totales || 0)} · Purge {formatDateFrShort(arc.purgeAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
};
