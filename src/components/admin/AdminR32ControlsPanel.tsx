import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bot,
  Database,
  History,
  Image as ImageIcon,
  Lock,
  Megaphone,
  Moon,
  Power,
  RefreshCw,
  Save,
  ShieldCheck,
  Sparkles,
  Users,
  Wrench,
} from 'lucide-react';
import { api } from '../../lib/api.ts';
import { formatR32SuccessMessage, subscribeR32AllLiveOnline } from '../../lib/r32SettingsSync.ts';
import { AdminRule33Panel } from './AdminRule33Panel.tsx';
import type {
  R32AssistantConfig,
  R32AuditJournalEntry,
  R32InscriptionsConfig,
  R32MaintenanceStandbyConfig,
  R32PanneauEtatConfig,
  R32PartenairesConfig,
  R32SettingKey,
  R32SettingsBundle,
  R32SloganConfig,
} from '../../../shared/r32Settings.ts';

interface AdminR32ControlsPanelProps {
  notifySuccess: (msg: string) => void;
  notifyError: (err: unknown, fallback?: string) => void;
  onDataChanged: () => void;
}

const SETTING_FILTER_OPTIONS: Array<{ key: 'ALL' | R32SettingKey; label: string }> = [
  { key: 'ALL', label: 'Tous les réglages' },
  { key: 'ciel_ouvert', label: 'Ciel Ouvert' },
  { key: 'fetes_annonces', label: 'Fêtes et annonces' },
  { key: 'taux', label: 'Taux USD / EUR' },
  { key: 'pricing_rates', label: 'Tarifs abonnements' },
  { key: 'global_message', label: 'Message global' },
  { key: 'bande_annonces', label: "Bande d'annonces" },
  { key: 'slogan_defilant', label: 'Slogan défilant' },
  { key: 'maintenance_standby', label: 'Maintenance / Veille TV' },
  { key: 'panneau_etat', label: 'Panneau publicitaire' },
  { key: 'partenaires_config', label: 'Partenaires' },
  { key: 'inscriptions_config', label: 'Inscriptions' },
  { key: 'assistant_config', label: 'Assistant NAYO' },
];

export const AdminR32ControlsPanel: React.FC<AdminR32ControlsPanelProps> = ({
  notifySuccess,
  notifyError,
  onDataChanged,
}) => {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [bundle, setBundle] = useState<R32SettingsBundle | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  // Neutral drafts initialized ONLY after load
  const [sloganDraft, setSloganDraft] = useState('');
  const [maintenanceDraft, setMaintenanceDraft] = useState<R32MaintenanceStandbyConfig | null>(null);
  const [panneauDraft, setPanneauDraft] = useState<R32PanneauEtatConfig | null>(null);
  const [partenairesDraft, setPartenairesDraft] = useState<R32PartenairesConfig | null>(null);
  const [inscriptionsDraft, setInscriptionsDraft] = useState<R32InscriptionsConfig | null>(null);
  const [assistantDraft, setAssistantDraft] = useState<R32AssistantConfig | null>(null);

  const editingRef = useRef<Record<string, boolean>>({});
  const hasLoadedOnceRef = useRef(false);
  const isFetchingSettingsRef = useRef(false);
  const isFetchingJournalRef = useRef(false);
  const mountedRef = useRef(true);

  const notifySuccessRef = useRef(notifySuccess);
  const notifyErrorRef = useRef(notifyError);
  const onDataChangedRef = useRef(onDataChanged);
  useEffect(() => {
    notifySuccessRef.current = notifySuccess;
    notifyErrorRef.current = notifyError;
    onDataChangedRef.current = onDataChanged;
  }, [notifySuccess, notifyError, onDataChanged]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Read-only immutable journal
  const [journalEntries, setJournalEntries] = useState<R32AuditJournalEntry[]>([]);
  const [journalLoading, setJournalLoading] = useState(true);
  const [journalError, setJournalError] = useState<string | null>(null);
  const [journalSource, setJournalSource] = useState<string>('');
  const [journalFilterKey, setJournalFilterKey] = useState<'ALL' | R32SettingKey>('ALL');
  const [journalQuery, setJournalQuery] = useState('');
  const journalLoadedOnceRef = useRef(false);

  const applyBundle = useCallback((b: R32SettingsBundle, force = false) => {
    setBundle(b);
    if (force || !editingRef.current.slogan) {
      setSloganDraft(b.slogan_defilant?.slogan || '');
    }
    if (force || !editingRef.current.maintenance) {
      setMaintenanceDraft(b.maintenance_standby);
    }
    if (force || !editingRef.current.panneau) {
      setPanneauDraft(b.panneau_etat);
    }
    if (force || !editingRef.current.partenaires) {
      setPartenairesDraft(b.partenaires_config);
    }
    if (force || !editingRef.current.inscriptions) {
      setInscriptionsDraft(b.inscriptions_config);
    }
    if (force || !editingRef.current.assistant) {
      setAssistantDraft(b.assistant_config);
    }
  }, []);

  const loadSettings = useCallback(async (opts?: { manual?: boolean }) => {
    if (isFetchingSettingsRef.current) return;
    isFetchingSettingsRef.current = true;
    const isFirstLoad = !hasLoadedOnceRef.current;
    if (isFirstLoad) {
      setLoading(true);
      setLoadError(null);
    } else if (opts?.manual) {
      setRefreshing(true);
    }
    try {
      const res = await api.getAdminR32Settings();
      if (!mountedRef.current) return;
      if (!res?.bundle) {
        throw new Error('Réponse serveur incomplète pour les réglages Règle 32.');
      }
      hasLoadedOnceRef.current = true;
      setLoadError(null);
      applyBundle(res.bundle, isFirstLoad);
    } catch (err) {
      if (!mountedRef.current) return;
      const msg = err instanceof Error ? err.message : 'Impossible de charger les réglages Firestore.';
      if (isFirstLoad) {
        setLoadError(msg);
      } else if (opts?.manual) {
        notifyErrorRef.current(err, msg);
      }
    } finally {
      isFetchingSettingsRef.current = false;
      if (mountedRef.current) {
        if (isFirstLoad) setLoading(false);
        if (opts?.manual) setRefreshing(false);
      }
    }
  }, [applyBundle]);

  const loadJournal = useCallback(async (opts?: { manual?: boolean }) => {
    if (isFetchingJournalRef.current) return;
    isFetchingJournalRef.current = true;
    if (!journalLoadedOnceRef.current || opts?.manual) {
      setJournalLoading(true);
    }
    try {
      const res = await api.getR32AuditJournal(150);
      if (!mountedRef.current) return;
      journalLoadedOnceRef.current = true;
      setJournalError(null);
      setJournalEntries(Array.isArray(res?.entries) ? res.entries : []);
      setJournalSource(res?.source || 'firestore');
    } catch (err) {
      if (!mountedRef.current) return;
      const msg = err instanceof Error ? err.message : 'Impossible de charger le journal Admin Règle 32.';
      setJournalError(msg);
      if (opts?.manual) {
        notifyErrorRef.current(err, msg);
      }
    } finally {
      isFetchingJournalRef.current = false;
      if (mountedRef.current) {
        setJournalLoading(false);
      }
    }
  }, []);

  // Strict single initial read on mount (zero re-run on parent re-renders)
  useEffect(() => {
    void loadSettings();
    void loadJournal();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const hasBundle = Boolean(bundle);
  useEffect(() => {
    if (!hasBundle) return;
    const unsub = subscribeR32AllLiveOnline({
      onTaux: (cfg) => {
        setBundle((prev) =>
          prev && JSON.stringify(prev.taux) !== JSON.stringify(cfg)
            ? { ...prev, taux: cfg }
            : prev
        );
      },
      onGlobalMessage: (cfg) => {
        setBundle((prev) =>
          prev && JSON.stringify(prev.global_message) !== JSON.stringify(cfg)
            ? { ...prev, global_message: cfg }
            : prev
        );
      },
      onBandeAnnonces: (cfg) => {
        setBundle((prev) =>
          prev && JSON.stringify(prev.bande_annonces) !== JSON.stringify(cfg)
            ? { ...prev, bande_annonces: cfg }
            : prev
        );
      },
      onSlogan: (cfg: R32SloganConfig) => {
        if (!editingRef.current.slogan) {
          setSloganDraft((prev) => (prev === cfg.slogan ? prev : cfg.slogan));
        }
        setBundle((prev) =>
          prev && (prev.slogan_defilant?.slogan !== cfg.slogan || prev.slogan_defilant?.updatedAt !== cfg.updatedAt)
            ? { ...prev, slogan_defilant: cfg }
            : prev
        );
      },
      onMaintenanceStandby: (cfg) => {
        if (!editingRef.current.maintenance) {
          setMaintenanceDraft((prev) => (prev && JSON.stringify(prev) === JSON.stringify(cfg) ? prev : cfg));
        }
        setBundle((prev) =>
          prev && JSON.stringify(prev.maintenance_standby) !== JSON.stringify(cfg)
            ? { ...prev, maintenance_standby: cfg }
            : prev
        );
      },
      onPanneauEtat: (cfg) => {
        if (!editingRef.current.panneau) {
          setPanneauDraft((prev) => (prev && JSON.stringify(prev) === JSON.stringify(cfg) ? prev : cfg));
        }
        setBundle((prev) =>
          prev && JSON.stringify(prev.panneau_etat) !== JSON.stringify(cfg)
            ? { ...prev, panneau_etat: cfg }
            : prev
        );
      },
      onPartenairesConfig: (cfg) => {
        if (!editingRef.current.partenaires) {
          setPartenairesDraft((prev) => (prev && JSON.stringify(prev) === JSON.stringify(cfg) ? prev : cfg));
        }
        setBundle((prev) =>
          prev && JSON.stringify(prev.partenaires_config) !== JSON.stringify(cfg)
            ? { ...prev, partenaires_config: cfg }
            : prev
        );
      },
      onInscriptionsConfig: (cfg) => {
        if (!editingRef.current.inscriptions) {
          setInscriptionsDraft((prev) => (prev && JSON.stringify(prev) === JSON.stringify(cfg) ? prev : cfg));
        }
        setBundle((prev) =>
          prev && JSON.stringify(prev.inscriptions_config) !== JSON.stringify(cfg)
            ? { ...prev, inscriptions_config: cfg }
            : prev
        );
      },
      onAssistantConfig: (cfg) => {
        if (!editingRef.current.assistant) {
          setAssistantDraft((prev) => (prev && JSON.stringify(prev) === JSON.stringify(cfg) ? prev : cfg));
        }
        setBundle((prev) =>
          prev && JSON.stringify(prev.assistant_config) !== JSON.stringify(cfg)
            ? { ...prev, assistant_config: cfg }
            : prev
        );
      },
    });
    return () => unsub();
  }, [hasBundle]);

  const saveSetting = async (
    key: R32SettingKey,
    label: string,
    payload: Record<string, unknown>,
    editFlag?: string
  ) => {
    setSavingKey(key);
    try {
      const res = await api.updateR32Setting(key, payload);
      const okMsg = formatR32SuccessMessage(label, res);
      if (editFlag) editingRef.current[editFlag] = false;
      if (res.bundle) {
        applyBundle(res.bundle, true);
      }
      notifySuccessRef.current(okMsg);
      void loadJournal();
      onDataChangedRef.current();
    } catch (err) {
      notifyErrorRef.current(err, `Échec d'enregistrement Firestore : ${label}`);
    } finally {
      setSavingKey(null);
    }
  };

  const handleSeedMissing = async () => {
    setSeeding(true);
    try {
      const res = await api.seedMissingR32Settings();
      if (!res?.firestoreConfirmed) {
        throw new Error('Initialisation Firestore non confirmée.');
      }
      if (res.bundle) applyBundle(res.bundle, true);
      const seededCount = res.seededKeys?.length || 0;
      const skippedCount = res.skippedExistingKeys?.length || 0;
      notifySuccessRef.current(
        `Initialisation terminée (${seededCount} créé(s), ${skippedCount} déjà présent(s) non écrasé(s)) - ${res.kinshasaTime}`
      );
      void loadJournal();
      onDataChangedRef.current();
    } catch (err) {
      notifyErrorRef.current(err, "Échec de l'initialisation des documents Firestore manquants.");
    } finally {
      setSeeding(false);
    }
  };

  const filteredJournal = useMemo(() => {
    const q = journalQuery.trim().toLowerCase();
    return journalEntries.filter((entry) => {
      if (journalFilterKey !== 'ALL' && entry.settingKey !== journalFilterKey) return false;
      if (!q) return true;
      return [
        entry.settingLabel,
        entry.settingKey,
        entry.firestorePath,
        entry.actorEmail,
        entry.actorName,
        entry.oldValue,
        entry.newValue,
        entry.kinshasaTime,
      ]
        .filter(Boolean)
        .some((v) => String(v).toLowerCase().includes(q));
    });
  }, [journalEntries, journalFilterKey, journalQuery]);

  if (loading && !hasLoadedOnceRef.current) {
    return (
      <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-3 shadow-sm">
        <RefreshCw className="w-6 h-6 text-[#00C2A8] animate-spin mx-auto" />
        <p className="text-sm font-extrabold text-[#071A3E]">
          Lecture de l&apos;état réel dans Firestore (aucune valeur par défaut affichée)...
        </p>
      </div>
    );
  }

  if (loadError || !bundle || !maintenanceDraft || !panneauDraft || !partenairesDraft || !inscriptionsDraft || !assistantDraft) {
    return (
      <div className="bg-red-50 rounded-3xl border-2 border-red-200 p-6 space-y-3">
        <p className="font-display font-black text-red-900 text-base">
          Impossible de lire les réglages Règle 32 dans Firestore
        </p>
        <p className="text-xs font-semibold text-red-700">{loadError || 'Données indisponibles.'}</p>
        <button
          type="button"
          onClick={() => void loadSettings()}
          className="px-4 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-black inline-flex items-center gap-2"
        >
          <RefreshCw className="w-4 h-4" />
          Réessayer
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* HEADER */}
      <div className="bg-[#071A3E] text-white rounded-3xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-sm border border-[#00C2A8]/40">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-[#00C2A8]/20 text-[#00C2A8] text-[11px] font-black uppercase tracking-wide">
            <ShieldCheck className="w-3.5 h-3.5" />
            Règle 32 · Persistance Firestore &amp; Journal immuable
          </div>
          <h2 className="font-display font-black text-xl sm:text-2xl text-white">
            Centre de Réglages Durables &amp; Journal Admin
          </h2>
          <p className="text-xs text-slate-300 font-medium">
            Chaque bouton écrit dans Firestore <code className="text-[#FFC107]">parametres/*</code> et ajoute une trace dans <code className="text-[#FFC107]">journal_admin_r32</code>. Rien ne change sans un clic explicite du Boss.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={seeding}
            onClick={() => void handleSeedMissing()}
            className="px-4 py-2.5 rounded-xl bg-[#FFC107] hover:bg-amber-300 disabled:opacity-60 text-[#071A3E] text-xs font-black inline-flex items-center gap-2 cursor-pointer"
          >
            <Database className="w-4 h-4" />
            <span>{seeding ? 'Initialisation...' : 'Initialiser les documents manquants (sans écraser)'}</span>
          </button>
          <button
            type="button"
            disabled={refreshing}
            onClick={() => {
              void loadSettings({ manual: true });
              void loadJournal({ manual: true });
            }}
            className="px-3.5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 disabled:opacity-60 text-white text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Actualisation...' : 'Actualiser'}
          </button>
        </div>
      </div>

      {/* ETAT RAPIDE TAUX & BANDE D'ANNONCES (lecture directe Firestore) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1">
          <p className="text-[11px] font-black text-slate-500 uppercase">parametres/taux</p>
          <p className="font-mono-num font-black text-base text-[#071A3E]">
            1 $ = {bundle.taux.usdToCdf} FC · 1 € = {bundle.taux.eurToCdf} FC
          </p>
          <p className="text-[11px] text-slate-500">
            Source : {bundle.meta?.taux?.source || 'firestore'}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1">
          <p className="text-[11px] font-black text-slate-500 uppercase">parametres/global_message</p>
          <p className="font-extrabold text-xs text-[#071A3E] truncate">{bundle.global_message.title}</p>
          <p className="text-[11px] text-slate-600">
            État : <strong>{bundle.global_message.enabled ? 'ACTIF' : 'MASQUÉ'}</strong> · Source : {bundle.meta?.global_message?.source || 'firestore'}
          </p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-1">
          <p className="text-[11px] font-black text-slate-500 uppercase">parametres/bande_annonces</p>
          <p className="font-extrabold text-xs text-[#071A3E] truncate">
            {bundle.bande_annonces.latestMessage || 'Aucune annonce enregistrée'}
          </p>
          <p className="text-[11px] text-slate-600">
            Historique : <strong>{bundle.bande_annonces.items.length} message(s)</strong> · Source : {bundle.meta?.bande_annonces?.source || 'firestore'}
          </p>
        </div>
      </div>

      {/* GRILLE DES RÉGLAGES RÈGLE 32 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* 1. MAINTENANCE / VEILLE / TV */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-sm">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                <Wrench className="w-4 h-4 text-[#00C2A8]" />
                Maintenance, Veille &amp; NAYOpro TV
              </h3>
              <p className="text-[11px] text-slate-500">Document : <code>parametres/maintenance_standby</code></p>
            </div>
            <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${maintenanceDraft.maintenanceEnabled ? 'bg-red-100 text-red-800' : 'bg-emerald-100 text-emerald-800'}`}>
              {maintenanceDraft.maintenanceEnabled ? 'MAINTENANCE ACTIVE' : 'SITE OUVERT'}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
              <span className="font-bold text-[#071A3E]">Mode maintenance public (Admin jamais bloqué)</span>
              <input
                type="checkbox"
                checked={maintenanceDraft.maintenanceEnabled}
                onChange={(e) => {
                  editingRef.current.maintenance = true;
                  setMaintenanceDraft({ ...maintenanceDraft, maintenanceEnabled: e.target.checked });
                }}
                className="w-4 h-4 accent-red-600"
              />
            </label>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Message affiché aux visiteurs en maintenance</label>
              <input
                type="text"
                value={maintenanceDraft.maintenanceMessage}
                onChange={(e) => {
                  editingRef.current.maintenance = true;
                  setMaintenanceDraft({ ...maintenanceDraft, maintenanceMessage: e.target.value });
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-medium"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <span className="font-bold text-[#071A3E] inline-flex items-center gap-1.5">
                  <Moon className="w-3.5 h-3.5 text-indigo-600" />
                  Veille auto TV
                </span>
                <input
                  type="checkbox"
                  checked={maintenanceDraft.standbyEnabled}
                  onChange={(e) => {
                    editingRef.current.maintenance = true;
                    setMaintenanceDraft({ ...maintenanceDraft, standbyEnabled: e.target.checked });
                  }}
                  className="w-4 h-4 accent-[#00C2A8]"
                />
              </label>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Délai veille (10–3600 s)</label>
                <input
                  type="number"
                  min={10}
                  max={3600}
                  value={maintenanceDraft.temps_veille_secondes}
                  onChange={(e) => {
                    editingRef.current.maintenance = true;
                    setMaintenanceDraft({
                      ...maintenanceDraft,
                      temps_veille_secondes: Math.min(3600, Math.max(10, Math.round(Number(e.target.value) || 30))),
                    });
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono-num font-bold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <input
                type="text"
                value={maintenanceDraft.tvConfig.headline}
                onChange={(e) => {
                  editingRef.current.maintenance = true;
                  setMaintenanceDraft({
                    ...maintenanceDraft,
                    tvConfig: { ...maintenanceDraft.tvConfig, headline: e.target.value },
                  });
                }}
                placeholder="Titre TV"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={maintenanceDraft.tvConfig.tickerText}
                onChange={(e) => {
                  editingRef.current.maintenance = true;
                  setMaintenanceDraft({
                    ...maintenanceDraft,
                    tvConfig: { ...maintenanceDraft.tvConfig, tickerText: e.target.value },
                  });
                }}
                placeholder="Bandeau défilant TV"
                className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="flex flex-wrap gap-3">
              <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={maintenanceDraft.tvConfig.autoPlayVideos}
                  onChange={(e) => {
                    editingRef.current.maintenance = true;
                    setMaintenanceDraft({
                      ...maintenanceDraft,
                      tvConfig: { ...maintenanceDraft.tvConfig, autoPlayVideos: e.target.checked },
                    });
                  }}
                  className="accent-[#00C2A8]"
                />
                Lecture auto vidéos TV
              </label>
              <label className="inline-flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={maintenanceDraft.tvConfig.showSubscriptionsBar}
                  onChange={(e) => {
                    editingRef.current.maintenance = true;
                    setMaintenanceDraft({
                      ...maintenanceDraft,
                      tvConfig: { ...maintenanceDraft.tvConfig, showSubscriptionsBar: e.target.checked },
                    });
                  }}
                  className="accent-[#00C2A8]"
                />
                Afficher tarifs TV
              </label>
            </div>
          </div>

          <button
            type="button"
            disabled={savingKey === 'maintenance_standby'}
            onClick={() =>
              void saveSetting(
                'maintenance_standby',
                'Maintenance / Veille TV',
                maintenanceDraft as unknown as Record<string, unknown>,
                'maintenance'
              )
            }
            className="w-full py-2.5 rounded-xl bg-[#071A3E] hover:bg-[#0D2E68] disabled:opacity-60 text-[#FFC107] text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{savingKey === 'maintenance_standby' ? 'Enregistrement Firestore...' : 'Enregistrer Maintenance & Veille TV'}</span>
          </button>
        </div>

        {/* 2. PANNEAU PUB GLOBAL & PARTENAIRES */}
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-[#00C2A8]" />
                  Panneau Publicitaire (interrupteur global)
                </h3>
                <p className="text-[11px] text-slate-500">Document : <code>parametres/panneau_etat</code></p>
              </div>
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${panneauDraft.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                {panneauDraft.enabled ? 'ACTIVÉ' : 'EN PAUSE'}
              </span>
            </div>
            <div className={`rounded-xl border px-3 py-2 text-[11px] font-bold ${panneauDraft.enabled ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
              {panneauDraft.enabled
                ? "État affiché au public : Le panneau publicitaire est actuellement ACTIVÉ et visible sur l'accueil et en mode TV."
                : `État affiché au public : ${panneauDraft.pauseMessage?.trim() || 'Le panneau publicitaire est momentanément en pause par l’administration.'}`}
            </div>
            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs cursor-pointer">
              <span className="font-bold text-[#071A3E]">Afficher le Panneau publicitaire au public &amp; en TV</span>
              <input
                type="checkbox"
                checked={panneauDraft.enabled}
                onChange={(e) => {
                  editingRef.current.panneau = true;
                  setPanneauDraft({ ...panneauDraft, enabled: e.target.checked });
                }}
                className="w-4 h-4 accent-[#00C2A8]"
              />
            </label>
            <div className="space-y-1">
              <label className="block text-[10px] font-bold text-slate-500">
                {panneauDraft.enabled
                  ? 'Texte de secours (inactif tant que ACTIVÉ — affiché uniquement si vous mettez en pause)'
                  : 'Message affiché au public pendant la pause'}
              </label>
              <input
                type="text"
                value={panneauDraft.pauseMessage}
                onChange={(e) => {
                  editingRef.current.panneau = true;
                  setPanneauDraft({ ...panneauDraft, pauseMessage: e.target.value });
                }}
                placeholder="Message optionnel quand le panneau est en pause"
                className={`w-full rounded-xl border px-3 py-2 text-xs ${panneauDraft.enabled ? 'border-slate-200 bg-slate-50 text-slate-500' : 'border-amber-300 bg-white text-[#071A3E]'}`}
              />
            </div>
            <button
              type="button"
              disabled={savingKey === 'panneau_etat'}
              onClick={() =>
                void saveSetting(
                  'panneau_etat',
                  'Panneau publicitaire',
                  panneauDraft as unknown as Record<string, unknown>,
                  'panneau'
                )
              }
              className="w-full py-2 rounded-xl bg-[#00C2A8] hover:bg-[#00a892] disabled:opacity-60 text-[#071A3E] text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Power className="w-4 h-4" />
              <span>{savingKey === 'panneau_etat' ? 'Enregistrement...' : 'Enregistrer Panneau publicitaire'}</span>
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                  <ImageIcon className="w-4 h-4 text-[#00C2A8]" />
                  Bannière Partenaires
                </h3>
                <p className="text-[11px] text-slate-500">Document : <code>parametres/partenaires_config</code></p>
              </div>
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${partenairesDraft.bannerEnabled ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                {partenairesDraft.bannerEnabled ? 'VISIBLE' : 'MASQUÉE'}
              </span>
            </div>
            <div className={`rounded-xl border px-3 py-2 text-[11px] font-bold ${partenairesDraft.bannerEnabled ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'}`}>
              {partenairesDraft.bannerEnabled
                ? "État affiché au public : La bannière Partenaires est actuellement VISIBLE sur l'accueil et en mode TV."
                : `État affiché au public : ${partenairesDraft.pauseMessage?.trim() || 'La bannière partenaires est momentanément masquée par l’administration.'}`}
            </div>
            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs cursor-pointer">
              <span className="font-bold text-[#071A3E]">Afficher la bannière Partenaires sur l&apos;accueil &amp; en TV</span>
              <input
                type="checkbox"
                checked={partenairesDraft.bannerEnabled}
                onChange={(e) => {
                  editingRef.current.partenaires = true;
                  setPartenairesDraft({ ...partenairesDraft, bannerEnabled: e.target.checked });
                }}
                className="w-4 h-4 accent-[#00C2A8]"
              />
            </label>
            <div className="space-y-1">
              <label className="block text-[10px] font-bold text-slate-500">
                {partenairesDraft.bannerEnabled
                  ? 'Texte de secours (inactif tant que VISIBLE — affiché uniquement si vous masquez la bannière)'
                  : 'Message affiché au public quand la bannière est masquée'}
              </label>
              <input
                type="text"
                value={partenairesDraft.pauseMessage}
                onChange={(e) => {
                  editingRef.current.partenaires = true;
                  setPartenairesDraft({ ...partenairesDraft, pauseMessage: e.target.value });
                }}
                placeholder="Message optionnel quand la bannière est masquée"
                className={`w-full rounded-xl border px-3 py-2 text-xs ${partenairesDraft.bannerEnabled ? 'border-slate-200 bg-slate-50 text-slate-500' : 'border-amber-300 bg-white text-[#071A3E]'}`}
              />
            </div>
            <button
              type="button"
              disabled={savingKey === 'partenaires_config'}
              onClick={() =>
                void saveSetting(
                  'partenaires_config',
                  'Bannière Partenaires',
                  partenairesDraft as unknown as Record<string, unknown>,
                  'partenaires'
                )
              }
              className="w-full py-2 rounded-xl bg-[#00C2A8] hover:bg-[#00a892] disabled:opacity-60 text-[#071A3E] text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingKey === 'partenaires_config' ? 'Enregistrement...' : 'Enregistrer Partenaires'}</span>
            </button>
          </div>
        </div>

        {/* 3. INSCRIPTIONS PAR RÔLE */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
          <div>
            <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
              <Users className="w-4 h-4 text-[#00C2A8]" />
              Inscriptions par rôle
            </h3>
            <p className="text-[11px] text-slate-500">Document : <code>parametres/inscriptions_config</code></p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
            {(
              [
                ['clientsEnabled', 'Clients (NAYO-CL)'],
                ['expertsEnabled', 'Experts (NAYO-EX)'],
                ['vendorsEnabled', 'Vendeurs (NAYO-VD)'],
                ['suppliersEnabled', 'Fournisseurs (NAYO-FO)'],
                ['companiesEnabled', 'Entreprises (NAYO-EN)'],
                ['requireAdminApproval', 'Approbation Admin requise'],
              ] as const
            ).map(([field, label]) => (
              <label
                key={field}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer"
              >
                <span className="font-bold text-[#071A3E]">{label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(inscriptionsDraft[field])}
                  onChange={(e) => {
                    editingRef.current.inscriptions = true;
                    setInscriptionsDraft({ ...inscriptionsDraft, [field]: e.target.checked });
                  }}
                  className="w-4 h-4 accent-[#00C2A8]"
                />
              </label>
            ))}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Message affiché lorsqu&apos;un type d&apos;inscription est fermé
            </label>
            <input
              type="text"
              value={inscriptionsDraft.closedMessage}
              onChange={(e) => {
                editingRef.current.inscriptions = true;
                setInscriptionsDraft({ ...inscriptionsDraft, closedMessage: e.target.value });
              }}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <button
            type="button"
            disabled={savingKey === 'inscriptions_config'}
            onClick={() =>
              void saveSetting(
                'inscriptions_config',
                'Inscriptions par rôle',
                inscriptionsDraft as unknown as Record<string, unknown>,
                'inscriptions'
              )
            }
            className="w-full py-2.5 rounded-xl bg-[#071A3E] hover:bg-[#0D2E68] disabled:opacity-60 text-[#FFC107] text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{savingKey === 'inscriptions_config' ? 'Enregistrement...' : 'Enregistrer les Inscriptions'}</span>
          </button>
        </div>

        {/* 4. ASSISTANT NAYO & SLOGAN */}
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                  <Bot className="w-4 h-4 text-[#00C2A8]" />
                  Assistant NAYO
                </h3>
                <p className="text-[11px] text-slate-500">Document : <code>parametres/assistant_config</code></p>
              </div>
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-black ${assistantDraft.enabled ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                {assistantDraft.enabled ? 'ACTIF' : 'DÉSACTIVÉ'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
              <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <span className="font-bold text-[#071A3E]">Afficher l&apos;assistant</span>
                <input
                  type="checkbox"
                  checked={assistantDraft.enabled}
                  onChange={(e) => {
                    editingRef.current.assistant = true;
                    setAssistantDraft({ ...assistantDraft, enabled: e.target.checked });
                  }}
                  className="w-4 h-4 accent-[#00C2A8]"
                />
              </label>
              <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer">
                <span className="font-bold text-[#071A3E]">Lien WhatsApp</span>
                <input
                  type="checkbox"
                  checked={assistantDraft.handoffWhatsappEnabled}
                  onChange={(e) => {
                    editingRef.current.assistant = true;
                    setAssistantDraft({ ...assistantDraft, handoffWhatsappEnabled: e.target.checked });
                  }}
                  className="w-4 h-4 accent-[#00C2A8]"
                />
              </label>
            </div>
            <label className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs cursor-pointer">
              <span className="font-bold text-[#071A3E]">Filtre sécurité strict</span>
              <input
                type="checkbox"
                checked={assistantDraft.strictSecurityGuardEnabled}
                onChange={(e) => {
                  editingRef.current.assistant = true;
                  setAssistantDraft({ ...assistantDraft, strictSecurityGuardEnabled: e.target.checked });
                }}
                className="w-4 h-4 accent-[#00C2A8]"
              />
            </label>
            <textarea
              rows={2}
              value={assistantDraft.welcomeMessage}
              onChange={(e) => {
                editingRef.current.assistant = true;
                setAssistantDraft({ ...assistantDraft, welcomeMessage: e.target.value });
              }}
              placeholder="Message d'accueil de l'assistant"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="button"
              disabled={savingKey === 'assistant_config'}
              onClick={() =>
                void saveSetting(
                  'assistant_config',
                  'Assistant NAYO',
                  assistantDraft as unknown as Record<string, unknown>,
                  'assistant'
                )
              }
              className="w-full py-2 rounded-xl bg-[#00C2A8] hover:bg-[#00a892] disabled:opacity-60 text-[#071A3E] text-xs font-black inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{savingKey === 'assistant_config' ? 'Enregistrement...' : "Enregistrer l'Assistant NAYO"}</span>
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-sm">
            <div>
              <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#FFC107]" />
                Slogan défilant
              </h3>
              <p className="text-[11px] text-slate-500">Document : <code>parametres/slogan_defilant</code></p>
            </div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={sloganDraft}
                onChange={(e) => {
                  editingRef.current.slogan = true;
                  setSloganDraft(e.target.value);
                }}
                placeholder="L'EXPERTISE SANS FRONTIÈRES"
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold"
              />
              <button
                type="button"
                disabled={savingKey === 'slogan_defilant'}
                onClick={() =>
                  void saveSetting('slogan_defilant', 'Slogan défilant', { slogan: sloganDraft }, 'slogan')
                }
                className="px-4 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0D2E68] disabled:opacity-60 text-[#FFC107] text-xs font-black whitespace-nowrap cursor-pointer"
              >
                {savingKey === 'slogan_defilant' ? '...' : 'Enregistrer'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* JOURNAL ADMIN IMMUABLE (lecture seule) */}
      <div className="bg-white rounded-3xl border-2 border-[#071A3E] p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h3 className="font-display font-black text-lg text-[#071A3E] flex items-center gap-2">
              <History className="w-5 h-5 text-[#00C2A8]" />
              Journal Admin Règle 32 (lecture seule · immuable)
            </h3>
            <p className="text-xs text-slate-500 inline-flex items-center gap-1.5 mt-0.5">
              <Lock className="w-3.5 h-3.5 text-amber-600" />
              Collection Firestore <code>journal_admin_r32</code> ({journalSource || 'firestore'}) — modification et suppression interdites.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={journalFilterKey}
              onChange={(e) => setJournalFilterKey(e.target.value as 'ALL' | R32SettingKey)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-bold bg-white"
            >
              {SETTING_FILTER_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={journalQuery}
              onChange={(e) => setJournalQuery(e.target.value)}
              placeholder="Filtrer auteur, valeur, heure..."
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="button"
              onClick={() => void loadJournal({ manual: true })}
              className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#071A3E] text-xs font-black inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${journalLoading ? 'animate-spin' : ''}`} />
              Rafraîchir
            </button>
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 rounded-2xl">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                <th className="py-2.5 px-3 whitespace-nowrap">Date / Heure (Kinshasa)</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Auteur</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Réglage</th>
                <th className="py-2.5 px-3 whitespace-nowrap">Chemin Firestore</th>
                <th className="py-2.5 px-3">Ancienne valeur</th>
                <th className="py-2.5 px-3">Nouvelle valeur</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {journalLoading && !journalLoadedOnceRef.current ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                    Chargement du journal...
                  </td>
                </tr>
              ) : journalError && filteredJournal.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-6 text-center text-amber-800 bg-amber-50 font-semibold">
                    {journalError}
                  </td>
                </tr>
              ) : filteredJournal.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                    Aucune entrée enregistrée pour ce filtre.
                  </td>
                </tr>
              ) : (
                filteredJournal.map((entry) => (
                  <tr key={entry.id} className="hover:bg-slate-50 align-top">
                    <td className="py-2.5 px-3 whitespace-nowrap font-mono-num font-bold text-[#071A3E]">
                      {entry.kinshasaTime || entry.createdAtIso}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap">
                      <div className="font-bold text-slate-800">{entry.actorName || 'Admin'}</div>
                      <div className="text-[10px] text-slate-500">{entry.actorEmail}</div>
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap font-extrabold text-[#071A3E]">
                      {entry.settingLabel || entry.settingKey}
                    </td>
                    <td className="py-2.5 px-3 whitespace-nowrap font-mono text-[10px] text-slate-600">
                      {entry.firestorePath}
                    </td>
                    <td className="py-2.5 px-3 max-w-[240px] break-words text-[11px] text-slate-600">
                      {entry.oldValue || '—'}
                    </td>
                    <td className="py-2.5 px-3 max-w-[260px] break-words text-[11px] font-bold text-emerald-900">
                      {entry.newValue || '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* RÈGLE 33 — RECONNAISSANCE PAR LE MÉRITE (Le système seul décide ; le Boss consulte) */}
      <AdminRule33Panel />
    </div>
  );
};
