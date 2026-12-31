import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Briefcase,
  Camera,
  CheckCircle2,
  Clock,
  DollarSign,
  FileCheck2,
  FileText,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  PhoneCall,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Users,
  XCircle,
} from 'lucide-react';
import {
  api,
  clearSavedEmployeeSession,
  EMPLOYEE_IDLE_TIMEOUT_MS,
  formatCdf,
  touchEmployeeSessionActivity,
} from '../lib/api.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import { compressImageFile } from '../lib/v5Assets.ts';
import type {
  BillboardAd,
  CallTraceEntry,
  ContactMessageRecord,
  EmployeePaymentRecord,
  EmployeeSessionProfile,
  ExpertProfile,
  HierarchyReportRecord,
  IdentityVerificationRecord,
  StaffPostRecord,
  SubscriptionPayment,
} from '../types.ts';

interface EmployeeWorkspaceViewProps {
  session: EmployeeSessionProfile;
  onLogout: () => void;
}

const ROLE_LABELS: Record<string, string> = {
  DIRECTEUR_ADJOINT: 'Niveau 2 · Directeur Général Adjoint (DGA)',
  SECRETAIRE_GENERALE: 'Niveau 3 · Secrétaire Générale',
  DIRECTEUR_INTERNATIONAL: 'Niveau 4 · Directeur International',
  DIRECTEUR_NATIONAL_RDC: 'Niveau 5 · Directeur National RDC',
  DIRECTEUR_PROVINCIAL: 'Niveau 6 · Directeur Provincial',
  DELEGUE_COMMERCIAL: 'Niveau 7 · Délégué Commercial',
  COMPTABLE_FINANCIER: 'Niveau 8 · Comptable & Financier',
  MARKETING: 'Niveau 9 · Marketing & Communication',
  RECEPTIONNISTE: 'Niveau 9 · Réceptionniste',
  AGENT_TERRAIN: 'Niveau 9 · Agent de Terrain',
};

export const EmployeeWorkspaceView: React.FC<EmployeeWorkspaceViewProps> = ({
  session,
  onLogout,
}) => {
  const { lang } = useLanguage();
  const { isLocked, runLocked } = useActionLock();
  const [clockNow, setClockNow] = useState<Date>(() => new Date());
  const [idleRemainingSec, setIdleRemainingSec] = useState<number>(
    Math.floor(EMPLOYEE_IDLE_TIMEOUT_MS / 1000)
  );
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);
  const [bossLockOverlay, setBossLockOverlay] = useState<{
    visible: boolean;
    attemptedArea: string;
  }>({ visible: false, attemptedArea: '' });

  // Workspace data from server
  const [liveSession, setLiveSession] = useState<EmployeeSessionProfile>(session);
  const [post, setPost] = useState<Partial<StaffPostRecord> | null>(null);
  const [myReports, setMyReports] = useState<HierarchyReportRecord[]>([]);
  const [inboxReports, setInboxReports] = useState<HierarchyReportRecord[]>([]);
  const [cityExperts, setCityExperts] = useState<ExpertProfile[]>([]);
  const [accountantFinances, setAccountantFinances] = useState<{
    recentPayments: Array<Partial<SubscriptionPayment>>;
    employeePayouts: EmployeePaymentRecord[];
  } | null>(null);
  const [marketingData, setMarketingData] = useState<{ ads: Array<Partial<BillboardAd>> } | null>(null);
  const [receptionistData, setReceptionistData] = useState<{
    recentCalls: CallTraceEntry[];
    recentMessages: ContactMessageRecord[];
  } | null>(null);
  const [identityQueue, setIdentityQueue] = useState<IdentityVerificationRecord[]>([]);
  const [mySalaryPayments, setMySalaryPayments] = useState<EmployeePaymentRecord[]>([]);

  // Daily report form
  const [reportTitle, setReportTitle] = useState('');
  const [reportSummary, setReportSummary] = useState('');
  const [reportInscriptions, setReportInscriptions] = useState('0');
  const [reportVisites, setReportVisites] = useState('0');
  const [reportVentes, setReportVentes] = useState('0');
  const [reportPhotoProof, setReportPhotoProof] = useState('');

  // Consolidation form (Secrétaire / DGA / Directeurs)
  const [selectedConsolidateIds, setSelectedConsolidateIds] = useState<string[]>([]);
  const [consolidateTitle, setConsolidateTitle] = useState('');
  const [consolidateSummary, setConsolidateSummary] = useState('');

  // Marketing Ad Publish form
  const [adTitle, setAdTitle] = useState('');
  const [adDesc, setAdDesc] = useState('');
  const [adPhotoUrl, setAdPhotoUrl] = useState('');

  // Identity decision reason
  const [idDecisionReasons, setIdDecisionReasons] = useState<Record<string, string>>({});

  const performLogout = useCallback(
    async (reason = 'MANUAL_LOGOUT') => {
      try {
        await api.employeeLogout(reason);
      } catch {
        // ignore network error on logout
      }
      clearSavedEmployeeSession();
      onLogout();
    },
    [onLogout]
  );

  // Live 1-second clock + 30-min inactivity auto-logout timer
  useEffect(() => {
    let lastActivityMs = Date.now();
    const bumpActivity = () => {
      lastActivityMs = Date.now();
      touchEmployeeSessionActivity();
      setIdleRemainingSec(Math.floor(EMPLOYEE_IDLE_TIMEOUT_MS / 1000));
    };
    const events: Array<keyof WindowEventMap> = ['mousemove', 'keydown', 'click', 'touchstart', 'scroll'];
    events.forEach((ev) => window.addEventListener(ev, bumpActivity, { passive: true }));

    const timer = window.setInterval(() => {
      setClockNow(new Date());
      const elapsed = Date.now() - lastActivityMs;
      const remain = Math.max(0, Math.floor((EMPLOYEE_IDLE_TIMEOUT_MS - elapsed) / 1000));
      setIdleRemainingSec(remain);
      if (elapsed >= EMPLOYEE_IDLE_TIMEOUT_MS) {
        void performLogout('INACTIVITY_TIMEOUT_30MIN');
      }
    }, 1000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, bumpActivity));
      window.clearInterval(timer);
    };
  }, [performLogout]);

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const ws = await api.getEmployeeWorkspace();
      setLiveSession(ws.session);
      setPost(ws.post || null);
      setMyReports(ws.myReports || []);
      setInboxReports(ws.inboxReports || []);
      setCityExperts(ws.cityExperts || []);
      setAccountantFinances(ws.accountantFinances || null);
      setMarketingData(ws.marketingData || null);
      setReceptionistData(ws.receptionistData || null);
      setIdentityQueue(ws.identityQueue || []);
      setMySalaryPayments(ws.mySalaryPayments || []);
    } catch (err) {
      const status = (err as Error & { status?: number })?.status;
      if (status === 401 || status === 403) {
        clearSavedEmployeeSession();
        onLogout();
        return;
      }
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tx(lang, 'Impossible de charger votre espace.', 'Ekokaki kofungola esika na yo te.', 'Unable to load your workspace.')
      );
    } finally {
      setLoading(false);
    }
  }, [lang, onLogout]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const triggerBossSecurityLock = async (attemptedArea: string) => {
    setBossLockOverlay({ visible: true, attemptedArea });
    try {
      await api.reportEmployeeSecurityBreach(attemptedArea);
    } catch {
      // expected 403 from server after logging Patron security alert
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTitle.trim() || !reportSummary.trim()) {
      setErrorMsg(tx(lang, 'Titre et résumé du rapport requis.', 'Titre mpe mokuse ya rapport esengeli.', 'Report title and summary required.', 'Kichwa na muhtasari wa ripoti vinahitajika.', 'Título e resumo do relatório obrigatórios.', 'Título y resumen del informe obligatorios.'));
      return;
    }
    setErrorMsg(null);
    await runLocked('emp-submit-report', async () => {
      try {
        await api.submitEmployeeReport({
          title: reportTitle.trim(),
          summary: reportSummary.trim(),
          metrics: {
            clientsCount: Number(reportInscriptions) || 0,
            missionsDone: Number(reportVisites) || 0,
            subscriptionsSold: Number(reportVentes) || 0,
          },
          photoProofDataUrl: reportPhotoProof || undefined,
        });
        setReportTitle('');
        setReportSummary('');
        setReportInscriptions('0');
        setReportVisites('0');
        setReportVentes('0');
        setReportPhotoProof('');
        setNoticeMsg(
          tx(
            lang,
            'Rapport journalier envoyé dans la chaîne hiérarchique.',
            'Rapport ya mokolo etindami na bakonzi.',
            'Daily report sent up the hierarchy chain.',
            'Ripoti ya siku imetumwa kwa uongozi.',
            'Relatório diário enviado na cadeia hierárquica.',
            'Informe diario enviado en la cadena jerárquica.'
          )
        );
        await loadWorkspace();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Erreur envoi rapport');
      }
    });
  };

  const handleConsolidate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!consolidateTitle.trim() || !consolidateSummary.trim()) {
      setErrorMsg('Saisissez un titre et une synthèse pour le rapport unique consolidé.');
      return;
    }
    await runLocked('emp-consolidate', async () => {
      try {
        await api.consolidateEmployeeReports({
          title: consolidateTitle.trim(),
          summary: consolidateSummary.trim(),
          reportIds: selectedConsolidateIds,
        });
        setSelectedConsolidateIds([]);
        setConsolidateTitle('');
        setConsolidateSummary('');
        setNoticeMsg('1 Rapport Unique consolidé transmis vers le niveau supérieur / Patron.');
        await loadWorkspace();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Erreur consolidation');
      }
    });
  };

  const handlePublishMarketing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adTitle.trim() || !adPhotoUrl) {
      setErrorMsg('Titre de campagne et visuel photo obligatoires.');
      return;
    }
    await runLocked('emp-mkt-ad', async () => {
      try {
        await api.publishMarketingAd({
          title: adTitle.trim(),
          description: adDesc.trim() || undefined,
          photoDataUrl: adPhotoUrl,
        });
        setAdTitle('');
        setAdDesc('');
        setAdPhotoUrl('');
        setNoticeMsg('Campagne publiée sur le Panneau Publicitaire NAYOPRO.');
        await loadWorkspace();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Erreur publication pub');
      }
    });
  };

  const handleDecideIdentity = async (
    id: string,
    decision: 'VALIDE' | 'REFUSE' | 'NOUVELLE_PHOTO_DEMANDEE'
  ) => {
    const reason = (idDecisionReasons[id] || '').trim();
    if (decision !== 'VALIDE' && !reason) {
      setErrorMsg('Indiquez un motif pour le refus ou la demande de nouvelle photo.');
      return;
    }
    await runLocked(`emp-id-${id}`, async () => {
      try {
        await api.employeeDecideIdentity(id, decision, reason || undefined);
        setNoticeMsg(`Décision identité enregistrée : ${decision}`);
        await loadWorkspace();
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Action non autorisée');
      }
    });
  };

  const idleMinutes = Math.floor(idleRemainingSec / 60);
  const idleSecs = idleRemainingSec % 60;
  const formattedClock = useMemo(
    () =>
      clockNow.toLocaleTimeString(lang === 'en' ? 'en-US' : 'fr-FR', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    [clockNow, lang]
  );
  const formattedDate = useMemo(
    () =>
      clockNow.toLocaleDateString(lang === 'en' ? 'en-US' : 'fr-FR', {
        weekday: 'long',
        day: '2-digit',
        month: 'long',
        year: 'numeric',
      }),
    [clockNow, lang]
  );

  const isDirectorOrSecretary =
    liveSession.roleCode === 'DIRECTEUR_ADJOINT' ||
    liveSession.roleCode === 'SECRETAIRE_GENERALE' ||
    liveSession.roleCode === 'DIRECTEUR_NATIONAL_RDC' ||
    liveSession.roleCode === 'DIRECTEUR_INTERNATIONAL' ||
    liveSession.roleCode === 'DIRECTEUR_PROVINCIAL';

  const canReviewIdentities =
    (liveSession.roleCode === 'DIRECTEUR_ADJOINT' && liveSession.delegatedAuth?.directeurAdjointCanValidateIds) ||
    (liveSession.roleCode === 'SECRETAIRE_GENERALE' && liveSession.delegatedAuth?.secretaireCanPrepareIdList) ||
    (liveSession.roleCode === 'DELEGUE_COMMERCIAL' && liveSession.delegatedAuth?.delegueCanVerifyCityIds);

  return (
    <div className="min-h-screen bg-[#F5F7FB] text-slate-900 relative">
      {/* OVERLAY FLOU + CADENAS : VUE BOSS NON AUTORISÉE */}
      {bossLockOverlay.visible && (
        <div className="fixed inset-0 z-50 backdrop-blur-md bg-[#071A3E]/80 flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="max-w-md w-full rounded-3xl bg-white border-4 border-red-600 p-6 text-center space-y-4 shadow-2xl my-auto">
            <div className="w-16 h-16 rounded-2xl bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <Lock className="w-9 h-9" />
            </div>
            <h2 className="font-display font-black text-xl text-red-700 uppercase">
              VUE BOSS - NON AUTORISÉE
            </h2>
            <p className="text-xs font-semibold text-slate-700">
              {tx(
                lang,
                `Accès strictement réservé au Patron Fondateur NAYOPRO (${bossLockOverlay.attemptedArea}). Cette tentative vient d'être signalée au Patron avec votre Code d'Accès (${liveSession.accessCode}).`,
                `Esika oyo ezali kaka mpo na Patron Fondateur NAYOPRO (${bossLockOverlay.attemptedArea}). Patron ayebisami sikoyo.`,
                `Strictly reserved for NAYOPRO Founder (${bossLockOverlay.attemptedArea}). This attempt has been reported to the Boss.`,
                `Eneo hili ni la Bosi Mwanzilishi pekee (${bossLockOverlay.attemptedArea}). Jaribio hili limeripotiwa kwa Bosi.`,
                `Acesso estritamente reservado ao Patrão Fundador (${bossLockOverlay.attemptedArea}). Tentativa registada.`,
                `Acceso estrictamente reservado al Patrón Fundador (${bossLockOverlay.attemptedArea}). Intento registrado.`
              )}
            </p>
            <button
              type="button"
              onClick={() => setBossLockOverlay({ visible: false, attemptedArea: '' })}
              className="w-full py-3 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-black uppercase"
            >
              {tx(lang, 'Revenir à mon espace autorisé', 'Zonga na esika na ngai', 'Return to my authorized workspace', 'Rudi kwenye eneo langu', 'Voltar ao meu espaço', 'Volver a mi espacio')}
            </button>
          </div>
        </div>
      )}

      {/* HEADER EMPLOYÉ PERMANENT : HORLOGE TEMPS RÉEL + NOM + RÔLE + VILLE + DÉCONNEXION AUTO 30 MIN */}
      <header className="bg-[#071A3E] text-white border-b-4 border-[#00C2A8] sticky top-0 z-30 shadow-md">
        <div className="max-w-7xl mx-auto px-4 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full bg-[#FFC107] text-[#071A3E] text-[10.5px] font-black uppercase">
                {ROLE_LABELS[liveSession.roleCode] || liveSession.roleCode}
              </span>
              <span className="px-2.5 py-0.5 rounded-full bg-[#00C2A8]/20 text-[#00C2A8] text-[10.5px] font-mono-num font-bold">
                {liveSession.accessCode}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-300 font-semibold">
                <MapPin className="w-3.5 h-3.5 text-[#00C2A8]" />
                {liveSession.cityOrCountry}
              </span>
            </div>
            <h1 className="font-display font-black text-lg sm:text-xl text-white">
              {liveSession.employeeName} — {post?.title || liveSession.postTitle}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-right">
              <div className="font-mono-num font-black text-sm text-[#FFC107] flex items-center justify-end gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#00C2A8]" />
                <span>{formattedClock}</span>
              </div>
              <div className="text-[10px] text-slate-300 capitalize">{formattedDate}</div>
            </div>

            <div className="px-3 py-1.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-[10.5px] font-mono-num font-bold text-amber-200">
              {tx(lang, 'Auto-logout:', 'Auto-bima:', 'Auto-logout:', 'Kujiondoa:', 'Auto-saída:', 'Auto-cierre:')}{' '}
              {String(idleMinutes).padStart(2, '0')}:{String(idleSecs).padStart(2, '0')}
            </div>

            <button
              type="button"
              onClick={() => void loadWorkspace()}
              className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>{tx(lang, 'Actualiser', 'Bongisa', 'Refresh', 'Sasisha', 'Atualizar', 'Actualizar')}</span>
            </button>

            <button
              type="button"
              onClick={() => void performLogout('MANUAL_LOGOUT')}
              className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{tx(lang, 'Déconnexion', 'Bima', 'Log Out', 'Ondoka', 'Sair', 'Salir')}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 lg:px-8 py-6 space-y-6">
        {errorMsg && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-xs font-bold text-red-700 flex items-center justify-between gap-2">
            <span>{errorMsg}</span>
            <button type="button" onClick={() => setErrorMsg(null)} className="underline">OK</button>
          </div>
        )}
        {noticeMsg && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 flex items-center justify-between gap-2">
            <span>{noticeMsg}</span>
            <button type="button" onClick={() => setNoticeMsg(null)} className="underline">OK</button>
          </div>
        )}

        {/* ZONES RESTREINTES PATRON (PROTECTION ANTI-ACCÈS EMPLOYÉ) */}
        <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 shadow-xs">
          <div className="flex items-center gap-2 text-xs font-black text-[#071A3E] uppercase">
            <ShieldAlert className="w-4 h-4 text-red-600" />
            <span>{tx(lang, 'Accès cloisonné · Vues exclusives Patron NAYOPRO', 'Esika ya Patron kaka', 'Restricted Patron Views', 'Maeneo ya Bosi Pekee', 'Vistas Exclusivas do Patrão', 'Vistas Exclusivas del Patrón')}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {[
              { id: 'SITE_CODE', label: 'Code Source du Site' },
              { id: 'ADMIN_SETTINGS', label: 'Paramètres Globaux' },
              { id: 'BOSS_TREASURY', label: 'Coffre & Argent Total' },
              { id: 'STAFF_PASSWORDS', label: 'Mots de Passe & Codes' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => void triggerBossSecurityLock(item.label)}
                className="px-3 py-2.5 rounded-xl bg-slate-100 border border-slate-300 text-slate-500 font-bold flex items-center justify-center gap-1.5 hover:bg-red-50 hover:border-red-300 hover:text-red-700 transition-colors"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            ))}
          </div>
        </section>

        {/* ESPACE SPÉCIFIQUE : DÉLÉGUÉ COMMERCIAL */}
        {liveSession.roleCode === 'DELEGUE_COMMERCIAL' && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
            <h2 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
              <Users className="w-5 h-5 text-[#00C2A8]" />
              Professionnels & Experts dans votre zone ({liveSession.cityOrCountry}) — {cityExperts.length}
            </h2>
            {cityExperts.length === 0 ? (
              <p className="text-xs text-slate-500">Aucun professionnel trouvé dans cette zone pour le moment.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {cityExperts.slice(0, 18).map((exp) => (
                  <div key={exp.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-extrabold text-[#071A3E] truncate">{exp.name}</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-black ${exp.subscriptionStatus === 'ACTIF' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'}`}>
                        {exp.subscriptionStatus}
                      </span>
                    </div>
                    <p className="text-slate-600">{exp.profession} · {exp.commune}</p>
                    <p className="font-mono-num text-[11px] text-slate-500">{exp.matricule}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* ESPACE SPÉCIFIQUE : COMPTABLE FINANCIER (UNIQUEMENT ENTRÉES/SORTIES & PREUVES) */}
        {liveSession.roleCode === 'COMPTABLE_FINANCIER' && accountantFinances && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs">
            <h2 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
              <DollarSign className="w-5 h-5 text-[#00C2A8]" />
              Journal Comptable (Entrées Abonnements & Paiements Employés)
            </h2>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <h3 className="text-xs font-black text-[#071A3E] uppercase">Entrées récentes ({accountantFinances.recentPayments.length})</h3>
                <div className="max-h-64 overflow-y-auto space-y-2">
                  {accountantFinances.recentPayments.map((p) => (
                    <div key={p.id} className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#071A3E]">{p.providerName} · {p.matricule}</p>
                        <p className="text-[11px] text-slate-500">{p.operator} · Réf: {p.transactionRef || '-'}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono-num font-black text-emerald-700">{formatCdf(Number(p.amountCdf || 0))}</p>
                        <span className="text-[10px] font-bold text-slate-500">{p.status}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <h3 className="text-xs font-black text-[#071A3E] uppercase">Sorties Salaires Employés ({accountantFinances.employeePayouts.length})</h3>
                <div className="max-h-64 overflow-y-auto space-y-2">
                  {accountantFinances.employeePayouts.map((pay) => (
                    <div key={pay.id} className="p-2.5 rounded-lg bg-white border border-slate-200 text-xs flex items-center justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#071A3E]">{pay.employeeName}</p>
                        <p className="text-[11px] text-slate-500">{pay.motif} · {pay.mode} ({pay.proofOrReference})</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono-num font-black text-red-700">-{formatCdf(pay.amountCdf)}</p>
                        <span className="text-[10px] font-mono-num text-slate-500">{pay.paymentDate}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ESPACE SPÉCIFIQUE : MARKETING */}
        {liveSession.roleCode === 'MARKETING' && marketingData && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs">
            <h2 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
              <Megaphone className="w-5 h-5 text-[#FFC107]" />
              Marketing · Publier Campagne & Statistiques Vues
            </h2>
            <form onSubmit={handlePublishMarketing} className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-slate-50 border border-slate-200">
              <input
                type="text"
                value={adTitle}
                onChange={(e) => setAdTitle(e.target.value)}
                placeholder="Titre de la campagne *"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <input
                type="text"
                value={adDesc}
                onChange={(e) => setAdDesc(e.target.value)}
                placeholder="Description courte"
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
              />
              <div className="flex items-center gap-2">
                <label className="flex-1 h-10 rounded-xl border border-dashed border-[#071A3E] bg-white px-3 flex items-center justify-center gap-1.5 cursor-pointer text-xs font-bold text-[#071A3E]">
                  <Camera className="w-4 h-4 text-[#00C2A8]" />
                  <span>{adPhotoUrl ? 'Visuel prêt ✓' : 'Photo Pub *'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={async (ev) => {
                      const f = ev.target.files?.[0];
                      if (!f) return;
                      const url = await compressImageFile(f, 1080, 0.8);
                      setAdPhotoUrl(url);
                    }}
                  />
                </label>
                <button
                  type="submit"
                  disabled={isLocked('emp-mkt-ad')}
                  className="px-4 h-10 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-black"
                >
                  Publier
                </button>
              </div>
            </form>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {marketingData.ads.slice(0, 12).map((ad) => (
                <div key={ad.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                  <p className="font-extrabold text-[#071A3E] truncate">{ad.title}</p>
                  <p className="text-[11px] text-slate-600 font-mono-num">
                    Vues: <strong>{ad.vues_totales ?? ad.vues ?? 0}</strong> · Clics: <strong>{ad.actions_click ?? ad.clics_voir ?? 0}</strong>
                  </p>
                  <span className="inline-block px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold">{ad.status}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* ESPACE SPÉCIFIQUE : RÉCEPTIONNISTE */}
        {liveSession.roleCode === 'RECEPTIONNISTE' && receptionistData && (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
            <h2 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
              <PhoneCall className="w-5 h-5 text-[#00C2A8]" />
              Réception · Appels & Messages Entrants
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <p className="font-black text-[#071A3E] uppercase">Derniers appels tracés ({receptionistData.recentCalls.length})</p>
                {receptionistData.recentCalls.slice(0, 15).map((c) => (
                  <div key={c.id} className="p-2 rounded-lg bg-white border border-slate-200 flex justify-between">
                    <span className="font-bold">{c.targetName || c.callerName || c.service}</span>
                    <span className="font-mono-num text-slate-500">{c.createdAt?.slice(0, 16).replace('T', ' ')}</span>
                  </div>
                ))}
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <p className="font-black text-[#071A3E] uppercase">Messages de contact ({receptionistData.recentMessages.length})</p>
                {receptionistData.recentMessages.slice(0, 15).map((m) => (
                  <div key={m.id} className="p-2 rounded-lg bg-white border border-slate-200 space-y-0.5">
                    <p className="font-bold">{m.name} · <span className="font-mono-num">{m.phone}</span></p>
                    <p className="text-slate-600">{m.message}</p>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* VÉRIFICATION D'IDENTITÉ DÉLÉGUÉE PAR LE PATRON (SANS BOUTON SUPPRIMER) */}
        {canReviewIdentities && (
          <section className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#00C2A8]" />
                VÉRIFICATION IDENTITÉ (Délégation Patron — {identityQueue.length})
              </h2>
              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-[11px] font-bold">
                Suppression désactivée · Auto-validation bloquée
              </span>
            </div>
            {identityQueue.length === 0 ? (
              <p className="text-xs text-slate-500">Aucun dossier d'identité en attente dans votre périmètre.</p>
            ) : (
              <div className="space-y-3">
                {identityQueue.map((rec) => (
                  <div key={rec.id} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3">
                      {rec.idDocPhotoUrl && (
                        <img src={rec.idDocPhotoUrl} alt={rec.fullName} className="w-24 h-16 object-cover rounded-xl border border-slate-300 shrink-0" />
                      )}
                      <div className="space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-black text-[#071A3E] text-sm">{rec.fullName}</span>
                          <span className="px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] text-[10px] font-bold">{rec.accountType}</span>
                          <span className="px-2 py-0.5 rounded bg-white border border-slate-300 text-[10px] font-bold">{rec.idDocType}</span>
                        </div>
                        <p className="text-slate-600">{rec.phone} · {rec.commune} ({rec.province}) {rec.addressExact ? `· ${rec.addressExact}` : ''}</p>
                        <p className="font-mono-num text-[11px] text-slate-500">Entré le {rec.submittedAt?.slice(0, 16).replace('T', ' ')}</p>
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <input
                        type="text"
                        value={idDecisionReasons[rec.id] || ''}
                        onChange={(e) => setIdDecisionReasons((p) => ({ ...p, [rec.id]: e.target.value }))}
                        placeholder="Motif si refus / nouvelle photo..."
                        className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs min-w-[180px]"
                      />
                      <button
                        type="button"
                        onClick={() => void handleDecideIdentity(rec.id, 'VALIDE')}
                        className="px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> VALIDER
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDecideIdentity(rec.id, 'REFUSE')}
                        className="px-3 py-2 rounded-xl bg-red-600 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1"
                      >
                        <XCircle className="w-3.5 h-3.5" /> REFUSER
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDecideIdentity(rec.id, 'NOUVELLE_PHOTO_DEMANDEE')}
                        className="px-3 py-2 rounded-xl bg-amber-500 text-[#071A3E] text-xs font-extrabold inline-flex items-center justify-center gap-1"
                      >
                        <Camera className="w-3.5 h-3.5" /> NOUVELLE PHOTO
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* BOÎTE DE RÉCEPTION & CONSOLIDATION HIÉRARCHIQUE (NIVEAUX 2 À 7) */}
        {isDirectorOrSecretary || liveSession.roleCode === 'DELEGUE_COMMERCIAL' ? (
          <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs">
            <h2 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
              <FileCheck2 className="w-5 h-5 text-[#00C2A8]" />
              Rapports reçus de votre équipe ({inboxReports.length})
            </h2>
            {inboxReports.length === 0 ? (
              <p className="text-xs text-slate-500">Aucun rapport reçu pour le moment.</p>
            ) : (
              <div className="space-y-2 max-h-72 overflow-y-auto">
                {inboxReports.map((rep) => {
                  const checked = selectedConsolidateIds.includes(rep.id);
                  return (
                    <label key={rep.id} className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(ev) =>
                          setSelectedConsolidateIds((prev) =>
                            ev.target.checked ? [...prev, rep.id] : prev.filter((x) => x !== rep.id)
                          )
                        }
                        className="mt-0.5 w-4 h-4 accent-[#00C2A8]"
                      />
                      <div className="flex-1 space-y-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-extrabold text-[#071A3E]">{rep.title}</span>
                          <span className="font-mono-num text-[11px] text-slate-500">
                            {rep.authorName} ({rep.authorRoleCode}) · {rep.createdAt?.slice(0, 16).replace('T', ' ')}
                          </span>
                        </div>
                        <p className="text-slate-700 whitespace-pre-line">{rep.summary}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            )}

            {isDirectorOrSecretary && (
              <form onSubmit={handleConsolidate} className="p-4 rounded-xl bg-[#071A3E]/5 border border-[#071A3E]/15 space-y-3">
                <p className="text-xs font-black text-[#071A3E]">
                  {liveSession.roleCode === 'SECRETAIRE_GENERALE'
                    ? 'Synthétiser en 1 SEUL Rapport Journalier consolidé directement pour le Patron NAYOPRO :'
                    : 'Consolider les rapports cochés vers votre supérieur hiérarchique :'}
                </p>
                <input
                  type="text"
                  value={consolidateTitle}
                  onChange={(e) => setConsolidateTitle(e.target.value)}
                  placeholder="Titre du Rapport Unique consolidé (ex. Synthèse Nationale RDC du jour)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs"
                />
                <textarea
                  rows={3}
                  value={consolidateSummary}
                  onChange={(e) => setConsolidateSummary(e.target.value)}
                  placeholder="Résumé consolidé ({selectedConsolidateIds.length} rapport(s) cochés)..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={isLocked('emp-consolidate')}
                  className="px-5 py-2.5 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-black inline-flex items-center gap-2"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {liveSession.roleCode === 'SECRETAIRE_GENERALE'
                      ? 'Transmettre 1 Rapport Unique au Patron'
                      : 'Consolider & Transmettre'}
                  </span>
                </button>
              </form>
            )}
          </section>
        ) : null}

        {/* ENVOYER MON RAPPORT JOURNALIER + HISTORIQUE */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <form onSubmit={handleSubmitReport} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
            <h2 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#00C2A8]" />
              {tx(lang, 'Envoyer mon Rapport Journalier', 'Tinda Rapport ya Mokolo', 'Submit My Daily Report', 'Tuma Ripoti ya Siku', 'Enviar Relatório Diário', 'Enviar Informe Diario')}
            </h2>
            <input
              type="text"
              value={reportTitle}
              onChange={(e) => setReportTitle(e.target.value)}
              placeholder="Objet / Titre du rapport *"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <div className="grid grid-cols-3 gap-2 text-xs">
              <div>
                <label className="block font-bold text-slate-600 mb-1">Inscriptions</label>
                <input type="number" min={0} value={reportInscriptions} onChange={(e) => setReportInscriptions(e.target.value)} className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-mono-num" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Visites terrain</label>
                <input type="number" min={0} value={reportVisites} onChange={(e) => setReportVisites(e.target.value)} className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-mono-num" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Ventes signées</label>
                <input type="number" min={0} value={reportVentes} onChange={(e) => setReportVentes(e.target.value)} className="w-full rounded-xl border border-slate-300 px-2.5 py-2 font-mono-num" />
              </div>
            </div>
            <textarea
              rows={3}
              value={reportSummary}
              onChange={(e) => setReportSummary(e.target.value)}
              placeholder="Activités réalisées aujourd'hui, difficultés rencontrées, suivi terrain..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
            />
            <label className="w-full h-10 rounded-xl border border-dashed border-slate-400 bg-slate-50 px-3 flex items-center justify-center gap-2 cursor-pointer text-xs font-bold text-[#071A3E]">
              <Camera className="w-4 h-4 text-[#00C2A8]" />
              <span>{reportPhotoProof ? 'Photo preuve terrain prête ✓' : 'Joindre photo preuve terrain (optionnel)'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (ev) => {
                  const f = ev.target.files?.[0];
                  if (!f) return;
                  const url = await compressImageFile(f, 960, 0.78);
                  setReportPhotoProof(url);
                }}
              />
            </label>
            <button
              type="submit"
              disabled={isLocked('emp-submit-report')}
              className="w-full py-3 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-black uppercase hover:bg-emerald-400"
            >
              <BusyLabel
                busy={isLocked('emp-submit-report')}
                label={tx(lang, 'Envoyer le Rapport', 'Tinda Rapport', 'Send Report', 'Tuma Ripoti', 'Enviar Relatório', 'Enviar Informe')}
                loadingText="Envoi..."
                icon={<Send className="w-4 h-4" />}
              />
            </button>
          </form>

          {/* MES RAPPORTS & PAIEMENTS TRAÇÉS REÇUS DU PATRON */}
          <div className="space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
              <h2 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                <Briefcase className="w-5 h-5 text-[#FFC107]" />
                Mes Rapports envoyés ({myReports.length})
              </h2>
              {myReports.length === 0 ? (
                <p className="text-xs text-slate-500">Aucun rapport envoyé aujourd'hui.</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {myReports.map((r) => (
                    <div key={r.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-extrabold text-[#071A3E]">{r.title}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black ${
                          r.status === 'VALIDE_PATRON' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                        }`}>
                          {r.status}
                        </span>
                      </div>
                      <p className="text-slate-600">{r.summary}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-xs">
              <h2 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                <BadgeCheck className="w-5 h-5 text-emerald-600" />
                Mes Paiements reçus (Patron NAYOPRO — {mySalaryPayments.length})
              </h2>
              {mySalaryPayments.length === 0 ? (
                <p className="text-xs text-slate-500">Aucun paiement enregistré pour votre dossier pour le moment.</p>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {mySalaryPayments.map((p) => (
                    <div key={p.id} className="p-3 rounded-xl bg-emerald-50/60 border border-emerald-200 text-xs flex items-center justify-between gap-2">
                      <div>
                        <p className="font-extrabold text-[#071A3E]">{p.motif}</p>
                        <p className="text-[11px] text-slate-600">{p.mode} · Réf: {p.proofOrReference}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono-num font-black text-emerald-700">{formatCdf(p.amountCdf)}</p>
                        <p className="text-[10px] font-mono-num text-slate-500">{p.paymentDate}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
};
