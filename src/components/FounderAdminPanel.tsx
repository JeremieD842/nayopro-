import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Crown,
  Eye,
  Film,
  Megaphone,
  MessageCircle,
  Package,
  RefreshCw,
  Search,
  Trash2,
  UserCheck,
  Video,
} from 'lucide-react';
import type { BillboardAd, CvItem, ExpertProfile, MaterialItem } from '../types.ts';
import { formatPubDate, formatWhatsappDisplay, buildCardWhatsappUrl } from '../lib/cardFormat.ts';
import { formatSpaced } from '../lib/currency.tsx';
import { ADMIN_FOUNDER_EMAIL, ensureAdminFirebaseSession, firebaseAuth } from '../lib/firebase.ts';
import {
  deleteBillboardAdOnline,
  deleteCvOnline,
  deleteMaterialOnline,
  deleteProviderOnline,
  fetchOnlineBillboardAds,
  subscribeAllExpertsOnline,
  subscribeAllProduitsMarcheOnline,
  subscribeCvsPaginated,
} from '../lib/firestoreSync.ts';
import { formatViewsCountFr } from '../lib/geoZone.ts';
import { DEFAULT_NAYO_AD_IMAGE } from '../lib/mediaUpload.ts';
import {
  getAdExactViews,
  getAdExactVoirClicks,
  getAdExactWhatsappClicks,
  isVideoBillboardAd,
} from '../lib/pubViews.ts';

interface FounderAdminPanelProps {
  ads: BillboardAd[];
  onDeleteAd?: (ad: BillboardAd) => void | Promise<void>;
  onDataChanged?: () => void;
}

type FounderSectionTab = 'videos' | 'pubs' | 'products' | 'cvs' | 'experts';

function formatExactDate(iso?: string | null): string {
  return formatPubDate(iso || undefined);
}

function getAdAuthorName(ad: BillboardAd): string {
  const isExt = ad.adType === 'externe' || ad.type === 'externe' || ad.transactionRef === 'EXTERNE-DIRECT';
  if (isExt) return ad.nomSociete || ad.providerName || 'Annonceur externe';
  if (ad.isFounderAd) return 'NAYOPRO';
  return ad.nomCompte || ad.providerName || 'NAYOPRO';
}

function getAdWhatsapp(ad: BillboardAd): string {
  return (ad.numeroWhatsapp || ad.whatsappLink || '').trim();
}

export const FounderAdminPanel: React.FC<FounderAdminPanelProps> = ({
  ads,
  onDeleteAd,
  onDataChanged,
}) => {
  const [products, setProducts] = useState<MaterialItem[]>([]);
  const [cvs, setCvs] = useState<CvItem[]>([]);
  const [experts, setExperts] = useState<ExpertProfile[]>([]);
  const [activeTab, setActiveTab] = useState<FounderSectionTab>('videos');
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);
  const [refreshingList, setRefreshingList] = useState(false);
  const [reconnectingAuth, setReconnectingAuth] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; isError?: boolean; needsAuth?: boolean } | null>(null);

  useEffect(() => {
    const unsubProducts = subscribeAllProduitsMarcheOnline((list) => {
      setProducts(Array.isArray(list) ? list : []);
    }, 500);
    const unsubCvs = subscribeCvsPaginated(500, (list) => {
      setCvs(Array.isArray(list) ? list : []);
    });
    const unsubExperts = subscribeAllExpertsOnline((list) => {
      setExperts(Array.isArray(list) ? list : []);
    }, 500);

    return () => {
      unsubProducts();
      unsubCvs();
      unsubExperts();
    };
  }, []);

  const videoAds = useMemo(() => ads.filter((a) => isVideoBillboardAd(a)), [ads]);

  const totals = useMemo(() => {
    let views = 0;
    let voirClicks = 0;
    let whatsappClicks = 0;
    for (const ad of ads) {
      views += getAdExactViews(ad);
      voirClicks += getAdExactVoirClicks(ad);
      whatsappClicks += getAdExactWhatsappClicks(ad);
    }
    return {
      views,
      voirClicks,
      whatsappClicks,
      totalAds: ads.length,
      totalVideos: videoAds.length,
      totalProducts: products.length,
      totalCvs: cvs.length,
      totalExperts: experts.length,
    };
  }, [ads, videoAds.length, products.length, cvs.length, experts.length]);

  const needle = searchQuery.trim().toLowerCase();

  const matchesSearch = (...parts: Array<string | undefined | null>) => {
    if (!needle) return true;
    return parts.some((p) => String(p || '').toLowerCase().includes(needle));
  };

  const filteredVideos = useMemo(
    () =>
      videoAds.filter((ad) =>
        matchesSearch(ad.title, getAdAuthorName(ad), getAdWhatsapp(ad), ad.description)
      ),
    [videoAds, needle]
  );

  const filteredAds = useMemo(
    () =>
      ads.filter((ad) =>
        matchesSearch(ad.title, getAdAuthorName(ad), getAdWhatsapp(ad), ad.description)
      ),
    [ads, needle]
  );

  const filteredProducts = useMemo(
    () =>
      products.filter((m) =>
        matchesSearch(m.name, m.supplier, m.whatsapp || m.sellerPhone, m.province, m.commune)
      ),
    [products, needle]
  );

  const filteredCvs = useMemo(
    () =>
      cvs.filter((c) => matchesSearch(c.nom, c.metier, c.experience, c.whatsapp, c.ville)),
    [cvs, needle]
  );

  const filteredExperts = useMemo(
    () =>
      experts.filter((e) =>
        matchesSearch(e.name, e.profession, e.whatsapp || e.phone, e.province, e.commune)
      ),
    [experts, needle]
  );

  const handleRefreshFounderList = async () => {
    if (refreshingList) return;
    setRefreshingList(true);
    setFeedbackMsg(null);
    try {
      await fetchOnlineBillboardAds(true).catch(() => []);
      onDataChanged?.();
      setFeedbackMsg({ text: 'Liste actualisée en direct depuis Firestore.' });
    } catch (err) {
      const code = (err as { code?: string })?.code;
      const msg = err instanceof Error ? err.message : String(err);
      console.log(code || 'refresh-error', msg, err);
      setFeedbackMsg({
        text: code ? `[${code}] ${msg}` : msg,
        isError: true,
        needsAuth: !firebaseAuth.currentUser,
      });
    } finally {
      setRefreshingList(false);
    }
  };

  const handleReconnectGoogle = async () => {
    if (reconnectingAuth) return;
    setReconnectingAuth(true);
    try {
      await ensureAdminFirebaseSession();
      setFeedbackMsg({ text: `Connecté avec ${ADMIN_FOUNDER_EMAIL}. Vous pouvez maintenant supprimer ou publier.` });
      onDataChanged?.();
    } catch (err) {
      const code = (err as { code?: string })?.code;
      const msg = err instanceof Error ? err.message : String(err);
      console.log(code || 'auth-error', msg, err);
      setFeedbackMsg({
        text: code ? `[${code}] ${msg}` : msg,
        isError: true,
        needsAuth: !firebaseAuth.currentUser,
      });
    } finally {
      setReconnectingAuth(false);
    }
  };

  const handleConfirmDelete = async (
    kind: 'AD' | 'PRODUCT' | 'CV' | 'EXPERT',
    id: string,
    label: string,
    adObj?: BillboardAd
  ) => {
    const key = `${kind}:${id}`;
    if (deletingKey) return;
    if (confirmDeleteKey !== key) {
      setConfirmDeleteKey(key);
      window.setTimeout(() => {
        setConfirmDeleteKey((prev) => (prev === key ? null : prev));
      }, 4500);
      return;
    }
    setConfirmDeleteKey(null);
    setFeedbackMsg(null);

    if (!firebaseAuth.currentUser) {
      const authMsg = `Session Firebase non connectée (auth.currentUser == null). Veuillez vous reconnecter avec ${ADMIN_FOUNDER_EMAIL}.`;
      console.log('auth/no-current-user', authMsg);
      setFeedbackMsg({ text: authMsg, isError: true, needsAuth: true });
      return;
    }

    setDeletingKey(key);
    try {
      if (kind === 'AD') {
        if (onDeleteAd && adObj) {
          await onDeleteAd(adObj);
        } else {
          await deleteBillboardAdOnline(id);
        }
      } else if (kind === 'PRODUCT') {
        await deleteMaterialOnline(id);
      } else if (kind === 'CV') {
        await deleteCvOnline(id);
      } else if (kind === 'EXPERT') {
        await deleteProviderOnline(id);
      }
      setFeedbackMsg({ text: `Élément « ${label} » supprimé en direct de Firestore.` });
      onDataChanged?.();
    } catch (err) {
      const code = (err as { code?: string })?.code;
      const message = err instanceof Error ? err.message : String(err);
      console.log(code || 'delete-error', message, err);
      setFeedbackMsg({
        text: code ? `[${code}] ${message}` : message,
        isError: true,
        needsAuth: !firebaseAuth.currentUser || code === 'auth/no-current-user',
      });
    } finally {
      setDeletingKey(null);
    }
  };

  return (
    <section
      aria-label="ADMIN FONDATEUR - NAYOPRO"
      className="bg-white rounded-3xl border-2 border-[#071A3E] shadow-md overflow-hidden"
    >
      {/* En-tête ADMIN FONDATEUR - NAYOPRO */}
      <div className="bg-gradient-to-r from-[#071A3E] via-[#0A2558] to-[#071A3E] text-white px-5 py-4 sm:px-6 sm:py-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-white/15">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-[#FFC107] text-[#071A3E] text-[11px] font-black uppercase tracking-wider">
            <Crown className="w-3.5 h-3.5" />
            <span>CONTRÔLE TEMPS RÉEL EXCLUSIF ADMIN</span>
          </div>
          <h2 className="font-display font-black text-xl sm:text-2xl tracking-tight text-white">
            ADMIN FONDATEUR - NAYOPRO
          </h2>
          <p className="text-xs text-slate-300">
            Vues exactes synchronisées TV / Panneau / Admin (1 vue / personne / vidéo / jour après 3s) · Clics WhatsApp &amp; VOIR · Publications en direct
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full lg:w-auto">
          <button
            type="button"
            onClick={() => void handleRefreshFounderList()}
            disabled={refreshingList}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] text-xs font-black whitespace-nowrap shrink-0 disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshingList ? 'animate-spin' : ''}`} />
            <span>[ ACTUALISER LA LISTE ]</span>
          </button>
          <div className="relative w-full sm:w-64 lg:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Filtrer par nom, titre, WhatsApp..."
              className="w-full pl-9 pr-3 py-2 rounded-xl bg-white/10 border border-white/20 text-xs text-white placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-[#00C2A8]"
            />
          </div>
        </div>
      </div>

      {/* KPIs Temps Réel */}
      <div className="p-4 sm:p-5 bg-slate-50 border-b border-slate-200 space-y-3">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="rounded-2xl bg-[#071A3E] text-white p-3.5 shadow-sm">
            <div className="flex items-center justify-between text-[11px] font-bold text-[#FFC107]">
              <span>VUES EXACTES</span>
              <Eye className="w-4 h-4" />
            </div>
            <p className="font-mono-num font-black text-2xl mt-1 tabular-nums">
              {formatViewsCountFr(totals.views)}
            </p>
            <p className="text-[10px] text-slate-300 mt-0.5">Égal TV &amp; Panneau</p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
              <span>CLICS WHATSAPP</span>
              <MessageCircle className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="font-mono-num font-black text-2xl text-emerald-700 mt-1 tabular-nums">
              {formatSpaced(totals.whatsappClicks)}
            </p>
            <p className="text-[10px] text-slate-500 mt-0.5">
              + {formatSpaced(totals.voirClicks)} clics VOIR
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
              <span>PUBS &amp; VIDÉOS</span>
              <Film className="w-4 h-4 text-indigo-600" />
            </div>
            <p className="font-mono-num font-black text-2xl text-[#071A3E] mt-1 tabular-nums">
              {totals.totalAds}
            </p>
            <p className="text-[10px] text-indigo-700 font-bold mt-0.5">
              {totals.totalVideos} vidéo(s) active(s)
            </p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
              <span>PRODUITS MARCHÉ</span>
              <Package className="w-4 h-4 text-amber-600" />
            </div>
            <p className="font-mono-num font-black text-2xl text-[#071A3E] mt-1 tabular-nums">
              {totals.totalProducts}
            </p>
            <p className="text-[10px] text-slate-500 mt-0.5">Collection produits_marche</p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
              <span>CVS / EMPLOI</span>
              <Briefcase className="w-4 h-4 text-sky-600" />
            </div>
            <p className="font-mono-num font-black text-2xl text-[#071A3E] mt-1 tabular-nums">
              {totals.totalCvs}
            </p>
            <p className="text-[10px] text-slate-500 mt-0.5">Collection cvs</p>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-3.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-slate-600">
              <span>EXPERTS</span>
              <UserCheck className="w-4 h-4 text-[#00C2A8]" />
            </div>
            <p className="font-mono-num font-black text-2xl text-[#071A3E] mt-1 tabular-nums">
              {totals.totalExperts}
            </p>
            <p className="text-[10px] text-slate-500 mt-0.5">Collection experts</p>
          </div>
        </div>

        {feedbackMsg && (
          <div
            role={feedbackMsg.isError ? 'alert' : 'status'}
            className={`px-4 py-3 rounded-xl text-xs font-bold flex flex-wrap items-center justify-between gap-2 ${
              feedbackMsg.isError
                ? 'bg-red-50 border-2 border-red-500 text-red-900'
                : 'bg-emerald-50 border border-emerald-200 text-emerald-900'
            }`}
          >
            <span className="break-words">{feedbackMsg.text}</span>
            {feedbackMsg.needsAuth && (
              <button
                type="button"
                disabled={reconnectingAuth}
                onClick={() => void handleReconnectGoogle()}
                className="px-3 py-1.5 rounded-lg bg-[#071A3E] text-[#FFC107] font-black text-[11px]"
              >
                {reconnectingAuth ? 'Connexion...' : `Se reconnecter (${ADMIN_FOUNDER_EMAIL})`}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Onglets de Contrôle */}
      <div className="px-4 sm:px-5 pt-3 border-b border-slate-200 flex flex-wrap gap-2 bg-white">
        {(
          [
            { key: 'videos', label: `Vidéos exactes (${filteredVideos.length})`, icon: <Video className="w-3.5 h-3.5" /> },
            { key: 'pubs', label: `Toutes les Pubs (${filteredAds.length})`, icon: <Megaphone className="w-3.5 h-3.5" /> },
            { key: 'products', label: `Marché (${filteredProducts.length})`, icon: <Package className="w-3.5 h-3.5" /> },
            { key: 'cvs', label: `CVs / Emploi (${filteredCvs.length})`, icon: <Briefcase className="w-3.5 h-3.5" /> },
            { key: 'experts', label: `Experts (${filteredExperts.length})`, icon: <UserCheck className="w-3.5 h-3.5" /> },
          ] as const
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-t-xl text-xs font-black border-b-2 transition-colors ${
              activeTab === tab.key
                ? 'border-[#071A3E] bg-[#071A3E] text-[#FFC107]'
                : 'border-transparent text-slate-600 hover:bg-slate-100'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Tableaux temps réel */}
      <div className="p-4 sm:p-5 overflow-x-auto">
        {(activeTab === 'videos' || activeTab === 'pubs') && (() => {
          const list = activeTab === 'videos' ? filteredVideos : filteredAds;
          return (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                  <th className="py-2.5 pr-3">Vidéo / Publicité</th>
                  <th className="py-2.5 px-3">Publié par</th>
                  <th className="py-2.5 px-3">Date &amp; WhatsApp</th>
                  <th className="py-2.5 px-3 text-center">Vues Exactes</th>
                  <th className="py-2.5 px-3 text-center">WhatsApp / VOIR</th>
                  <th className="py-2.5 pl-3 text-right">Supprimer</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {list.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                      {activeTab === 'videos'
                        ? 'Aucune vidéo publiée pour le moment.'
                        : 'Aucune publicité enregistrée pour le moment.'}
                    </td>
                  </tr>
                ) : (
                  list.map((ad) => {
                    const exactViews = getAdExactViews(ad);
                    const waClicks = getAdExactWhatsappClicks(ad);
                    const voirClicks = getAdExactVoirClicks(ad);
                    const waRaw = getAdWhatsapp(ad);
                    const hasVideo = isVideoBillboardAd(ad);
                    const key = `AD:${ad.id}`;
                    const confirming = confirmDeleteKey === key;
                    const busy = deletingKey === key;
                    return (
                      <tr key={ad.id} className="hover:bg-slate-50/80">
                        <td className="py-3 pr-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-12 h-10 rounded-lg bg-[#071A3E] text-white flex items-center justify-center shrink-0 overflow-hidden border border-slate-200">
                              {hasVideo ? (
                                <Video className="w-5 h-5 text-[#FFC107]" />
                              ) : (
                                <img
                                  src={ad.imageUrls?.[0] || ad.imageUrl || ad.photoDataUrl || DEFAULT_NAYO_AD_IMAGE}
                                  alt={ad.title}
                                  onError={(e) => {
                                    if (e.currentTarget.src !== DEFAULT_NAYO_AD_IMAGE) {
                                      e.currentTarget.src = DEFAULT_NAYO_AD_IMAGE;
                                    }
                                  }}
                                  className="w-full h-full object-cover"
                                />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-black text-[#071A3E] truncate max-w-[220px]">
                                {ad.title || 'Sans titre'}
                              </p>
                              <div className="flex items-center gap-1.5 mt-0.5 text-[10px]">
                                {hasVideo ? (
                                  <span className="px-1.5 py-0.5 rounded bg-indigo-100 text-indigo-900 font-black">
                                    VIDÉO
                                  </span>
                                ) : (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-bold">
                                    PHOTO
                                  </span>
                                )}
                                <span
                                  className={`px-1.5 py-0.5 rounded font-bold ${
                                    ad.status === 'ACTIVE'
                                      ? 'bg-emerald-100 text-emerald-900'
                                      : 'bg-amber-100 text-amber-900'
                                  }`}
                                >
                                  {ad.status || 'ACTIVE'}
                                </span>
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 font-bold text-[#071A3E] whitespace-nowrap">
                          {getAdAuthorName(ad)}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap space-y-0.5">
                          <div className="text-slate-600 font-medium">
                            {formatExactDate(ad.datePublication || ad.dateCreation || ad.createdAt)}
                          </div>
                          {waRaw ? (
                            <a
                              href={buildCardWhatsappUrl(waRaw, `Bonjour ${getAdAuthorName(ad)}, message Admin NAYOPRO.`)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono-num text-emerald-700 font-bold hover:underline"
                            >
                              <MessageCircle className="w-3 h-3" />
                              <span>{formatWhatsappDisplay(waRaw)}</span>
                            </a>
                          ) : (
                            <span className="text-slate-400">WhatsApp non renseigné</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#071A3E] text-[#FFC107] font-mono-num font-black tabular-nums">
                            👁️ {formatViewsCountFr(exactViews)}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5 font-mono-num font-bold">
                            <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900">
                              📲 {waClicks}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-sky-100 text-sky-900">
                              🔍 {voirClicks}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 pl-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleConfirmDelete('AD', ad.id, ad.title || 'Publicité', ad)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-black transition-colors ${
                              confirming
                                ? 'bg-red-800 text-white ring-2 ring-red-300'
                                : 'bg-red-600 hover:bg-red-700 text-white'
                            } disabled:opacity-50`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>{busy ? '...' : confirming ? 'Confirmer ?' : 'Supprimer'}</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          );
        })()}

        {activeTab === 'products' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                <th className="py-2.5 pr-3">Produit</th>
                <th className="py-2.5 px-3">Vendeur</th>
                <th className="py-2.5 px-3">Prix</th>
                <th className="py-2.5 px-3">Date &amp; Ville</th>
                <th className="py-2.5 px-3">WhatsApp</th>
                <th className="py-2.5 pl-3 text-right">Supprimer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredProducts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                    Aucun produit publié dans produits_marche.
                  </td>
                </tr>
              ) : (
                filteredProducts.map((m) => {
                  const key = `PRODUCT:${m.id}`;
                  const confirming = confirmDeleteKey === key;
                  const busy = deletingKey === key;
                  const wa = m.whatsapp || m.sellerPhone || '';
                  return (
                    <tr key={m.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3 font-black text-[#071A3E]">{m.name}</td>
                      <td className="py-3 px-3 font-bold text-slate-700">{m.supplier || 'Vendeur NAYOPRO'}</td>
                      <td className="py-3 px-3 font-mono-num font-black text-emerald-700 whitespace-nowrap">
                        {formatSpaced(m.priceCdf)} CDF
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                        {formatExactDate(m.createdAt)} · {m.commune || m.province || 'Kinshasa'}
                      </td>
                      <td className="py-3 px-3 font-mono-num font-bold text-emerald-700 whitespace-nowrap">
                        {wa ? formatWhatsappDisplay(wa) : '-'}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleConfirmDelete('PRODUCT', m.id, m.name)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-black ${
                            confirming
                              ? 'bg-red-800 text-white ring-2 ring-red-300'
                              : 'bg-red-600 hover:bg-red-700 text-white'
                          } disabled:opacity-50`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{busy ? '...' : confirming ? 'Confirmer ?' : 'Supprimer'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}

        {activeTab === 'cvs' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                <th className="py-2.5 pr-3">Candidat</th>
                <th className="py-2.5 px-3">Métier</th>
                <th className="py-2.5 px-3">Expérience</th>
                <th className="py-2.5 px-3">Date &amp; Ville</th>
                <th className="py-2.5 px-3">WhatsApp</th>
                <th className="py-2.5 pl-3 text-right">Supprimer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredCvs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                    Aucun CV publié dans cvs.
                  </td>
                </tr>
              ) : (
                filteredCvs.map((cv) => {
                  const key = `CV:${cv.id}`;
                  const confirming = confirmDeleteKey === key;
                  const busy = deletingKey === key;
                  return (
                    <tr key={cv.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3 font-black text-[#071A3E]">{cv.nom}</td>
                      <td className="py-3 px-3 font-bold text-sky-800">{cv.metier}</td>
                      <td className="py-3 px-3 text-slate-600 max-w-[200px] truncate">{cv.experience}</td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                        {formatExactDate(cv.createdAt)} · {cv.ville}
                      </td>
                      <td className="py-3 px-3 font-mono-num font-bold text-emerald-700 whitespace-nowrap">
                        {formatWhatsappDisplay(cv.whatsapp)}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleConfirmDelete('CV', cv.id, cv.nom)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-black ${
                            confirming
                              ? 'bg-red-800 text-white ring-2 ring-red-300'
                              : 'bg-red-600 hover:bg-red-700 text-white'
                          } disabled:opacity-50`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{busy ? '...' : confirming ? 'Confirmer ?' : 'Supprimer'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}

        {activeTab === 'experts' && (
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-black text-slate-600 uppercase">
                <th className="py-2.5 pr-3">Expert</th>
                <th className="py-2.5 px-3">Domaine / Métier</th>
                <th className="py-2.5 px-3">Tarif &amp; Statut</th>
                <th className="py-2.5 px-3">Date &amp; Ville</th>
                <th className="py-2.5 px-3">WhatsApp</th>
                <th className="py-2.5 pl-3 text-right">Supprimer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredExperts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500 font-semibold">
                    Aucun expert enregistré dans experts.
                  </td>
                </tr>
              ) : (
                filteredExperts.map((exp) => {
                  const key = `EXPERT:${exp.id}`;
                  const confirming = confirmDeleteKey === key;
                  const busy = deletingKey === key;
                  const wa = exp.whatsapp || exp.phone || '';
                  return (
                    <tr key={exp.id} className="hover:bg-slate-50/80">
                      <td className="py-3 pr-3 font-black text-[#071A3E]">{exp.name}</td>
                      <td className="py-3 px-3 font-bold text-indigo-800">{exp.profession}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="font-bold text-[#071A3E]">{exp.priceLabel || 'Sur devis'}</span>
                        <span
                          className={`ml-2 px-1.5 py-0.5 rounded text-[10px] font-black ${
                            exp.subscriptionStatus === 'ACTIF'
                              ? 'bg-emerald-100 text-emerald-900'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          {exp.subscriptionStatus}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-slate-600">
                        {formatExactDate(exp.createdAt)} · {exp.commune || exp.province || 'Kinshasa'}
                      </td>
                      <td className="py-3 px-3 font-mono-num font-bold text-emerald-700 whitespace-nowrap">
                        {wa ? formatWhatsappDisplay(wa) : '-'}
                      </td>
                      <td className="py-3 pl-3 text-right whitespace-nowrap">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleConfirmDelete('EXPERT', exp.id, exp.name)}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-black ${
                            confirming
                              ? 'bg-red-800 text-white ring-2 ring-red-300'
                              : 'bg-red-600 hover:bg-red-700 text-white'
                          } disabled:opacity-50`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{busy ? '...' : confirming ? 'Confirmer ?' : 'Supprimer'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        )}
      </div>
    </section>
  );
};
