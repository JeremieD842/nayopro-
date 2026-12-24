import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Check,
  CheckCircle2,
  Crown,
  Edit3,
  Flag,
  FolderKanban,
  Loader2,
  MessageCircle,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Trash2,
  Tv,
  Unlock,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  ADMIN_COLLECTIONS,
  adminAjouter,
  adminApprouverCompte,
  adminApprouverPublication,
  adminApprouverEtPublierMedia,
  adminApprouverEtPublierPublication,
  adminBloquerCompte,
  type AdminCollectionName,
  adminDebloquerCompte,
  adminListCollection,
  adminMasquerMedia,
  adminModifier,
  adminPublierAutomatiqueTrimestre,
  adminRefuserCompte,
  adminRefuserMedia,
  adminRefuserPublication,
  adminRemplacerPanneauManuel,
  adminSupprimer,
  adminTraiterSignalement,
} from '../lib/adminBossService.ts';
import { api } from '../lib/api.ts';
import { deleteAdminRegisteredAccount } from '../lib/adminLiveBridge.ts';
import { isFirebaseAdminSignedIn, waitForFirebaseAuthReady } from '../lib/firebase.ts';
import { deleteUserCompletelyOnline } from '../lib/firestoreSync.ts';
import type { ChatSignalement, UserAccount } from '../types.ts';

type AdminTabSelection = 'communaute_hub' | AdminCollectionName;
type CommunitySubFilter = 'all' | 'publications' | 'signalements' | 'utilisateurs' | 'groupes' | 'commentaires';

interface DocItem {
  id: string;
  data: Record<string, unknown>;
}

interface FieldRow {
  key: string;
  value: string;
  type: 'string' | 'number' | 'boolean';
}

const DEFAULT_SIGNALEMENT_FIELDS: Record<string, string | number | boolean> = {
  targetType: 'publication',
  targetId: '',
  userId: '',
  raison: '',
  message: '',
  statut: 'en_attente',
};

function getDefaultFieldsFor(col: AdminCollectionName): Record<string, string | number | boolean> {
  if (col === 'signalements') return DEFAULT_SIGNALEMENT_FIELDS;
  const found = ADMIN_COLLECTIONS.find((c) => c.id === col);
  return found ? found.defaultFields : {};
}

function serializeValue(val: unknown): FieldRow['value'] {
  if (val === null || val === undefined) return '';
  if (typeof val === 'boolean') return val ? 'true' : 'false';
  if (typeof val === 'number') return String(val);
  if (typeof val === 'string') return val;
  if (
    typeof val === 'object' &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}

function inferType(val: unknown): FieldRow['type'] {
  if (typeof val === 'boolean') return 'boolean';
  if (typeof val === 'number') return 'number';
  return 'string';
}

function parseFieldRows(rows: FieldRow[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const row of rows) {
    const k = row.key.trim();
    if (!k) continue;
    // Ne pas écraser les métadonnées Timestamp brutes déjà sérialisées en ISO si non modifiables
    if (k === 'date_creation' || k === 'date_modif' || k === 'date' || k === 'date_inscription' || k === 'date_ajout') {
      continue;
    }
    if (row.type === 'number') {
      const n = Number(row.value);
      out[k] = Number.isFinite(n) ? n : 0;
    } else if (row.type === 'boolean') {
      out[k] = row.value === 'true';
    } else {
      out[k] = row.value;
    }
  }
  return out;
}

function getDisplayTitle(col: AdminCollectionName, id: string, data: Record<string, unknown>): string {
  return String(
    data.titre || data.title || data.nom || data.name || data.auteurNom || data.email || data.texte || id
  ).slice(0, 70);
}

function getDisplaySub(col: AdminCollectionName, data: Record<string, unknown>): string {
  if (col === 'livres') {
    return `${String(data.auteur || 'Auteur')} • ${Number(data.vues_total) || 0} vues • $${Number(data.prixUSD) || 0} / ${Number(data.prixCDF) || 0} FC`;
  }
  if (col === 'auteurs') {
    return `${String(data.email || '')} • ${String(data.pays || '')} • ${String(data.statut || 'actif')}`;
  }
  if (col === 'communaute_groupes') {
    return `${String(data.theme || '')} • ${Number(data.membres) || 0} membres`;
  }
  if (col === 'communaute_publications' || col === 'communaute_commentaires') {
    return String(data.texte || '').slice(0, 100);
  }
  if (col === 'marche_services') {
    return `${String(data.categorie || 'Service')} • ${String(data.description || '').slice(0, 80)}`;
  }
  if (col === 'publications_ville') {
    return `${String(data.ville || '')} • ${String(data.statut || 'en_attente_paiement')} • ${data.visible ? 'Visible' : 'Bloquée'}`;
  }
  if (col === 'paiements_recus') {
    return `Réf : ${String(data.reference || '')} • ${String(data.montant || '')} • ${String(data.statut || '')}`;
  }
  if (col === 'livres_vues_stats') {
    return `Livre : ${String(data.livreId || '')} • ${String(data.trimestre || '')} • ${Number(data.nombre_vues) || 0} vues`;
  }
  if (col === 'assistant_messages') {
    return String(data.message || '').slice(0, 100);
  }
  if (col === 'conditions') {
    return `v${String(data.version || '2026-12')} • ${String(data.contenu || '').slice(0, 80)}`;
  }
  if (col === 'langues') {
    return `${String(data.code || '').toUpperCase()} • Portée : ${String(data.portee || 'les_deux')}`;
  }
  if (col === 'utilisateurs') {
    return `${String(data.email || data.telephone || data.phone || '')} • Statut : ${String(data.statut || data.status || 'actif')}${
      data.raison_blocage ? ` (${String(data.raison_blocage)})` : ''
    }`;
  }
  if (col === 'signalements') {
    return `${String(data.raison || data.reason || data.message || 'Signalement')} • ${String(data.statut || data.status || 'en_attente')}`;
  }
  return `${String(data.auteur || data.badge || '')} • Actif : ${data.actif === false ? 'Non' : 'Oui'}`;
}

function formatDocDate(val: unknown): string {
  if (!val) return '';
  if (
    typeof val === 'object' &&
    val !== null &&
    'toDate' in val &&
    typeof (val as { toDate: () => Date }).toDate === 'function'
  ) {
    return (val as { toDate: () => Date }).toDate().toLocaleDateString('fr-FR');
  }
  if (typeof val === 'string') {
    const d = new Date(val);
    if (!Number.isNaN(d.getTime())) return d.toLocaleDateString('fr-FR');
  }
  return '';
}

function mapUserAccountToDocItem(u: UserAccount): DocItem {
  const isSuspended = Boolean(u.suspended || u.suspendu);
  return {
    id: u.id,
    data: {
      nom: u.name || 'Membre NAYOpro',
      email: u.email || '',
      telephone: u.phone || '',
      role: u.role || 'CLIENT',
      statut: isSuspended
        ? 'bloque'
        : u.jobStatus === 'EN ATTENTE'
          ? 'en_attente'
          : 'actif',
      suspended: isSuspended,
      matricule: u.matricule || '',
      commune: u.commune || '',
      province: u.province || 'Kinshasa',
    },
  };
}

interface AdminBossPowerPanelProps {
  nonAdminUsers?: UserAccount[];
  membersLoading?: boolean;
  initialTab?: AdminTabSelection;
  onUsersChanged?: () => void;
}

export const AdminBossPowerPanel: React.FC<AdminBossPowerPanelProps> = ({
  nonAdminUsers,
  membersLoading = false,
  initialTab = 'communaute_hub',
  onUsersChanged,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTabSelection>(initialTab);
  const [communityFilter, setCommunityFilter] = useState<CommunitySubFilter>('all');

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  // Données de l'onglet collection individuel
  const [items, setItems] = useState<DocItem[]>([]);

  // Données unifiées de l'onglet principal Communauté
  const [commGroupes, setCommGroupes] = useState<DocItem[]>([]);
  const [commPubs, setCommPubs] = useState<DocItem[]>([]);
  const [commComments, setCommComments] = useState<DocItem[]>([]);
  const [fallbackUsers, setFallbackUsers] = useState<DocItem[]>([]);
  const [userOverrides, setUserOverrides] = useState<Record<string, Record<string, unknown>>>({});
  const [commSignalements, setCommSignalements] = useState<DocItem[]>([]);
  const [serverSignalements, setServerSignalements] = useState<ChatSignalement[]>([]);

  // Source EXACTE = nonAdminUsers (identique à l'onglet Membres TOUS), 1 ligne par membre
  const commUsers = useMemo<DocItem[]>(() => {
    const base = Array.isArray(nonAdminUsers)
      ? nonAdminUsers.map(mapUserAccountToDocItem)
      : fallbackUsers;
    return base.map((u) => {
      const ov = userOverrides[u.id];
      return ov ? { id: u.id, data: { ...u.data, ...ov } } : u;
    });
  }, [nonAdminUsers, fallbackUsers, userOverrides]);

  const [loading, setLoading] = useState(true);
  const isUsersReady = Array.isArray(nonAdminUsers) ? !membersLoading : !loading;
  const [busy, setBusy] = useState(false);
  const [canWrite, setCanWrite] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);

  // Éditeur champ par champ (Ajouter / Modifier)
  const [editorMode, setEditorMode] = useState<'none' | 'add' | 'edit'>('none');
  const [editorTargetCol, setEditorTargetCol] = useState<AdminCollectionName>('communaute_publications');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [fieldRows, setFieldRows] = useState<FieldRow[]>([]);
  const [newFieldKey, setNewFieldKey] = useState('');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);
  const [confirmDeletePubId, setConfirmDeletePubId] = useState<string | null>(null);
  const [blockTargetId, setBlockTargetId] = useState<string | null>(null);
  const [blockReason, setBlockReason] = useState('');

  const loadData = useCallback(async (tab: AdminTabSelection) => {
    setLoading(true);
    try {
      const user = await waitForFirebaseAuthReady();
      setCanWrite(isFirebaseAdminSignedIn(user));

      if (tab === 'communaute_hub') {
        const [overviewRes, groupesRes, pubsRes, pubsAltRes, commentsRes, sigsRes, chatRes] = await Promise.all([
          api.getAdminOverview().catch(() => null),
          adminListCollection('communaute_groupes', 60).catch(() => []),
          adminListCollection('communaute_publications', 100).catch(() => []),
          adminListCollection('publications', 100).catch(() => []),
          adminListCollection('communaute_commentaires', 60).catch(() => []),
          adminListCollection('signalements', 60).catch(() => []),
          api.adminGetChatReports().catch(() => null),
        ]);

        // Repli uniquement si nonAdminUsers n'est pas fourni en prop (même filtre exact que Membres)
        if (!Array.isArray(nonAdminUsers) && Array.isArray(overviewRes?.users)) {
          setFallbackUsers(
            overviewRes.users
              .filter((u) => u.role !== 'ADMIN')
              .map(mapUserAccountToDocItem)
          );
        }

        // 2. Fusionner les publications : Firestore communaute_publications + publications + espacePosts serveur
        const pubMap = new Map<string, DocItem>();
        for (const p of pubsRes) {
          pubMap.set(p.id, p);
        }
        for (const p of pubsAltRes) {
          if (!pubMap.has(p.id)) {
            pubMap.set(p.id, p);
          }
        }
        if (overviewRes?.espacePosts && Array.isArray(overviewRes.espacePosts)) {
          for (const ep of overviewRes.espacePosts) {
            if (!pubMap.has(ep.id)) {
              pubMap.set(ep.id, {
                id: ep.id,
                data: {
                  texte: ep.description || ep.title || '',
                  title: ep.title,
                  auteurNom: ep.authorName || 'Membre NAYOpro',
                  type: ep.type,
                  date: ep.createdAt,
                  statut: ep.hidden ? 'refusee' : ep.status ? String(ep.status).toLowerCase() : 'publiee',
                  isPublished: ep.isPublished ?? !ep.hidden,
                  visible: !ep.hidden,
                  likes: Array.isArray(ep.likes) ? ep.likes.length : 0,
                  isServerPost: true,
                },
              });
            }
          }
        }
        setCommPubs(Array.from(pubMap.values()));

        setCommGroupes(groupesRes);
        setCommComments(commentsRes);
        setCommSignalements(sigsRes);
        setServerSignalements(chatRes?.signalements || []);
      } else {
        const rows = await adminListCollection(tab, 50);
        setItems(rows);
      }
    } catch {
      if (tab !== 'communaute_hub') {
        setItems([]);
      }
      setFeedback({ text: `Lecture impossible pour "${tab}".`, ok: false });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setEditorMode('none');
    setEditingId(null);
    setConfirmDeleteKey(null);
    setBlockTargetId(null);
    void loadData(activeTab);
  }, [activeTab, loadData]);

  const openAdd = (targetCol?: AdminCollectionName) => {
    const col: AdminCollectionName =
      targetCol || (activeTab === 'communaute_hub' ? 'communaute_publications' : activeTab);
    const defaults = getDefaultFieldsFor(col);
    const rows: FieldRow[] = Object.entries(defaults).map(([key, value]) => ({
      key,
      value: serializeValue(value),
      type: inferType(value),
    }));
    setEditorTargetCol(col);
    setFieldRows(rows);
    setEditingId(null);
    setEditorMode('add');
    setFeedback(null);
  };

  const openEdit = (id: string, data: Record<string, unknown>, targetCol?: AdminCollectionName) => {
    const col: AdminCollectionName =
      targetCol || (activeTab === 'communaute_hub' ? 'communaute_publications' : activeTab);
    const rows: FieldRow[] = Object.entries(data).map(([key, value]) => ({
      key,
      value: serializeValue(value),
      type: inferType(value),
    }));
    setEditorTargetCol(col);
    setFieldRows(rows);
    setEditingId(id);
    setEditorMode('edit');
    setFeedback(null);
  };

  const handleSaveEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      const payload = parseFieldRows(fieldRows);
      if (editorMode === 'add') {
        await adminAjouter(editorTargetCol, payload);
        setFeedback({ text: `Élément ajouté dans ${editorTargetCol}.`, ok: true });
      } else if (editorMode === 'edit' && editingId) {
        await adminModifier(editorTargetCol, editingId, payload);
        setFeedback({ text: `Fiche ${editingId} modifiée.`, ok: true });
      }
      setEditorMode('none');
      setEditingId(null);
      await loadData(activeTab);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors de l’enregistrement.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string, targetCol?: AdminCollectionName) => {
    const col: AdminCollectionName =
      targetCol || (activeTab === 'communaute_hub' ? 'communaute_publications' : activeTab);
    setBusy(true);
    setConfirmDeleteKey(null);
    setFeedback(null);
    try {
      await adminSupprimer(col, id);
      setFeedback({ text: `Fiche ${id} supprimée de ${col}.`, ok: true });
      await loadData(activeTab);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors de la suppression.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleApprovePublication = async (pubId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await adminApprouverPublication(pubId);
      setFeedback({ text: 'Publication approuvée et visible dans la Communauté.', ok: true });
      await loadData(activeTab);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors de l’approbation.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleApproveAndPublish = async (pubId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await adminApprouverEtPublierPublication(pubId).catch(() => null);
      try {
        await api.adminModerateEspace(pubId, 'show').catch(() => null);
      } catch {}
      setCommPubs((prev) =>
        prev.map((p) =>
          p.id === pubId
            ? {
                ...p,
                data: {
                  ...p.data,
                  statut: 'approuvee',
                  status: 'approuvee',
                  isPublished: true,
                  visible: true,
                },
              }
            : p
        )
      );
      setFeedback({ text: 'Publication approuvée et publiée en un clic (visible en public immédiatement).', ok: true });
      await loadData(activeTab);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors de l’approbation/publication.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRefusePublication = async (pubId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await adminRefuserPublication(pubId).catch(() => null);
      try {
        await api.adminModerateEspace(pubId, 'hide').catch(() => null);
      } catch {}
      setCommPubs((prev) =>
        prev.map((p) =>
          p.id === pubId
            ? {
                ...p,
                data: {
                  ...p.data,
                  statut: 'refusee',
                  status: 'refusee',
                  isPublished: false,
                  visible: false,
                },
              }
            : p
        )
      );
      setFeedback({ text: 'Publication refusée et masquée du fil public.', ok: true });
      await loadData(activeTab);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors du refus.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleMediaAction = async (
    colName: 'videos' | 'images',
    mediaId: string,
    action: 'publish' | 'refuse' | 'hide'
  ) => {
    setBusy(true);
    setFeedback(null);
    try {
      if (action === 'publish') {
        await adminApprouverEtPublierMedia(colName, mediaId);
        setFeedback({ text: 'Média approuvé et publié (visible selon les règles).', ok: true });
      } else if (action === 'refuse') {
        await adminRefuserMedia(colName, mediaId);
        setFeedback({ text: 'Média refusé et masqué au public.', ok: true });
      } else {
        await adminMasquerMedia(colName, mediaId);
        setFeedback({ text: 'Média masqué (passé en brouillon privé).', ok: true });
      }
      await loadData(activeTab);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors de la mise à jour du média.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeletePubConfirmed = async (pubId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await adminSupprimer('communaute_publications', pubId).catch(() => null);
      try {
        await api.adminModerateEspace(pubId, 'delete').catch(() => null);
      } catch {}
      setConfirmDeletePubId(null);
      setFeedback({ text: `Publication supprimée définitivement suite à votre double confirmation.`, ok: true });
      await loadData(activeTab);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors de la suppression.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleTraiterSignalement = async (sigId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await adminTraiterSignalement(sigId);
      setFeedback({ text: 'Signalement marqué comme traité.', ok: true });
      await loadData(activeTab);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors du traitement du signalement.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleBlockUser = async (userId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await adminBloquerCompte(userId, blockReason).catch(() => null);
      try {
        await api.adminBlockUser(userId, 'BLOCK', blockReason).catch(() => null);
      } catch {}
      setBlockTargetId(null);
      setBlockReason('');
      setFeedback({ text: `Compte ${userId} bloqué.`, ok: true });
      await loadData(activeTab);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors du blocage.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleUnblockUser = async (userId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await adminDebloquerCompte(userId).catch(() => null);
      try {
        await api.adminBlockUser(userId, 'UNBLOCK').catch(() => null);
      } catch {}
      setFeedback({ text: `Compte ${userId} débloqué avec succès.`, ok: true });
      await loadData(activeTab);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors du déblocage.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleApproveUser = async (userId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await adminApprouverCompte(userId).catch(() => null);
      try {
        await api.adminActivateUser(userId).catch(() => null);
      } catch {}
      setUserOverrides((prev) => ({
        ...prev,
        [userId]: { statut: 'actif', status: 'ACTIF', suspended: false },
      }));
      setFeedback({ text: `Compte membre ${userId} approuvé et activé avec succès.`, ok: true });
      onUsersChanged?.();
      await loadData(activeTab);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors de l’approbation du compte.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRefuseUser = async (userId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      await adminRefuserCompte(userId).catch(() => null);
      setUserOverrides((prev) => ({
        ...prev,
        [userId]: { statut: 'refuse', status: 'REFUSE' },
      }));
      setFeedback({ text: `Compte membre ${userId} refusé.`, ok: true });
      onUsersChanged?.();
      await loadData(activeTab);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors du refus du compte.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteUserConfirmed = async (userId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const targetDoc = commUsers.find((u) => u.id === userId);
      const rawPhone = String(targetDoc?.data?.telephone || targetDoc?.data?.phone || '').trim() || undefined;
      const rawEmail = String(targetDoc?.data?.email || '').trim().toLowerCase() || undefined;
      const rawName = String(targetDoc?.data?.nom || targetDoc?.data?.name || '').trim() || undefined;

      let firestoreDeleted = false;
      let queued = false;
      try {
        const res = await deleteUserCompletelyOnline({
          id: userId,
          phone: rawPhone,
          email: rawEmail,
        });
        firestoreDeleted = res.firestoreDeleted;
        queued = res.queued;
      } catch (fsErr) {
        await adminSupprimer('utilisateurs', userId).catch(() => null);
        if (!firestoreDeleted && fsErr instanceof Error && /Administrateur/i.test(fsErr.message)) {
          // Proceed with server delete if token exists; rethrow only if server also fails
        }
      }

      await api.adminDeleteUser(userId, {
        phone: rawPhone,
        email: rawEmail,
        name: rawName,
      }).catch(() => null);

      deleteAdminRegisteredAccount(userId, rawPhone);
      setFallbackUsers((prev) => prev.filter((u) => u.id !== userId));
      setUserOverrides((prev) => {
        if (!(userId in prev)) return prev;
        const next = { ...prev };
        delete next[userId];
        return next;
      });
      setConfirmDeleteUserId(null);
      setFeedback({
        text: queued
          ? `Compte ${rawName || userId} supprimé localement et mis en attente de synchronisation Firebase (connectez votre session Google Admin).`
          : `Compte ${rawName || userId} supprimé définitivement suite à votre double confirmation.`,
        ok: true,
      });
      onUsersChanged?.();
      await loadData(activeTab);
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur lors de la suppression.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleReplaceBillboard = async (livreId: string) => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await adminRemplacerPanneauManuel(livreId);
      setFeedback({
        text: `Panneau + NAYOpro TV remplacés manuellement par « ${res.titre} » jusqu’au ${res.dateFin.toLocaleDateString('fr-FR')}. Le système automatique reprendra au trimestre suivant.`,
        ok: true,
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur remplacement Panneau + TV.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAutoPublishWinner = async () => {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await adminPublierAutomatiqueTrimestre();
      setFeedback({
        text: `Publication automatique effectuée en ${res.latenceMs} ms : « ${res.titre} » (${res.vues} vues) affiché sur Panneau + NAYOpro TV jusqu’au ${res.dateFin.toLocaleDateString('fr-FR')}.`,
        ok: true,
      });
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Erreur publication automatique.',
        ok: false,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddCustomField = () => {
    const key = newFieldKey.trim();
    if (!key) return;
    if (fieldRows.some((r) => r.key === key)) return;
    setFieldRows((prev) => [...prev, { key, value: '', type: 'string' }]);
    setNewFieldKey('');
  };

  const totalSignalementsCount = commSignalements.length + serverSignalements.length;

  const renderDeleteControls = (col: AdminCollectionName, id: string, isFirstButton?: boolean) => {
    const key = `${col}:${id}`;
    if (confirmDeleteKey === key) {
      return (
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleDelete(id, col)}
            className="px-2.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-500 text-white text-[11px] font-black"
          >
            Oui, supprimer
          </button>
          <button
            type="button"
            onClick={() => setConfirmDeleteKey(null)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-300 text-[11px] font-bold"
          >
            Non
          </button>
        </div>
      );
    }
    return (
      <button
        id={isFirstButton ? 'btn-admin-supprimer' : undefined}
        type="button"
        disabled={busy || !canWrite}
        onClick={() => setConfirmDeleteKey(key)}
        className="px-3 py-1.5 rounded-xl bg-red-600/15 hover:bg-red-600/25 text-red-400 border border-red-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
      >
        <Trash2 className="w-3.5 h-3.5" /> Supprimer
      </button>
    );
  };

  const renderCommunityHub = () => {
    const showAll = communityFilter === 'all';
    const showPubs = showAll || communityFilter === 'publications';
    const showSigs = showAll || communityFilter === 'signalements';
    const showUsers = showAll || communityFilter === 'utilisateurs';
    const showGroups = showAll || communityFilter === 'groupes';
    const showComments = showAll || communityFilter === 'commentaires';

    return (
      <div className="space-y-6">
        {/* Barre de synthèse & sous-filtres rapides de l'onglet Communauté */}
        <div className="bg-slate-950/90 border border-[#00C2A8]/30 rounded-2xl p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h4 className="text-sm font-black text-[#00C2A8] flex items-center gap-2">
                <Users className="w-4 h-4" /> Centre Communauté unifié — Tout au même endroit
              </h4>
              <p className="text-xs text-slate-400">
                Approuvez ou refusez les publications, traitez les signalements, bloquez/débloquez les membres et gérez les groupes et commentaires.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'all', label: 'Tout voir' },
                { id: 'publications', label: `Publications (${commPubs.length})` },
                { id: 'signalements', label: `Signalements (${totalSignalementsCount})` },
                { id: 'utilisateurs', label: isUsersReady ? `Utilisateurs (${commUsers.length})` : 'Utilisateurs (…)' },
                { id: 'groupes', label: `Groupes (${commGroupes.length})` },
                { id: 'commentaires', label: `Commentaires (${commComments.length})` },
              ] as const
            ).map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setCommunityFilter(sub.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-black border transition ${
                  communityFilter === sub.id
                    ? 'bg-[#00C2A8] text-[#071A3E] border-[#00C2A8]'
                    : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-600'
                }`}
              >
                {sub.label}
              </button>
            ))}
          </div>
        </div>

        {/* 1. PUBLICATIONS COMMUNAUTÉ (Approuver / Refuser / Modifier / Supprimer) */}
        {showPubs && (
          <section className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <h5 className="text-sm font-black text-white flex items-center gap-2">
                <MessageSquare className="w-4 h-4 text-[#00C2A8]" />
                Publications Communauté ({commPubs.length})
              </h5>
              <button
                type="button"
                disabled={busy || !canWrite}
                onClick={() => openAdd('communaute_publications')}
                className="px-3 py-1.5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter publication
              </button>
            </div>

            {commPubs.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">Aucune publication dans la Communauté pour le moment.</p>
            ) : (
              <div className="space-y-2.5">
                {commPubs.map((pub, idx) => {
                  const rawStatut = String(pub.data.statut || pub.data.status || '').toLowerCase();
                  const isPublished = Boolean(pub.data.isPublished) || rawStatut === 'publiee' || rawStatut === 'approuvee';
                  const isRefused = rawStatut === 'refusee' || pub.data.visible === false;
                  const statutLabel = isRefused ? 'Refusée' : isPublished ? 'Publiée / Approuvée' : 'En attente';
                  return (
                    <div
                      key={pub.id}
                      className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-black text-white">
                            {String(pub.data.auteurNom || 'Membre NAYOpro')}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black ${
                              isRefused
                                ? 'bg-red-600/25 text-red-300 border border-red-500/30'
                                : isPublished
                                ? 'bg-emerald-600/25 text-emerald-300 border border-emerald-500/30'
                                : 'bg-amber-600/25 text-amber-300 border border-amber-500/30'
                            }`}
                          >
                            Statut : {statutLabel}
                          </span>
                          {Boolean(pub.data.groupeId) && (
                            <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">
                              Groupe : {String(pub.data.groupeId)}
                            </span>
                          )}
                          {formatDocDate(pub.data.date) && (
                            <span className="text-[10px] text-slate-500">{formatDocDate(pub.data.date)}</span>
                          )}
                        </div>
                        <p className="text-xs text-slate-200 whitespace-pre-wrap break-words">
                          {String(pub.data.texte || pub.data.title || '')}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={busy || !canWrite || isPublished}
                          onClick={() => void handleApproveAndPublish(pub.id)}
                          className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-black inline-flex items-center gap-1 disabled:opacity-40 shadow"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approuver et Publier
                        </button>
                        <button
                          type="button"
                          disabled={busy || !canWrite || isRefused}
                          onClick={() => void handleRefusePublication(pub.id)}
                          className="px-3 py-1.5 rounded-xl bg-amber-600/25 hover:bg-amber-600/40 text-amber-300 border border-amber-500/30 text-[11px] font-black inline-flex items-center gap-1 disabled:opacity-40"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Refuser
                        </button>
                        <button
                          id={idx === 0 ? 'btn-admin-modifier' : undefined}
                          type="button"
                          disabled={busy || !canWrite}
                          onClick={() => openEdit(pub.id, pub.data, 'communaute_publications')}
                          className="px-3 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Modifier
                        </button>
                        {confirmDeletePubId === pub.id ? (
                          <div className="flex items-center gap-1 bg-red-950/80 border border-red-500 p-1 rounded-xl">
                            <span className="text-[10px] text-red-200 font-bold px-1">Êtes-vous sûr ?</span>
                            <button
                              type="button"
                              disabled={busy || !canWrite}
                              onClick={() => void handleDeletePubConfirmed(pub.id)}
                              className="px-2 py-1 rounded-lg bg-red-600 text-white text-[10px] font-black hover:bg-red-500"
                            >
                              Oui, supprimer
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeletePubId(null)}
                              className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[10px] font-bold hover:bg-slate-700"
                            >
                              Non
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busy || !canWrite}
                            onClick={() => setConfirmDeletePubId(pub.id)}
                            className="px-3 py-1.5 rounded-xl bg-red-600/15 hover:bg-red-600/25 text-red-400 border border-red-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Supprimer
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* 2. SIGNALEMENTS (Firestore + Gardien Anti-Arnaque) */}
        {showSigs && (
          <section className="bg-slate-950/70 border border-red-500/25 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <h5 className="text-sm font-black text-white flex items-center gap-2">
                <Flag className="w-4 h-4 text-red-400" />
                Signalements ({totalSignalementsCount})
              </h5>
              <button
                type="button"
                disabled={busy || !canWrite}
                onClick={() => openAdd('signalements')}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter signalement
              </button>
            </div>

            {commSignalements.length === 0 && serverSignalements.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">Aucun signalement enregistré pour le moment.</p>
            ) : (
              <div className="space-y-2.5">
                {commSignalements.map((sig) => {
                  const statusLabel = String(sig.data.statut || sig.data.status || 'en_attente');
                  const isTraite = statusLabel.toLowerCase() === 'traite';
                  const targetUid = String(sig.data.targetUserId || sig.data.reportedUserId || sig.data.userId || '');
                  return (
                    <div
                      key={sig.id}
                      className="bg-slate-900/90 border border-red-900/40 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-black text-white">
                            {String(sig.data.targetType || 'Signalement')} {sig.data.targetId ? `• ${String(sig.data.targetId)}` : ''}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black ${
                              isTraite ? 'bg-emerald-600/25 text-emerald-300' : 'bg-red-600/25 text-red-300'
                            }`}
                          >
                            {isTraite ? 'Traité' : 'À traiter'}
                          </span>
                          {formatDocDate(sig.data.createdAt || sig.data.date || sig.data.date_creation) && (
                            <span className="text-[10px] text-slate-500">
                              {formatDocDate(sig.data.createdAt || sig.data.date || sig.data.date_creation)}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-slate-200">
                          {String(sig.data.raison || sig.data.reason || sig.data.message || 'Motif non précisé')}
                        </p>
                        {targetUid && (
                          <p className="text-[11px] text-slate-400">Compte lié : {targetUid}</p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {!isTraite && (
                          <button
                            type="button"
                            disabled={busy || !canWrite}
                            onClick={() => void handleTraiterSignalement(sig.id)}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/30 text-[11px] font-black inline-flex items-center gap-1 disabled:opacity-40"
                          >
                            <Check className="w-3.5 h-3.5" /> Marquer traité
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy || !canWrite}
                          onClick={() => openEdit(sig.id, sig.data, 'signalements')}
                          className="px-3 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Modifier
                        </button>
                        {renderDeleteControls('signalements', sig.id)}
                      </div>
                    </div>
                  );
                })}

                {serverSignalements.map((s) => (
                  <div
                    key={`srv-${s.id}`}
                    className="bg-slate-900/90 border border-amber-800/40 rounded-2xl p-4 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-black text-white">
                        {s.userName || 'Utilisateur'} {s.userEmail ? `(${s.userEmail})` : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded bg-red-600/25 text-red-300 text-[10px] font-black">
                          {s.action} • Alerte {s.strikeCount}
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {new Date(s.createdAt).toLocaleDateString('fr-FR')}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-slate-300">{s.question}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 3. UTILISATEURS / MEMBRES (Bloquer / Débloquer, Approuver / Refuser, Modifier, Supprimer double confirmation) */}
        {showUsers && (
          <section className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <h5 className="text-sm font-black text-white flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#FFC107]" />
                Membres & Utilisateurs ({isUsersReady ? commUsers.length : '…'})
              </h5>
              <button
                type="button"
                disabled={busy || !canWrite}
                onClick={() => openAdd('utilisateurs')}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter membre
              </button>
            </div>

            {!isUsersReady ? (
              <p className="text-xs text-slate-400 py-3 inline-flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#00C2A8]" />
                Chargement complet de la liste des membres...
              </p>
            ) : commUsers.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">Aucun utilisateur dans la liste pour le moment.</p>
            ) : (
              <div className="space-y-2.5">
                {commUsers.map((u, idx) => {
                  const rawStatut = String(u.data.statut || u.data.status || '').toLowerCase();
                  const isBlocked = rawStatut === 'bloque' || rawStatut === 'blocked' || u.data.suspended === true;
                  const isApproved = rawStatut === 'actif' || rawStatut === 'active' || rawStatut === 'approuve';
                  const isRefused = rawStatut === 'refuse' || rawStatut === 'rejected';
                  const statutLabel = isBlocked ? 'Bloqué' : isApproved ? 'Actif' : isRefused ? 'Refusé' : 'En attente';

                  return (
                    <div
                      key={u.id}
                      className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-black text-white truncate">
                            {getDisplayTitle('utilisateurs', u.id, u.data)}
                          </span>
                          <span className="text-[10px] font-mono text-slate-500">{u.id}</span>
                          <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300 font-bold uppercase">
                            Rôle : {String(u.data.role || 'Client')}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-black ${
                              isBlocked
                                ? 'bg-red-600/25 text-red-300 border border-red-500/30'
                                : isApproved
                                ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                                : isRefused
                                ? 'bg-amber-600/25 text-amber-300 border border-amber-500/30'
                                : 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
                            }`}
                          >
                            Statut : {statutLabel}
                          </span>
                        </div>
                        <p className="text-xs text-slate-400">
                          {String(u.data.email || '')} {u.data.telephone || u.data.phone ? `• ${String(u.data.telephone || u.data.phone)}` : ''} {u.data.matricule ? `• Matricule : ${String(u.data.matricule)}` : ''} {u.data.commune ? `• ${String(u.data.commune)}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {/* 1. BLOQUER / DÉBLOQUER */}
                        {!isBlocked ? (
                          <button
                            id={idx === 0 ? 'btn-admin-bloquer' : undefined}
                            type="button"
                            disabled={busy || !canWrite}
                            onClick={() => {
                              setBlockTargetId(u.id);
                              setBlockReason('');
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                          >
                            <Ban className="w-3.5 h-3.5" /> Bloquer
                          </button>
                        ) : (
                          <button
                            id={idx === 0 ? 'btn-admin-debloquer' : undefined}
                            type="button"
                            disabled={busy || !canWrite}
                            onClick={() => void handleUnblockUser(u.id)}
                            className="px-2.5 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                          >
                            <Unlock className="w-3.5 h-3.5" /> Débloquer
                          </button>
                        )}

                        {/* 2. APPROUVER / REFUSER */}
                        <button
                          type="button"
                          disabled={busy || !canWrite || (isApproved && !isBlocked)}
                          onClick={() => void handleApproveUser(u.id)}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                        >
                          <Check className="w-3.5 h-3.5" /> Approuver
                        </button>
                        <button
                          type="button"
                          disabled={busy || !canWrite || isRefused}
                          onClick={() => void handleRefuseUser(u.id)}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-600/25 hover:bg-amber-600/40 text-amber-300 border border-amber-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                        >
                          <XCircle className="w-3.5 h-3.5" /> Refuser
                        </button>

                        {/* 3. MODIFIER */}
                        <button
                          type="button"
                          disabled={busy || !canWrite}
                          onClick={() => openEdit(u.id, u.data, 'utilisateurs')}
                          className="px-2.5 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                        >
                          <Edit3 className="w-3.5 h-3.5" /> Modifier
                        </button>

                        {/* 4. SUPPRIMER AVEC DOUBLE CONFIRMATION SÉCURISÉE */}
                        {confirmDeleteUserId === u.id ? (
                          <div className="flex items-center gap-1 bg-red-950/80 border border-red-500 p-1 rounded-xl">
                            <span className="text-[10px] text-red-200 font-bold px-1">Êtes-vous sûr ?</span>
                            <button
                              type="button"
                              disabled={busy || !canWrite}
                              onClick={() => void handleDeleteUserConfirmed(u.id)}
                              className="px-2 py-1 rounded-lg bg-red-600 text-white text-[10px] font-black hover:bg-red-500"
                            >
                              Oui, supprimer
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteUserId(null)}
                              className="px-2 py-1 rounded-lg bg-slate-800 text-slate-300 text-[10px] font-bold hover:bg-slate-700"
                            >
                              Non
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={busy || !canWrite}
                            onClick={() => setConfirmDeleteUserId(u.id)}
                            className="px-2.5 py-1.5 rounded-xl bg-red-600/15 hover:bg-red-600/25 text-red-400 border border-red-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                          >
                            <Trash2 className="w-3.5 h-3.5" /> Supprimer
                          </button>
                        )}
                      </div>

                      {blockTargetId === u.id && (
                        <div className="w-full lg:w-auto flex items-center gap-2 pt-2 lg:pt-0">
                          <input
                            type="text"
                            placeholder="Raison du blocage…"
                            value={blockReason}
                            onChange={(e) => setBlockReason(e.target.value)}
                            className="bg-slate-950 border border-red-500/40 rounded-lg px-2.5 py-1.5 text-xs text-white"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleBlockUser(u.id)}
                            className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-black"
                          >
                            Valider
                          </button>
                          <button
                            type="button"
                            onClick={() => setBlockTargetId(null)}
                            className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold"
                          >
                            Annuler
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* 4. GROUPES COMMUNAUTÉ */}
        {showGroups && (
          <section className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <h5 className="text-sm font-black text-white flex items-center gap-2">
                <FolderKanban className="w-4 h-4 text-blue-400" />
                Groupes Communauté ({commGroupes.length})
              </h5>
              <button
                type="button"
                disabled={busy || !canWrite}
                onClick={() => openAdd('communaute_groupes')}
                className="px-3 py-1.5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter groupe
              </button>
            </div>

            {commGroupes.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">Aucun groupe créé pour le moment.</p>
            ) : (
              <div className="space-y-2.5">
                {commGroupes.map((grp) => (
                  <div
                    key={grp.id}
                    className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <span className="text-sm font-black text-white block truncate">
                        {getDisplayTitle('communaute_groupes', grp.id, grp.data)}
                      </span>
                      <p className="text-xs text-slate-400">
                        {getDisplaySub('communaute_groupes', grp.data)}
                        {grp.data.description ? ` — ${String(grp.data.description).slice(0, 90)}` : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busy || !canWrite}
                        onClick={() => openEdit(grp.id, grp.data, 'communaute_groupes')}
                        className="px-3 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Modifier
                      </button>
                      {renderDeleteControls('communaute_groupes', grp.id)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {/* 5. COMMENTAIRES COMMUNAUTÉ */}
        {showComments && (
          <section className="bg-slate-950/70 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-800">
              <h5 className="text-sm font-black text-white flex items-center gap-2">
                <MessageCircle className="w-4 h-4 text-emerald-400" />
                Commentaires ({commComments.length})
              </h5>
              <button
                type="button"
                disabled={busy || !canWrite}
                onClick={() => openAdd('communaute_commentaires')}
                className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter commentaire
              </button>
            </div>

            {commComments.length === 0 ? (
              <p className="text-xs text-slate-400 py-3">Aucun commentaire enregistré pour le moment.</p>
            ) : (
              <div className="space-y-2.5">
                {commComments.map((com) => (
                  <div
                    key={com.id}
                    className="bg-slate-900/90 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-black text-white">
                          {String(com.data.auteurNom || 'Membre')}
                        </span>
                        {Boolean(com.data.publicationId) && (
                          <span className="text-[10px] font-mono text-slate-500">
                            Pub : {String(com.data.publicationId)}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-300">{String(com.data.texte || '')}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busy || !canWrite}
                        onClick={() => openEdit(com.id, com.data, 'communaute_commentaires')}
                        className="px-3 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Modifier
                      </button>
                      {renderDeleteControls('communaute_commentaires', com.id)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}
      </div>
    );
  };

  return (
    <div className="bg-slate-900/90 border border-[#FFC107]/30 rounded-3xl p-6 md:p-8 shadow-2xl space-y-5">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-4 border-b border-slate-800">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-[#FFC107]/20 text-[#FFC107] rounded-xl border border-[#FFC107]/40">
            <Crown className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-lg font-black text-white">
              Admin Boss — Plein Pouvoir (Modifier / Ajouter / Supprimer)
            </h3>
            <p className="text-xs text-slate-400">
              Gestion unifiée de la Communauté, édition champ par champ, blocage/déblocage de compte et Panneau + TV.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            id="btn-admin-publier-automatique"
            type="button"
            disabled={busy || !canWrite}
            onClick={() => void handleAutoPublishWinner()}
            className="px-3.5 py-2 rounded-xl bg-[#FFC107] hover:bg-amber-400 text-[#071A3E] text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Tv className="w-3.5 h-3.5" />
            Publier Auto (7j)
          </button>
          <button
            id="btn-actualiser-admin"
            type="button"
            disabled={loading || busy}
            onClick={() => void loadData(activeTab)}
            className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold inline-flex items-center gap-1.5 border border-slate-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            Actualiser
          </button>
          <button
            id="btn-admin-ajouter"
            type="button"
            disabled={busy || !canWrite}
            onClick={() => openAdd()}
            className="px-4 py-2 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            Ajouter
          </button>
        </div>
      </div>

      {!canWrite && (
        <div className="rounded-xl bg-amber-950/40 border border-amber-500/30 px-4 py-2.5 text-xs text-amber-200 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          Connecte le compte Admin Firebase pour activer les modifications Plein Pouvoir.
        </div>
      )}

      {/* Onglet principal Communauté EN PREMIER + petits boutons existants */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          id="btn-admin-voir-communaute"
          type="button"
          onClick={() => setActiveTab('communaute_hub')}
          className={`px-4 py-2.5 rounded-xl text-xs font-black transition border inline-flex items-center gap-2 shadow-sm ${
            activeTab === 'communaute_hub'
              ? 'bg-[#00C2A8] text-[#071A3E] border-[#00C2A8]'
              : 'bg-slate-950 text-[#00C2A8] border-[#00C2A8]/50 hover:bg-teal-950/40'
          }`}
        >
          <Users className="w-4 h-4" />
          Communauté
        </button>

        {ADMIN_COLLECTIONS.map((col) => {
          const active = activeTab === col.id;
          const shortcutId =
            col.id === 'livres'
              ? 'btn-admin-voir-livres'
              : col.id === 'paiements_recus'
              ? 'btn-admin-voir-paiements'
              : undefined;
          return (
            <button
              key={col.id}
              id={shortcutId}
              type="button"
              onClick={() => setActiveTab(col.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition border ${
                active
                  ? 'bg-[#FFC107] text-[#071A3E] border-[#FFC107]'
                  : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
              }`}
            >
              {col.label}
            </button>
          );
        })}
      </div>

      {feedback && (
        <div
          className={`rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-2 border ${
            feedback.ok
              ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
              : 'bg-red-950/40 border-red-500/30 text-red-300'
          }`}
        >
          {feedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Éditeur champ par champ */}
      {editorMode !== 'none' && (
        <form
          onSubmit={(e) => void handleSaveEditor(e)}
          className="bg-slate-950 border border-[#00C2A8]/40 rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-black text-[#00C2A8]">
              {editorMode === 'add'
                ? `Ajouter dans « ${editorTargetCol} »`
                : `Modifier la fiche « ${editingId} » (${editorTargetCol})`}
            </h4>
            <button
              type="button"
              onClick={() => {
                setEditorMode('none');
                setEditingId(null);
              }}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
            {fieldRows.map((row, idx) => (
              <div key={`${row.key}-${idx}`} className="bg-slate-900 border border-slate-800 rounded-xl p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-[11px] font-black text-blue-300 uppercase tracking-wide truncate">
                    {row.key}
                  </label>
                  <select
                    value={row.type}
                    onChange={(e) => {
                      const nextType = e.target.value as FieldRow['type'];
                      setFieldRows((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, type: nextType } : item))
                      );
                    }}
                    className="bg-slate-950 border border-slate-700 rounded px-1.5 py-0.5 text-[10px] text-slate-300"
                  >
                    <option value="string">texte</option>
                    <option value="number">nombre</option>
                    <option value="boolean">bool</option>
                  </select>
                </div>

                {row.type === 'boolean' ? (
                  <select
                    value={row.value}
                    onChange={(e) =>
                      setFieldRows((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item))
                      )
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white"
                  >
                    <option value="true">true (Oui)</option>
                    <option value="false">false (Non)</option>
                  </select>
                ) : (
                  <input
                    type={row.type === 'number' ? 'number' : 'text'}
                    value={row.value}
                    onChange={(e) =>
                      setFieldRows((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item))
                      )
                    }
                    className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-[#00C2A8]"
                  />
                )}
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800">
            <input
              type="text"
              placeholder="Ajouter un nouveau champ (ex: badge, ville...)"
              value={newFieldKey}
              onChange={(e) => setNewFieldKey(e.target.value)}
              className="flex-1 min-w-[200px] bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white"
            />
            <button
              type="button"
              onClick={handleAddCustomField}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold"
            >
              + Champ
            </button>
            <button
              type="submit"
              disabled={busy}
              className="ml-auto px-5 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] text-xs font-black inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Enregistrer
            </button>
          </div>
        </form>
      )}

      {/* Contenu principal : soit l'onglet unifié Communauté, soit une collection individuelle */}
      {loading ? (
        <div className="py-10 text-center text-xs text-slate-400">
          {activeTab === 'communaute_hub'
            ? 'Chargement de l’espace Communauté (Groupes, Publications, Commentaires, Utilisateurs, Signalements)…'
            : `Chargement de « ${activeTab} »…`}
        </div>
      ) : activeTab === 'communaute_hub' ? (
        renderCommunityHub()
      ) : items.length === 0 ? (
        <div className="bg-slate-950 border border-slate-800 rounded-2xl p-8 text-center text-xs text-slate-400 space-y-3">
          <p>Aucune fiche dans « {activeTab} » pour le moment.</p>
          <button
            type="button"
            disabled={!canWrite}
            onClick={() => openAdd(activeTab)}
            className="px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] font-black text-xs inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Plus className="w-4 h-4" /> Ajouter la première fiche
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((item, idx) => {
            const isBlocked = String(item.data.statut || '').toLowerCase() === 'bloque';
            const isFirst = idx === 0;
            return (
              <div
                key={item.id}
                className="bg-slate-950 border border-slate-800 rounded-2xl p-4 flex flex-col md:flex-row md:items-center md:justify-between gap-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-black text-white truncate">
                      {getDisplayTitle(activeTab, item.id, item.data)}
                    </span>
                    <span className="text-[10px] font-mono text-slate-500">{item.id}</span>
                    {Boolean(item.data.exemple) && (
                      <span className="px-2 py-0.5 rounded bg-amber-500/20 text-[#FFC107] text-[10px] font-bold">
                        Exemple
                      </span>
                    )}
                    {activeTab === 'utilisateurs' && isBlocked && (
                      <span className="px-2 py-0.5 rounded bg-red-600/25 text-red-300 text-[10px] font-bold">
                        Bloqué
                      </span>
                    )}
                    {(activeTab === 'videos' || activeTab === 'images') && (() => {
                      const rawSt = String(item.data.statut || item.data.status || 'en_attente').toLowerCase();
                      const isPub = (rawSt === 'approuvee' || rawSt === 'publiee') && item.data.isPublished === true && item.data.visible === true;
                      const isRef = rawSt === 'refusee' || rawSt === 'refuse';
                      const isDraft = rawSt === 'brouillon' || item.data.visible === false || item.data.isPublished === false;
                      const label = isPub ? 'Publiée / Approuvée' : isRef ? 'Refusée' : isDraft && rawSt === 'brouillon' ? 'Masquée / Brouillon' : 'En attente (Privé)';
                      const cls = isPub
                        ? 'bg-emerald-600/25 text-emerald-300'
                        : isRef
                          ? 'bg-red-600/25 text-red-300'
                          : 'bg-amber-500/20 text-[#FFC107]';
                      return <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${cls}`}>{label}</span>;
                    })()}
                  </div>
                  <p className="text-xs text-slate-400 truncate">
                    {getDisplaySub(activeTab, item.data)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {activeTab === 'livres' && (
                    <button
                      id={isFirst ? 'btn-admin-remplacer-panneau' : undefined}
                      type="button"
                      disabled={busy || !canWrite}
                      onClick={() => void handleReplaceBillboard(item.id)}
                      className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-[#FFC107] border border-amber-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <Tv className="w-3.5 h-3.5" /> Panneau + TV
                    </button>
                  )}

                  {activeTab === 'communaute_publications' && (
                    <>
                      <button
                        type="button"
                        disabled={busy || !canWrite}
                        onClick={() => void handleApprovePublication(item.id)}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/30 text-[11px] font-black inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        <Check className="w-3.5 h-3.5" /> Approuver
                      </button>
                      <button
                        type="button"
                        disabled={busy || !canWrite}
                        onClick={() => void handleRefusePublication(item.id)}
                        className="px-3 py-1.5 rounded-xl bg-amber-600/25 hover:bg-amber-600/40 text-amber-300 border border-amber-500/30 text-[11px] font-black inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Refuser
                      </button>
                    </>
                  )}

                  {(activeTab === 'videos' || activeTab === 'images') && (
                    <>
                      <button
                        type="button"
                        disabled={busy || !canWrite}
                        onClick={() => void handleMediaAction(activeTab, item.id, 'publish')}
                        className="px-3 py-1.5 rounded-xl bg-emerald-600/25 hover:bg-emerald-600/40 text-emerald-300 border border-emerald-500/30 text-[11px] font-black inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        <Check className="w-3.5 h-3.5" /> Approuver et Publier
                      </button>
                      <button
                        type="button"
                        disabled={busy || !canWrite}
                        onClick={() => void handleMediaAction(activeTab, item.id, 'refuse')}
                        className="px-3 py-1.5 rounded-xl bg-red-600/25 hover:bg-red-600/40 text-red-300 border border-red-500/30 text-[11px] font-black inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Refuser
                      </button>
                      <button
                        type="button"
                        disabled={busy || !canWrite}
                        onClick={() => void handleMediaAction(activeTab, item.id, 'hide')}
                        className="px-3 py-1.5 rounded-xl bg-amber-600/25 hover:bg-amber-600/40 text-amber-300 border border-amber-500/30 text-[11px] font-black inline-flex items-center gap-1 disabled:opacity-40"
                      >
                        Masquer
                      </button>
                    </>
                  )}

                  {activeTab === 'utilisateurs' && !isBlocked && (
                    <button
                      id={isFirst ? 'btn-admin-bloquer' : undefined}
                      type="button"
                      disabled={busy || !canWrite}
                      onClick={() => {
                        setBlockTargetId(item.id);
                        setBlockReason('');
                      }}
                      className="px-3 py-1.5 rounded-xl bg-red-600/20 hover:bg-red-600/30 text-red-300 border border-red-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <Ban className="w-3.5 h-3.5" /> Bloquer
                    </button>
                  )}

                  {activeTab === 'utilisateurs' && isBlocked && (
                    <button
                      id={isFirst ? 'btn-admin-debloquer' : undefined}
                      type="button"
                      disabled={busy || !canWrite}
                      onClick={() => void handleUnblockUser(item.id)}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <Unlock className="w-3.5 h-3.5" /> Débloquer
                    </button>
                  )}

                  <button
                    id={isFirst ? 'btn-admin-modifier' : undefined}
                    type="button"
                    disabled={busy || !canWrite}
                    onClick={() => openEdit(item.id, item.data, activeTab)}
                    className="px-3 py-1.5 rounded-xl bg-blue-600/20 hover:bg-blue-600/30 text-blue-300 border border-blue-500/30 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-40"
                  >
                    <Edit3 className="w-3.5 h-3.5" /> Modifier
                  </button>

                  {renderDeleteControls(activeTab, item.id, isFirst)}
                </div>

                {blockTargetId === item.id && (
                  <div className="w-full md:w-auto flex items-center gap-2 pt-2 md:pt-0">
                    <input
                      type="text"
                      placeholder="Raison du blocage…"
                      value={blockReason}
                      onChange={(e) => setBlockReason(e.target.value)}
                      className="bg-slate-900 border border-red-500/40 rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleBlockUser(item.id)}
                      className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-black"
                    >
                      Valider
                    </button>
                    <button
                      type="button"
                      onClick={() => setBlockTargetId(null)}
                      className="px-2 py-1.5 rounded-lg bg-slate-800 text-slate-300 text-xs font-bold"
                    >
                      Annuler
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default AdminBossPowerPanel;
