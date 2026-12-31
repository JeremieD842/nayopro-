import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowRightLeft,
  BadgeCheck,
  BarChart3,
  Bell,
  Bot,
  Camera,
  CreditCard,
  Crown,
  Download,
  Eye,
  FileCheck2,
  FileText,
  FolderKanban,
  Globe,
  Handshake,
  History,
  Home,
  Image as ImageIcon,
  LayoutDashboard,
  Lock,
  LogOut,
  Megaphone,
  Moon,
  Package,
  Power,
  Radio,
  RefreshCw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Truck,
  Upload,
  UserPlus,
  Users,
  X,
  BookOpen,
} from 'lucide-react';
import { AdminBibliothequePanel } from './AdminBibliothequePanel.tsx';
import { AdminBossPowerPanel } from './AdminBossPowerPanel.tsx';
import { AdminControlCenterPanel } from './AdminControlCenterPanel.tsx';
import { AdminRule28ControlCenterPanel } from './AdminRule28ControlCenterPanel.tsx';
import { AdminGlobalSearchPanel } from './admin/AdminGlobalSearchPanel.tsx';
import {
  matchesTolerantQuery,
  searchAdminGlobalRecords,
  type AdminGlobalSearchResult,
} from '../lib/adminGlobalSearch.ts';
import {
  api,
  type AdminMemberDossierResponse,
  type AdminOverviewResponse,
} from '../lib/api.ts';
import {
  checkAndApplyAppUpdate,
  getSavedAdminActiveMenu,
  saveAdminActiveMenu,
} from '../lib/appAutoUpdate.ts';
import {
  deleteAdminRegisteredAccount,
  type AdminAccountRoleType,
} from '../lib/adminLiveBridge.ts';
import { normalizeKinshasaPhone } from '../lib/geo.ts';
import { resolveSubscriptionConfig } from '../lib/currency.tsx';
import {
  resolvePaymentNumbers,
  sanitizeCategoryPricing,
  sanitizePaymentNumbers,
} from '../lib/currencyMath.ts';
import {
  ADMIN_FOUNDER_EMAIL,
  type AdminAuthStatusReport,
  isFirebaseAdminSignedIn,
  subscribeFirebaseAdminAuth,
  testConnection,
  waitForFirebaseAuthReady,
} from '../lib/firebase.ts';
import {
  fetchPendingPhoneFixesFromFirestore,
  invalidatePendingPhoneFixesCache,
  PENDING_PHONE_FIXES_UPDATED_EVENT,
  requestOpenPhoneFixPanel,
} from '../lib/pendingPhoneFixesFirestore.ts';
import {
  APP_SITE_VERSION,
  DEFAULT_PUB_ZONE_PRICING,
  DEFAULT_VEILLE_SECONDS,
  type BroadcastMessageRecord,
  cleanBossPhoneFromDemoFirestoreDocs,
  type CountryRestrictionStatus,
  fetchAbonnementsOnline,
  fetchAdminCandidatsOnline,
  fetchAdminDemandesOnline,
  fetchAdminSosAlertsOnline,
  fetchAppSettingsDocOnline,
  fetchBannersOnline,
  fetchBroadcastsOnline,
  fetchCountryRestrictionsOnline,
  fetchGlobalMessageOnline,
  fetchOnlineBillboardAds,
  fetchOnlinePartners,
  fetchOnlineProviders,
  fetchOnlineUtilisateursForAdmin,
  fetchPaiementsRecusOnline,
  fetchPaymentNumbersOnline,
  fetchPricingRatesOnline,
  fetchPubZonePricingOnline,
  fetchReclamationsOnline,
  fetchRuntimeConfigOnline,
  fetchVisitorStatsStrict,
  formatHeureCongo,
  getLocallyDeletedUserIds,
  isBossPersonalPhone,
  markUserIdLocallyDeleted,
  migratePublicitesSecretFieldsToAdminOnly,
  recoverLostVideosAndPurgeDemosOnline,
  saveRuntimeConfigOnline,
  subscribeAbonnementsOnline,
  subscribeBlockedAttemptsOnline,
  subscribeCountryRestrictionsOnline,
  subscribeOnlineBillboardAds,
  subscribePaiementsRecusOnline,
  subscribeReclamationsOnline,
  syncServerDeletedAdIds,
  syncServerDeletedUserIds,
} from '../lib/firestoreSync.ts';
import { useFirestoreSync } from '../hooks/useFirestoreSync.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';
import {
  LANGUES_INTERIEUR_OPTIONS,
  changerLangueInterieur,
} from '../lib/languesConfig.ts';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import type {
  ExpertProfile,
  FirestoreDemandeRecord,
  MaterialItem,
  MaterialOrder,
  PaiementRecu,
  ReclamationRecord,
  SubscriptionPayment,
  UserAccount,
} from '../types.ts';
import { AdminCatalogEspace } from './AdminCatalogEspace.tsx';
import { AdminCmsVaultPanel } from './AdminCmsVaultPanel.tsx';
import { AdminModals } from './AdminModals.tsx';
import { AdminPubs } from './AdminPubs.tsx';
import { AdminR32ControlsPanel } from './admin/AdminR32ControlsPanel.tsx';
import { AdminSecuritySettings } from './AdminSecuritySettings.tsx';
import { AdminStaffAndBossPanel } from './AdminStaffAndBossPanel.tsx';
import { AdminStats } from './AdminStats.tsx';
import { AdminUsers } from './AdminUsers.tsx';
import { AdminCountriesSection } from './AdminZones.tsx';
import { BillboardPanel } from './BillboardPanel.tsx';
import { BossCielOuvertEditor } from './BossCielOuvertEditor.tsx';
import { FounderAdminPanel } from './FounderAdminPanel.tsx';
import {
  ADMIN_I18N,
  type AdminCoreContext,
  type AdminDashboardProps,
  type AdminMenu,
  formatDateTimeFr,
} from './admin/AdminShared.ts';
import { useAdminAds } from './admin/useAdminAds.ts';
import { useAdminMembers } from './admin/useAdminMembers.ts';
import { useAdminOpsCatalog } from './admin/useAdminOpsCatalog.ts';
import { useAdminSecurityBoss } from './admin/useAdminSecurityBoss.ts';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  onDataChanged,
  onLogout,
  onAppSettingsUpdated,
  onEnterClientMode,
  onOpenSitePage,
  onOpenStandbyTv,
}) => {
  const { lang, setLang } = useLanguage();
  const tr = ADMIN_I18N[lang] || ADMIN_I18N.fr;
  const { isLocked, runLocked } = useActionLock();

  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [serverVerifiedAdmin, setServerVerifiedAdmin] = useState(false);
  const [menu, setMenu] = useState<AdminMenu>(() => {
    const saved = getSavedAdminActiveMenu();
    const validMenus: AdminMenu[] = [
      'dashboard', 'founder', 'pricing', 'visitors', 'members', 'subscriptions',
      'quotes', 'invoices', 'orders-market', 'machinery', 'ads', 'partenaires',
      'demandes-photo', 'posters', 'catalogue', 'espace', 'security', 'assistant',
      'settings', 'countries', 'cms-public', 'private-vault', 'hierarchy-staff',
      'identity-checks', 'backups', 'boss-alerts', 'bibliotheque-admin', 'communaute-admin', 'journal-r32',
    ];
    return saved && validMenus.includes(saved as AdminMenu) ? (saved as AdminMenu) : 'dashboard';
  });
  useEffect(() => {
    saveAdminActiveMenu(menu);
  }, [menu]);
  const [inscrireShortcutTick, setInscrireShortcutTick] = useState(0);
  const [inscrireShortcutRole, setInscrireShortcutRole] = useState<AdminAccountRoleType>('CLIENT');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [selectedSearchDetail, setSelectedSearchDetail] = useState<AdminGlobalSearchResult | null>(null);

  const [firebaseAdminConnected, setFirebaseAdminConnected] = useState<boolean>(() => isFirebaseAdminSignedIn());
  const [bossPanelTab, setBossPanelTab] = useState<'communaute_hub' | 'videos'>('communaute_hub');
  const [overviewLoaded, setOverviewLoaded] = useState(false);
  const [firestoreUsersLoaded, setFirestoreUsersLoaded] = useState(false);
  const [authCheckDone, setAuthCheckDone] = useState(false);
  const [adminStatusReport, setAdminStatusReport] = useState<AdminAuthStatusReport | null>(null);
  const [dossierModal, setDossierModal] = useState<AdminMemberDossierResponse | null>(null);
  const [countryStatuses, setCountryStatuses] = useState<Record<string, CountryRestrictionStatus>>({});

  const [lastSeenCounts, setLastSeenCounts] = useState<{ users: number; drafts: number; problems: number } | null>(null);
  const [bellOpen, setBellOpen] = useState(false);
  const [bellSnapshot, setBellSnapshot] = useState<{ users: number; drafts: number; problems: number }>({
    users: 0,
    drafts: 0,
    problems: 0,
  });
  const [pendingPhoneFixCount, setPendingPhoneFixCount] = useState(0);

  const convModalIdRef = useRef<string | null>(null);
  const dossierUserIdRef = useRef<string | null>(null);
  const lastFirestoreUsersRef = useRef<UserAccount[]>([]);
  const loadOverviewRef = useRef<(silent?: boolean) => void>(() => {});
  const lastOverviewPollAtRef = useRef<number>(0);
  const loadFirestoreAdminDataRef = useRef<(forceAuth?: boolean) => Promise<void>>(async () => {});
  const membersListReady = overviewLoaded && (!firebaseAdminConnected ? authCheckDone : firestoreUsersLoaded);

  useEffect(() => {
    if (!serverVerifiedAdmin || !firebaseAdminConnected) {
      setPendingPhoneFixCount(0);
      return;
    }
    let active = true;
    const refreshPendingFixes = () => {
      fetchPendingPhoneFixesFromFirestore()
        .then((items) => {
          if (active) setPendingPhoneFixCount(items.length);
        })
        .catch(() => {});
    };
    const onVisibility = () => {
      if (document.visibilityState === 'visible') refreshPendingFixes();
    };
    refreshPendingFixes();
    window.addEventListener('focus', refreshPendingFixes);
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener(PENDING_PHONE_FIXES_UPDATED_EVENT, refreshPendingFixes);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshPendingFixes);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener(PENDING_PHONE_FIXES_UPDATED_EVENT, refreshPendingFixes);
    };
  }, [serverVerifiedAdmin, firebaseAdminConnected]);

  const notifySuccess = useCallback((msg: string) => {
    setActionError(null);
    setActionNotice(msg);
  }, []);

  const toCleanFrenchError = useCallback((err: unknown, fallback: string): string => {
    let raw = err instanceof Error ? err.message : String(err || '');
    if (/^\s*\{/.test(raw)) {
      try {
        const parsed = JSON.parse(raw) as { error?: string };
        if (parsed?.error) raw = parsed.error;
      } catch {}
    }
    raw = raw.replace(/^\[[^\]]+\]\s*/g, '').replace(/^(Erreur Firebase\s*:\s*)+/i, '').trim();
    if (
      !raw ||
      /^\s*\{/.test(raw) ||
      /missing or insufficient permissions|insufficient permissions|permission-denied|auth\/no-current-user|authInfo|operationType/i.test(raw)
    ) {
      return 'Session Firebase à rafraîchir ou connexion instable. Vos droits Boss serveur restent actifs — réessayez.';
    }
    return raw || fallback;
  }, []);

  const notifyError = useCallback((
    err: unknown,
    fallback = 'Action interrompue — vérifiez votre connexion ou rafraîchissez votre session Boss.'
  ) => {
    setActionNotice(null);
    setActionError(toCleanFrenchError(err, fallback));
  }, [toCleanFrenchError]);

  const searchNeedle = globalSearch.trim().toLowerCase();
  const matchesSearch = (items: Array<string | undefined | null>) =>
    !searchNeedle || matchesTolerantQuery(items, globalSearch);

  const purgeDeletedUserLocally = (target: { id: string; phone?: string; email?: string; providerId?: string }) => {
    const cleanId = (target.id || '').trim();
    if (!cleanId) return;
    markUserIdLocallyDeleted(cleanId);
    if (target.providerId) markUserIdLocallyDeleted(target.providerId);
    lastFirestoreUsersRef.current = lastFirestoreUsersRef.current.filter((u) => u.id !== cleanId);
    deleteAdminRegisteredAccount(cleanId, target.phone);
    setData((prev) => {
      if (!prev) return prev;
      const nextUsers = prev.users.filter((u) => u.id !== cleanId);
      const nextProviders = prev.providers.filter(
        (p) => p.userId !== cleanId && (!target.providerId || p.id !== target.providerId)
      );
      return {
        ...prev,
        users: nextUsers,
        providers: nextProviders,
        deletedUserIds: Array.from(new Set([...(prev.deletedUserIds || []), cleanId])),
      };
    });
  };

  const core: AdminCoreContext = {
    lang,
    data,
    setData,
    menu,
    setMenu,
    globalSearch,
    searchNeedle,
    matchesSearch,
    setActionNotice,
    setActionError,
    setErrorMsg,
    notifySuccess,
    notifyError,
    loadOverview: (silent?: boolean) => loadOverviewRef.current(silent),
    loadFirestoreAdminData: (forceAuth?: boolean) => loadFirestoreAdminDataRef.current(forceAuth),
    firebaseAdminConnected,
    setFirebaseAdminConnected,
    adminStatusReport,
    setAdminStatusReport,
    onDataChanged,
    onAppSettingsUpdated,
    onEnterClientMode,
    runLocked,
    isLocked,
    dossierModal,
    setDossierModal,
    countryStatuses,
    setCountryStatuses,
    purgeDeletedUserLocally,
  };

  const boss = useAdminSecurityBoss(core);
  const members = useAdminMembers(core);
  const ads = useAdminAds(core, members.nonAdminUsers);
  const ops = useAdminOpsCatalog(core);

  const liveClientsSync = useFirestoreSync('utilisateurs', { enabled: firebaseAdminConnected, limitCount: 250 });
  const liveProduitsSync = useFirestoreSync('produits_marche', { enabled: firebaseAdminConnected, limitCount: 250 });
  const liveCommandesSync = useFirestoreSync('commandes', { enabled: firebaseAdminConnected, limitCount: 250 });
  const livePointsSync = useFirestoreSync('points', { enabled: firebaseAdminConnected, limitCount: 250 });

  const globalSearchResults = useMemo<AdminGlobalSearchResult[]>(() => {
    if (!data || !globalSearch.trim()) return [];
    const mergedOrders = Array.isArray(liveCommandesSync.data) ? liveCommandesSync.data : [];
    return searchAdminGlobalRecords(
      {
        users: data.users || [],
        providers: data.providers || [],
        quotes: data.quotes || [],
        invoices: data.invoices || [],
        materialOrders: data.materialOrders || [],
        commerceOrders: mergedOrders as unknown as Array<Record<string, unknown>>,
        applications: data.applications || [],
        problemRequests: data.problemRequests || [],
        waitingDemands: data.waitingDemands || [],
        payments: data.payments || [],
        billboardAds: ads.mergedAdminAds || [],
        machineryRentals: data.machineryRentals || [],
        sosAlerts: data.sosAlerts || [],
        reports: data.reports || [],
        deletedBillboardAdIds: data.deletedBillboardAdIds || [],
        deletedUserIds: data.deletedUserIds || [],
      },
      globalSearch,
      80
    );
  }, [data, globalSearch, ads.mergedAdminAds, liveCommandesSync.data]);

  const handleSelectGlobalSearchResult = (item: AdminGlobalSearchResult) => {
    if (item.kind === 'membre' && item.userId) {
      const targetUserId = item.userId;
      void api
        .adminGetMemberDossier(targetUserId)
        .then((res) => {
          setSelectedSearchDetail(null);
          setDossierModal(res);
        })
        .catch(() => {
          setSelectedSearchDetail(item);
        });
      return;
    }
    setSelectedSearchDetail(item);
  };

  const handleOpenSectionForSearchDetail = (item: AdminGlobalSearchResult) => {
    setSelectedSearchDetail(null);
    setMenu(item.targetMenu);
    if (item.reference) {
      setGlobalSearch(item.reference);
    }
  };

  useEffect(() => {
    if (!firebaseAdminConnected || !liveClientsSync.lastSyncedAt || liveClientsSync.data.length === 0) return;
    const deletedIds = getLocallyDeletedUserIds();
    setData((prev) => {
      if (!prev) return prev;
      for (const delId of prev.deletedUserIds || []) {
        deletedIds.add(delId);
      }
      const byId = new Map<string, UserAccount>();
      for (const u of prev.users || []) {
        if (u?.id && !deletedIds.has(u.id)) byId.set(u.id, u);
      }
      for (const docItem of liveClientsSync.data) {
        if (!docItem?.id || deletedIds.has(docItem.id)) continue;
        const roleUpper = String(docItem.role || '').trim().toUpperCase();
        if (roleUpper === 'ADMIN') continue;
        const existing = byId.get(docItem.id);
        const rawSuspended =
          typeof docItem.suspended === 'boolean'
            ? docItem.suspended
            : typeof docItem.suspendu === 'boolean'
              ? docItem.suspendu
              : typeof docItem.blocked === 'boolean'
                ? docItem.blocked
                : typeof docItem.statut === 'string' && /BLOQU|BLOCK|SUSPEND/i.test(docItem.statut)
                  ? true
                  : typeof docItem.status === 'string' && /BLOQU|BLOCK|SUSPEND/i.test(docItem.status)
                    ? true
                    : typeof docItem.active === 'boolean'
                      ? !docItem.active
                      : existing?.suspended;
        if (existing) {
          const incomingNameRaw =
            typeof docItem.name === 'string' && docItem.name.trim()
              ? docItem.name.trim()
              : typeof docItem.nom === 'string' && docItem.nom.trim()
                ? docItem.nom.trim()
                : '';
          const incomingIsGeneric =
            !incomingNameRaw || /^(utilisateur|client)$/i.test(incomingNameRaw);
          const existingIsGeneric =
            !existing.name || /^(utilisateur|client)$/i.test(existing.name.trim());
          const stableName =
            !existingIsGeneric && incomingIsGeneric
              ? existing.name
              : incomingNameRaw || existing.name;
          const rawPhone =
            typeof docItem.phone === 'string' && docItem.phone.trim()
              ? docItem.phone.trim()
              : typeof docItem.telephone === 'string' && docItem.telephone.trim()
                ? docItem.telephone.trim()
                : '';
          const safeRawPhone = isBossPersonalPhone(rawPhone) ? '' : rawPhone;
          const normP = safeRawPhone ? normalizeKinshasaPhone(safeRawPhone) : '';
          const canonicalP = normP.length >= 9 ? `+${normP}` : safeRawPhone;
          const liveLogo =
            (typeof docItem.companyLogoDataUrl === 'string' && docItem.companyLogoDataUrl.trim()) ||
            (typeof docItem.logoDataUrl === 'string' && docItem.logoDataUrl.trim()) ||
            existing.companyLogoDataUrl;
          const liveAvatar =
            (typeof docItem.avatarDataUrl === 'string' && docItem.avatarDataUrl.trim()) ||
            (typeof docItem.photoUrl === 'string' && docItem.photoUrl.trim()) ||
            liveLogo ||
            existing.avatarDataUrl;
          byId.set(docItem.id, {
            ...existing,
            ...(typeof rawSuspended === 'boolean'
              ? { suspended: rawSuspended, suspendu: rawSuspended }
              : {}),
            name: stableName,
            ...(canonicalP ? { phone: canonicalP } : {}),
            ...(typeof docItem.email === 'string' && docItem.email.trim() ? { email: docItem.email.trim() } : {}),
            ...(liveAvatar ? { avatarDataUrl: liveAvatar } : {}),
            ...(liveLogo ? { companyLogoDataUrl: liveLogo } : {}),
          });
        }
      }
      return { ...prev, users: Array.from(byId.values()) };
    });
  }, [firebaseAdminConnected, liveClientsSync.lastSyncedAt, liveClientsSync.data]);

  useEffect(() => {
    if (!firebaseAdminConnected || !liveProduitsSync.lastSyncedAt || liveProduitsSync.data.length === 0) return;
    setData((prev) => {
      if (!prev) return prev;
      const byId = new Map<string, MaterialItem>();
      for (const m of prev.materials || []) {
        if (m?.id) byId.set(m.id, m);
      }
      for (const docItem of liveProduitsSync.data) {
        if (!docItem?.id) continue;
        const existing = byId.get(docItem.id);
        const modPatch: Partial<MaterialItem> = {
          ...(typeof docItem.name === 'string' && docItem.name.trim() ? { name: docItem.name } : {}),
          ...(typeof docItem.inStock === 'boolean' ? { inStock: docItem.inStock } : {}),
          ...(typeof docItem.priceCdf === 'number' ? { priceCdf: docItem.priceCdf } : {}),
          ...(typeof docItem.unit === 'string' ? { unit: docItem.unit } : {}),
          ...(typeof docItem.status === 'string' ? { status: docItem.status } : {}),
          ...(typeof docItem.statut === 'string' ? { statut: docItem.statut } : {}),
          ...(typeof docItem.approved === 'boolean' ? { approved: docItem.approved } : {}),
          ...(typeof docItem.visible === 'boolean' ? { visible: docItem.visible } : {}),
        };
        if (existing) {
          byId.set(docItem.id, {
            ...existing,
            ...modPatch,
          });
        } else {
          byId.set(docItem.id, {
            id: docItem.id,
            sellerId: typeof docItem.sellerId === 'string' ? docItem.sellerId : '',
            name: typeof docItem.name === 'string' ? docItem.name : 'Produit vendeur',
            category: typeof docItem.category === 'string' ? docItem.category : 'Boutique',
            unit: typeof docItem.unit === 'string' ? docItem.unit : 'Unité',
            priceCdf: typeof docItem.priceCdf === 'number' ? docItem.priceCdf : 0,
            supplier: typeof docItem.supplier === 'string' ? docItem.supplier : 'Vendeur Marché',
            sellerPhone: typeof docItem.sellerPhone === 'string' ? docItem.sellerPhone : typeof docItem.whatsapp === 'string' ? docItem.whatsapp : '',
            whatsapp: typeof docItem.whatsapp === 'string' ? docItem.whatsapp : undefined,
            province: typeof docItem.province === 'string' ? docItem.province : 'Kinshasa',
            commune: typeof docItem.commune === 'string' ? docItem.commune : 'Gombe',
            photoUrl: typeof docItem.photoUrl === 'string' ? docItem.photoUrl : undefined,
            photoDataUrl: typeof docItem.photoDataUrl === 'string' ? docItem.photoDataUrl : undefined,
            visualKey: (typeof docItem.visualKey === 'string' ? docItem.visualKey : 'ciment') as MaterialItem['visualKey'],
            description: typeof docItem.description === 'string' ? docItem.description : '',
            inStock: typeof docItem.inStock === 'boolean' ? docItem.inStock : false,
            marketCategory: (typeof docItem.marketCategory === 'string' ? docItem.marketCategory : 'Boutique') as MaterialItem['marketCategory'],
            ...modPatch,
          });
        }
      }
      return { ...prev, materials: Array.from(byId.values()) };
    });
  }, [firebaseAdminConnected, liveProduitsSync.lastSyncedAt, liveProduitsSync.data]);

  useEffect(() => {
    if (!firebaseAdminConnected || !liveCommandesSync.lastSyncedAt || liveCommandesSync.data.length === 0) return;
    setData((prev) => {
      if (!prev) return prev;
      const byId = new Map<string, MaterialOrder>();
      for (const ord of prev.materialOrders || []) {
        if (ord?.id) byId.set(ord.id, ord);
      }
      for (const docItem of liveCommandesSync.data) {
        if (!docItem?.id) continue;
        const existing = byId.get(docItem.id);
        const realStatus =
          typeof docItem.status === 'string'
            ? docItem.status
            : typeof docItem.statut === 'string'
              ? docItem.statut
              : undefined;
        if (existing) {
          byId.set(docItem.id, {
            ...existing,
            ...(realStatus ? { status: realStatus as MaterialOrder['status'] } : {}),
          });
        }
      }
      return { ...prev, materialOrders: Array.from(byId.values()) };
    });
  }, [firebaseAdminConnected, liveCommandesSync.lastSyncedAt, liveCommandesSync.data]);

  useEffect(() => {
    if (!firebaseAdminConnected || !livePointsSync.lastSyncedAt) return;
  }, [firebaseAdminConnected, livePointsSync.lastSyncedAt]);

  const loadFirestoreAdminData = async (forceAuth = false) => {
    await waitForFirebaseAuthReady();
    if (!forceAuth && !isFirebaseAdminSignedIn()) return;
    if (forceAuth) ops.setLoadingFirestoreAdmin(true);
    try {
      await cleanBossPhoneFromDemoFirestoreDocs().catch(() => {});
      const [sosList, candList, demList, fsUsers, fsProviders, fsAbos, fsSmsList, fsRecList] = await Promise.all([
        fetchAdminSosAlertsOnline(),
        fetchAdminCandidatsOnline(),
        fetchAdminDemandesOnline().catch(() => [] as FirestoreDemandeRecord[]),
        fetchOnlineUtilisateursForAdmin().catch(() => [] as UserAccount[]),
        fetchOnlineProviders(true).catch(() => [] as ExpertProfile[]),
        fetchAbonnementsOnline().catch(() => [] as SubscriptionPayment[]),
        fetchPaiementsRecusOnline().catch(() => [] as PaiementRecu[]),
        fetchReclamationsOnline().catch(() => [] as ReclamationRecord[]),
      ]);
      // Règle 32 : ne jamais écraser temps_veille_secondes au chargement de l'Admin.
      ops.setFirestoreSosAlerts(sosList);
      ops.setFirestoreCandidats(candList);
      ops.setFirestoreDemandes(demList);
      if (fsAbos.length > 0) {
        boss.setFirestoreAbonnements(fsAbos);
      }
      if (fsSmsList.length > 0) {
        boss.setFirestorePaiementsRecus(fsSmsList);
      }
      if (fsRecList.length > 0) {
        boss.setFirestoreReclamations(fsRecList);
      }
      const deletedIds = getLocallyDeletedUserIds();
      const filteredFsUsers = fsUsers.filter((u) => !deletedIds.has(u.id));
      lastFirestoreUsersRef.current = filteredFsUsers;
      if (filteredFsUsers.length > 0 || fsProviders.length > 0) {
        const syncRes = await api.adminSyncFirestoreMembers(filteredFsUsers, fsProviders).catch(() => null);
        setData((prev) => {
          if (!prev) return prev;
          for (const delId of prev.deletedUserIds || []) {
            deletedIds.add(delId);
          }
          const prevCodeById = new Map<string, string>();
          const prevUserById = new Map<string, UserAccount>();
          for (const pu of prev.users) {
            prevUserById.set(pu.id, pu);
            if (pu.adminVisibleCode && /^\d{4}$/.test(pu.adminVisibleCode)) {
              prevCodeById.set(pu.id, pu.adminVisibleCode);
            }
          }
          const fsById = new Map<string, UserAccount>();
          const fsByEmail = new Map<string, UserAccount>();
          const fsByPhone = new Map<string, UserAccount>();
          const fsByMatricule = new Map<string, UserAccount>();
          for (const fu of filteredFsUsers) {
            if (deletedIds.has(fu.id)) continue;
            fsById.set(fu.id, fu);
            const fe = (fu.email || '').trim().toLowerCase();
            const fp = normalizeKinshasaPhone(fu.phone || '');
            const fm = (fu.matricule || '').replace(/\s+/g, '').toUpperCase();
            if (fe) fsByEmail.set(fe, fu);
            if (fp.length >= 8) fsByPhone.set(fp, fu);
            if (fm) fsByMatricule.set(fm, fu);
          }

          const mergedProvSeed = (syncRes?.providers ? [...syncRes.providers] : [...prev.providers]).filter(
            (p) => !deletedIds.has(p.id) && !deletedIds.has(p.userId)
          );
          const fsProvById = new Map(fsProviders.map((p) => [p.id, p]));
          const fsProvByUserId = new Map(fsProviders.map((p) => [p.userId, p]));
          const provById = new Map(mergedProvSeed.map((p) => [p.id, p]));
          const provByUserId = new Map(mergedProvSeed.map((p) => [p.userId, p]));
          for (const fp of fsProviders) {
            if (deletedIds.has(fp.id) || deletedIds.has(fp.userId)) continue;
            if (!provById.has(fp.id)) provById.set(fp.id, fp);
            if (fp.userId && !provByUserId.has(fp.userId)) provByUserId.set(fp.userId, fp);
          }

          const rawBaseUsers = (syncRes?.users ? [...syncRes.users] : [...prev.users]).filter(
            (u) => !deletedIds.has(u.id)
          );
          const baseUsers = rawBaseUsers.map((u) => {
            const um = (u.matricule || '').replace(/\s+/g, '').toUpperCase();
            const ue = (u.email || '').trim().toLowerCase();
            const up = normalizeKinshasaPhone(u.phone || '');
            const matchedFs =
              fsById.get(u.id) ||
              (um ? fsByMatricule.get(um) : undefined) ||
              (ue ? fsByEmail.get(ue) : undefined) ||
              (up.length >= 8 ? fsByPhone.get(up) : undefined);
            const prevUser = prevUserById.get(u.id);
            const linkedProv =
              (u.providerId ? provById.get(u.providerId) || fsProvById.get(u.providerId) : undefined) ||
              provByUserId.get(u.id) ||
              fsProvByUserId.get(u.id);

            const mergedAvatar =
              u.avatarDataUrl ||
              matchedFs?.avatarDataUrl ||
              prevUser?.avatarDataUrl ||
              linkedProv?.avatarDataUrl ||
              linkedProv?.photoUrl ||
              undefined;
            const mergedLogo =
              u.companyLogoDataUrl ||
              matchedFs?.companyLogoDataUrl ||
              prevUser?.companyLogoDataUrl ||
              linkedProv?.companyLogoDataUrl ||
              undefined;

            const recentCode = members.recentlyResetCodesRef.current[u.id];
            const preservedCode =
              recentCode ||
              (u.adminVisibleCode && /^\d{4}$/.test(u.adminVisibleCode)
                ? u.adminVisibleCode
                : matchedFs?.adminVisibleCode || prevCodeById.get(u.id));

            return {
              ...u,
              ...(preservedCode ? { adminVisibleCode: preservedCode } : {}),
              ...(mergedAvatar ? { avatarDataUrl: mergedAvatar } : {}),
              ...(mergedLogo ? { companyLogoDataUrl: mergedLogo } : {}),
            };
          });

          const seenPhones = new Set(baseUsers.map((u) => normalizeKinshasaPhone(u.phone || '')).filter((p) => p.length >= 8));
          const seenEmails = new Set(baseUsers.map((u) => (u.email || '').trim().toLowerCase()).filter(Boolean));
          const seenIds = new Set(baseUsers.map((u) => u.id));
          for (const fu of filteredFsUsers) {
            if (deletedIds.has(fu.id)) continue;
            const fp = normalizeKinshasaPhone(fu.phone || '');
            const fe = (fu.email || '').trim().toLowerCase();
            if (seenIds.has(fu.id)) continue;
            if (fp.length >= 8 && seenPhones.has(fp)) continue;
            if (fe && seenEmails.has(fe)) continue;
            const recentCode = members.recentlyResetCodesRef.current[fu.id];
            baseUsers.push(recentCode ? { ...fu, adminVisibleCode: recentCode } : fu);
            seenIds.add(fu.id);
            if (fp.length >= 8) seenPhones.add(fp);
            if (fe) seenEmails.add(fe);
          }

          const baseUserById = new Map(baseUsers.map((u) => [u.id, u]));
          const prevProvById = new Map(prev.providers.map((p) => [p.id, p]));
          const baseProviders = mergedProvSeed.map((p) => {
            const matchedFs = fsProvById.get(p.id) || (p.userId ? fsProvByUserId.get(p.userId) : undefined);
            const prevProv = prevProvById.get(p.id);
            const linkedUser = p.userId ? baseUserById.get(p.userId) : undefined;
            const avatarDataUrl =
              p.avatarDataUrl ||
              matchedFs?.avatarDataUrl ||
              prevProv?.avatarDataUrl ||
              linkedUser?.avatarDataUrl ||
              undefined;
            const companyLogoDataUrl =
              p.companyLogoDataUrl ||
              matchedFs?.companyLogoDataUrl ||
              prevProv?.companyLogoDataUrl ||
              linkedUser?.companyLogoDataUrl ||
              undefined;
            const photoUrl =
              p.photoUrl ||
              matchedFs?.photoUrl ||
              prevProv?.photoUrl ||
              avatarDataUrl ||
              undefined;
            return {
              ...p,
              ...(avatarDataUrl ? { avatarDataUrl } : {}),
              ...(companyLogoDataUrl ? { companyLogoDataUrl } : {}),
              ...(photoUrl ? { photoUrl } : {}),
            };
          });
          const seenProvIds = new Set(baseProviders.map((p) => p.id));
          for (const fp of fsProviders) {
            if (deletedIds.has(fp.id) || deletedIds.has(fp.userId)) continue;
            if (!seenProvIds.has(fp.id)) {
              const linkedUser = fp.userId ? baseUserById.get(fp.userId) : undefined;
              baseProviders.push({
                ...fp,
                ...(fp.avatarDataUrl || linkedUser?.avatarDataUrl ? { avatarDataUrl: fp.avatarDataUrl || linkedUser?.avatarDataUrl } : {}),
                ...(fp.companyLogoDataUrl || linkedUser?.companyLogoDataUrl ? { companyLogoDataUrl: fp.companyLogoDataUrl || linkedUser?.companyLogoDataUrl } : {}),
                ...(fp.photoUrl || fp.avatarDataUrl || linkedUser?.avatarDataUrl ? { photoUrl: fp.photoUrl || fp.avatarDataUrl || linkedUser?.avatarDataUrl } : {}),
              });
              seenProvIds.add(fp.id);
            }
          }

          const activeMergedUsers = baseUsers.filter((u) => u.role !== 'ADMIN' && !u.inactiveCleanedAt);
          const computedClients = activeMergedUsers.filter((u) => u.role === 'CLIENT').length;
          const computedMembers = activeMergedUsers.length;
          const nextStats = syncRes?.stats
            ? {
                ...syncRes.stats,
                totalClients: computedClients,
                totalMembersCount: computedMembers,
              }
            : {
                ...prev.stats,
                totalClients: computedClients,
                totalMembersCount: computedMembers,
              };

          return {
            ...prev,
            users: baseUsers,
            providers: baseProviders,
            stats: nextStats,
          };
        });
      }
      if (forceAuth) {
        notifySuccess(
          `Données Firebase chargées (${fsUsers.length} membres, ${fsProviders.length} experts, ${sosList.length} SOS, ${candList.length} candidats) - ${formatHeureCongo()}`
        );
      }
    } catch (err) {
      if (forceAuth) {
        notifyError(err, 'Erreur chargement des données.');
      }
    } finally {
      setFirestoreUsersLoaded(true);
      if (forceAuth) ops.setLoadingFirestoreAdmin(false);
    }
  };

  const loadOverview = (silent = false) => {
    lastOverviewPollAtRef.current = Date.now();
    if (!silent) setLoading(true);
    Promise.all([
      api.getAdminOverview(),
      silent ? Promise.resolve(null) : api.getNayoDailyReport(lang).catch(() => null),
      fetchVisitorStatsStrict().catch(() => null),
      Promise.all([
        fetchBroadcastsOnline().catch(() => [] as BroadcastMessageRecord[]),
        silent
          ? Promise.resolve([] as BroadcastMessageRecord[])
          : api.getPublicBroadcasts().then((r) => r.broadcasts).catch(() => [] as BroadcastMessageRecord[]),
      ]),
      silent ? Promise.resolve(null) : fetchAppSettingsDocOnline().catch(() => null),
      silent ? Promise.resolve(null) : fetchBannersOnline(true).catch(() => null),
      silent ? Promise.resolve(null) : fetchOnlinePartners(true).catch(() => null),
      silent ? Promise.resolve(null) : fetchPricingRatesOnline().catch(() => null),
      silent ? Promise.resolve(null) : fetchPaymentNumbersOnline().catch(() => null),
      silent ? Promise.resolve(null) : fetchPubZonePricingOnline().catch(() => null),
      silent ? Promise.resolve(null) : fetchGlobalMessageOnline().catch(() => null),
      silent ? Promise.resolve(null) : fetchCountryRestrictionsOnline().catch(() => null),
      silent ? Promise.resolve(null) : api.adminGetCountryRestrictions().catch(() => null),
    ])
      .then(
        ([
          res,
          repRes,
          vStats,
          [fsBroadcasts, srvBroadcasts],
          appCfg,
          fsBanners,
          fsPartners,
          fsPricingRates,
          fsPayNumbers,
          fsPubZonePricing,
          fsGlobalMsg,
          fsCountryStatuses,
          srvCountryRestrictions,
        ]) => {
          setServerVerifiedAdmin(true);
          setErrorMsg(null);
          if (Array.isArray(res?.deletedBillboardAdIds)) {
            syncServerDeletedAdIds(res.deletedBillboardAdIds);
          }
          if (Array.isArray(res?.deletedUserIds)) {
            syncServerDeletedUserIds(res.deletedUserIds);
          }
          const deletedIds = getLocallyDeletedUserIds();
          for (const delId of res?.deletedUserIds || []) {
            deletedIds.add(delId);
          }
          lastFirestoreUsersRef.current = lastFirestoreUsersRef.current.filter((u) => !deletedIds.has(u.id));
          setData((prev) => {
            const prevCodeMap = new Map<string, string>();
            if (prev?.users) {
              for (const pu of prev.users) {
                if (pu.adminVisibleCode && /^\d{4}$/.test(pu.adminVisibleCode)) {
                  prevCodeMap.set(pu.id, pu.adminVisibleCode);
                }
              }
            }
            const nextUsers = res.users
              .filter((u) => !deletedIds.has(u.id))
              .map((u) => {
                const forcedCode =
                  members.recentlyResetCodesRef.current[u.id] ||
                  (!u.adminVisibleCode ? prevCodeMap.get(u.id) : undefined);
                return forcedCode ? { ...u, adminVisibleCode: forcedCode } : u;
              });
            const cachedFsUsers = lastFirestoreUsersRef.current;
            if (cachedFsUsers.length > 0) {
              const seenPhones = new Set(
                nextUsers.map((u) => normalizeKinshasaPhone(u.phone || '')).filter((p) => p.length >= 8)
              );
              const seenEmails = new Set(
                nextUsers.map((u) => (u.email || '').trim().toLowerCase()).filter(Boolean)
              );
              const seenIds = new Set(nextUsers.map((u) => u.id));
              for (const fu of cachedFsUsers) {
                if (deletedIds.has(fu.id)) continue;
                const fp = normalizeKinshasaPhone(fu.phone || '');
                const fe = (fu.email || '').trim().toLowerCase();
                if (seenIds.has(fu.id)) continue;
                if (fp.length >= 8 && seenPhones.has(fp)) continue;
                if (fe && seenEmails.has(fe)) continue;
                const recentCode = members.recentlyResetCodesRef.current[fu.id] || prevCodeMap.get(fu.id);
                nextUsers.push(recentCode ? { ...fu, adminVisibleCode: recentCode } : fu);
                seenIds.add(fu.id);
                if (fp.length >= 8) seenPhones.add(fp);
                if (fe) seenEmails.add(fe);
              }
            }
            return {
              ...res,
              users: nextUsers,
            };
          });
          if (vStats && (vStats.total > 0 || vStats.dailyLog.length > 0)) ops.setVisitorStats(vStats);
          if (fsBanners) ops.setBannersList(fsBanners);
          if (fsPartners) ops.setPartnersFirestoreList(fsPartners);
          if (fsCountryStatuses || srvCountryRestrictions?.countryStatuses) {
            setCountryStatuses((prev) => ({
              ...prev,
              ...(fsCountryStatuses || {}),
              ...(srvCountryRestrictions?.countryStatuses || {}),
            }));
          }
          if (fsPubZonePricing || res.adZonePricing) {
            ops.setAdZonePricing(fsPubZonePricing || res.adZonePricing || DEFAULT_PUB_ZONE_PRICING);
          }
          const mergedBroadcastMap = new Map<string, BroadcastMessageRecord>();
          for (const bc of [...srvBroadcasts, ...fsBroadcasts]) {
            if (bc && bc.message) mergedBroadcastMap.set(bc.id, bc);
          }
          ops.setBroadcastsList(
            Array.from(mergedBroadcastMap.values()).sort(
              (a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)
            )
          );
          setLastSeenCounts((prev) =>
            prev ?? {
              users: res.users.length,
              drafts: res.registrationDrafts?.length || 0,
              problems: res.problemRequests?.length || 0,
            }
          );
          if (repRes?.report) ops.setDailyReport(repRes.report);
          if (!silent && res.siteSettings) {
            ops.setSettingsForm(res.siteSettings);
            const resolvedSub = resolveSubscriptionConfig(res.subscriptionConfig, appCfg);
            const hydratedMatrix = sanitizeCategoryPricing(
              fsPricingRates?.categoryPricing ?? res.subscriptionConfig?.categoryPricing,
              {
                EXPERT: resolvedSub.priceExpertCdf,
                VENDEUR: resolvedSub.priceVendeurCdf,
                FOURNISSEUR: resolvedSub.priceFournisseurCdf,
                ENTREPRISE: resolvedSub.priceEntrepriseCdf,
              }
            );
            ops.setCategoryPricingState(hydratedMatrix);
            const hydratedNumbers =
              fsPayNumbers && fsPayNumbers.length > 0
                ? sanitizePaymentNumbers(fsPayNumbers)
                : res.paymentNumbers && res.paymentNumbers.length > 0
                  ? sanitizePaymentNumbers(res.paymentNumbers)
                  : resolvePaymentNumbers(resolvedSub, appCfg);
            ops.setPaymentNumbersList(hydratedNumbers);
            ops.setPriceExpertInput(String(hydratedMatrix.EXPERT.C));
            ops.setPriceVendeurInput(String(hydratedMatrix.VENDEUR.C));
            ops.setPriceFournisseurInput(String(hydratedMatrix.FOURNISSEUR.C));
            ops.setPriceEntrepriseInput(String(hydratedMatrix.ENTREPRISE.C));
            ops.setMpesaNumberInput(resolvedSub.mpesaNumber || '+243 82 13 38 794');
            ops.setMpesaNameInput(resolvedSub.mpesaName || 'GADI EZRA');
            if (fsGlobalMsg) {
              ops.setGlobalMsgTitleInput(fsGlobalMsg.title);
              ops.setGlobalMsgSubtitleInput(fsGlobalMsg.subtitle);
              ops.setGlobalMsgEnabledInput(fsGlobalMsg.enabled);
            } else if (typeof fsPricingRates?.freeUntilJanuary === 'boolean') {
              ops.setGlobalMsgEnabledInput(fsPricingRates.freeUntilJanuary);
            }
            if (appCfg || fsPricingRates) {
              if (appCfg) {
                ops.setMaxPriceFilterInput(String(appCfg.maxPriceFilter));
                ops.setPriorityPhotoInput(appCfg.priorityPhotoUrl || '');
                ops.setPriorityTitleInput(appCfg.priorityTitle || '');
                ops.setPriorityLinkInput(appCfg.priorityLink || '');
                if (appCfg.defaultLanguage) ops.setDefaultLanguageInput(appCfg.defaultLanguage);
                if (appCfg.enabledLanguages && appCfg.enabledLanguages.length > 0) {
                  ops.setEnabledLanguagesInput(appCfg.enabledLanguages);
                }
              }
              ops.setUsdRateInput(String(fsPricingRates?.usdToCdf ?? appCfg?.tauxUSD ?? res.exchangeRates.usdToCdf));
              ops.setEurRateInput(String(fsPricingRates?.eurToCdf ?? appCfg?.tauxEUR ?? res.exchangeRates.eurToCdf));
            } else {
              ops.setUsdRateInput(String(res.exchangeRates.usdToCdf));
              ops.setEurRateInput(String(res.exchangeRates.eurToCdf));
            }
          }
          if (res.adminPhone && !ops.credNewWhatsapp) {
            ops.setCredNewWhatsapp(res.adminPhone);
          }
          if (convModalIdRef.current) {
            ops.setConversationModal(res.conversations.find((c) => c.id === convModalIdRef.current) || null);
          }
          if (!silent && dossierUserIdRef.current) {
            void api
              .adminGetMemberDossier(dossierUserIdRef.current)
              .then(setDossierModal)
              .catch(() => {});
          }
          void loadFirestoreAdminData(false);
        }
      )
      .catch((err) => {
        const status = (err as { status?: number })?.status;
        if (status === 401 || status === 403) {
          if (silent) {
            api
              .getMe()
              .then((meRes) => {
                if (meRes?.user?.role !== 'ADMIN') {
                  setServerVerifiedAdmin(false);
                  setData(null);
                  onLogout();
                }
              })
              .catch((meErr) => {
                const meStatus = (meErr as { status?: number })?.status;
                if (meStatus === 401 || meStatus === 403) {
                  setServerVerifiedAdmin(false);
                  setData(null);
                  onLogout();
                }
              });
            return;
          }
          setServerVerifiedAdmin(false);
          setData(null);
          onLogout();
          return;
        }
        if (!silent) {
          setErrorMsg(err instanceof Error ? err.message : 'Erreur chargement Administrateur.');
        }
      })
      .finally(() => {
        setOverviewLoaded(true);
        if (!silent) setLoading(false);
      });
  };

  loadOverviewRef.current = loadOverview;
  loadFirestoreAdminDataRef.current = loadFirestoreAdminData;

  useEffect(() => {
    convModalIdRef.current = ops.conversationModal?.id || null;
  }, [ops.conversationModal?.id]);

  useEffect(() => {
    dossierUserIdRef.current = dossierModal?.user.id || null;
  }, [dossierModal?.user.id]);

  useEffect(() => {
    let active = true;
    const unsubs: Array<() => void> = [];
    if (!document.hidden) {
      loadOverviewRef.current(false);
    }
    const pollTimer = window.setInterval(() => {
      if (document.hidden) return;
      loadOverviewRef.current(true);
    }, 60_000);
    const onVisibility = () => {
      if (!document.hidden && Date.now() - lastOverviewPollAtRef.current >= 60_000) {
        loadOverviewRef.current(lastOverviewPollAtRef.current === 0 ? false : true);
      }
    };
    document.addEventListener('visibilitychange', onVisibility);

    const unsubAdsDirect = subscribeOnlineBillboardAds(
      (adsList) => {
        if (!active) return;
        ads.setFirestoreAdsSynced(true);
        ads.setFirestoreBillboardAds(Array.isArray(adsList) ? adsList : []);
      },
      undefined,
      500,
      isFirebaseAdminSignedIn()
    );
    unsubs.push(unsubAdsDirect);

    const attachFirestoreListeners = () => {
      if (!active || unsubs.length > 1) return;
      unsubs.push(
        subscribeAbonnementsOnline((abos) => {
          boss.setFirestoreAbonnements(Array.isArray(abos) ? abos : []);
        }),
        subscribeBlockedAttemptsOnline((attempts) => {
          boss.setFirestoreBlockedAttempts(Array.isArray(attempts) ? attempts : []);
        }),
        subscribePaiementsRecusOnline((items) => {
          boss.setFirestorePaiementsRecus(Array.isArray(items) ? items : []);
        }),
        subscribeReclamationsOnline((items) => {
          boss.setFirestoreReclamations(Array.isArray(items) ? items : []);
        }),
        subscribeCountryRestrictionsOnline((statuses) => {
          if (statuses && typeof statuses === 'object') {
            setCountryStatuses((prev) => ({ ...prev, ...statuses }));
          }
        })
      );
    };

    void testConnection().then((ok) => {
      if (ok && active) {
        attachFirestoreListeners();
      }
    });

    const readinessFallbackTimer = window.setTimeout(() => {
      if (!active) return;
      setAuthCheckDone(true);
      setFirestoreUsersLoaded(true);
    }, 4000);

    const unsubAuth = subscribeFirebaseAdminAuth((_user, isAdmin) => {
      setFirebaseAdminConnected(isAdmin);
      setAuthCheckDone(true);
      if (isAdmin) {
        void migratePublicitesSecretFieldsToAdminOnly()
          .then(() => recoverLostVideosAndPurgeDemosOnline())
          .then(() => fetchOnlineBillboardAds(true))
          .then((adsList) => {
            if (active && Array.isArray(adsList)) {
              ads.setFirestoreAdsSynced(true);
              ads.setFirestoreBillboardAds(adsList);
            }
          })
          .catch(() => {});
        void testConnection({ forceRefresh: true }).then((ok) => {
          if (ok && active) attachFirestoreListeners();
        });
        void loadFirestoreAdminDataRef.current(false);
      } else {
        setFirestoreUsersLoaded(true);
      }
    });

    return () => {
      active = false;
      window.clearInterval(pollTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearTimeout(readinessFallbackTimer);
      unsubs.forEach((fn) => fn());
      unsubAuth();
    };
  }, [firebaseAdminConnected]);

  if (loading && (!serverVerifiedAdmin || !data)) {
    return (
      <div className="max-w-7xl mx-auto px-4 py-10 text-sm text-slate-500">
        Vérification serveur sécurisée du COMPTE ADMINISTRATEUR NAYOPRO...
      </div>
    );
  }

  if (!serverVerifiedAdmin || errorMsg || !data) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-4">
        <div className="p-5 rounded-2xl bg-red-50 border border-red-200 text-red-800 text-sm font-semibold space-y-3">
          <p>{errorMsg || 'Vérification serveur Administrateur requise.'}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => loadOverview(false)}
              className="px-4 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-extrabold hover:bg-[#0D3678]"
            >
              Réessayer
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2 rounded-xl bg-white border border-red-300 text-red-700 text-xs font-extrabold hover:bg-red-100"
            >
              Déconnexion
            </button>
          </div>
        </div>
      </div>
    );
  }

  const { securityAlerts } = data;
  const openSosCount = (data.sosAlerts || []).filter((s) => s.status !== 'RÉSOLU').length;
  const openProblemsCount = (data.problemRequests || []).filter((p) => p.status === 'NOUVEAU').length;
  const unreadNotificationsList = (data.adminNotifications || []).filter((n) => !n.read);
  const newContactMessagesCount = (data.contactMessages || []).filter((c) => c.status === 'NOUVEAU').length;
  const unreadUsers = lastSeenCounts ? Math.max(0, data.users.length - lastSeenCounts.users) : 0;
  const unreadDrafts = lastSeenCounts
    ? Math.max(0, (data.registrationDrafts?.length || 0) - lastSeenCounts.drafts)
    : 0;
  const unreadProblems = lastSeenCounts
    ? Math.max(0, (data.problemRequests?.length || 0) - lastSeenCounts.problems)
    : 0;
  const totalUnreadBell =
    unreadNotificationsList.length > 0
      ? unreadNotificationsList.length + unreadDrafts
      : unreadUsers + unreadDrafts + unreadProblems + newContactMessagesCount;

  const handleToggleBell = () => {
    if (!bellOpen) {
      setBellSnapshot({
        users: unreadUsers,
        drafts: unreadDrafts,
        problems: unreadProblems,
      });
      setLastSeenCounts({
        users: data.users.length,
        drafts: data.registrationDrafts?.length || 0,
        problems: data.problemRequests?.length || 0,
      });
      setBellOpen(true);
    } else {
      setBellOpen(false);
    }
  };

  const handleMarkNotificationsRead = async (notifId?: string) => {
    try {
      const res = await api.adminMarkNotificationsRead(notifId);
      setData((prev) =>
        prev
          ? {
              ...prev,
              adminNotifications: res.adminNotifications,
              stats: res.stats,
            }
          : prev
      );
    } catch {
      // ignore transient network failure
    }
  };

  const totalRedAlerts =
    (securityAlerts?.newReports.length || 0) +
    (securityAlerts?.repeatReportedAccounts.length || 0) +
    (securityAlerts?.suspectConversations.length || 0) +
    openSosCount;

  const MENUS: {
    id: AdminMenu;
    keyId?: string;
    label: string;
    icon: React.ReactNode;
    badge?: number;
    isActive?: boolean;
    onSelect?: () => void;
  }[] = [
    { id: 'dashboard', label: tr.menus.dashboard, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'founder', label: tr.menus.founder, icon: <Crown className="w-4 h-4 text-[#FFC107]" />, badge: ads.mergedAdminAds.length },
    { id: 'pricing', label: tr.menus.pricing, icon: <ArrowRightLeft className="w-4 h-4" /> },
    { id: 'visitors', label: tr.menus.visitors, icon: <BarChart3 className="w-4 h-4" />, badge: ops.effectiveVisitorStats.total },
    { id: 'members', label: tr.menus.members, icon: <Users className="w-4 h-4" />, badge: membersListReady ? members.nonAdminUsers.length : undefined },
    {
      id: 'subscriptions',
      label: tr.menus.subscriptions,
      icon: <BadgeCheck className="w-4 h-4" />,
      badge: members.subscriptionBuckets.EN_ATTENTE.length + (data.payments || []).filter((p) => p.status === 'En attente').length,
    },
    { id: 'quotes', label: tr.menus.quotes, icon: <FileText className="w-4 h-4" />, badge: (data.quotes || []).length },
    { id: 'invoices', label: tr.menus.invoices, icon: <CreditCard className="w-4 h-4" />, badge: (data.invoices || []).length },
    {
      id: 'orders-market',
      label: tr.menus['orders-market'],
      icon: <Package className="w-4 h-4" />,
      badge: (data.materialOrders || []).filter((o) => o.status !== 'LIVRÉE' && o.status !== 'ANNULÉE').length,
    },
    { id: 'machinery', label: tr.menus.machinery, icon: <Truck className="w-4 h-4" />, badge: (data.machineryFleet || []).length },
    { id: 'ads', label: tr.menus.ads, icon: <Megaphone className="w-4 h-4" />, badge: ads.activeAdsCount },
    { id: 'partenaires', label: tr.menus.partenaires, icon: <Handshake className="w-4 h-4" />, badge: data.partners?.length || 0 },
    { id: 'demandes-photo', label: tr.menus['demandes-photo'], icon: <Camera className="w-4 h-4" />, badge: openProblemsCount },
    { id: 'posters', label: tr.menus.posters, icon: <ImageIcon className="w-4 h-4" />, badge: (data.marketingPosters || []).length },
    {
      id: 'catalogue',
      label: tr.menus.catalogue,
      icon: <FolderKanban className="w-4 h-4" />,
      isActive: menu === 'catalogue' && ops.catalogTab !== 'products',
      onSelect: () => {
        if (ops.catalogTab === 'products') ops.setCatalogTab('departments');
        setMenu('catalogue');
      },
    },
    { id: 'espace', label: tr.menus.espace, icon: <Sparkles className="w-4 h-4" />, badge: data.espacePosts?.length || 0 },
    { id: 'security', label: tr.menus.security, icon: <ShieldAlert className="w-4 h-4" />, badge: totalRedAlerts },
    { id: 'assistant', label: tr.menus.assistant, icon: <Bot className="w-4 h-4" /> },
    { id: 'settings', label: tr.menus.settings, icon: <Settings className="w-4 h-4" /> },
    { id: 'cms-public', label: tr.menus['cms-public'], icon: <Sparkles className="w-4 h-4 text-[#00C2A8]" /> },
    { id: 'private-vault', label: tr.menus['private-vault'], icon: <Lock className="w-4 h-4 text-amber-500" /> },
    {
      id: 'countries',
      label: tr.menus.countries,
      icon: <Globe className="w-4 h-4 text-[#071A3E]" />,
      badge: Object.values(countryStatuses).filter((st) => st === 'VIEW_ONLY' || st === 'BLOCKED_TOTAL').length,
    },
    { id: 'hierarchy-staff', label: tr.menus['hierarchy-staff'], icon: <Users className="w-4 h-4 text-[#00C2A8]" /> },
    { id: 'identity-checks', label: tr.menus['identity-checks'], icon: <FileCheck2 className="w-4 h-4 text-[#FFC107]" /> },
    {
      id: 'boss-alerts',
      label: tr.menus['boss-alerts'],
      icon: <ShieldAlert className="w-4 h-4 text-red-500" />,
      badge: boss.bossAlertsData?.alerts.filter((a) => !a.blocked).length || 0,
    },
    {
      id: 'backups',
      label: tr.menus.backups,
      icon: <Archive className="w-4 h-4 text-[#00C2A8]" />,
      badge: boss.backupMeta?.backups.length || 0,
    },
    {
      id: 'journal-r32',
      label: tr.menus['journal-r32'],
      icon: <History className="w-4 h-4 text-[#00C2A8]" />,
    },
    {
      id: 'bibliotheque-admin',
      label: tr.menus['bibliotheque-admin'],
      icon: <BookOpen className="w-4 h-4 text-blue-400" />,
    },
    {
      id: 'communaute-admin',
      label: tr.menus['communaute-admin'],
      icon: <Users className="w-4 h-4 text-[#00C2A8]" />,
      isActive: menu === 'communaute-admin' && bossPanelTab === 'communaute_hub',
      onSelect: () => {
        setBossPanelTab('communaute_hub');
        setMenu('communaute-admin');
      },
    },
    {
      id: 'catalogue',
      keyId: 'catalogue-produits',
      label: '26. Catalogue Produits',
      icon: <Package className="w-4 h-4 text-[#00C2A8]" />,
      badge: (data.materials || []).length,
      isActive: menu === 'catalogue' && ops.catalogTab === 'products',
      onSelect: () => {
        ops.setCatalogTab('products');
        setMenu('catalogue');
      },
    },
    {
      id: 'communaute-admin',
      keyId: 'videos-photos-admin',
      label: '27. Vidéos & Photos',
      icon: <ImageIcon className="w-4 h-4 text-[#FFC107]" />,
      isActive: menu === 'communaute-admin' && bossPanelTab === 'videos',
      onSelect: () => {
        setBossPanelTab('videos');
        setMenu('communaute-admin');
      },
    },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 lg:px-8 py-6 pb-24 space-y-5">
      {/* BARRE DE NAVIGATION ADMIN HAUT : ACCUEIL, EXPERT, MARCHÉ, CIEL OUVERT, PROFIL, INSCRIRE, BUREAU, TV */}
      <div className="bg-[#071A3E] text-white rounded-2xl p-3 sm:p-4 flex flex-wrap items-center justify-between gap-3 border border-slate-800 shadow-xl">
        <div className="flex items-center gap-2">
          <span className="font-display font-black text-xs sm:text-sm text-[#FFC107]">NAYOPRO ADMIN</span>
          <span className="text-[11px] text-slate-300 hidden sm:inline">({ADMIN_FOUNDER_EMAIL})</span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 text-xs font-extrabold">
          <button
            type="button"
            onClick={() => (onOpenSitePage ? onOpenSitePage('home') : void onEnterClientMode?.({ tab: 'home' }))}
            className="px-3 py-1.5 rounded-xl bg-[#1490A8] text-white hover:opacity-90 flex items-center gap-1 transition-colors shadow-xs"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Page Accueil</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setInscrireShortcutRole('CLIENT');
              setInscrireShortcutTick((t) => t + 1);
              setMenu('founder');
            }}
            className="px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-[#071A3E] font-black flex items-center gap-1 transition-colors shadow-xs"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>INSCRIRE</span>
          </button>
          <button
            type="button"
            onClick={() => setMenu('founder')}
            className={`px-3 py-1.5 rounded-xl transition-colors font-black flex items-center gap-1 shadow-xs ${
              menu === 'founder'
                ? 'bg-[#FFC107] text-[#071A3E]'
                : 'bg-gradient-to-r from-amber-500 to-amber-400 text-[#071A3E] hover:from-amber-400 hover:to-amber-300'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            <span>Admin Fondateur</span>
          </button>
          <button
            type="button"
            onClick={() => setMenu('hierarchy-staff')}
            className={`px-3 py-1.5 rounded-xl transition-colors font-black flex items-center gap-1 ${
              menu === 'hierarchy-staff' ? 'bg-[#00C2A8] text-[#071A3E]' : 'bg-white/10 text-white hover:bg-white/20'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Employés</span>
          </button>
          <button
            type="button"
            onClick={() => setMenu('identity-checks')}
            className={`px-3 py-1.5 rounded-xl transition-colors font-black flex items-center gap-1 ${
              menu === 'identity-checks' ? 'bg-[#FFC107] text-[#071A3E]' : 'bg-white/10 text-[#FFC107] hover:bg-white/20'
            }`}
          >
            <FileCheck2 className="w-3.5 h-3.5" />
            <span>Identités</span>
          </button>
          <button
            type="button"
            onClick={() => (onOpenSitePage ? onOpenSitePage('experts') : setMenu('members'))}
            className={`px-3 py-1.5 rounded-xl transition-colors ${menu === 'members' ? 'bg-[#FFC107] text-[#071A3E]' : 'bg-white/10 text-white hover:bg-white/20'}`}
          >
            Page Expert
          </button>
          <button
            type="button"
            onClick={() => (onOpenSitePage ? onOpenSitePage('market') : setMenu('orders-market'))}
            className={`px-3 py-1.5 rounded-xl transition-colors ${menu === 'orders-market' ? 'bg-[#FFC107] text-[#071A3E]' : 'bg-white/10 text-white hover:bg-white/20'}`}
          >
            Page Marché
          </button>
          {onOpenSitePage && (
            <>
              <button
                type="button"
                onClick={() => onOpenSitePage('ciel-ouvert')}
                className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-[#FFC107] hover:bg-amber-500/30 transition-colors"
              >
                Ciel Ouvert
              </button>
              <button
                type="button"
                onClick={() => onOpenSitePage('profile')}
                className="px-3 py-1.5 rounded-xl bg-white/10 text-white hover:bg-white/20 transition-colors"
              >
                Page Profil
              </button>
              <button
                type="button"
                onClick={() => onOpenSitePage('wallet')}
                className="px-3 py-1.5 rounded-xl bg-white/10 text-white hover:bg-white/20 transition-colors"
              >
                Wallet
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setMenu('dashboard')}
            className={`px-3 py-1.5 rounded-xl transition-colors ${menu === 'dashboard' ? 'bg-[#FFC107] text-[#071A3E]' : 'bg-white/10 text-white hover:bg-white/20'}`}
          >
            Bureau
          </button>
          <button
            type="button"
            onClick={() => setMenu('ads')}
            className={`px-3 py-1.5 rounded-xl transition-colors ${menu === 'ads' ? 'bg-[#FFC107] text-[#071A3E]' : 'bg-white/10 text-white hover:bg-white/20'}`}
          >
            Panneau
          </button>
          <button
            type="button"
            onClick={() => (onOpenStandbyTv ? onOpenStandbyTv() : void onEnterClientMode?.({ openStandby: true }))}
            className="px-3 py-1.5 rounded-xl bg-purple-600 text-white hover:bg-purple-700 flex items-center gap-1 transition-colors shadow-xs"
          >
            <Moon className="w-3.5 h-3.5" />
            <span>TV</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="px-3 py-1.5 rounded-xl bg-red-600 text-white hover:bg-red-700 flex items-center gap-1 transition-colors shadow-xs"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>Déconnexion</span>
          </button>
        </div>
      </div>

      {/* EN-TÊTE COMPTE ADMINISTRATEUR NAYOPRO + 4 LANGUES + CLOCHE TEMPS RÉEL */}
      <div className="bg-[#071A3E] text-white rounded-3xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border border-slate-800 relative">
        <div>
          <p className="text-xs font-extrabold text-[#00C2A8] flex items-center gap-1.5 uppercase tracking-wider">
            <ShieldCheck className="w-4 h-4" />
            {tr.badge}
          </p>
          <h1 className="font-display font-extrabold text-xl sm:text-2xl mt-1">{tr.title}</h1>
          <p className="text-xs text-slate-300 mt-1">{tr.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center bg-white/10 rounded-xl p-1 gap-0.5">
            {LANGUES_INTERIEUR_OPTIONS.map((opt) => (
              <button
                key={opt.code}
                type="button"
                onClick={() => {
                  const res = changerLangueInterieur(opt.code);
                  if (res.ok) setLang(res.lang);
                }}
                title={opt.label}
                className={`px-2 py-1 rounded-lg text-[10px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap ${
                  lang === opt.code ? 'bg-[#00C2A8] text-[#071A3E]' : 'text-white/80 hover:text-white'
                }`}
              >
                <span aria-hidden="true">{opt.flag}</span>
                <span>{opt.short}</span>
              </button>
            ))}
          </div>

          <div className="relative">
            <button
              type="button"
              onClick={handleToggleBell}
              aria-label={tx(lang, 'Notifications en temps réel', 'Biyebisi na ntango ya solo', 'Real-time notifications', 'Arifa za moja kwa moja')}
              className="relative inline-flex items-center justify-center min-w-[40px] min-h-[38px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
            >
              <Bell className="w-4 h-4" />
              {totalUnreadBell > 0 && (
                <span className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[10px] font-extrabold flex items-center justify-center">
                  {totalUnreadBell}
                </span>
              )}
            </button>
            {bellOpen && (
              <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white text-slate-900 shadow-2xl border border-slate-200 p-4 z-40 space-y-2.5 text-xs">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2 gap-2">
                  <strong className="text-[#071A3E]">{tx(lang, 'Notifications Temps Réel', 'Biyebisi ya Sikoyo', 'Real-time Notifications', 'Arifa za Moja kwa Moja')}</strong>
                  <div className="flex items-center gap-2">
                    {unreadNotificationsList.length > 0 && (
                      <button
                        type="button"
                        onClick={() => void handleMarkNotificationsRead()}
                        className="text-[10px] font-extrabold text-[#00C2A8] hover:underline"
                      >
                        Tout marquer lu
                      </button>
                    )}
                    <button type="button" onClick={() => setBellOpen(false)} className="text-slate-400">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[10px] pb-1">
                  <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-bold">
                    Admin : Actif
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold ${
                      data.notificationChannels?.emailConfigured
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    Email : {data.notificationChannels?.emailConfigured ? 'Configuré' : 'Non configuré'}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded font-bold ${
                      data.notificationChannels?.whatsappConfigured
                        ? 'bg-emerald-100 text-emerald-900'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    WhatsApp API : {data.notificationChannels?.whatsappConfigured ? 'Configuré' : 'Non configuré'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setMenu('members');
                      setBellOpen(false);
                    }}
                    className="text-left p-2 rounded-xl bg-slate-50 hover:bg-emerald-50 flex justify-between"
                  >
                    <span>{tx(lang, 'Membres', 'Bato', 'Members', 'Wanachama')}</span>
                    <strong className="font-mono-num text-[#00C2A8]">+{bellSnapshot.users}</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenu('members');
                      members.setShowIncompleteDrafts(true);
                      setBellOpen(false);
                    }}
                    className="text-left p-2 rounded-xl bg-slate-50 hover:bg-amber-50 flex justify-between"
                  >
                    <span>{tx(lang, 'Incomplets', 'Esili te', 'Drafts', 'Rasimu')}</span>
                    <strong className="font-mono-num text-amber-600">
                      {bellSnapshot.drafts > 0 ? `+${bellSnapshot.drafts}` : data.registrationDrafts?.length || 0}
                    </strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenu('assistant');
                      setBellOpen(false);
                    }}
                    className="text-left p-2 rounded-xl bg-slate-50 hover:bg-emerald-50 flex justify-between"
                  >
                    <span>{tx(lang, 'Contacts', 'Contacts', 'Contacts', 'Mawasiliano')}</span>
                    <strong className="font-mono-num text-[#071A3E]">{newContactMessagesCount}</strong>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMenu('demandes-photo');
                      setBellOpen(false);
                    }}
                    className="text-left p-2 rounded-xl bg-slate-50 hover:bg-emerald-50 flex justify-between"
                  >
                    <span>{tx(lang, 'Photo Probl.', 'Photo', 'Photo Req.', 'Maombi')}</span>
                    <strong className="font-mono-num text-[#071A3E]">
                      {bellSnapshot.problems > 0 ? `+${bellSnapshot.problems}` : openProblemsCount}
                    </strong>
                  </button>
                </div>
                {(data.adminNotifications || []).length > 0 && (
                  <div className="border-t border-slate-100 pt-2 space-y-1.5 max-h-60 overflow-y-auto">
                    {(data.adminNotifications || []).slice(0, 10).map((n) => (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          if (!n.read) void handleMarkNotificationsRead(n.id);
                          setMenu(n.targetMenu);
                          setBellOpen(false);
                        }}
                        className={`w-full text-left p-2 rounded-xl border transition-colors ${
                          n.read
                            ? 'bg-slate-50/70 border-slate-100 text-slate-600'
                            : 'bg-emerald-50/70 border-emerald-200 text-[#071A3E]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-[#071A3E] text-[#FFC107] text-[9px] font-black">
                            {n.type}
                          </span>
                          <span className="text-[10px] font-mono-num text-slate-500">
                            {formatDateTimeFr(n.createdAt)}
                          </span>
                        </div>
                        <p className="font-bold mt-1 leading-snug">{n.title}</p>
                        <p className="text-[11px] text-slate-600 line-clamp-2">{n.summary}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => void boss.handleCheckFirebaseReadiness()}
            disabled={boss.checkingFirebaseReady}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-[#071A3E] text-xs font-black whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <ShieldCheck className="w-4 h-4" />
            {boss.checkingFirebaseReady ? 'Vérification...' : 'Vérifier Firebase'}
          </button>
          <button
            type="button"
            onClick={() => void ops.handleSyncAllToFirebase()}
            disabled={ops.syncingFirestore || ops.loadingSyncPreview}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 text-white text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Upload className="w-4 h-4" />
            {ops.syncingFirestore
              ? tx(lang, 'Synchro...', 'Ezali kotinda...', 'Syncing...', 'Inasawazisha...')
              : ops.loadingSyncPreview
                ? 'Aperçu...'
                : tx(lang, 'Synchroniser vers Firebase', 'Tinda na Firebase', 'Sync to Firebase', 'Sawazisha Firebase')}
          </button>
          <button
            type="button"
            onClick={() => void ops.handleVerifyClientMode()}
            disabled={ops.verifyingClient}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <Eye className="w-4 h-4 text-[#FFC107]" />
            {ops.verifyingClient
              ? tx(lang, 'Ouverture...', 'Ezali kofungola...', 'Opening...', 'Inafungua...')
              : tx(lang, 'Vérifier en mode Client', 'Tala lokola Client', 'Verify Client Mode', 'Kagua kama Mteja')}
          </button>
          {onEnterClientMode && (
            <button
              type="button"
              onClick={() => void ops.handleEnterClientModeClick({ tab: 'market' })}
              disabled={ops.enteringClientMode}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] text-xs font-black whitespace-nowrap shrink-0 shadow-sm disabled:opacity-60"
            >
              <Users className="w-4 h-4" />
              {ops.enteringClientMode ? 'Ouverture...' : 'Commander comme un client'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void boss.handleExportAllData()}
            disabled={boss.exportingBackup || isLocked('dl-export-backup')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <BusyLabel
              busy={boss.exportingBackup || isLocked('dl-export-backup')}
              label={tx(lang, 'Exporter mes données', 'Bimisa ba données', 'Export Data', 'Hamisha Data')}
              loadingText={tx(lang, 'Chargement...', 'Ezali kokota...', 'Loading...', 'Inapakia...')}
              icon={<Download className="w-4 h-4" />}
            />
          </button>
          <button
            type="button"
            onClick={() => boss.importBackupInputRef.current?.click()}
            disabled={boss.importingBackup}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold whitespace-nowrap shrink-0"
          >
            <Upload className="w-4 h-4 text-[#FFC107]" />
            {tx(lang, 'Importer mes données', 'Kotisa ba données', 'Import Data', 'Ingiza Data')}
          </button>
          <input
            ref={boss.importBackupInputRef}
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0] || null;
              e.target.value = '';
              void boss.handleSelectBackupFile(file);
            }}
          />
          <button
            type="button"
            onClick={() => {
              void checkAndApplyAppUpdate({ force: true }).then((result) => {
                if (result.updated) {
                  setActionNotice(
                    tx(
                      lang,
                      'Nouvelle version détectée — actualisation automatique sans déconnexion...',
                      'Version ya sika emonani — ezali kobongisa mbala moko...',
                      'New version detected — refreshing automatically without logout...',
                      'Toleo jipya limegunduliwa — inasasisha bila kutoka...'
                    )
                  );
                } else {
                  loadOverview(false);
                }
              });
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold whitespace-nowrap shrink-0"
          >
            <RefreshCw className="w-4 h-4" />
            {tr.refresh}
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFC107] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0"
          >
            <LogOut className="w-4 h-4" />
            {tr.logout}
          </button>
        </div>
      </div>

      {/* CENTRE DE CONTRÔLE RÉEL (RÈGLE 17 : VÉRIFIER FIREBASE + SYNCHRONISER AVEC APERÇU & SAUVEGARDE PRÉALABLE) */}
      <AdminControlCenterPanel
        verificationReport={boss.firebaseVerificationReport}
        checkingFirebase={boss.checkingFirebaseReady}
        onRunVerifyFirebase={() => void boss.handleCheckFirebaseReadiness()}
        syncPreview={ops.firebaseSyncPreview}
        loadingSyncPreview={ops.loadingSyncPreview}
        syncingFirestore={ops.syncingFirestore}
        onConfirmSync={() => void ops.handleConfirmFirebaseSync()}
        onCancelSync={ops.handleCancelFirebaseSync}
        syncReport={ops.firebaseSyncReport}
        onDismissSyncReport={() => ops.setFirebaseSyncReport(null)}
      />

      {/* RÈGLE 28 — CENTRE DE CONTRÔLE ADMIN (MESURES RÉELLES, 9 CARTES) */}
      <AdminRule28ControlCenterPanel />

      {/* BOUTON MARCHÉ CIEL OUVERT : [ ACTIVER / DÉSACTIVER ] — INTERRUPTEUR MAÎTRE BOSS */}
      {(() => {
        const coLoaded = Boolean(ops.cielOuvertSchedule);
        const coEnabled = Boolean(ops.cielOuvertSchedule?.enabled);
        const coMode = ops.cielOuvertSchedule?.mode;
        return (
          <div
            className={`rounded-3xl border-2 p-4 sm:p-5 transition-all shadow-md flex flex-col md:flex-row md:items-center justify-between gap-4 ${
              !coLoaded
                ? 'bg-slate-800 border-slate-600 text-white'
                : coEnabled
                  ? 'bg-gradient-to-r from-amber-500 via-amber-400 to-amber-500 border-amber-300 text-[#071A3E]'
                  : 'bg-slate-900 border-red-500/70 text-white'
            }`}
          >
            <div className="flex items-start sm:items-center gap-3.5">
              <div
                className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 shadow ${
                  !coLoaded
                    ? 'bg-white/10 text-slate-300 border border-white/20'
                    : coEnabled
                      ? 'bg-[#071A3E] text-[#FFC107] ring-2 ring-amber-300'
                      : 'bg-red-500/20 text-red-400 border border-red-500/40'
                }`}
              >
                <Radio className={`w-6 h-6 ${coEnabled ? 'animate-pulse' : ''}`} />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[11px] sm:text-xs font-black tracking-wider uppercase px-2.5 py-0.5 rounded-full bg-[#071A3E] text-[#FFC107]">
                    BOUTON MARCHÉ CIEL OUVERT : [ ACTIVER / DÉSACTIVER ]
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wide ${
                      !coLoaded
                        ? 'bg-slate-600 text-white shadow-sm'
                        : coEnabled
                          ? 'bg-emerald-600 text-white shadow-sm'
                          : 'bg-red-600 text-white shadow-sm'
                    }`}
                  >
                    {!coLoaded
                      ? '⏳ LECTURE FIRESTORE...'
                      : coEnabled
                        ? '● MARCHÉ ACTIVÉ'
                        : '○ MARCHÉ DÉSACTIVÉ'}
                  </span>
                </div>
                <h3 className="font-display font-black text-lg sm:text-xl mt-1.5 leading-tight">
                  {!coLoaded
                    ? 'Lecture de l’état réel Firestore (parametres/ciel_ouvert)...'
                    : coEnabled
                      ? coMode === 'OUVERT'
                        ? 'MARCHÉ CIEL OUVERT : ACTIVÉ — Ouvert en continu (Règle 32)'
                        : 'MARCHÉ CIEL OUVERT : ACTIVÉ — Programmation Automatique en vigueur'
                      : 'MARCHÉ CIEL OUVERT : DÉSACTIVÉ — Marché coupé pour tous les clients'}
                </h3>
                <p
                  className={`text-xs mt-0.5 font-bold ${
                    coLoaded && coEnabled ? 'text-[#071A3E]/90' : 'text-slate-300'
                  }`}
                >
                  {!coLoaded
                    ? 'Aucune valeur par défaut n’écrase votre choix en attente de réponse serveur/Firestore.'
                    : coEnabled
                      ? coMode === 'OUVERT'
                        ? 'Mode OUVERT permanent : reste activé à toute heure jusqu’à votre prochain clic explicite (Firestore confirmé).'
                        : `Horaires programmés : ${ops.cielOuvertSchedule?.dailyStartTime} → ${ops.cielOuvertSchedule?.dailyEndTime} (Kinshasa UTC+1) · Bande dorée et Tables visibles aux heures prévues`
                      : 'Interrupteur Général Coupé : aucun bandeau, aucun bouton ENTRER chez les clients même pendant les heures programmées'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={ops.togglingCielOuvert || !coLoaded}
                onClick={ops.handleToggleCielOuvertMaster}
                className={`min-h-[48px] px-6 py-3 rounded-2xl text-xs sm:text-sm font-black shadow-lg transition-transform active:scale-95 flex items-center justify-center gap-2 disabled:opacity-60 ${
                  coEnabled
                    ? 'bg-[#071A3E] hover:bg-black text-white hover:text-red-300'
                    : 'bg-emerald-500 hover:bg-emerald-400 text-[#071A3E]'
                }`}
              >
                {ops.togglingCielOuvert || !coLoaded ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : coEnabled ? (
                  <>
                    <Power className="w-4 h-4 text-red-400" />
                    <span>DÉSACTIVER LE MARCHÉ</span>
                  </>
                ) : (
                  <>
                    <Radio className="w-4 h-4 text-[#071A3E]" />
                    <span>ACTIVER LE MARCHÉ</span>
                  </>
                )}
              </button>
              {onOpenSitePage && (
                <button
                  type="button"
                  onClick={() => onOpenSitePage('ciel-ouvert')}
                  className={`min-h-[48px] px-4 py-3 rounded-2xl text-xs font-black shadow border transition-colors ${
                    coEnabled
                      ? 'bg-white hover:bg-slate-100 text-[#071A3E] border-amber-300'
                      : 'bg-white/10 hover:bg-white/20 text-white border-white/20'
                  }`}
                >
                  Ouvrir Ciel Ouvert
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {/* MODIFIER MARCHÉ CIEL OUVERT */}
      <BossCielOuvertEditor
        defaultExpanded={false}
        onSaved={(nextSchedule) => {
          ops.setCielOuvertSchedule(nextSchedule);
          setActionNotice(
            `Enregistré pour tout le monde · MODIFIER MARCHÉ CIEL OUVERT (${nextSchedule.mode} · ${nextSchedule.dailyStartTime} → ${nextSchedule.dailyEndTime} Kinshasa · ${nextSchedule.priceCurrency || 'USD'} · Comm: ${nextSchedule.commissionPercent ?? 0}%).`
          );
        }}
      />

      {/* BARRE DE RECHERCHE ADMIN UNIQUE « FOUILLER TOUT » (RÈGLE 14) */}
      <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center gap-3 shadow-sm">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder={tr.searchPlaceholder}
            aria-label="Fouiller tout"
            className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-300 text-sm focus:border-[#00C2A8] focus:outline-none"
          />
        </div>
        {globalSearch && (
          <button
            type="button"
            onClick={() => {
              setGlobalSearch('');
              setSelectedSearchDetail(null);
            }}
            className="px-3.5 py-2 rounded-xl bg-slate-100 text-xs font-bold text-slate-700 whitespace-nowrap shrink-0"
          >
            {tx(lang, 'Effacer', 'Longola', 'Clear', 'Futa')}
          </button>
        )}
      </div>

      <AdminGlobalSearchPanel
        query={globalSearch}
        results={globalSearchResults}
        onClear={() => {
          setGlobalSearch('');
          setSelectedSearchDetail(null);
        }}
        onSelectResult={handleSelectGlobalSearchResult}
        selectedDetail={selectedSearchDetail}
        onCloseDetail={() => setSelectedSearchDetail(null)}
        onOpenSectionForDetail={handleOpenSectionForSearchDetail}
        onOpenMemberDossier={(userId) => {
          void members.openMemberDossier(userId);
        }}
      />

      {actionError && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-400 text-xs font-bold text-red-800 flex items-center justify-between gap-3">
          <span>{actionError}</span>
          <button type="button" onClick={() => setActionError(null)} aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')} className="text-red-700">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {actionNotice && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-400 text-xs font-bold text-emerald-900 flex items-center justify-between gap-3">
          <span>{actionNotice}</span>
          <button type="button" onClick={() => setActionNotice(null)} aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')} className="text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {ops.clientVerifyReport && (
        <div className="p-4 rounded-2xl bg-[#071A3E] text-white text-xs space-y-3 border-2 border-[#00C2A8]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-extrabold text-[#00C2A8]">
              {tx(
                lang,
                `Contrôle Mode Client Firestore (${ops.clientVerifyReport.checkedAtHeure}) — Vue exacte côté Client`,
                `Botali Mode Client Firestore (${ops.clientVerifyReport.checkedAtHeure}) — Ndenge Client amonaka`,
                `Firestore Client Mode Check (${ops.clientVerifyReport.checkedAtHeure}) — Exact Client View`,
                `Ukaguzi wa Hali ya Mteja (${ops.clientVerifyReport.checkedAtHeure})`
              )}
            </span>
            <button type="button" onClick={() => ops.setClientVerifyReport(null)} className="text-white/70 hover:text-white">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            <div className="rounded-xl bg-white/10 p-2.5">
              <p className="text-[10px] text-slate-300">{tx(lang, 'Campagnes actives', 'Ba pubs ezali kosala', 'Active campaigns', 'Kampeni hai')}</p>
              <p className="font-mono-num font-extrabold text-base">{ops.clientVerifyReport.ads.length}</p>
            </div>
            <div className="rounded-xl bg-white/10 p-2.5">
              <p className="text-[10px] text-slate-300">{tx(lang, 'Partenaires actifs', 'Baninga bazali kosala', 'Active partners', 'Washirika hai')}</p>
              <p className="font-mono-num font-extrabold text-base">{ops.clientVerifyReport.partners.length}</p>
            </div>
            <div className="rounded-xl bg-white/10 p-2.5">
              <p className="text-[10px] text-slate-300">{tx(lang, 'Produits en stock', 'Biloko na stock', 'Products in stock', 'Bidhaa zilizopo')}</p>
              <p className="font-mono-num font-extrabold text-base">{ops.clientVerifyReport.products.length}</p>
            </div>
            <div className="rounded-xl bg-white/10 p-2.5">
              <p className="text-[10px] text-slate-300">{tx(lang, 'Experts 3-5★', 'Ba Experts 3-5★', 'Experts 3-5★', 'Wataalam 3-5★')}</p>
              <p className="font-mono-num font-extrabold text-base">{ops.clientVerifyReport.featuredExperts.length}</p>
            </div>
            <div className="rounded-xl bg-white/10 p-2.5">
              <p className="text-[10px] text-slate-300">{tx(lang, 'Entreprises actives', 'Ba Entreprises ya solo', 'Active companies', 'Kampuni hai')}</p>
              <p className="font-mono-num font-extrabold text-base">{ops.clientVerifyReport.companies.length}</p>
            </div>
          </div>

          <div className="rounded-2xl bg-white text-[#071A3E] p-3 sm:p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-display font-extrabold text-xs sm:text-sm text-[#071A3E]">
                {tx(lang, 'Rendu EXACT côté Client (Panneau Publicitaire depuis Firestore)', 'Ndenge Client amonaka (Panneau Pub uta Firestore)', 'EXACT Client View (Billboard Panel from Firestore)', 'Mwonekano halisi wa Mteja')}
              </p>
              <span className="text-[10px] font-bold text-slate-600">
                {tx(lang, 'Lecture en direct : panneau_publicitaire + campagnes_publicitaires', 'Botangi ya sikoyo : panneau_publicitaire + campagnes_publicitaires', 'Live read: panneau_publicitaire + campagnes_publicitaires', 'Usomaji wa moja kwa moja')}
              </span>
            </div>
            <BillboardPanel ads={ops.clientVerifyReport.ads} />
          </div>
        </div>
      )}

      {/* ALERTE VISIBLE : CORRECTIONS TÉLÉPHONE EN ATTENTE */}
      {pendingPhoneFixCount > 0 && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-amber-500 bg-amber-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-sm"
        >
          <div className="flex items-start sm:items-center gap-2.5 text-amber-950">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
            <div className="text-xs leading-snug">
              <p className="font-black">
                {pendingPhoneFixCount} correction{pendingPhoneFixCount > 1 ? 's' : ''} de téléphone en attente de validation Admin
              </p>
              <p className="text-[11px] font-semibold text-amber-900">
                Action requise dans Membres → Réconciliation → Section 7 (confirmation <code>APPLIQUER</code>).
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                invalidatePendingPhoneFixesCache();
                window.dispatchEvent(new Event(PENDING_PHONE_FIXES_UPDATED_EVENT));
              }}
              className="h-9 px-3 rounded-xl border border-amber-400 bg-white text-amber-950 text-xs font-black whitespace-nowrap hover:bg-amber-100 inline-flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>ACTUALISER</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setMenu('members');
                requestOpenPhoneFixPanel();
              }}
              className="h-9 px-3.5 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-black whitespace-nowrap hover:opacity-95"
            >
              Ouvrir Réconciliation
            </button>
          </div>
        </div>
      )}

      {/* NAVIGATION MENUS */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
        {MENUS.map((m) => {
          const active = typeof m.isActive === 'boolean' ? m.isActive : menu === m.id;
          return (
            <button
              key={m.keyId || m.id}
              type="button"
              onClick={() => (m.onSelect ? m.onSelect() : setMenu(m.id))}
              className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-extrabold flex items-center justify-between gap-2 border transition-colors ${
                active
                  ? 'bg-[#071A3E] text-white border-[#071A3E]'
                  : 'bg-white text-[#071A3E] border-slate-200 hover:border-[#00C2A8]'
              }`}
            >
              <span className="inline-flex items-center gap-1.5 truncate">
                <span className={active ? 'text-[#00C2A8]' : 'text-[#071A3E]'}>{m.icon}</span>
                <span className="truncate">{m.label}</span>
              </span>
              {typeof m.badge === 'number' && (
                <span
                  className={`px-1.5 py-0.5 rounded-md font-mono-num text-[10px] shrink-0 ${
                    (m.id === 'security' || m.id === 'demandes-photo') && m.badge > 0
                      ? 'bg-red-600 text-white'
                      : active
                        ? 'bg-[#00C2A8] text-[#071A3E]'
                        : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {m.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>



      {menu === 'founder' && (
        <FounderAdminPanel
          ads={ads.mergedAdminAds}
          users={data.users || []}
          providers={data.providers || []}
          materialOrders={data.materialOrders || []}
          onDeleteAd={ads.handleDeleteAd}
          onDataChanged={onDataChanged}
          onOpenSitePage={onOpenSitePage}
          onOpenStandbyTv={onOpenStandbyTv || (() => void onEnterClientMode?.({ openStandby: true }))}
          externalOpenInscrireTick={inscrireShortcutTick}
          externalInscrireRole={inscrireShortcutRole}
        />
      )}

      <AdminStats
        core={core}
        ops={ops}
        boss={boss}
        nonAdminUsers={members.nonAdminUsers}
        mergedAdminAds={ads.mergedAdminAds}
        activeAdsCount={ads.activeAdsCount}
        inscrireShortcutTick={inscrireShortcutTick}
        inscrireShortcutRole={inscrireShortcutRole}
        handleDeleteAd={ads.handleDeleteAd}
        handleMarkNotificationsRead={handleMarkNotificationsRead}
        onOpenSitePage={onOpenSitePage}
        onOpenStandbyTv={onOpenStandbyTv}
      />

      <AdminUsers
        core={core}
        members={members}
        boss={boss}
        ops={ops}
        membersReady={membersListReady}
        isAdminVerified={serverVerifiedAdmin}
      />

      <AdminPubs core={core} ads={ads} ops={ops} />

      <AdminCatalogEspace core={core} ops={ops} members={members} />

      <AdminSecuritySettings core={core} ops={ops} members={members} boss={boss} />

      {menu === 'cms-public' && <AdminCmsVaultPanel initialTab="cms" />}
      {menu === 'private-vault' && <AdminCmsVaultPanel initialTab="vault" />}
      {menu === 'hierarchy-staff' && (
        <AdminStaffAndBossPanel
          initialSection="POSTES"
          ads={ads.mergedAdminAds}
          users={data.users || []}
          providers={data.providers || []}
        />
      )}
      {menu === 'identity-checks' && (
        <AdminStaffAndBossPanel
          initialSection="IDENTITES"
          ads={ads.mergedAdminAds}
          users={data.users || []}
          providers={data.providers || []}
        />
      )}

      {menu === 'countries' && <AdminCountriesSection core={core} ops={ops} />}
      {menu === 'journal-r32' && (
        <AdminR32ControlsPanel
          notifySuccess={notifySuccess}
          notifyError={notifyError}
          onDataChanged={onDataChanged}
        />
      )}
      {menu === 'bibliotheque-admin' && <AdminBibliothequePanel />}
      {menu === 'communaute-admin' && (
        <AdminBossPowerPanel
          initialTab={bossPanelTab}
          nonAdminUsers={members.nonAdminUsers}
          membersLoading={!membersListReady}
          onUsersChanged={() => {
            loadOverviewRef.current(true);
            void loadFirestoreAdminDataRef.current(false);
          }}
        />
      )}

      <AdminModals core={core} ops={ops} members={members} boss={boss} ads={ads} />
    </div>
  );
};
