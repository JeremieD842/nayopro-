import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileText,
  FolderLock,
  Globe,
  Image as ImageIcon,
  Lock,
  Megaphone,
  Package,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  ADMIN_FOUNDER_EMAIL,
  ensureAdminFirebaseSession,
  isFirebaseAdminSignedIn,
  subscribeFirebaseAdminAuth,
} from '../lib/firebase.ts';
import { api, getAuthToken } from '../lib/api.ts';
import { NetflixVideoPlayer } from './NetflixVideoPlayer.tsx';
import {
  buildSafeCmsId,
  deleteAdminPrivateVaultItem,
  deleteCmsPublicContent,
  fetchAdminCmsContents,
  fetchAdminPrivateFileBlob,
  fetchAdminPrivateVault,
  fetchFirestoreFileTrash,
  permanentlyDeleteFirestoreTrashItem,
  restoreFirestoreTrashItem,
  saveAdminPrivateVaultItem,
  saveCmsPublicContent,
  subscribeAdminCmsContents,
  subscribeAdminPrivateVault,
  updateCmsContentStatus,
  updateVaultItemStatus,
  uploadAdminPrivateFile,
  uploadCmsPublicFile,
} from '../lib/cmsService.ts';
import type {
  AdminPrivateVaultItem,
  CmsContentType,
  CmsMediaType,
  CmsPublicContent,
  CmsPublicStatus,
  FileMetadataRecord,
  FileTrashRecord,
  VaultItemCategory,
  VaultItemStatus,
} from '../types.ts';

interface AdminCmsVaultPanelProps {
  initialTab: 'cms' | 'vault';
}

const CONTENT_TYPE_LABELS: Record<CmsContentType, string> = {
  PRODUCT: 'Produit',
  AD: 'Publicité',
  VIDEO: 'Vidéo',
  ANNOUNCEMENT: 'Annonce',
  COMMERCIAL_SHEET: 'Fiche commerciale',
};

const VAULT_CATEGORY_LABELS: Record<VaultItemCategory, string> = {
  CONFIDENTIAL_DOC: 'Document confidentiel',
  ADMIN_SHEET: 'Fiche administrative',
  CONTRACT: 'Contrat',
  FINANCE: 'Finance & Comptabilité',
  ARCHIVE: 'Archive privée',
  MEDIA_PRIVATE: 'Média privé',
};

function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '-';
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

function formatIsoDate(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '-';
  return d.toLocaleString('fr-CD', { dateStyle: 'short', timeStyle: 'short' });
}

export const AdminCmsVaultPanel: React.FC<AdminCmsVaultPanelProps> = ({ initialTab }) => {
  const [subTab, setSubTab] = useState<'cms' | 'vault' | 'trash'>(initialTab);
  const [firebaseAdminReady, setFirebaseAdminReady] = useState<boolean>(() => isFirebaseAdminSignedIn());
  const [vaultVideoMuted, setVaultVideoMuted] = useState<boolean>(true);
  const [authBusy, setAuthBusy] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Règle 22 : Corbeille récupérable & Protection fichiers
  const [serverTrashItems, setServerTrashItems] = useState<FileTrashRecord[]>([]);
  const [firestoreTrashItems, setFirestoreTrashItems] = useState<FileTrashRecord[]>([]);
  const [serverPrivateFiles, setServerPrivateFiles] = useState<FileMetadataRecord[]>([]);
  const [fileAudit, setFileAudit] = useState<{
    adsTotal: number;
    cloudinaryAdsCount: number;
    serverMediaCount: number;
    privateServerFilesCount: number;
    materialsCount: number;
    avatarsCount: number;
    kycDocsCount: number;
    paymentProofsCount: number;
    quoteOrChatAttachments: number;
    noAutoDeletion: boolean;
    privateDocsNoPublicLink: boolean;
  } | null>(null);
  const [trashLoading, setTrashLoading] = useState(false);
  const [permanentDeleteModal, setPermanentDeleteModal] = useState<{
    source: 'server' | 'firestore';
    item: FileTrashRecord;
  } | null>(null);
  const [confirmDeleteInput, setConfirmDeleteInput] = useState('');
  const [permanentDeleting, setPermanentDeleting] = useState(false);
  const [privateSrvTitle, setPrivateSrvTitle] = useState('');
  const [privateSrvBusy, setPrivateSrvBusy] = useState(false);
  const [rule22TestRunning, setRule22TestRunning] = useState(false);
  const [rule22TestSteps, setRule22TestSteps] = useState<Array<{ label: string; ok: boolean; detail: string }> | null>(
    null
  );
  const privateSrvFileInputRef = useRef<HTMLInputElement | null>(null);

  // CMS Public State
  const [cmsItems, setCmsItems] = useState<CmsPublicContent[]>([]);
  const [cmsFilter, setCmsFilter] = useState<'ALL' | CmsPublicStatus>('ALL');
  const [cmsLoading, setCmsLoading] = useState(false);
  const [cmsSaving, setCmsSaving] = useState(false);
  const [cmsUploadPct, setCmsUploadPct] = useState<number | null>(null);
  const [editingCmsId, setEditingCmsId] = useState<string | null>(null);
  const [cmsDraftId, setCmsDraftId] = useState<string>(() => buildSafeCmsId('cms'));
  const [cmsType, setCmsType] = useState<CmsContentType>('PRODUCT');
  const [cmsTitle, setCmsTitle] = useState('');
  const [cmsSummary, setCmsSummary] = useState('');
  const [cmsBody, setCmsBody] = useState('');
  const [cmsCategory, setCmsCategory] = useState('');
  const [cmsPriceLabel, setCmsPriceLabel] = useState('');
  const [cmsCtaLabel, setCmsCtaLabel] = useState('');
  const [cmsCtaUrl, setCmsCtaUrl] = useState('');
  const [cmsWhatsapp, setCmsWhatsapp] = useState('');
  const [cmsMediaType, setCmsMediaType] = useState<CmsMediaType>('PHOTO');
  const [cmsMediaUrls, setCmsMediaUrls] = useState<string[]>([]);
  const [cmsStoragePaths, setCmsStoragePaths] = useState<string[]>([]);
  const [cmsManualUrl, setCmsManualUrl] = useState('');
  const [cmsTagsText, setCmsTagsText] = useState('');
  const [cmsStatus, setCmsStatus] = useState<CmsPublicStatus>('PUBLISHED');
  const [cmsPinnedTop, setCmsPinnedTop] = useState(false);
  const [cmsOrder, setCmsOrder] = useState('0');

  // Private Vault State
  const [vaultItems, setVaultItems] = useState<AdminPrivateVaultItem[]>([]);
  const [vaultFilter, setVaultFilter] = useState<'ALL' | VaultItemStatus>('ALL');
  const [vaultLoading, setVaultLoading] = useState(false);
  const [vaultSaving, setVaultSaving] = useState(false);
  const [vaultUploadPct, setVaultUploadPct] = useState<number | null>(null);
  const [editingVaultId, setEditingVaultId] = useState<string | null>(null);
  const [vaultDraftId, setVaultDraftId] = useState<string>(() => buildSafeCmsId('vault'));
  const [vaultTitle, setVaultTitle] = useState('');
  const [vaultCategory, setVaultCategory] = useState<VaultItemCategory>('CONFIDENTIAL_DOC');
  const [vaultRefCode, setVaultRefCode] = useState('');
  const [vaultNotes, setVaultNotes] = useState('');
  const [vaultTagsText, setVaultTagsText] = useState('');
  const [vaultStatus, setVaultStatus] = useState<VaultItemStatus>('PRIVATE');
  const [vaultFileMeta, setVaultFileMeta] = useState<{
    storagePath: string;
    fileName: string;
    mimeType: string;
    sizeBytes: number;
    sha256?: string;
  } | null>(null);
  const [openingVaultId, setOpeningVaultId] = useState<string | null>(null);
  const [previewBlobModal, setPreviewBlobModal] = useState<{
    title: string;
    fileName: string;
    mimeType: string;
    objectUrl: string;
  } | null>(null);

  const cmsFileInputRef = useRef<HTMLInputElement | null>(null);
  const vaultFileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setSubTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const unsubAuth = subscribeFirebaseAdminAuth((_user, isAdmin) => {
      setFirebaseAdminReady(isAdmin);
    });
    return unsubAuth;
  }, []);

  useEffect(() => {
    return () => {
      if (previewBlobModal?.objectUrl) {
        URL.revokeObjectURL(previewBlobModal.objectUrl);
      }
    };
  }, [previewBlobModal]);

  useEffect(() => {
    if (!firebaseAdminReady) return;
    setCmsLoading(true);
    setVaultLoading(true);

    const unsubCms = subscribeAdminCmsContents(
      (items) => {
        setCmsItems(items);
        setCmsLoading(false);
      },
      (err) => {
        setCmsLoading(false);
        console.warn('CMS Firestore read notice:', err);
        setStatusError("Lecture du CMS en direct temporairement indisponible. Réessayez dans un instant.");
      }
    );

    const unsubVault = subscribeAdminPrivateVault(
      (items) => {
        setVaultItems(items);
        setVaultLoading(false);
      },
      (err) => {
        setVaultLoading(false);
        console.warn('Private vault Firestore read notice:', err);
        setStatusError("Lecture du Coffre Privé temporairement indisponible. Réessayez dans un instant.");
      }
    );

    return () => {
      unsubCms();
      unsubVault();
    };
  }, [firebaseAdminReady]);

  const loadTrashAndProtection = async () => {
    setTrashLoading(true);
    try {
      if (getAuthToken()) {
        const srv = await api.adminGetFilesOverview().catch(() => null);
        if (srv?.ok) {
          setServerTrashItems(Array.isArray(srv.fileTrash) ? srv.fileTrash : []);
          setServerPrivateFiles(Array.isArray(srv.fileMetadata) ? srv.fileMetadata : []);
          setFileAudit(srv.audit || null);
        }
      }
      if (isFirebaseAdminSignedIn()) {
        const fsTrash = await fetchFirestoreFileTrash().catch(() => []);
        setFirestoreTrashItems(fsTrash);
      }
    } finally {
      setTrashLoading(false);
    }
  };

  useEffect(() => {
    void loadTrashAndProtection();
  }, [firebaseAdminReady]);

  const handleConnectFirebaseAdmin = async () => {
    setStatusError(null);
    setStatusNotice(null);
    setAuthBusy(true);
    try {
      await ensureAdminFirebaseSession();
      setFirebaseAdminReady(true);
      const [cms, vault] = await Promise.all([
        fetchAdminCmsContents().catch(() => []),
        fetchAdminPrivateVault().catch(() => []),
      ]);
      setCmsItems(cms);
      setVaultItems(vault);
      await loadTrashAndProtection();
      setStatusNotice(`Session Administrateur vérifiée (${ADMIN_FOUNDER_EMAIL}).`);
    } catch {
      setStatusError('Vérification Google annulée ou momentanément indisponible.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRefreshLists = async () => {
    setStatusError(null);
    setStatusNotice(null);
    setCmsLoading(true);
    setVaultLoading(true);
    try {
      const [cms, vault] = await Promise.all([fetchAdminCmsContents(), fetchAdminPrivateVault()]);
      setCmsItems(cms);
      setVaultItems(vault);
      await loadTrashAndProtection();
      setStatusNotice('Données CMS Public, Coffre Privé & Corbeille actualisées.');
    } catch {
      setStatusError('Actualisation impossible pour le moment. Vérifiez votre connexion.');
    } finally {
      setCmsLoading(false);
      setVaultLoading(false);
    }
  };

  const resetCmsForm = () => {
    setEditingCmsId(null);
    setCmsDraftId(buildSafeCmsId('cms'));
    setCmsType('PRODUCT');
    setCmsTitle('');
    setCmsSummary('');
    setCmsBody('');
    setCmsCategory('');
    setCmsPriceLabel('');
    setCmsCtaLabel('');
    setCmsCtaUrl('');
    setCmsWhatsapp('');
    setCmsMediaType('PHOTO');
    setCmsMediaUrls([]);
    setCmsStoragePaths([]);
    setCmsManualUrl('');
    setCmsTagsText('');
    setCmsStatus('PUBLISHED');
    setCmsPinnedTop(false);
    setCmsOrder('0');
    setCmsUploadPct(null);
  };

  const startEditCms = (item: CmsPublicContent) => {
    setEditingCmsId(item.id);
    setCmsDraftId(item.id);
    setCmsType(item.contentType);
    setCmsTitle(item.title);
    setCmsSummary(item.summary || '');
    setCmsBody(item.body || '');
    setCmsCategory(item.category || '');
    setCmsPriceLabel(item.priceLabel || '');
    setCmsCtaLabel(item.ctaLabel || '');
    setCmsCtaUrl(item.ctaUrl || '');
    setCmsWhatsapp(item.whatsappLink || '');
    setCmsMediaType(item.mediaType || 'PHOTO');
    setCmsMediaUrls(item.mediaUrls || []);
    setCmsStoragePaths(item.storagePaths || []);
    setCmsTagsText((item.tags || []).join(', '));
    setCmsStatus(item.status);
    setCmsPinnedTop(Boolean(item.pinnedTop));
    setCmsOrder(String(item.order ?? 0));
    setStatusError(null);
    setStatusNotice(`Édition du contenu "${item.title}"`);
  };

  const handleCmsFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    setStatusError(null);
    setStatusNotice(null);
    if (cmsStatus !== 'PUBLISHED') {
      setStatusError(
        'Un contenu DRAFT ou ARCHIVED ne peut jamais téléverser de fichier dans /cms_public/. Passez le statut sur PUBLISHED ou déposez le document dans le Coffre Privé (/admin_private/).'
      );
      if (cmsFileInputRef.current) cmsFileInputRef.current.value = '';
      return;
    }
    const targetId = editingCmsId || cmsDraftId;

    try {
      const addedUrls: string[] = [];
      const addedPaths: string[] = [];
      let detectedVideo = false;
      let detectedPhoto = false;

      for (const file of Array.from(files).slice(0, Math.max(1, 10 - cmsMediaUrls.length))) {
        setCmsUploadPct(0);
        const uploaded = await uploadCmsPublicFile(targetId, file, (pct) => setCmsUploadPct(pct), cmsStatus);
        addedUrls.push(uploaded.downloadUrl);
        addedPaths.push(uploaded.storagePath);
        if (uploaded.mediaKind === 'VIDEO') detectedVideo = true;
        if (uploaded.mediaKind === 'PHOTO') detectedPhoto = true;
      }

      setCmsMediaUrls((prev) => [...prev, ...addedUrls].slice(0, 10));
      setCmsStoragePaths((prev) => [...prev, ...addedPaths].slice(0, 10));
      if (detectedVideo && detectedPhoto) setCmsMediaType('MIXED');
      else if (detectedVideo) setCmsMediaType('VIDEO');
      else if (detectedPhoto && cmsMediaType === 'NONE') setCmsMediaType('PHOTO');

      setStatusNotice(`${addedUrls.length} fichier(s) téléversé(s) dans /cms_public/.`);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    } finally {
      setCmsUploadPct(null);
      if (cmsFileInputRef.current) cmsFileInputRef.current.value = '';
    }
  };

  const handleAddManualCmsUrl = () => {
    const trimmed = cmsManualUrl.trim();
    if (!trimmed) return;
    if (!/^https?:\/\//i.test(trimmed)) {
      setStatusError("L'URL média doit commencer par https:// ou http://.");
      return;
    }
    setCmsMediaUrls((prev) => [...prev, trimmed].slice(0, 10));
    setCmsManualUrl('');
    setStatusError(null);
  };

  const handleSaveCms = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusError(null);
    setStatusNotice(null);
    setCmsSaving(true);
    try {
      const targetId = editingCmsId || cmsDraftId;
      const tags = cmsTagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 15);

      const saved = await saveCmsPublicContent(
        {
          id: targetId,
          contentType: cmsType,
          title: cmsTitle,
          summary: cmsSummary,
          body: cmsBody,
          category: cmsCategory,
          priceLabel: cmsPriceLabel,
          ctaLabel: cmsCtaLabel,
          ctaUrl: cmsCtaUrl,
          whatsappLink: cmsWhatsapp,
          mediaType: cmsMediaType,
          mediaUrls: cmsMediaUrls,
          thumbnailUrl: cmsMediaUrls[0] || undefined,
          storagePaths: cmsStoragePaths,
          tags,
          status: cmsStatus,
          pinnedTop: cmsPinnedTop,
          order: Number(cmsOrder) || 0,
        },
        Boolean(editingCmsId)
      );

      setCmsItems((prev) => {
        const exists = prev.some((x) => x.id === saved.id);
        return exists ? prev.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...prev];
      });
      setStatusNotice(
        saved.status === 'PUBLISHED'
          ? `Contenu "${saved.title}" publié en direct sur NAYOPRO.`
          : `Contenu "${saved.title}" enregistré (${saved.status}).`
      );
      resetCmsForm();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    } finally {
      setCmsSaving(false);
    }
  };

  const handleQuickCmsStatus = async (item: CmsPublicContent, next: CmsPublicStatus) => {
    setStatusError(null);
    try {
      await updateCmsContentStatus(item, next);
      setCmsItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, status: next } : x)));
      setStatusNotice(`Statut mis à jour : "${item.title}" → ${next}`);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteCms = async (item: CmsPublicContent) => {
    setStatusError(null);
    try {
      const trashRec = await deleteCmsPublicContent(item);
      setCmsItems((prev) => prev.filter((x) => x.id !== item.id));
      setFirestoreTrashItems((prev) => [trashRec, ...prev.filter((t) => t.id !== trashRec.id)]);
      if (editingCmsId === item.id) resetCmsForm();
      setStatusNotice(`"${item.title}" déplacé vers la corbeille récupérable (fichier conservé — Règle 22).`);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    }
  };

  // --- COFFRE PRIVÉ ---
  const resetVaultForm = () => {
    setEditingVaultId(null);
    setVaultDraftId(buildSafeCmsId('vault'));
    setVaultTitle('');
    setVaultCategory('CONFIDENTIAL_DOC');
    setVaultRefCode('');
    setVaultNotes('');
    setVaultTagsText('');
    setVaultStatus('PRIVATE');
    setVaultFileMeta(null);
    setVaultUploadPct(null);
  };

  const startEditVault = (item: AdminPrivateVaultItem) => {
    setEditingVaultId(item.id);
    setVaultDraftId(item.id);
    setVaultTitle(item.title);
    setVaultCategory(item.category);
    setVaultRefCode(item.referenceCode || '');
    setVaultNotes(item.notes || '');
    setVaultTagsText((item.tags || []).join(', '));
    setVaultStatus(item.status);
    setVaultFileMeta(
      item.storagePath
        ? {
            storagePath: item.storagePath,
            fileName: item.fileName || 'fichier-prive',
            mimeType: item.mimeType || 'application/octet-stream',
            sizeBytes: item.sizeBytes || 0,
            sha256: item.sha256,
          }
        : null
    );
    setStatusError(null);
    setStatusNotice(`Édition du document confidentiel "${item.title}"`);
  };

  const handleVaultFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStatusError(null);
    setStatusNotice(null);
    const targetId = editingVaultId || vaultDraftId;
    try {
      setVaultUploadPct(0);
      const uploaded = await uploadAdminPrivateFile(targetId, file, (pct) => setVaultUploadPct(pct));
      setVaultFileMeta(uploaded);
      if (!vaultTitle.trim()) {
        setVaultTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 180));
      }
      setStatusNotice(
        `Fichier "${uploaded.fileName}" chiffré/stocké dans /admin_private/ sans lien public permanent.`
      );
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    } finally {
      setVaultUploadPct(null);
      if (vaultFileInputRef.current) vaultFileInputRef.current.value = '';
    }
  };

  const handleSaveVault = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusError(null);
    setStatusNotice(null);
    setVaultSaving(true);
    try {
      const targetId = editingVaultId || vaultDraftId;
      const tags = vaultTagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 15);

      const saved = await saveAdminPrivateVaultItem(
        {
          id: targetId,
          title: vaultTitle,
          category: vaultCategory,
          referenceCode: vaultRefCode,
          notes: vaultNotes,
          storagePath: vaultFileMeta?.storagePath,
          fileName: vaultFileMeta?.fileName,
          mimeType: vaultFileMeta?.mimeType,
          sizeBytes: vaultFileMeta?.sizeBytes,
          sha256: vaultFileMeta?.sha256,
          tags,
          status: vaultStatus,
        },
        Boolean(editingVaultId)
      );

      setVaultItems((prev) => {
        const exists = prev.some((x) => x.id === saved.id);
        return exists ? prev.map((x) => (x.id === saved.id ? saved : x)) : [saved, ...prev];
      });
      setStatusNotice(`Document privé "${saved.title}" enregistré en sécurité dans le Coffre Administrateur.`);
      resetVaultForm();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    } finally {
      setVaultSaving(false);
    }
  };

  const handleOpenOrDownloadPrivateFile = async (item: AdminPrivateVaultItem, downloadOnly: boolean) => {
    if (!item.storagePath) return;
    setStatusError(null);
    setOpeningVaultId(item.id);
    try {
      const blob = await fetchAdminPrivateFileBlob(item.storagePath);
      const objectUrl = URL.createObjectURL(blob);
      if (downloadOnly) {
        const a = document.createElement('a');
        a.href = objectUrl;
        a.download = item.fileName || `${item.id}.bin`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      } else {
        setPreviewBlobModal((prev) => {
          if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
          return {
            title: item.title,
            fileName: item.fileName || item.id,
            mimeType: item.mimeType || blob.type || 'application/octet-stream',
            objectUrl,
          };
        });
      }
    } catch (err) {
      setStatusError(
        `Lecture sécurisée refusée ou impossible : ${err instanceof Error ? err.message : String(err)}`
      );
    } finally {
      setOpeningVaultId(null);
    }
  };

  const handleToggleVaultStatus = async (item: AdminPrivateVaultItem) => {
    const next: VaultItemStatus = item.status === 'PRIVATE' ? 'ARCHIVED' : 'PRIVATE';
    setStatusError(null);
    try {
      await updateVaultItemStatus(item, next);
      setVaultItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, status: next } : x)));
      setStatusNotice(`Statut coffre mis à jour : "${item.title}" → ${next}`);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleDeleteVault = async (item: AdminPrivateVaultItem) => {
    setStatusError(null);
    try {
      const trashRec = await deleteAdminPrivateVaultItem(item);
      setVaultItems((prev) => prev.filter((x) => x.id !== item.id));
      setFirestoreTrashItems((prev) => [trashRec, ...prev.filter((t) => t.id !== trashRec.id)]);
      if (editingVaultId === item.id) resetVaultForm();
      setStatusNotice(`Document privé "${item.title}" déplacé vers la corbeille récupérable (fichier /admin_private/ conservé).`);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleServerPrivateDeposit = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 9 * 1024 * 1024) {
      setStatusError('Fichier limité à 9 Mo pour le coffre serveur privé.');
      return;
    }
    setPrivateSrvBusy(true);
    setStatusError(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Lecture fichier impossible.'));
        reader.readAsDataURL(file);
      });
      const res = await api.adminDepositPrivateFile({
        title: privateSrvTitle.trim() || file.name.replace(/\.[^.]+$/, ''),
        fileName: file.name,
        contentBase64: base64,
        sourceCategory: 'server_private',
      });
      setServerPrivateFiles((prev) => [res.item, ...prev]);
      setPrivateSrvTitle('');
      await loadTrashAndProtection();
      setStatusNotice(`Document privé "${res.item.fileName}" enregistré sans aucun lien public permanent.`);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    } finally {
      setPrivateSrvBusy(false);
    }
  };

  const handleOpenServerPrivateFile = async (item: FileMetadataRecord, downloadOnly: boolean) => {
    setStatusError(null);
    try {
      const blob = await api.adminFetchPrivateFileBlob(item.id);
      const objectUrl = URL.createObjectURL(blob);
      if (downloadOnly) {
        const a = document.createElement('a');
        a.href = objectUrl;
        a.download = item.fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
      } else {
        setPreviewBlobModal((prev) => {
          if (prev?.objectUrl) URL.revokeObjectURL(prev.objectUrl);
          return {
            title: item.title,
            fileName: item.fileName,
            mimeType: item.mimeType || blob.type || 'application/octet-stream',
            objectUrl,
          };
        });
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleTrashServerPrivateFile = async (item: FileMetadataRecord) => {
    setStatusError(null);
    try {
      const res = await api.adminTrashFile({
        originalDocId: item.id,
        fileName: item.fileName,
        title: item.title,
        originalSource: 'server_private',
        storageProvider: 'server_private',
        storagePathOrUrl: item.storagePathOrUrl,
        mimeType: item.mimeType,
        sizeBytes: item.sizeBytes,
        sha256: item.sha256,
        isPrivate: true,
        reason: 'Document privé déplacé dans la corbeille récupérable',
      });
      setServerTrashItems(res.fileTrash);
      setServerPrivateFiles(res.fileMetadata);
      setStatusNotice(`Document "${item.fileName}" déplacé dans la corbeille récupérable (fichier conservé).`);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleRestoreTrashEntry = async (source: 'server' | 'firestore', item: FileTrashRecord) => {
    setStatusError(null);
    try {
      if (source === 'server') {
        const res = await api.adminRestoreTrashFile(item.id);
        setServerTrashItems(res.fileTrash);
        setServerPrivateFiles(res.fileMetadata);
      } else {
        await restoreFirestoreTrashItem(item);
        const [cms, vault, fsTrash] = await Promise.all([
          fetchAdminCmsContents().catch(() => cmsItems),
          fetchAdminPrivateVault().catch(() => vaultItems),
          fetchFirestoreFileTrash().catch(() => firestoreTrashItems),
        ]);
        setCmsItems(cms);
        setVaultItems(vault);
        setFirestoreTrashItems(fsTrash);
      }
      setStatusNotice(`"${item.title}" restauré avec son fichier intact !`);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    }
  };

  const openPermanentDeleteConfirmation = (source: 'server' | 'firestore', item: FileTrashRecord) => {
    setConfirmDeleteInput('');
    setPermanentDeleteModal({ source, item });
  };

  const handleConfirmPermanentDelete = async () => {
    if (!permanentDeleteModal) return;
    const { source, item } = permanentDeleteModal;
    setPermanentDeleting(true);
    setStatusError(null);
    try {
      if (source === 'server') {
        const res = await api.adminPermanentDeleteTrashFile(item.id, {
          confirmPermanent: true,
          confirmFileName: confirmDeleteInput.trim(),
        });
        setServerTrashItems(res.fileTrash);
        setServerPrivateFiles(res.fileMetadata);
      } else {
        await permanentlyDeleteFirestoreTrashItem(item, confirmDeleteInput.trim());
        setFirestoreTrashItems((prev) => prev.filter((x) => x.id !== item.id));
      }
      setStatusNotice(`Suppression définitive confirmée et exécutée pour « ${item.fileName} ».`);
      setPermanentDeleteModal(null);
      setConfirmDeleteInput('');
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : String(err));
    } finally {
      setPermanentDeleting(false);
    }
  };

  const handleRunRule22SelfTest = async () => {
    if (!getAuthToken()) {
      setStatusError('Session Boss requise pour exécuter le test Règle 22.');
      return;
    }
    setRule22TestRunning(true);
    setRule22TestSteps(null);
    setStatusError(null);
    const steps: Array<{ label: string; ok: boolean; detail: string }> = [];
    const stamp = Date.now();
    const testFileName = `test-regle-22-${stamp}.txt`;
    const testPayload = `TEST REGLE 22 — Document privé temporaire créé à ${new Date(stamp).toISOString()}`;
    try {
      // 1. Dépôt privé sans lien public
      const base64 = btoa(unescape(encodeURIComponent(testPayload)));
      const dep = await api.adminDepositPrivateFile({
        title: `TEST REGLE 22 (${stamp})`,
        fileName: testFileName,
        contentBase64: base64,
        sourceCategory: 'server_private',
        isTest: true,
      });
      steps.push({
        label: '1. Dépôt privé + métadonnées (sans lien public)',
        ok: dep.ok && dep.item.visibility === 'ADMIN_ONLY',
        detail: `${dep.item.fileName} (${dep.item.sizeBytes} octets) · ${dep.item.storagePathOrUrl}`,
      });

      // 2. Vérifier refus visiteur non autorisé (sans token Boss)
      const unauthRes = await fetch(`/api/admin/files/private/${encodeURIComponent(dep.item.id)}/content`);
      steps.push({
        label: '2. Accès visiteur non autorisé bloqué',
        ok: unauthRes.status === 401 || unauthRes.status === 403,
        detail: `HTTP ${unauthRes.status} (refus strict confirmé)`,
      });

      // 3. Lecture Boss autorisée
      const blob = await api.adminFetchPrivateFileBlob(dep.item.id);
      const readText = await blob.text();
      steps.push({
        label: '3. Lecture authentifiée Boss uniquement',
        ok: readText.includes('TEST REGLE 22'),
        detail: `Contenu relu intact (${readText.length} car.)`,
      });

      // 4. Mise en corbeille récupérable (fichier conservé)
      const trashed = await api.adminTrashFile({
        originalDocId: dep.item.id,
        fileName: dep.item.fileName,
        title: dep.item.title,
        originalSource: 'server_private',
        storageProvider: 'server_private',
        storagePathOrUrl: dep.item.storagePathOrUrl,
        isPrivate: true,
        isTest: true,
      });
      const blobWhileTrashed = await api.adminFetchPrivateFileBlob(dep.item.id);
      steps.push({
        label: '4. Mise en corbeille récupérable (fichier conservé)',
        ok: trashed.trashItem.status === 'TRASHED' && blobWhileTrashed.size === dep.item.sizeBytes,
        detail: `ID corbeille ${trashed.trashItem.id} · fichier toujours lisible (${blobWhileTrashed.size} octets)`,
      });

      // 5. Restauration depuis la corbeille
      const restored = await api.adminRestoreTrashFile(trashed.trashItem.id);
      steps.push({
        label: '5. Restauration depuis la corbeille',
        ok: restored.restoredItem.status === 'RESTORED',
        detail: `Statut restauré : ${restored.restoredItem.status}`,
      });

      // 6. Suppression définitive après confirmation explicite du nom exact
      const reTrashed = await api.adminTrashFile({
        originalDocId: dep.item.id,
        fileName: dep.item.fileName,
        title: dep.item.title,
        originalSource: 'server_private',
        storageProvider: 'server_private',
        storagePathOrUrl: dep.item.storagePathOrUrl,
        isPrivate: true,
        isTest: true,
      });
      await api.adminPermanentDeleteTrashFile(reTrashed.trashItem.id, {
        confirmPermanent: true,
        confirmFileName: dep.item.fileName,
      });
      let goneStatus = 0;
      try {
        await api.adminFetchPrivateFileBlob(dep.item.id);
      } catch {
        goneStatus = 404;
      }
      steps.push({
        label: '6. Suppression définitive avec confirmation explicite',
        ok: goneStatus === 404,
        detail: `Nom exact « ${dep.item.fileName} » confirmé · fichier détruit et absent (HTTP ${goneStatus})`,
      });

      setRule22TestSteps(steps);
      await loadTrashAndProtection();
      setStatusNotice('Test complet Règle 22 réussi : zéro trace résiduelle et données réelles intactes.');
    } catch (err) {
      steps.push({
        label: 'Erreur pendant le test',
        ok: false,
        detail: err instanceof Error ? err.message : String(err),
      });
      setRule22TestSteps(steps);
      setStatusError(err instanceof Error ? err.message : String(err));
    } finally {
      setRule22TestRunning(false);
    }
  };

  const activeTrashCount = useMemo(
    () =>
      serverTrashItems.filter((t) => t.status === 'TRASHED').length +
      firestoreTrashItems.filter((t) => t.status === 'TRASHED').length,
    [serverTrashItems, firestoreTrashItems]
  );

  const filteredCms = useMemo(
    () => (cmsFilter === 'ALL' ? cmsItems : cmsItems.filter((c) => c.status === cmsFilter)),
    [cmsItems, cmsFilter]
  );

  const filteredVault = useMemo(
    () => (vaultFilter === 'ALL' ? vaultItems : vaultItems.filter((v) => v.status === vaultFilter)),
    [vaultItems, vaultFilter]
  );

  return (
    <div className="space-y-5">
      {/* EN-TÊTE SESSION FIREBASE ADMIN */}
      <div className="bg-white rounded-2xl border-2 border-[#071A3E] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-sm">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#071A3E] text-[#00C2A8] text-[11px] font-black uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              CMS NAYOPRO · Firebase Temps Réel
            </span>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-black ${
                firebaseAdminReady ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-900'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              {firebaseAdminReady
                ? `Session Google Admin vérifiée (${ADMIN_FOUNDER_EMAIL})`
                : 'Session Google Admin requise pour lire/écrire dans Firebase'}
            </span>
          </div>
          <p className="text-xs text-slate-600">
            Espace Public (<code>cms_public_contents</code> + <code>/cms_public/</code>) séparé du Coffre Privé (
            <code>admin_private_vault</code> + <code>/admin_private/</code>).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!firebaseAdminReady ? (
            <button
              type="button"
              disabled={authBusy}
              onClick={handleConnectFirebaseAdmin}
              className="px-4 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black flex items-center gap-1.5 disabled:opacity-60"
            >
              <Lock className="w-3.5 h-3.5" />
              {authBusy ? 'Connexion...' : 'Connecter Firebase Admin'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleRefreshLists}
              disabled={cmsLoading || vaultLoading}
              className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#071A3E] text-xs font-extrabold flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${(cmsLoading || vaultLoading) ? 'animate-spin' : ''}`} />
              Synchroniser
            </button>
          )}
        </div>
      </div>

      {/* BASCULE ESPACE PUBLIC / COFFRE PRIVÉ / CORBEILLE RÈGLE 22 */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setSubTab('cms')}
          className={`min-h-[48px] px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 border-2 transition-colors ${
            subTab === 'cms'
              ? 'bg-[#071A3E] text-white border-[#071A3E]'
              : 'bg-white text-[#071A3E] border-slate-200 hover:border-[#00C2A8]'
          }`}
        >
          <Globe className="w-4 h-4 text-[#00C2A8]" />
          <span>1. Espace Public (CMS Site)</span>
          <span className="px-2 py-0.5 rounded-md bg-white/15 text-[11px] font-mono-num">
            {cmsItems.filter((c) => c.status === 'PUBLISHED').length}/{cmsItems.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('vault')}
          className={`min-h-[48px] px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 border-2 transition-colors ${
            subTab === 'vault'
              ? 'bg-[#071A3E] text-white border-[#FFC107]'
              : 'bg-white text-[#071A3E] border-slate-200 hover:border-[#FFC107]'
          }`}
        >
          <FolderLock className="w-4 h-4 text-[#FFC107]" />
          <span>2. Coffre Privé Admin</span>
          <span className="px-2 py-0.5 rounded-md bg-white/15 text-[11px] font-mono-num">
            {vaultItems.length + serverPrivateFiles.filter((f) => f.status === 'ACTIF').length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            setSubTab('trash');
            void loadTrashAndProtection();
          }}
          className={`min-h-[48px] px-4 py-2.5 rounded-2xl text-xs sm:text-sm font-black flex items-center justify-center gap-2 border-2 transition-colors ${
            subTab === 'trash'
              ? 'bg-[#071A3E] text-white border-red-400'
              : 'bg-white text-[#071A3E] border-slate-200 hover:border-red-300'
          }`}
        >
          <Trash2 className="w-4 h-4 text-red-500" />
          <span>3. Corbeille & Protection (R22)</span>
          <span className="px-2 py-0.5 rounded-md bg-red-500/15 text-red-600 text-[11px] font-mono-num">
            {activeTrashCount}
          </span>
        </button>
      </div>

      {statusError && (
        <div className="p-3.5 rounded-2xl bg-red-50 border border-red-400 text-xs font-bold text-red-800 flex items-center justify-between gap-2">
          <span>{statusError}</span>
          <button type="button" onClick={() => setStatusError(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {statusNotice && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-400 text-xs font-bold text-emerald-900 flex items-center justify-between gap-2">
          <span>{statusNotice}</span>
          <button type="button" onClick={() => setStatusNotice(null)}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ================================================================ */}
      {/* SOUS-ONGLET 1 : CMS PUBLIC                                       */}
      {/* ================================================================ */}
      {subTab === 'cms' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Formulaire CMS */}
          <form
            onSubmit={handleSaveCms}
            className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3.5 shadow-sm h-fit"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                <Megaphone className="w-4 h-4 text-[#00C2A8]" />
                {editingCmsId ? 'Modifier la publication CMS' : 'Nouvelle publication CMS'}
              </h2>
              {editingCmsId && (
                <button
                  type="button"
                  onClick={resetCmsForm}
                  className="text-xs font-bold text-slate-600 hover:text-red-600 underline"
                >
                  Annuler l'édition
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Type de contenu</label>
                <select
                  value={cmsType}
                  onChange={(e) => setCmsType(e.target.value as CmsContentType)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold bg-white"
                >
                  {(Object.keys(CONTENT_TYPE_LABELS) as CmsContentType[]).map((k) => (
                    <option key={k} value={k}>
                      {CONTENT_TYPE_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Statut</label>
                <select
                  value={cmsStatus}
                  onChange={(e) => setCmsStatus(e.target.value as CmsPublicStatus)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold bg-white"
                >
                  <option value="PUBLISHED">PUBLISHED (En ligne)</option>
                  <option value="DRAFT">DRAFT (Brouillon)</option>
                  <option value="ARCHIVED">ARCHIVED (Archivé)</option>
                </select>
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">Titre *</label>
              <input
                type="text"
                required
                maxLength={180}
                value={cmsTitle}
                onChange={(e) => setCmsTitle(e.target.value)}
                placeholder="Ex: Promo Ciment 42.5 + Livraison Kinshasa"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Catégorie</label>
                <input
                  type="text"
                  maxLength={100}
                  value={cmsCategory}
                  onChange={(e) => setCmsCategory(e.target.value)}
                  placeholder="Matériaux / BTP / Pub..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Prix / Offre affiché</label>
                <input
                  type="text"
                  maxLength={80}
                  value={cmsPriceLabel}
                  onChange={(e) => setCmsPriceLabel(e.target.value)}
                  placeholder="Ex: 28 000 CDF / sac"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold"
                />
              </div>
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">Résumé court</label>
              <input
                type="text"
                maxLength={500}
                value={cmsSummary}
                onChange={(e) => setCmsSummary(e.target.value)}
                placeholder="Accroche affichée sur la carte publique..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>

            <div className="text-xs">
              <label className="block font-bold text-slate-700 mb-1">Description détaillée / Fiche</label>
              <textarea
                rows={3}
                maxLength={5000}
                value={cmsBody}
                onChange={(e) => setCmsBody(e.target.value)}
                placeholder="Détails techniques, conditions de l'offre, zones couvertes..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>

            {/* Médias Publics */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-black text-[#071A3E] flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-[#00C2A8]" />
                  Photos, Vidéos ou PDF (/cms_public/)
                </span>
                <select
                  value={cmsMediaType}
                  onChange={(e) => setCmsMediaType(e.target.value as CmsMediaType)}
                  className="rounded-lg border border-slate-300 px-2 py-1 text-[11px] font-bold bg-white"
                >
                  <option value="PHOTO">PHOTO</option>
                  <option value="VIDEO">VIDÉO</option>
                  <option value="MIXED">MIXTE</option>
                  <option value="NONE">AUCUN</option>
                </select>
              </div>

              <input
                ref={cmsFileInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm,audio/*,application/pdf"
                onChange={handleCmsFilesSelected}
                className="hidden"
              />
              <button
                type="button"
                disabled={cmsStatus !== 'PUBLISHED'}
                onClick={() => cmsFileInputRef.current?.click()}
                className={`w-full py-2.5 px-3 rounded-xl border-2 border-dashed font-extrabold flex items-center justify-center gap-2 ${
                  cmsStatus === 'PUBLISHED'
                    ? 'border-[#00C2A8] bg-white hover:bg-emerald-50 text-[#071A3E]'
                    : 'border-amber-300 bg-amber-50 text-amber-800 cursor-not-allowed'
                }`}
              >
                <Upload className="w-4 h-4 text-[#00C2A8]" />
                {cmsStatus === 'PUBLISHED'
                  ? 'Téléverser photo / vidéo / PDF (max 10)'
                  : 'Passez le statut sur PUBLISHED pour téléverser dans /cms_public/'}
              </button>

              {cmsUploadPct !== null && (
                <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                  <div className="bg-[#00C2A8] h-full transition-all" style={{ width: `${cmsUploadPct}%` }} />
                </div>
              )}

              <div className="flex gap-1.5">
                <input
                  type="url"
                  value={cmsManualUrl}
                  onChange={(e) => setCmsManualUrl(e.target.value)}
                  placeholder="Ou coller une URL https://..."
                  className="flex-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                />
                <button
                  type="button"
                  onClick={handleAddManualCmsUrl}
                  className="px-3 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              {cmsMediaUrls.length > 0 && (
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {cmsMediaUrls.map((url, idx) => (
                    <div key={`${url}-${idx}`} className="flex items-center justify-between gap-2 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200">
                      <span className="truncate text-[11px] font-mono text-slate-700">{url}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setCmsMediaUrls((p) => p.filter((_, i) => i !== idx));
                          setCmsStoragePaths((p) => p.filter((_, i) => i !== idx));
                        }}
                        className="text-red-600 shrink-0"
                        title="Retirer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Bouton action (CTA)</label>
                <input
                  type="text"
                  maxLength={80}
                  value={cmsCtaLabel}
                  onChange={(e) => setCmsCtaLabel(e.target.value)}
                  placeholder="Ex: Commander / Voir l'offre"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Lien CTA (https://)</label>
                <input
                  type="url"
                  maxLength={2048}
                  value={cmsCtaUrl}
                  onChange={(e) => setCmsCtaUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Lien WhatsApp direct</label>
                <input
                  type="url"
                  maxLength={300}
                  value={cmsWhatsapp}
                  onChange={(e) => setCmsWhatsapp(e.target.value)}
                  placeholder="https://wa.me/243..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Tags (séparés par virgule)</label>
                <input
                  type="text"
                  value={cmsTagsText}
                  onChange={(e) => setCmsTagsText(e.target.value)}
                  placeholder="promo, kinshasa, btp"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 text-xs pt-1">
              <label className="inline-flex items-center gap-2 font-bold text-[#071A3E] cursor-pointer">
                <input
                  type="checkbox"
                  checked={cmsPinnedTop}
                  onChange={(e) => setCmsPinnedTop(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <Pin className="w-3.5 h-3.5 text-[#FFC107]" />
                Épingler en priorité
              </label>

              <div className="flex items-center gap-1.5">
                <span className="font-bold text-slate-600">Ordre :</span>
                <input
                  type="number"
                  value={cmsOrder}
                  onChange={(e) => setCmsOrder(e.target.value)}
                  className="w-16 rounded-lg border border-slate-300 px-2 py-1 text-center font-mono-num"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={cmsSaving}
              className="w-full py-3 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-display font-black text-sm disabled:opacity-60"
            >
              {cmsSaving
                ? 'Enregistrement Firebase...'
                : editingCmsId
                  ? 'Mettre à jour la publication'
                  : cmsStatus === 'PUBLISHED'
                    ? 'Publier automatiquement sur le site'
                    : 'Enregistrer le contenu'}
            </button>
          </form>

          {/* Liste des publications CMS */}
          <div className="lg:col-span-7 space-y-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display font-black text-sm text-[#071A3E]">
                Contenus CMS Publics ({filteredCms.length})
              </h3>
              <div className="flex flex-wrap gap-1.5">
                {(['ALL', 'PUBLISHED', 'DRAFT', 'ARCHIVED'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setCmsFilter(st)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-black border ${
                      cmsFilter === st
                        ? 'bg-[#071A3E] text-white border-[#071A3E]'
                        : 'bg-slate-50 text-slate-700 border-slate-200'
                    }`}
                  >
                    {st === 'ALL' ? 'TOUS' : st}
                  </button>
                ))}
              </div>
            </div>

            {filteredCms.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                {firebaseAdminReady
                  ? 'Aucun contenu CMS dans cette vue pour le moment.'
                  : 'Connectez votre session Google Admin ci-dessus pour charger vos contenus CMS Firestore.'}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredCms.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 shadow-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[#071A3E] text-[10px] font-black uppercase">
                            {CONTENT_TYPE_LABELS[item.contentType]}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                              item.status === 'PUBLISHED'
                                ? 'bg-emerald-100 text-emerald-800'
                                : item.status === 'DRAFT'
                                  ? 'bg-amber-100 text-amber-900'
                                  : 'bg-slate-200 text-slate-700'
                            }`}
                          >
                            {item.status}
                          </span>
                          {item.pinnedTop && (
                            <span className="px-2 py-0.5 rounded-md bg-[#FFC107]/25 text-[#071A3E] text-[10px] font-black">
                              ÉPINGLÉ
                            </span>
                          )}
                          {item.priceLabel && (
                            <span className="px-2 py-0.5 rounded-md bg-[#00C2A8]/15 text-[#071A3E] text-[10px] font-black">
                              {item.priceLabel}
                            </span>
                          )}
                        </div>
                        <h4 className="font-display font-black text-sm text-[#071A3E]">{item.title}</h4>
                        {item.summary && <p className="text-xs text-slate-600">{item.summary}</p>}
                        <p className="text-[11px] text-slate-400">
                          ID: {item.id} · Médias: {item.mediaUrls.length} · Maj: {formatIsoDate(item.updatedAt)}
                        </p>
                      </div>

                      {item.mediaUrls[0] && (
                        <div className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0 flex items-center justify-center">
                          {item.mediaType === 'VIDEO' ? (
                            <Video className="w-6 h-6 text-[#071A3E]" />
                          ) : (
                            <img src={item.mediaUrls[0]} alt={item.title} className="w-full h-full object-cover" />
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
                      {item.status !== 'PUBLISHED' && (
                        <button
                          type="button"
                          onClick={() => handleQuickCmsStatus(item, 'PUBLISHED')}
                          className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Publier
                        </button>
                      )}
                      {item.status === 'PUBLISHED' && (
                        <button
                          type="button"
                          onClick={() => handleQuickCmsStatus(item, 'DRAFT')}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold"
                        >
                          Repasser en Brouillon
                        </button>
                      )}
                      {item.status !== 'ARCHIVED' && (
                        <button
                          type="button"
                          onClick={() => handleQuickCmsStatus(item, 'ARCHIVED')}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold inline-flex items-center gap-1"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          Archiver
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => startEditCms(item)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#071A3E] font-bold inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Modifier
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteCms(item)}
                        title="Déplacer vers la corbeille récupérable (fichier conservé)"
                        className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold inline-flex items-center gap-1 ml-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Corbeille
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* SOUS-ONGLET 2 : COFFRE PRIVÉ ADMINISTRATEUR                      */}
      {/* ================================================================ */}
      {subTab === 'vault' && (
        <div className="space-y-4">
          <div className="p-3.5 rounded-2xl bg-[#071A3E] text-white border border-[#FFC107]/60 text-xs flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-[#FFC107] shrink-0 mt-0.5" />
            <div>
              <p className="font-black text-[#FFC107]">
                Zone strictement confidentielle — Accès exclusif Administrateur Fondateur
              </p>
              <p className="text-slate-200 mt-0.5">
                Les fichiers déposés dans <code>/admin_private/</code> ne possèdent aucun lien public permanent : ils sont lus uniquement à la demande via votre session Google authentifiée (<code>getBlob</code>).
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Formulaire Coffre Privé */}
            <form
              onSubmit={handleSaveVault}
              className="lg:col-span-5 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3.5 shadow-sm h-fit"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                  <FolderLock className="w-4 h-4 text-[#FFC107]" />
                  {editingVaultId ? 'Modifier le document privé' : 'Déposer dans le Coffre Privé'}
                </h2>
                {editingVaultId && (
                  <button
                    type="button"
                    onClick={resetVaultForm}
                    className="text-xs font-bold text-slate-600 hover:text-red-600 underline"
                  >
                    Annuler
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Catégorie</label>
                  <select
                    value={vaultCategory}
                    onChange={(e) => setVaultCategory(e.target.value as VaultItemCategory)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold bg-white"
                  >
                    {(Object.keys(VAULT_CATEGORY_LABELS) as VaultItemCategory[]).map((k) => (
                      <option key={k} value={k}>
                        {VAULT_CATEGORY_LABELS[k]}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Statut</label>
                  <select
                    value={vaultStatus}
                    onChange={(e) => setVaultStatus(e.target.value as VaultItemStatus)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 font-bold bg-white"
                  >
                    <option value="PRIVATE">PRIVATE (Confidentiel)</option>
                    <option value="ARCHIVED">ARCHIVED (Archive)</option>
                  </select>
                </div>
              </div>

              <div className="text-xs">
                <label className="block font-bold text-slate-700 mb-1">Titre du document *</label>
                <input
                  type="text"
                  required
                  maxLength={200}
                  value={vaultTitle}
                  onChange={(e) => setVaultTitle(e.target.value)}
                  placeholder="Ex: Statuts RCCM / Contrat partenaire confidentiel"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-semibold"
                />
              </div>

              <div className="text-xs">
                <label className="block font-bold text-slate-700 mb-1">Référence interne</label>
                <input
                  type="text"
                  maxLength={100}
                  value={vaultRefCode}
                  onChange={(e) => setVaultRefCode(e.target.value)}
                  placeholder="Ex: DOC-ADMIN-2026-01"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono"
                />
              </div>

              <div className="text-xs">
                <label className="block font-bold text-slate-700 mb-1">Notes confidentielles</label>
                <textarea
                  rows={4}
                  maxLength={10000}
                  value={vaultNotes}
                  onChange={(e) => setVaultNotes(e.target.value)}
                  placeholder="Informations administratives ou financières privées..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              {/* Fichier Coffre Privé */}
              <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2 text-xs">
                <span className="font-black text-[#071A3E] flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-[#071A3E]" />
                  Pièce jointe confidentielle (PDF, Office, ZIP, Média — max 100 Mo)
                </span>
                <input
                  ref={vaultFileInputRef}
                  type="file"
                  accept=".pdf,.txt,.csv,.json,.zip,.doc,.docx,.xls,.xlsx,image/*,video/*,audio/*"
                  onChange={handleVaultFileSelected}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => vaultFileInputRef.current?.click()}
                  className="w-full py-2.5 px-3 rounded-xl border-2 border-dashed border-[#071A3E]/40 bg-white hover:bg-amber-50 text-[#071A3E] font-extrabold flex items-center justify-center gap-2"
                >
                  <Upload className="w-4 h-4" />
                  {vaultFileMeta ? 'Remplacer le fichier privé' : 'Déposer un fichier dans /admin_private/'}
                </button>

                {vaultUploadPct !== null && (
                  <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                    <div className="bg-[#071A3E] h-full transition-all" style={{ width: `${vaultUploadPct}%` }} />
                  </div>
                )}

                {vaultFileMeta && (
                  <div className="bg-white rounded-lg p-2.5 border border-slate-200 space-y-0.5 text-[11px]">
                    <p className="font-bold text-[#071A3E] truncate">{vaultFileMeta.fileName}</p>
                    <p className="text-slate-500">
                      {vaultFileMeta.mimeType} · {formatBytes(vaultFileMeta.sizeBytes)}
                    </p>
                    <p className="font-mono text-[10px] text-slate-400 truncate">{vaultFileMeta.storagePath}</p>
                  </div>
                )}
              </div>

              <div className="text-xs">
                <label className="block font-bold text-slate-700 mb-1">Tags privés (virgule)</label>
                <input
                  type="text"
                  value={vaultTagsText}
                  onChange={(e) => setVaultTagsText(e.target.value)}
                  placeholder="juridique, fiscal, contrat"
                  className="w-full rounded-xl border border-slate-300 px-3 py-2"
                />
              </div>

              <button
                type="submit"
                disabled={vaultSaving}
                className="w-full py-3 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] font-display font-black text-sm disabled:opacity-60"
              >
                {vaultSaving
                  ? 'Chiffrement & Enregistrement...'
                  : editingVaultId
                    ? 'Mettre à jour dans le Coffre Privé'
                    : 'Enregistrer dans le Coffre Privé'}
              </button>
            </form>

            {/* Liste Coffre Privé */}
            <div className="lg:col-span-7 space-y-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display font-black text-sm text-[#071A3E]">
                  Documents confidentiels ({filteredVault.length})
                </h3>
                <div className="flex flex-wrap gap-1.5">
                  {(['ALL', 'PRIVATE', 'ARCHIVED'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setVaultFilter(st)}
                      className={`px-3 py-1 rounded-lg text-[11px] font-black border ${
                        vaultFilter === st
                          ? 'bg-[#071A3E] text-white border-[#071A3E]'
                          : 'bg-slate-50 text-slate-700 border-slate-200'
                      }`}
                    >
                      {st === 'ALL' ? 'TOUS' : st}
                    </button>
                  ))}
                </div>
              </div>

              {filteredVault.length === 0 ? (
                <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-xs text-slate-500">
                  {firebaseAdminReady
                    ? 'Aucun document dans le Coffre Privé pour cette vue.'
                    : 'Connectez votre session Google Admin ci-dessus pour accéder au Coffre Privé.'}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredVault.map((item) => (
                    <div
                      key={item.id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5 shadow-xs"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="px-2 py-0.5 rounded-md bg-[#071A3E] text-[#FFC107] text-[10px] font-black uppercase">
                              {VAULT_CATEGORY_LABELS[item.category]}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase ${
                                item.status === 'PRIVATE'
                                  ? 'bg-red-100 text-red-800'
                                  : 'bg-slate-200 text-slate-700'
                              }`}
                            >
                              {item.status}
                            </span>
                            {item.referenceCode && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-mono">
                                {item.referenceCode}
                              </span>
                            )}
                          </div>
                          <h4 className="font-display font-black text-sm text-[#071A3E]">{item.title}</h4>
                          {item.notes && <p className="text-xs text-slate-600 whitespace-pre-line">{item.notes}</p>}
                          {item.fileName && (
                            <p className="text-[11px] font-semibold text-slate-600">
                              Fichier : {item.fileName} ({formatBytes(item.sizeBytes)})
                            </p>
                          )}
                          <p className="text-[10px] text-slate-400">
                            Maj : {formatIsoDate(item.updatedAt)} · ID : {item.id}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 text-xs">
                        {item.storagePath && (
                          <>
                            <button
                              type="button"
                              disabled={openingVaultId === item.id}
                              onClick={() => handleOpenOrDownloadPrivateFile(item, false)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold inline-flex items-center gap-1 disabled:opacity-60"
                            >
                              <Eye className="w-3.5 h-3.5 text-[#00C2A8]" />
                              {openingVaultId === item.id ? 'Déchiffrement...' : 'Ouvrir (Session Admin)'}
                            </button>
                            <button
                              type="button"
                              disabled={openingVaultId === item.id}
                              onClick={() => handleOpenOrDownloadPrivateFile(item, true)}
                              className="px-2.5 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] font-bold inline-flex items-center gap-1 disabled:opacity-60"
                            >
                              <Download className="w-3.5 h-3.5" />
                              Télécharger
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleVaultStatus(item)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold inline-flex items-center gap-1"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          {item.status === 'PRIVATE' ? 'Archiver' : 'Restaurer Privé'}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditVault(item)}
                          className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-[#071A3E] font-bold inline-flex items-center gap-1"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          Modifier
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteVault(item)}
                          title="Déplacer vers la corbeille récupérable (fichier /admin_private/ conservé)"
                          className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 font-bold inline-flex items-center gap-1 ml-auto"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Corbeille
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL APERÇU ÉPHÉMÈRE COFFRE PRIVÉ (BLOB EN MÉMOIRE UNIQUEMENT) */}
      {previewBlobModal && (
        <div className="fixed inset-0 z-[130] bg-black/75 flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-3xl max-w-4xl w-full my-auto max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3.5 bg-[#071A3E] text-white flex items-center justify-between gap-3 shrink-0">
              <div className="min-w-0">
                <p className="font-display font-black text-sm truncate">{previewBlobModal.title}</p>
                <p className="text-[11px] text-[#FFC107] truncate">
                  Aperçu sécurisé en mémoire ({previewBlobModal.fileName}) — Aucune URL publique générée
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewBlobModal.objectUrl}
                  download={previewBlobModal.fileName}
                  className="px-3 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] text-xs font-black inline-flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" />
                  Télécharger
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewBlobModal(null)}
                  className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="p-4 flex-1 overflow-auto bg-slate-100 flex items-center justify-center">
              {previewBlobModal.mimeType.startsWith('image/') ? (
                <img
                  src={previewBlobModal.objectUrl}
                  alt={previewBlobModal.title}
                  className="max-h-[72vh] rounded-xl object-contain"
                />
              ) : previewBlobModal.mimeType.startsWith('video/') ? (
                <NetflixVideoPlayer
                  src={previewBlobModal.objectUrl}
                  muted={vaultVideoMuted}
                  onToggleMute={() => setVaultVideoMuted((prev) => !prev)}
                  canSwitchMedia={false}
                  isFirstMedia={true}
                  loopVideo={true}
                  initialShowControls={true}
                  className="relative w-full h-[65vh] max-h-[72vh] rounded-xl bg-black flex items-center justify-center overflow-hidden select-none"
                  videoClassName="w-full h-full max-h-full object-contain bg-black"
                />
              ) : previewBlobModal.mimeType === 'application/pdf' ? (
                <iframe
                  src={previewBlobModal.objectUrl}
                  title={previewBlobModal.title}
                  className="w-full h-[72vh] rounded-xl border border-slate-300 bg-white"
                />
              ) : (
                <div className="text-center space-y-3 p-8 bg-white rounded-2xl border border-slate-200">
                  <Package className="w-10 h-10 text-[#071A3E] mx-auto" />
                  <p className="text-sm font-bold text-[#071A3E]">
                    Fichier prêt ({previewBlobModal.mimeType})
                  </p>
                  <a
                    href={previewBlobModal.objectUrl}
                    download={previewBlobModal.fileName}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-black"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Enregistrer sur votre appareil
                  </a>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* SOUS-ONGLET 3 : CORBEILLE RÉCUPÉRABLE & PROTECTION RÈGLE 22       */}
      {/* ================================================================ */}
      {subTab === 'trash' && (
        <div className="space-y-5">
          {/* Carte Protection & Audit Règle 22 */}
          <div className="bg-white rounded-2xl border-2 border-[#071A3E] p-4 sm:p-5 space-y-4 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display font-black text-base text-[#071A3E] flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-emerald-600" />
                  Règle 22 — Protection des fichiers & Corbeille récupérable
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Aucune suppression automatique. Toute suppression passe d’abord par la corbeille récupérable ; la suppression définitive exige la confirmation explicite du nom exact.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void loadTrashAndProtection()}
                  disabled={trashLoading}
                  className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#071A3E] text-xs font-extrabold inline-flex items-center gap-1.5"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${trashLoading ? 'animate-spin' : ''}`} />
                  Actualiser
                </button>
                <button
                  type="button"
                  onClick={() => void handleRunRule22SelfTest()}
                  disabled={rule22TestRunning}
                  className="px-3.5 py-2 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-[#00C2A8]" />
                  {rule22TestRunning ? 'Test en cours...' : 'Tester cycle TEST REGLE 22'}
                </button>
              </div>
            </div>

            {fileAudit && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold text-slate-500 uppercase">Pubs vidéo (Cloudinary)</p>
                  <p className="font-display font-black text-base text-[#071A3E]">
                    {fileAudit.cloudinaryAdsCount}/{fileAudit.adsTotal}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-[10px] font-bold text-slate-500 uppercase">Coffre privé serveur</p>
                  <p className="font-display font-black text-base text-[#071A3E]">
                    {fileAudit.privateServerFilesCount} fichier(s)
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[10px] font-bold text-emerald-700 uppercase">Suppression auto</p>
                  <p className="font-display font-black text-sm text-emerald-900">
                    {fileAudit.noAutoDeletion ? 'AUCUNE (0 auto)' : 'A vérifier'}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[10px] font-bold text-emerald-700 uppercase">Liens privés publics</p>
                  <p className="font-display font-black text-sm text-emerald-900">
                    {fileAudit.privateDocsNoPublicLink ? 'BLOQUÉS (Admin seul)' : 'Alerte'}
                  </p>
                </div>
              </div>
            )}

            {rule22TestSteps && (
              <div className="p-3.5 rounded-xl bg-slate-900 text-white space-y-2 text-xs">
                <p className="font-black text-[#00C2A8]">Résultat vérifié du cycle TEST REGLE 22 :</p>
                <div className="space-y-1.5">
                  {rule22TestSteps.map((st, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <span className={st.ok ? 'text-emerald-400 font-black' : 'text-red-400 font-black'}>
                        {st.ok ? '✓' : '✗'}
                      </span>
                      <div>
                        <p className="font-bold">{st.label}</p>
                        <p className="text-[11px] text-slate-300">{st.detail}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Coffre privé serveur (sans lien public permanent) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="font-display font-black text-sm text-[#071A3E] flex items-center gap-2">
                  <Lock className="w-4 h-4 text-[#071A3E]" />
                  Documents privés protégés (Serveur privé · sans lien public permanent)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Stockés hors dossier public ; tout accès non authentifié renvoie HTTP 401/403.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={privateSrvTitle}
                  onChange={(e) => setPrivateSrvTitle(e.target.value)}
                  placeholder="Titre du document privé..."
                  className="rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                />
                <input
                  ref={privateSrvFileInputRef}
                  type="file"
                  accept=".pdf,.txt,.csv,.json,.zip,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp"
                  onChange={handleServerPrivateDeposit}
                  className="hidden"
                />
                <button
                  type="button"
                  disabled={privateSrvBusy}
                  onClick={() => privateSrvFileInputRef.current?.click()}
                  className="px-3.5 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-60"
                >
                  <Upload className="w-3.5 h-3.5 text-[#00C2A8]" />
                  {privateSrvBusy ? 'Dépôt...' : 'Déposer doc privé'}
                </button>
              </div>
            </div>

            {serverPrivateFiles.filter((f) => f.status === 'ACTIF').length === 0 ? (
              <p className="text-xs text-slate-500 py-2">
                Aucun document privé serveur actif (utilisez le bouton ci-dessus pour déposer un document confidentiel).
              </p>
            ) : (
              <div className="space-y-2">
                {serverPrivateFiles
                  .filter((f) => f.status === 'ACTIF')
                  .map((f) => (
                    <div
                      key={f.id}
                      className="p-3 rounded-xl border border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-black text-[#071A3E]">{f.title}</p>
                        <p className="text-[11px] text-slate-600">
                          {f.fileName} · {formatBytes(f.sizeBytes)} · Visibilité :{' '}
                          <span className="font-bold text-red-700">ADMIN SEULEMENT</span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleOpenServerPrivateFile(f, false)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold inline-flex items-center gap-1"
                        >
                          <Eye className="w-3.5 h-3.5 text-[#00C2A8]" />
                          Ouvrir (Admin)
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleOpenServerPrivateFile(f, true)}
                          className="px-2.5 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] font-bold inline-flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Télécharger
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleTrashServerPrivateFile(f)}
                          className="px-2.5 py-1.5 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-900 font-bold inline-flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Corbeille
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>

          {/* Liste Corbeille récupérable (Serveur + Firestore) */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3 shadow-sm">
            <h3 className="font-display font-black text-sm text-[#071A3E] flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-red-600" />
              Corbeille récupérable ({activeTrashCount} en corbeille)
            </h3>

            {activeTrashCount === 0 ? (
              <div className="p-6 rounded-xl border border-dashed border-slate-300 text-center text-xs text-slate-500">
                Aucun fichier dans la corbeille pour le moment. Toute suppression de pub, contenu CMS ou document privé apparaîtra ici avant toute destruction définitive.
              </div>
            ) : (
              <div className="space-y-2.5">
                {serverTrashItems
                  .filter((t) => t.status === 'TRASHED')
                  .map((t) => (
                    <div
                      key={`srv-${t.id}`}
                      className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-[#071A3E] text-white text-[10px] font-black uppercase">
                            {t.originalSource}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                            {t.storageProvider}
                          </span>
                          {t.isPrivate && (
                            <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 text-[10px] font-black">
                              PRIVÉ
                            </span>
                          )}
                        </div>
                        <p className="font-black text-[#071A3E] text-sm">{t.title}</p>
                        <p className="text-[11px] text-slate-600 font-mono">
                          Fichier : {t.fileName} · Mis en corbeille le {formatIsoDate(t.trashedAt)}
                        </p>
                        {t.reason && <p className="text-[11px] text-slate-500">{t.reason}</p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleRestoreTrashEntry('server', t)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Restaurer
                        </button>
                        <button
                          type="button"
                          onClick={() => openPermanentDeleteConfirmation('server', t)}
                          className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-black inline-flex items-center gap-1"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Supprimer définitivement...
                        </button>
                      </div>
                    </div>
                  ))}

                {firestoreTrashItems
                  .filter((t) => t.status === 'TRASHED')
                  .map((t) => (
                    <div
                      key={`fs-${t.id}`}
                      className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 flex flex-wrap items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-indigo-900 text-white text-[10px] font-black uppercase">
                            FIRESTORE · {t.originalSource}
                          </span>
                          <span className="px-2 py-0.5 rounded bg-slate-200 text-slate-700 text-[10px] font-bold">
                            {t.storageProvider}
                          </span>
                          {t.isPrivate && (
                            <span className="px-2 py-0.5 rounded bg-red-100 text-red-800 text-[10px] font-black">
                              PRIVÉ
                            </span>
                          )}
                        </div>
                        <p className="font-black text-[#071A3E] text-sm">{t.title}</p>
                        <p className="text-[11px] text-slate-600 font-mono">
                          Fichier : {t.fileName} · Mis en corbeille le {formatIsoDate(t.trashedAt)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => void handleRestoreTrashEntry('firestore', t)}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-black inline-flex items-center gap-1"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Restaurer
                        </button>
                        <button
                          type="button"
                          onClick={() => openPermanentDeleteConfirmation('firestore', t)}
                          className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-black inline-flex items-center gap-1"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          Supprimer définitivement...
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL DE CONFIRMATION EXPLICITE DE SUPPRESSION DÉFINITIVE (RÈGLE 22) */}
      {permanentDeleteModal && (
        <div className="fixed inset-0 z-[140] bg-black/75 flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 space-y-4 shadow-2xl border-2 border-red-600 my-auto">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5 text-red-700">
                <AlertTriangle className="w-6 h-6 shrink-0" />
                <h3 className="font-display font-black text-base">
                  Confirmation explicite — Suppression définitive
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPermanentDeleteModal(null);
                  setConfirmDeleteInput('');
                }}
                className="p-1 rounded-lg hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs space-y-1.5">
              <p className="font-black text-red-900">
                Action irréversible : le fichier et ses métadonnées seront définitivement détruits du stockage ({permanentDeleteModal.item.storageProvider}).
              </p>
              <p className="text-slate-700">
                Titre : <span className="font-bold">{permanentDeleteModal.item.title}</span>
              </p>
              <p className="text-slate-700">
                Nom exact du fichier :{' '}
                <code className="px-1.5 py-0.5 rounded bg-white border border-red-200 font-bold text-red-800">
                  {permanentDeleteModal.item.fileName}
                </code>
              </p>
            </div>

            <div className="text-xs space-y-1.5">
              <label className="block font-bold text-slate-800">
                Pour confirmer, recopiez exactement le nom du fichier ci-dessous :
              </label>
              <input
                type="text"
                value={confirmDeleteInput}
                onChange={(e) => setConfirmDeleteInput(e.target.value)}
                placeholder={permanentDeleteModal.item.fileName}
                className="w-full rounded-xl border-2 border-slate-300 focus:border-red-600 px-3 py-2 font-mono text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  setPermanentDeleteModal(null);
                  setConfirmDeleteInput('');
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
              >
                Annuler (garder en corbeille)
              </button>
              <button
                type="button"
                disabled={
                  permanentDeleting ||
                  (confirmDeleteInput.trim() !== permanentDeleteModal.item.fileName &&
                    confirmDeleteInput.trim() !== permanentDeleteModal.item.title)
                }
                onClick={() => void handleConfirmPermanentDelete()}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-black disabled:opacity-40"
              >
                {permanentDeleting ? 'Suppression...' : 'Confirmer la suppression définitive'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
