import React from 'react';
import {
  AlertTriangle,
  Archive,
  ArrowRightLeft,
  Ban,
  CheckCircle2,
  Clock,
  Download,
  KeyRound,
  Megaphone,
  Package,
  Phone,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Truck,
  Upload,
} from 'lucide-react';
import { DRC_PROVINCES, DRC_PROVINCE_CITIES } from '../data/kinshasaData.ts';
import type { AdminAccountRoleType } from '../lib/adminLiveBridge.ts';
import { api, buildWhatsAppLink } from '../lib/api.ts';
import { MultiPrice, formatSingleCurrency, useCurrency } from '../lib/currency.tsx';
import { fetchVisitorStats } from '../lib/firestoreSync.ts';
import { tx } from '../lib/i18n.tsx';
import { buildOfficialQuoteHtml, downloadHtmlDocument } from '../lib/invoiceHtml.ts';
import { BusyLabel } from '../lib/useActionLock.ts';
import { compressImageFile } from '../lib/v5Assets.ts';
import type { BillboardAd, MachineryItem, MachineryStatus, MaterialOrderStatus, UserAccount } from '../types.ts';
import { AdminSecurityBansPanel } from './AdminSecurityBansPanel.tsx';
import { FounderAdminPanel, type AdminEmbeddedSitePage } from './FounderAdminPanel.tsx';
import {
  type AdminCoreContext,
  formatDateTimeFr,
  readFileAsDataUrlWithNotice,
} from './admin/AdminShared.ts';
import type {
  AdminOpsCatalogController,
  AdminSecurityBossController,
} from './admin/useAdminOpsCatalog.ts';

interface AdminStatsProps {
  core: AdminCoreContext;
  ops: AdminOpsCatalogController;
  boss: AdminSecurityBossController;
  nonAdminUsers: UserAccount[];
  mergedAdminAds: BillboardAd[];
  activeAdsCount: number;
  inscrireShortcutTick: number;
  inscrireShortcutRole: AdminAccountRoleType;
  handleDeleteAd: (ad: BillboardAd) => Promise<void>;
  handleMarkNotificationsRead: (notifId?: string) => Promise<void>;
  onOpenSitePage?: (page: AdminEmbeddedSitePage) => void;
  onOpenStandbyTv?: () => void;
}

export const AdminStats: React.FC<AdminStatsProps> = ({
  core,
  ops,
  boss,
  nonAdminUsers,
  mergedAdminAds,
  activeAdsCount,
  inscrireShortcutTick,
  inscrireShortcutRole,
  handleDeleteAd,
  handleMarkNotificationsRead,
  onOpenSitePage,
  onOpenStandbyTv,
}) => {
  const {
    lang,
    data,
    menu,
    setMenu,
    matchesSearch,
    setActionNotice,
    loadOverview,
    onDataChanged,
    onEnterClientMode,
    runLocked,
    isLocked,
  } = core;

  const { formatTriple } = useCurrency();

  const {
    setVisitorStats,
    broadcastInput,
    setBroadcastInput,
    broadcasting,
    broadcastsList,
    showArchivedQuotes,
    setShowArchivedQuotes,
    setQuoteDetailModal,
    setQuotePhotosModal,
    setQuoteCallPairModal,
    showCreateQuote,
    setShowCreateQuote,
    newQuoteClientId,
    setNewQuoteClientId,
    newQuoteProviderId,
    setNewQuoteProviderId,
    newQuoteService,
    setNewQuoteService,
    newQuoteAmount,
    setNewQuoteAmount,
    newQuoteDesc,
    setNewQuoteDesc,
    showArchivedInvoices,
    setShowArchivedInvoices,
    showInvoiceTemplateEditor,
    setShowInvoiceTemplateEditor,
    setInvoicePdfModal,
    showCreateInvoice,
    setShowCreateInvoice,
    newInvClientId,
    setNewInvClientId,
    newInvProviderId,
    setNewInvProviderId,
    newInvService,
    setNewInvService,
    newInvQty,
    setNewInvQty,
    newInvAmount,
    setNewInvAmount,
    newInvMode,
    setNewInvMode,
    setProofModalProvider,
    orderStatusFilter,
    setOrderStatusFilter,
    setOrderDetailModal,
    newMachName,
    setNewMachName,
    newMachCategory,
    setNewMachCategory,
    newMachDayPrice,
    setNewMachDayPrice,
    newMachHourPrice,
    setNewMachHourPrice,
    newMachProvince,
    setNewMachProvince,
    newMachCommune,
    setNewMachCommune,
    newMachOperator,
    setNewMachOperator,
    newMachDesc,
    setNewMachDesc,
    newMachPhoto,
    setNewMachPhoto,
    creatingMach,
    setRentTargetMach,
    setRentError,
    setCalendarMach,
    settingsForm,
    setSettingsForm,
    savingSettings,
    usdRateInput,
    setUsdRateInput,
    eurRateInput,
    setEurRateInput,
    savingRates,
    firestoreDemandes,
    handleConvertQuoteToInvoice,
    handleUpdateMaterialOrderStatus,
    handleCreateMachinery,
    handleReturnRental,
    handleCreateQuoteSubmit,
    handleCreateInvoiceSubmit,
    handleSendBroadcast,
    handleSaveSettings,
    handleUpdateExchangeRates,
    downloadInvoiceHtml,
    invoiceTotals,
    effectiveVisitorStats,
    filteredQuotes,
    filteredInvoices,
    maxDailyReg,
    maxDailyQuotes,
    maxDailyVisitors,
  } = ops;

  const {
    backupMeta,
    loadingBackups,
    creatingBackup,
    confirmRestoreFilename,
    setConfirmRestoreFilename,
    restoringFilename,
    backupFeedback,
    bossAlertsData,
    loadingBossAlerts,
    testingBossChannels,
    blockingAlertIp,
    bossAlertFeedback,
    recoveryQuestionDraft,
    setRecoveryQuestionDraft,
    recoveryAnswerDraft,
    setRecoveryAnswerDraft,
    savingRecovery2fa,
    bossEmailSettings,
    bossEmailKeyDraft,
    setBossEmailKeyDraft,
    bossEmailFromDraft,
    setBossEmailFromDraft,
    savingBossEmailSettings,
    testingBossEmailSettings,
    bossEmailFeedback,
    refreshBackupsList,
    refreshBossAlerts,
    handleTestBossChannels,
    handleCreateManualBackup,
    handleDownloadBackupFile,
    handleConfirmRestoreBackup,
    handleBlockIpFromBossAlert,
    handleSave2faRecovery,
    handleSaveBossEmailSettings,
    handleTestBossEmailSettings,
  } = boss;

  if (!data) return null;

  const { stats } = data;
  const openSosCount = (data.sosAlerts || []).filter((s) => s.status !== 'RÉSOLU').length;
  const unreadNotificationsList = (data.adminNotifications || []).filter((n) => !n.read);
  const newContactMessagesCount = (data.contactMessages || []).filter((c) => c.status === 'NOUVEAU').length;

  return (
    <>
      {menu === 'dashboard' && (
        <div className="space-y-5">
          {/* PANNEAU ADMIN FONDATEUR - NAYOPRO EN DIRECT */}
          <FounderAdminPanel
            ads={mergedAdminAds}
            users={data?.users || []}
            providers={data?.providers || []}
            materialOrders={data?.materialOrders || []}
            onDeleteAd={handleDeleteAd}
            onDataChanged={onDataChanged}
            onOpenSitePage={onOpenSitePage}
            onOpenStandbyTv={onOpenStandbyTv || (() => void onEnterClientMode?.({ openStandby: true }))}
            externalOpenInscrireTick={inscrireShortcutTick}
            externalInscrireRole={inscrireShortcutRole}
          />

          {/* COMPTEUR DE VISITES — TOUT EN HAUT DU TABLEAU DE BORD (ADMIN UNIQUEMENT) */}
          <div className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-[#00C2A8] uppercase tracking-wider">
                  {tx(lang, 'Visites du Site (Admin Uniquement)', 'Botali ba Visites (Admin kaka)', 'Site Visits (Admin Only)', 'Ziara za Tovuti (Admin Pekee)')}
                </p>
                <h2 className="font-display font-bold text-base text-[#071A3E]">
                  {tx(lang, 'Compteur de Visiteurs Réel NAYOPRO', 'Motango ya Bato ya Solo NAYOPRO', 'NAYOPRO Live Visitor Counter', 'Kihesabu Halisi cha Wageni NAYOPRO')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setMenu('visitors')}
                className="px-3 py-1.5 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-extrabold"
              >
                {tx(lang, 'Détails Visites →', 'Détails ba Visites →', 'Visit Details →', 'Maelezo ya Ziara →')}
              </button>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-4 rounded-2xl bg-[#071A3E] text-white border border-[#071A3E]">
                <p className="text-xs font-bold text-[#00C2A8]">{tx(lang, "Visites Aujourd'hui", 'Visites Lelo', 'Visits Today', 'Ziara Leo')}</p>
                <p className="font-mono-num font-extrabold text-3xl mt-1">{effectiveVisitorStats.today}</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-bold text-slate-600">{tx(lang, 'Visites Cette Semaine', 'Visites Poso oyo', 'Visits This Week', 'Ziara Wiki Hii')}</p>
                <p className="font-mono-num font-extrabold text-3xl text-[#071A3E] mt-1">{effectiveVisitorStats.thisWeek}</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-bold text-slate-600">{tx(lang, 'Visites Ce Mois', 'Visites Sanza oyo', 'Visits This Month', 'Ziara Mwezi Huu')}</p>
                <p className="font-mono-num font-extrabold text-3xl text-[#071A3E] mt-1">{effectiveVisitorStats.thisMonth}</p>
              </div>
              <div className="p-4 rounded-2xl bg-[#00C2A8]/15 border border-[#00C2A8]">
                <p className="text-xs font-bold text-[#071A3E]">{tx(lang, 'Visites Totales', 'Visites Nyonso', 'Total Visits', 'Jumla ya Ziara')}</p>
                <p className="font-mono-num font-extrabold text-3xl text-[#071A3E] mt-1">{effectiveVisitorStats.total}</p>
              </div>
            </div>
            <div className="pt-2 border-t border-slate-100">
              <div className="flex items-center justify-between mb-2">
                <h3 className="font-display font-bold text-xs text-[#071A3E]">
                  {tx(lang, 'Visites par jour (7 derniers jours)', 'Visites na mokolo (mikolo 7 ya suka)', 'Daily Visits (Last 7 Days)', 'Ziara kwa siku (Siku 7 zilizopita)')}
                </h3>
                <span className="text-[11px] font-mono-num font-bold text-[#00C2A8]">
                  {tx(lang, '7j :', 'Mikolo 7 :', '7d:', 'Siku 7:')} {effectiveVisitorStats.thisWeek}
                </span>
              </div>
              <div className="h-32 flex items-end gap-2 pt-2">
                {effectiveVisitorStats.last7Days.map((pt) => {
                  const pct = pt.count > 0 ? Math.max(10, Math.round((pt.count / maxDailyVisitors) * 100)) : 4;
                  return (
                    <div key={pt.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                      <span className="text-[11px] font-mono-num font-bold text-[#071A3E]">{pt.count}</span>
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full max-w-[38px] rounded-t-lg transition-all ${
                          pt.count > 0 ? 'bg-[#071A3E]' : 'bg-slate-200'
                        }`}
                      />
                      <span className="text-[10px] font-mono-num text-slate-500">{pt.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {((data.partnerExpiryAlerts && data.partnerExpiryAlerts.length > 0) ||
            (data.machineryExpiryAlerts && data.machineryExpiryAlerts.length > 0)) && (
            <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 space-y-2 text-xs">
              <p className="font-extrabold text-amber-950 flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                {tx(lang, 'Alertes Contrats & Locations (Action Fondateur requise)', 'Likebisi ya Ba Contrats & Locations (Tala)', 'Contract & Rental Alerts (Admin Action Required)', 'Arifa za Mikataba na Ukodishaji')}
              </p>
              <div className="space-y-1.5">
                {(data.partnerExpiryAlerts || []).map((a) => (
                  <div key={a.partnerId} className="flex flex-wrap items-center justify-between gap-2 bg-white/80 rounded-xl px-3 py-2 border border-amber-200">
                    <span className="font-bold text-[#071A3E]">{a.message}</span>
                    <button
                      type="button"
                      onClick={() => setMenu('partenaires')}
                      className="px-2.5 py-1 rounded-lg bg-[#071A3E] text-[#00C2A8] font-extrabold text-[11px]"
                    >
                      {tx(lang, 'Gérer Partenaires', 'Bokambi Baninga', 'Manage Partners', 'Simamia Washirika')}
                    </button>
                  </div>
                ))}
                {(data.machineryExpiryAlerts || []).map((mAlert) => (
                  <div key={mAlert.rentalId} className="flex flex-wrap items-center justify-between gap-2 bg-white/80 rounded-xl px-3 py-2 border border-amber-200">
                    <span className="font-bold text-[#071A3E]">{mAlert.message} ({mAlert.rentalNumber})</span>
                    <button
                      type="button"
                      onClick={() => setMenu('machinery')}
                      className="px-2.5 py-1 rounded-lg bg-[#071A3E] text-[#00C2A8] font-extrabold text-[11px]"
                    >
                      {tx(lang, 'Voir Engins', 'Tala Ba Engins', 'View Machinery', 'Tazama Mitambo')}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 10 CHIFFRES EN TEMPS RÉEL */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
            {[
              { label: tx(lang, 'Total Clients', 'Ba Clients Nyonso', 'Total Clients', 'Wateja Wote'), val: stats.totalClients, accent: false },
              {
                label: tx(lang, 'Total Experts', 'Ba Experts Nyonso', 'Total Experts', 'Wataalam Wote'),
                val: data.providers.filter((p) => p.accountCategory === 'EXPERT').length,
                accent: false,
              },
              {
                label: tx(lang, 'Total Vendeurs', 'Bateki Nyonso', 'Total Sellers', 'Wauzaji Wote'),
                val: data.providers.filter((p) => p.accountCategory === 'VENDEUR').length,
                accent: false,
              },
              { label: tx(lang, 'Total Postulants CV', 'Basɛngi Mosala CV', 'Total CV Applicants', 'Waombaji Kazi'), val: stats.activeCvsCount ?? 0, accent: false },
              { label: tx(lang, "Devis aujourd'hui", 'Ba Devis lelo', 'Quotes Today', 'Nukuu Leo'), val: stats.totalQuotesToday ?? 0, accent: false },
              { label: tx(lang, "Factures aujourd'hui", 'Ba Factures lelo', 'Invoices Today', 'Ankara Leo'), val: stats.totalInvoicesToday ?? 0, accent: false },
              {
                label: tx(lang, 'Argent total encaissé', 'Mbongo nyonso ekoti', 'Total Revenue Collected', 'Jumla ya Mapato'),
                val: formatSingleCurrency(stats.grandTotalConvertedCdf, 'CDF'),
                accent: true,
              },
              { label: tx(lang, 'Pubs actives', 'Ba Pubs ezali kosala', 'Active Ads', 'Matangazo Hai'), val: activeAdsCount, accent: false },
              { label: tx(lang, 'SOS en cours', 'SOS ya sikoyo', 'Active SOS', 'SOS Zinazoendelea'), val: openSosCount, alert: openSosCount > 0 },
              { label: tx(lang, "Nouveaux aujourd'hui", 'Bato ya sika lelo', 'New Today', 'Wapya Leo'), val: stats.newTodayCount ?? 0, accent: false },
            ].map((k) => (
              <div
                key={k.label}
                className={`rounded-2xl border p-4 shadow-sm ${
                  k.alert
                    ? 'bg-red-50 border-red-300'
                    : k.accent
                      ? 'bg-[#00C2A8]/15 border-[#00C2A8]'
                      : 'bg-white border-slate-200'
                }`}
              >
                <p className="text-[11px] font-bold text-slate-600">{k.label}</p>
                <p
                  className={`font-mono-num font-extrabold text-xl mt-1 ${
                    k.alert ? 'text-red-700' : 'text-[#071A3E]'
                  }`}
                >
                  {k.val}
                </p>
              </div>
            ))}
          </div>

          {/* RÉCEPTION AUTOMATIQUE CLIENTS (6 FLUX EN DIRECT + NOTIFICATIONS ADMIN) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-extrabold text-[#00C2A8] uppercase tracking-wider">
                  Gestion Automatique Clients &amp; Notifications
                </p>
                <h2 className="font-display font-bold text-base text-[#071A3E]">
                  6 Flux Clients Enregistrés Automatiquement (Sans Copier-Coller)
                </h2>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 font-bold">
                  Interne Admin : Actif
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg font-bold ${
                    data.notificationChannels?.emailConfigured
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  Email Resend : {data.notificationChannels?.emailConfigured ? 'Configuré' : 'Non configuré'}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg font-bold ${
                    data.notificationChannels?.whatsappConfigured
                      ? 'bg-emerald-100 text-emerald-900'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  WhatsApp API : {data.notificationChannels?.whatsappConfigured ? 'Configuré' : 'Non configuré'}
                </span>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 text-xs">
              {[
                { label: 'Inscriptions', count: nonAdminUsers.length, menuTarget: 'members' as const },
                { label: 'Commandes', count: (data.materialOrders || []).length, menuTarget: 'orders-market' as const },
                { label: 'Devis', count: (data.quotes || []).length, menuTarget: 'quotes' as const },
                {
                  label: 'Réservations Engins',
                  count:
                    (data.machineryRentals || []).length +
                    (data.waitingDemands || []).filter((d) => d.service.startsWith('Location Engin :')).length,
                  menuTarget: 'machinery' as const,
                },
                {
                  label: 'Contacts Directs',
                  count: (data.contactMessages || []).length,
                  badge: newContactMessagesCount > 0 ? `${newContactMessagesCount} nouveau(x)` : undefined,
                  menuTarget: 'assistant' as const,
                },
                {
                  label: 'Demandes Clients',
                  count:
                    (data.problemRequests || []).length +
                    (data.waitingDemands || []).length +
                    firestoreDemandes.length,
                  menuTarget: 'demandes-photo' as const,
                },
              ].map((card) => (
                <button
                  key={card.label}
                  type="button"
                  onClick={() => setMenu(card.menuTarget)}
                  className="text-left rounded-xl border border-slate-200 hover:border-[#00C2A8] bg-slate-50/70 p-3 transition-colors"
                >
                  <p className="text-[11px] font-bold text-slate-600">{card.label}</p>
                  <p className="font-mono-num font-extrabold text-xl text-[#071A3E] mt-1">{card.count}</p>
                  {card.badge && (
                    <span className="inline-block mt-1 px-1.5 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold">
                      {card.badge}
                    </span>
                  )}
                </button>
              ))}
            </div>

            {(data.adminNotifications || []).length > 0 && (
              <div className="border-t border-slate-100 pt-3 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-extrabold text-[#071A3E]">
                    Dernières Alertes Clients ({unreadNotificationsList.length} non lue(s))
                  </span>
                  {unreadNotificationsList.length > 0 && (
                    <button
                      type="button"
                      onClick={() => void handleMarkNotificationsRead()}
                      className="text-[11px] font-bold text-[#00C2A8] hover:underline"
                    >
                      Tout marquer lu
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
                  {(data.adminNotifications || []).slice(0, 6).map((n) => (
                    <button
                      key={n.id}
                      type="button"
                      onClick={() => {
                        if (!n.read) void handleMarkNotificationsRead(n.id);
                        setMenu(n.targetMenu);
                      }}
                      className={`text-left rounded-xl border p-2.5 transition-colors ${
                        n.read
                          ? 'bg-slate-50/60 border-slate-200'
                          : 'bg-emerald-50/70 border-emerald-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-[#071A3E] text-[#FFC107] text-[10px] font-black">
                          {n.type}
                        </span>
                        <span className="text-[10px] font-mono-num text-slate-500">
                          {formatDateTimeFr(n.createdAt)}
                        </span>
                      </div>
                      <p className="font-bold text-[#071A3E] mt-1">{n.title}</p>
                      <p className="text-slate-600 text-[11px] line-clamp-1">{n.summary}</p>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* GRAPHIQUES : INSCRIPTIONS PAR JOUR & DEVIS PAR JOUR */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Inscriptions par jour (7 derniers jours)', 'Bakomi na mokolo (mikolo 7)', 'Daily Signups (Last 7 Days)', 'Usajili kwa Siku (Siku 7)')}
                </h2>
                <span className="text-[11px] font-mono-num font-bold text-[#00C2A8]">
                  Total: {(data.dailySeries || []).reduce((s, d) => s + d.inscriptions, 0)}
                </span>
              </div>
              <div className="h-40 flex items-end gap-2 pt-2">
                {(data.dailySeries || []).map((pt) => {
                  const pct = Math.max(8, Math.round((pt.inscriptions / maxDailyReg) * 100));
                  return (
                    <div key={pt.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                      <span className="text-[11px] font-mono-num font-bold text-[#071A3E]">{pt.inscriptions}</span>
                      <div
                        style={{ height: `${pct}%` }}
                        className="w-full max-w-[36px] rounded-t-lg bg-[#00C2A8] transition-all"
                      />
                      <span className="text-[10px] font-mono-num text-slate-500">{pt.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Devis par jour (7 derniers jours)', 'Ba Devis na mokolo (mikolo 7)', 'Daily Quotes (Last 7 Days)', 'Nukuu kwa Siku (Siku 7)')}
                </h2>
                <span className="text-[11px] font-mono-num font-bold text-[#071A3E]">
                  Total: {(data.dailySeries || []).reduce((s, d) => s + d.quotes, 0)}
                </span>
              </div>
              <div className="h-40 flex items-end gap-2 pt-2">
                {(data.dailySeries || []).map((pt) => {
                  const pct = Math.max(8, Math.round((pt.quotes / maxDailyQuotes) * 100));
                  return (
                    <div key={pt.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                      <span className="text-[11px] font-mono-num font-bold text-[#071A3E]">{pt.quotes}</span>
                      <div
                        style={{ height: `${pct}%` }}
                        className="w-full max-w-[36px] rounded-t-lg bg-[#071A3E] transition-all"
                      />
                      <span className="text-[10px] font-mono-num text-slate-500">{pt.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* CAISSE MULTI-DEVISES + TAUX DE CHANGE */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500">{tx(lang, 'Total encaissé en CDF', 'Nyonso ekoti na CDF', 'Total Collected (CDF)', 'Jumla katika CDF')}</p>
              <p className="font-mono-num font-extrabold text-lg text-[#071A3E] mt-1">
                {formatSingleCurrency(stats.totalRevenueCdfOnly, 'CDF')}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500">{tx(lang, 'Total encaissé en $', 'Nyonso ekoti na $', 'Total Collected ($)', 'Jumla katika $')}</p>
              <p className="font-mono-num font-extrabold text-lg text-[#071A3E] mt-1">
                {formatSingleCurrency(stats.totalRevenueUsd, 'USD')}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500">{tx(lang, 'Total encaissé en €', 'Nyonso ekoti na €', 'Total Collected (€)', 'Jumla katika €')}</p>
              <p className="font-mono-num font-extrabold text-lg text-[#071A3E] mt-1">
                {formatSingleCurrency(stats.totalRevenueEur, 'EUR')}
              </p>
            </div>
          </div>

          <form
            onSubmit={handleUpdateExchangeRates}
            className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col lg:flex-row lg:items-end justify-between gap-4"
          >
            <div>
              <p className="text-xs font-extrabold text-[#071A3E] flex items-center gap-1.5">
                <ArrowRightLeft className="w-4 h-4 text-[#00C2A8]" />
                {tx(lang, 'Taux de change (USD & EUR)', 'Taux ya mbongo (USD & EUR)', 'Exchange Rates (USD & EUR)', 'Viwango vya Kubadilisha (USD & EUR)')}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {tx(lang, 'Abonnement 1 mois :', 'Abonnement sanza 1 :', '1-Month Subscription:', 'Usajili wa Mwezi 1:')} <strong>{formatTriple(data.subscriptionConfig.monthlyPriceCdf)}</strong>
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">1 $ = (CDF)</label>
                <input
                  type="number"
                  min={100}
                  value={usdRateInput}
                  onChange={(e) => setUsdRateInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-num font-bold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">1 € = (CDF)</label>
                <input
                  type="number"
                  min={100}
                  value={eurRateInput}
                  onChange={(e) => setEurRateInput(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono-num font-bold"
                />
              </div>
              <button
                type="submit"
                disabled={savingRates || isLocked('admin-save-rates')}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <BusyLabel
                  busy={savingRates || isLocked('admin-save-rates')}
                  label={tx(lang, 'Appliquer les Taux', 'Tia ba Taux', 'Apply Rates', 'Tekeleza Viwango')}
                  loadingText={tx(lang, 'Chargement...', 'Ezali kokota...', 'Loading...', 'Inapakia...')}
                />
              </button>
            </div>
          </form>

          {/* DIFFUSION DE MESSAGE À TOUT LE MONDE (ADMIN BROADCAST) */}
          <div className="bg-[#071A3E] text-white rounded-2xl p-5 space-y-4 border border-slate-800 shadow-xl">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-extrabold text-[#00C2A8] uppercase tracking-wider">{tx(lang, 'Communication Officielle', 'Liyebo ya Leta NAYOPRO', 'Official Communication', 'Mawasiliano Rasmi')}</p>
                <h3 className="font-display font-bold text-base">{tx(lang, 'Envoyer un message à tout le monde', 'Tinda sango na bato nyonso', 'Broadcast Message to Everyone', 'Tuma Ujumbe kwa Kila Mtu')}</h3>
              </div>
              <Megaphone className="w-6 h-6 text-[#FFC107]" />
            </div>
            <form onSubmit={handleSendBroadcast} className="space-y-3">
              <textarea
                rows={3}
                required
                value={broadcastInput}
                onChange={(e) => setBroadcastInput(e.target.value)}
                placeholder={tx(lang, 'Ex: Bonjour chers experts et clients NAYOPRO, nouvelle mise à jour disponible sur nayo.pro...', 'Ndakisa: Mbote na ba experts mpe ba clients nyonso ya NAYOPRO...', 'E.g., Hello dear NAYOPRO experts and clients, new update available...', 'Mf: Habari wataalam na wateja wa NAYOPRO...')}
                className="w-full rounded-xl bg-white/10 border border-white/20 p-3 text-xs text-white placeholder-white/50 focus:outline-none focus:border-[#00C2A8]"
              />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <a
                  href={buildWhatsAppLink(
                    broadcastInput || tx(lang, "Bonjour chers membres NAYOPRO, message de l'Administrateur.", 'Mbote baninga ya NAYOPRO, sango uta Administrateur.', 'Hello NAYOPRO members, message from Admin.', 'Habari wanachama wa NAYOPRO.'),
                    '+243821338794'
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 text-white font-extrabold text-xs"
                >
                  <Send className="w-3.5 h-3.5" />
                  {tx(lang, 'Diffuser via WhatsApp', 'Panzi na WhatsApp', 'Broadcast via WhatsApp', 'Tangaza kwa WhatsApp')}
                </a>
                <button
                  type="submit"
                  disabled={broadcasting || isLocked('admin-broadcast')}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold text-xs disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <BusyLabel
                    busy={broadcasting || isLocked('admin-broadcast')}
                    label={tx(lang, 'Envoyer à tout le monde', 'Tinda na bato nyonso', 'Send to Everyone', 'Tuma kwa Wote')}
                    loadingText={tx(lang, 'Chargement...', 'Ezali kotinda...', 'Sending...', 'Inatuma...')}
                    icon={<Send className="w-3.5 h-3.5" />}
                  />
                </button>
              </div>
            </form>
            {nonAdminUsers.filter((u) => Boolean(u.phone)).length > 0 && (
              <div className="pt-2 border-t border-white/15 space-y-1.5">
                <p className="text-[11px] font-bold text-slate-300">
                  {tx(lang, 'Envoi WhatsApp direct aux membres inscrits', 'Kotinda WhatsApp mbala moko na bato bakomami', 'Direct WhatsApp to registered members', 'Tuma WhatsApp moja kwa moja kwa wanachama')} ({nonAdminUsers.filter((u) => Boolean(u.phone)).length}) :
                </p>
                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                  {nonAdminUsers
                    .filter((u) => Boolean(u.phone))
                    .slice(0, 12)
                    .map((u) => (
                      <a
                        key={u.id}
                        href={buildWhatsAppLink(
                          broadcastInput.trim() || broadcastsList[0]?.message || tx(lang, `Bonjour ${u.name}, annonce officielle NAYOPRO.`, `Mbote ${u.name}, sango ya NAYOPRO.`, `Hello ${u.name}, official NAYOPRO announcement.`, `Habari ${u.name}, tangazo la NAYOPRO.`),
                          u.phone
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-emerald-600 text-[10px] font-bold text-white"
                      >
                        WhatsApp · {u.name}
                      </a>
                    ))}
                </div>
              </div>
            )}
            {broadcastsList.length > 0 && (
              <div className="pt-3 border-t border-white/15 space-y-2">
                <p className="text-[11px] font-bold text-[#00C2A8]">{tx(lang, 'Derniers messages diffusés :', 'Ba sango ya suka etindami :', 'Recent Broadcasts:', 'Matangazo ya hivi karibuni:')}</p>
                <div className="space-y-1.5 max-h-44 overflow-y-auto">
                  {broadcastsList.slice(0, 8).map((bc) => (
                    <div key={bc.id} className="bg-white/10 rounded-xl p-2.5 text-[11px] space-y-0.5">
                      <div className="flex justify-between text-slate-300 text-[10px]">
                        <span>{bc.sender}</span>
                        <span className="font-mono-num">{formatDateTimeFr(bc.createdAt)}</span>
                      </div>
                      <p className="font-medium text-white">{bc.message}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {menu === 'visitors' && (
        <div className="space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold text-[#00C2A8] uppercase tracking-wider">
                  {tx(lang, 'Visites du Site (Confidentiel Admin)', 'Visites ya Site (Admin kaka)', 'Site Visits (Admin Confidential)', 'Ziara za Tovuti (Siri ya Admin)')}
                </p>
                <h2 className="font-display font-bold text-lg text-[#071A3E]">
                  {tx(lang, 'Audience Réelle & Historique Journalier NAYOPRO', 'Bato ya Solo & Istware ya Mokolo NAYOPRO', 'Real Audience & Daily History NAYOPRO', 'Watazamaji Halisi & Historia ya Siku')}
                </h2>
              </div>
              <button
                type="button"
                disabled={isLocked('refresh-visitors')}
                onClick={() =>
                  void runLocked('refresh-visitors', async () => {
                    const fresh = await fetchVisitorStats();
                    setVisitorStats(fresh);
                    loadOverview(true);
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-extrabold disabled:opacity-60"
              >
                <BusyLabel
                  busy={isLocked('refresh-visitors')}
                  label={tx(lang, 'Actualiser les Visites', 'Bongisa ba Visites', 'Refresh Visits', 'Onyesha upya Ziara')}
                  loadingText={tx(lang, 'Chargement...', 'Ezali kokota...', 'Loading...', 'Inapakia...')}
                  icon={<RefreshCw className="w-3.5 h-3.5" />}
                />
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="p-4 rounded-2xl bg-[#071A3E] text-white">
                <p className="text-xs font-bold text-[#00C2A8]">{tx(lang, "Visites Aujourd'hui", 'Visites Lelo', 'Visits Today', 'Ziara Leo')}</p>
                <p className="font-mono-num font-extrabold text-3xl mt-1">{effectiveVisitorStats.today}</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-bold text-slate-600">{tx(lang, 'Visites Cette Semaine', 'Visites Poso oyo', 'Visits This Week', 'Ziara Wiki Hii')}</p>
                <p className="font-mono-num font-extrabold text-3xl text-[#071A3E] mt-1">{effectiveVisitorStats.thisWeek}</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-bold text-slate-600">{tx(lang, 'Visites Ce Mois', 'Visites Sanza oyo', 'Visits This Month', 'Ziara Mwezi Huu')}</p>
                <p className="font-mono-num font-extrabold text-3xl text-[#071A3E] mt-1">{effectiveVisitorStats.thisMonth}</p>
              </div>
              <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200">
                <p className="text-xs font-bold text-slate-600">{tx(lang, 'Cette Année', 'Mobu oyo', 'This Year', 'Mwaka Huu')}</p>
                <p className="font-mono-num font-extrabold text-3xl text-[#071A3E] mt-1">{effectiveVisitorStats.thisYear}</p>
              </div>
              <div className="p-4 rounded-2xl bg-[#00C2A8]/15 border border-[#00C2A8]">
                <p className="text-xs font-bold text-[#071A3E]">{tx(lang, 'Visites Totales', 'Visites Nyonso', 'Total Visits', 'Jumla ya Ziara')}</p>
                <p className="font-mono-num font-extrabold text-3xl text-[#071A3E] mt-1">{effectiveVisitorStats.total}</p>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200">
              <h3 className="font-display font-bold text-sm text-[#071A3E] mb-3">
                {tx(lang, 'Visites par jour (7 derniers jours)', 'Visites na mokolo (mikolo 7)', 'Daily Visits (Last 7 Days)', 'Ziara kwa Siku (Siku 7)')}
              </h3>
              <div className="h-44 flex items-end gap-3 pt-2">
                {effectiveVisitorStats.last7Days.map((pt) => {
                  const pct = pt.count > 0 ? Math.max(10, Math.round((pt.count / maxDailyVisitors) * 100)) : 4;
                  return (
                    <div key={pt.date} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                      <span className="text-xs font-mono-num font-bold text-[#071A3E]">{pt.count}</span>
                      <div
                        style={{ height: `${pct}%` }}
                        className={`w-full max-w-[44px] rounded-t-lg transition-all ${
                          pt.count > 0 ? 'bg-[#00C2A8]' : 'bg-slate-200'
                        }`}
                      />
                      <span className="text-[11px] font-mono-num text-slate-600">{pt.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="pt-3 border-t border-slate-200">
              <h3 className="font-display font-bold text-sm text-[#071A3E] mb-2">
                {tx(lang, 'Historique Journalier', 'Istware ya Mokolo', 'Daily History', 'Historia ya Kila Siku')} ({effectiveVisitorStats.dailyLog.length})
              </h3>
              {effectiveVisitorStats.dailyLog.length === 0 ? (
                <p className="text-xs text-slate-500">{tx(lang, 'Aucune visite enregistrée pour le moment.', 'Visite moko te sikoyo.', 'No visits recorded yet.', 'Hakuna ziara zilizorekodiwa bado.')}</p>
              ) : (
                <div className="overflow-x-auto max-h-72 border border-slate-200 rounded-xl">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-600">
                      <tr>
                        <th className="py-2.5 px-4 text-left font-bold">{tx(lang, 'Date', 'Mokolo', 'Date', 'Tarehe')}</th>
                        <th className="py-2.5 px-4 text-right font-bold">{tx(lang, 'Nombre de visites', 'Motango ya visites', 'Visit Count', 'Idadi ya Ziara')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {[...effectiveVisitorStats.dailyLog].reverse().map((row) => (
                        <tr key={row.date}>
                          <td className="py-2.5 px-4 font-mono-num font-semibold text-[#071A3E]">{row.date}</td>
                          <td className="py-2.5 px-4 text-right font-mono-num font-extrabold text-[#00C2A8]">{row.count}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          <AdminSecurityBansPanel onDataChanged={onDataChanged} />
        </div>
      )}

      {menu === 'quotes' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowArchivedQuotes((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-[#071A3E]"
              >
                {showArchivedQuotes
                  ? tx(lang, 'Masquer archivés', 'Bomba oyo ebombami', 'Hide archived', 'Ficha zilizohifadhiwa')
                  : tx(lang, 'Voir aussi archivés', 'Tala mpe oyo ebombami', 'Show archived too', 'Onyesha zilizohifadhiwa')}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateQuote((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              {tx(lang, 'Créer un Devis', 'Sala Devis', 'Create Quote', 'Unda Nukuu')}
            </button>
          </div>

          {showCreateQuote && (
            <form onSubmit={handleCreateQuoteSubmit} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="font-display font-bold text-sm text-[#071A3E]">{tx(lang, 'Nouveau Devis Admin', 'Devis ya Sika Admin', 'New Admin Quote', 'Nukuu Mpya ya Admin')}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                <select
                  value={newQuoteClientId}
                  onChange={(e) => setNewQuoteClientId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="">{tx(lang, 'Client (optionnel)', 'Client (soki olingi)', 'Client (optional)', 'Mteja (hiari)')}</option>
                  {nonAdminUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.matricule || u.phone})
                    </option>
                  ))}
                </select>
                <select
                  required
                  value={newQuoteProviderId}
                  onChange={(e) => setNewQuoteProviderId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="">{tx(lang, 'Choisir Prestataire *', 'Pona Expert *', 'Choose Provider *', 'Chagua Mtoa Huduma *')}</option>
                  {data.providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.profession})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={newQuoteService}
                  onChange={(e) => setNewQuoteService(e.target.value)}
                  placeholder={tx(lang, 'Service *', 'Mosala *', 'Service *', 'Huduma *')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="number"
                  min={0}
                  value={newQuoteAmount}
                  onChange={(e) => setNewQuoteAmount(e.target.value)}
                  placeholder={tx(lang, 'Montant CDF', 'Motango CDF', 'Amount CDF', 'Kiasi CDF')}
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
              <input
                type="text"
                value={newQuoteDesc}
                onChange={(e) => setNewQuoteDesc(e.target.value)}
                placeholder={tx(lang, 'Description du travail...', 'Ndimbola ya mosala...', 'Work description...', 'Maelezo ya kazi...')}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-extrabold">
                {tx(lang, 'Enregistrer Devis', 'Bomba Devis', 'Save Quote', 'Hifadhi Nukuu')}
              </button>
            </form>
          )}

          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                    <th className="py-3 px-4">{tx(lang, 'Numéro', 'Numéro', 'Number', 'Nambari')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Demandeur (Client)', 'Mosɛngi (Client)', 'Client', 'Mteja')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Prestataire', 'Expert', 'Provider', 'Mtoa Huduma')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Service', 'Mosala', 'Service', 'Huduma')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Montant', 'Motango', 'Amount', 'Kiasi')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Date & Statut', 'Mokolo & Statut', 'Date & Status', 'Tarehe & Hali')}</th>
                    <th className="py-3 px-4 text-right">{tx(lang, 'Actions', 'Misala', 'Actions', 'Vitendo')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredQuotes.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-slate-500">
                        {tx(lang, 'Aucun devis enregistré.', 'Devis moko te.', 'No quotes recorded.', 'Hakuna nukuu.')}
                      </td>
                    </tr>
                  ) : (
                    filteredQuotes.map((q) => (
                      <tr key={q.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono-num font-extrabold text-[#071A3E] whitespace-nowrap">
                          {q.quoteNumber}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{q.clientName}</p>
                          <p className="text-[11px] text-slate-500 font-mono-num">
                            {q.clientMatricule} · {q.clientPhone}
                          </p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{q.providerName}</p>
                          <p className="text-[11px] text-slate-500 font-mono-num">
                            {q.providerMatricule || '-'}
                            {data.providers.find((p) => p.id === q.providerId)?.phone
                              ? ` · ${data.providers.find((p) => p.id === q.providerId)?.phone}`
                              : ''}
                          </p>
                        </td>
                        <td className="py-3 px-4">{q.service}</td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {q.proposal?.totalCdf ? (
                            <MultiPrice amountCdf={q.proposal.totalCdf} size="xs" />
                          ) : Number(q.budgetCdf) > 0 ? (
                            <MultiPrice amountCdf={Number(q.budgetCdf)} size="xs" />
                          ) : (
                            q.budgetCdf || tx(lang, 'En attente prix', 'Ekozela talo', 'Awaiting price', 'Inasubiri bei')
                          )}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-[11px] text-[#071A3E]">
                            {q.status}
                          </span>
                          <p className="text-[11px] text-slate-500 font-mono-num mt-1">
                            {new Date(q.createdAt).toLocaleDateString('fr-FR')}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setQuoteDetailModal(q)}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-[11px] font-bold text-[#071A3E]"
                            >
                              {tx(lang, 'VOIR LE DEVIS', 'TALA DEVIS', 'VIEW QUOTE', 'TAZAMA NUKUU')}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleConvertQuoteToInvoice(q)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] text-[11px] font-extrabold"
                            >
                              {tx(lang, 'TRANSFORMER EN FACTURE', 'KOMA FACTURE', 'CONVERT TO INVOICE', 'BADILI KUWA ANKARA')}
                            </button>
                            <button
                              type="button"
                              disabled={isLocked(`dl-quote-${q.id}`)}
                              onClick={() =>
                                void runLocked(
                                  `dl-quote-${q.id}`,
                                  () => {
                                    downloadHtmlDocument(
                                      buildOfficialQuoteHtml(q, settingsForm),
                                      `${q.quoteNumber || q.id}.html`
                                    );
                                  },
                                  { minSpinnerMs: 280 }
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#071A3E] text-white text-[11px] font-bold disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                              <BusyLabel
                                busy={isLocked(`dl-quote-${q.id}`)}
                                label="PDF / HTML"
                                loadingText={tx(lang, 'Chargement...', 'Ezali kokota...', 'Loading...', 'Inapakia...')}
                                icon={<Download className="w-3 h-3" />}
                              />
                            </button>
                            <a
                              href={buildWhatsAppLink(
                                `Devis officiel NAYOPRO ${q.quoteNumber || q.id} · Service: ${q.service} · Client: ${q.clientName}`,
                                q.clientPhone
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-extrabold"
                            >
                              WHATSAPP
                            </a>
                            <button
                              type="button"
                              onClick={() => setQuotePhotosModal(q)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-100 text-[11px] font-bold text-slate-800"
                            >
                              {tx(lang, 'PHOTOS', 'BAPHOTO', 'PHOTOS', 'PICHA')} ({q.photosDataUrls?.length || 0})
                            </button>
                            <button
                              type="button"
                              onClick={() => setQuoteCallPairModal(q)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-200 text-[#071A3E] text-[11px] font-extrabold"
                            >
                              {tx(lang, 'APPELER LES 2', 'BENGA BABALE', 'CALL BOTH', 'PIGA WOTE 2')}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                void api.adminArchiveQuote(q.id, !q.archived).then(() => {
                                  setActionNotice(q.archived ? tx(lang, 'Devis restauré.', 'Devis ezongi.', 'Quote restored.', 'Nukuu imerejeshwa.') : tx(lang, 'Devis archivé.', 'Devis ebombami.', 'Quote archived.', 'Nukuu imehifadhiwa.'));
                                  loadOverview();
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-950 text-[11px] font-bold"
                            >
                              <Archive className="w-3 h-3" />
                              {q.archived ? tx(lang, 'Restaurer', 'Zongisa', 'Restore', 'Rejesha') : tx(lang, 'ARCHIVER', 'BOMBA', 'ARCHIVE', 'HIFADHI')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {menu === 'invoices' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500">{tx(lang, "Factures Aujourd'hui", 'Factures Lelo', 'Invoices Today', 'Ankara Leo')}</p>
              <p className="font-mono-num font-extrabold text-lg text-[#071A3E] mt-1">
                {formatSingleCurrency(invoiceTotals.todayCdf, 'CDF')}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <p className="text-[11px] font-semibold text-slate-500">{tx(lang, 'Factures 7 Derniers Jours', 'Factures Mikolo 7', 'Invoices Last 7 Days', 'Ankara Siku 7')}</p>
              <p className="font-mono-num font-extrabold text-lg text-[#071A3E] mt-1">
                {formatSingleCurrency(invoiceTotals.weekCdf, 'CDF')}
              </p>
            </div>
            <div className="bg-[#00C2A8]/15 rounded-2xl border border-[#00C2A8] p-4">
              <p className="text-[11px] font-extrabold text-[#071A3E]">{tx(lang, 'Factures Ce Mois', 'Factures Sanza oyo', 'Invoices This Month', 'Ankara Mwezi Huu')}</p>
              <p className="font-mono-num font-extrabold text-lg text-[#071A3E] mt-1">
                {formatSingleCurrency(invoiceTotals.monthCdf, 'CDF')}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setShowArchivedInvoices((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold text-[#071A3E]"
              >
                {showArchivedInvoices ? tx(lang, 'Masquer archivées', 'Bomba oyo ebombami', 'Hide archived', 'Ficha zilizohifadhiwa') : tx(lang, 'Voir factures archivées', 'Tala factures ebombami', 'View archived invoices', 'Tazama ankara zilizohifadhiwa')}
              </button>
              <button
                type="button"
                onClick={() => setShowInvoiceTemplateEditor((v) => !v)}
                className="px-3.5 py-2 rounded-xl bg-white border border-slate-300 text-xs font-bold text-[#071A3E]"
              >
                {showInvoiceTemplateEditor ? tx(lang, 'Fermer Modèle Officiel', 'Kanga Modèle', 'Close Official Template', 'Funga Kiolezo') : tx(lang, 'Logo, Adresse & Cachet Facture', 'Logo, Adresi & Cachet Facture', 'Invoice Logo, Address & Stamp', 'Nembo, Anwani & Muhuri')}
              </button>
            </div>
            <button
              type="button"
              onClick={() => setShowCreateInvoice((v) => !v)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              {tx(lang, 'Créer une Facture', 'Sala Facture', 'Create Invoice', 'Unda Ankara')}
            </button>
          </div>

          {showInvoiceTemplateEditor && (
            <form onSubmit={handleSaveSettings} className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Modèle Facture & Devis Officiels (Logo + Cachet + Coordonnées)', 'Modèle Facture & Devis ya Leta (Logo + Cachet)', 'Official Invoice & Quote Template', 'Kiolezo Rasmi cha Ankara & Nukuu')}
                </h3>
                <button
                  type="submit"
                  disabled={savingSettings}
                  className="px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                >
                  {savingSettings ? tx(lang, 'Sauvegarde...', 'Ezali kobomba...', 'Saving...', 'Inahifadhi...') : tx(lang, 'Enregistrer Modèle', 'Bomba Modèle', 'Save Template', 'Hifadhi Kiolezo')}
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  value={settingsForm.invoiceCompanyName || ''}
                  onChange={(e) => setSettingsForm({ ...settingsForm, invoiceCompanyName: e.target.value })}
                  placeholder={tx(lang, 'Nom entreprise (ex. NAYOPRO RDC)', 'Kombo ya entreprise', 'Company name (e.g. NAYOPRO DRC)', 'Jina la kampuni')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={settingsForm.invoiceAddress || ''}
                  onChange={(e) => setSettingsForm({ ...settingsForm, invoiceAddress: e.target.value })}
                  placeholder={tx(lang, 'Adresse officielle Kinshasa / RDC', 'Adresi ya Kinshasa / RDC', 'Official Address Kinshasa / DRC', 'Anwani Rasmi')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={settingsForm.invoiceWhatsapp || ''}
                  onChange={(e) => setSettingsForm({ ...settingsForm, invoiceWhatsapp: e.target.value })}
                  placeholder={tx(lang, 'WhatsApp officiel sur facture', 'WhatsApp na facture', 'Official WhatsApp on invoice', 'WhatsApp kwenye ankara')}
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="text"
                  value={settingsForm.invoiceSignatureLabel || ''}
                  onChange={(e) => setSettingsForm({ ...settingsForm, invoiceSignatureLabel: e.target.value })}
                  placeholder={tx(lang, 'Libellé signature / cachet', 'Makomi ya cachet', 'Signature / stamp label', 'Maandishi ya muhuri')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <label className="rounded-xl border border-dashed border-slate-300 px-3 py-2 inline-flex items-center gap-2 cursor-pointer bg-slate-50 font-bold">
                  <Upload className="w-4 h-4 text-[#00C2A8]" />
                  <span>{settingsForm.invoiceStampDataUrl ? tx(lang, 'Cachet officiel importé ✓', 'Cachet etiami ✓', 'Official stamp uploaded ✓', 'Muhuri umepakiwa ✓') : tx(lang, 'Importer image Cachet / Tampon (optionnel)', 'Tia photo ya Cachet (soki olingi)', 'Upload Stamp image (optional)', 'Pakia picha ya Muhuri')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) =>
                      readFileAsDataUrlWithNotice(
                        e.target.files?.[0] || null,
                        1_500_000,
                        (url) => setSettingsForm({ ...settingsForm, invoiceStampDataUrl: url }),
                        (msg) => setActionNotice(msg)
                      )
                    }
                  />
                </label>
                {settingsForm.invoiceStampDataUrl && (
                  <img
                    src={settingsForm.invoiceStampDataUrl}
                    alt="Aperçu cachet"
                    className="h-12 object-contain rounded-lg border border-slate-200 p-1 bg-white"
                  />
                )}
              </div>
            </form>
          )}

          {showCreateInvoice && (
            <form onSubmit={handleCreateInvoiceSubmit} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
              <h3 className="font-display font-bold text-sm text-[#071A3E]">{tx(lang, 'Nouvelle Facture NAYO-FAC', 'Facture ya Sika NAYO-FAC', 'New NAYO-FAC Invoice', 'Ankara Mpya')}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
                <select
                  value={newInvClientId}
                  onChange={(e) => setNewInvClientId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="">{tx(lang, 'Payeur (optionnel)', 'Mofuti (soki olingi)', 'Payer (optional)', 'Mlipaji (hiari)')}</option>
                  {nonAdminUsers.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} ({u.matricule || u.phone})
                    </option>
                  ))}
                </select>
                <select
                  required
                  value={newInvProviderId}
                  onChange={(e) => setNewInvProviderId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="">{tx(lang, 'Bénéficiaire *', 'Mozwi *', 'Recipient *', 'Mpokeaji *')}</option>
                  {data.providers.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={newInvService}
                  onChange={(e) => setNewInvService(e.target.value)}
                  placeholder={tx(lang, 'Service / Article *', 'Mosala / Eloko *', 'Service / Item *', 'Huduma / Bidhaa *')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="number"
                  min={1}
                  value={newInvQty}
                  onChange={(e) => setNewInvQty(e.target.value)}
                  placeholder={tx(lang, 'Qté', 'Motango', 'Qty', 'Idadi')}
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="number"
                  min={1}
                  required
                  value={newInvAmount}
                  onChange={(e) => setNewInvAmount(e.target.value)}
                  placeholder={tx(lang, 'Total CDF *', 'Nyonso CDF *', 'Total CDF *', 'Jumla CDF *')}
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <select
                  value={newInvMode}
                  onChange={(e) => setNewInvMode(e.target.value as typeof newInvMode)}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  <option value="Mobile Money">Mobile Money</option>
                  <option value="Espèces">{tx(lang, 'Espèces', 'Mbongo na maboko', 'Cash', 'Taslimu')}</option>
                  <option value="Transfert Bancaire">{tx(lang, 'Transfert Bancaire', 'Banque', 'Bank Transfer', 'Benki')}</option>
                </select>
              </div>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-extrabold">
                {tx(lang, 'Créer la Facture', 'Sala Facture', 'Create Invoice', 'Unda Ankara')}
              </button>
            </form>
          )}

          {/* Tableau Factures */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold text-slate-600">
                    <th className="py-3 px-4">{tx(lang, 'Numéro Facture', 'Numéro Facture', 'Invoice No.', 'Namba ya Ankara')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Payeur (Client)', 'Mofuti (Client)', 'Payer (Client)', 'Mlipaji')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Bénéficiaire', 'Mozwi', 'Provider', 'Mpokeaji')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Montant & Mode', 'Motango & Ndenge', 'Amount & Method', 'Kiasi & Njia')}</th>
                    <th className="py-3 px-4">{tx(lang, 'Photo Fin / Date', 'Photo Suka / Mokolo', 'Completion Photo / Date', 'Picha / Tarehe')}</th>
                    <th className="py-3 px-4 text-right">{tx(lang, 'Actions', 'Misala', 'Actions', 'Vitendo')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {filteredInvoices.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-8 text-center text-slate-500">
                        {tx(lang, 'Aucune facture enregistrée.', 'Facture moko te.', 'No invoices recorded.', 'Hakuna ankara.')}
                      </td>
                    </tr>
                  ) : (
                    filteredInvoices.map((inv) => (
                      <tr key={inv.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-mono-num font-extrabold text-[#071A3E]">
                          {inv.invoiceNumber}
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{inv.clientName}</p>
                          <p className="text-[11px] text-slate-500 font-mono-num">{inv.clientMatricule}</p>
                        </td>
                        <td className="py-3 px-4">
                          <p className="font-bold text-slate-900">{inv.providerName}</p>
                          <p className="text-[11px] text-slate-500">{inv.service}</p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span className="font-mono-num font-bold text-[#071A3E]">
                            {formatSingleCurrency(inv.amountCdf, 'CDF')}
                          </span>
                          <p className="text-[11px] text-slate-500 mt-0.5">{inv.paymentMethod || 'Mobile Money'}</p>
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          {inv.afterPhotos && inv.afterPhotos.length > 0 && (
                            <span className="inline-block px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-bold mr-1">
                              {tx(lang, 'Photo travail ✓', 'Photo ya mosala ✓', 'Work photo ✓', 'Picha ya kazi ✓')}
                            </span>
                          )}
                          <p className="text-[11px] text-slate-500 font-mono-num">
                            {new Date(inv.createdAt).toLocaleDateString('fr-FR')}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="flex flex-wrap justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => setInvoicePdfModal(inv)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#071A3E] text-white text-[11px] font-bold"
                            >
                              {tx(lang, 'VOIR FACTURE PDF', 'TALA FACTURE PDF', 'VIEW PDF INVOICE', 'TAZAMA PDF')}
                            </button>
                            <button
                              type="button"
                              disabled={isLocked(`dl-inv-${inv.id}`)}
                              onClick={() =>
                                void runLocked(
                                  `dl-inv-${inv.id}`,
                                  () => downloadInvoiceHtml(inv),
                                  { minSpinnerMs: 280 }
                                )
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] text-[11px] font-extrabold disabled:opacity-60 disabled:cursor-not-allowed"
                            >
                              <BusyLabel
                                busy={isLocked(`dl-inv-${inv.id}`)}
                                label={tx(lang, 'TÉLÉCHARGER', 'ZWA', 'DOWNLOAD', 'PAKUA')}
                                loadingText={tx(lang, 'Chargement...', 'Ezali kokota...', 'Loading...', 'Inapakia...')}
                                icon={<Download className="w-3 h-3" />}
                              />
                            </button>
                            <a
                              href={buildWhatsAppLink(
                                `Facture officielle NAYOPRO ${inv.invoiceNumber}\nClient : ${inv.clientName}\nService : ${inv.service}\nTotal : ${formatSingleCurrency(inv.amountCdf, 'CDF')}\nMode : ${inv.paymentMethod}`,
                                inv.clientPhone
                              )}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-[11px] font-extrabold"
                            >
                              WHATSAPP
                            </a>
                            <button
                              type="button"
                              onClick={() =>
                                void api.adminArchiveInvoice(inv.id, !inv.archived).then(() => {
                                  setActionNotice(inv.archived ? tx(lang, 'Facture restaurée.', 'Facture ezongi.', 'Invoice restored.', 'Ankara imerejeshwa.') : tx(lang, 'Facture archivée.', 'Facture ebombami.', 'Invoice archived.', 'Ankara imehifadhiwa.'));
                                  loadOverview();
                                })
                              }
                              className="px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-950 text-[11px] font-bold"
                            >
                              {inv.archived ? tx(lang, 'Restaurer', 'Zongisa', 'Restore', 'Rejesha') : tx(lang, 'ARCHIVER', 'BOMBA', 'ARCHIVE', 'HIFADHI')}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Paiements Abonnements reçus */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
            <h2 className="font-display font-bold text-base text-[#071A3E]">
              {tx(lang, 'Paiements Abonnements & Reçus', 'Mafuti ya Abonnements & Ba Reçus', 'Subscription Payments & Receipts', 'Malipo ya Usajili & Risiti')} ({data.payments.length})
            </h2>
            <div className="space-y-2">
              {data.payments.map((pay) => {
                const prov = data.providers.find((p) => p.id === pay.providerId);
                return (
                  <div
                    key={pay.id}
                    className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-slate-900">
                        {pay.providerName} · {formatSingleCurrency(pay.paidAmount ?? pay.amountCdf, pay.currency ?? 'CDF')} ({pay.operator})
                      </p>
                      <p className="text-slate-500 font-mono-num">
                        {tx(lang, 'Réf:', 'Réf:', 'Ref:', 'Kumb:')} {pay.transactionRef} · {tx(lang, 'Reçu:', 'Reçu:', 'Receipt:', 'Risiti:')} {pay.receiptCode} · {tx(lang, 'Statut:', 'Statut:', 'Status:', 'Hali:')} <strong>{pay.status}</strong>
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      {prov && (
                        <button
                          type="button"
                          onClick={() =>
                            setProofModalProvider({
                              provider: prov,
                              payments: data.payments.filter((p) => p.providerId === prov.id),
                            })
                          }
                          className="px-3 py-1.5 rounded-lg border border-slate-300 font-bold text-[#071A3E]"
                        >
                          {tx(lang, 'VOIR PREUVE', 'TALA PREUVE', 'VIEW PROOF', 'TAZAMA UTHIBITISHO')}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {menu === 'orders-market' && (() => {
        const orders = (data.materialOrders || []).filter((o) => {
          if (orderStatusFilter !== 'ALL' && o.status !== orderStatusFilter) return false;
          return matchesSearch([o.orderNumber, o.clientName, o.clientPhone, o.clientMatricule, o.materialName, o.commune]);
        });
        const statusColor = (st: MaterialOrderStatus) => {
          if (st === 'LIVRÉE' || st === 'Confirmée') return 'bg-emerald-100 text-emerald-900 border-emerald-300';
          if (st === 'EN LIVRAISON') return 'bg-sky-100 text-sky-900 border-sky-300';
          if (st === 'EN PRÉPARATION') return 'bg-indigo-100 text-indigo-900 border-indigo-300';
          if (st === 'ANNULÉE') return 'bg-red-100 text-red-900 border-red-300';
          return 'bg-amber-100 text-amber-950 border-amber-300';
        };
        return (
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
                  <Package className="w-5 h-5 text-[#00C2A8]" />
                  {tx(lang, 'Gestion des Commandes Matériaux', 'Bokambi ba Commandes ya Biloko', 'Material Orders Management', 'Usimamizi wa Maagizo ya Vifaa')} ({orders.length})
                </h2>
                <p className="text-xs text-slate-500">
                  {tx(lang, 'Suivi en temps réel · Alerte WhatsApp automatique · Mise à jour livraison en 1 clic.', 'Botali ya sikoyo · Sango WhatsApp · Kobongisa livraison mbala moko.', 'Live tracking · Auto WhatsApp alert · 1-click delivery update.', 'Ufuatiliaji wa moja kwa moja · Tahadhari za WhatsApp.')}
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {(['ALL', 'EN ATTENTE', 'EN PRÉPARATION', 'EN LIVRAISON', 'LIVRÉE', 'ANNULÉE'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setOrderStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-xl font-extrabold border ${
                      orderStatusFilter === st
                        ? 'bg-[#071A3E] text-white border-[#071A3E]'
                        : 'bg-slate-50 text-[#071A3E] border-slate-200'
                    }`}
                  >
                    {st === 'ALL' ? tx(lang, 'TOUTES', 'NYONSO', 'ALL', 'ZOTE') : st}
                  </button>
                ))}
              </div>
            </div>

            {orders.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                {tx(lang, 'Aucune commande matériaux dans ce filtre.', 'Commande moko te awa.', 'No material orders in this filter.', 'Hakuna agizo katika kichujio hiki.')}
              </div>
            ) : (
              <div className="space-y-3">
                {orders.map((ord) => (
                  <div key={ord.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 text-xs shadow-sm">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num font-extrabold text-sm text-[#071A3E]">
                            {ord.orderNumber || ord.id}
                          </span>
                          <span className={`px-2.5 py-0.5 rounded-lg border font-extrabold text-[10px] ${statusColor(ord.status)}`}>
                            {ord.status}
                          </span>
                          <span className="text-[11px] text-slate-500 font-mono-num">
                            {formatDateTimeFr(ord.createdAt)}
                          </span>
                        </div>
                        <p className="font-bold text-slate-900">
                          {ord.materialName} · {tx(lang, 'Qté', 'Motango', 'Qty', 'Idadi')} : {ord.quantity} × {formatSingleCurrency(ord.unitPriceCdf, 'CDF')} ={' '}
                          <strong className="text-[#071A3E]">{formatSingleCurrency(ord.totalCdf, 'CDF')}</strong>
                        </p>
                        <p className="text-slate-600">
                          {tx(lang, 'Client', 'Client', 'Client', 'Mteja')} : <strong>{ord.clientName}</strong> ({ord.clientMatricule || tx(lang, 'Invité', 'Mopaya', 'Guest', 'Mgeni')}) · {tx(lang, 'Tél', 'Tél', 'Phone', 'Simu')} :{' '}
                          <span className="font-mono-num">{ord.clientPhone}</span> · {ord.province || 'Kinshasa'} / {ord.commune}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <select
                          value={ord.status}
                          onChange={(e) => void handleUpdateMaterialOrderStatus(ord, e.target.value as MaterialOrderStatus)}
                          className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 font-bold text-[#071A3E]"
                        >
                          <option value="EN ATTENTE">{tx(lang, 'EN ATTENTE', 'EKOZELA', 'PENDING', 'INASUBIRI')}</option>
                          <option value="EN PRÉPARATION">{tx(lang, 'EN PRÉPARATION', 'BAKO BONGISA', 'PREPARING', 'INATAYARISHWA')}</option>
                          <option value="EN LIVRAISON">{tx(lang, 'EN LIVRAISON', 'NA NZELA', 'DELIVERING', 'INASAFIRISHWA')}</option>
                          <option value="LIVRÉE">{tx(lang, 'LIVRÉE', 'EKOMI', 'DELIVERED', 'IMEWASILISHWA')}</option>
                          <option value="ANNULÉE">{tx(lang, 'ANNULÉE', 'EKATAMI', 'CANCELLED', 'IMEGHAIRIWA')}</option>
                        </select>
                        <button
                          type="button"
                          onClick={() => setOrderDetailModal(ord)}
                          className="px-2.5 py-1.5 rounded-xl border border-slate-300 font-bold text-[#071A3E]"
                        >
                          {tx(lang, 'VOIR', 'TALA', 'VIEW', 'TAZAMA')}
                        </button>
                        <a
                          href={`tel:${ord.clientPhone.replace(/[^\d+]/g, '')}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#071A3E] text-white font-bold"
                        >
                          <Phone className="w-3 h-3 text-[#00C2A8]" />
                          {tx(lang, 'APPELER CLIENT', 'BENGA CLIENT', 'CALL CLIENT', 'PIGA MTEJA')}
                        </a>
                        <a
                          href={buildWhatsAppLink(
                            ord.whatsappAlertMessage ||
                              `Bonjour ${ord.clientName}, suivi de votre commande ${ord.orderNumber || ord.id} (${ord.materialName}) : statut ${ord.status}.`,
                            ord.clientPhone
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold"
                        >
                          WHATSAPP
                        </a>
                        {ord.status !== 'LIVRÉE' && (
                          <button
                            type="button"
                            onClick={() => void handleUpdateMaterialOrderStatus(ord, 'LIVRÉE')}
                            className="px-2.5 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                          >
                            {tx(lang, 'MARQUER LIVRÉE', 'EKOMI', 'MARK DELIVERED', 'WEKA IMEFIKA')}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })()}

      {menu === 'machinery' && (() => {
        const fleet = data.machineryFleet || [];
        const rentals = data.machineryRentals || [];
        const alerts = data.machineryExpiryAlerts || [];
        return (
          <div className="space-y-5">
            {alerts.length > 0 && (
              <div className="rounded-2xl bg-amber-50 border border-amber-300 p-4 space-y-2 text-xs">
                <p className="font-extrabold text-amber-950 flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-amber-700" />
                  {tx(lang, 'Location se termine demain', 'Location ekosila lobi', 'Rental ending tomorrow', 'Ukodishaji unakwisha kesho')} ({alerts.length})
                </p>
                {alerts.map((al) => (
                  <p key={al.rentalId} className="text-amber-950 font-semibold">
                    • {al.message} — {tx(lang, 'Client', 'Client', 'Client', 'Mteja')} : {al.clientName} ({al.rentalNumber})
                  </p>
                ))}
              </div>
            )}

            <form onSubmit={handleCreateMachinery} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
              <h2 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
                <Truck className="w-5 h-5 text-[#00C2A8]" />
                {tx(lang, 'Ajouter un Engin BTP (Grue, Bétonnière, Camion Benne, Tracteur...)', 'Bakisa Engin BTP (Grue, Bétonnière, Camion, Tracteur...)', 'Add Construction Equipment (Crane, Mixer, Dump Truck, Tractor...)', 'Ongeza Mtambo wa Ujenzi')}
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <input
                  type="text"
                  required
                  value={newMachName}
                  onChange={(e) => setNewMachName(e.target.value)}
                  placeholder={tx(lang, "Nom de l'engin (ex. Camion Benne 20T) *", 'Kombo ya engin *', 'Equipment name (e.g. Dump Truck 20T) *', 'Jina la mtambo *')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <select
                  value={newMachCategory}
                  onChange={(e) => setNewMachCategory(e.target.value as MachineryItem['category'])}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="Grue">{tx(lang, 'Grue', 'Grue', 'Crane', 'Kreni')}</option>
                  <option value="Bétonnière">{tx(lang, 'Bétonnière', 'Bétonnière', 'Concrete Mixer', 'Kichanganya Zege')}</option>
                  <option value="Camion Benne">{tx(lang, 'Camion Benne', 'Camion Benne', 'Dump Truck', 'Lori la Mchanga')}</option>
                  <option value="Tracteur">{tx(lang, 'Tracteur', 'Tracteur', 'Tractor', 'Trekta')}</option>
                  <option value="Groupe Électrogène">{tx(lang, 'Groupe Électrogène', 'Groupe', 'Generator', 'Jenereta')}</option>
                  <option value="Autre Engin">{tx(lang, 'Autre Engin', 'Engin mosusu', 'Other Equipment', 'Mtambo Mwingine')}</option>
                </select>
                <input
                  type="number"
                  required
                  min={1000}
                  value={newMachDayPrice}
                  onChange={(e) => setNewMachDayPrice(e.target.value)}
                  placeholder={tx(lang, 'Prix / Jour (CDF) *', 'Talo / Mokolo (CDF) *', 'Price / Day (CDF) *', 'Bei / Siku (CDF) *')}
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <input
                  type="number"
                  min={0}
                  value={newMachHourPrice}
                  onChange={(e) => setNewMachHourPrice(e.target.value)}
                  placeholder={tx(lang, 'Prix / Heure (CDF)', 'Talo / Ngonga (CDF)', 'Price / Hour (CDF)', 'Bei / Saa (CDF)')}
                  className="rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
                <select
                  value={newMachProvince}
                  onChange={(e) => {
                    setNewMachProvince(e.target.value);
                    setNewMachCommune((DRC_PROVINCE_CITIES[e.target.value] || ['Centre-Ville'])[0]);
                  }}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  {DRC_PROVINCES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newMachCommune}
                  onChange={(e) => setNewMachCommune(e.target.value)}
                  placeholder={tx(lang, 'Commune', 'Komini', 'Municipality', 'Wilaya')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <input
                  type="text"
                  value={newMachDesc}
                  onChange={(e) => setNewMachDesc(e.target.value)}
                  placeholder={tx(lang, 'Capacité / Carburant / Détails', 'Makasi / Essence / Détails', 'Capacity / Fuel / Details', 'Uwezo / Mafuta / Maelezo')}
                  className="rounded-xl border border-slate-300 px-3 py-2"
                />
                <label className="rounded-xl border border-dashed border-slate-300 px-3 py-2 flex items-center gap-2 cursor-pointer bg-slate-50">
                  <Upload className="w-4 h-4 text-[#00C2A8]" />
                  <span>{newMachPhoto ? tx(lang, 'Photo engin chargée ✓', 'Photo engin etiami ✓', 'Photo uploaded ✓', 'Picha imepakiwa ✓') : tx(lang, 'Photo réelle engin', 'Photo ya solo ya engin', 'Real equipment photo', 'Picha halisi ya mtambo')}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const url = await compressImageFile(f, 960, 0.8);
                      setNewMachPhoto(url);
                    }}
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 font-bold text-[#071A3E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newMachOperator}
                    onChange={(e) => setNewMachOperator(e.target.checked)}
                    className="accent-[#00C2A8]"
                  />
                  {tx(lang, 'Chauffeur / Opérateur inclus', 'Shofele / Opérateur akotisami', 'Driver / Operator included', 'Dereva / Mwendeshaji amejumuishwa')}
                </label>
                <button
                  type="submit"
                  disabled={creatingMach}
                  className="px-5 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                >
                  {creatingMach ? tx(lang, 'Ajout...', 'Ezali kobakisa...', 'Adding...', 'Inaongeza...') : tx(lang, '+ Ajouter Engin', '+ Bakisa Engin', '+ Add Equipment', '+ Ongeza Mtambo')}
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {fleet.map((eng) => {
                const badgeCls =
                  eng.status === 'DISPO'
                    ? 'bg-emerald-100 text-emerald-900'
                    : eng.status === 'LOUÉ'
                      ? 'bg-amber-100 text-amber-950'
                      : 'bg-red-100 text-red-900';
                return (
                  <div key={eng.id} className="bg-white rounded-2xl border border-slate-200 overflow-hidden flex flex-col text-xs shadow-sm">
                    {eng.photoDataUrl ? (
                      <img src={eng.photoDataUrl} alt={eng.name} className="w-full h-36 object-cover bg-slate-100" />
                    ) : (
                      <div className="w-full h-24 bg-[#071A3E] text-white flex items-center justify-center font-display font-bold">
                        {eng.category} · NAYOPRO BTP
                      </div>
                    )}
                    <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-bold text-[#071A3E] text-sm">{eng.name}</span>
                          <span className={`px-2 py-0.5 rounded-md font-extrabold text-[10px] ${badgeCls}`}>{eng.status}</span>
                        </div>
                        <p className="text-slate-500">
                          {eng.category} · {eng.province} / {eng.commune} {eng.operatorIncluded ? tx(lang, '· Opérateur inclus', '· Shofele akotisami', '· Operator included', '· Dereva yupo') : ''}
                        </p>
                        <p className="font-mono-num font-extrabold text-[#071A3E]">
                          {formatSingleCurrency(eng.pricePerDayCdf, 'CDF')} / {tx(lang, 'jour', 'mokolo', 'day', 'siku')} · {formatSingleCurrency(eng.pricePerHourCdf, 'CDF')} / h
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100">
                        <button
                          type="button"
                          onClick={() => {
                            setRentError(null);
                            setRentTargetMach(eng);
                          }}
                          className="px-3 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                        >
                          {tx(lang, 'LOUER', 'FUTISA', 'RENT', 'KODISHA')}
                        </button>
                        <button
                          type="button"
                          onClick={() => setCalendarMach(eng)}
                          className="px-3 py-1.5 rounded-xl bg-[#071A3E] text-white font-bold"
                        >
                          {tx(lang, 'VOIR CALENDRIER', 'TALA CALENDRIER', 'VIEW CALENDAR', 'TAZAMA KALENDA')}
                        </button>
                        <select
                          value={eng.status}
                          onChange={(e) =>
                            void api.adminUpdateMachinery(eng.id, { status: e.target.value as MachineryStatus }).then(() => {
                              loadOverview();
                              onDataChanged();
                            })
                          }
                          className="rounded-xl border border-slate-300 px-2 py-1 text-[11px] font-bold bg-white"
                        >
                          <option value="DISPO">{tx(lang, 'DISPO', 'AZALI', 'AVAILABLE', 'INAPATIKANA')}</option>
                          <option value="LOUÉ">{tx(lang, 'LOUÉ', 'EFUTAMI', 'RENTED', 'IMEKODISHWA')}</option>
                          <option value="EN MAINTENANCE">{tx(lang, 'EN MAINTENANCE', 'BONGISAMI', 'MAINTENANCE', 'MATENGENEZO')}</option>
                        </select>
                        <button
                          type="button"
                          onClick={() =>
                            void api.adminDeleteMachinery(eng.id).then(() => {
                              loadOverview();
                              onDataChanged();
                            })
                          }
                          className="px-2.5 py-1.5 rounded-xl bg-red-50 text-red-700 font-bold"
                        >
                          {tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {(() => {
              const pendingMachineryRequests = (data.waitingDemands || []).filter((d) =>
                d.service.startsWith('Location Engin :')
              );
              if (pendingMachineryRequests.length === 0) return null;
              return (
                <div className="bg-white rounded-2xl border-2 border-[#00C2A8]/50 p-5 space-y-3 text-xs">
                  <h3 className="font-display font-bold text-sm text-[#071A3E]">
                    Demandes de Réservation Clients en Attente ({pendingMachineryRequests.length})
                  </h3>
                  <div className="space-y-2">
                    {pendingMachineryRequests.map((dem) => (
                      <div key={dem.id} className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-bold text-[#071A3E]">
                            {dem.service} ({dem.status})
                          </p>
                          <p className="text-slate-600">{dem.query}</p>
                          <p className="text-slate-500">
                            {dem.userName} · {dem.userPhone} · {dem.province} / {dem.commune} · {formatDateTimeFr(dem.createdAt)}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <a
                            href={buildWhatsAppLink(
                              `Bonjour ${dem.userName}, concernant votre demande ${dem.service} (${dem.commune}), notre équipe NAYOPRO vous confirme la suite.`,
                              dem.userPhone
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-2.5 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold"
                          >
                            WHATSAPP
                          </a>
                          {dem.status === 'En attente' && (
                            <button
                              type="button"
                              onClick={() => void api.adminUpdateDemandStatus(dem.id, 'Prise en charge').then(() => loadOverview())}
                              className="px-2.5 py-1.5 rounded-xl bg-[#071A3E] text-white font-bold"
                            >
                              Prise en charge
                            </button>
                          )}
                          {dem.status !== 'Résolue' && (
                            <button
                              type="button"
                              onClick={() => void api.adminUpdateDemandStatus(dem.id, 'Résolue').then(() => loadOverview())}
                              className="px-2.5 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-bold"
                            >
                              Résolue
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-xs">
              <h3 className="font-display font-bold text-sm text-[#071A3E]">
                {tx(lang, 'Locations & Réservations Engins', 'Locations & Réservations ya Ba Engins', 'Equipment Rentals & Bookings', 'Ukodishaji & Uhifadhi wa Mitambo')} ({rentals.length})
              </h3>
              {rentals.length === 0 ? (
                <p className="text-slate-500">{tx(lang, "Aucune location enregistrée pour l'instant.", 'Location moko te sikoyo.', 'No rentals recorded yet.', 'Hakuna ukodishaji bado.')}</p>
              ) : (
                <div className="space-y-2">
                  {rentals.map((r) => (
                    <div key={r.id} className="rounded-xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#071A3E]">
                          <span className="font-mono-num">{r.rentalNumber}</span> · {r.machineryName} ({r.status})
                        </p>
                        <p className="text-slate-600">
                          {tx(lang, 'Du', 'Uta', 'From', 'Kuanzia')} <strong className="font-mono-num">{r.startDate}</strong> {tx(lang, 'au', 'tii', 'to', 'hadi')} <strong className="font-mono-num">{r.endDate}</strong> ({r.totalDays} j) ·{' '}
                          {r.clientName} ({r.clientPhone}) · <strong className="font-mono-num">{formatSingleCurrency(r.totalCdf, 'CDF')}</strong>
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <a
                          href={buildWhatsAppLink(
                            `Bonjour ${r.clientName}, rappel location engin ${r.machineryName} (${r.rentalNumber}) du ${r.startDate} au ${r.endDate}.`,
                            r.clientPhone
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-extrabold"
                        >
                          WHATSAPP
                        </a>
                        {r.status === 'EN COURS' && (
                          <button
                            type="button"
                            onClick={() => void handleReturnRental(r.id)}
                            className="px-3 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold"
                          >
                            {tx(lang, 'RENDRE (REMETTRE DISPO)', 'ZONGISA (EZALA DISPO)', 'RETURN (SET AVAILABLE)', 'REJESHA')}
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
      })()}

      {menu === 'backups' && (
        <div className="space-y-5">
          <div className="bg-gradient-to-br from-[#071A3E] to-[#0A2A5E] text-white rounded-3xl p-5 sm:p-6 shadow-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#00C2A8]/20 text-[#00C2A8] flex items-center justify-center shrink-0">
                  <Archive className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display font-black text-lg sm:text-xl">
                    SAUVEGARDES AUTOMATIQUES (30 JOURS)
                  </h2>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    {backupMeta?.scheduleLabel || 'Chaque jour à 03:00 (heure de Kinshasa)'} · Dossier séparé :{' '}
                    <span className="font-mono-num text-[#00C2A8] font-bold">
                      {backupMeta?.backupDirName || 'nayopro-backups-vault'}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-300 mt-1">
                    Sauvegarde complète : clients, vendeurs, prix, formules Ciel Ouvert, pays bloqués (Autorisé / Voir Seulement / Bloqué Total), langues, commandes, messages et paramètres Boss.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void refreshBackupsList()}
                  disabled={loadingBackups}
                  className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingBackups ? 'animate-spin' : ''}`} />
                  Actualiser
                </button>
                <button
                  type="button"
                  onClick={() => void handleCreateManualBackup()}
                  disabled={creatingBackup}
                  className="px-4 py-2 rounded-xl bg-[#00C2A8] hover:bg-[#00aa94] text-[#04112B] text-xs font-black flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Archive className="w-4 h-4" />
                  {creatingBackup ? 'Création...' : 'CRÉER UNE SAUVEGARDE'}
                </button>
              </div>
            </div>
          </div>

          {backupFeedback && (
            <div
              className={`p-3.5 rounded-2xl text-xs font-bold border ${
                backupFeedback.kind === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {backupFeedback.text}
            </div>
          )}

          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
              <p className="text-xs font-black text-[#071A3E]">
                Historique des sauvegardes ({backupMeta?.backups.length || 0} / {backupMeta?.retentionMax || 30} conservées)
              </p>
              <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" />
                03:00 Kinshasa
              </span>
            </div>

            {loadingBackups && !backupMeta ? (
              <p className="p-6 text-xs text-slate-500 text-center">Chargement des sauvegardes...</p>
            ) : !backupMeta || backupMeta.backups.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">Aucune sauvegarde trouvée.</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {backupMeta.backups.map((b) => (
                  <div
                    key={b.filename}
                    className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 hover:bg-slate-50/70"
                  >
                    <div className="min-w-0 space-y-1">
                      <p className="text-xs font-black text-[#071A3E] break-all">{b.filename}</p>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                        <span className="font-semibold">{formatDateTimeFr(b.createdAt)}</span>
                        <span className="font-mono-num">{(b.sizeBytes / 1024).toFixed(1)} Ko</span>
                        <span>Type : {b.reason}</span>
                        <span>
                          {b.counts.users} comptes · {b.counts.providers} vendeurs/experts · {b.counts.blockedCountries} pays restreints
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      <button
                        type="button"
                        onClick={() => void handleDownloadBackupFile(b.filename)}
                        className="px-3 py-1.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-100 text-[#071A3E] text-[11px] font-black flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" />
                        TÉLÉCHARGER
                      </button>
                      {confirmRestoreFilename === b.filename ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={restoringFilename === b.filename}
                            onClick={() => void handleConfirmRestoreBackup(b.filename)}
                            className="px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[11px] font-black disabled:opacity-50"
                          >
                            {restoringFilename === b.filename ? 'Restauration...' : 'CONFIRMER RESTAURER'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRestoreFilename(null)}
                            className="px-2.5 py-1.5 rounded-xl border border-slate-300 text-slate-600 text-[11px] font-bold"
                          >
                            Annuler
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmRestoreFilename(b.filename)}
                          className="px-3 py-1.5 rounded-xl bg-[#071A3E] hover:bg-[#0D3678] text-white text-[11px] font-black"
                        >
                          RESTAURER
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {menu === 'boss-alerts' && (
        <div className="space-y-5">
          <div className="bg-gradient-to-br from-[#3B0A0A] via-[#071A3E] to-[#0A2A5E] text-white rounded-3xl p-5 sm:p-6 shadow-xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="w-11 h-11 rounded-2xl bg-red-500/20 text-red-400 flex items-center justify-center shrink-0">
                  <ShieldAlert className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display font-black text-lg sm:text-xl">
                    ALERTES BOSS EN TEMPS RÉEL
                  </h2>
                  <p className="text-xs text-slate-200 leading-relaxed">
                    Surveille automatiquement : 5 échecs mot de passe Boss, accès direct Admin non autorisé, modification interdite, connexion Boss depuis un nouveau pays/appareil, attaque coordonnée mondiale.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => void refreshBossAlerts()}
                disabled={loadingBossAlerts}
                className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5 shrink-0 disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingBossAlerts ? 'animate-spin' : ''}`} />
                Actualiser
              </button>
            </div>

            <div className="p-3 rounded-2xl bg-white/10 text-xs space-y-1">
              <p className="font-bold text-[#00C2A8]">
                Canal 2FA unique (Sécurité Max) : Email · État actuel :{' '}
                <span className="text-white underline">
                  {bossAlertsData?.channels.activeChannel === 'email'
                    ? 'Email (Resend ACTIF)'
                    : 'NON CONFIGURÉ — Connexion 2FA Boss bloquée tant que Email manque'}
                </span>
              </p>
              <p className="text-[11px] text-slate-200">
                Mode Sécurité Max : aucun code n’est jamais affiché à l’écran, aucun SMS, aucun WhatsApp, aucun numéro de téléphone. Sans Email actif, la connexion Boss est bloquée.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-2 pt-1 text-[11px]">
              {(() => {
                const ok = Boolean(bossAlertsData?.channels.email);
                const detail = bossAlertsData?.channels.details?.email;
                return (
                  <div
                    className={`px-3.5 py-2.5 rounded-xl font-bold space-y-1 border ${
                      ok
                        ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200'
                        : 'bg-amber-500/15 border-amber-400/30 text-amber-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span>Email (Canal unique — contact@nayopro.pro)</span>
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                          ok ? 'bg-emerald-500 text-slate-950' : 'bg-amber-400 text-slate-950'
                        }`}
                      >
                        {detail?.status || (ok ? 'ACTIF' : 'NON CONFIGURÉ')}
                      </span>
                    </div>
                    {detail?.reason && (
                      <p
                        className={`text-[10px] font-normal leading-snug ${
                          ok ? 'text-emerald-100/90' : 'text-amber-100/90'
                        }`}
                      >
                        Raison : {detail.reason}
                      </p>
                    )}
                    {!ok && !detail?.reason && detail?.missingKeys && detail.missingKeys.length > 0 && (
                      <p className="text-[10px] font-normal text-amber-100/80">
                        Clés manquantes : {detail.missingKeys.join(', ')}
                      </p>
                    )}
                  </div>
                );
              })()}
            </div>

            {bossAlertsData?.channels.environment && (
              <div className="p-3.5 rounded-2xl bg-black/25 border border-white/15 space-y-2.5 text-[11px]">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-[#00C2A8]">
                      Serveur actif : {bossAlertsData.channels.environment.envType}
                    </p>
                    <p className="text-[10px] text-slate-300 font-mono-num">
                      Projet : {bossAlertsData.channels.environment.projectName} · Service : {bossAlertsData.channels.environment.kService} · Révision : {bossAlertsData.channels.environment.kRevision}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleTestBossChannels()}
                    disabled={testingBossChannels}
                    className="px-3 py-2 rounded-xl bg-[#00C2A8] hover:bg-[#00a993] text-[#04112B] text-xs font-black shrink-0 disabled:opacity-50"
                  >
                    {testingBossChannels ? 'Test en cours...' : "Tester l'envoi Email maintenant"}
                  </button>
                </div>

                {bossAlertsData.channels.secretsAudit && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {bossAlertsData.channels.secretsAudit.map((sec) => (
                      <div
                        key={sec.key}
                        className="px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-mono-num font-bold text-white truncate">{sec.key}</p>
                          <p className="text-[10px] text-slate-300 truncate">{sec.note}</p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono-num font-black shrink-0 ${
                            sec.valid
                              ? 'bg-emerald-500/25 text-emerald-200'
                              : sec.present
                                ? 'bg-amber-500/25 text-amber-200'
                                : 'bg-red-500/25 text-red-200'
                          }`}
                        >
                          {sec.present ? sec.masked : 'ABSENTE'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {bossAlertFeedback && (
            <div
              className={`p-3.5 rounded-2xl text-xs font-bold border ${
                bossAlertFeedback.kind === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-700'
              }`}
            >
              {bossAlertFeedback.text}
            </div>
          )}

          {/* Réglages Email Boss */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-2xl bg-[#0A2A5E] text-[#00C2A8] flex items-center justify-center shrink-0">
                  <KeyRound className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-black text-base text-[#071A3E]">
                    RÉGLAGES EMAIL BOSS (BASE DE DONNÉES)
                  </h3>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Entrez votre clé Resend une seule fois ici. Elle est chiffrée (AES-256) dans la base de données et fonctionne sur Développement et Publié sans repasser par Publish / Secrets.
                  </p>
                </div>
              </div>
              <span
                className={`px-3 py-1 rounded-xl text-[11px] font-black shrink-0 ${
                  bossEmailSettings?.source === 'database'
                    ? 'bg-emerald-100 text-emerald-800'
                    : bossEmailSettings?.source === 'environment'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-amber-100 text-amber-800'
                }`}
              >
                {bossEmailSettings?.source === 'database'
                  ? `SOURCE : BASE DE DONNÉES (${bossEmailSettings.maskedKey})`
                  : bossEmailSettings?.source === 'environment'
                    ? `SOURCE : ENV (${bossEmailSettings.maskedKey})`
                    : 'NON CONFIGURÉ'}
              </span>
            </div>

            {bossEmailFeedback && (
              <div
                className={`p-3 rounded-2xl text-xs font-bold border ${
                  bossEmailFeedback.kind === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-red-50 border-red-200 text-red-700'
                }`}
              >
                {bossEmailFeedback.text}
              </div>
            )}

            <form onSubmit={handleSaveBossEmailSettings} className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="boss-resend-key-input" className="block text-xs font-bold text-slate-700 mb-1">
                  RESEND_API_KEY
                </label>
                <input
                  id="boss-resend-key-input"
                  type="password"
                  value={bossEmailKeyDraft}
                  onChange={(e) => setBossEmailKeyDraft(e.target.value)}
                  placeholder={
                    bossEmailSettings?.hasKey
                      ? `Clé actuelle : ${bossEmailSettings.maskedKey} (laisser vide pour garder)`
                      : 're_...'
                  }
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 focus:border-[#0A2A5E] outline-none px-3.5 py-2.5 text-sm font-mono-num text-slate-900 bg-white"
                />
              </div>
              <div>
                <label htmlFor="boss-resend-from-input" className="block text-xs font-bold text-slate-700 mb-1">
                  RESEND_FROM_EMAIL
                </label>
                <input
                  id="boss-resend-from-input"
                  type="email"
                  value={bossEmailFromDraft}
                  onChange={(e) => setBossEmailFromDraft(e.target.value)}
                  placeholder="contact@nayopro.pro"
                  className="w-full min-h-[46px] rounded-xl border border-slate-300 focus:border-[#0A2A5E] outline-none px-3.5 py-2.5 text-sm font-semibold text-slate-900 bg-white"
                />
              </div>
              <div className="sm:col-span-2 flex flex-wrap items-center gap-2.5 pt-1">
                <button
                  type="submit"
                  disabled={savingBossEmailSettings}
                  className="px-4 py-2.5 rounded-xl bg-[#0A2A5E] hover:bg-[#0D3678] text-white text-xs font-black disabled:opacity-50"
                >
                  {savingBossEmailSettings ? 'Enregistrement...' : 'Enregistrer en base de données'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleTestBossEmailSettings()}
                  disabled={testingBossEmailSettings}
                  className="px-4 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-[#00a993] text-[#04112B] text-xs font-black disabled:opacity-50"
                >
                  {testingBossEmailSettings ? 'Envoi test...' : 'Envoyer un Email test'}
                </button>
                {bossEmailSettings?.updatedAt && (
                  <span className="text-[11px] text-slate-500">
                    Dernière mise à jour : {formatDateTimeFr(bossEmailSettings.updatedAt)}
                  </span>
                )}
              </div>
            </form>
          </div>

          {/* Liste des alertes en temps réel */}
          <div className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
              <p className="text-xs font-black text-[#071A3E]">
                Journal des alertes ({bossAlertsData?.alerts.length || 0})
              </p>
              <span className="text-[11px] font-semibold text-slate-500">
                Strictement invisible pour les clients
              </span>
            </div>

            {loadingBossAlerts && !bossAlertsData ? (
              <p className="p-6 text-xs text-slate-500 text-center">Chargement des alertes...</p>
            ) : !bossAlertsData || bossAlertsData.alerts.length === 0 ? (
              <p className="p-6 text-xs text-emerald-700 font-semibold text-center flex items-center justify-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                Aucune alerte critique enregistrée pour le moment.
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {bossAlertsData.alerts.map((al) => (
                  <div
                    key={al.id}
                    className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                            al.severity === 'CRITICAL'
                              ? 'bg-red-100 text-red-700'
                              : al.severity === 'HIGH'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-blue-100 text-blue-700'
                          }`}
                        >
                          {al.severity}
                        </span>
                        <span className="text-xs font-black text-[#071A3E]">{al.title}</span>
                      </div>
                      <p className="text-xs text-slate-700">{al.message}</p>
                      <p className="text-[11px] text-slate-500 font-mono-num">
                        {formatDateTimeFr(al.createdAt)} · Pays : <strong>{al.country}</strong> · IP :{' '}
                        <strong>{al.ip}</strong> · Appareil : {al.device}
                      </p>
                    </div>
                    <div className="shrink-0">
                      {al.blocked ? (
                        <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600 text-[11px] font-black">
                          <Ban className="w-3.5 h-3.5" />
                          IP BLOQUÉE
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={blockingAlertIp === al.ip}
                          onClick={() => void handleBlockIpFromBossAlert(al.ip, al.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-[11px] font-black disabled:opacity-50"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          {blockingAlertIp === al.ip ? 'Blocage...' : 'BLOQUER CETTE IP'}
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Question secrète de récupération 2FA */}
          <form
            onSubmit={handleSave2faRecovery}
            className="bg-white rounded-3xl border border-slate-200 p-5 shadow-sm space-y-3"
          >
            <div className="flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#0A2A5E]" />
              <h3 className="text-sm font-black text-[#071A3E]">
                Question secrète de récupération 2FA Boss (Email uniquement)
              </h3>
            </div>
            <p className="text-xs text-slate-600">
              Statut :{' '}
              <strong className={bossAlertsData?.recoveryAnswerConfigured ? 'text-emerald-700' : 'text-amber-700'}>
                {bossAlertsData?.recoveryAnswerConfigured
                  ? 'Configurée et protégée par hachage sécurisé'
                  : 'Pas encore définie — enregistrez une réponse secrète ci-dessous'}
              </strong>
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">Question secrète</label>
                <input
                  type="text"
                  value={recoveryQuestionDraft}
                  onChange={(e) => setRecoveryQuestionDraft(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  required
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Nouvelle réponse secrète (seul le Boss la connaît)
                </label>
                <input
                  type="password"
                  value={recoveryAnswerDraft}
                  onChange={(e) => setRecoveryAnswerDraft(e.target.value)}
                  placeholder="Entrez votre réponse secrète"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-slate-900"
                  required
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingRecovery2fa}
              className="px-4 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0D3678] text-white text-xs font-black disabled:opacity-50"
            >
              {savingRecovery2fa ? 'Enregistrement...' : 'Enregistrer la question secrète 2FA'}
            </button>
          </form>
        </div>
      )}
    </>
  );
};
