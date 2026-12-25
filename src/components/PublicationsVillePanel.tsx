import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Film,
  Globe2,
  Image as ImageIcon,
  Lock,
  MapPin,
  Megaphone,
  Send,
} from 'lucide-react';
import {
  contenuInterdit,
  demanderElargissement,
  fetchMesPublicationsVille,
  fetchPublicationsVillePubliquesSafe,
  PORTEES_ELARGISSEMENT,
  type PorteeElargissement,
  type PublicationVilleDoc,
  soumettrePublicationVille,
  timestampToDate,
  UNITES_DUREE,
  type UniteDuree,
  VIDEO_MAX_OCTETS,
  VIDEO_MAX_SECONDES,
} from '../lib/publicationsVilleService.ts';
import { mergePreserveRealOnEmptyOrError } from '../lib/publicationsResilience.ts';

interface PublicationsVillePanelProps {
  firebaseUid: string | null;
  defaultVille?: string;
}

const VILLES_SUGGEREES = [
  'Kinshasa',
  'Lubumbashi',
  'Goma',
  'Bukavu',
  'Kisangani',
  'Mbuji-Mayi',
  'Matadi',
  'Kananga',
  'Kolwezi',
];

const TYPES_COMPTES = ['Client', 'Prestataire', 'Vendeur', 'Entreprise'] as const;

const STATUT_BADGE: Record<string, { label: string; cls: string }> = {
  en_attente_paiement: {
    label: 'En attente de paiement',
    cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  },
  publiee: {
    label: 'Publiée',
    cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  },
  refusee: {
    label: 'Refusée',
    cls: 'bg-red-500/15 text-red-300 border-red-500/30',
  },
  expiree: {
    label: 'Expirée',
    cls: 'bg-slate-700/40 text-slate-300 border-slate-600/40',
  },
};

export const PublicationsVillePanel: React.FC<PublicationsVillePanelProps> = ({
  firebaseUid,
  defaultVille = 'Kinshasa',
}) => {
  const [villeFiltre, setVilleFiltre] = useState(defaultVille);
  const [publiques, setPubliques] = useState<PublicationVilleDoc[]>([]);
  const [mesPubs, setMesPubs] = useState<PublicationVilleDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadErrorNotice, setLoadErrorNotice] = useState<string | null>(null);

  // Formulaire de soumission
  const [typeCompte, setTypeCompte] = useState<string>('Client');
  const [titre, setTitre] = useState('');
  const [texte, setTexte] = useState('');
  const [ville, setVille] = useState(defaultVille);
  const [duree, setDuree] = useState<number>(3);
  const [unite, setUnite] = useState<UniteDuree>('jours');
  const [photoUrl, setPhotoUrl] = useState('');
  const [afficheUrl, setAfficheUrl] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [videoMeta, setVideoMeta] = useState<{
    nom?: string;
    dureeSecondes?: number;
    tailleOctets?: number;
  } | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Demande d'élargissement
  const [elargVille, setElargVille] = useState(defaultVille);
  const [elargPortee, setElargPortee] = useState<PorteeElargissement>('provincial');
  const [elargMessage, setElargMessage] = useState('');
  const [elargSubmitting, setElargSubmitting] = useState(false);
  const [elargFeedback, setElargFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [showPayGuide, setShowPayGuide] = useState(false);

  const loadPublications = useCallback(async () => {
    setLoading(true);
    try {
      const [pubRes, myList] = await Promise.all([
        fetchPublicationsVillePubliquesSafe(villeFiltre),
        firebaseUid ? fetchMesPublicationsVille(firebaseUid) : Promise.resolve([]),
      ]);
      setPubliques((prev) => {
        const merged = mergePreserveRealOnEmptyOrError(prev, pubRes.items, {
          loadFailed: !pubRes.ok,
          allowIntentionalEmpty: pubRes.ok && pubRes.items.length === 0,
          cacheKey: 'publicationsVille',
        });
        if (!pubRes.ok) {
          setLoadErrorNotice(
            merged.items.length > 0
              ? 'Connexion Firebase temporairement indisponible : affichage des dernières publications de ville réelles connues.'
              : 'Impossible de charger les publications de ville depuis Firebase pour le moment.'
          );
        } else {
          setLoadErrorNotice(null);
        }
        return merged.items;
      });
      if (myList.length > 0 || !firebaseUid) {
        setMesPubs(myList);
      }
    } finally {
      setLoading(false);
    }
  }, [villeFiltre, firebaseUid]);

  useEffect(() => {
    void loadPublications();
  }, [loadPublications]);

  const handleVideoFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    setVideoError(null);
    setVideoMeta(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > VIDEO_MAX_OCTETS) {
      setVideoError('Refusé : Vidéo trop lourde, max 50 Mo.');
      e.target.value = '';
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    const videoEl = document.createElement('video');
    videoEl.preload = 'metadata';
    videoEl.onloadedmetadata = () => {
      const secs = Math.round(videoEl.duration || 0);
      URL.revokeObjectURL(objectUrl);
      if (secs > VIDEO_MAX_SECONDES) {
        setVideoError('Refusé : Vidéo max 2 minutes (120 secondes).');
        setVideoMeta(null);
        return;
      }
      setVideoMeta({
        nom: file.name,
        dureeSecondes: secs,
        tailleOctets: file.size,
      });
    };
    videoEl.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      setVideoMeta({
        nom: file.name,
        tailleOctets: file.size,
      });
    };
    videoEl.src = objectUrl;
  };

  const handleSubmitPub = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);

    if (!firebaseUid) {
      setFeedback({ ok: false, text: 'Connecte-toi avec ton compte pour soumettre une publication.' });
      return;
    }
    if (videoError) {
      setFeedback({ ok: false, text: videoError });
      return;
    }
    if (contenuInterdit(titre) || contenuInterdit(texte)) {
      setFeedback({ ok: false, text: 'Accès refusé : Contenu non conforme à NAYOpro.' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await soumettrePublicationVille({
        userId: firebaseUid,
        typeCompte,
        titre,
        texte,
        ville,
        duree,
        unite,
        photo: photoUrl || null,
        affiche: afficheUrl || null,
        video: videoUrl || videoMeta ? { url: videoUrl, ...(videoMeta || {}) } : null,
      });
      setFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        setTitre('');
        setTexte('');
        setPhotoUrl('');
        setAfficheUrl('');
        setVideoUrl('');
        setVideoMeta(null);
        await loadPublications();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitElargissement = async (e: React.FormEvent) => {
    e.preventDefault();
    setElargFeedback(null);
    if (!firebaseUid) {
      setElargFeedback({ ok: false, text: 'Connecte-toi avec ton compte pour envoyer une demande.' });
      return;
    }
    setElargSubmitting(true);
    try {
      const res = await demanderElargissement({
        userId: firebaseUid,
        villeActuelle: elargVille,
        porteeDemandee: elargPortee,
        message: elargMessage,
      });
      setElargFeedback({ ok: res.ok, text: res.message });
      if (res.ok) {
        setElargMessage('');
      }
    } finally {
      setElargSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Fil public filtré par ville */}
      <div className="bg-slate-900/90 border border-slate-800 rounded-3xl p-5 md:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h3 className="text-lg font-black text-white flex items-center gap-2">
              <MapPin className="w-5 h-5 text-[#00C2A8]" /> Publications actives dans ta ville
            </h3>
            <p className="text-xs text-slate-400">
              Seules les publications payées, validées et conformes s&apos;affichent publiquement dans la ville ciblée.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              list="nayopro-villes-filtre"
              value={villeFiltre}
              onChange={(e) => setVilleFiltre(e.target.value)}
              placeholder="Filtrer par ville..."
              className="bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-[#00C2A8]"
            />
            <datalist id="nayopro-villes-filtre">
              {VILLES_SUGGEREES.map((v) => (
                <option key={v} value={v} />
              ))}
            </datalist>
            <button
              type="button"
              onClick={() => void loadPublications()}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-slate-200 transition"
            >
              Actualiser
            </button>
          </div>
        </div>

        {loadErrorNotice && (
          <div className="rounded-xl px-3.5 py-2.5 text-xs font-semibold bg-amber-950/40 border border-amber-500/40 text-amber-200 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
            <span>{loadErrorNotice}</span>
          </div>
        )}

        {loading ? (
          <p className="text-xs text-slate-400 py-4 text-center">Chargement des publications de {villeFiltre || 'toutes les villes'}...</p>
        ) : publiques.length === 0 ? (
          <div className="bg-slate-950/60 border border-slate-800 rounded-2xl p-5 text-center text-xs text-slate-400">
            Aucune publication active pour « {villeFiltre || 'cette ville'} » pour le moment.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {publiques.map((pub) => {
              const finDate = timestampToDate(pub.date_fin);
              const imgPreview = pub.afficheUrl || pub.photoUrl;
              return (
                <div key={pub.id} className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden flex flex-col">
                  {imgPreview && (
                    <img src={imgPreview} alt={pub.titre} className="w-full h-40 object-cover bg-slate-900" />
                  )}
                  <div className="p-4 space-y-2 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span className="px-2 py-0.5 rounded bg-[#00C2A8]/15 text-[#00C2A8] font-bold">
                        {pub.ville} • {pub.typeCompte}
                      </span>
                      {finDate && (
                        <span className="text-slate-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Jusqu&apos;au {finDate.toLocaleDateString('fr-FR')}
                        </span>
                      )}
                    </div>
                    <h4 className="text-sm font-black text-white">{pub.titre}</h4>
                    <p className="text-xs text-slate-300 leading-relaxed whitespace-pre-line">{pub.texte}</p>
                    {pub.videoUrl && (
                      <a
                        href={pub.videoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-400 hover:text-blue-300 pt-1"
                      >
                        <Film className="w-3.5 h-3.5" /> Voir la vidéo
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 2. Soumettre une publication payante par ville */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={handleSubmitPub}
          className="lg:col-span-2 bg-slate-900/90 border border-slate-800 rounded-3xl p-5 md:p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <div className="p-2.5 bg-[#00C2A8]/20 text-[#00C2A8] rounded-xl">
              <Megaphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-black text-white">Publier une annonce dans ta ville</h3>
              <p className="text-xs text-slate-400">
                Clients, Prestataires, Vendeurs et Entreprises. Toute soumission démarre bloquée en attente de paiement et de validation. Vidéo max 2 min / 50 Mo.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-slate-300 font-semibold">Type de compte</span>
              <select
                value={typeCompte}
                onChange={(e) => setTypeCompte(e.target.value)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 focus:outline-none focus:border-[#00C2A8]"
              >
                {TYPES_COMPTES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-slate-300 font-semibold">Ville ciblée *</span>
              <input
                list="nayopro-villes-pub"
                value={ville}
                onChange={(e) => setVille(e.target.value)}
                placeholder="Ex : Kinshasa"
                required
                maxLength={100}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 focus:outline-none focus:border-[#00C2A8]"
              />
              <datalist id="nayopro-villes-pub">
                {VILLES_SUGGEREES.map((v) => (
                  <option key={v} value={v} />
                ))}
              </datalist>
            </label>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-300 font-semibold">Titre de la publication *</span>
            <input
              type="text"
              value={titre}
              onChange={(e) => setTitre(e.target.value)}
              placeholder="Ex : Promotion climatisation à Gombe"
              required
              maxLength={160}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 focus:outline-none focus:border-[#00C2A8]"
            />
          </label>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-300 font-semibold">Texte / Description</span>
            <textarea
              value={texte}
              onChange={(e) => setTexte(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="Décris ton offre, service ou événement..."
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 focus:outline-none focus:border-[#00C2A8]"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-slate-300 font-semibold">Durée (1 - 365)</span>
              <input
                type="number"
                min={1}
                max={365}
                value={duree}
                onChange={(e) => setDuree(Number(e.target.value))}
                required
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 focus:outline-none focus:border-[#00C2A8]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-slate-300 font-semibold">Unité</span>
              <select
                value={unite}
                onChange={(e) => setUnite(e.target.value as UniteDuree)}
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2.5 text-slate-100 focus:outline-none focus:border-[#00C2A8]"
              >
                {UNITES_DUREE.map((u) => (
                  <option key={u} value={u}>
                    {u.charAt(0).toUpperCase() + u.slice(1)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-slate-300 font-semibold flex items-center gap-1">
                <ImageIcon className="w-3.5 h-3.5 text-slate-400" /> Lien photo (optionnel)
              </span>
              <input
                type="url"
                value={photoUrl}
                onChange={(e) => setPhotoUrl(e.target.value)}
                maxLength={500}
                placeholder="https://..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-[#00C2A8]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-slate-300 font-semibold flex items-center gap-1">
                <ImageIcon className="w-3.5 h-3.5 text-slate-400" /> Lien affiche (optionnel)
              </span>
              <input
                type="url"
                value={afficheUrl}
                onChange={(e) => setAfficheUrl(e.target.value)}
                maxLength={500}
                placeholder="https://..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-[#00C2A8]"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1 text-xs">
              <span className="text-slate-300 font-semibold flex items-center gap-1">
                <Film className="w-3.5 h-3.5 text-slate-400" /> Lien vidéo (optionnel)
              </span>
              <input
                type="url"
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                maxLength={500}
                placeholder="https://..."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-[#00C2A8]"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-slate-300 font-semibold">Vérifier un fichier vidéo local (max 2 min / 50 Mo)</span>
              <input
                type="file"
                accept="video/*"
                onChange={handleVideoFileSelect}
                className="w-full text-[11px] text-slate-300 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-slate-800 file:text-slate-200 file:font-semibold hover:file:bg-slate-700"
              />
            </label>
          </div>

          {videoError && (
            <div className="rounded-xl px-3 py-2 text-xs font-semibold bg-red-500/10 border border-red-500/30 text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" /> {videoError}
            </div>
          )}
          {videoMeta && !videoError && (
            <div className="rounded-xl px-3 py-2 text-xs bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
              Vidéo vérifiée : {videoMeta.nom}
              {typeof videoMeta.dureeSecondes === 'number' ? ` • ${videoMeta.dureeSecondes}s` : ''}
              {typeof videoMeta.tailleOctets === 'number' ? ` • ${(videoMeta.tailleOctets / (1024 * 1024)).toFixed(1)} Mo` : ''}
            </div>
          )}

          <div className="rounded-xl px-3 py-2.5 text-[11px] bg-slate-950 border border-slate-800 text-slate-300 flex items-start gap-2">
            <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              Le tarif exact est communiqué selon la ville et la durée choisies (aucun prix définitif figé). La publication reste bloquée jusqu&apos;au paiement et à la validation NAYOpro.
            </span>
          </div>

          {feedback && (
            <div
              className={`rounded-xl px-3.5 py-2.5 text-xs font-semibold flex items-center gap-2 border ${
                feedback.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-300'
              }`}
            >
              {feedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
              <span>{feedback.text}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              id="btn-publier-ville"
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-teal-400 text-[#071A3E] font-black text-xs flex items-center justify-center gap-2 disabled:opacity-60 transition"
            >
              <Send className="w-4 h-4" />
              {submitting ? 'Envoi en cours...' : 'Soumettre la publication'}
            </button>
            <button
              id="btn-payer"
              type="button"
              onClick={() => setShowPayGuide((prev) => !prev)}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-[#FFC107] border border-amber-500/30 font-bold text-xs transition"
            >
              {showPayGuide ? 'Masquer infos paiement' : 'Comment payer ?'}
            </button>
          </div>
          {showPayGuide && (
            <div className="rounded-xl px-3.5 py-2.5 text-xs bg-amber-950/30 border border-amber-500/30 text-amber-100">
              Après soumission, ton annonce reste bloquée jusqu’au paiement par les moyens affichés sur NAYOpro. Une fois vérifié, l’Admin valide et l’annonce s’affiche immédiatement dans ta ville.
            </div>
          )}
        </form>

        {/* 3. Contacter NAYOpro pour Provincial / National / International */}
        <form
          onSubmit={handleSubmitElargissement}
          className="bg-gradient-to-b from-slate-900 to-slate-950 border border-amber-500/30 rounded-3xl p-5 space-y-4 h-fit"
        >
          <div className="flex items-start gap-2.5">
            <div className="p-2 bg-amber-500/20 text-[#FFC107] rounded-xl">
              <Globe2 className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-black text-white">
                Contacter NAYOpro pour Provincial / National / International
              </h3>
              <p className="text-[11px] text-slate-400 mt-0.5">
                Pour diffuser au-delà de ta ville, envoie ta demande : l&apos;Admin fixe le prix et valide manuellement.
              </p>
            </div>
          </div>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-300 font-semibold">Ville actuelle</span>
            <input
              type="text"
              value={elargVille}
              onChange={(e) => setElargVille(e.target.value)}
              maxLength={100}
              required
              placeholder="Ex : Kinshasa"
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </label>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-300 font-semibold">Portée souhaitée</span>
            <select
              value={elargPortee}
              onChange={(e) => setElargPortee(e.target.value as PorteeElargissement)}
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-amber-400"
            >
              {PORTEES_ELARGISSEMENT.map((p) => (
                <option key={p} value={p}>
                  {p.charAt(0).toUpperCase() + p.slice(1)}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1 text-xs">
            <span className="text-slate-300 font-semibold">Message / besoin</span>
            <textarea
              value={elargMessage}
              onChange={(e) => setElargMessage(e.target.value)}
              rows={3}
              maxLength={1500}
              required
              placeholder="Ex : Je souhaite toucher toute la province du Haut-Katanga pendant 2 semaines..."
              className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3 py-2 text-slate-100 focus:outline-none focus:border-amber-400"
            />
          </label>

          {elargFeedback && (
            <div
              className={`rounded-xl px-3 py-2 text-xs font-semibold border ${
                elargFeedback.ok
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-red-500/10 border-red-500/30 text-red-300'
              }`}
            >
              {elargFeedback.text}
            </div>
          )}

          <button
            id="btn-contacter-nayopro"
            type="submit"
            disabled={elargSubmitting}
            className="w-full py-2.5 rounded-xl bg-[#FFC107] hover:bg-amber-400 text-slate-950 font-black text-xs disabled:opacity-60 transition"
          >
            {elargSubmitting ? 'Envoi...' : 'Envoyer la demande'}
          </button>
        </form>
      </div>

      {/* 4. Mes soumissions */}
      {firebaseUid && mesPubs.length > 0 && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-5 space-y-3">
          <h4 className="text-sm font-black text-white">Mes soumissions par ville ({mesPubs.length})</h4>
          <div className="space-y-2">
            {mesPubs.map((pub) => {
              const badge = STATUT_BADGE[pub.statut] || STATUT_BADGE.en_attente_paiement;
              return (
                <div
                  key={pub.id}
                  className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
                >
                  <div>
                    <p className="font-bold text-white">{pub.titre}</p>
                    <p className="text-slate-400">
                      {pub.ville} • {pub.duree} {pub.unite}
                      {pub.raison_refus ? ` • Motif : ${pub.raison_refus}` : ''}
                    </p>
                  </div>
                  <span className={`px-2.5 py-1 rounded-full border font-bold w-fit ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export default PublicationsVillePanel;
