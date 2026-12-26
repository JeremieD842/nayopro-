import { useEffect, useMemo, useRef, useState } from 'react';
import { api, getAuthToken } from '../../lib/api.ts';
import {
  ADMIN_FOUNDER_EMAIL,
  ensureFreshFirebaseAdminToken,
  inspectAdminAuthStatus,
  isFirebaseAdminSignedIn,
  resetAdminCacheAndReconnect,
} from '../../lib/firebase.ts';
import {
  deleteBillboardAdOnline,
  extendBillboardAdDurationOnline,
  fetchBillboardAdByIdOnline,
  fetchOnlineBillboardAds,
  formatHeureCongo,
  getLocallyDeletedAdIds,
  isHttpsStorageUrl,
  isPurgedDemoAdId,
  markAdIdLocallyDeleted,
  publishBillboardAdOnline,
  updateBillboardAdOnline,
  updateBillboardAdStatusOnline,
  uploadBillboardMediaToStorage,
  verifyAdminUploadAuth,
} from '../../lib/firestoreSync.ts';
import { inferContinentFromCountry } from '../../lib/geoZone.ts';
import { tx } from '../../lib/i18n.tsx';
import {
  DEFAULT_NAYO_AD_IMAGE,
  MAX_AUDIO_BYTES,
  MAX_AUDIO_DURATION_SECONDS,
  MAX_BILLBOARD_PHOTOS,
  MAX_VIDEO_BYTES,
  MAX_VIDEO_DURATION_SECONDS,
  MEDIA_ADDED_SUCCESS_MESSAGE,
  UploadCancelledError,
  compressPhotoForBillboard,
  computeAdExpirationIso,
  detectMediaKindAndMime,
  formatExpirationDateFr,
  generatePresetSoundFile,
  normalizeClientLink,
  notifyAudioWillPlay,
  probeAudioDuration,
  stopActiveAdAudio,
  validateAudioFile,
  validatePhotoFile,
  validateVideoFile,
} from '../../lib/mediaUpload.ts';
import type {
  AdDurationUnit,
  AdMediaItem,
  AdMediaType,
  AdPlanDays,
  AdPosition,
  AdPresetSoundName,
  AdSoundType,
  AdZoneCategory,
  BillboardAd,
  UserAccount,
} from '../../types.ts';
import { type AdminCoreContext, type EditingAdState, probeVideoDuration } from './AdminShared.ts';

export function useAdminAds(core: AdminCoreContext, nonAdminUsers: UserAccount[]) {
  const {
    lang,
    data,
    setData,
    setActionNotice,
    setActionError,
    notifySuccess,
    loadOverview,
    loadFirestoreAdminData,
    setFirebaseAdminConnected,
    setAdminStatusReport,
    onDataChanged,
  } = core;

  const [firestoreBillboardAds, setFirestoreBillboardAds] = useState<BillboardAd[]>([]);
  const [firestoreAdsSynced, setFirestoreAdsSynced] = useState<boolean>(false);
  const [selectedPhotos, setSelectedPhotos] = useState<Array<{ id: string; file: File; previewUrl: string }>>([]);
  const [selectedPhotoFile, setSelectedPhotoFile] = useState<File | null>(null);
  const [selectedPhotoPreviewUrl, setSelectedPhotoPreviewUrl] = useState<string>('');
  const [selectedVideoFile, setSelectedVideoFile] = useState<File | null>(null);
  const [selectedVideoDurationSec, setSelectedVideoDurationSec] = useState<number>(15);
  const [adLien, setAdLien] = useState('');
  const [adSoundChoice, setAdSoundChoice] = useState<'vide' | 'voix_boss' | 'musique' | 'son_pret'>('vide');
  const [selectedAudioFile, setSelectedAudioFile] = useState<File | null>(null);
  const [selectedAudioDurationSec, setSelectedAudioDurationSec] = useState<number>(0);
  const [adAudioError, setAdAudioError] = useState<string | null>(null);
  const [selectedPresetSound, setSelectedPresetSound] = useState<AdPresetSoundName>('Aucun');
  const [voiceRecorderTarget, setVoiceRecorderTarget] = useState<'create' | 'edit' | null>(null);
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [voiceRecordingSeconds, setVoiceRecordingSeconds] = useState(0);
  const [voiceMicError, setVoiceMicError] = useState<string | null>(null);
  const [recordedVoicePreviewUrl, setRecordedVoicePreviewUrl] = useState('');
  const [recordedVoiceFile, setRecordedVoiceFile] = useState<File | null>(null);
  const [recordedVoiceDurationSec, setRecordedVoiceDurationSec] = useState(0);
  const [recordedVoiceKept, setRecordedVoiceKept] = useState(false);
  const [isPlayingVoicePreview, setIsPlayingVoicePreview] = useState(false);
  const [adHasExpiration, setAdHasExpiration] = useState(false);
  const [adDurationNumber, setAdDurationNumber] = useState('7');
  const [adDurationUnit, setAdDurationUnit] = useState<AdDurationUnit>('Jours');
  const [extendingAdId, setExtendingAdId] = useState<string | null>(null);
  const [extendNombreInput, setExtendNombreInput] = useState('7');
  const [extendUniteInput, setExtendUniteInput] = useState<AdDurationUnit>('Jours');
  const [extendingAdBusy, setExtendingAdBusy] = useState(false);
  const [previewAdAudioPlaying, setPreviewAdAudioPlaying] = useState(false);

  const publishingAdRef = useRef<boolean>(false);
  const recentPublishedMapRef = useRef<Map<string, number>>(new Map());
  const selectedPhotoPreviewRef = useRef<string>('');
  const selectedPhotosRef = useRef<Array<{ id: string; file: File; previewUrl: string }>>([]);
  const editPhotoPreviewRef = useRef<string>('');
  const editNewPhotosRef = useRef<Array<{ id: string; file: File; previewUrl: string }>>([]);
  const recordedVoicePreviewRef = useRef<string>('');
  const voiceMediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceStreamRef = useRef<MediaStream | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceTimerRef = useRef<number | null>(null);
  const voiceDurationTickRef = useRef<number>(0);
  const voicePreviewAudioRef = useRef<HTMLAudioElement | null>(null);
  const presetAudioTestRef = useRef<HTMLAudioElement | null>(null);

  const [loadingEditAdId, setLoadingEditAdId] = useState<string | null>(null);
  const [savingEditAd, setSavingEditAd] = useState(false);
  const [adPublisherMode, setAdPublisherMode] = useState<'EXTERNE' | 'COMPTE'>('EXTERNE');
  const [adNomSociete, setAdNomSociete] = useState('');
  const [adFormError, setAdFormError] = useState<string | null>(null);
  const [adFormSuccess, setAdFormSuccess] = useState<string | null>(null);
  const [adListFilter, setAdListFilter] = useState<'ALL' | 'EXTERNE' | 'COMPTE'>('ALL');
  const [refreshingAds, setRefreshingAds] = useState(false);
  const [adClientSearch, setAdClientSearch] = useState('');
  const [adTargetUserId, setAdTargetUserId] = useState('');
  const [adMediaType, setAdMediaType] = useState<AdMediaType>('PHOTO');
  const [adMediaItems, setAdMediaItems] = useState<AdMediaItem[]>([]);
  const [draftAdPreviewOpen, setDraftAdPreviewOpen] = useState(false);
  const [draftPreviewIdx, setDraftPreviewIdx] = useState(0);
  const [adTitle, setAdTitle] = useState('');
  const [adDesc, setAdDesc] = useState('');
  const [adPhoto, setAdPhoto] = useState('');
  const [adVideo, setAdVideo] = useState('');
  const [adVideoDuration, setAdVideoDuration] = useState<number | undefined>(undefined);
  const [adVideoError, setAdVideoError] = useState<string | null>(null);
  const [adUploadProgress, setAdUploadProgress] = useState<number | null>(null);
  const [adUploading, setAdUploading] = useState(false);
  const [adUploadLabel, setAdUploadLabel] = useState<string | null>(null);
  const [adUploadSuccessMsg, setAdUploadSuccessMsg] = useState<string | null>(null);
  const [checkingAdminStatus, setCheckingAdminStatus] = useState(false);
  const [resettingAdminCache, setResettingAdminCache] = useState(false);

  const adUploadAbortRef = useRef<AbortController | null>(null);
  const [adPosition, setAdPosition] = useState<AdPosition>('HAUT');
  const [adDuration, setAdDuration] = useState<AdPlanDays>(30);
  const [adPriceLabel, setAdPriceLabel] = useState('');
  const [adStartDate, setAdStartDate] = useState('');
  const [adEndDate, setAdEndDate] = useState('');
  const [adTargetBlock, setAdTargetBlock] = useState<'market' | 'experts' | 'companies' | 'jobs'>('experts');
  const [adScope, setAdScope] = useState<'RDC' | 'PROVINCE' | 'COMMUNE'>('RDC');
  const [adProvince, setAdProvince] = useState('Kinshasa');
  const [adCommune, setAdCommune] = useState('Gombe');
  const [adsSubTab, setAdsSubTab] = useState<'list' | 'impact'>('list');
  const [adZoneSecrete, setAdZoneSecrete] = useState<AdZoneCategory>('INTERNATIONAL');
  const [adContinentSecret, setAdContinentSecret] = useState<string>('Afrique');
  const [adProvinceSecrete, setAdProvinceSecrete] = useState('Kinshasa');
  const [adAllProvinces, setAdAllProvinces] = useState(false);
  const [adPaysSecret, setAdPaysSecret] = useState('RDC');
  const [adVilleSecrete, setAdVilleSecrete] = useState('');
  const [adWhatsapp, setAdWhatsapp] = useState('');
  const [adInitialStatus, setAdInitialStatus] = useState<'ACTIVE' | 'EN PAUSE'>('ACTIVE');
  const [showCreateAdForm, setShowCreateAdForm] = useState(true);
  const [adPinnedTop, setAdPinnedTop] = useState(true);
  const [creatingAd, setCreatingAd] = useState(false);
  const [editingAd, setEditingAd] = useState<EditingAdState | null>(null);
  const [previewAdModal, setPreviewAdModal] = useState<BillboardAd | null>(null);
  const [previewAdCarouselIdx, setPreviewAdCarouselIdx] = useState(0);
  const [adminPreviewVideoMuted, setAdminPreviewVideoMuted] = useState(true);
  const [likersAdModal, setLikersAdModal] = useState<BillboardAd | null>(null);

  useEffect(() => {
    selectedPhotoPreviewRef.current = selectedPhotoPreviewUrl;
  }, [selectedPhotoPreviewUrl]);

  useEffect(() => {
    selectedPhotosRef.current = selectedPhotos;
  }, [selectedPhotos]);

  useEffect(() => {
    editPhotoPreviewRef.current = editingAd?.newPhotoPreviewUrl || '';
  }, [editingAd?.newPhotoPreviewUrl]);

  useEffect(() => {
    editNewPhotosRef.current = editingAd?.newPhotoItems || [];
  }, [editingAd?.newPhotoItems]);

  useEffect(() => {
    recordedVoicePreviewRef.current = recordedVoicePreviewUrl;
  }, [recordedVoicePreviewUrl]);

  useEffect(() => {
    return () => {
      if (voiceTimerRef.current) {
        window.clearInterval(voiceTimerRef.current);
      }
      if (voiceMediaRecorderRef.current && voiceMediaRecorderRef.current.state !== 'inactive') {
        try {
          voiceMediaRecorderRef.current.stop();
        } catch {}
      }
      if (voiceStreamRef.current) {
        voiceStreamRef.current.getTracks().forEach((t) => {
          try {
            t.stop();
          } catch {}
        });
      }
      if (voicePreviewAudioRef.current) {
        try {
          voicePreviewAudioRef.current.pause();
        } catch {}
      }
      if (presetAudioTestRef.current) {
        try {
          presetAudioTestRef.current.pause();
        } catch {}
      }
      stopActiveAdAudio();
      if (selectedPhotoPreviewRef.current) {
        try {
          URL.revokeObjectURL(selectedPhotoPreviewRef.current);
        } catch {}
      }
      selectedPhotosRef.current.forEach((p) => {
        try {
          URL.revokeObjectURL(p.previewUrl);
        } catch {}
      });
      if (editPhotoPreviewRef.current) {
        try {
          URL.revokeObjectURL(editPhotoPreviewRef.current);
        } catch {}
      }
      editNewPhotosRef.current.forEach((p) => {
        try {
          URL.revokeObjectURL(p.previewUrl);
        } catch {}
      });
      if (recordedVoicePreviewRef.current) {
        try {
          URL.revokeObjectURL(recordedVoicePreviewRef.current);
        } catch {}
      }
    };
  }, []);

  const formatRealAdError = (err: unknown, fallback: string): string => {
    let raw = err instanceof Error ? err.message : String(err || '');
    if (/^\s*\{/.test(raw)) {
      try {
        const parsed = JSON.parse(raw) as { error?: string };
        if (parsed?.error) raw = parsed.error;
      } catch {}
    }
    if (/n'existe plus/i.test(raw)) {
      return "Cette publicité n'existe plus, actualisez la liste.";
    }
    if (/publicit[ée]\s+introuvable/i.test(raw)) {
      return 'Publicité introuvable.';
    }
    if (/permission|insufficient|auth\/no-current-user|authInfo|operationType/i.test(raw)) {
      return 'Session Firebase à rafraîchir ou connexion instable. Vos droits Boss serveur restent actifs — réessayez.';
    }
    const cleaned = raw
      .replace(/^(Erreur Firebase\s*:\s*)+/i, '')
      .replace(/^\[[^\]]+\]\s*/g, '')
      .trim();
    return cleaned && !/^\s*\{/.test(cleaned) ? cleaned : fallback;
  };

  const handleCancelAdUpload = () => {
    if (adUploadAbortRef.current) {
      adUploadAbortRef.current.abort();
      adUploadAbortRef.current = null;
    }
    setAdUploading(false);
    setAdUploadProgress(null);
    setAdUploadLabel(null);
    setAdVideoError(null);
    setAdUploadSuccessMsg(null);
  };

  const handleConnectGoogleAdminForUpload = async () => {
    setAdVideoError(null);
    setAdFormError(null);
    try {
      await ensureFreshFirebaseAdminToken({ interactive: true, preferPopupImmediately: true });
      setFirebaseAdminConnected(true);
      const report = await inspectAdminAuthStatus();
      setAdminStatusReport(report);
    } catch (err) {
      setAdFormError(
        err instanceof Error
          ? err.message
          : 'Connexion Google annulée ou momentanément indisponible.'
      );
    }
  };

  const handleCheckAdminStatus = async () => {
    setCheckingAdminStatus(true);
    setAdFormError(null);
    try {
      const report = await inspectAdminAuthStatus();
      setAdminStatusReport(report);
      setFirebaseAdminConnected(report.isFounder && report.tokenFresh);
    } catch (err) {
      setAdFormError(
        err instanceof Error ? err.message : 'Vérification du statut Admin impossible.'
      );
    } finally {
      setCheckingAdminStatus(false);
    }
  };

  const handleResetAdminCacheAndReconnect = async () => {
    setResettingAdminCache(true);
    setAdFormError(null);
    setAdVideoError(null);
    try {
      const report = await resetAdminCacheAndReconnect();
      setAdminStatusReport(report);
      setFirebaseAdminConnected(report.isFounder && report.tokenFresh);
      notifySuccess(`Cache vidé et session Admin rafraîchie (${report.email || ADMIN_FOUNDER_EMAIL}).`);
    } catch (err) {
      setAdFormError(
        err instanceof Error ? err.message : 'Impossible de vider le cache et reconnecter Admin.'
      );
    } finally {
      setResettingAdminCache(false);
    }
  };

  const clearSelectedPhoto = () => {
    if (selectedPhotoPreviewUrl) {
      try {
        URL.revokeObjectURL(selectedPhotoPreviewUrl);
      } catch {}
    }
    setSelectedPhotoFile(null);
    setSelectedPhotoPreviewUrl('');
    selectedPhotos.forEach((p) => {
      try {
        URL.revokeObjectURL(p.previewUrl);
      } catch {}
    });
    setSelectedPhotos([]);
  };

  const removeSingleSelectedPhoto = (photoId: string) => {
    setSelectedPhotos((prev) => {
      const target = prev.find((p) => p.id === photoId);
      if (target?.previewUrl) {
        try {
          URL.revokeObjectURL(target.previewUrl);
        } catch {}
      }
      return prev.filter((p) => p.id !== photoId);
    });
  };

  const handleSelectMultiplePhotos = async (fileList: FileList | null) => {
    setAdVideoError(null);
    setAdFormError(null);
    setAdUploadSuccessMsg(null);
    if (!fileList || fileList.length === 0) return;

    const currentCount = selectedPhotos.length;
    const remainingSlots = Math.max(0, MAX_BILLBOARD_PHOTOS - currentCount);
    if (remainingSlots <= 0) {
      setAdVideoError(`Maximum ${MAX_BILLBOARD_PHOTOS} photos par publicité.`);
      return;
    }

    const picked = Array.from(fileList).slice(0, remainingSlots);
    if (fileList.length > remainingSlots) {
      setAdVideoError(`Maximum ${MAX_BILLBOARD_PHOTOS} photos autorisées (${fileList.length - remainingSlots} ignorée(s)).`);
    }

    const added: Array<{ id: string; file: File; previewUrl: string }> = [];
    for (let i = 0; i < picked.length; i += 1) {
      const file = picked[i];
      const check = validatePhotoFile(file);
      if (!check.ok) {
        setAdVideoError(check.error);
        continue;
      }
      let compressed = file;
      try {
        compressed = await compressPhotoForBillboard(file);
      } catch {
        compressed = file;
      }
      let previewUrl = '';
      try {
        previewUrl = URL.createObjectURL(compressed);
      } catch {
        previewUrl = '';
      }
      added.push({
        id: `ph-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        file: compressed,
        previewUrl,
      });
    }
    if (added.length > 0) {
      setSelectedPhotos((prev) => [...prev, ...added].slice(0, MAX_BILLBOARD_PHOTOS));
    }
  };

  const stopVoicePreviewPlayback = () => {
    if (voicePreviewAudioRef.current) {
      try {
        voicePreviewAudioRef.current.pause();
        voicePreviewAudioRef.current.currentTime = 0;
      } catch {}
      voicePreviewAudioRef.current = null;
    }
    if (presetAudioTestRef.current) {
      try {
        presetAudioTestRef.current.pause();
        presetAudioTestRef.current.currentTime = 0;
      } catch {}
      presetAudioTestRef.current = null;
    }
    setIsPlayingVoicePreview(false);
  };

  const resetVoiceRecordingState = () => {
    stopVoicePreviewPlayback();
    if (voiceTimerRef.current) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (voiceMediaRecorderRef.current && voiceMediaRecorderRef.current.state !== 'inactive') {
      try {
        voiceMediaRecorderRef.current.stop();
      } catch {}
    }
    if (voiceStreamRef.current) {
      voiceStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      voiceStreamRef.current = null;
    }
    if (recordedVoicePreviewUrl) {
      try {
        URL.revokeObjectURL(recordedVoicePreviewUrl);
      } catch {}
    }
    setIsRecordingVoice(false);
    setVoiceRecordingSeconds(0);
    setRecordedVoicePreviewUrl('');
    setRecordedVoiceFile(null);
    setRecordedVoiceDurationSec(0);
    setRecordedVoiceKept(false);
    setVoiceMicError(null);
    setVoiceRecorderTarget(null);
  };

  const stopVoiceRecording = () => {
    if (voiceTimerRef.current) {
      window.clearInterval(voiceTimerRef.current);
      voiceTimerRef.current = null;
    }
    if (voiceMediaRecorderRef.current && voiceMediaRecorderRef.current.state !== 'inactive') {
      try {
        voiceMediaRecorderRef.current.stop();
      } catch {}
    }
    setIsRecordingVoice(false);
  };

  const startVoiceRecording = async (target: 'create' | 'edit') => {
    stopVoicePreviewPlayback();
    setVoiceMicError(null);
    setAdAudioError(null);
    if (recordedVoicePreviewUrl) {
      try {
        URL.revokeObjectURL(recordedVoicePreviewUrl);
      } catch {}
      setRecordedVoicePreviewUrl('');
    }
    setRecordedVoiceFile(null);
    setRecordedVoiceKept(false);
    setRecordedVoiceDurationSec(0);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceMicError('Micro non autorisé, tu peux choisir une musique MP3 à la place');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      voiceStreamRef.current = stream;
      voiceChunksRef.current = [];
      const mimeCandidate = MediaRecorder.isTypeSupported?.('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported?.('audio/webm')
          ? 'audio/webm'
          : MediaRecorder.isTypeSupported?.('audio/mp4')
            ? 'audio/mp4'
            : '';
      const recorder = mimeCandidate ? new MediaRecorder(stream, { mimeType: mimeCandidate }) : new MediaRecorder(stream);
      voiceMediaRecorderRef.current = recorder;
      voiceDurationTickRef.current = 0;
      setVoiceRecorderTarget(target);
      setVoiceRecordingSeconds(0);
      setIsRecordingVoice(true);

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          voiceChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        if (voiceTimerRef.current) {
          window.clearInterval(voiceTimerRef.current);
          voiceTimerRef.current = null;
        }
        if (voiceStreamRef.current) {
          voiceStreamRef.current.getTracks().forEach((t) => {
            try {
              t.stop();
            } catch {}
          });
          voiceStreamRef.current = null;
        }
        setIsRecordingVoice(false);
        const recType = recorder.mimeType || mimeCandidate || 'audio/webm';
        const ext = recType.includes('mp4') ? 'm4a' : recType.includes('ogg') ? 'ogg' : 'webm';
        const blob = new Blob(voiceChunksRef.current, { type: recType });
        if (blob.size <= 0) {
          setVoiceMicError("Enregistrement vide, essaie encore ou choisis une musique MP3.");
          return;
        }
        const dur = Math.max(1, Math.min(MAX_AUDIO_DURATION_SECONDS, voiceDurationTickRef.current || 1));
        const file = new File([blob], `voix_boss_${Date.now()}.${ext}`, { type: recType.split(';')[0] });
        let previewUrl = '';
        try {
          previewUrl = URL.createObjectURL(blob);
        } catch {}
        setRecordedVoicePreviewUrl(previewUrl);
        setRecordedVoiceFile(file);
        setRecordedVoiceDurationSec(dur);
      };

      recorder.start(250);
      voiceTimerRef.current = window.setInterval(() => {
        voiceDurationTickRef.current += 1;
        const sec = voiceDurationTickRef.current;
        setVoiceRecordingSeconds(sec);
        if (sec >= MAX_AUDIO_DURATION_SECONDS) {
          stopVoiceRecording();
        }
      }, 1000);
    } catch {
      setIsRecordingVoice(false);
      setVoiceMicError('Micro non autorisé, tu peux choisir une musique MP3 à la place');
    }
  };

  const togglePlayRecordedVoice = () => {
    if (!recordedVoicePreviewUrl) return;
    if (isPlayingVoicePreview && voicePreviewAudioRef.current) {
      stopVoicePreviewPlayback();
      return;
    }
    stopVoicePreviewPlayback();
    try {
      const audio = new Audio(recordedVoicePreviewUrl);
      audio.loop = false;
      audio.onended = () => setIsPlayingVoicePreview(false);
      audio.onerror = () => setIsPlayingVoicePreview(false);
      voicePreviewAudioRef.current = audio;
      notifyAudioWillPlay(audio);
      setIsPlayingVoicePreview(true);
      void audio.play().catch(() => setIsPlayingVoicePreview(false));
    } catch {
      setIsPlayingVoicePreview(false);
    }
  };

  const playPresetSample = (preset: AdPresetSoundName) => {
    if (preset === 'Aucun') return;
    stopVoicePreviewPlayback();
    try {
      const file = generatePresetSoundFile(preset);
      const url = URL.createObjectURL(file);
      const audio = new Audio(url);
      audio.loop = false;
      const cleanup = () => {
        try {
          URL.revokeObjectURL(url);
        } catch {}
      };
      audio.onended = cleanup;
      audio.onerror = cleanup;
      presetAudioTestRef.current = audio;
      notifyAudioWillPlay(audio);
      void audio.play().catch(cleanup);
    } catch {}
  };

  const handleSelectAudioMp3 = async (file: File | null, target: 'create' | 'edit') => {
    setAdAudioError(null);
    setVoiceMicError(null);
    if (!file) return;
    if (file.size > MAX_AUDIO_BYTES) {
      setAdAudioError(`Trop lourd (${(file.size / (1024 * 1024)).toFixed(1)} Mo · max 10 Mo).`);
      if (target === 'create') {
        setSelectedAudioFile(null);
        setSelectedAudioDurationSec(0);
      } else {
        setEditingAd((prev) => (prev ? { ...prev, editAudioFile: null, editAudioDurationSec: 0 } : prev));
      }
      return;
    }
    const baseCheck = validateAudioFile(file);
    if (!baseCheck.ok) {
      setAdAudioError(baseCheck.error);
      if (target === 'create') {
        setSelectedAudioFile(null);
        setSelectedAudioDurationSec(0);
      } else {
        setEditingAd((prev) => (prev ? { ...prev, editAudioFile: null, editAudioDurationSec: 0 } : prev));
      }
      return;
    }
    const dur = await probeAudioDuration(file).catch(() => 15);
    if (dur > MAX_AUDIO_DURATION_SECONDS) {
      setAdAudioError(`Trop long (${dur} sec · max ${MAX_AUDIO_DURATION_SECONDS} sec).`);
      if (target === 'create') {
        setSelectedAudioFile(null);
        setSelectedAudioDurationSec(0);
      } else {
        setEditingAd((prev) => (prev ? { ...prev, editAudioFile: null, editAudioDurationSec: 0 } : prev));
      }
      return;
    }
    if (target === 'create') {
      setAdSoundChoice('musique');
      setSelectedAudioFile(file);
      setSelectedAudioDurationSec(dur);
    } else {
      setEditingAd((prev) =>
        prev
          ? {
              ...prev,
              editSoundChoice: 'musique',
              editAudioFile: file,
              editAudioDurationSec: dur,
            }
          : prev
      );
    }
  };

  const closeEditingAd = () => {
    stopVoiceRecording();
    resetVoiceRecordingState();
    if (editingAd?.newPhotoPreviewUrl) {
      try {
        URL.revokeObjectURL(editingAd.newPhotoPreviewUrl);
      } catch {}
    }
    editingAd?.newPhotoItems.forEach((p) => {
      try {
        URL.revokeObjectURL(p.previewUrl);
      } catch {}
    });
    setEditingAd(null);
  };

  const handleSelectSinglePhoto = async (file: File | null) => {
    setAdVideoError(null);
    setAdFormError(null);
    setAdUploadSuccessMsg(null);
    if (!file) return;
    const check = validatePhotoFile(file);
    if (!check.ok) {
      setAdVideoError(check.error);
      return;
    }
    let compressed = file;
    try {
      compressed = await compressPhotoForBillboard(file);
    } catch {
      compressed = file;
    }
    if (selectedPhotoPreviewUrl) {
      try {
        URL.revokeObjectURL(selectedPhotoPreviewUrl);
      } catch {}
    }
    try {
      const previewUrl = URL.createObjectURL(compressed);
      setSelectedPhotoPreviewUrl(previewUrl);
    } catch {
      setSelectedPhotoPreviewUrl('');
    }
    setSelectedPhotoFile(compressed);
  };

  const handleSelectSingleVideo = async (file: File | null) => {
    setAdVideoError(null);
    setAdFormError(null);
    setAdUploadSuccessMsg(null);
    if (!file) {
      setSelectedVideoFile(null);
      setSelectedVideoDurationSec(15);
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      setSelectedVideoFile(null);
      setAdVideoError('Fichier trop lourd (max 500 Mo).');
      return;
    }
    const check = validateVideoFile(file);
    if (!check.ok) {
      setSelectedVideoFile(null);
      setAdVideoError(check.error);
      return;
    }
    let dur = 15;
    try {
      dur = await probeVideoDuration(file);
    } catch {
      dur = 15;
    }
    if (dur > MAX_VIDEO_DURATION_SECONDS) {
      setSelectedVideoFile(null);
      setAdVideoError(`Vidéo trop longue (${dur}s, max 5 min).`);
      return;
    }
    setSelectedVideoDurationSec(Math.max(1, dur));
    setSelectedVideoFile(file);
  };

  const handleEditAddPhotos = async (fileList: FileList | null) => {
    setAdVideoError(null);
    setAdFormError(null);
    if (!fileList || fileList.length === 0 || !editingAd) return;
    const currentTotal = editingAd.keptImageUrls.length + editingAd.newPhotoItems.length;
    const remainingSlots = Math.max(0, MAX_BILLBOARD_PHOTOS - currentTotal);
    if (remainingSlots <= 0) {
      setAdVideoError(`Maximum ${MAX_BILLBOARD_PHOTOS} photos par publicité.`);
      return;
    }
    const picked = Array.from(fileList).slice(0, remainingSlots);
    const added: Array<{ id: string; file: File; previewUrl: string }> = [];
    for (let i = 0; i < picked.length; i += 1) {
      const file = picked[i];
      const check = validatePhotoFile(file);
      if (!check.ok) {
        setAdVideoError(check.error);
        continue;
      }
      let compressed = file;
      try {
        compressed = await compressPhotoForBillboard(file);
      } catch {
        compressed = file;
      }
      let nextPreview = '';
      try {
        nextPreview = URL.createObjectURL(compressed);
      } catch {}
      added.push({
        id: `eph-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        file: compressed,
        previewUrl: nextPreview,
      });
    }
    if (added.length > 0) {
      setEditingAd((prev) =>
        prev
          ? {
              ...prev,
              newPhotoItems: [...prev.newPhotoItems, ...added].slice(0, MAX_BILLBOARD_PHOTOS),
            }
          : prev
      );
    }
  };

  const handleEditSelectVideo = async (file: File | null) => {
    setAdVideoError(null);
    setAdFormError(null);
    if (!file || !editingAd) return;
    if (file.size > MAX_VIDEO_BYTES) {
      setEditingAd((prev) => (prev ? { ...prev, newVideoFile: null } : prev));
      setAdVideoError('Fichier trop lourd (max 500 Mo).');
      return;
    }
    const check = validateVideoFile(file);
    if (!check.ok) {
      setEditingAd((prev) => (prev ? { ...prev, newVideoFile: null } : prev));
      setAdVideoError(check.error);
      return;
    }
    let dur = 15;
    try {
      dur = await probeVideoDuration(file);
    } catch {
      dur = 15;
    }
    if (dur > MAX_VIDEO_DURATION_SECONDS) {
      setEditingAd((prev) => (prev ? { ...prev, newVideoFile: null } : prev));
      setAdVideoError(`Vidéo trop longue (${dur}s, max 5 min).`);
      return;
    }
    setEditingAd((prev) =>
      prev
        ? {
            ...prev,
            newVideoFile: file,
            newVideoDurationSec: Math.max(1, dur),
            removeVideo: false,
          }
        : prev
    );
  };

  const handleAdMultiMediaSelect = async (
    fileList: FileList | null,
    targetList: AdMediaItem[],
    onUpdate: (next: AdMediaItem[]) => void
  ) => {
    setAdVideoError(null);
    setAdUploadSuccessMsg(null);
    if (!fileList || fileList.length === 0) return;

    try {
      await verifyAdminUploadAuth();
      setFirebaseAdminConnected(isFirebaseAdminSignedIn());
    } catch (authErr) {
      setAdVideoError(
        authErr instanceof Error
          ? authErr.message
          : `Erreur Firebase Storage : [AUTH] Connectez l'Admin (${ADMIN_FOUNDER_EMAIL}) avant l'upload.`
      );
      return;
    }

    const abortController = new AbortController();
    adUploadAbortRef.current = abortController;

    let current = [...targetList];
    setAdUploading(true);
    try {
      for (const file of Array.from(fileList)) {
        if (abortController.signal.aborted) break;
        if (current.length >= 10) {
          setAdVideoError('Maximum 10 médias autorisés par campagne publicitaire.');
          break;
        }
        const detected = detectMediaKindAndMime(file);
        if (!detected) {
          setAdVideoError(
            `Format refusé pour « ${file.name} ». Photo : JPG, PNG, WEBP · Vidéo : MP4, MOV, WEBM.`
          );
          continue;
        }

        if (detected.kind === 'PHOTO') {
          const check = validatePhotoFile(file);
          if (!check.ok) {
            setAdVideoError(check.error);
            continue;
          }
          try {
            setAdUploadProgress(0);
            setAdUploadLabel(
              file.size > 10 * 1024 * 1024
                ? `Optimisation & Upload ${file.name}...`
                : `Upload ${file.name}...`
            );
            const downloadUrl = await uploadBillboardMediaToStorage(file, {
              signal: abortController.signal,
              onStatusNotice: (notice) => setAdUploadLabel(notice),
              onProgress: (pct) => {
                setAdUploadProgress(pct);
                setAdUploadLabel(`Upload ${file.name} : ${pct}%`);
              },
              onRetryAttempt: (attempt, maxRetries) => {
                setAdUploadLabel(`Nouvelle tentative ${attempt}/${maxRetries} (${file.name})...`);
              },
            });
            current = [
              ...current,
              {
                id: `med-p-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                type: 'PHOTO',
                dataUrl: downloadUrl,
                mediaUrl: downloadUrl,
              },
            ];
            onUpdate(current);
            setAdUploadSuccessMsg(MEDIA_ADDED_SUCCESS_MESSAGE);
          } catch (err) {
            if (err instanceof UploadCancelledError || abortController.signal.aborted) {
              break;
            }
            setAdVideoError(
              err instanceof Error
                ? err.message
                : `Erreur Firebase Storage : [ERREUR] Upload photo échoué (${file.name}).`
            );
          }
        } else {
          if (file.size > MAX_VIDEO_BYTES) {
            setAdVideoError('Vidéo trop lourde (max 500 Mo).');
            continue;
          }
          const sizeCheck = validateVideoFile(file);
          if (!sizeCheck.ok) {
            setAdVideoError(sizeCheck.error);
            continue;
          }
          let dur = 15;
          try {
            dur = await probeVideoDuration(file);
          } catch {
            dur = 15;
          }
          if (dur > MAX_VIDEO_DURATION_SECONDS) {
            setAdVideoError(`Vidéo trop longue (${dur}s, max 5 minutes).`);
            continue;
          }
          if (abortController.signal.aborted) break;
          try {
            setAdUploadProgress(0);
            setAdUploadLabel(`Upload vidéo ${file.name} : 0%`);
            const downloadUrl = await uploadBillboardMediaToStorage(file, {
              signal: abortController.signal,
              onStatusNotice: (notice) => setAdUploadLabel(notice),
              onProgress: (pct) => {
                setAdUploadProgress(pct);
                setAdUploadLabel(`Upload vidéo ${file.name} : ${pct}%`);
              },
              onRetryAttempt: (attempt, maxRetries) => {
                setAdUploadLabel(`Reconnexion ${attempt}/${maxRetries} (${file.name})...`);
              },
            });
            current = [
              ...current,
              {
                id: `med-v-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                type: 'VIDEO',
                dataUrl: downloadUrl,
                mediaUrl: downloadUrl,
                durationSec: Math.max(1, dur),
              },
            ];
            onUpdate(current);
            setAdUploadSuccessMsg(MEDIA_ADDED_SUCCESS_MESSAGE);
          } catch (err) {
            if (err instanceof UploadCancelledError || abortController.signal.aborted) {
              break;
            }
            setAdVideoError(formatRealAdError(err, 'Fichier vidéo trop lourd ou trop longue (max 500 Mo, 5 min max).'));
          }
        }
      }
    } finally {
      if (adUploadAbortRef.current === abortController) {
        adUploadAbortRef.current = null;
      }
      setAdUploading(false);
      setAdUploadProgress(null);
      setAdUploadLabel(null);
    }
  };

  const moveMediaItem = (list: AdMediaItem[], idx: number, dir: -1 | 1): AdMediaItem[] => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= list.length) return list;
    const copy = [...list];
    const [picked] = copy.splice(idx, 1);
    copy.splice(nextIdx, 0, picked);
    return copy;
  };

  const mergedAdminAds = useMemo(() => {
    const deletedIds = getLocallyDeletedAdIds();
    const serverDeleted = Array.isArray(data?.deletedBillboardAdIds) ? data.deletedBillboardAdIds : [];
    for (const id of serverDeleted) deletedIds.add(id);
    const byId = new Map<string, BillboardAd>();
    for (const ad of (Array.isArray(data?.billboardAds) ? data.billboardAds : [])) {
      if (ad && ad.id && !deletedIds.has(ad.id) && !isPurgedDemoAdId(ad.id)) {
        byId.set(ad.id, ad);
      }
    }
    for (const ad of (Array.isArray(firestoreBillboardAds) ? firestoreBillboardAds : [])) {
      if (ad && ad.id && !deletedIds.has(ad.id) && !isPurgedDemoAdId(ad.id)) {
        byId.set(ad.id, ad);
      }
    }
    return Array.from(byId.values()).sort((a, b) => {
      const bTime = Date.parse(b.dateCreation || b.createdAt || b.startAt || '') || 0;
      const aTime = Date.parse(a.dateCreation || a.createdAt || a.startAt || '') || 0;
      return bTime - aTime;
    });
  }, [data?.billboardAds, data?.deletedBillboardAdIds, firestoreBillboardAds]);

  const allAdComments = useMemo(() => {
    const out: { ad: BillboardAd; comment: NonNullable<BillboardAd['comments']>[number] }[] = [];
    for (const ad of firestoreBillboardAds) {
      for (const c of ad.comments || []) {
        out.push({ ad, comment: c });
      }
    }
    return out.sort((a, b) => Date.parse(b.comment.createdAt) - Date.parse(a.comment.createdAt));
  }, [firestoreBillboardAds]);

  const handleRefreshAdsList = async () => {
    setRefreshingAds(true);
    setAdFormError(null);
    setActionError(null);
    try {
      const [fsAds] = await Promise.all([
        fetchOnlineBillboardAds(true).catch(() => [] as BillboardAd[]),
        loadOverview(true),
        loadFirestoreAdminData(false),
      ]);
      if (Array.isArray(fsAds)) {
        setFirestoreBillboardAds(fsAds);
      }
      setAdFormSuccess(tx(lang, `Liste des publicités actualisée - ${formatHeureCongo()}`, `Liste ya ba pubs esalami sika - ${formatHeureCongo()}`, `Ads list refreshed - ${formatHeureCongo()}`, `Orodha imesasishwa - ${formatHeureCongo()}`));
    } catch (err) {
      setAdFormError(formatRealAdError(err, 'Impossible d’actualiser la liste des publicités.'));
    } finally {
      setRefreshingAds(false);
    }
  };

  const handleCreateAdSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (publishingAdRef.current || creatingAd) return;

    setAdFormError(null);
    setAdFormSuccess(null);
    setAdVideoError(null);
    setAdAudioError(null);
    setActionNotice(null);
    setActionError(null);

    const nomVal = adNomSociete.trim();
    const titleVal = adTitle.trim();
    const descVal = adDesc.trim();
    const lienVal = normalizeClientLink(adLien);
    const prixVal = adPriceLabel.trim();
    const phoneVal = adWhatsapp.trim();

    if (!titleVal) {
      setAdFormError('Indique le titre de la publicité.');
      return;
    }

    const resolvedTitle = titleVal;
    const normTitle = resolvedTitle.toLowerCase();
    const normPhone = phoneVal.replace(/[^\d+]/g, '');
    const dupKey = `${normTitle}::${normPhone}`;
    const nowMs = Date.now();
    const twoMinutesAgoMs = nowMs - 120_000;

    const lastLocalMs = recentPublishedMapRef.current.get(dupKey) || 0;
    const hasRecentSameAd =
      lastLocalMs >= twoMinutesAgoMs ||
      (Array.isArray(mergedAdminAds) ? mergedAdminAds : []).some((existing) => {
        if (!existing) return false;
        const exTime = Date.parse(existing.dateCreation || existing.createdAt || '') || 0;
        if (exTime < twoMinutesAgoMs) return false;
        const exTitle = (existing.title || '').trim().toLowerCase();
        const exPhone = (existing.numeroWhatsapp || existing.whatsappLink || '').replace(/[^\d+]/g, '');
        return exTitle === normTitle && exPhone === normPhone;
      });

    if (hasRecentSameAd) {
      setAdFormError('Doublon bloqué : une pub avec le même titre et le même téléphone a déjà été publiée il y a moins de 2 minutes.');
      return;
    }

    try {
      await ensureFreshFirebaseAdminToken({
        interactive: true,
        preferPopupImmediately: !isFirebaseAdminSignedIn(),
      });
      setFirebaseAdminConnected(true);
    } catch (authErr) {
      setAdFormError(
        authErr instanceof Error
          ? authErr.message
          : `Connexion Google Admin (${ADMIN_FOUNDER_EMAIL}) annulée ou bloquée. Cliquez sur « Vider le cache & Reconnecter Admin ».`
      );
      return;
    }

    publishingAdRef.current = true;
    setCreatingAd(true);
    stopVoiceRecording();
    stopVoicePreviewPlayback();
    const abortController = new AbortController();
    adUploadAbortRef.current = abortController;

    const uploadedImageUrls: string[] = [];
    let finalVideoUrl = '';
    let finalAudioUrl = '';
    let finalSonType: AdSoundType = 'vide';
    let finalSonPretLabel: AdPresetSoundName | '' = '';
    const nonBlockingWarnings: string[] = [];

    try {
      const photoFilesToUpload: File[] = selectedPhotos.map((p) => p.file);
      if (photoFilesToUpload.length === 0 && selectedPhotoFile) {
        photoFilesToUpload.push(selectedPhotoFile);
      }
      for (let idx = 0; idx < photoFilesToUpload.length; idx += 1) {
        const photoFile = photoFilesToUpload[idx];
        setAdUploading(true);
        setAdUploadProgress(0);
        setAdUploadLabel(`Envoi photo ${idx + 1}/${photoFilesToUpload.length} (${photoFile.name})...`);
        try {
          const compressedPhoto = await compressPhotoForBillboard(photoFile);
          const photoUrl = await uploadBillboardMediaToStorage(compressedPhoto, {
            signal: abortController.signal,
            onStatusNotice: (notice) => setAdUploadLabel(notice),
            onProgress: (pct) => {
              setAdUploadProgress(pct);
              setAdUploadLabel(`Photo ${idx + 1}/${photoFilesToUpload.length} : ${pct}%`);
            },
            onRetryAttempt: (attempt, maxRetries) => {
              setAdUploadLabel(`Nouvelle tentative photo ${idx + 1} (${attempt}/${maxRetries})...`);
            },
          });
          if (photoUrl) {
            uploadedImageUrls.push(photoUrl);
          } else {
            nonBlockingWarnings.push(`Photo ${idx + 1} non envoyée`);
          }
        } catch (photoErr) {
          console.warn('Photo upload warning (no disconnect):', photoErr);
          nonBlockingWarnings.push(`Photo ${idx + 1} non envoyée`);
        }
      }

      const finalImageUrls =
        uploadedImageUrls.length > 0 ? uploadedImageUrls.slice(0, MAX_BILLBOARD_PHOTOS) : [DEFAULT_NAYO_AD_IMAGE];
      const finalImageUrl = finalImageUrls[0];
      const uploadedRealPhoto = uploadedImageUrls.length > 0;

      if (selectedVideoFile) {
        setAdUploading(true);
        setAdUploadProgress(0);
        setAdUploadLabel(`Envoi vidéo (${selectedVideoFile.name})...`);
        try {
          const videoUrl = await uploadBillboardMediaToStorage(selectedVideoFile, {
            signal: abortController.signal,
            onStatusNotice: (notice) => setAdUploadLabel(notice),
            onProgress: (pct) => {
              setAdUploadProgress(pct);
              setAdUploadLabel(`Envoi vidéo : ${pct}%`);
            },
            onRetryAttempt: (attempt, maxRetries) => {
              setAdUploadLabel(`Nouvelle tentative vidéo ${attempt}/${maxRetries}...`);
            },
          });
          if (!videoUrl) {
            setAdFormError('Échec upload, réessaie');
            return;
          }
          finalVideoUrl = videoUrl;
        } catch (videoErr) {
          console.error('Video upload failed (publish blocked):', videoErr);
          const detail = formatRealAdError(videoErr, '');
          setAdFormError(detail ? `Échec upload, réessaie — ${detail}` : 'Échec upload, réessaie');
          return;
        }
      }

      let audioFileToUpload: File | null = null;
      if (adSoundChoice === 'voix_boss' && recordedVoiceFile && (recordedVoiceKept || recordedVoiceDurationSec > 0)) {
        audioFileToUpload = recordedVoiceFile;
        finalSonType = 'voix_boss';
      } else if (adSoundChoice === 'musique' && selectedAudioFile) {
        audioFileToUpload = selectedAudioFile;
        finalSonType = 'musique';
      } else if (adSoundChoice === 'son_pret' && selectedPresetSound !== 'Aucun') {
        audioFileToUpload = generatePresetSoundFile(selectedPresetSound);
        finalSonType = 'son_pret';
        finalSonPretLabel = selectedPresetSound;
      }

      if (audioFileToUpload) {
        setAdUploading(true);
        setAdUploadProgress(0);
        setAdUploadLabel(`Envoi audio (${audioFileToUpload.name})...`);
        try {
          const audioUrl = await uploadBillboardMediaToStorage(audioFileToUpload, {
            signal: abortController.signal,
            onStatusNotice: (notice) => setAdUploadLabel(notice),
            onProgress: (pct) => {
              setAdUploadProgress(pct);
              setAdUploadLabel(`Envoi audio : ${pct}%`);
            },
            onRetryAttempt: (attempt, maxRetries) => {
              setAdUploadLabel(`Nouvelle tentative audio ${attempt}/${maxRetries}...`);
            },
          });
          if (audioUrl) {
            finalAudioUrl = audioUrl;
          } else {
            finalSonType = 'vide';
            finalSonPretLabel = '';
            nonBlockingWarnings.push('Audio non envoyé');
          }
        } catch (audioErr) {
          console.warn('Audio upload failed without disconnect:', audioErr);
          finalAudioUrl = '';
          finalSonType = 'vide';
          finalSonPretLabel = '';
          nonBlockingWarnings.push('Audio non envoyé');
        }
      }

      setAdUploading(false);
      setAdUploadProgress(null);
      setAdUploadLabel(null);

      const publishDate = new Date();
      const datePublicationIso = publishDate.toISOString();
      const safeDureeNombre = Math.max(1, Math.min(999, Math.round(Number(adDurationNumber) || 7)));
      const dateExpirationIso = adHasExpiration
        ? computeAdExpirationIso(publishDate, safeDureeNombre, adDurationUnit)
        : '';

      const finalMediaItems: AdMediaItem[] = [];
      if (finalVideoUrl) {
        finalMediaItems.push({
          id: `med-v-${Date.now()}`,
          type: 'VIDEO',
          dataUrl: finalVideoUrl,
          mediaUrl: finalVideoUrl,
          durationSec: selectedVideoDurationSec,
        });
      }
      finalImageUrls.forEach((imgUrl, idx) => {
        if (uploadedRealPhoto || finalMediaItems.length === 0) {
          finalMediaItems.push({
            id: `med-p-${Date.now()}-${idx}`,
            type: 'PHOTO',
            dataUrl: imgUrl,
            mediaUrl: imgUrl,
          });
        }
      });
      if (finalMediaItems.length === 0) {
        finalMediaItems.push({
          id: `med-p-def-${Date.now()}`,
          type: 'PHOTO',
          dataUrl: DEFAULT_NAYO_AD_IMAGE,
          mediaUrl: DEFAULT_NAYO_AD_IMAGE,
        });
      }

      const primaryMediaType: AdMediaType = finalVideoUrl && !uploadedRealPhoto ? 'VIDEO' : 'PHOTO';
      const primaryMediaUrl = primaryMediaType === 'VIDEO' ? finalVideoUrl : finalImageUrl;

      const res = await api.adminCreateAd({
        adType: 'externe',
        nomSociete: nomVal || resolvedTitle,
        numeroWhatsapp: phoneVal,
        isFounderAd: false,
        mediaType: primaryMediaType,
        mediaUrl: primaryMediaUrl,
        mediaItems: finalMediaItems,
        imageUrl: finalImageUrl,
        imageUrls: finalImageUrls,
        videoUrl: finalVideoUrl || undefined,
        audioUrl: finalAudioUrl || undefined,
        sonType: finalSonType,
        sonPretLabel: finalSonPretLabel || undefined,
        lien: lienVal || undefined,
        aExpiration: adHasExpiration,
        dureeNombre: safeDureeNombre,
        dureeUnite: adDurationUnit,
        datePublication: datePublicationIso,
        dateExpiration: dateExpirationIso,
        position: 'HAUT',
        title: resolvedTitle,
        description: descVal,
        photoDataUrl: finalImageUrl,
        videoDataUrl: finalVideoUrl || undefined,
        videoDurationSec: finalVideoUrl ? selectedVideoDurationSec : undefined,
        whatsappLink: phoneVal || undefined,
        targetScope: 'RDC',
        zone_secrete: adZoneSecrete,
        continent_secret: adZoneSecrete === 'CONTINENTAL' ? adContinentSecret : undefined,
        pays_secret:
          adZoneSecrete === 'NATIONAL' ||
          adZoneSecrete === 'PAYS' ||
          adZoneSecrete === 'PROVINCIAL' ||
          adZoneSecrete === 'PROVINCE' ||
          adZoneSecrete === 'VILLE'
            ? adPaysSecret
            : undefined,
        province_secrete:
          adZoneSecrete === 'PROVINCIAL'
            ? adAllProvinces
              ? 'TOUTES'
              : adProvinceSecrete
            : adZoneSecrete === 'PROVINCE' || adZoneSecrete === 'VILLE'
              ? adProvinceSecrete
              : undefined,
        allProvinces: adZoneSecrete === 'PROVINCIAL' ? adAllProvinces : false,
        ville_secrete: adZoneSecrete === 'VILLE' ? adVilleSecrete.trim() || undefined : undefined,
        durationDays: 30,
        priceLabel: prixVal || undefined,
        pinnedTop: true,
        targetBlock: 'experts',
        status: 'ACTIVE',
      });

      let firestoreSynced = false;
      let publishedOnlineAd: BillboardAd | null = null;

      try {
        const syncResult = await publishBillboardAdOnline(
          {
            ...res.ad,
            nomSociete: nomVal || resolvedTitle,
            numeroWhatsapp: phoneVal,
            priceLabel: prixVal || undefined,
            description: descVal,
            lien: lienVal || undefined,
            zone_secrete: adZoneSecrete,
            continent_secret: adZoneSecrete === 'CONTINENTAL' ? adContinentSecret : undefined,
            pays_secret:
              adZoneSecrete === 'NATIONAL' ||
              adZoneSecrete === 'PAYS' ||
              adZoneSecrete === 'PROVINCIAL' ||
              adZoneSecrete === 'PROVINCE' ||
              adZoneSecrete === 'VILLE'
                ? adPaysSecret
                : undefined,
            province_secrete:
              adZoneSecrete === 'PROVINCIAL'
                ? adAllProvinces
                  ? 'TOUTES'
                  : adProvinceSecrete
                : adZoneSecrete === 'PROVINCE' || adZoneSecrete === 'VILLE'
                  ? adProvinceSecrete
                  : undefined,
            allProvinces: adZoneSecrete === 'PROVINCIAL' ? adAllProvinces : false,
            ville_secrete: adZoneSecrete === 'VILLE' ? adVilleSecrete.trim() || undefined : undefined,
            imageUrl: finalImageUrl,
            imageUrls: finalImageUrls,
            videoUrl: finalVideoUrl || undefined,
            audioUrl: finalAudioUrl || undefined,
            sonType: finalSonType,
            sonPretLabel: finalSonPretLabel || undefined,
            aExpiration: adHasExpiration,
            dureeNombre: safeDureeNombre,
            dureeUnite: adDurationUnit,
            datePublication: datePublicationIso,
            dateExpiration: dateExpirationIso,
            mediaUrl: primaryMediaUrl,
            photoDataUrl: finalImageUrl,
            videoDataUrl: finalVideoUrl || undefined,
            mediaItems: finalMediaItems,
            mediaType: primaryMediaType,
          },
          { requireGoogleAuth: true }
        );
        publishedOnlineAd = syncResult.ad;
        firestoreSynced = syncResult.firestoreSynced;
        if (!syncResult.firestoreSynced) {
          setAdFormError(syncResult.firestoreSyncError || 'Échec upload, réessaie');
          return;
        }
      } catch (syncErr) {
        console.error('publishBillboardAdOnline error:', syncErr);
        setAdFormError(formatRealAdError(syncErr, 'Échec upload, réessaie'));
        return;
      }

      if (firestoreSynced && publishedOnlineAd && publishedOnlineAd.id) {
        setFirestoreBillboardAds((prev) => {
          const rest = (Array.isArray(prev) ? prev : []).filter((item) => item && item.id !== publishedOnlineAd!.id);
          return [publishedOnlineAd!, ...rest];
        });
      }

      recentPublishedMapRef.current.set(dupKey, Date.now());

      setAdNomSociete('');
      setAdTitle('');
      setAdDesc('');
      setAdLien('');
      setAdPriceLabel('');
      setAdWhatsapp('');
      setAdZoneSecrete('INTERNATIONAL');
      setAdProvinceSecrete('Kinshasa');
      setAdPaysSecret('RDC');
      setAdVilleSecrete('');
      clearSelectedPhoto();
      setSelectedVideoFile(null);
      setSelectedVideoDurationSec(15);
      setAdSoundChoice('vide');
      setSelectedAudioFile(null);
      setSelectedAudioDurationSec(0);
      setSelectedPresetSound('Aucun');
      resetVoiceRecordingState();
      setAdHasExpiration(false);
      setAdDurationNumber('7');
      setAdDurationUnit('Jours');
      setAdPhoto('');
      setAdVideo('');
      setAdMediaItems([]);
      setAdVideoDuration(undefined);
      setAdUploadSuccessMsg(null);

      if (nonBlockingWarnings.length > 0) {
        setAdVideoError(nonBlockingWarnings.join(' · '));
      }
      setAdFormError(null);
      setAdFormSuccess('Publiée');
      notifySuccess(`Publiée - ${formatHeureCongo()}`);
      loadOverview(true);
      void loadFirestoreAdminData(false);
      void fetchOnlineBillboardAds(true)
        .then((ads) => {
          if (Array.isArray(ads)) {
            setFirestoreBillboardAds((prev) => {
              const byId = new Map<string, BillboardAd>();
              for (const existing of prev) {
                if (existing && existing.id) byId.set(existing.id, existing);
              }
              for (const onlineAd of ads) {
                if (onlineAd && onlineAd.id) byId.set(onlineAd.id, onlineAd);
              }
              return Array.from(byId.values());
            });
          }
        })
        .catch(() => {});
      onDataChanged();
    } catch (err) {
      const msg = formatRealAdError(err, tx(lang, 'échec de publication de la publicité.', 'pub ebimi te.', 'ad publication failed.', 'kuchapisha kumeshindwa.'));
      setAdFormError(msg);
    } finally {
      if (adUploadAbortRef.current === abortController) {
        adUploadAbortRef.current = null;
      }
      publishingAdRef.current = false;
      setAdUploading(false);
      setAdUploadProgress(null);
      setAdUploadLabel(null);
      setCreatingAd(false);
    }
  };

  const handleStartEditAd = async (ad: BillboardAd) => {
    if (!ad?.id) return;
    setAdFormError(null);
    setAdFormSuccess(null);
    setAdVideoError(null);
    setAdAudioError(null);
    setActionError(null);
    resetVoiceRecordingState();
    setLoadingEditAdId(ad.id);
    try {
      const fsAd = (await fetchBillboardAdByIdOnline(ad.id).catch(() => null)) || ad;
      if (!fsAd) {
        setAdFormError("Cette publicité n'existe plus, actualise la liste.");
        return;
      }
      const mediaList = Array.isArray(fsAd.mediaItems) ? fsAd.mediaItems : [];
      const collectedUrls = Array.from(
        new Set([
          ...(Array.isArray(fsAd.imageUrls) ? fsAd.imageUrls : []),
          ...mediaList.filter((m) => m.type === 'PHOTO').map((m) => m.mediaUrl || m.dataUrl || ''),
          fsAd.imageUrl || '',
          fsAd.photoDataUrl || '',
        ].filter((u) => Boolean(u && !u.startsWith('blob:'))))
      ).slice(0, MAX_BILLBOARD_PHOTOS);
      const existingImageUrl = collectedUrls[0] || DEFAULT_NAYO_AD_IMAGE;
      const existingVideoUrl =
        fsAd.videoUrl ||
        fsAd.videoDataUrl ||
        mediaList.find((m) => m.type === 'VIDEO')?.mediaUrl ||
        mediaList.find((m) => m.type === 'VIDEO')?.dataUrl ||
        (fsAd.mediaType === 'VIDEO' ? fsAd.mediaUrl : '') ||
        '';
      let existingVideoName = '';
      if (existingVideoUrl) {
        try {
          const cleanPath = existingVideoUrl.split('?')[0].split('/').pop() || '';
          const decoded = decodeURIComponent(cleanPath);
          existingVideoName = decoded.length > 60 ? `${decoded.slice(0, 57)}...` : decoded;
        } catch {
          existingVideoName = 'Vidéo actuelle gardée';
        }
        if (!existingVideoName || existingVideoName.startsWith('data:')) {
          existingVideoName = 'Vidéo actuelle gardée';
        }
      }

      if (editingAd?.newPhotoPreviewUrl) {
        try {
          URL.revokeObjectURL(editingAd.newPhotoPreviewUrl);
        } catch {}
      }
      editingAd?.newPhotoItems.forEach((p) => {
        try {
          URL.revokeObjectURL(p.previewUrl);
        } catch {}
      });

      const existingAudioUrl = fsAd.audioUrl || '';
      const existingSonType: AdSoundType = fsAd.sonType || (existingAudioUrl ? 'musique' : 'vide');
      const existingSonPretLabel: AdPresetSoundName | '' = fsAd.sonPretLabel || '';

      setEditingAd({
        id: fsAd.id,
        title: fsAd.title || '',
        nomSociete: fsAd.nomSociete || fsAd.providerName || '',
        description: fsAd.description || '',
        lien: fsAd.lien || '',
        priceLabel: fsAd.priceLabel || '',
        position: fsAd.position || 'HAUT',
        status: fsAd.status || 'ACTIVE',
        whatsappLink: fsAd.numeroWhatsapp || fsAd.whatsappLink || '',
        startDate: fsAd.startDate || (fsAd.startAt ? fsAd.startAt.slice(0, 10) : ''),
        endDate: fsAd.endDate || (fsAd.endAt ? fsAd.endAt.slice(0, 10) : ''),
        targetScope: fsAd.targetScope || 'RDC',
        targetProvince: fsAd.targetProvince || 'Kinshasa',
        targetCommune: fsAd.targetCommune || 'Gombe',
        zone_secrete: fsAd.zone_secrete || 'INTERNATIONAL',
        continent_secret: fsAd.continent_secret || inferContinentFromCountry(fsAd.pays_secret || 'RDC'),
        province_secrete: fsAd.province_secrete || 'Kinshasa',
        allProvinces: Boolean(fsAd.allProvinces),
        pays_secret: fsAd.pays_secret || 'RDC',
        ville_secrete: fsAd.ville_secrete || '',
        durationDays: fsAd.durationDays || 30,
        pinnedTop: Boolean(fsAd.pinnedTop),
        existingImageUrl,
        keptImageUrls: collectedUrls,
        newPhotoItems: [],
        existingVideoUrl,
        existingVideoName,
        removeVideo: false,
        existingMediaItems: mediaList,
        newPhotoFile: null,
        newPhotoPreviewUrl: '',
        newVideoFile: null,
        newVideoDurationSec: fsAd.videoDurationSec || 15,
        existingAudioUrl,
        existingSonType,
        existingSonPretLabel,
        editSoundChoice: existingAudioUrl ? 'keep' : 'vide',
        editAudioFile: null,
        editAudioDurationSec: 0,
        editPresetSound: existingSonPretLabel && existingSonPretLabel !== 'Aucun' ? existingSonPretLabel : 'Aucun',
        editRecordedVoiceFile: null,
        editRecordedVoiceDurationSec: 0,
        aExpiration: Boolean(fsAd.aExpiration),
        dureeNombre: String(fsAd.dureeNombre && fsAd.dureeNombre > 0 ? fsAd.dureeNombre : 7),
        dureeUnite: fsAd.dureeUnite || 'Jours',
        datePublication: fsAd.datePublication || fsAd.dateCreation || fsAd.createdAt || new Date().toISOString(),
        dateExpiration: fsAd.dateExpiration || '',
      });
    } catch (err) {
      setAdFormError(formatRealAdError(err, "Impossible de charger cette publicité."));
    } finally {
      setLoadingEditAdId(null);
    }
  };

  const handleAdAction = async (
    id: string,
    action: 'ACTIVER' | 'PAUSER' | 'TERMINER' | 'REFUSER' | 'SUSPENDRE' | 'PROLONGER' | 'TOGGLE_PIN'
  ) => {
    setActionNotice(null);
    setActionError(null);
    setAdFormError(null);
    try {
      const targetAd = mergedAdminAds.find((a) => a.id === id) || null;
      const localRes = await api.adminAdAction(id, action, targetAd || undefined).catch(() => null);
      let updatedAd: BillboardAd | null = localRes?.ad || null;
      if (!updatedAd && targetAd) {
        const nextStatus: BillboardAd['status'] =
          action === 'ACTIVER'
            ? 'ACTIVE'
            : action === 'PAUSER'
              ? 'EN PAUSE'
              : action === 'TERMINER'
                ? 'TERMINÉE'
                : action === 'REFUSER'
                  ? 'REFUSÉE'
                  : action === 'SUSPENDRE'
                    ? 'SUSPENDUE'
                    : targetAd.status;
        const nextPinned = action === 'TOGGLE_PIN' ? !Boolean(targetAd.pinnedTop) : Boolean(targetAd.pinnedTop);
        updatedAd = {
          ...targetAd,
          status: nextStatus,
          pinnedTop: nextPinned,
        };
      }
      if (!updatedAd) {
        setAdFormError("Cette publicité n'existe plus, actualise la liste.");
        return;
      }
      if (localRes?.ad) {
        await updateBillboardAdStatusOnline(updatedAd).catch(() => null);
      } else {
        await updateBillboardAdStatusOnline(updatedAd);
      }
      const msg =
        action === 'TOGGLE_PIN'
          ? updatedAd.pinnedTop
            ? tx(lang, `Publicité « ${updatedAd.title} » mise en avant ★ - ${formatHeureCongo()}`, `Pub « ${updatedAd.title} » etiami liboso ★ - ${formatHeureCongo()}`, `Ad "${updatedAd.title}" pinned to top ★ - ${formatHeureCongo()}`, `Tangazo "${updatedAd.title}" limebandikwa juu ★ - ${formatHeureCongo()}`)
            : tx(lang, `Publicité « ${updatedAd.title} » retirée de la une - ${formatHeureCongo()}`, `Pub « ${updatedAd.title} » elongwami na liboso - ${formatHeureCongo()}`, `Ad "${updatedAd.title}" unpinned - ${formatHeureCongo()}`, `Tangazo "${updatedAd.title}" limeondolewa juu - ${formatHeureCongo()}`)
          : tx(lang, `Publicité « ${updatedAd.title} » (${updatedAd.status}) · Mise à jour effectuée - ${formatHeureCongo()}`, `Pub « ${updatedAd.title} » (${updatedAd.status}) · Ebongisami - ${formatHeureCongo()}`, `Ad "${updatedAd.title}" (${updatedAd.status}) · Updated - ${formatHeureCongo()}`, `Tangazo "${updatedAd.title}" (${updatedAd.status}) - ${formatHeureCongo()}`);
      setAdFormSuccess(msg);
      notifySuccess(msg);
      loadOverview(true);
      void fetchOnlineBillboardAds(true)
        .then((ads) => {
          if (Array.isArray(ads)) setFirestoreBillboardAds(ads);
        })
        .catch(() => {});
      onDataChanged();
    } catch (err) {
      setAdFormError(formatRealAdError(err, tx(lang, 'mise à jour campagne refusée.', 'pub ebongisami te.', 'campaign update denied.', 'kusasisha kumekataliwa.')));
    }
  };

  const handleExtendAdDurationSubmit = async (adId: string) => {
    if (!adId || extendingAdBusy) return;
    setAdFormError(null);
    setExtendingAdBusy(true);
    try {
      const safeNombre = Math.max(1, Math.min(999, Math.round(Number(extendNombreInput) || 1)));
      const targetAd = mergedAdminAds.find((a) => a.id === adId) || null;
      const computedExpIso = computeAdExpirationIso(new Date(), safeNombre, extendUniteInput);
      const srvRes = await api
        .adminUpdateAd(adId, {
          aExpiration: true,
          dureeNombre: safeNombre,
          dureeUnite: extendUniteInput,
          dateExpiration: computedExpIso,
          adSnapshot: targetAd || undefined,
        })
        .catch(() => null);
      const fsUpdated = await extendBillboardAdDurationOnline(adId, safeNombre, extendUniteInput).catch(() => null);
      const resolvedExp = srvRes?.ad?.dateExpiration || fsUpdated?.dateExpiration || computedExpIso;
      if (!srvRes?.ad && !fsUpdated && !targetAd) {
        setAdFormError('Impossible de prolonger cette publicité.');
        return;
      }
      setExtendingAdId(null);
      const expStr = formatExpirationDateFr(resolvedExp);
      setAdFormSuccess(`Durée prolongée (${expStr})`);
      notifySuccess(`Durée prolongée (${expStr}) - ${formatHeureCongo()}`);
      loadOverview(true);
      void fetchOnlineBillboardAds(true)
        .then((ads) => {
          if (Array.isArray(ads)) setFirestoreBillboardAds(ads);
        })
        .catch(() => {});
      onDataChanged();
    } catch (err) {
      setAdFormError(formatRealAdError(err, 'Impossible de prolonger cette publicité.'));
    } finally {
      setExtendingAdBusy(false);
    }
  };

  const handleSaveEditAd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAd || savingEditAd) return;

    setActionError(null);
    setAdFormError(null);
    setAdFormSuccess(null);
    setAdVideoError(null);
    setAdAudioError(null);
    setSavingEditAd(true);
    stopVoiceRecording();
    stopVoicePreviewPlayback();

    const abortController = new AbortController();
    adUploadAbortRef.current = abortController;
    const warnings: string[] = [];

    const nextImageUrls: string[] = [...editingAd.keptImageUrls];
    let finalVideoUrl = editingAd.removeVideo ? '' : editingAd.existingVideoUrl || '';
    let finalAudioUrl = editingAd.existingAudioUrl || '';
    let finalSonType: AdSoundType = editingAd.existingSonType || (finalAudioUrl ? 'musique' : 'vide');
    let finalSonPretLabel: AdPresetSoundName | '' = editingAd.existingSonPretLabel || '';

    try {
      for (let i = 0; i < editingAd.newPhotoItems.length; i += 1) {
        const photoItem = editingAd.newPhotoItems[i];
        if (nextImageUrls.length >= MAX_BILLBOARD_PHOTOS) break;
        setAdUploading(true);
        setAdUploadProgress(0);
        setAdUploadLabel(`Envoi photo ${i + 1}/${editingAd.newPhotoItems.length} (${photoItem.file.name})...`);
        try {
          const compressed = await compressPhotoForBillboard(photoItem.file);
          const uploadedPhotoUrl = await uploadBillboardMediaToStorage(compressed, {
            signal: abortController.signal,
            onStatusNotice: (notice) => setAdUploadLabel(notice),
            onProgress: (pct) => {
              setAdUploadProgress(pct);
              setAdUploadLabel(`Photo ${i + 1}/${editingAd.newPhotoItems.length} : ${pct}%`);
            },
          });
          if (uploadedPhotoUrl) {
            nextImageUrls.push(uploadedPhotoUrl);
          } else {
            throw new Error(`Photo ${i + 1} non envoyée.`);
          }
        } catch (photoErr) {
          setAdFormSuccess(null);
          setAdVideoError(null);
          setAdFormError(formatRealAdError(photoErr, `Échec d'envoi de la photo ${i + 1}.`));
          return;
        }
      }

      const resolvedImageUrls = nextImageUrls.length > 0 ? nextImageUrls.slice(0, MAX_BILLBOARD_PHOTOS) : [DEFAULT_NAYO_AD_IMAGE];
      const finalImageUrl = resolvedImageUrls[0];

      if (editingAd.newVideoFile) {
        setAdUploading(true);
        setAdUploadProgress(0);
        setAdUploadLabel(`Envoi vidéo (${editingAd.newVideoFile.name})...`);
        try {
          const uploadedVideoUrl = await uploadBillboardMediaToStorage(editingAd.newVideoFile, {
            signal: abortController.signal,
            onStatusNotice: (notice) => setAdUploadLabel(notice),
            onProgress: (pct) => {
              setAdUploadProgress(pct);
              setAdUploadLabel(`Envoi vidéo : ${pct}%`);
            },
          });
          if (!uploadedVideoUrl) {
            throw new Error('Vidéo trop lourde ou connexion interrompue.');
          }
          finalVideoUrl = uploadedVideoUrl;
        } catch (videoErr) {
          const reason = formatRealAdError(videoErr, 'Vidéo trop lourde ou connexion interrompue.');
          setAdFormSuccess(null);
          setAdVideoError(null);
          setAdFormError(`Échec, ancienne vidéo gardée : ${reason}`);
          return;
        }
      }

      if (editingAd.editSoundChoice === 'vide') {
        finalAudioUrl = '';
        finalSonType = 'vide';
        finalSonPretLabel = '';
      } else if (editingAd.editSoundChoice !== 'keep') {
        let audioToUpload: File | null = null;
        if (editingAd.editSoundChoice === 'voix_boss') {
          const voiceFile =
            editingAd.editRecordedVoiceFile ||
            (voiceRecorderTarget === 'edit' && recordedVoiceFile ? recordedVoiceFile : null);
          if (voiceFile) {
            audioToUpload = voiceFile;
            finalSonType = 'voix_boss';
            finalSonPretLabel = '';
          }
        } else if (editingAd.editSoundChoice === 'musique' && editingAd.editAudioFile) {
          audioToUpload = editingAd.editAudioFile;
          finalSonType = 'musique';
          finalSonPretLabel = '';
        } else if (editingAd.editSoundChoice === 'son_pret') {
          if (editingAd.editPresetSound === 'Aucun') {
            finalAudioUrl = '';
            finalSonType = 'vide';
            finalSonPretLabel = '';
          } else {
            audioToUpload = generatePresetSoundFile(editingAd.editPresetSound);
            finalSonType = 'son_pret';
            finalSonPretLabel = editingAd.editPresetSound;
          }
        }

        if (audioToUpload) {
          setAdUploading(true);
          setAdUploadProgress(0);
          setAdUploadLabel(`Envoi audio (${audioToUpload.name})...`);
          try {
            const uploadedAudioUrl = await uploadBillboardMediaToStorage(audioToUpload, {
              signal: abortController.signal,
              onStatusNotice: (notice) => setAdUploadLabel(notice),
              onProgress: (pct) => {
                setAdUploadProgress(pct);
                setAdUploadLabel(`Envoi audio : ${pct}%`);
              },
            });
            if (uploadedAudioUrl) {
              finalAudioUrl = uploadedAudioUrl;
            } else {
              warnings.push('Audio non envoyé, ancien son gardé');
            }
          } catch {
            warnings.push('Audio non envoyé, ancien son gardé');
          }
        }
      }

      setAdUploading(false);
      setAdUploadProgress(null);
      setAdUploadLabel(null);

      const finalMediaItems: AdMediaItem[] = [];
      if (finalVideoUrl) {
        finalMediaItems.push({
          id: `${editingAd.id}-vid`,
          type: 'VIDEO',
          mediaUrl: isHttpsStorageUrl(finalVideoUrl) || undefined,
          dataUrl: finalVideoUrl,
          durationSec: editingAd.newVideoDurationSec,
        });
      }
      resolvedImageUrls.forEach((imgUrl, idx) => {
        if (nextImageUrls.length > 0 || finalMediaItems.length === 0) {
          finalMediaItems.push({
            id: `${editingAd.id}-img-${idx}`,
            type: 'PHOTO',
            mediaUrl: isHttpsStorageUrl(imgUrl) || undefined,
            dataUrl: imgUrl,
          });
        }
      });

      const finalMediaType: AdMediaType =
        finalVideoUrl && nextImageUrls.length === 0 ? 'VIDEO' : 'PHOTO';
      const safeDureeNombre = Math.max(1, Math.min(999, Math.round(Number(editingAd.dureeNombre) || 7)));
      const nextDateExpiration = editingAd.aExpiration
        ? computeAdExpirationIso(new Date(), safeDureeNombre, editingAd.dureeUnite)
        : '';
      const resolvedLien = normalizeClientLink(editingAd.lien);

      const existingSnapshot = mergedAdminAds.find((a) => a.id === editingAd.id);
      const srvRes = await api.adminUpdateAd(editingAd.id, {
        title: editingAd.title.trim(),
        description: editingAd.description.trim(),
        lien: resolvedLien,
        priceLabel: editingAd.priceLabel.trim(),
        position: editingAd.position,
        status: editingAd.status || 'ACTIVE',
        whatsappLink: editingAd.whatsappLink.trim(),
        startDate: editingAd.startDate || undefined,
        endDate: editingAd.endDate || undefined,
        targetScope: editingAd.targetScope,
        targetProvince: editingAd.targetProvince,
        targetCommune: editingAd.targetCommune,
        zone_secrete: editingAd.zone_secrete,
        continent_secret: editingAd.zone_secrete === 'CONTINENTAL' ? editingAd.continent_secret || 'Afrique' : undefined,
        province_secrete:
          editingAd.zone_secrete === 'PROVINCIAL'
            ? editingAd.allProvinces
              ? 'TOUTES'
              : editingAd.province_secrete
            : editingAd.zone_secrete === 'PROVINCE' || editingAd.zone_secrete === 'VILLE'
              ? editingAd.province_secrete
              : undefined,
        allProvinces: editingAd.zone_secrete === 'PROVINCIAL' ? Boolean(editingAd.allProvinces) : false,
        pays_secret:
          editingAd.zone_secrete === 'NATIONAL' ||
          editingAd.zone_secrete === 'PAYS' ||
          editingAd.zone_secrete === 'PROVINCIAL' ||
          editingAd.zone_secrete === 'PROVINCE' ||
          editingAd.zone_secrete === 'VILLE'
            ? editingAd.pays_secret
            : undefined,
        ville_secrete: editingAd.ville_secrete.trim() || undefined,
        durationDays: editingAd.durationDays,
        pinnedTop: editingAd.pinnedTop,
        imageUrl: finalImageUrl,
        imageUrls: resolvedImageUrls,
        videoUrl: finalVideoUrl,
        audioUrl: finalAudioUrl,
        sonType: finalSonType,
        sonPretLabel: finalSonPretLabel,
        aExpiration: editingAd.aExpiration,
        dureeNombre: safeDureeNombre,
        dureeUnite: editingAd.dureeUnite,
        dateExpiration: nextDateExpiration,
        mediaUrl: finalImageUrl || finalVideoUrl,
        photoDataUrl: finalImageUrl,
        videoDataUrl: finalVideoUrl || undefined,
        mediaItems: finalMediaItems,
        adSnapshot: existingSnapshot,
      }).catch(() => null);

      const fsUpdatedAd = await updateBillboardAdOnline(editingAd.id, {
        title: editingAd.title.trim(),
        description: editingAd.description.trim(),
        lien: resolvedLien,
        priceLabel: editingAd.priceLabel.trim(),
        position: editingAd.position,
        status: editingAd.status || 'ACTIVE',
        whatsappLink: editingAd.whatsappLink.trim(),
        startDate: editingAd.startDate || undefined,
        endDate: editingAd.endDate || undefined,
        targetScope: editingAd.targetScope,
        targetProvince: editingAd.targetProvince,
        targetCommune: editingAd.targetCommune,
        zone_secrete: editingAd.zone_secrete,
        continent_secret: editingAd.zone_secrete === 'CONTINENTAL' ? editingAd.continent_secret || 'Afrique' : '',
        province_secrete:
          editingAd.zone_secrete === 'PROVINCIAL'
            ? editingAd.allProvinces
              ? 'TOUTES'
              : editingAd.province_secrete
            : editingAd.zone_secrete === 'PROVINCE' || editingAd.zone_secrete === 'VILLE'
              ? editingAd.province_secrete
              : '',
        allProvinces: editingAd.zone_secrete === 'PROVINCIAL' ? Boolean(editingAd.allProvinces) : false,
        pays_secret:
          editingAd.zone_secrete === 'NATIONAL' ||
          editingAd.zone_secrete === 'PAYS' ||
          editingAd.zone_secrete === 'PROVINCIAL' ||
          editingAd.zone_secrete === 'PROVINCE' ||
          editingAd.zone_secrete === 'VILLE'
            ? editingAd.pays_secret
            : '',
        ville_secrete: editingAd.ville_secrete.trim(),
        durationDays: editingAd.durationDays,
        pinnedTop: editingAd.pinnedTop,
        imageUrl: finalImageUrl,
        imageUrls: resolvedImageUrls,
        videoUrl: finalVideoUrl,
        audioUrl: finalAudioUrl,
        sonType: finalSonType,
        sonPretLabel: finalSonPretLabel,
        aExpiration: editingAd.aExpiration,
        dureeNombre: safeDureeNombre,
        dureeUnite: editingAd.dureeUnite,
        datePublication: editingAd.datePublication,
        dateExpiration: nextDateExpiration,
        mediaType: finalMediaType,
        mediaItems: finalMediaItems,
      }).catch(() => null);

      const updatedOnlineAd = srvRes?.ad || fsUpdatedAd;
      if (!updatedOnlineAd) {
        throw new Error('Impossible de sauvegarder cette publicité.');
      }

      const editedId = editingAd.id;
      setFirestoreBillboardAds((prev) => prev.map((a) => (a.id === editedId ? updatedOnlineAd : a)));
      setData((prev) =>
        prev
          ? {
              ...prev,
              billboardAds: (prev.billboardAds || []).map((a) => (a.id === editedId ? updatedOnlineAd : a)),
            }
          : prev
      );
      closeEditingAd();
      if (warnings.length > 0) {
        setAdFormSuccess(null);
        setAdVideoError(null);
        setAdFormError(warnings.join(' · '));
      } else {
        setAdFormError(null);
        setAdVideoError(null);
        setAdAudioError(null);
        setAdFormSuccess('Modification réussie.');
      }
      loadOverview(true);
      void fetchOnlineBillboardAds(true)
        .then((ads) => {
          if (Array.isArray(ads)) setFirestoreBillboardAds(ads);
        })
        .catch(() => {});
      onDataChanged();
    } catch (err) {
      setAdFormSuccess(null);
      setAdVideoError(null);
      setAdFormError(formatRealAdError(err, 'Échec de la modification.'));
    } finally {
      if (adUploadAbortRef.current === abortController) {
        adUploadAbortRef.current = null;
      }
      setAdUploading(false);
      setAdUploadProgress(null);
      setAdUploadLabel(null);
      setSavingEditAd(false);
    }
  };

  const handleDeleteAd = async (ad: BillboardAd) => {
    setActionError(null);
    setActionNotice(null);
    setAdFormError(null);
    setAdFormSuccess(null);
    setAdVideoError(null);
    setAdAudioError(null);
    try {
      const srvDel = await api.adminDeleteAd(ad.id).catch(() => null);
      markAdIdLocallyDeleted(ad.id);
      if (srvDel || getAuthToken()) {
        await deleteBillboardAdOnline(ad.id).catch(() => null);
      } else {
        await deleteBillboardAdOnline(ad.id);
      }
      setFirestoreBillboardAds((prev) => prev.filter((item) => item.id !== ad.id));
      setData((prev) =>
        prev
          ? {
              ...prev,
              billboardAds: (prev.billboardAds || []).filter((item) => item.id !== ad.id),
            }
          : prev
      );
      if (editingAd?.id === ad.id) {
        closeEditingAd();
      }
      setAdFormSuccess('Publicité déplacée dans la corbeille récupérable (fichier média conservé — Règle 22).');
      loadOverview(true);
      onDataChanged();
    } catch (err) {
      setAdFormSuccess(null);
      setAdFormError(formatRealAdError(err, 'Suppression impossible, vérifiez votre connexion.'));
    }
  };

  const activeAdsCount = mergedAdminAds.filter((a) => a.status === 'ACTIVE' && String(a.statut || '').toLowerCase() !== 'inactif').length;
  const isAdExternal = (a: BillboardAd) => a.adType === 'externe' || a.type === 'externe' || a.transactionRef === 'EXTERNE-DIRECT';
  const externalAds = (Array.isArray(mergedAdminAds) ? mergedAdminAds : []).filter(isAdExternal);
  const accountAds = (Array.isArray(mergedAdminAds) ? mergedAdminAds : []).filter((a) => !isAdExternal(a));
  const filteredAdminAds =
    adListFilter === 'EXTERNE'
      ? externalAds
      : adListFilter === 'COMPTE'
        ? accountAds
        : mergedAdminAds;

  const pickerCandidates = nonAdminUsers.filter((u) => {
    const q = adClientSearch.trim().toLowerCase();
    if (!q) return true;
    return `${u.name} ${u.matricule || ''} ${u.phone} ${u.commune}`.toLowerCase().includes(q);
  });

  const selectedAccountUser = adTargetUserId && adTargetUserId !== '__FOUNDER__'
    ? data?.users.find((u) => u.id === adTargetUserId)
    : undefined;
  const selectedAccountLabel =
    adTargetUserId === '__FOUNDER__'
      ? 'NAYOPRO (Fondateur) · +243 821 338 794'
      : selectedAccountUser
        ? `${selectedAccountUser.name} · ${selectedAccountUser.phone || selectedAccountUser.matricule || ''}`
        : '';

  return {
    firestoreBillboardAds,
    setFirestoreBillboardAds,
    firestoreAdsSynced,
    setFirestoreAdsSynced,
    selectedPhotos,
    selectedPhotoFile,
    selectedPhotoPreviewUrl,
    selectedVideoFile,
    selectedVideoDurationSec,
    adLien,
    setAdLien,
    adSoundChoice,
    setAdSoundChoice,
    selectedAudioFile,
    setSelectedAudioFile,
    selectedAudioDurationSec,
    setSelectedAudioDurationSec,
    adAudioError,
    setAdAudioError,
    selectedPresetSound,
    setSelectedPresetSound,
    voiceRecorderTarget,
    isRecordingVoice,
    voiceRecordingSeconds,
    voiceMicError,
    setVoiceMicError,
    recordedVoicePreviewUrl,
    recordedVoiceFile,
    recordedVoiceDurationSec,
    recordedVoiceKept,
    setRecordedVoiceKept,
    isPlayingVoicePreview,
    adHasExpiration,
    setAdHasExpiration,
    adDurationNumber,
    setAdDurationNumber,
    adDurationUnit,
    setAdDurationUnit,
    extendingAdId,
    setExtendingAdId,
    extendNombreInput,
    setExtendNombreInput,
    extendUniteInput,
    setExtendUniteInput,
    extendingAdBusy,
    previewAdAudioPlaying,
    setPreviewAdAudioPlaying,
    loadingEditAdId,
    savingEditAd,
    adPublisherMode,
    setAdPublisherMode,
    adNomSociete,
    setAdNomSociete,
    adFormError,
    setAdFormError,
    adFormSuccess,
    setAdFormSuccess,
    adListFilter,
    setAdListFilter,
    refreshingAds,
    adClientSearch,
    setAdClientSearch,
    adTargetUserId,
    setAdTargetUserId,
    adMediaType,
    setAdMediaType,
    adMediaItems,
    setAdMediaItems,
    draftAdPreviewOpen,
    setDraftAdPreviewOpen,
    draftPreviewIdx,
    setDraftPreviewIdx,
    adTitle,
    setAdTitle,
    adDesc,
    setAdDesc,
    adPhoto,
    setAdPhoto,
    adVideo,
    setAdVideo,
    adVideoDuration,
    setAdVideoDuration,
    adVideoError,
    setAdVideoError,
    adUploadProgress,
    adUploading,
    adUploadLabel,
    adUploadSuccessMsg,
    checkingAdminStatus,
    resettingAdminCache,
    adPosition,
    setAdPosition,
    adDuration,
    setAdDuration,
    adPriceLabel,
    setAdPriceLabel,
    adStartDate,
    setAdStartDate,
    adEndDate,
    setAdEndDate,
    adTargetBlock,
    setAdTargetBlock,
    adScope,
    setAdScope,
    adProvince,
    setAdProvince,
    adCommune,
    setAdCommune,
    adsSubTab,
    setAdsSubTab,
    adZoneSecrete,
    setAdZoneSecrete,
    adContinentSecret,
    setAdContinentSecret,
    adProvinceSecrete,
    setAdProvinceSecrete,
    adAllProvinces,
    setAdAllProvinces,
    adPaysSecret,
    setAdPaysSecret,
    adVilleSecrete,
    setAdVilleSecrete,
    adWhatsapp,
    setAdWhatsapp,
    adInitialStatus,
    setAdInitialStatus,
    showCreateAdForm,
    setShowCreateAdForm,
    adPinnedTop,
    setAdPinnedTop,
    creatingAd,
    editingAd,
    setEditingAd,
    previewAdModal,
    setPreviewAdModal,
    previewAdCarouselIdx,
    setPreviewAdCarouselIdx,
    adminPreviewVideoMuted,
    setAdminPreviewVideoMuted,
    likersAdModal,
    setLikersAdModal,
    handleCancelAdUpload,
    handleConnectGoogleAdminForUpload,
    handleCheckAdminStatus,
    handleResetAdminCacheAndReconnect,
    clearSelectedPhoto,
    removeSingleSelectedPhoto,
    handleSelectMultiplePhotos,
    stopVoicePreviewPlayback,
    resetVoiceRecordingState,
    stopVoiceRecording,
    startVoiceRecording,
    togglePlayRecordedVoice,
    playPresetSample,
    handleSelectAudioMp3,
    closeEditingAd,
    handleSelectSinglePhoto,
    handleSelectSingleVideo,
    handleEditAddPhotos,
    handleEditSelectVideo,
    handleAdMultiMediaSelect,
    moveMediaItem,
    mergedAdminAds,
    allAdComments,
    activeAdsCount,
    externalAds,
    accountAds,
    filteredAdminAds,
    pickerCandidates,
    selectedAccountUser,
    selectedAccountLabel,
    handleRefreshAdsList,
    handleCreateAdSubmit,
    handleStartEditAd,
    handleAdAction,
    handleExtendAdDurationSubmit,
    handleSaveEditAd,
    handleDeleteAd,
  };
}
