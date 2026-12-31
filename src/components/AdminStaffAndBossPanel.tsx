import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Ban,
  Bot,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  DollarSign,
  Download,
  Edit3,
  Eye,
  FileBadge,
  FileCheck2,
  FileText,
  Headphones,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Unlock,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { formatSpaced } from '../lib/currency.tsx';
import { saveIdentityVerificationOnline, syncBossHierarchyRecordsOnline } from '../lib/firestoreSync.ts';
import { useLanguage, tx } from '../lib/i18n.tsx';
import type {
  BillboardAd,
  CvItem,
  EmployeeActivityLog,
  EmployeeDossier,
  EmployeePaymentRecord,
  ExpertProfile,
  HierarchyReportRecord,
  IdentityVerificationRecord,
  PatronDelegatedAuth,
  PatronSecurityAlert,
  PostAccessCodeRecord,
  StaffHierarchyLevel,
  StaffPostRecord,
  StaffPostScope,
  StaffRoleCode,
  UserAccount,
} from '../types.ts';

export type BossPanelSection =
  | 'POSTES'
  | 'CODES_LOGS'
  | 'RAPPORTS'
  | 'PAIEMENTS'
  | 'IDENTITES'
  | 'STOCKAGE_ALERTES';

const ROLE_OPTIONS: Array<{ code: StaffRoleCode; level: StaffHierarchyLevel; label: string }> = [
  { code: 'DIRECTEUR_ADJOINT', level: 2, label: 'Niveau 2 · Directeur Adjoint (DGA)' },
  { code: 'SECRETAIRE_GENERALE', level: 3, label: 'Niveau 3 · Secrétaire Générale' },
  { code: 'DIRECTEUR_INTERNATIONAL', level: 4, label: 'Niveau 4 · Directeur International' },
  { code: 'DIRECTEUR_NATIONAL_RDC', level: 5, label: 'Niveau 5 · Directeur National RDC' },
  { code: 'DIRECTEUR_PROVINCIAL', level: 6, label: 'Niveau 6 · Directeur Provincial' },
  { code: 'DELEGUE_COMMERCIAL', level: 7, label: 'Niveau 7 · Délégué Commercial' },
  { code: 'COMPTABLE_FINANCIER', level: 8, label: 'Niveau 8 · Comptable Financier' },
  { code: 'MARKETING', level: 9, label: 'Niveau 9 · Chargé de Marketing' },
  { code: 'RECEPTIONNISTE', level: 9, label: 'Niveau 9 · Réceptionniste' },
  { code: 'AGENT_TERRAIN', level: 9, label: 'Niveau 9 · Agent de Terrain' },
];

const ID_DOC_LABELS: Record<IdentityVerificationRecord['idDocType'], string> = {
  CARTE_ELECTEUR: "Carte d'Électeur",
  CARTE_IDENTITE: "Carte d'Identité Nationale",
  PASSEPORT: 'Passeport',
  PERMIS_TRAVAIL: 'Permis de Travail',
  PERMIS_CONDUIRE: 'Permis de Conduire',
};

function formatDateTimeFr(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function readFileAsDataUrl(file: File, maxBytes = 12 * 1024 * 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxBytes) {
      reject(new Error(`Fichier trop volumineux (max ${Math.round(maxBytes / (1024 * 1024))} Mo).`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Impossible de lire le fichier sélectionné.'));
    reader.readAsDataURL(file);
  });
}

interface AdminStaffAndBossPanelProps {
  currentUserRole?: string;
  currentUserName?: string;
  initialSection?: BossPanelSection;
  ads?: BillboardAd[];
  users?: UserAccount[];
  providers?: ExpertProfile[];
  cvs?: CvItem[];
  onBossAction?: (actionType: string, payload: unknown) => Promise<void> | void;
  onOpenSitePage?: (page: 'home' | 'experts' | 'market' | 'ciel-ouvert' | 'profile') => void;
  cielOuvertActive?: boolean;
}

export const AdminStaffAndBossPanel: React.FC<AdminStaffAndBossPanelProps> = ({
  initialSection = 'POSTES',
  ads = [],
  users = [],
  providers = [],
  cvs = [],
  onBossAction,
}) => {
  const { lang } = useLanguage();
  const [section, setSection] = useState<BossPanelSection>(initialSection);

  useEffect(() => {
    setSection(initialSection);
  }, [initialSection]);

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ text: string; type: 'ok' | 'err' } | null>(null);

  const [posts, setPosts] = useState<StaffPostRecord[]>([]);
  const [dossiers, setDossiers] = useState<EmployeeDossier[]>([]);
  const [accessCodes, setAccessCodes] = useState<PostAccessCodeRecord[]>([]);
  const [activityLogs, setActivityLogs] = useState<EmployeeActivityLog[]>([]);
  const [reports, setReports] = useState<HierarchyReportRecord[]>([]);
  const [payments, setPayments] = useState<EmployeePaymentRecord[]>([]);
  const [identityVerifications, setIdentityVerifications] = useState<IdentityVerificationRecord[]>([]);
  const [delegatedAuth, setDelegatedAuth] = useState<PatronDelegatedAuth>({
    directeurAdjointCanValidateIds: false,
    secretaireCanPrepareIdList: false,
    delegueCanVerifyCityIds: false,
    updatedAt: new Date().toISOString(),
  });
  const [securityAlerts, setSecurityAlerts] = useState<PatronSecurityAlert[]>([]);

  // Post Creation / Editing
  const [showCreatePost, setShowCreatePost] = useState(false);
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostRole, setNewPostRole] = useState<StaffRoleCode>('DELEGUE_COMMERCIAL');
  const [newPostScope, setNewPostScope] = useState<StaffPostScope>('VILLE');
  const [newPostCity, setNewPostCity] = useState('Kinshasa');
  const [newPostSalaryCdf, setNewPostSalaryCdf] = useState('450000');
  const [newPostSlots, setNewPostSlots] = useState('1');
  const [newPostDesc, setNewPostDesc] = useState('');
  const [editingPost, setEditingPost] = useState<StaffPostRecord | null>(null);
  const [confirmDeletePostId, setConfirmDeletePostId] = useState<string | null>(null);

  // Pre-Hire Dossier Modal (MANDATORY CV)
  const [hiringPost, setHiringPost] = useState<StaffPostRecord | null>(null);
  const [hireFullName, setHireFullName] = useState('');
  const [hirePhone, setHirePhone] = useState('');
  const [hireAddress, setHireAddress] = useState('');
  const [hireEducation, setHireEducation] = useState('Graduat / Licence');
  const [hireBankAccount, setHireBankAccount] = useState('');
  const [hirePassword, setHirePassword] = useState('');
  const [hireIdDataUrl, setHireIdDataUrl] = useState('');
  const [hireCvDataUrl, setHireCvDataUrl] = useState('');
  const [hireCvFileName, setHireCvFileName] = useState('');
  const [hireCareerDataUrl, setHireCareerDataUrl] = useState('');
  const [hireCareerName, setHireCareerName] = useState('');
  const [issuedCodeBanner, setIssuedCodeBanner] = useState<{
    employeeName: string;
    postTitle: string;
    accessCode: string;
  } | null>(null);

  // Code Rotation Modal
  const [rotatingCodeItem, setRotatingCodeItem] = useState<PostAccessCodeRecord | null>(null);
  const [rotatePassword, setRotatePassword] = useState('');

  // Traced Payout Modal
  const [showPayModal, setShowPayModal] = useState(false);
  const [payDossierId, setPayDossierId] = useState('');
  const [payAmountCdf, setPayAmountCdf] = useState('');
  const [payAmountUsd, setPayAmountUsd] = useState('');
  const [payDate, setPayDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [payMotif, setPayMotif] = useState('Salaire mensuel');
  const [payMode, setPayMode] = useState<'Mobile Money' | 'Banque'>('Mobile Money');
  const [payRef, setPayRef] = useState('');

  // Report Decision Feedback
  const [reportFeedbackById, setReportFeedbackById] = useState<Record<string, string>>({});

  // Identity Verification Filters & Preview
  const [idFilter, setIdFilter] = useState<'ALL' | 'EN_ATTENTE' | 'VALIDE' | 'REFUSE' | 'NOUVELLE_PHOTO_DEMANDEE' | 'NON_AUTHENTIQUE'>('ALL');
  const [idQuery, setIdQuery] = useState('');
  const [idReasonById, setIdReasonById] = useState<Record<string, string>>({});
  const [previewDocModal, setPreviewDocModal] = useState<{
    title: string;
    subtitle?: string;
    imageUrl: string;
    diplomaUrl?: string;
  } | null>(null);

  // Storage Search
  const [storageQuery, setStorageQuery] = useState('');

  const showMsg = (text: string, type: 'ok' | 'err' = 'ok') => {
    setNotice({ text, type });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 5500);
  };

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.adminHierarchyOverview();
      setPosts(res.posts || []);
      setDossiers(res.dossiers || []);
      setAccessCodes(res.accessCodes || []);
      setActivityLogs(res.activityLogs || []);
      setReports(res.reports || []);
      setPayments(res.payments || []);
      setIdentityVerifications(res.identityVerifications || []);
      if (res.delegatedAuth) setDelegatedAuth(res.delegatedAuth);
      setSecurityAlerts(res.securityAlerts || []);
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'Erreur de chargement du Centre Patron.', 'err');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const unreadAlertsCount = useMemo(
    () => securityAlerts.filter((a) => !a.acknowledged).length,
    [securityAlerts]
  );
  const pendingIdsCount = useMemo(
    () => identityVerifications.filter((r) => r.status === 'EN_ATTENTE' || r.status === 'NOUVELLE_PHOTO_DEMANDEE').length,
    [identityVerifications]
  );
  const pendingReportsCount = useMemo(
    () => reports.filter((r) => r.status !== 'VALIDE_PATRON' && r.status !== 'REJETE_PATRON').length,
    [reports]
  );

  // -------------------------------------------------------------------------
  // POST MANAGEMENT (PATRON EXCLUSIVE)
  // -------------------------------------------------------------------------
  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostTitle.trim()) return;
    setBusy(true);
    try {
      const res = await api.adminCreateStaffPost({
        title: newPostTitle.trim(),
        roleCode: newPostRole,
        scope: newPostScope,
        cityOrCountry: newPostCity.trim() || 'Kinshasa',
        salaryCdf: Math.max(0, Number(newPostSalaryCdf) || 0),
        description: newPostDesc.trim(),
        slotsCount: Math.max(1, Number(newPostSlots) || 1),
      });
      setPosts(res.posts);
      void syncBossHierarchyRecordsOnline({ posts: res.posts });
      void onBossAction?.('CREATE_POST', res.post);
      setNewPostTitle('');
      setNewPostDesc('');
      setShowCreatePost(false);
      showMsg(`Poste « ${res.post.title} » créé (Niveau ${res.post.hierarchyLevel}).`);
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'Impossible de créer le poste.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveEditPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPost) return;
    setBusy(true);
    try {
      const res = await api.adminUpdateStaffPost(editingPost.id, {
        title: editingPost.title,
        scope: editingPost.scope,
        cityOrCountry: editingPost.cityOrCountry,
        salaryCdf: editingPost.salaryCdf,
        description: editingPost.description,
        slotsCount: editingPost.slotsCount,
        status: editingPost.status,
      });
      setPosts(res.posts);
      void syncBossHierarchyRecordsOnline({ posts: res.posts });
      setEditingPost(null);
      showMsg(`Poste « ${res.post.title} » mis à jour.`);
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'Erreur modification poste.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleTogglePostStatus = async (post: StaffPostRecord) => {
    setBusy(true);
    try {
      const nextStatus: StaffPostRecord['status'] =
        post.status === 'DESACTIVE'
          ? post.assignedDossierId
            ? 'OCCUPE'
            : 'VIDE'
          : 'DESACTIVE';
      const res = await api.adminUpdateStaffPost(post.id, { status: nextStatus });
      setPosts(res.posts);
      void syncBossHierarchyRecordsOnline({ posts: res.posts });
      showMsg(`Poste « ${post.title} » -> ${nextStatus}.`);
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'Erreur changement statut.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePost = async (post: StaffPostRecord) => {
    setBusy(true);
    try {
      const res = await api.adminDeleteStaffPost(post.id);
      setPosts(res.posts);
      setConfirmDeletePostId(null);
      showMsg(`Poste « ${post.title} » supprimé et code associé révoqué.`);
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'Impossible de supprimer le poste.', 'err');
    } finally {
      setBusy(false);
    }
  };

  // -------------------------------------------------------------------------
  // HIRING + MANDATORY CV + ACCESS CODE GENERATION
  // -------------------------------------------------------------------------
  const openHireModal = (post: StaffPostRecord) => {
    setHiringPost(post);
    setHireFullName('');
    setHirePhone('');
    setHireAddress('');
    setHireEducation('Graduat / Licence');
    setHireBankAccount('');
    setHirePassword('');
    setHireIdDataUrl('');
    setHireCvDataUrl('');
    setHireCvFileName('');
    setHireCareerDataUrl('');
    setHireCareerName('');
  };

  const handleSubmitHire = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hiringPost) return;
    if (!hireCvDataUrl) {
      showMsg("CV OBLIGATOIRE : Impossible d'engager un employé sans importer son CV.", 'err');
      return;
    }
    if (!hireIdDataUrl) {
      showMsg("Pièce d'identité obligatoire avant embauche.", 'err');
      return;
    }
    if (hirePassword.trim().length < 4) {
      showMsg('Veuillez définir un mot de passe employé (min. 4 caractères).', 'err');
      return;
    }
    setBusy(true);
    try {
      const res = await api.adminHireEmployee({
        postId: hiringPost.id,
        fullName: hireFullName.trim(),
        phone: hirePhone.trim() || undefined,
        addressCommune: hireAddress.trim(),
        idDocumentDataUrl: hireIdDataUrl,
        cvFileDataUrl: hireCvDataUrl,
        cvFileName: hireCvFileName || 'CV_Employe.pdf',
        educationLevel: hireEducation.trim(),
        careerDocsDataUrl: hireCareerDataUrl || undefined,
        careerDocsName: hireCareerName || undefined,
        bankAccountNumber: hireBankAccount.trim() || undefined,
        password: hirePassword.trim(),
      });
      setIssuedCodeBanner({
        employeeName: res.dossier.fullName,
        postTitle: res.post.title,
        accessCode: res.generatedCodePlain,
      });
      setHiringPost(null);
      await loadOverview();
      void syncBossHierarchyRecordsOnline({
        posts: [res.post],
        dossiers: [res.dossier],
      });
      showMsg(`Employé ${res.dossier.fullName} engagé ! Code généré : ${res.generatedCodePlain}`);
    } catch (err) {
      showMsg(err instanceof Error ? err.message : "Échec de l'embauche.", 'err');
    } finally {
      setBusy(false);
    }
  };

  // -------------------------------------------------------------------------
  // ACCESS CODES REVOCATION & ROTATION
  // -------------------------------------------------------------------------
  const handleRevokeCode = async (code: PostAccessCodeRecord) => {
    setBusy(true);
    try {
      const res = await api.adminRevokeAccessCode(code.id, 'Révoqué par le Patron NAYOPRO');
      setAccessCodes(res.accessCodes);
      setPosts(res.posts);
      showMsg(`Code ${code.accessCode} bloqué / révoqué immédiatement.`);
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'Erreur révocation.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleRotateCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rotatingCodeItem) return;
    if (rotatePassword.trim().length < 4) {
      showMsg('Nouveau mot de passe requis (min. 4 caractères).', 'err');
      return;
    }
    setBusy(true);
    try {
      const res = await api.adminRotateAccessCode({
        postId: rotatingCodeItem.postId,
        dossierId: rotatingCodeItem.dossierId,
        password: rotatePassword.trim(),
      });
      setAccessCodes(res.accessCodes);
      setPosts(res.posts);
      setIssuedCodeBanner({
        employeeName: rotatingCodeItem.employeeName,
        postTitle: rotatingCodeItem.postTitle,
        accessCode: res.accessCode.accessCode,
      });
      setRotatingCodeItem(null);
      setRotatePassword('');
      showMsg(`Nouveau code généré : ${res.accessCode.accessCode} (ancien code désactivé).`);
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'Erreur rotation code.', 'err');
    } finally {
      setBusy(false);
    }
  };

  // -------------------------------------------------------------------------
  // TRACED EMPLOYEE PAYMENTS
  // -------------------------------------------------------------------------
  const openPayForDossier = (dossierId?: string) => {
    const firstActive = dossiers.find((d) => d.status === 'ACTIF') || dossiers[0];
    setPayDossierId(dossierId || firstActive?.id || '');
    const post = posts.find((p) => p.assignedDossierId === (dossierId || firstActive?.id));
    setPayAmountCdf(post?.salaryCdf ? String(post.salaryCdf) : '');
    setPayAmountUsd('');
    setPayDate(new Date().toISOString().slice(0, 10));
    setPayMotif('Salaire mensuel');
    setPayMode('Mobile Money');
    setPayRef('');
    setShowPayModal(true);
  };

  const handleCreatePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payDossierId) {
      showMsg('Sélectionnez un employé.', 'err');
      return;
    }
    setBusy(true);
    try {
      const res = await api.adminPayEmployee({
        dossierId: payDossierId,
        amountCdf: Math.max(0, Number(payAmountCdf) || 0),
        amountUsd: payAmountUsd ? Math.max(0, Number(payAmountUsd)) : undefined,
        paymentDate: payDate,
        motif: payMotif.trim() || 'Salaire mensuel',
        mode: payMode,
        proofOrReference: payRef.trim(),
      });
      setPayments(res.payments);
      void syncBossHierarchyRecordsOnline({ payments: res.payments });
      setShowPayModal(false);
      showMsg(`Paiement tracé enregistré (${formatSpaced(res.payment.amountCdf)} CDF · Réf ${res.payment.proofOrReference}).`);
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'Impossible de payer.', 'err');
    } finally {
      setBusy(false);
    }
  };

  // -------------------------------------------------------------------------
  // REPORTS DECISION
  // -------------------------------------------------------------------------
  const handleDecideReport = async (rep: HierarchyReportRecord, decision: 'VALIDE_PATRON' | 'REJETE_PATRON') => {
    setBusy(true);
    try {
      const res = await api.adminDecideHierarchyReport(rep.id, decision, reportFeedbackById[rep.id] || '');
      setReports(res.reports);
      void syncBossHierarchyRecordsOnline({ reports: res.reports });
      showMsg(`Rapport « ${rep.title} » -> ${decision}.`);
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'Erreur décision rapport.', 'err');
    } finally {
      setBusy(false);
    }
  };

  // -------------------------------------------------------------------------
  // DELEGATED AUTHORIZATIONS + IDENTITY VERIFICATION
  // -------------------------------------------------------------------------
  const handleToggleDelegatedAuth = async (key: keyof Pick<PatronDelegatedAuth, 'directeurAdjointCanValidateIds' | 'secretaireCanPrepareIdList' | 'delegueCanVerifyCityIds'>) => {
    const nextPatch = { [key]: !delegatedAuth[key] };
    setBusy(true);
    try {
      const res = await api.adminUpdateDelegatedAuth(nextPatch);
      setDelegatedAuth(res.delegatedAuth);
      void syncBossHierarchyRecordsOnline({ delegatedAuth: res.delegatedAuth });
      showMsg('Autorisations déléguées du Patron mises à jour.');
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'Erreur mise à jour autorisations.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleDecideIdentity = async (
    rec: IdentityVerificationRecord,
    decision: 'VALIDE' | 'REFUSE' | 'NOUVELLE_PHOTO_DEMANDEE'
  ) => {
    const reason = (idReasonById[rec.id] || '').trim();
    if (decision !== 'VALIDE' && !reason) {
      showMsg('Veuillez indiquer le motif du refus ou de nouvelle photo.', 'err');
      return;
    }
    setBusy(true);
    try {
      const res = await api.adminDecideIdentityVerification(rec.id, decision, reason || undefined);
      setIdentityVerifications(res.identityVerifications);
      void saveIdentityVerificationOnline(res.record);
      showMsg(`Identité de ${rec.fullName} -> ${decision}.`);
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'Erreur validation identité.', 'err');
    } finally {
      setBusy(false);
    }
  };

  const handleAckAlert = async (alertId: string) => {
    try {
      const res = await api.adminAckSecurityAlert(alertId);
      setSecurityAlerts(res.securityAlerts);
    } catch (err) {
      showMsg(err instanceof Error ? err.message : 'Erreur acquittement alerte.', 'err');
    }
  };

  const filteredIdentities = useMemo(() => {
    const q = idQuery.trim().toLowerCase();
    return identityVerifications.filter((r) => {
      if (idFilter === 'NON_AUTHENTIQUE' && r.authenticity?.verdict !== 'DOCUMENT_NON_AUTHENTIQUE') return false;
      if (idFilter !== 'ALL' && idFilter !== 'NON_AUTHENTIQUE' && r.status !== idFilter) return false;
      if (!q) return true;
      return (
        r.fullName.toLowerCase().includes(q) ||
        r.phone.toLowerCase().includes(q) ||
        (r.matricule || '').toLowerCase().includes(q) ||
        r.commune.toLowerCase().includes(q) ||
        r.province.toLowerCase().includes(q) ||
        ID_DOC_LABELS[r.idDocType].toLowerCase().includes(q)
      );
    });
  }, [identityVerifications, idFilter, idQuery]);

  // Unified Permanent Storage Audit (Old + New files & timestamps, Patron read-all)
  const unifiedStorageItems = useMemo(() => {
    const q = storageQuery.trim().toLowerCase();
    const list: Array<{
      id: string;
      source: 'DOSSIER EMPLOYÉ (CV/ID)' | 'IDENTITÉ MEMBRE / DIPLÔME' | 'PANNEAU PUB (MÉDIA)' | 'CV CANDIDAT' | 'MEMBRE / EXPERT';
      label: string;
      owner: string;
      fileName: string;
      url?: string;
      createdAt: string;
      badge?: string;
    }> = [];

    dossiers.forEach((d) => {
      list.push({
        id: `st-dos-cv-${d.id}`,
        source: 'DOSSIER EMPLOYÉ (CV/ID)',
        label: `CV : ${d.cvFileName} (${d.postTitle})`,
        owner: `${d.fullName} · ${d.cityOrCountry}`,
        fileName: d.cvFileName,
        url: d.cvFileDataUrl,
        createdAt: d.hiredAt,
        badge: d.status,
      });
      list.push({
        id: `st-dos-id-${d.id}`,
        source: 'DOSSIER EMPLOYÉ (CV/ID)',
        label: `Pièce Identité Employé (${d.postTitle})`,
        owner: d.fullName,
        fileName: `ID_${d.fullName.replace(/\s+/g, '_')}`,
        url: d.idDocumentDataUrl,
        createdAt: d.hiredAt,
        badge: d.educationLevel,
      });
    });

    identityVerifications.forEach((idv) => {
      list.push({
        id: `st-idv-${idv.id}`,
        source: 'IDENTITÉ MEMBRE / DIPLÔME',
        label: `${ID_DOC_LABELS[idv.idDocType]} (${idv.accountType})`,
        owner: `${idv.fullName} · ${idv.phone}`,
        fileName: idv.matricule || idv.id,
        url: idv.idDocPhotoUrl,
        createdAt: idv.submittedAt,
        badge: idv.diplomaAutoVerified ? `${idv.status} · DIPLÔME VÉRIFIÉ` : idv.status,
      });
    });

    ads.forEach((ad) => {
      list.push({
        id: `st-ad-${ad.id}`,
        source: 'PANNEAU PUB (MÉDIA)',
        label: ad.title,
        owner: ad.nomSociete || ad.providerName || 'NAYOPRO Pub',
        fileName: ad.videoUrl ? 'Vidéo Panneau' : 'Image Panneau',
        url: ad.videoUrl || ad.imageUrl || ad.photoDataUrl || ad.mediaUrl,
        createdAt: ad.createdAt,
        badge: ad.status,
      });
    });

    cvs.forEach((cv) => {
      list.push({
        id: `st-cv-${cv.id}`,
        source: 'CV CANDIDAT',
        label: `${cv.nom} · ${cv.metier}`,
        owner: `${cv.whatsapp} · ${cv.ville}`,
        fileName: cv.nom,
        url: cv.photoUrl,
        createdAt: cv.createdAt,
        badge: cv.experience,
      });
    });

    providers.forEach((p) => {
      if (p.avatarDataUrl || p.idDocumentDataUrl || p.verificationVideoDataUrl) {
        list.push({
          id: `st-prov-${p.id}`,
          source: 'MEMBRE / EXPERT',
          label: `${p.name} (${p.accountCategory || p.accountType})`,
          owner: `${p.whatsapp || p.phone} · ${p.commune}`,
          fileName: p.matricule || p.id,
          url: p.idDocumentDataUrl || p.avatarDataUrl || p.verificationVideoDataUrl,
          createdAt: p.createdAt,
          badge: p.subscriptionStatus,
        });
      }
    });

    users.forEach((u) => {
      if (u.idDocumentDataUrl || u.diplomaDocUrl) {
        list.push({
          id: `st-usr-${u.id}`,
          source: 'IDENTITÉ MEMBRE / DIPLÔME',
          label: `Pièce / Diplôme Compte (${u.role})`,
          owner: `${u.name} · ${u.phone}`,
          fileName: u.matricule || u.id,
          url: u.idDocumentDataUrl || u.diplomaDocUrl,
          createdAt: u.createdAt,
          badge: u.diplomaVerified ? 'DIPLÔME VÉRIFIÉ' : 'ARCHIVÉ',
        });
      }
    });

    const sorted = list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    if (!q) return sorted;
    return sorted.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.owner.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q) ||
        (item.badge || '').toLowerCase().includes(q)
    );
  }, [ads, cvs, dossiers, identityVerifications, providers, storageQuery, users]);

  return (
    <div className="space-y-5">
      {/* BANNIÈRE POUVOIR EXCLUSIF PATRON FONDATEUR */}
      <div className="rounded-3xl bg-gradient-to-r from-[#071A3E] via-[#0B2559] to-[#071A3E] text-white p-5 border-2 border-[#FFC107] shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#FFC107] text-[#071A3E] text-[10px] font-black uppercase">
              <ShieldCheck className="w-3.5 h-3.5" />
              {tx(
                lang,
                'PATRON NAYOPRO · PLEIN POUVOIR EXCLUSIF (NIVEAU 1)',
                'PATRON NAYOPRO · BOKONZI MOBIMBA',
                'PATRON NAYOPRO · EXCLUSIVE FULL POWER (LEVEL 1)',
                'PATRON NAYOPRO · MAMLAKA KAMILI',
                'PATRÃO NAYOPRO · PODER EXCLUSIVO TOTAL',
                'PATRÓN NAYOPRO · PODER EXCLUSIVO TOTAL'
              )}
            </span>
            <h2 className="font-display font-black text-lg sm:text-xl mt-2">
              {tx(
                lang,
                'Hiérarchie 9 Niveaux · Postes · Codes d’Accès · Vérification Identités & Stockage',
                'Bokambi Misala · Ba Codes · Vérification Identité',
                '9-Level Hierarchy · Posts · Access Codes · Identity Verification & Vault'
              )}
            </h2>
            <p className="text-xs text-slate-300 mt-0.5">
              Aucun employé ne peut modifier les paramètres, voir le code ou supprimer un document stocké. Conservation permanente 100%.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading || busy}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-black border border-white/20"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Actualiser</span>
          </button>
        </div>

        {/* KPI RAPIDES */}
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 mt-4">
          <div className="rounded-2xl bg-white/10 p-3 border border-white/10">
            <p className="text-[10px] uppercase text-slate-300 font-bold">Postes Prévus</p>
            <p className="text-lg font-black font-mono-num text-[#FFC107]">{posts.length}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3 border border-white/10">
            <p className="text-[10px] uppercase text-slate-300 font-bold">Employés Actifs</p>
            <p className="text-lg font-black font-mono-num text-[#00C2A8]">
              {dossiers.filter((d) => d.status === 'ACTIF').length}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3 border border-white/10">
            <p className="text-[10px] uppercase text-slate-300 font-bold">Identités en Attente</p>
            <p className="text-lg font-black font-mono-num text-amber-300">{pendingIdsCount}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3 border border-white/10">
            <p className="text-[10px] uppercase text-slate-300 font-bold">Rapports à Valider</p>
            <p className="text-lg font-black font-mono-num text-cyan-300">{pendingReportsCount}</p>
          </div>
          <div className="rounded-2xl bg-white/10 p-3 border border-white/10">
            <p className="text-[10px] uppercase text-slate-300 font-bold">Alertes Sécurité</p>
            <p className={`text-lg font-black font-mono-num ${unreadAlertsCount > 0 ? 'text-red-400' : 'text-emerald-300'}`}>
              {unreadAlertsCount}
            </p>
          </div>
        </div>
      </div>

      {notice && (
        <div
          className={`p-3.5 rounded-2xl border text-xs font-black flex items-center justify-between gap-2 ${
            notice.type === 'err'
              ? 'bg-red-50 border-red-300 text-red-900'
              : 'bg-emerald-50 border-emerald-300 text-emerald-900'
          }`}
        >
          <span className="flex items-center gap-2">
            {notice.type === 'err' ? (
              <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            )}
            <span>{notice.text}</span>
          </span>
          <button type="button" onClick={() => setNotice(null)} className="p-1 rounded-lg hover:bg-black/5">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {issuedCodeBanner && (
        <div className="p-4 rounded-2xl bg-amber-50 border-2 border-[#FFC107] text-[#071A3E] flex flex-wrap items-center justify-between gap-3 shadow-md">
          <div>
            <p className="text-[11px] font-black uppercase text-amber-800">Nouveau Code d'Accès Employé Prêt</p>
            <p className="text-sm font-black mt-0.5">
              {issuedCodeBanner.employeeName} · {issuedCodeBanner.postTitle}
            </p>
            <p className="text-xl font-black font-mono-num tracking-wider text-[#071A3E] mt-1">
              {issuedCodeBanner.accessCode}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(issuedCodeBanner.accessCode);
                showMsg(`Code ${issuedCodeBanner.accessCode} copié.`);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] text-xs font-black"
            >
              <Copy className="w-3.5 h-3.5" />
              <span>Copier le Code</span>
            </button>
            <button
              type="button"
              onClick={() => setIssuedCodeBanner(null)}
              className="p-2 rounded-xl bg-white border border-amber-300"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* BARRE DES 6 ONGLETS PATRON */}
      <div className="flex flex-wrap gap-2 bg-white p-2 rounded-2xl border border-slate-200 shadow-xs">
        {(
          [
            { id: 'POSTES', label: `Postes & Embauche (${posts.length})`, icon: <Building2 className="w-4 h-4" /> },
            { id: 'CODES_LOGS', label: `Codes & Activité (${accessCodes.filter((c) => c.status === 'ACTIF').length})`, icon: <KeyRound className="w-4 h-4" /> },
            { id: 'RAPPORTS', label: 'Chaîne Rapports', icon: <FileText className="w-4 h-4" />, badge: pendingReportsCount },
            { id: 'PAIEMENTS', label: `Paiements (${payments.length})`, icon: <CreditCard className="w-4 h-4" /> },
            { id: 'IDENTITES', label: 'VÉRIFICATION IDENTITÉ', icon: <FileCheck2 className="w-4 h-4" />, badge: pendingIdsCount },
            { id: 'STOCKAGE_ALERTES', label: 'Stockage & Alertes Boss', icon: <Lock className="w-4 h-4" />, badge: unreadAlertsCount },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSection(tab.id)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black transition-colors ${
              section === tab.id
                ? 'bg-[#071A3E] text-[#FFC107] shadow-sm'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {'badge' in tab && tab.badge ? (
              <span className="px-1.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-black">
                {tab.badge}
              </span>
            ) : null}
          </button>
        ))}
      </div>

      {/* =================================================================== */}
      {/* 1. POSTES & EMBAUCHE (9 NIVEAUX + CV OBLIGATOIRE)                   */}
      {/* =================================================================== */}
      {section === 'POSTES' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-[#FFC107]" />
                  <span>Postes Prévus &amp; Organigramme (9 Niveaux)</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Chaque poste possède son dossier complet avec CV obligatoire et un Code d’Accès personnel révocable.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreatePost((v) => !v)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-black shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>+ Ajouter un Poste</span>
              </button>
            </div>

            {showCreatePost && (
              <form
                onSubmit={handleCreatePost}
                className="p-4 rounded-2xl bg-slate-50 border-2 border-[#00C2A8] grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
              >
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Nom du Poste *</label>
                  <input
                    type="text"
                    required
                    value={newPostTitle}
                    onChange={(e) => setNewPostTitle(e.target.value)}
                    placeholder="Ex : Délégué Commercial Kisangani"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Rôle Hiérarchique *</label>
                  <select
                    value={newPostRole}
                    onChange={(e) => setNewPostRole(e.target.value as StaffRoleCode)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                  >
                    {ROLE_OPTIONS.map((r) => (
                      <option key={r.code} value={r.code}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Niveau Géographique *</label>
                  <select
                    value={newPostScope}
                    onChange={(e) => setNewPostScope(e.target.value as StaffPostScope)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                  >
                    <option value="VILLE">VILLE</option>
                    <option value="PROVINCIAL">PROVINCIAL</option>
                    <option value="NATIONAL">NATIONAL (RDC)</option>
                    <option value="INTERNATIONAL">INTERNATIONAL</option>
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ville / Pays *</label>
                  <input
                    type="text"
                    required
                    value={newPostCity}
                    onChange={(e) => setNewPostCity(e.target.value)}
                    placeholder="Kinshasa / Lubumbashi / Paris..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Salaire mensuel (CDF) *</label>
                  <input
                    type="number"
                    min={0}
                    value={newPostSalaryCdf}
                    onChange={(e) => setNewPostSalaryCdf(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono-num font-bold"
                  />
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Nombre de places</label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={newPostSlots}
                    onChange={(e) => setNewPostSlots(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono-num font-bold"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-bold text-slate-700 mb-1">Description / Missions</label>
                  <input
                    type="text"
                    value={newPostDesc}
                    onChange={(e) => setNewPostDesc(e.target.value)}
                    placeholder="Responsabilités et objectifs du poste..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2"
                  />
                </div>
                <div className="sm:col-span-3 flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowCreatePost(false)}
                    className="px-4 py-2 rounded-xl bg-slate-200 text-slate-700 font-bold"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-5 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] font-black"
                  >
                    Créer le Poste
                  </button>
                </div>
              </form>
            )}

            {editingPost && (
              <form
                onSubmit={handleSaveEditPost}
                className="p-4 rounded-2xl bg-amber-50 border-2 border-[#071A3E] grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs"
              >
                <div className="sm:col-span-4 flex items-center justify-between">
                  <strong className="text-[#071A3E]">Modifier le Poste : {editingPost.title}</strong>
                  <button type="button" onClick={() => setEditingPost(null)}>
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={editingPost.title}
                  onChange={(e) => setEditingPost({ ...editingPost, title: e.target.value })}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                />
                <input
                  type="text"
                  value={editingPost.cityOrCountry}
                  onChange={(e) => setEditingPost({ ...editingPost, cityOrCountry: e.target.value })}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                />
                <input
                  type="number"
                  min={0}
                  value={editingPost.salaryCdf}
                  onChange={(e) => setEditingPost({ ...editingPost, salaryCdf: Number(e.target.value) || 0 })}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono-num font-bold"
                />
                <select
                  value={editingPost.scope}
                  onChange={(e) => setEditingPost({ ...editingPost, scope: e.target.value as StaffPostScope })}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                >
                  <option value="VILLE">VILLE</option>
                  <option value="PROVINCIAL">PROVINCIAL</option>
                  <option value="NATIONAL">NATIONAL</option>
                  <option value="INTERNATIONAL">INTERNATIONAL</option>
                </select>
                <input
                  type="text"
                  value={editingPost.description}
                  onChange={(e) => setEditingPost({ ...editingPost, description: e.target.value })}
                  placeholder="Description"
                  className="sm:col-span-3 rounded-xl border border-slate-300 bg-white px-3 py-2"
                />
                <input
                  type="number"
                  min={1}
                  value={editingPost.slotsCount}
                  onChange={(e) => setEditingPost({ ...editingPost, slotsCount: Math.max(1, Number(e.target.value) || 1) })}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono-num font-bold"
                />
                <div className="sm:col-span-4 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingPost(null)}
                    className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 font-bold"
                  >
                    Annuler
                  </button>
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-1.5 rounded-lg bg-[#071A3E] text-[#FFC107] font-black"
                  >
                    Enregistrer Modification
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {posts.map((post) => {
                const dossier = dossiers.find((d) => d.id === post.assignedDossierId);
                return (
                  <div
                    key={post.id}
                    className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                      post.status === 'OCCUPE'
                        ? 'bg-emerald-50/70 border-emerald-300'
                        : post.status === 'DESACTIVE'
                          ? 'bg-slate-100 border-slate-300 opacity-75'
                          : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5 flex-wrap">
                        <span className="px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] text-[10px] font-black">
                          Niv. {post.hierarchyLevel} · {post.scope}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                            post.status === 'OCCUPE'
                              ? 'bg-emerald-600 text-white'
                              : post.status === 'DESACTIVE'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {post.status === 'OCCUPE' ? 'OCCUPÉ' : post.status === 'DESACTIVE' ? 'DÉSACTIVÉ' : 'POSTE VIDE'}
                        </span>
                      </div>

                      <h4 className="font-display font-black text-sm text-[#071A3E] mt-2">{post.title}</h4>
                      <p className="text-[11px] font-bold text-slate-600">
                        {post.cityOrCountry} · {post.slotsCount} place(s) ·{' '}
                        <span className="font-mono-num text-[#071A3E]">{formatSpaced(post.salaryCdf)} CDF/mois</span>
                      </p>
                      {post.description && <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{post.description}</p>}

                      {post.assignedEmployeeName && (
                        <div className="mt-2 p-2.5 rounded-xl bg-white border border-emerald-200 text-xs space-y-1">
                          <p className="font-black text-emerald-900">
                            Titulaire : {post.assignedEmployeeName}
                          </p>
                          {post.currentAccessCode && (
                            <p className="font-mono-num font-black text-[#071A3E]">
                              Code : <span className="bg-amber-100 px-1.5 py-0.5 rounded">{post.currentAccessCode}</span>
                            </p>
                          )}
                          {dossier && (
                            <div className="flex flex-wrap gap-2 text-[11px] pt-0.5">
                              <span className="text-slate-600">CV : {dossier.cvFileName}</span>
                              <button
                                type="button"
                                onClick={() =>
                                  setPreviewDocModal({
                                    title: `Dossier · ${dossier.fullName}`,
                                    subtitle: `${dossier.postTitle} · ${dossier.educationLevel}`,
                                    imageUrl: dossier.idDocumentDataUrl,
                                  })
                                }
                                className="text-[#00C2A8] font-black underline"
                              >
                                Voir Pièce ID
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2 pt-2 border-t border-slate-200">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => openHireModal(post)}
                          className="flex-1 py-2 px-3 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] font-black text-xs inline-flex items-center justify-center gap-1.5"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>{post.status === 'OCCUPE' ? 'Remplacer / Engager' : 'Engager (Dossier + CV)'}</span>
                        </button>
                        {post.assignedDossierId && (
                          <button
                            type="button"
                            onClick={() => openPayForDossier(post.assignedDossierId)}
                            className="py-2 px-3 rounded-xl bg-emerald-600 text-white font-black text-xs inline-flex items-center gap-1"
                          >
                            <DollarSign className="w-3.5 h-3.5" />
                            <span>Payer</span>
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1">
                        <button
                          type="button"
                          onClick={() => setEditingPost(post)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-[#071A3E]"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>Modifier</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleTogglePostStatus(post)}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${
                            post.status === 'DESACTIVE' ? 'bg-emerald-600 text-white' : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {post.status === 'DESACTIVE' ? 'Activer' : 'Désactiver'}
                        </button>
                        {confirmDeletePostId === post.id ? (
                          <div className="flex items-center gap-1 ml-auto">
                            <button
                              type="button"
                              onClick={() => void handleDeletePost(post)}
                              className="px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-black"
                            >
                              Confirmer
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePostId(null)}
                              className="px-2 py-1 rounded-lg bg-slate-200 text-slate-700 text-[11px] font-bold"
                            >
                              Non
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeletePostId(post.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold ml-auto"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>Supprimer</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* SYSTÈMES AUTONOMES EXISTANTS CONSERVÉS */}
          <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 shadow-xs space-y-3">
            <h3 className="font-display font-black text-sm text-[#071A3E] flex items-center gap-2">
              <Bot className="w-4 h-4 text-[#00C2A8]" />
              <span>Systèmes Autonomes Intégrés H24 (Toujours Actifs)</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-2xl bg-teal-50 border border-teal-200">
                <p className="font-black text-teal-950 flex items-center gap-1.5">
                  <Headphones className="w-4 h-4 text-teal-600" />
                  <span>Chatbot Assistance H24</span>
                </p>
                <p className="text-[11px] text-slate-700 mt-1">Accompagne les clients et transmet les escalades.</p>
              </div>
              <div className="p-3 rounded-2xl bg-red-50 border border-red-200">
                <p className="font-black text-red-950 flex items-center gap-1.5">
                  <ShieldAlert className="w-4 h-4 text-red-600" />
                  <span>Anti-Fraude &amp; Anti-IA Automatique</span>
                </p>
                <p className="text-[11px] text-slate-700 mt-1">Analyse chaque pièce d'identité, diplôme et capture.</p>
              </div>
              <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200">
                <p className="font-black text-amber-950 flex items-center gap-1.5">
                  <TrendingUp className="w-4 h-4 text-amber-600" />
                  <span>Consolidation &amp; Bilans Temps Réel</span>
                </p>
                <p className="text-[11px] text-slate-700 mt-1">Remontée hiérarchique 9 niveaux vers le Patron.</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* 2. CODES D'ACCÈS & JOURNAL D'ACTIVITÉ EMPLOYÉS                      */}
      {/* =================================================================== */}
      {section === 'CODES_LOGS' && (
        <div className="space-y-4">
          <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-xs">
            <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
              <KeyRound className="w-5 h-5 text-[#FFC107]" />
              <span>Codes d'Accès par Poste (Révocation &amp; Rotation Instantanée)</span>
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                    <th className="py-2 pr-3">Code d'Accès</th>
                    <th className="py-2 pr-3">Employé</th>
                    <th className="py-2 pr-3">Poste &amp; Ville</th>
                    <th className="py-2 pr-3">Statut</th>
                    <th className="py-2 pr-3">Dernière Connexion</th>
                    <th className="py-2 text-right">Contrôle Patron</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {accessCodes.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-slate-500">
                        Aucun code émis pour le moment. Engagez un employé sur un poste dans l'onglet « Postes &amp; Embauche ».
                      </td>
                    </tr>
                  )}
                  {accessCodes.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-mono-num font-black text-[#071A3E]">{c.accessCode}</td>
                      <td className="py-2.5 pr-3 font-bold">{c.employeeName}</td>
                      <td className="py-2.5 pr-3 text-slate-600">
                        {c.postTitle} · {c.cityOrCountry}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-black ${
                            c.status === 'ACTIF'
                              ? 'bg-emerald-100 text-emerald-800'
                              : c.status === 'REVOQUE'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-slate-200 text-slate-700'
                          }`}
                        >
                          {c.status}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 text-slate-500">{formatDateTimeFr(c.lastLoginAt || c.createdAt)}</td>
                      <td className="py-2.5 text-right space-x-1.5 whitespace-nowrap">
                        {c.status === 'ACTIF' && (
                          <button
                            type="button"
                            onClick={() => void handleRevokeCode(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-600 text-white font-black text-[11px]"
                          >
                            <Ban className="w-3 h-3" />
                            <span>BLOQUER / RÉVOQUER</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setRotatingCodeItem(c);
                            setRotatePassword('');
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#071A3E] text-[#FFC107] font-black text-[11px]"
                        >
                          <RefreshCw className="w-3 h-3" />
                          <span>GÉNÉRER NOUVEAU CODE</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* LOGS ACTIVITÉ EMPLOYÉS */}
          <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-xs">
            <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
              <Clock className="w-5 h-5 text-[#00C2A8]" />
              <span>Journal d'Activité Employés ({activityLogs.length})</span>
            </h3>
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 text-xs">
              {activityLogs.length === 0 && (
                <p className="py-4 text-center text-slate-500">Aucune activité employé enregistrée pour le moment.</p>
              )}
              {activityLogs.map((log) => (
                <div key={log.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-black mr-2 ${
                        log.actionType === 'TENTATIVE_BLOQUEE'
                          ? 'bg-red-600 text-white'
                          : log.actionType === 'CONNEXION'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-200 text-slate-800'
                      }`}
                    >
                      {log.actionType}
                    </span>
                    <strong className="text-[#071A3E]">{log.employeeName}</strong> ({log.accessCode} · {log.cityOrCountry}) —{' '}
                    <span className="text-slate-700">{log.detail}</span>
                  </div>
                  <span className="text-[11px] font-mono-num text-slate-500">{formatDateTimeFr(log.createdAt)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* 3. CHAÎNE DES RAPPORTS QUOTIDIENS                                   */}
      {/* =================================================================== */}
      {section === 'RAPPORTS' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
          <div>
            <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
              <FileText className="w-5 h-5 text-[#FFC107]" />
              <span>Rapports Hiérarchiques &amp; Rapport Consolidé Secrétaire ({reports.length})</span>
            </h3>
            <p className="text-xs text-slate-500">
              Chaîne : Agent / Réception / Marketing → Délégué → Dir. Provincial → Dir. Nat/Intl → DGA → Secrétaire Générale (1 synthèse) → Validation Patron.
            </p>
          </div>

          {reports.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">Aucun rapport soumis pour le moment.</p>
          ) : (
            <div className="space-y-3">
              {reports.map((rep) => (
                <div key={rep.id} className="p-4 rounded-2xl border border-slate-200 bg-slate-50/70 space-y-2.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] text-[10px] font-black">
                        Niv. {rep.authorLevel} · {rep.authorRoleCode}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-black ${
                          rep.status === 'VALIDE_PATRON'
                            ? 'bg-emerald-600 text-white'
                            : rep.status === 'REJETE_PATRON'
                              ? 'bg-red-600 text-white'
                              : rep.status === 'CONSOLIDE_SECRETAIRE'
                                ? 'bg-amber-500 text-[#071A3E]'
                                : 'bg-blue-100 text-blue-900'
                        }`}
                      >
                        {rep.status}
                      </span>
                      <span className="text-[11px] text-slate-500">{formatDateTimeFr(rep.createdAt)}</span>
                    </div>
                    <span className="font-bold text-slate-600">
                      Par {rep.authorName} ({rep.cityOrCountry}) → Dest : {rep.targetRoleCode}
                    </span>
                  </div>

                  <h4 className="font-display font-black text-sm text-[#071A3E]">{rep.title}</h4>
                  <p className="text-slate-700 whitespace-pre-line">{rep.summary}</p>

                  {rep.metrics && (
                    <div className="flex flex-wrap gap-2 text-[11px] font-bold">
                      {rep.metrics.clientsCount !== undefined && (
                        <span className="px-2 py-1 rounded bg-white border border-slate-200">
                          Clients : {rep.metrics.clientsCount}
                        </span>
                      )}
                      {rep.metrics.subscriptionsSold !== undefined && (
                        <span className="px-2 py-1 rounded bg-white border border-slate-200">
                          Abonnements : {rep.metrics.subscriptionsSold}
                        </span>
                      )}
                      {rep.metrics.cashInCdf !== undefined && (
                        <span className="px-2 py-1 rounded bg-emerald-50 border border-emerald-200 text-emerald-900 font-mono-num">
                          Entrées : {formatSpaced(rep.metrics.cashInCdf)} CDF
                        </span>
                      )}
                      {rep.metrics.cashOutCdf !== undefined && (
                        <span className="px-2 py-1 rounded bg-red-50 border border-red-200 text-red-900 font-mono-num">
                          Sorties : {formatSpaced(rep.metrics.cashOutCdf)} CDF
                        </span>
                      )}
                    </div>
                  )}

                  {rep.photoProofDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        setPreviewDocModal({
                          title: `Preuve · ${rep.title}`,
                          subtitle: rep.authorName,
                          imageUrl: rep.photoProofDataUrl!,
                        })
                      }
                      className="inline-flex items-center gap-1 text-[#00C2A8] font-black underline"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Voir Photo / Justificatif joint</span>
                    </button>
                  )}

                  {rep.patronFeedback && (
                    <p className="p-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 font-bold">
                      Note Patron : {rep.patronFeedback}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                    <input
                      type="text"
                      value={reportFeedbackById[rep.id] || ''}
                      onChange={(e) => setReportFeedbackById((p) => ({ ...p, [rep.id]: e.target.value }))}
                      placeholder="Commentaire Patron (optionnel)..."
                      className="flex-1 min-w-[200px] rounded-xl border border-slate-300 bg-white px-3 py-1.5"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDecideReport(rep, 'VALIDE_PATRON')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-black"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>VALIDER RAPPORT</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleDecideReport(rep, 'REJETE_PATRON')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-600 text-white font-black"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>REJETER</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* 4. PAIEMENTS EMPLOYÉS TRACÉS                                       */}
      {/* =================================================================== */}
      {section === 'PAIEMENTS' && (
        <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-emerald-600" />
                <span>Paiements Employés (Traçabilité Patron Exclusive)</span>
              </h3>
              <p className="text-xs text-slate-500">
                Total versé :{' '}
                <strong className="text-[#071A3E] font-mono-num">
                  {formatSpaced(payments.reduce((acc, p) => acc + (p.amountCdf || 0), 0))} CDF
                </strong>
                . Chaque employé ne voit que ses propres paiements reçus en lecture seule.
              </p>
            </div>
            <button
              type="button"
              onClick={() => openPayForDossier()}
              disabled={dossiers.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-black disabled:opacity-50"
            >
              <DollarSign className="w-4 h-4" />
              <span>Payer un Employé</span>
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Employé &amp; Poste</th>
                  <th className="py-2 pr-3">Montant</th>
                  <th className="py-2 pr-3">Mode</th>
                  <th className="py-2 pr-3">Motif</th>
                  <th className="py-2">Référence / Preuve</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-6 text-center text-slate-500">
                      Aucun paiement employé enregistré.
                    </td>
                  </tr>
                )}
                {payments.map((pay) => (
                  <tr key={pay.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-mono-num">{pay.paymentDate}</td>
                    <td className="py-2.5 pr-3 font-bold">
                      {pay.employeeName} <span className="text-slate-500 font-normal">({pay.postTitle})</span>
                    </td>
                    <td className="py-2.5 pr-3 font-mono-num font-black text-emerald-700">
                      {formatSpaced(pay.amountCdf)} CDF {pay.amountUsd ? `/ ${pay.amountUsd} $` : ''}
                    </td>
                    <td className="py-2.5 pr-3">{pay.mode}</td>
                    <td className="py-2.5 pr-3">{pay.motif}</td>
                    <td className="py-2.5 font-mono-num text-[#071A3E]">{pay.proofOrReference}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* 5. VÉRIFICATION IDENTITÉ + 3 CHECKBOXES DÉLÉGATION PATRON           */}
      {/* =================================================================== */}
      {section === 'IDENTITES' && (
        <div className="space-y-4">
          {/* 3 AUTORISATIONS DÉLÉGUÉES PAR LE PATRON */}
          <div className="bg-white rounded-3xl border-2 border-[#071A3E] p-4 sm:p-5 space-y-3 shadow-xs">
            <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-[#00C2A8]" />
              <span>Autorisations Déléguées de Vérification d'Identité (Contrôle Patron)</span>
            </h3>
            <p className="text-xs text-slate-600">
              Cochez uniquement les rôles que vous autorisez à intervenir. Sécurité active : personne ne peut s'auto-valider ni supprimer un document stocké.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
              <label className="flex items-start gap-2.5 p-3 rounded-2xl border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={delegatedAuth.directeurAdjointCanValidateIds}
                  onChange={() => void handleToggleDelegatedAuth('directeurAdjointCanValidateIds')}
                  className="mt-0.5 w-4 h-4 accent-[#071A3E]"
                />
                <span>
                  <strong className="block text-[#071A3E]">Directeur Adjoint (Niv. 2)</strong>
                  Peut valider ou refuser les pièces d'identité.
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-2xl border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={delegatedAuth.secretaireCanPrepareIdList}
                  onChange={() => void handleToggleDelegatedAuth('secretaireCanPrepareIdList')}
                  className="mt-0.5 w-4 h-4 accent-[#071A3E]"
                />
                <span>
                  <strong className="block text-[#071A3E]">Secrétaire Générale (Niv. 3)</strong>
                  Peut vérifier et préparer la liste des identités.
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-3 rounded-2xl border border-slate-200 bg-slate-50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={delegatedAuth.delegueCanVerifyCityIds}
                  onChange={() => void handleToggleDelegatedAuth('delegueCanVerifyCityIds')}
                  className="mt-0.5 w-4 h-4 accent-[#071A3E]"
                />
                <span>
                  <strong className="block text-[#071A3E]">Délégué Commercial (Niv. 7)</strong>
                  Peut vérifier les identités de SA ville uniquement.
                </span>
              </label>
            </div>
          </div>

          {/* FILE D'ATTENTE DES IDENTITÉS */}
          <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                <FileCheck2 className="w-5 h-5 text-[#FFC107]" />
                <span>Dossiers Pièces d'Identité &amp; Diplômes ({filteredIdentities.length})</span>
              </h3>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={idQuery}
                  onChange={(e) => setIdQuery(e.target.value)}
                  placeholder="Nom, téléphone, matricule, ville..."
                  className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: 'ALL', label: 'TOUS' },
                  { id: 'EN_ATTENTE', label: 'EN ATTENTE' },
                  { id: 'VALIDE', label: 'VALIDÉS' },
                  { id: 'NOUVELLE_PHOTO_DEMANDEE', label: 'NOUVELLE PHOTO' },
                  { id: 'REFUSE', label: 'REFUSÉS' },
                  { id: 'NON_AUTHENTIQUE', label: 'ALERTE ANTI-IA' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setIdFilter(f.id)}
                  className={`px-3 py-1.5 rounded-xl text-[11px] font-black ${
                    idFilter === f.id ? 'bg-[#071A3E] text-[#FFC107]' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {filteredIdentities.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">Aucun dossier d'identité dans ce filtre.</p>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {filteredIdentities.map((rec) => (
                  <div
                    key={rec.id}
                    className={`p-4 rounded-2xl border space-y-3 text-xs ${
                      rec.status === 'VALIDE'
                        ? 'bg-emerald-50/50 border-emerald-300'
                        : rec.status === 'REFUSE'
                          ? 'bg-red-50/50 border-red-300'
                          : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-[#071A3E] text-white text-[10px] font-black">
                            {rec.accountType}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-black">
                            {ID_DOC_LABELS[rec.idDocType]}
                          </span>
                          {rec.diplomaAutoVerified && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-blue-600 text-white text-[10px] font-black">
                              <Award className="w-3 h-3" />
                              ✓ DIPLÔME VÉRIFIÉ
                            </span>
                          )}
                        </div>
                        <h4 className="font-display font-black text-sm text-[#071A3E] mt-1.5">{rec.fullName}</h4>
                        <p className="text-slate-600 font-bold">
                          {rec.phone} · {rec.commune}, {rec.province}
                          {rec.addressExact ? ` (${rec.addressExact})` : ''}
                        </p>
                        {rec.matricule && (
                          <p className="font-mono-num text-[11px] text-slate-500">Matricule : {rec.matricule}</p>
                        )}
                      </div>

                      <div className="text-right space-y-1">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[10px] font-black ${
                            rec.status === 'VALIDE'
                              ? 'bg-emerald-600 text-white'
                              : rec.status === 'REFUSE'
                                ? 'bg-red-600 text-white'
                                : rec.status === 'NOUVELLE_PHOTO_DEMANDEE'
                                  ? 'bg-amber-500 text-[#071A3E]'
                                  : 'bg-slate-200 text-slate-800'
                          }`}
                        >
                          {rec.status}
                        </span>
                        <p className="text-[10px] text-slate-500">Entré le {formatDateTimeFr(rec.submittedAt)}</p>
                      </div>
                    </div>

                    {/* VERDICT ANTI-IA */}
                    {rec.authenticity && (
                      <div
                        className={`p-2 rounded-xl border text-[11px] font-bold ${
                          rec.authenticity.verdict === 'DOCUMENT_AUTHENTIQUE'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                            : rec.authenticity.verdict === 'DOCUMENT_NON_AUTHENTIQUE'
                              ? 'bg-red-100 border-red-300 text-red-900'
                              : 'bg-amber-50 border-amber-200 text-amber-900'
                        }`}
                      >
                        Anti-IA ({rec.authenticity.confidence}%) : {rec.authenticity.message}
                      </div>
                    )}

                    {/* PREVIEW MINIATURE + ZOOM */}
                    <div className="flex items-center gap-3">
                      {rec.idDocPhotoUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDocModal({
                              title: `${rec.fullName} · ${ID_DOC_LABELS[rec.idDocType]}`,
                              subtitle: `${rec.commune}, ${rec.province}`,
                              imageUrl: rec.idDocPhotoUrl,
                              diplomaUrl: rec.diplomaDocUrl,
                            })
                          }
                          className="group relative rounded-xl overflow-hidden border border-slate-300 bg-white w-28 h-20 shrink-0"
                        >
                          <img src={rec.idDocPhotoUrl} alt={rec.fullName} className="w-full h-full object-cover" />
                          <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white text-[10px] font-black transition-opacity">
                            <Eye className="w-4 h-4 mr-1" /> Zoom
                          </span>
                        </button>
                      )}
                      {rec.diplomaDocUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewDocModal({
                              title: `Diplôme Expert · ${rec.fullName}`,
                              subtitle: rec.diplomaAutoVerified ? 'Badge [✓ VÉRIFIÉ] Actif' : undefined,
                              imageUrl: rec.diplomaDocUrl!,
                            })
                          }
                          className="px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 font-black inline-flex items-center gap-1.5"
                        >
                          <FileBadge className="w-4 h-4 text-blue-600" />
                          <span>Voir Diplôme</span>
                        </button>
                      )}
                    </div>

                    {rec.validatedByName && (
                      <p className="text-[11px] text-slate-600 bg-white p-2 rounded-xl border border-slate-200">
                        Historique : <strong>{rec.validatedByName}</strong> ({rec.validatedByRole}) le{' '}
                        {formatDateTimeFr(rec.validatedAt)}
                        {rec.rejectionReason ? ` · Motif : ${rec.rejectionReason}` : ''}
                      </p>
                    )}

                    <div className="space-y-2 pt-2 border-t border-slate-200">
                      <input
                        type="text"
                        value={idReasonById[rec.id] || ''}
                        onChange={(e) => setIdReasonById((p) => ({ ...p, [rec.id]: e.target.value }))}
                        placeholder="Motif si Refus ou Demande de nouvelle photo..."
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-1.5"
                      />
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDecideIdentity(rec, 'VALIDE')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-black"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>VALIDER</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDecideIdentity(rec, 'NOUVELLE_PHOTO_DEMANDEE')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500 text-[#071A3E] font-black"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>DEMANDER NOUVELLE PHOTO</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDecideIdentity(rec, 'REFUSE')}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-red-600 text-white font-black"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>REFUSER</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* 6. STOCKAGE COMPLET PERMANENT + ALERTES SÉCURITÉ BOSS               */}
      {/* =================================================================== */}
      {section === 'STOCKAGE_ALERTES' && (
        <div className="space-y-4">
          {/* ALERTES TENTATIVE VUE BOSS */}
          <div className="bg-white rounded-3xl border border-red-200 p-4 sm:p-5 space-y-3 shadow-xs">
            <h3 className="font-display font-black text-base text-red-900 flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-red-600" />
              <span>Alertes Sécurité · Tentatives "VUE BOSS" ({securityAlerts.length})</span>
            </h3>
            {securityAlerts.length === 0 ? (
              <p className="text-xs text-slate-500">Aucune tentative d'accès non autorisée détectée.</p>
            ) : (
              <div className="space-y-2">
                {securityAlerts.map((al) => (
                  <div
                    key={al.id}
                    className={`p-3 rounded-2xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
                      al.acknowledged ? 'bg-slate-50 border-slate-200 opacity-70' : 'bg-red-50 border-red-300'
                    }`}
                  >
                    <div>
                      <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-black mr-2">
                        {al.severity}
                      </span>
                      <strong>{al.actorName}</strong> ({al.actorRoleCode} · {al.accessCode || 'N/A'}) a tenté :{' '}
                      <span className="font-bold text-red-900">{al.attemptedAction}</span>
                      <span className="text-slate-500 ml-2">({formatDateTimeFr(al.createdAt)})</span>
                    </div>
                    {!al.acknowledged && (
                      <button
                        type="button"
                        onClick={() => void handleAckAlert(al.id)}
                        className="px-3 py-1 rounded-xl bg-[#071A3E] text-white font-black text-[11px]"
                      >
                        Marquer comme lue
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* AUDIT STOCKAGE COMPLET PATRON (ANCIEN + NOUVEAU AVEC DATE ET HEURE) */}
          <div className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                  <Lock className="w-5 h-5 text-[#FFC107]" />
                  <span>Tout le Stockage Permanent Patron ({unifiedStorageItems.length} fichiers &amp; pièces)</span>
                </h3>
                <p className="text-xs text-slate-500">
                  Tous les anciens et nouveaux documents, CV, pièces d'identité, diplômes et médias panneaux conservés avec date &amp; heure d'entrée.
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  value={storageQuery}
                  onChange={(e) => setStorageQuery(e.target.value)}
                  placeholder="Rechercher fichier, nom, téléphone..."
                  className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
              <table className="w-full text-xs text-left">
                <thead className="sticky top-0 bg-white">
                  <tr className="border-b border-slate-200 text-slate-500 uppercase text-[10px]">
                    <th className="py-2 pr-3">Date &amp; Heure d'entrée</th>
                    <th className="py-2 pr-3">Catégorie</th>
                    <th className="py-2 pr-3">Document / Média</th>
                    <th className="py-2 pr-3">Propriétaire</th>
                    <th className="py-2 pr-3">Statut</th>
                    <th className="py-2 text-right">Consulter</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {unifiedStorageItems.map((item) => (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-mono-num whitespace-nowrap text-slate-600">
                        {formatDateTimeFr(item.createdAt)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[10px] font-black">
                          {item.source}
                        </span>
                      </td>
                      <td className="py-2.5 pr-3 font-bold text-[#071A3E]">{item.label}</td>
                      <td className="py-2.5 pr-3 text-slate-600">{item.owner}</td>
                      <td className="py-2.5 pr-3">
                        {item.badge && (
                          <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-black">
                            {item.badge}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap">
                        {item.url ? (
                          item.url.startsWith('data:image/') || /\.(png|jpe?g|webp|gif)(\?|$)/i.test(item.url) ? (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDocModal({
                                  title: item.label,
                                  subtitle: `${item.owner} · Entré le ${formatDateTimeFr(item.createdAt)}`,
                                  imageUrl: item.url!,
                                })
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#071A3E] text-[#FFC107] font-black text-[11px]"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Ouvrir</span>
                            </button>
                          ) : (
                            <a
                              href={item.url}
                              download={item.fileName || 'document_nayopro'}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#00C2A8] text-[#071A3E] font-black text-[11px]"
                            >
                              <Download className="w-3 h-3" />
                              <span>Télécharger</span>
                            </a>
                          )
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL EMBAUCHE PRÉ-POSTE (CV OBLIGATOIRE)                           */}
      {/* =================================================================== */}
      {hiringPost && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form
            onSubmit={handleSubmitHire}
            className="bg-white rounded-3xl max-w-xl w-full p-5 sm:p-6 space-y-3.5 shadow-2xl border-2 border-[#071A3E] my-auto max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[92vh] overflow-y-auto overscroll-contain text-xs"
          >
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-3">
              <div>
                <p className="text-[10px] font-black uppercase text-[#00C2A8]">
                  Dossier d'Embauche Obligatoire · Niveau {hiringPost.hierarchyLevel}
                </p>
                <h3 className="font-display font-black text-base text-[#071A3E]">
                  Engager sur : {hiringPost.title} ({hiringPost.cityOrCountry})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setHiringPost(null)}
                className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Nom Complet *</label>
                <input
                  type="text"
                  required
                  value={hireFullName}
                  onChange={(e) => setHireFullName(e.target.value)}
                  placeholder="Nom et Prénom complets"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Téléphone (optionnel)</label>
                <input
                  type="text"
                  value={hirePhone}
                  onChange={(e) => setHirePhone(e.target.value)}
                  placeholder="+243 ..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-bold text-slate-700 mb-1">Adresse complète / Commune *</label>
                <input
                  type="text"
                  required
                  value={hireAddress}
                  onChange={(e) => setHireAddress(e.target.value)}
                  placeholder="Av / N° / Quartier / Commune / Ville"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Niveau d'études *</label>
                <input
                  type="text"
                  required
                  value={hireEducation}
                  onChange={(e) => setHireEducation(e.target.value)}
                  placeholder="Ex : Licence en Gestion / D6"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Compte bancaire (optionnel)</label>
                <input
                  type="text"
                  value={hireBankAccount}
                  onChange={(e) => setHireBankAccount(e.target.value)}
                  placeholder="N° compte bancaire ou IBAN"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="p-3 rounded-2xl border-2 border-dashed border-red-300 bg-red-50/50 space-y-1.5">
                <label className="block font-black text-red-900">
                  CV OBLIGATOIRE (PDF / Image) *
                </label>
                <input
                  type="file"
                  accept=".pdf,image/*"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const dataUrl = await readFileAsDataUrl(f);
                      setHireCvDataUrl(dataUrl);
                      setHireCvFileName(f.name);
                    } catch (err) {
                      showMsg(err instanceof Error ? err.message : 'Erreur lecture CV.', 'err');
                    }
                  }}
                  className="w-full text-[11px]"
                />
                {hireCvFileName ? (
                  <p className="text-[11px] font-black text-emerald-700">✓ CV joint : {hireCvFileName}</p>
                ) : (
                  <p className="text-[10px] font-bold text-red-700">Bloque l'embauche si absent.</p>
                )}
              </div>

              <div className="p-3 rounded-2xl border border-slate-300 bg-slate-50 space-y-1.5">
                <label className="block font-black text-[#071A3E]">
                  Photo Pièce d'Identité *
                </label>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const dataUrl = await readFileAsDataUrl(f);
                      setHireIdDataUrl(dataUrl);
                    } catch (err) {
                      showMsg(err instanceof Error ? err.message : 'Erreur lecture pièce.', 'err');
                    }
                  }}
                  className="w-full text-[11px]"
                />
                {hireIdDataUrl && <p className="text-[11px] font-black text-emerald-700">✓ Pièce d'identité prête</p>}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="p-3 rounded-2xl border border-slate-200 bg-slate-50 space-y-1">
                <label className="block font-bold text-slate-700">Documents carrière / études (optionnel)</label>
                <input
                  type="file"
                  accept=".pdf,image/*"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const dataUrl = await readFileAsDataUrl(f);
                      setHireCareerDataUrl(dataUrl);
                      setHireCareerName(f.name);
                    } catch {}
                  }}
                  className="w-full text-[11px]"
                />
                {hireCareerName && <p className="text-[10px] font-bold text-emerald-700">✓ {hireCareerName}</p>}
              </div>
              <div>
                <label className="block font-bold text-[#071A3E] mb-1">Mot de passe de connexion employé *</label>
                <input
                  type="password"
                  required
                  minLength={4}
                  value={hirePassword}
                  onChange={(e) => setHirePassword(e.target.value)}
                  placeholder="Min. 4 caractères"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Un Code d'Accès unique lié à ce poste sera généré automatiquement.
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
              <button
                type="button"
                onClick={() => setHiringPost(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 font-bold"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] font-black inline-flex items-center gap-1.5"
              >
                <Upload className="w-4 h-4" />
                <span>Engager &amp; Générer le Code</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL ROTATION CODE (001 -> 002)                                    */}
      {/* =================================================================== */}
      {rotatingCodeItem && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form
            onSubmit={handleRotateCode}
            className="bg-white rounded-3xl max-w-md w-full p-5 space-y-3 shadow-2xl border-2 border-[#071A3E] my-auto text-xs"
          >
            <h3 className="font-display font-black text-base text-[#071A3E]">
              Générer Nouveau Code ({rotatingCodeItem.postTitle})
            </h3>
            <p className="text-slate-600">
              L'ancien code <strong className="font-mono-num">{rotatingCodeItem.accessCode}</strong> sera immédiatement remplacé pour{' '}
              <strong>{rotatingCodeItem.employeeName}</strong>.
            </p>
            <div>
              <label className="block font-bold text-slate-700 mb-1">Mot de passe pour le nouveau code *</label>
              <input
                type="password"
                required
                minLength={4}
                value={rotatePassword}
                onChange={(e) => setRotatePassword(e.target.value)}
                placeholder="Min. 4 caractères"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRotatingCodeItem(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 font-bold"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-4 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] font-black"
              >
                Valider Nouveau Code
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL PAIEMENT EMPLOYÉ TRACÉ                                        */}
      {/* =================================================================== */}
      {showPayModal && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form
            onSubmit={handleCreatePayment}
            className="bg-white rounded-3xl max-w-md w-full p-5 space-y-3 shadow-2xl border-2 border-emerald-600 my-auto text-xs"
          >
            <div className="flex items-center justify-between border-b border-slate-200 pb-2">
              <h3 className="font-display font-black text-base text-[#071A3E]">Payer un Employé (Traçabilité Patron)</h3>
              <button type="button" onClick={() => setShowPayModal(false)}>
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Employé *</label>
              <select
                value={payDossierId}
                onChange={(e) => setPayDossierId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
              >
                {dossiers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName} · {d.postTitle} ({d.cityOrCountry})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Montant (CDF) *</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={payAmountCdf}
                  onChange={(e) => setPayAmountCdf(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Équiv. USD (opt.)</label>
                <input
                  type="number"
                  min={0}
                  value={payAmountUsd}
                  onChange={(e) => setPayAmountUsd(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Date *</label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Mode *</label>
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value as 'Mobile Money' | 'Banque')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                >
                  <option value="Mobile Money">Mobile Money</option>
                  <option value="Banque">Banque</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Motif *</label>
              <input
                type="text"
                required
                value={payMotif}
                onChange={(e) => setPayMotif(e.target.value)}
                placeholder="Salaire, Prime mission, Transport..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">Preuve / Référence transaction *</label>
              <input
                type="text"
                required
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="Ex : MPESA-TXN-89421 / Bordereau #44"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num font-bold"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowPayModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 font-bold"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={busy}
                className="px-5 py-2 rounded-xl bg-emerald-600 text-white font-black"
              >
                Confirmer &amp; Tracer Paiement
              </button>
            </div>
          </form>
        </div>
      )}

      {/* =================================================================== */}
      {/* MODAL ZOOM DOCUMENT / DIPLÔME                                       */}
      {/* =================================================================== */}
      {previewDocModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-5 space-y-3 shadow-2xl border-2 border-[#071A3E] my-auto max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[92vh] overflow-y-auto overscroll-contain">
            <div className="flex items-start justify-between gap-2 border-b border-slate-200 pb-2">
              <div>
                <h3 className="font-display font-black text-base text-[#071A3E]">{previewDocModal.title}</h3>
                {previewDocModal.subtitle && <p className="text-xs font-bold text-[#00C2A8]">{previewDocModal.subtitle}</p>}
              </div>
              <button
                type="button"
                onClick={() => setPreviewDocModal(null)}
                className="p-1.5 rounded-full bg-slate-100 hover:bg-slate-200"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="rounded-2xl overflow-hidden bg-slate-100 flex items-center justify-center max-h-[65vh]">
              <img src={previewDocModal.imageUrl} alt={previewDocModal.title} className="max-h-[65vh] w-auto object-contain" />
            </div>
            {previewDocModal.diplomaUrl && (
              <div className="space-y-1.5 pt-2 border-t border-slate-200">
                <p className="text-xs font-black text-blue-800">Diplôme Expert joint :</p>
                <div className="rounded-2xl overflow-hidden bg-slate-100 flex items-center justify-center max-h-[40vh]">
                  <img src={previewDocModal.diplomaUrl} alt="Diplôme" className="max-h-[40vh] w-auto object-contain" />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
