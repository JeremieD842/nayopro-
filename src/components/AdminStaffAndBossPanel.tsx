import React, { useState, useEffect, useRef } from 'react';
import {
  ShieldCheck,
  Users,
  FileText,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Lock,
  Unlock,
  Send,
  Plus,
  Search,
  Eye,
  Check,
  X,
  RefreshCw,
  Award,
  Megaphone,
  Briefcase,
  Headphones,
  DollarSign,
  Calendar,
  Building,
  UserCheck,
  Download,
  Share2,
  FileBadge,
  Printer,
  Camera,
  Home,
  Store,
  Radio,
  User,
  Tv,
  Activity,
  BarChart3,
  Ban,
  ShieldAlert,
  Bot,
  Zap,
  TrendingUp,
  UserPlus,
  Edit3,
  Trash2,
} from 'lucide-react';
import { useLanguage, tx } from '../lib/i18n.tsx';
import { formatSpaced } from '../lib/currency.tsx';

export type StaffRole =
  | 'BOSS_ADMIN'
  | 'SECRETAIRE_PRINCIPALE'
  | 'SECRETAIRE_ADJOINTE'
  | 'RECEPTIONNISTE'
  | 'CHARGE_MARKETING'
  | 'DELEGUE_COMMERCIAL';

export interface VacantPost {
  id: string;
  title: string;
  location?: string;
  category: StaffRole | 'COMMERCIAL';
  status: 'VIDE' | 'OCCUPE' | 'DESACTIVE';
  assignedAgentName?: string;
  phone?: string;
}

const VACANT_POSTS_STORAGE_KEY = 'nayopro_admin_vacant_posts_v1';

const DEFAULT_VACANT_POSTS: VacantPost[] = [
  { id: 'vp-1', title: 'Délégué Commercial Lubumbashi', location: 'Lubumbashi', category: 'COMMERCIAL', status: 'VIDE' },
  { id: 'vp-2', title: 'Délégué Commercial Goma', location: 'Goma', category: 'COMMERCIAL', status: 'VIDE' },
  { id: 'vp-3', title: 'Délégué Commercial Matadi', location: 'Matadi', category: 'COMMERCIAL', status: 'VIDE' },
  { id: 'vp-4', title: 'Chargé de Marketing', location: 'Kinshasa HQ', category: 'CHARGE_MARKETING', status: 'VIDE' },
  { id: 'vp-5', title: 'Secrétaire Adjointe', location: 'Kinshasa HQ', category: 'SECRETAIRE_ADJOINTE', status: 'VIDE' },
  { id: 'vp-6', title: 'Réceptionniste 2', location: 'Kinshasa Accueil', category: 'RECEPTIONNISTE', status: 'VIDE' },
];

interface AdminStaffAndBossPanelProps {
  currentUserRole?: string;
  currentUserName?: string;
  onBossAction: (actionType: string, payload: any) => Promise<void> | void;
  onOpenSitePage?: (page: 'home' | 'experts' | 'market' | 'ciel-ouvert' | 'profile') => void;
  cielOuvertActive?: boolean;
}

export const AdminStaffAndBossPanel: React.FC<AdminStaffAndBossPanelProps> = ({
  currentUserRole,
}) => {
  const { lang } = useLanguage();
  const [activeRole] = useState<StaffRole>(
    currentUserRole === 'ADMIN' ? 'BOSS_ADMIN' : 'RECEPTIONNISTE'
  );

  const isBoss = activeRole === 'BOSS_ADMIN';

  const [vacantPosts, setVacantPosts] = useState<VacantPost[]>(() => {
    try {
      const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(VACANT_POSTS_STORAGE_KEY) : null;
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {}
    return DEFAULT_VACANT_POSTS;
  });

  useEffect(() => {
    try {
      localStorage.setItem(VACANT_POSTS_STORAGE_KEY, JSON.stringify(vacantPosts));
    } catch {}
  }, [vacantPosts]);

  const [hiringPostId, setHiringPostId] = useState<string | null>(null);
  const [hireAgentName, setHireAgentName] = useState('');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [showCreatePost, setShowCreatePost] = useState(false);
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostLocation, setNewPostLocation] = useState('Kinshasa HQ');
  const [newPostCategory, setNewPostCategory] = useState<VacantPost['category']>('COMMERCIAL');

  const [editingPost, setEditingPost] = useState<VacantPost | null>(null);

  const showNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? null : prev));
    }, 4500);
  };

  const handleFillVacantPost = (postId: string) => {
    if (!hireAgentName.trim()) return;
    setVacantPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, status: 'OCCUPE', assignedAgentName: hireAgentName.trim() } : p))
    );
    setHiringPostId(null);
    setHireAgentName('');
    showNotice('Poste pourvu et activé avec succès par le Boss !');
  };

  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostTitle.trim()) return;
    const created: VacantPost = {
      id: `vp-${Date.now()}`,
      title: newPostTitle.trim(),
      location: newPostLocation.trim() || 'Kinshasa',
      category: newPostCategory,
      status: 'VIDE',
    };
    setVacantPosts((prev) => [created, ...prev]);
    setNewPostTitle('');
    setNewPostLocation('Kinshasa HQ');
    setShowCreatePost(false);
    showNotice(`Poste « ${created.title} » créé et ajouté.`);
  };

  const handleSaveEditPost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPost || !editingPost.title.trim()) return;
    setVacantPosts((prev) =>
      prev.map((p) =>
        p.id === editingPost.id
          ? {
              ...editingPost,
              title: editingPost.title.trim(),
              location: (editingPost.location || '').trim(),
              assignedAgentName: (editingPost.assignedAgentName || '').trim(),
              phone: (editingPost.phone || '').trim(),
            }
          : p
      )
    );
    showNotice(`Poste « ${editingPost.title.trim()} » modifié avec succès.`);
    setEditingPost(null);
  };

  const handleTogglePostStatus = (post: VacantPost) => {
    const nextStatus: VacantPost['status'] =
      post.status === 'DESACTIVE'
        ? post.assignedAgentName
          ? 'OCCUPE'
          : 'VIDE'
        : 'DESACTIVE';
    setVacantPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, status: nextStatus } : p)));
    showNotice(nextStatus === 'DESACTIVE' ? `Poste « ${post.title} » désactivé.` : `Poste « ${post.title} » réactivé.`);
  };

  const handleDeletePost = (postId: string, title: string) => {
    setVacantPosts((prev) => prev.filter((p) => p.id !== postId));
    if (editingPost?.id === postId) setEditingPost(null);
    showNotice(`Poste « ${title} » supprimé.`);
  };

  return (
    <div className="space-y-6">
      {statusNotice && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-black flex items-center justify-between gap-2">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{statusNotice}</span>
          </span>
          <button type="button" onClick={() => setStatusNotice(null)} className="p-1 text-emerald-700 hover:bg-emerald-100 rounded-lg">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* SYSTÈMES AUTONOMES (3 PERSONNES VIRTUELLES) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-4">
        <h3 className="font-display font-black text-base text-[#071A3E] dark:text-white flex items-center gap-2">
          <Bot className="w-5 h-5 text-[#00C2A8]" />
          <span>Systèmes Autonomes Intégrés (Travail Gratuit &amp; H24)</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="p-4 rounded-2xl bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-700 space-y-2">
            <div className="flex items-center gap-2">
              <Headphones className="w-5 h-5 text-teal-600" />
              <h4 className="font-black text-xs text-teal-950 dark:text-teal-200">Chatbot Assistance H24</h4>
            </div>
            <p className="text-[11px] text-slate-700 dark:text-slate-300">
              Répond 24h/24, explique l'inscription, le paiement, le renouvellement et transmet les tickets complexes à la Secrétaire.
            </p>
            <span className="inline-block px-2 py-0.5 rounded bg-teal-600 text-white text-[10px] font-black">Actif 24/7</span>
          </div>

          <div className="p-4 rounded-2xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-700 space-y-2">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-red-600" />
              <h4 className="font-black text-xs text-red-950 dark:text-red-200">Anti-Fraude Automatique</h4>
            </div>
            <p className="text-[11px] text-slate-700 dark:text-slate-300">
              Détecte et bloque instantanément les références dupliquées (alerte "Arnaque") et les numéros créant plus de 10 comptes.
            </p>
            <span className="inline-block px-2 py-0.5 rounded bg-red-600 text-white text-[10px] font-black">Bouclier Actif</span>
          </div>

          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-700 space-y-2">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-amber-600" />
              <h4 className="font-black text-xs text-amber-950 dark:text-amber-200">Rapports Automatiques</h4>
            </div>
            <p className="text-[11px] text-slate-700 dark:text-slate-300">
              Génère en temps réel les bilans et rapports financiers et opérationnels du jour, de la semaine, du mois et de l'année dans l'ADM.
            </p>
            <span className="inline-block px-2 py-0.5 rounded bg-amber-600 text-white text-[10px] font-black">Synchro Live</span>
          </div>
        </div>
      </div>

      {/* POSTES PRÉVUS BIEN AVANT (CRÉER / MODIFIER / ACTIVER / DÉSACTIVER / SUPPRIMER) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display font-black text-base text-[#071A3E] dark:text-white flex items-center gap-2">
            <Building className="w-5 h-5 text-[#FFC107]" />
            <span>Postes &amp; Équipe ({vacantPosts.length})</span>
          </h3>
          {isBoss && (
            <button
              type="button"
              onClick={() => setShowCreatePost((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-black shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>{tx(lang, 'Créer un Poste', 'Sala Poste', 'Create Post', 'Unda Nafasi')}</span>
            </button>
          )}
        </div>

        {showCreatePost && isBoss && (
          <form onSubmit={handleCreatePost} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
            <input
              type="text"
              required
              value={newPostTitle}
              onChange={(e) => setNewPostTitle(e.target.value)}
              placeholder="Nom du poste (ex: Délégué Kisangani) *"
              className="sm:col-span-2 rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
            />
            <input
              type="text"
              value={newPostLocation}
              onChange={(e) => setNewPostLocation(e.target.value)}
              placeholder="Ville / Site"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2"
            />
            <select
              value={newPostCategory}
              onChange={(e) => setNewPostCategory(e.target.value as VacantPost['category'])}
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
            >
              <option value="COMMERCIAL">Délégué Commercial</option>
              <option value="CHARGE_MARKETING">Chargé Marketing</option>
              <option value="SECRETAIRE_PRINCIPALE">Secrétaire Principale</option>
              <option value="SECRETAIRE_ADJOINTE">Secrétaire Adjointe</option>
              <option value="RECEPTIONNISTE">Réceptionniste</option>
            </select>
            <div className="sm:col-span-4 flex justify-end gap-2">
              <button type="button" onClick={() => setShowCreatePost(false)} className="px-3 py-2 rounded-xl bg-slate-200 text-slate-700 font-bold">
                Annuler
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl bg-[#071A3E] text-[#FFC107] font-black">
                Créer &amp; Activer le Poste
              </button>
            </div>
          </form>
        )}

        {editingPost && isBoss && (
          <form onSubmit={handleSaveEditPost} className="p-4 rounded-2xl bg-amber-50 border-2 border-[#071A3E] grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
            <div className="sm:col-span-4 flex items-center justify-between">
              <strong className="text-[#071A3E]">Modifier le Poste &amp; Agent : {editingPost.title}</strong>
              <button type="button" onClick={() => setEditingPost(null)}><X className="w-4 h-4" /></button>
            </div>
            <input
              type="text"
              required
              value={editingPost.title}
              onChange={(e) => setEditingPost({ ...editingPost, title: e.target.value })}
              placeholder="Nom du poste *"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
            />
            <input
              type="text"
              value={editingPost.location || ''}
              onChange={(e) => setEditingPost({ ...editingPost, location: e.target.value })}
              placeholder="Ville / Site"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2"
            />
            <input
              type="text"
              value={editingPost.assignedAgentName || ''}
              onChange={(e) => setEditingPost({ ...editingPost, assignedAgentName: e.target.value, status: e.target.value.trim() ? 'OCCUPE' : editingPost.status })}
              placeholder="Nom de l'agent"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2"
            />
            <input
              type="text"
              value={editingPost.phone || ''}
              onChange={(e) => setEditingPost({ ...editingPost, phone: e.target.value })}
              placeholder="Téléphone / WhatsApp"
              className="rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono-num"
            />
            <div className="sm:col-span-4 flex justify-end gap-2">
              <button type="button" onClick={() => setEditingPost(null)} className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 font-bold">
                Annuler
              </button>
              <button type="submit" className="px-4 py-1.5 rounded-lg bg-[#071A3E] text-white font-black">
                Enregistrer Modification
              </button>
            </div>
          </form>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {vacantPosts.map((post) => (
            <div
              key={post.id}
              className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                post.status === 'OCCUPE'
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300'
                  : post.status === 'DESACTIVE'
                    ? 'bg-slate-100 border-slate-300 opacity-75'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                      post.status === 'OCCUPE'
                        ? 'bg-emerald-600 text-white'
                        : post.status === 'DESACTIVE'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {post.status === 'OCCUPE' ? 'Occupé' : post.status === 'DESACTIVE' ? 'Désactivé' : 'Poste vide, à engager'}
                  </span>
                  <span className="text-xs font-bold text-slate-500">{post.location}</span>
                </div>
                <h4 className="font-display font-black text-sm text-[#071A3E] dark:text-white mt-2">
                  {post.title}
                </h4>
                {post.assignedAgentName && (
                  <div className="text-xs text-emerald-800 dark:text-emerald-300 font-bold mt-1 space-y-0.5">
                    <p>Agent : {post.assignedAgentName}</p>
                    {post.phone && <p className="font-mono-num text-[11px] opacity-90">Tel : {post.phone}</p>}
                  </div>
                )}
              </div>

              {isBoss && (
                <div className="space-y-2">
                  {post.status === 'VIDE' && (
                    hiringPostId === post.id ? (
                      <div className="space-y-2 pt-2 border-t border-slate-200">
                        <input
                          type="text"
                          value={hireAgentName}
                          onChange={(e) => setHireAgentName(e.target.value)}
                          placeholder="Nom et Prénom de l'agent..."
                          className="w-full text-xs rounded-xl border border-slate-300 px-3 py-2 font-bold"
                        />
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => handleFillVacantPost(post.id)}
                            className="flex-1 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] font-black text-[11px]"
                          >
                            Activer l'agent
                          </button>
                          <button
                            type="button"
                            onClick={() => setHiringPostId(null)}
                            className="py-1.5 px-2 rounded-lg bg-slate-200 text-slate-700 text-[11px] font-bold"
                          >
                            X
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setHiringPostId(post.id)}
                        className="w-full py-2 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] font-black text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>Engager &amp; Activer</span>
                      </button>
                    )
                  )}

                  <div className="flex flex-wrap gap-1 pt-2 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setEditingPost(post)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-300 text-[11px] font-bold text-[#071A3E]"
                    >
                      <Edit3 className="w-3 h-3" />
                      Modifier
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTogglePostStatus(post)}
                      className={`px-2 py-1 rounded-lg text-[11px] font-bold ${
                        post.status === 'DESACTIVE' ? 'bg-emerald-600 text-white' : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {post.status === 'DESACTIVE' ? 'Activer' : 'Désactiver'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePost(post.id, post.title)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-red-600 text-white text-[11px] font-bold ml-auto"
                    >
                      <Trash2 className="w-3 h-3" />
                      Supprimer
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
