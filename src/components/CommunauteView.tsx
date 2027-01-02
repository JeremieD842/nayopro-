import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Briefcase,
  CheckCircle2,
  Heart,
  PlusCircle,
  Search,
  Send,
  ShoppingBag,
  Sparkles,
  Users,
  AlertCircle,
  MessageSquare,
} from 'lucide-react';
import { addDoc, collection, Timestamp } from 'firebase/firestore';
import { firebaseAuth, firestoreDb, isFirebaseAdminSignedIn, waitForFirebaseAuthReady } from '../lib/firebase.ts';
import {
  type CommunauteGroupe,
  type CommunautePublication,
  creerGroupeAdmin,
  fetchGroupesCommunauteSafe,
  fetchMesGroupes,
  fetchPublicationsCommunauteSafe,
  likerPublication,
  publierCommunaute,
  rejoindreGroupe,
} from '../lib/communauteService.ts';
import {
  filterRealPublicItems,
  mergePreserveRealOnEmptyOrError,
} from '../lib/publicationsResilience.ts';
import type { ExpertProfile } from '../types.ts';
import { PublicationsVillePanel } from './PublicationsVillePanel.tsx';
import { tx, useLanguage } from '../lib/i18n.tsx';

interface CommunauteViewProps {
  onNavigateBibliotheque: () => void;
  onNavigateMarket: () => void;
  onNavigateEspaceNayo?: () => void;
  onBackToMain?: () => void;
  providers?: ExpertProfile[];
  initialThemeFilter?: string | null;
  currentUserName?: string;
  isAdmin?: boolean;
}

const STARTER_GROUPES: Array<{ nom: string; theme: string; description: string }> = [
  {
    nom: 'Entrepreneurs et PME',
    theme: 'Économie & Gestion',
    description: 'Échanges entre fondateurs, dirigeants PME, commerçants et investisseurs.',
  },
  {
    nom: 'Ingénieurs & Tech RDC',
    theme: 'Science & Technologie',
    description: 'Développeurs, électriciens, BTP et innovateurs techniques.',
  },
  {
    nom: 'Juristes & Gouvernance',
    theme: 'Droit & Politique',
    description: 'Avocats, conseillers, étudiants en droit et conformité.',
  },
  {
    nom: 'Lecteurs & Auteurs NAYOpro',
    theme: 'Littérature & Romans',
    description: 'Discussions autour des ouvrages validés de la Bibliothèque NAYOpro.',
  },
];

export const CommunauteView: React.FC<CommunauteViewProps> = ({
  onNavigateBibliotheque,
  onNavigateMarket,
  onNavigateEspaceNayo,
  onBackToMain,
  providers = [],
  initialThemeFilter = null,
  currentUserName = '',
  isAdmin = false,
}) => {
  const { lang } = useLanguage();
  const [recherchePro, setRecherchePro] = useState(initialThemeFilter || '');
  const [publications, setPublications] = useState<CommunautePublication[]>([]);
  const [groupes, setGroupes] = useState<CommunauteGroupe[]>([]);
  const [mesGroupes, setMesGroupes] = useState<string[]>([]);
  const [selectedGroupeId, setSelectedGroupeId] = useState<string | null>(null);
  const [newTexte, setNewTexte] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadErrorNotice, setLoadErrorNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const [adminGrpNom, setAdminGrpNom] = useState('');
  const [adminGrpTheme, setAdminGrpTheme] = useState('Économie & Gestion');
  const [adminGrpDesc, setAdminGrpDesc] = useState('');
  const [commentTargetId, setCommentTargetId] = useState<string | null>(null);
  const [commentTexte, setCommentTexte] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [firebaseUid, setFirebaseUid] = useState<string | null>(
    () => firebaseAuth.currentUser?.uid || null
  );
  const [canAdminWrite, setCanAdminWrite] = useState<boolean>(
    () => isAdmin && isFirebaseAdminSignedIn()
  );

  useEffect(() => {
    if (initialThemeFilter) {
      setRecherchePro(initialThemeFilter);
    }
  }, [initialThemeFilter]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const user = await waitForFirebaseAuthReady();
      const uid = user?.uid || null;
      setFirebaseUid(uid);
      setCanAdminWrite(isAdmin && isFirebaseAdminSignedIn(user));

      const [pubsRes, grpsRes, joined] = await Promise.all([
        fetchPublicationsCommunauteSafe(50),
        fetchGroupesCommunauteSafe(50),
        uid ? fetchMesGroupes(uid) : Promise.resolve([]),
      ]);

      const realPubs = filterRealPublicItems(pubsRes.items);
      const realGrps = filterRealPublicItems(grpsRes.items);
      let notice: string | null = null;

      setPublications((prev) => {
        const res = mergePreserveRealOnEmptyOrError(prev, realPubs, {
          loadFailed: !pubsRes.ok,
          allowIntentionalEmpty: pubsRes.ok && realPubs.length === 0,
          cacheKey: 'communautePublications',
        });
        if (!pubsRes.ok) {
          notice =
            res.items.length > 0
              ? tx(lang, 'Connexion Firebase temporairement interrompue : affichage des dernières publications réelles connues (aucun exemple démo).', 'Connexion Firebase ekatanaki mwa moke : tozali kolakisa mikanda ya solo ya suka.', 'Firebase connection temporarily interrupted: showing latest known real posts (no demo examples).', 'Muunganisho wa Firebase umekatika kwa muda: inaonyesha machapisho halisi ya mwisho.')
              : tx(lang, 'Impossible de lire les publications Communauté depuis Firebase pour le moment. Réessayez dans un instant.', 'Ekoki te kotanga mikanda ya Communauté sikoyo. Meka lisusu.', 'Unable to read Community posts from Firebase right now. Please retry shortly.', 'Imeshindwa kusoma machapisho ya Jumuiya kwa sasa. Jaribu tena.');
        }
        return res.items;
      });

      setGroupes((prev) => {
        const res = mergePreserveRealOnEmptyOrError(prev, realGrps, {
          loadFailed: !grpsRes.ok,
          allowIntentionalEmpty: grpsRes.ok && realGrps.length === 0,
          cacheKey: 'communauteGroupes',
        });
        if (!grpsRes.ok && !notice) {
          notice =
            res.items.length > 0
              ? tx(lang, 'Connexion Firebase temporairement interrompue : affichage des derniers groupes réels connus.', 'Connexion Firebase ekatanaki : tozali kolakisa ba groupes ya solo ya suka.', 'Firebase connection temporarily interrupted: showing latest known real groups.', 'Muunganisho wa Firebase umekatika: inaonyesha vikundi halisi vya mwisho.')
              : tx(lang, 'Impossible de lire les groupes Communauté depuis Firebase pour le moment.', 'Ekoki te kotanga ba groupes ya Communauté sikoyo.', 'Unable to read Community groups from Firebase right now.', 'Imeshindwa kusoma vikundi vya Jumuiya kwa sasa.');
        }
        return res.items;
      });

      setLoadErrorNotice(notice);
      setMesGroupes(joined);
    } finally {
      setLoading(false);
    }
  }, [isAdmin, lang]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handlePublier = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newTexte.trim();
    if (!clean) return;
    if (!firebaseUid) {
      setFeedback({
        text: tx(lang, 'Connectez-vous avec votre compte Google/Firebase pour publier dans la Communauté.', 'Kota na compte na yo ya Google/Firebase mpo na kokoma na Communauté.', 'Sign in with your Google/Firebase account to post in the Community.', 'Ingia na akaunti yako ya Google/Firebase kuchapisha katika Jumuiya.'),
        ok: false,
      });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      await publierCommunaute(firebaseUid, clean, selectedGroupeId, currentUserName || 'Membre NAYOpro');
      setNewTexte('');
      setFeedback({ text: tx(lang, 'Publication envoyée ! Elle sera visible en public après approbation de l’Administrateur.', 'Mokanda etindami ! Ekomonana soki Admin andimi.', 'Post submitted! It will appear publicly after Admin approval.', 'Chapisho limetumwa! Litaonekana baada ya idhini ya Msimamizi.'), ok: true });
      await loadData();
    } catch {
      setFeedback({ text: tx(lang, "Impossible d'envoyer la publication. Vérifiez votre connexion.", 'Ekoki te kotinda mokanda. Tala connexion na yo.', 'Unable to send post. Check your connection.', 'Imeshindwa kutuma chapisho. Angalia mtandao wako.'), ok: false });
    } finally {
      setSubmitting(false);
    }
  };

  const handleEnvoyerCommentaire = async (publicationId: string) => {
    const clean = commentTexte.trim();
    if (!clean) return;
    if (!firebaseUid) {
      setFeedback({
        text: tx(lang, 'Connectez-vous avec votre compte pour commenter dans la Communauté.', 'Kota na compte na yo mpo na kopesa likanisi na Communauté.', 'Sign in with your account to comment in the Community.', 'Ingia na akaunti yako kutoa maoni katika Jumuiya.'),
        ok: false,
      });
      return;
    }
    setCommentBusy(true);
    setFeedback(null);
    try {
      await addDoc(collection(firestoreDb, 'communaute_commentaires'), {
        userId: firebaseUid,
        publicationId,
        auteurNom: (currentUserName || 'Membre NAYOpro').slice(0, 120),
        texte: clean.slice(0, 1000),
        date: Timestamp.now(),
      });
      setCommentTexte('');
      setCommentTargetId(null);
      setFeedback({ text: tx(lang, 'Commentaire enregistré !', 'Likanisi ekomami !', 'Comment saved!', 'Maoni yamehifadhiwa!'), ok: true });
    } catch {
      setFeedback({ text: tx(lang, "Impossible d'envoyer le commentaire.", 'Ekoki te kotinda likanisi.', 'Unable to send comment.', 'Imeshindwa kutuma maoni.'), ok: false });
    } finally {
      setCommentBusy(false);
    }
  };

  const handleRejoindre = async (groupeId: string, nomGroupe: string) => {
    if (!firebaseUid) {
      setFeedback({
        text: tx(lang, 'Connectez-vous avec votre compte pour rejoindre ce groupe.', 'Kota na compte na yo mpo na kokota na groupe oyo.', 'Sign in with your account to join this group.', 'Ingia na akaunti yako kujiunga na kikundi hiki.'),
        ok: false,
      });
      return;
    }
    if (mesGroupes.includes(groupeId)) {
      setSelectedGroupeId(groupeId);
      return;
    }
    setFeedback(null);
    try {
      await rejoindreGroupe(firebaseUid, groupeId);
      setMesGroupes((prev) => [...prev, groupeId]);
      setSelectedGroupeId(groupeId);
      setFeedback({ text: tx(lang, `Vous avez rejoint le groupe « ${nomGroupe} » !`, `Okoti na groupe « ${nomGroupe} » !`, `You joined the group "${nomGroupe}"!`, `Umejiunga na kikundi "${nomGroupe}"!`), ok: true });
    } catch {
      setFeedback({ text: tx(lang, 'Impossible de rejoindre ce groupe pour le moment.', 'Ekoki te kokota na groupe oyo sikoyo.', 'Unable to join this group right now.', 'Imeshindwa kujiunga na kikundi hiki kwa sasa.'), ok: false });
    }
  };

  const handleLike = async (pubId: string) => {
    if (!firebaseUid) {
      setFeedback({ text: tx(lang, 'Connectez-vous pour aimer une publication.', 'Kota mpo na kosepela na mokanda.', 'Sign in to like a post.', 'Ingia kupenda chapisho.'), ok: false });
      return;
    }
    try {
      await likerPublication(pubId);
      setPublications((prev) =>
        prev.map((p) => (p.id === pubId ? { ...p, likes: p.likes + 1 } : p))
      );
    } catch {
      // ignore quietly
    }
  };

  const handleCreateGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminGrpNom.trim() || !adminGrpTheme.trim()) return;
    setFeedback(null);
    try {
      await creerGroupeAdmin(adminGrpNom, adminGrpTheme, adminGrpDesc);
      setAdminGrpNom('');
      setAdminGrpDesc('');
      setFeedback({ text: tx(lang, 'Groupe créé dans la Communauté !', 'Groupe esalemi na Communauté !', 'Group created in the Community!', 'Kikundi kimeundwa katika Jumuiya!'), ok: true });
      await loadData();
    } catch {
      setFeedback({ text: tx(lang, 'Création de groupe réservée à l’Admin.', 'Kosala groupe ezali kaka mpo na Admin.', 'Group creation is reserved for Admin.', 'Kuunda kikundi ni kwa Msimamizi pekee.'), ok: false });
    }
  };

  const handleInitStarterGroups = async () => {
    if (!canAdminWrite) return;
    setSubmitting(true);
    try {
      const existingThemes = new Set(groupes.map((g) => g.nom.toLowerCase()));
      for (const starter of STARTER_GROUPES) {
        if (!existingThemes.has(starter.nom.toLowerCase())) {
          await creerGroupeAdmin(starter.nom, starter.theme, starter.description);
        }
      }
      setFeedback({ text: 'Groupes de base initialisés.', ok: true });
      await loadData();
    } catch {
      setFeedback({ text: 'Erreur initialisation des groupes.', ok: false });
    } finally {
      setSubmitting(false);
    }
  };

  const needle = recherchePro.trim().toLowerCase();

  const filteredPublications = useMemo(() => {
    return publications.filter((p) => {
      if (p.exemple === true) return false;
      if (p.statut === 'refusee' || p.visible === false) return false;
      const matchGroupe = !selectedGroupeId || p.groupeId === selectedGroupeId;
      const matchSearch =
        !needle ||
        p.texte.toLowerCase().includes(needle) ||
        (p.auteurNom || '').toLowerCase().includes(needle);
      return matchGroupe && matchSearch;
    });
  }, [publications, selectedGroupeId, needle]);

  const filteredGroupes = useMemo(() => {
    if (!needle) return groupes;
    return groupes.filter(
      (g) =>
        g.nom.toLowerCase().includes(needle) ||
        g.theme.toLowerCase().includes(needle) ||
        (g.description || '').toLowerCase().includes(needle)
    );
  }, [groupes, needle]);

  const matchingPros = useMemo(() => {
    if (!needle) return [];
    return providers
      .filter((p) => p && p.subscriptionStatus === 'ACTIF')
      .filter(
        (p) =>
          (p.name || '').toLowerCase().includes(needle) ||
          (p.profession || '').toLowerCase().includes(needle) ||
          (p.accountCategory || '').toLowerCase().includes(needle) ||
          (p.commune || '').toLowerCase().includes(needle)
      )
      .slice(0, 6);
  }, [providers, needle]);

  const activeGroupObj = groupes.find((g) => g.id === selectedGroupeId) || null;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-4 md:p-8 font-sans">
      <div id="communaute" className="max-w-7xl mx-auto space-y-6">
        {loadErrorNotice && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-950/50 px-4 py-3 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 font-semibold">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" />
              {loadErrorNotice}
            </span>
            <button
              type="button"
              onClick={() => void loadData()}
              className="px-3 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 font-bold"
            >
              Réessayer
            </button>
          </div>
        )}
        {/* Barre de navigation dédiée : Bibliothèque | Communauté | Marché */}
        <nav className="flex flex-wrap items-center gap-2.5 bg-slate-900/90 border border-slate-800 p-3 rounded-2xl shadow-lg">
          {onBackToMain && (
            <button
              type="button"
              onClick={onBackToMain}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold flex items-center gap-1.5 border border-slate-700 transition"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> {tx(lang, 'Accueil', 'Ndako', 'Home', 'Nyumbani')}
            </button>
          )}
          <button
            type="button"
            onClick={onNavigateBibliotheque}
            className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-blue-900/40 text-blue-300 border border-blue-500/30 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <BookOpen className="w-4 h-4" /> NAYOpro {tx(lang, 'Bibliothèque', 'Bibliothèque', 'Library', 'Maktaba')}
          </button>
          <button
            type="button"
            aria-current="page"
            className="px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-black flex items-center gap-1.5 shadow"
          >
            <Users className="w-4 h-4" /> NAYOpro {tx(lang, 'Communauté', 'Communauté', 'Community', 'Jamii')}
          </button>
          <button
            type="button"
            onClick={onNavigateMarket}
            className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-amber-900/30 text-[#FFC107] border border-amber-500/30 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <ShoppingBag className="w-4 h-4" /> {tx(lang, 'Marché NAYOpro', 'Zando NAYOpro', 'NAYOpro Market', 'Soko ya NAYOpro')}
          </button>
          <a
            href="#publications-ville"
            className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-teal-900/30 text-[#00C2A8] border border-[#00C2A8]/30 text-xs font-bold flex items-center gap-1.5 transition"
          >
            <Sparkles className="w-4 h-4" /> {tx(lang, 'Publications par Ville', 'Masolo na Engumba', 'Posts by City', 'Machapisho kwa Jiji')}
          </a>
          {onNavigateEspaceNayo && (
            <button
              type="button"
              onClick={onNavigateEspaceNayo}
              className="px-4 py-2 rounded-xl bg-slate-950 hover:bg-teal-900/30 text-[#00C2A8] border border-[#00C2A8]/30 text-xs font-bold flex items-center gap-1.5 transition"
            >
              <Sparkles className="w-4 h-4 text-[#FFC107]" /> {tx(lang, 'Espace Nayo', 'Espace Nayo', 'NAYO Space', 'Eneo la Nayo')}
            </button>
          )}
        </nav>

        {/* En-tête V9 */}
        <div className="bg-gradient-to-r from-[#071A3E] via-teal-950/80 to-slate-900 p-6 md:p-8 rounded-3xl border border-[#00C2A8]/30 shadow-2xl space-y-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="flex items-center gap-4">
              <div className="p-3.5 bg-[#00C2A8] text-[#071A3E] rounded-2xl shadow-lg">
                <Users className="w-8 h-8" />
              </div>
              <div>
                <span className="text-[11px] uppercase tracking-wider text-[#00C2A8] font-black">
                  {tx(lang, 'Réseau Professionnel & Groupes', 'Rɛzo Pro & Ba Groupes', 'Professional Network & Groups', 'Mtandao wa Kitaalamu & Vikundi')}
                </span>
                <h2 className="text-2xl md:text-4xl font-black text-white">NAYOpro {tx(lang, 'Communauté', 'Communauté', 'Community', 'Jamii')}</h2>
                <p className="text-sm text-slate-300">
                  {tx(
                    lang,
                    'Échangez avec les experts, partenaires, fournisseurs et lecteurs NAYOpro.',
                    'Solola na ba experts, partenaires, bateki mpe batangi NAYOpro.',
                    'Connect with experts, partners, suppliers, and NAYOpro readers.',
                    'Wasiliana na wataalamu, washirika, wasambazaji na wasomaji wa NAYOpro.'
                  )}
                </p>
              </div>
            </div>
            {initialThemeFilter && (
              <div className="text-xs px-3.5 py-2 rounded-xl bg-blue-500/15 border border-blue-400/30 text-blue-200 font-semibold">
                {tx(lang, 'Passerelle Bibliothèque', 'Passerelle Bibliothèque', 'Library Gateway')} : « {initialThemeFilter} »
              </div>
            )}
          </div>

          <div className="relative">
            <Search className="absolute left-4 top-3.5 w-5 h-5 text-slate-400" />
            <input
              id="recherchePro"
              type="text"
              value={recherchePro}
              onChange={(e) => setRecherchePro(e.target.value)}
              placeholder={tx(lang, 'Rechercher un professionnel, partenaire, fournisseur...', 'Luka moto ya mosala, partenaire...', 'Search professional, partner, supplier...', 'Tafuta mtaalamu, mshirika, msambazaji...')}
              className="w-full bg-slate-950 border border-slate-700 rounded-2xl pl-12 pr-4 py-3 text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-[#00C2A8] transition"
            />
          </div>
        </div>

        {feedback && (
          <div
            className={`rounded-2xl px-4 py-3 text-sm font-semibold flex items-center gap-2 border ${
              feedback.ok
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-red-500/10 border-red-500/30 text-red-300'
            }`}
          >
            {feedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{feedback.text}</span>
          </div>
        )}

        {/* Résultats professionnels / partenaires / fournisseurs réels */}
        {matchingPros.length > 0 && (
          <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5 space-y-3">
            <h3 className="text-sm font-black text-[#FFC107] flex items-center gap-2">
              <Briefcase className="w-4 h-4" /> Professionnels & Fournisseurs correspondants ({matchingPros.length})
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {matchingPros.map((pro) => (
                <div key={pro.id} className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-white truncate">{pro.name}</strong>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-[#00C2A8] font-bold">
                      {pro.accountCategory}
                    </span>
                  </div>
                  <p className="text-slate-300">{pro.profession}</p>
                  <p className="text-slate-500">{pro.commune}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Corps principal : Fil d'actualité + Groupes */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Colonne gauche : Fil d'actualité */}
          <div className="lg:col-span-2 space-y-5">
            <form
              onSubmit={(e) => void handlePublier(e)}
              className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5 space-y-3 shadow-xl"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-[#00C2A8]">
                  {activeGroupObj
                    ? tx(lang, `Publier dans « ${activeGroupObj.nom} »`, `Tia na « ${activeGroupObj.nom} »`, `Post in "${activeGroupObj.nom}"`, `Chapisha katika "${activeGroupObj.nom}"`)
                    : tx(lang, 'Publier sur le fil général', 'Tia na nzela ya bato nyonso', 'Post to general feed', 'Chapisha kwenye mlisho mkuu')}
                </span>
                {activeGroupObj && (
                  <button
                    type="button"
                    onClick={() => setSelectedGroupeId(null)}
                    className="text-xs text-slate-400 hover:text-white underline"
                  >
                    {tx(lang, 'Revenir au fil global', 'Zonga na nzela mobimba', 'Back to global feed', 'Rudi kwenye mlisho mkuu')}
                  </button>
                )}
              </div>
              <textarea
                rows={3}
                maxLength={2000}
                value={newTexte}
                onChange={(e) => setNewTexte(e.target.value)}
                placeholder={tx(lang, "Partagez une actualité, une recherche de partenaire, un retour d'expérience...", 'Kabola sango, boluki ya moninga ya mosala...', 'Share news, a partner search, or experience feedback...', 'Shiriki habari, utafutaji wa mshirika au uzoefu...')}
                className="w-full bg-slate-950 border border-slate-700 rounded-2xl p-3.5 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-[#00C2A8] resize-none"
              />
              <div className="flex justify-end">
                <button
                  id="btn-publier-communaute"
                  type="submit"
                  disabled={submitting || !newTexte.trim()}
                  className="px-5 py-2.5 bg-[#00C2A8] hover:bg-emerald-400 disabled:opacity-50 text-[#071A3E] font-black rounded-xl text-sm flex items-center gap-2 transition"
                >
                  <Send className="w-4 h-4" /> {tx(lang, 'Publier', 'Tia', 'Publish', 'Chapisha')}
                </button>
              </div>
            </form>

            <div id="filActualite" className="space-y-4">
              {loading ? (
                <div className="text-center py-12 text-slate-400 text-sm">{tx(lang, 'Chargement du fil Communauté...', 'Kotia masolo ya Communauté...', 'Loading Community feed...', 'Inapakia mlisho wa Jamii...')}</div>
              ) : filteredPublications.length === 0 ? (
                <div className="bg-slate-900/60 border border-slate-800 rounded-3xl p-10 text-center space-y-2">
                  <Sparkles className="w-10 h-10 text-slate-600 mx-auto" />
                  <h3 className="text-base font-bold text-white">{tx(lang, 'Aucune publication pour le moment', 'Lisakoli ezali nanu te', 'No posts yet', 'Hakuna machapisho bado')}</h3>
                  <p className="text-xs text-slate-400">
                    {tx(lang, 'Soyez le premier à partager une actualité ou rejoignez un groupe thématique.', 'Zala ya liboso kokabola sango to kota na groupe.', 'Be the first to share news or join a topic group.', 'Kuwa wa kwanza kushiriki habari au jiunge na kikundi.')}
                  </p>
                </div>
              ) : (
                filteredPublications.map((pub, pubIdx) => {
                  const grp = pub.groupeId ? groupes.find((g) => g.id === pub.groupeId) : null;
                  return (
                    <article
                      key={pub.id}
                      className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5 space-y-3 shadow-lg"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <strong className="text-white text-sm">
                            {pub.auteurNom || tx(lang, 'Membre NAYOpro', 'Mosaleli NAYOpro', 'NAYOpro Member', 'Mwanachama NAYOpro')}
                          </strong>
                          {grp && (
                            <span className="px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/25 font-semibold">
                              {grp.nom}
                            </span>
                          )}
                          {pub.sponsorise && (
                            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-[#FFC107] font-bold">
                              {tx(lang, 'Sponsorisé', 'Ya mbongo', 'Sponsored', 'Imedhaminiwa')}
                            </span>
                          )}
                          {pub.exemple && (
                            <span className="px-2 py-0.5 rounded bg-slate-700/80 text-slate-300 font-bold">
                              {tx(lang, 'Exemple', 'Ndakisa', 'Sample', 'Mfano')}
                            </span>
                          )}
                        </div>
                        {pub.date && (
                          <span className="text-slate-500">{pub.date.toLocaleDateString(lang === 'en' ? 'en-US' : 'fr-FR')}</span>
                        )}
                      </div>
                      <p className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">{pub.texte}</p>
                      <div className="pt-2 border-t border-slate-800/80 flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => void handleLike(pub.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-pink-400 transition"
                        >
                          <Heart className="w-4 h-4" /> {pub.likes}
                        </button>
                        <button
                          id={pubIdx === 0 ? 'btn-commenter' : undefined}
                          type="button"
                          onClick={() => setCommentTargetId(commentTargetId === pub.id ? null : pub.id)}
                          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-400 hover:text-[#00C2A8] transition"
                        >
                          <MessageSquare className="w-4 h-4" /> {tx(lang, 'Commenter', 'Pesa likanisi', 'Comment', 'Toa maoni')}
                        </button>
                      </div>
                      {commentTargetId === pub.id && (
                        <div className="flex gap-2 pt-2">
                          <input
                            type="text"
                            maxLength={1000}
                            value={commentTexte}
                            onChange={(e) => setCommentTexte(e.target.value)}
                            placeholder={tx(lang, 'Écrire un commentaire...', 'Koma likanisi...', 'Write a comment...', 'Andika maoni...')}
                            className="flex-1 bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-[#00C2A8]"
                          />
                          <button
                            type="button"
                            disabled={commentBusy || !commentTexte.trim()}
                            onClick={() => void handleEnvoyerCommentaire(pub.id)}
                            className="px-3.5 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-black disabled:opacity-50"
                          >
                            {tx(lang, 'Envoyer', 'Tinda', 'Send', 'Tuma')}
                          </button>
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          </div>

          {/* Colonne droite : Groupes thématiques */}
          <div id="groupes" className="space-y-4">
            <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <Users className="w-5 h-5 text-[#00C2A8]" /> {tx(lang, 'Groupes', 'Ba Groupes', 'Groups', 'Vikundi')} ({filteredGroupes.length})
                </h3>
                {selectedGroupeId && (
                  <button
                    type="button"
                    onClick={() => setSelectedGroupeId(null)}
                    className="text-xs text-[#00C2A8] hover:underline font-bold"
                  >
                    {tx(lang, 'Tous', 'Nyonso', 'All', 'Vyote')}
                  </button>
                )}
              </div>

              {filteredGroupes.length === 0 ? (
                <div className="text-xs text-slate-400 space-y-3 bg-slate-950 p-4 rounded-2xl border border-slate-800">
                  <p>{tx(lang, 'Aucun groupe enregistré dans Firestore pour le moment.', 'Groupe moko ekomami nanu te.', 'No groups registered yet.', 'Hakuna vikundi vilivyosajiliwa bado.')}</p>
                  {canAdminWrite && (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void handleInitStarterGroups()}
                      className="w-full py-2 bg-[#00C2A8] text-[#071A3E] font-black rounded-xl text-xs hover:bg-emerald-400 transition"
                    >
                      {tx(lang, 'Initialiser les 4 groupes de base', 'Fungola ba groupes 4 ya liboso', 'Initialize the 4 starter groups', 'Anzisha vikundi 4 vya awali')}
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredGroupes.map((grp) => {
                    const joined = mesGroupes.includes(grp.id);
                    const isSelected = selectedGroupeId === grp.id;
                    return (
                      <div
                        key={grp.id}
                        className={`p-4 rounded-2xl border transition space-y-2 ${
                          isSelected
                            ? 'bg-teal-950/40 border-[#00C2A8]'
                            : 'bg-slate-950 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <h4 className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                              <span>{grp.nom}</span>
                              {grp.exemple && (
                                <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 text-[10px] font-bold">
                                  {tx(lang, 'Exemple', 'Ndakisa', 'Sample', 'Mfano')}
                                </span>
                              )}
                            </h4>
                            <span className="text-[11px] text-blue-300 font-semibold">
                              {grp.theme}
                              {typeof grp.membres === 'number' ? ` • ${grp.membres} ${tx(lang, 'membres', 'bato', 'members', 'wanachama')}` : ''}
                            </span>
                          </div>
                        </div>
                        {grp.description && (
                          <p className="text-xs text-slate-400 leading-relaxed">{grp.description}</p>
                        )}
                        <div className="flex gap-2 pt-1">
                          <button
                            id={grp.id === filteredGroupes[0]?.id ? 'btn-rejoindre-groupe' : undefined}
                            type="button"
                            onClick={() => void handleRejoindre(grp.id, grp.nom)}
                            className={`flex-1 py-2 rounded-xl text-xs font-black transition ${
                              joined
                                ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/30'
                                : 'bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E]'
                            }`}
                          >
                            {joined ? tx(lang, 'Membre ✓ (Filtrer)', 'Mosaleli ✓ (Filtrer)', 'Member ✓ (Filter)', 'Mwanachama ✓ (Chuja)') : tx(lang, 'Rejoindre', 'Kota', 'Join', 'Jiunge')}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Création de groupe (Admin uniquement) */}
              {canAdminWrite && (
                <form
                  onSubmit={(e) => void handleCreateGroup(e)}
                  className="pt-4 border-t border-slate-800 space-y-2.5"
                >
                  <p className="text-xs font-bold text-[#FFC107] flex items-center gap-1.5">
                    <PlusCircle className="w-4 h-4" /> {tx(lang, 'Créer un groupe (Admin)', 'Sala groupe (Admin)', 'Create a group (Admin)', 'Unda kikundi (Admin)')}
                  </p>
                  <input
                    type="text"
                    maxLength={120}
                    placeholder={tx(lang, 'Nom du groupe (ex: Entrepreneurs et PME)', 'Kombo ya groupe', 'Group name (e.g. Entrepreneurs & SMEs)', 'Jina la kikundi')}
                    value={adminGrpNom}
                    onChange={(e) => setAdminGrpNom(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500"
                  />
                  <input
                    type="text"
                    maxLength={100}
                    placeholder={tx(lang, 'Thème (ex: Économie & Gestion)', 'Thème', 'Topic (e.g. Economy & Management)', 'Mada')}
                    value={adminGrpTheme}
                    onChange={(e) => setAdminGrpTheme(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500"
                  />
                  <input
                    type="text"
                    maxLength={400}
                    placeholder={tx(lang, 'Description courte...', 'Ndimbola mokuse...', 'Short description...', 'Maelezo mafupi...')}
                    value={adminGrpDesc}
                    onChange={(e) => setAdminGrpDesc(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500"
                  />
                  <button
                    type="submit"
                    className="w-full py-2 bg-[#FFC107] text-[#071A3E] font-black rounded-xl text-xs hover:brightness-105 transition"
                  >
                    {tx(lang, 'Ajouter le groupe', 'Bakisa groupe', 'Add group', 'Ongeza kikundi')}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>

        {/* Publications payantes par ville + Demande d'élargissement */}
        <section id="publications-ville" className="pt-2">
          <PublicationsVillePanel firebaseUid={firebaseUid} />
        </section>
      </div>
    </div>
  );
};

export default CommunauteView;
