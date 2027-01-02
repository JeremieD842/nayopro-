import React, { useMemo, useState } from 'react';
import {
  Bot,
  Camera,
  CheckCircle2,
  Flag,
  Heart,
  MapPin,
  MessageCircle,
  Phone,
  Pin,
  Plus,
  Search,
  Send,
  ShieldCheck,
  Truck,
  Video,
  X,
} from 'lucide-react';
import { DRC_PROVINCES, DRC_PROVINCE_CITIES } from '../data/kinshasaData.ts';
import { api, getContactGoUrl } from '../lib/api.ts';
import { hasCardPhone } from '../lib/cardFormat.ts';
import { uploadUserMediaToStorage } from '../lib/firestoreSync.ts';
import { mirrorEspacePostToFirestore } from '../lib/publicationsResilience.ts';
import { formatPriceInCurrency } from '../lib/currencyMath.ts';
import { fieldErrorClass, FieldErrorText, focusAndShakeField } from '../lib/formValidation.ts';
import { translateDynamicContent, tx, useLanguage } from '../lib/i18n.tsx';
import {
  MAX_VIDEO_DURATION_SECONDS,
  MEDIA_UPLOAD_LIMIT_BANNER,
  PHOTO_ONLY_INPUT_ACCEPT,
  validatePhotoFile,
  validateVideoFile,
} from '../lib/mediaUpload.ts';
import { detectMaliciousPayload, MAX_COMMENT_LENGTH, sanitizeUserInput } from '../lib/security.ts';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import { compressImageFile } from '../lib/v5Assets.ts';
import type {
  CurrencyCode,
  EspacePost,
  EspacePostType,
  ExchangeRates,
  UserAccount,
} from '../types.ts';

interface EspaceNayoViewProps {
  posts: EspacePost[];
  currentUser: UserAccount | null;
  currency: CurrencyCode;
  exchangeRates: ExchangeRates;
  onPostUpdated: (post: EspacePost) => void;
  onPostCreated: (post: EspacePost) => void;
  onRequireAuth: () => void;
}

const POST_TYPE_STYLES: Record<
  EspacePostType,
  { badge: string; label: string; border: string }
> = {
  DEMANDE: {
    badge: 'bg-blue-600 text-white',
    label: 'DEMANDE',
    border: 'border-blue-200',
  },
  VENTE: {
    badge: 'bg-emerald-600 text-white',
    label: 'VENTE MATÉRIAUX',
    border: 'border-emerald-200',
  },
  TRAVAIL: {
    badge: 'bg-amber-500 text-slate-950',
    label: 'TRAVAIL / RÉALISATION',
    border: 'border-amber-200',
  },
};

export const EspaceNayoView: React.FC<EspaceNayoViewProps> = ({
  posts,
  currentUser,
  currency,
  exchangeRates,
  onPostUpdated,
  onPostCreated,
  onRequireAuth,
}) => {
  const { lang } = useLanguage();

  const postTypeStyles: Record<
    EspacePostType,
    { badge: string; label: string; border: string }
  > = {
    DEMANDE: {
      badge: 'bg-blue-600 text-white',
      label: tx(lang, 'DEMANDE', 'SƐNGA', 'REQUEST', 'OMBI'),
      border: 'border-blue-200',
    },
    VENTE: {
      badge: 'bg-emerald-600 text-white',
      label: tx(lang, 'VENTE MATÉRIAUX', 'KOTƐKISA BILOKO', 'MATERIALS SALE', 'UUZAJI WA VIFAA'),
      border: 'border-emerald-200',
    },
    TRAVAIL: {
      badge: 'bg-amber-500 text-slate-950',
      label: tx(lang, 'TRAVAIL / RÉALISATION', 'MOSALA / MISALA', 'WORK / PORTFOLIO', 'KAZI / MRADI'),
      border: 'border-amber-200',
    },
  };

  const [filterType, setFilterType] = useState<'ALL' | EspacePostType>('ALL');
  const [onlyMyProvince, setOnlyMyProvince] = useState(false);
  const [onlyMyCommune, setOnlyMyCommune] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [composerOpen, setComposerOpen] = useState(false);

  // Composer form
  const [postType, setPostType] = useState<EspacePostType>('DEMANDE');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [province, setProvince] = useState(currentUser?.province || 'Kinshasa');
  const [commune, setCommune] = useState(currentUser?.commune || 'Gombe');
  const [priceCdf, setPriceCdf] = useState('');
  const [quantityLabel, setQuantityLabel] = useState('');
  const [deliveryToday, setDeliveryToday] = useState(true);
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [mediaUploading, setMediaUploading] = useState(false);
  const [mediaProgress, setMediaProgress] = useState(0);
  const [mediaStatus, setMediaStatus] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { isLocked, runLocked } = useActionLock();

  // Comments & reports inline state
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({});
  const [reportingPostId, setReportingPostId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');

  const availableCities = useMemo(
    () => DRC_PROVINCE_CITIES[province] || ['Centre-Ville'],
    [province]
  );

  const filteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      if (currentUser?.role !== 'ADMIN') {
        if (p.hidden === true || p.isPublished === false) return false;
        const rawStatus = (p.status || '').trim().toLowerCase();
        if (rawStatus && rawStatus !== 'approuvee') return false;
      }
      if (filterType !== 'ALL' && p.type !== filterType) return false;
      if (onlyMyProvince && currentUser?.province && p.province !== currentUser.province) return false;
      if (onlyMyCommune && currentUser?.commune && p.commune !== currentUser.commune) return false;
      if (q) {
        const hay = `${p.title} ${p.description} ${p.commune} ${p.province} ${p.authorName} ${p.quantityLabel || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [posts, filterType, onlyMyProvince, onlyMyCommune, searchQuery, currentUser]);

  const handleMediaUpload = async (file: File, kind: 'PHOTO' | 'VIDEO') => {
    setFeedback(null);
    if (kind === 'PHOTO') {
      const check = validatePhotoFile(file);
      if (!check.ok) {
        setFeedback({ type: 'err', text: check.error });
        return;
      }
      setMediaUploading(true);
      setMediaProgress(5);
      setMediaStatus(`${tx(lang, 'Chargement photo', 'Ezali kotya fɔtɔ', 'Uploading photo', 'Inapakia picha')} (${(file.size / (1024 * 1024)).toFixed(1)} MB)...`);
      try {
        if (file.size <= 4_000_000) {
          const compressed = await compressImageFile(file, 1024, 0.78);
          setPhotoDataUrl(compressed);
          setMediaProgress(100);
        } else {
          const url = await uploadUserMediaToStorage(file, {
            onProgress: (pct) => setMediaProgress(Math.max(5, Math.min(100, Math.round(pct)))),
            onStatusNotice: (msg) => setMediaStatus(msg),
          });
          setPhotoDataUrl(url);
          setMediaProgress(100);
        }
      } catch (err) {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : tx(lang, 'Impossible de traiter cette photo.', 'Ekoki te kosala na fɔtɔ oyo.', 'Unable to process this photo.', 'Imeshindwa kuchakata picha hii.'),
        });
      } finally {
        setMediaUploading(false);
      }
      return;
    }

    const dur = await new Promise<number>((resolve) => {
      const u = URL.createObjectURL(file);
      const v = document.createElement('video');
      v.preload = 'metadata';
      const done = (d: number) => {
        try { URL.revokeObjectURL(u); } catch {}
        resolve(Number.isFinite(d) ? d : 0);
      };
      const tId = window.setTimeout(() => done(0), 5000);
      v.onloadedmetadata = () => { window.clearTimeout(tId); done(v.duration || 0); };
      v.onerror = () => { window.clearTimeout(tId); done(0); };
      v.src = u;
    });
    const check = validateVideoFile(file, dur > 0 ? dur : undefined);
    if (!check.ok) {
      setFeedback({ type: 'err', text: check.error });
      return;
    }
    if (dur > MAX_VIDEO_DURATION_SECONDS) {
      setFeedback({ type: 'err', text: tx(lang, 'Vidéo trop longue (max 5 minutes / 500 Mo).', 'Video eleki molai (max miniti 5 / 500 Mo).', 'Video too long (max 5 minutes / 500 MB).', 'Video ni ndefu mno (upeo dakika 5 / 500 MB).') });
      return;
    }
    setMediaUploading(true);
    setMediaProgress(2);
    setMediaStatus(`${tx(lang, 'Compression auto & envoi vidéo', 'Ezali kotinda video', 'Compressing & uploading video', 'Inapakia video')} (${(file.size / (1024 * 1024)).toFixed(1)} MB)...`);
    try {
      const url = await uploadUserMediaToStorage(file, {
        onProgress: (pct) => setMediaProgress(Math.max(2, Math.min(100, Math.round(pct)))),
        onStatusNotice: (msg) => setMediaStatus(msg),
      });
      setVideoUrl(url);
      setMediaProgress(100);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : tx(lang, "Échec de l'envoi vidéo.", 'Kotinda video ekweyi.', 'Video upload failed.', 'Upakiaji wa video umeshindwa.'),
      });
    } finally {
      setMediaUploading(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const errs: Record<string, string> = {};
    if (title.trim().length < 3) {
      errs['espace-title'] = tx(lang, 'Veuillez entrer un titre (min. 3 caractères).', 'Koma motó ya likambo (ata makomi 3).', 'Please enter a title (min. 3 chars).', 'Tafadhali weka kichwa (angalau herufi 3).');
    }
    if (description.trim().length < 5) {
      errs['espace-description'] = tx(lang, 'Veuillez décrire votre publication (min. 5 caractères).', 'Limbola lisakoli na yo (ata makomi 5).', 'Please describe your post (min. 5 chars).', 'Tafadhali eleza chapisho lako (angalau herufi 5).');
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      focusAndShakeField(Object.keys(errs)[0]);
      return;
    }
    setFieldErrors((prev) => ({ ...prev, 'espace-title': '', 'espace-description': '' }));
    await runLocked('espace-publish', async () => {
      setSubmitting(true);
      setFeedback(null);
      try {
        const res = await api.createEspacePost({
          type: postType,
          title: title.trim(),
          description: description.trim(),
          province,
          commune,
          quartier: currentUser.quartier,
          priceCdf: priceCdf ? Number(priceCdf) : null,
          quantityLabel: postType === 'VENTE' ? quantityLabel.trim() || undefined : undefined,
          deliveryToday: postType === 'VENTE' ? deliveryToday : false,
          photoDataUrl: photoDataUrl || undefined,
          videoUrl: videoUrl || undefined,
          lang,
        });
        onPostCreated(res.post);
        void mirrorEspacePostToFirestore(res.post);
        setTitle('');
        setDescription('');
        setPriceCdf('');
        setQuantityLabel('');
        setPhotoDataUrl('');
        setVideoUrl('');
        setMediaProgress(0);
        setMediaStatus('');
        setComposerOpen(false);
        setFeedback({ type: 'ok', text: tx(lang, 'Publication ajoutée dans Espace NAYO !', 'Lisakoli ebakisami na Espace NAYO !', 'Post added to Espace NAYO!', 'Chapisho limeongezwa kwenye Espace NAYO!') });
      } catch (err) {
        const raw = err instanceof Error ? err.message : '';
        const cleanErr = raw && !/^\s*\{|permission|firebase|auth\//i.test(raw)
          ? raw
          : tx(lang, 'Erreur lors de la publication.', 'Libunga ntango ya kotya lisakoli.', 'Error while publishing.', 'Hitilafu wakati wa kuchapisha.');
        setFeedback({
          type: 'err',
          text: cleanErr,
        });
      } finally {
        setSubmitting(false);
      }
    });
  };

  const handleLike = async (postId: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    await runLocked(`espace-like-${postId}`, async () => {
      try {
        const res = await api.likeEspacePost(postId);
        onPostUpdated(res.post);
      } catch {
        // ignore
      }
    });
  };

  const handleComment = async (postId: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const rawText = (commentDrafts[postId] || '').trim();
    const fieldKey = `espace-comment-${postId}`;
    if (!rawText) {
      setFieldErrors((prev) => ({
        ...prev,
        [fieldKey]: tx(lang, 'Veuillez écrire un commentaire.', 'Koma likanisi liboso.', 'Please write a comment.', 'Tafadhali andika maoni.'),
      }));
      focusAndShakeField(fieldKey);
      return;
    }
    const threat = detectMaliciousPayload(rawText);
    if (threat.malicious) {
      setFieldErrors((prev) => ({
        ...prev,
        [fieldKey]: tx(lang, 'Contenu bloqué pour raisons de sécurité.', 'Makambo ekangami mpo na bokɛngɛli.', 'Content blocked for security reasons.', 'Maudhui yamezuiwa kwa sababu za kiusalama.'),
      }));
      focusAndShakeField(fieldKey);
      return;
    }
    const text = sanitizeUserInput(rawText, MAX_COMMENT_LENGTH);
    if (!text) return;
    setFieldErrors((prev) => ({ ...prev, [fieldKey]: '' }));
    await runLocked(`espace-comment-${postId}`, async () => {
      try {
        const res = await api.commentEspacePost(postId, text);
        onPostUpdated(res.post);
        setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
      } catch {
        // ignore
      }
    });
  };

  const handleReport = async (postId: string) => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    const fieldKey = `espace-report-${postId}`;
    if (reportReason.trim().length < 3) {
      setFieldErrors((prev) => ({
        ...prev,
        [fieldKey]: tx(lang, 'Indiquez le motif (min. 3 caractères).', 'Pesa ntina (ata makomi 3).', 'Enter a reason (min. 3 chars).', 'Weka sababu (angalau herufi 3).'),
      }));
      focusAndShakeField(fieldKey);
      return;
    }
    setFieldErrors((prev) => ({ ...prev, [fieldKey]: '' }));
    await runLocked(`espace-report-${postId}`, async () => {
      try {
        const res = await api.reportEspacePost(postId, reportReason.trim());
        onPostUpdated(res.post);
        setReportingPostId(null);
        setReportReason('');
        setFeedback({ type: 'ok', text: tx(lang, 'Signalement envoyé au Fondateur NAYOPRO.', 'Liyebisi etindami epai ya Mobandisi ya NAYOPRO.', 'Report sent to NAYOPRO Founder.', 'Ripoti imetumwa kwa Mwanzilishi wa NAYOPRO.') });
      } catch (err) {
        setFeedback({
          type: 'err',
          text: err instanceof Error ? err.message : tx(lang, 'Impossible de signaler.', 'Ekoki koyebisa te.', 'Unable to report.', 'Imeshindwa kuripoti.'),
        });
      }
    });
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-5">
      {/* Header Banner */}
      <div className="bg-[#071A3E] text-white rounded-3xl p-5 sm:p-7 shadow-xl border border-white/10">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#00C2A8] mb-1">
              <ShieldCheck className="w-4 h-4" />
              {tx(lang, 'Espace NAYO · Réseau Pro RDC', 'Espace NAYO · Rɛzo Pro RDC', 'Espace NAYO · DRC Pro Network', 'Espace NAYO · Mtandao Pro DRC')}
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {tx(lang, 'Demandes, Ventes Matériaux & Réalisations', 'Bosɛngi, Botɛkisi Biloko & Misala', 'Requests, Material Sales & Completed Work', 'Maombi, Mauzo ya Vifaa & Kazi')}
            </h1>
            <p className="text-sm text-slate-300 mt-1">
              {tx(
                lang,
                'Publiez votre besoin, vendez votre stock ou montrez votre travail à toute votre province.',
                'Bimisa bosɛnga na yo, tɛkisa biloko na yo to lakisa mosala na yo na etuka mobimba.',
                'Post your request, sell your stock, or showcase your work across your province.',
                'Chapisha hitaji lako, uza bidhaa zako au onyesha kazi yako kwa mkoa wako wote.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!currentUser) {
                onRequireAuth();
                return;
              }
              setComposerOpen((v) => !v);
            }}
            className="inline-flex items-center justify-center gap-2 bg-[#00C2A8] hover:bg-[#00b098] text-[#071A3E] font-extrabold text-sm px-5 py-3 rounded-2xl shadow-lg whitespace-nowrap shrink-0 transition"
          >
            <Plus className="w-4 h-4" />
            {tx(lang, 'Publier dans Espace NAYO', 'Tyá na Espace NAYO', 'Post in Espace NAYO', 'Chapisha katika Espace NAYO')}
          </button>
        </div>

        {/* Filtres rapides */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <div className="md:col-span-5 relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tx(lang, 'Chercher : plombier, sable, travail, commune...', 'Luka : plombier, zɛlo, mosala, komini...', 'Search: plumber, sand, work, district...', 'Tafuta: fundi bomba, mchanga, kazi, wilaya...')}
              className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-white/10 border border-white/15 text-sm text-white placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-[#00C2A8]"
            />
          </div>
          <div className="md:col-span-7 flex flex-wrap items-center gap-2">
            {(
              [
                ['ALL', tx(lang, 'Toutes', 'Nyonso', 'All', 'Zote')],
                ['DEMANDE', tx(lang, 'Demandes', 'Bosɛngi', 'Requests', 'Maombi')],
                ['VENTE', tx(lang, 'Ventes', 'Botɛkisi', 'Sales', 'Mauzo')],
                ['TRAVAIL', tx(lang, 'Travaux', 'Misala', 'Work', 'Kazi')],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setFilterType(k)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                  filterType === k
                    ? 'bg-[#00C2A8] text-[#071A3E]'
                    : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                {lbl}
              </button>
            ))}
            {currentUser?.province && (
              <button
                type="button"
                onClick={() => setOnlyMyProvince((v) => !v)}
                className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                  onlyMyProvince ? 'bg-[#FFC107] text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                {tx(lang, 'Ma Province', 'Etuka na ngai', 'My Province', 'Mkoa Wangu')} ({currentUser.province})
              </button>
            )}
            {currentUser?.commune && (
              <button
                type="button"
                onClick={() => setOnlyMyCommune((v) => !v)}
                className={`px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                  onlyMyCommune ? 'bg-[#FFC107] text-slate-950' : 'bg-white/10 text-slate-200 hover:bg-white/20'
                }`}
              >
                {tx(lang, 'Ma Commune', 'Komini na ngai', 'My District', 'Wilaya Yangu')} ({currentUser.commune})
              </button>
            )}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-sm font-semibold flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              : 'bg-rose-50 text-rose-800 border border-rose-200'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}>
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Composer */}
      {composerOpen && (
        <form
          noValidate
          onSubmit={handlePublish}
          className="bg-white rounded-3xl border border-slate-200 p-5 sm:p-6 shadow-md space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-extrabold text-[#071A3E]">
              {tx(lang, 'Nouvelle publication Espace NAYO', 'Lisakoli ya sika na Espace NAYO', 'New Espace NAYO Post', 'Chapisho Jipya la Espace NAYO')}
            </h2>
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="text-slate-400 hover:text-slate-700"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {(
              [
                ['DEMANDE', tx(lang, 'Demande (Client)', 'Bosɛngi (Kiliya)', 'Request (Client)', 'Ombi (Mteja)')],
                ['VENTE', tx(lang, 'Vente (Matériaux)', 'Botɛkisi (Biloko)', 'Sale (Materials)', 'Mauzo (Vifaa)')],
                ['TRAVAIL', tx(lang, 'Travail (Expert)', 'Mosala (Mosalisi)', 'Work (Expert)', 'Kazi (Mtaalamu)')],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setPostType(k)}
                className={`py-2.5 px-3 rounded-xl text-xs font-extrabold border transition ${
                  postType === k
                    ? 'bg-[#071A3E] text-white border-[#071A3E]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <input
                id="espace-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  if (fieldErrors['espace-title']) setFieldErrors((prev) => ({ ...prev, 'espace-title': '' }));
                }}
                placeholder={
                  postType === 'DEMANDE'
                    ? tx(lang, 'Ex: Cherche plombier urgent pour fuite', 'Ndakisa: Koluka plombier nokinoki mpo na mai', 'E.g., Urgent plumber needed for leak', 'Mfano: Nahitaji fundi bomba haraka')
                    : postType === 'VENTE'
                      ? tx(lang, 'Ex: 15 Tonnes de Sable du Fleuve disponibles', 'Ndakisa: Tɔni 15 ya zɛlo ya ebale ezali', 'E.g., 15 Tons of River Sand available', 'Mfano: Tani 15 za mchanga wa mto zinapatikana')
                      : tx(lang, 'Ex: Rénovation électrique complète villa 4 chambres', 'Ndakisa: Bobongisi kura mobimba na ndako ya shambrɛ 4', 'E.g., Full electrical renovation 4-bed villa', 'Mfano: Ukarabati kamili wa umeme nyumba ya vyumba 4')
                }
                className={fieldErrorClass(Boolean(fieldErrors['espace-title']), 'w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#00C2A8]')}
              />
              <FieldErrorText message={fieldErrors['espace-title']} />
            </div>
            <input
              type="number"
              min={0}
              value={priceCdf}
              onChange={(e) => setPriceCdf(e.target.value)}
              placeholder={tx(lang, 'Prix / Budget estimé en CDF (optionnel)', 'Ntalo / Budget na CDF (soki olingi)', 'Estimated Price / Budget in CDF (optional)', 'Bei / Bajeti katika CDF (si lazima)')}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#00C2A8]"
            />
          </div>

          <div>
            <textarea
              id="espace-description"
              rows={3}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (fieldErrors['espace-description']) setFieldErrors((prev) => ({ ...prev, 'espace-description': '' }));
              }}
              placeholder={tx(
                lang,
                'Décrivez clairement votre besoin, stock ou réalisation (sans publier votre avenue/parcelle)...',
                'Limbola malamu bosɛnga, biloko to mosala na yo (kotya te balabala/ndako na yo)...',
                'Clearly describe your need, stock or work (without posting your street/house number)...',
                'Eleza wazi hitaji lako, bidhaa au kazi (bila kuweka mtaa/namba ya nyumba)...'
              )}
              className={fieldErrorClass(Boolean(fieldErrors['espace-description']), 'w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#00C2A8]')}
            />
            <FieldErrorText message={fieldErrors['espace-description']} />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <select
              value={province}
              onChange={(e) => {
                const nextP = e.target.value;
                setProvince(nextP);
                setCommune((DRC_PROVINCE_CITIES[nextP] || ['Centre-Ville'])[0]);
              }}
              className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white"
            >
              {DRC_PROVINCES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <select
              value={commune}
              onChange={(e) => setCommune(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white"
            >
              {availableCities.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
            <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer hover:bg-slate-50">
              <Camera className="w-4 h-4 text-[#00C2A8]" />
              {photoDataUrl ? tx(lang, 'Photo ajoutée ✓', 'Fɔtɔ ebakisami ✓', 'Photo added ✓', 'Picha imeongezwa ✓') : tx(lang, 'Photo (50 Mo)', 'Fɔtɔ (50 Mo)', 'Photo (50 MB)', 'Picha (50 MB)')}
              <input
                type="file"
                accept={PHOTO_ONLY_INPUT_ACCEPT}
                disabled={mediaUploading}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleMediaUpload(f, 'PHOTO');
                  e.currentTarget.value = '';
                }}
                className="hidden"
              />
            </label>
            <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-amber-400 px-3 py-2 text-xs font-bold text-slate-700 cursor-pointer hover:bg-amber-50">
              <Video className="w-4 h-4 text-amber-600" />
              {videoUrl ? tx(lang, 'Vidéo ajoutée ✓', 'Video ebakisami ✓', 'Video added ✓', 'Video imeongezwa ✓') : tx(lang, 'Vidéo (500 Mo)', 'Video (500 Mo)', 'Video (500 MB)', 'Video (500 MB)')}
              <input
                type="file"
                accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
                disabled={mediaUploading}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleMediaUpload(f, 'VIDEO');
                  e.currentTarget.value = '';
                }}
                className="hidden"
              />
            </label>
          </div>

          {(mediaUploading || mediaProgress > 0) && (
            <div className="p-3 rounded-xl bg-slate-50 border border-[#00C2A8]/50 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold text-[#071A3E]">
                <span className="truncate">{mediaStatus || tx(lang, 'Chargement média...', 'Ezali kotya média...', 'Uploading media...', 'Inapakia media...')}</span>
                <span className="font-mono-num">{mediaProgress}%</span>
              </div>
              <div className="w-full h-2.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-[#00C2A8] transition-all duration-200"
                  style={{ width: `${Math.min(100, Math.max(0, mediaProgress))}%` }}
                />
              </div>
            </div>
          )}
          <p className="text-[11px] font-bold text-slate-500">{MEDIA_UPLOAD_LIMIT_BANNER}</p>

          {postType === 'VENTE' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-emerald-50 border border-emerald-200 rounded-2xl p-3">
              <input
                type="text"
                value={quantityLabel}
                onChange={(e) => setQuantityLabel(e.target.value)}
                placeholder={tx(lang, 'Tonnage / Quantité en stock (ex: 20 Tonnes / 300 sacs)', 'Motuya na stɔki (ndakisa: Tɔni 20 / basaki 300)', 'Tonnage / Stock quantity (e.g., 20 Tons / 300 bags)', 'Kiasi / Stoki iliyopo (mfano: Tani 20 / mifuko 300)')}
                className="rounded-xl border border-emerald-200 bg-white px-3 py-2 text-sm"
              />
              <label className="flex items-center gap-2 text-xs font-bold text-emerald-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={deliveryToday}
                  onChange={(e) => setDeliveryToday(e.target.checked)}
                  className="rounded text-emerald-600"
                />
                <Truck className="w-4 h-4 text-emerald-600" />
                {tx(lang, "Je peux livrer aujourd'hui", 'Nakoki komema lelo', 'I can deliver today', 'Ninaweza kuleta leo')}
              </label>
            </div>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setComposerOpen(false)}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
            >
              {tx(lang, 'Annuler', 'Boya', 'Cancel', 'Ghairi')}
            </button>
            <button
              type="submit"
              disabled={submitting || mediaUploading || isLocked('espace-publish')}
              className="px-5 py-2.5 rounded-xl bg-[#00C2A8] hover:bg-[#00b098] text-[#071A3E] font-extrabold text-sm shadow disabled:opacity-60"
            >
              <BusyLabel
                busy={submitting || mediaUploading || isLocked('espace-publish')}
                label={tx(lang, 'Publier maintenant', 'Bimisa sikoyo', 'Publish now', 'Chapisha sasa')}
                loadingText={mediaUploading ? `${mediaProgress}%...` : tx(lang, 'Chargement...', 'Ezali kotyama...', 'Loading...', 'Inapakia...')}
              />
            </button>
          </div>
        </form>
      )}

      {/* Feed */}
      <div className="space-y-4">
        {filteredPosts.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center text-slate-500 text-sm">
            {tx(
              lang,
              "Aucune publication ne correspond à votre filtre pour l'instant. Soyez le premier à publier !",
              'Lisakoli moko te ekokani na boluki na yo sikoyo. Zala wa liboso ya kotya !',
              'No posts match your filter yet. Be the first to post!',
              'Hakuna machapisho yanayolingana na kichujio chako bado. Kuwa wa kwanza kuchapisha!'
            )}
          </div>
        ) : (
          filteredPosts.map((post) => {
            const style = postTypeStyles[post.type];
            const isLiked = Boolean(currentUser && post.likes.includes(currentUser.id));
            const showComments = Boolean(openComments[post.id]) || post.comments.length > 0;

            return (
              <article
                key={post.id}
                className={`bg-white rounded-3xl border ${style.border} p-5 shadow-sm space-y-3`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-[#071A3E] text-white font-extrabold text-sm flex items-center justify-center shrink-0">
                      {post.authorName.slice(0, 2).toUpperCase()}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-extrabold text-slate-900 text-sm">{post.authorName}</span>
                        <span className="font-mono-num text-[11px] font-bold text-[#0A2A5E] bg-slate-100 px-2 py-0.5 rounded-md">
                          {post.authorMatricule}
                        </span>
                        <span className="text-xs text-slate-500">· {translateDynamicContent(post.authorRole, lang)}</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                        <MapPin className="w-3.5 h-3.5 text-[#00C2A8]" />
                        <span>
                          {post.province} · {post.commune}
                          {post.quartier ? ` · Q/${post.quartier}` : ''}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {post.pinned && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-extrabold text-amber-800 bg-amber-100 px-2.5 py-1 rounded-lg">
                        <Pin className="w-3 h-3" /> {tx(lang, 'Épinglé', 'Etyami na likolo', 'Pinned', 'Imebandikwa')}
                      </span>
                    )}
                    <span className={`text-[11px] font-extrabold px-2.5 py-1 rounded-lg ${style.badge}`}>
                      {style.label}
                    </span>
                  </div>
                </div>

                <div>
                  <h3 className="text-base sm:text-lg font-extrabold text-slate-900">{translateDynamicContent(post.title, lang)}</h3>
                  <p className="text-sm text-slate-700 mt-1 whitespace-pre-line">{translateDynamicContent(post.description, lang)}</p>
                </div>

                {(post.priceCdf || post.quantityLabel || post.deliveryToday) && (
                  <div className="flex flex-wrap items-center gap-3 text-xs font-bold text-slate-700 bg-slate-50 rounded-2xl px-3.5 py-2.5">
                    {post.priceCdf && (
                      <span className="font-mono-num text-[#071A3E] font-extrabold">
                        {tx(lang, 'Prix :', 'Ntalo :', 'Price:', 'Bei:')} {formatPriceInCurrency(post.priceCdf, currency, exchangeRates)}
                      </span>
                    )}
                    {post.quantityLabel && <span>· {tx(lang, 'Stock :', 'Stɔki :', 'Stock:', 'Stoki:')} {post.quantityLabel}</span>}
                    {post.deliveryToday && (
                      <span className="inline-flex items-center gap-1 text-emerald-700">
                        · <Truck className="w-3.5 h-3.5" /> {tx(lang, "Livraison possible aujourd'hui", 'Bakoki komema lelo', 'Delivery available today', 'Uwasilishaji unapatikana leo')}
                      </span>
                    )}
                  </div>
                )}

                {post.photoDataUrl && (
                  <img
                    src={post.photoDataUrl}
                    alt={post.title}
                    className="w-full max-h-72 object-cover rounded-2xl border border-slate-100"
                  />
                )}

                {post.videoUrl && (
                  <video
                    src={post.videoUrl}
                    controls
                    playsInline
                    preload="metadata"
                    className="w-full max-h-80 rounded-2xl border border-slate-100 bg-black"
                  />
                )}

                {/* Actions bar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      disabled={isLocked(`espace-like-${post.id}`)}
                      onClick={() => void handleLike(post.id)}
                      className={`inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl transition disabled:opacity-60 ${
                        isLiked
                          ? 'bg-rose-50 text-rose-600'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      <BusyLabel
                        busy={isLocked(`espace-like-${post.id}`)}
                        label={<span className="font-mono-num">{post.likes.length}</span>}
                        loadingText="..."
                        icon={<Heart className={`w-3.5 h-3.5 ${isLiked ? 'fill-current' : ''}`} />}
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenComments((prev) => ({ ...prev, [post.id]: !prev[post.id] }))
                      }
                      className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600 hover:bg-slate-200"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>{post.comments.length} {tx(lang, 'Commentaire(s)', 'Makanisi', 'Comment(s)', 'Maoni')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReportingPostId(reportingPostId === post.id ? null : post.id);
                        setReportReason('');
                      }}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-rose-600 px-2 py-1.5"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      {tx(lang, 'Signaler', 'Yebisa', 'Report', 'Ripoti')}
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    {hasCardPhone(post.authorPhone) ? (
                      <>
                        <a
                          href={getContactGoUrl('espace', post.id, 'tel', undefined, 'espace')}
                          className="inline-flex items-center gap-1.5 bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs font-extrabold px-3.5 py-2 rounded-xl whitespace-nowrap"
                        >
                          <Phone className="w-3.5 h-3.5 text-[#00C2A8]" />
                          {tx(lang, 'Appeler', 'Benga', 'Call', 'Piga simu')}
                        </a>
                        <a
                          href={getContactGoUrl(
                            'espace',
                            post.id,
                            'whatsapp',
                            tx(
                              lang,
                              `Bonjour ${post.authorName} (${post.authorMatricule}), je vous contacte suite à votre publication "${post.title}" sur Espace NAYO (NAYOPRO).`,
                              `Mbote ${post.authorName} (${post.authorMatricule}), nazali kobenga yo mpo na lisakoli na yo "${post.title}" na Espace NAYO (NAYOPRO).`,
                              `Hello ${post.authorName} (${post.authorMatricule}), I am contacting you regarding your post "${post.title}" on Espace NAYO (NAYOPRO).`,
                              `Habari ${post.authorName} (${post.authorMatricule}), ninawasiliana nawe kuhusu chapisho lako "${post.title}" kwenye Espace NAYO (NAYOPRO).`
                            ),
                            'espace'
                          )}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold px-3.5 py-2 rounded-xl whitespace-nowrap"
                        >
                          {tx(lang, 'WhatsApp Direct', 'WhatsApp Mbala Moko', 'Direct WhatsApp', 'WhatsApp Moja kwa Moja')}
                        </a>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setOpenComments((prev) => ({ ...prev, [post.id]: true }))}
                        className="inline-flex items-center gap-1.5 bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs font-extrabold px-3.5 py-2 rounded-xl whitespace-nowrap"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-[#00C2A8]" />
                        {tx(lang, 'Contact via la plateforme', 'Boyokani na plateforme', 'Contact via platform', 'Wasiliana kupitia jukwaa')}
                      </button>
                    )}
                  </div>
                </div>

                {reportingPostId === post.id && (
                  <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3 space-y-1.5">
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        id={`espace-report-${post.id}`}
                        type="text"
                        value={reportReason}
                        onChange={(e) => {
                          setReportReason(e.target.value);
                          const k = `espace-report-${post.id}`;
                          if (fieldErrors[k]) setFieldErrors((prev) => ({ ...prev, [k]: '' }));
                        }}
                        placeholder={tx(lang, 'Motif du signalement (arnaque, spam, prix abusif)...', 'Ntina ya liyebisi (bokosi, spam, ntalo eleki)...', 'Reason for report (scam, spam, unfair price)...', 'Sababu ya kuripoti (ulaghai, barua taka, bei ya juu)...')}
                        className={fieldErrorClass(Boolean(fieldErrors[`espace-report-${post.id}`]), 'flex-1 rounded-xl border border-rose-200 bg-white px-3 py-2 text-xs')}
                      />
                      <button
                        type="button"
                        disabled={isLocked(`espace-report-${post.id}`)}
                        onClick={() => void handleReport(post.id)}
                        className="px-3.5 py-2 rounded-xl bg-rose-600 text-white text-xs font-extrabold whitespace-nowrap disabled:opacity-60"
                      >
                        <BusyLabel
                          busy={isLocked(`espace-report-${post.id}`)}
                          label={tx(lang, "Envoyer à l'Administrateur NAYOPRO", 'Tinda epai ya Mokambi NAYOPRO', 'Send to NAYOPRO Admin', 'Tuma kwa Msimamizi wa NAYOPRO')}
                          loadingText={tx(lang, 'Chargement...', 'Ezali kotinda...', 'Loading...', 'Inapakia...')}
                        />
                      </button>
                    </div>
                    <FieldErrorText message={fieldErrors[`espace-report-${post.id}`]} />
                  </div>
                )}

                {/* Commentaires */}
                {showComments && (
                  <div className="space-y-2 pt-2">
                    {post.comments.map((c) => (
                      <div
                        key={c.id}
                        className={`rounded-2xl px-3.5 py-2.5 text-xs ${
                          c.isAdmin
                            ? 'bg-[#071A3E] text-white border border-[#00C2A8]'
                            : c.isAssistant
                              ? 'bg-emerald-50 border border-emerald-200 text-emerald-950'
                              : 'bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-extrabold mb-0.5">
                          {c.isAdmin && <ShieldCheck className="w-3.5 h-3.5 text-[#00C2A8]" />}
                          {!c.isAdmin && c.isAssistant && <Bot className="w-3.5 h-3.5 text-emerald-600" />}
                          <span>{c.authorName}</span>
                          <span className={`font-mono-num text-[10px] ${c.isAdmin ? 'text-[#00C2A8]' : 'text-slate-500'}`}>
                            {c.authorMatricule}
                          </span>
                          {c.isAdmin && (
                            <span className="px-1.5 py-0.5 rounded bg-[#00C2A8] text-[#071A3E] text-[10px] font-extrabold">
                              {tx(lang, 'Administrateur NAYOPRO', 'Mokambi NAYOPRO', 'NAYOPRO Admin', 'Msimamizi wa NAYOPRO')}
                            </span>
                          )}
                          {!c.isAdmin && c.isAssistant && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                          )}
                        </div>
                        <p>{c.text}</p>
                      </div>
                    ))}
                    <div className="space-y-1">
                      <div className="flex gap-2">
                        <input
                          id={`espace-comment-${post.id}`}
                          type="text"
                          value={commentDrafts[post.id] || ''}
                          onChange={(e) => {
                            setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }));
                            const k = `espace-comment-${post.id}`;
                            if (fieldErrors[k]) setFieldErrors((prev) => ({ ...prev, [k]: '' }));
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleComment(post.id);
                            }
                          }}
                          placeholder={tx(lang, 'Écrire un commentaire ou proposer votre service...', 'Koma likanisi to pesa mosala na yo...', 'Write a comment or offer your service...', 'Andika maoni au toa huduma yako...')}
                          className={fieldErrorClass(Boolean(fieldErrors[`espace-comment-${post.id}`]), 'flex-1 rounded-xl border border-slate-200 px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-[#00C2A8]')}
                        />
                        <button
                          type="button"
                          disabled={isLocked(`espace-comment-${post.id}`)}
                          onClick={() => void handleComment(post.id)}
                          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-bold disabled:opacity-60"
                        >
                          <BusyLabel
                            busy={isLocked(`espace-comment-${post.id}`)}
                            label=""
                            loadingText=""
                            icon={<Send className="w-3.5 h-3.5" />}
                          />
                        </button>
                      </div>
                      <FieldErrorText message={fieldErrors[`espace-comment-${post.id}`]} />
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </div>
    </div>
  );
};
