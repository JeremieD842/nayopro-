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
  UserPlus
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
  status: 'VIDE' | 'OCCUPE';
  assignedAgentName?: string;
}

interface AdminStaffAndBossPanelProps {
  currentUserRole?: string;
  currentUserName?: string;
  onBossAction: (actionType: string, payload: any) => Promise<void> | void;
  onOpenSitePage?: (page: 'home' | 'experts' | 'market' | 'ciel-ouvert' | 'profile') => void;
  cielOuvertActive?: boolean;
}

export const AdminStaffAndBossPanel: React.FC<AdminStaffAndBossPanelProps> = ({
  currentUserRole,
  currentUserName,
  onBossAction,
  onOpenSitePage,
  cielOuvertActive = false,
}) => {
  const { lang } = useLanguage();
  const [activeRole, setActiveRole] = useState<StaffRole>(
    currentUserRole === 'ADMIN' ? 'BOSS_ADMIN' : 'RECEPTIONNISTE'
  );

  const isBoss = activeRole === 'BOSS_ADMIN';

  // Vacant Posts Pre-configured list
  const [vacantPosts, setVacantPosts] = useState<VacantPost[]>([
    { id: 'vp-1', title: 'Délégué Commercial Lubumbashi', location: 'Lubumbashi', category: 'COMMERCIAL', status: 'VIDE' },
    { id: 'vp-2', title: 'Délégué Commercial Goma', location: 'Goma', category: 'COMMERCIAL', status: 'VIDE' },
    { id: 'vp-3', title: 'Délégué Commercial Matadi', location: 'Matadi', category: 'COMMERCIAL', status: 'VIDE' },
    { id: 'vp-4', title: 'Chargé de Marketing', location: 'Kinshasa HQ', category: 'CHARGE_MARKETING', status: 'VIDE' },
    { id: 'vp-5', title: 'Secrétaire Adjointe', location: 'Kinshasa HQ', category: 'SECRETAIRE_ADJOINTE', status: 'VIDE' },
    { id: 'vp-6', title: 'Réceptionniste 2', location: 'Kinshasa Accueil', category: 'RECEPTIONNISTE', status: 'VIDE' },
  ]);

  const [hiringPostId, setHiringPostId] = useState<string | null>(null);
  const [hireAgentName, setHireAgentName] = useState('');

  const handleFillVacantPost = (postId: string) => {
    if (!hireAgentName.trim()) return;
    setVacantPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, status: 'OCCUPE', assignedAgentName: hireAgentName.trim() } : p))
    );
    setHiringPostId(null);
    setHireAgentName('');
    window.alert('Poste pourvu et activé avec succès par le Boss !');
  };

  return (
    <div className="space-y-6">
      {/* SYSTÈMES AUTONOMES (3 PERSONNES VIRTUELLES) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-4">
        <h3 className="font-display font-black text-base text-[#071A3E] dark:text-white flex items-center gap-2">
          <Bot className="w-5 h-5 text-[#00C2A8]" />
          <span>Systèmes Autonomes Intégrés (Travail Gratuit & H24)</span>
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

      {/* POSTES PRÉVUS BIEN AVANT (VACANTS) */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-display font-black text-base text-[#071A3E] dark:text-white flex items-center gap-2">
            <Building className="w-5 h-5 text-[#FFC107]" />
            <span>Postes Prévus à l’Avance (Expansion Nationale & Renforts)</span>
          </h3>
          <span className="px-3 py-1 rounded-xl bg-amber-100 text-amber-900 text-xs font-black">
            Prêt à engager en 1 clic
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {vacantPosts.map((post) => (
            <div
              key={post.id}
              className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                post.status === 'OCCUPE'
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300'
                  : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-black uppercase ${
                      post.status === 'OCCUPE' ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {post.status === 'OCCUPE' ? 'Occupé' : 'Poste vide, à engager'}
                  </span>
                  <span className="text-xs font-bold text-slate-500">{post.location}</span>
                </div>
                <h4 className="font-display font-black text-sm text-[#071A3E] dark:text-white mt-2">
                  {post.title}
                </h4>
                {post.status === 'OCCUPE' && (
                  <p className="text-xs text-emerald-800 dark:text-emerald-300 font-bold mt-1">
                    Agent engagé : {post.assignedAgentName}
                  </p>
                )}
              </div>

              {post.status === 'VIDE' && isBoss && (
                <div>
                  {hiringPostId === post.id ? (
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
                      <span>Engager & Activer</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
