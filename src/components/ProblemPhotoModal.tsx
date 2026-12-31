import React, { useState } from 'react';
import { Camera, CheckCircle2, ImagePlus, Send, Trash2, X } from 'lucide-react';
import {
  DRC_PROVINCES,
  DRC_PROVINCE_CITIES,
  PROBLEM_PHOTO_DEPARTMENTS,
} from '../data/kinshasaData.ts';
import { api } from '../lib/api.ts';
import { saveDemandeOnline } from '../lib/firestoreSync.ts';
import { fieldErrorClass, FieldErrorText, focusAndShakeField } from '../lib/formValidation.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';
import { getLocalizedProblemDeptLabel } from '../lib/translations/departments.ts';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import { compressImageFile } from '../lib/v5Assets.ts';
import type { ProblemRequest, UserAccount } from '../types.ts';

interface ProblemPhotoModalProps {
  currentUser: UserAccount | null;
  defaultProvince?: string;
  defaultCommune?: string;
  onClose: () => void;
  onOpenConditions: () => void;
  onSubmitted?: (req: ProblemRequest) => void;
}

export const ProblemPhotoModal: React.FC<ProblemPhotoModalProps> = ({
  currentUser,
  defaultProvince = 'Kinshasa',
  defaultCommune = 'Gombe',
  onClose,
  onOpenConditions,
  onSubmitted,
}) => {
  const { lang, t } = useLanguage();
  const [photos, setPhotos] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [departmentId, setDepartmentId] = useState<string>(PROBLEM_PHOTO_DEPARTMENTS[0].deptId);
  const [province, setProvince] = useState(currentUser?.province || defaultProvince || 'Kinshasa');
  const [commune, setCommune] = useState(currentUser?.commune || defaultCommune || 'Gombe');
  const [whatsapp, setWhatsapp] = useState(currentUser?.phone || '');
  const [clientName, setClientName] = useState(currentUser?.name || '');
  const [conditionsAccepted, setConditionsAccepted] = useState(false);

  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submittedReq, setSubmittedReq] = useState<ProblemRequest | null>(null);
  const { isLocked, runLocked } = useActionLock();

  const cities = DRC_PROVINCE_CITIES[province] || DRC_PROVINCE_CITIES.Kinshasa;

  const handleFilesSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    setErrorMsg(null);
    setCompressing(true);
    try {
      const remaining = Math.max(0, 3 - photos.length);
      const selected = Array.from(fileList).slice(0, remaining);
      const nextPhotos: string[] = [];
      for (const file of selected) {
        const compressed = await compressImageFile(file, 720, 0.65);
        nextPhotos.push(compressed);
      }
      setPhotos((prev) => [...prev, ...nextPhotos].slice(0, 3));
    } catch {
      setErrorMsg(tx(lang, 'Impossible de compresser une photo. Réessayez avec une image JPEG/PNG.', 'Ekoki te kokɛkisa fɔtɔ. Meka lisusu na JPEG/PNG.', 'Unable to compress photo. Try again with JPEG/PNG.', 'Imeshindwa kubana picha. Jaribu tena kwa JPEG/PNG.'));
    } finally {
      setCompressing(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const nextErrors: Record<string, string> = {};
    if (photos.length === 0) {
      nextErrors['prob-photos'] = tx(lang, 'Ajoutez au moins 1 photo du problème (maximum 3).', 'Bakisa ata fɔtɔ 1 ya mokakatano (max 3).', 'Add at least 1 photo of the problem (max 3).', 'Ongeza angalau picha 1 ya tatizo (isizidi 3).');
    }
    if (!description.trim()) {
      nextErrors['prob-desc'] = tx(lang, 'Écrivez votre problème en 1 phrase.', 'Koma mokakatano na yo na fraze 1.', 'Describe your problem in 1 sentence.', 'Eleza tatizo lako kwa sentensi 1.');
    }
    if (!whatsapp.trim()) {
      nextErrors['prob-whatsapp'] = tx(lang, 'Entrez votre numéro WhatsApp pour que l’expert vous contacte.', 'Koma nimero na yo ya WhatsApp mpo mosalisi abenga yo.', 'Enter your WhatsApp number so the expert can contact you.', 'Weka namba yako ya WhatsApp ili mtaalamu awasiliane nawe.');
    }
    if (!conditionsAccepted) {
      nextErrors['prob-conditions'] = t.acceptTermsRequired;
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      const firstId = Object.keys(nextErrors)[0];
      setErrorMsg(nextErrors[firstId]);
      focusAndShakeField(firstId);
      return;
    }
    setFieldErrors({});
    await runLocked('prob-submit', async () => {
      setSubmitting(true);
      try {
        const res = await api.createProblemRequest({
          photosDataUrls: photos,
          description: description.trim(),
          departmentId,
          province,
          commune,
          whatsapp: whatsapp.trim(),
          clientName: clientName.trim() || undefined,
          conditionsAccepted: true,
        });
        void saveDemandeOnline({
          id: res.problemRequest.id,
          requestType: 'SERVICE',
          clientName: res.problemRequest.clientName || clientName.trim() || currentUser?.name || 'Client NAYOPRO',
          clientPhone: whatsapp.trim(),
          serviceLabel: `Photo Problème : ${res.problemRequest.departmentLabel}`,
          commune,
          details: `${res.problemRequest.requestNumber} · ${description.trim()}`,
        }).catch(() => {});
        setSubmittedReq(res.problemRequest);
        onSubmitted?.(res.problemRequest);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : tx(lang, 'Erreur lors de l’envoi.', 'Libunga ntango ya kotinda.', 'Error while sending.', 'Hitilafu wakati wa kutuma.'));
      } finally {
        setSubmitting(false);
      }
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 pt-safe pb-safe overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-label={t.problemModalTitle}
    >
      <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden my-auto max-h-[calc(100dvh-1.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[94vh] flex flex-col">
        {/* En-tête modal */}
        <div className="bg-[#071A3E] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-[#00C2A8] text-[#071A3E] flex items-center justify-center shrink-0">
              <Camera className="w-5 h-5" />
            </span>
            <h2 className="font-display font-extrabold text-sm sm:text-base leading-snug">
              {t.problemModalTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submittedReq ? (
          <div className="p-6 sm:p-8 space-y-5 text-center">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-[#00C2A8]/15 text-[#00C2A8] flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div className="space-y-2">
              <span className="inline-block font-mono-num text-xs font-extrabold px-3 py-1 rounded-lg bg-[#071A3E] text-[#FFC107]">
                {submittedReq.requestNumber}
              </span>
              <h3 className="font-display font-extrabold text-lg text-[#071A3E]">
                {t.problemSuccessPrefix}
              </h3>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {t.deptsAndServicesTitle} : <strong>{submittedReq.departmentLabel}</strong> · {submittedReq.commune} ({submittedReq.province})
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full sm:w-auto min-h-[48px] px-8 rounded-xl bg-[#00C2A8] text-[#071A3E] text-sm font-extrabold hover:bg-[#00d4b7]"
            >
              {tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
            </button>
          </div>
        ) : (
          <form noValidate onSubmit={(e) => void handleSubmit(e)} className="p-5 sm:p-6 space-y-5 overflow-y-auto">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs font-bold">
                {errorMsg}
              </div>
            )}

            {/* ÉTAPE 1 : 1 à 3 photos */}
            <div id="prob-photos" className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-extrabold text-[#071A3E] uppercase tracking-wide">
                  {tx(lang, '1. Photos du problème (1 à 3 photos max) *', '1. Bafɔtɔ ya mokakatano (1 kino 3 max) *', '1. Problem photos (1 to 3 max) *', '1. Picha za tatizo (1 hadi 3) *')}
                </label>
                <span className="font-mono-num text-xs font-bold text-slate-500">
                  {photos.length} / 3
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {photos.map((src, idx) => (
                  <div
                    key={idx}
                    className="relative w-24 h-24 rounded-2xl overflow-hidden border border-slate-200 bg-slate-100 shrink-0"
                  >
                    <img src={src} alt={`Photo ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setPhotos((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`${tx(lang, 'Supprimer photo', 'Longola fɔtɔ', 'Delete photo', 'Futa picha')} ${idx + 1}`}
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/75 text-white flex items-center justify-center hover:bg-red-600"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                {photos.length < 3 && (
                  <div className="flex flex-wrap gap-2">
                    <label
                      className={fieldErrorClass(
                        Boolean(fieldErrors['prob-photos']),
                        'min-h-[54px] px-4 py-3 rounded-2xl border-2 border-dashed border-[#00C2A8] bg-[#00C2A8]/8 text-[#071A3E] text-xs font-extrabold inline-flex items-center gap-2 hover:bg-[#00C2A8]/15 cursor-pointer'
                      )}
                    >
                      <Camera className="w-5 h-5 text-[#00C2A8]" />
                      <span>{compressing ? tx(lang, 'Compression...', 'Kokɛkisa...', 'Compressing...', 'Inabana...') : 'Prendre une photo'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        capture="environment"
                        disabled={compressing}
                        onChange={(e) => {
                          setFieldErrors((prev) => ({ ...prev, 'prob-photos': '' }));
                          void handleFilesSelected(e);
                        }}
                        className="sr-only"
                      />
                    </label>
                    <label
                      className={fieldErrorClass(
                        Boolean(fieldErrors['prob-photos']),
                        'min-h-[54px] px-4 py-3 rounded-2xl border-2 border-dashed border-slate-300 bg-white text-[#071A3E] text-xs font-extrabold inline-flex items-center gap-2 hover:border-[#00C2A8] cursor-pointer'
                      )}
                    >
                      <ImagePlus className="w-5 h-5 text-[#00C2A8]" />
                      <span>Galerie</span>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={compressing}
                        onChange={(e) => {
                          setFieldErrors((prev) => ({ ...prev, 'prob-photos': '' }));
                          void handleFilesSelected(e);
                        }}
                        className="sr-only"
                      />
                    </label>
                  </div>
                )}
              </div>
              <FieldErrorText message={fieldErrors['prob-photos']} />
            </div>

            {/* ÉTAPE 2 : Texte court */}
            <div className="space-y-1.5">
              <label htmlFor="prob-desc" className="block text-xs font-extrabold text-[#071A3E] uppercase tracking-wide">
                {tx(lang, '2. Explique ton problème en 1 phrase *', '2. Limbola mokakatano na yo na fraze 1 *', '2. Explain your problem in 1 sentence *', '2. Eleza tatizo lako kwa sentensi 1 *')}
              </label>
              <textarea
                id="prob-desc"
                rows={2}
                required
                maxLength={240}
                value={description}
                onChange={(e) => {
                  setDescription(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, 'prob-desc': '' }));
                }}
                placeholder={t.problemDescPlaceholder}
                className={fieldErrorClass(
                  Boolean(fieldErrors['prob-desc']),
                  'w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#00C2A8] focus:outline-none'
                )}
              />
              <FieldErrorText message={fieldErrors['prob-desc']} />
            </div>

            {/* ÉTAPE 3 : 1 seul département parmi les 9 */}
            <div className="space-y-2">
              <label className="block text-xs font-extrabold text-[#071A3E] uppercase tracking-wide">
                3. {t.problemDeptLabel} *
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {PROBLEM_PHOTO_DEPARTMENTS.map((dept) => {
                  const selected = departmentId === dept.deptId;
                  return (
                    <button
                      key={dept.id}
                      type="button"
                      onClick={() => setDepartmentId(dept.deptId)}
                      className={`min-h-[44px] px-3 py-2 rounded-xl border text-left text-xs font-bold flex items-center gap-2 transition-colors ${
                        selected
                          ? 'bg-[#071A3E] border-[#071A3E] text-white'
                          : 'bg-slate-50 border-slate-200 text-[#071A3E] hover:border-[#00C2A8]'
                      }`}
                    >
                      <span className="text-base shrink-0">{dept.icon}</span>
                      <span className="truncate">{getLocalizedProblemDeptLabel(dept.deptId, dept.labelFr, lang)}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* ÉTAPE 4 : Commune + WhatsApp + Nom optionnel */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {tx(lang, 'Province', 'Etuka', 'Province', 'Mkoa')}
                </label>
                <select
                  value={province}
                  onChange={(e) => {
                    const nextP = e.target.value;
                    setProvince(nextP);
                    const list = DRC_PROVINCE_CITIES[nextP] || DRC_PROVINCE_CITIES.Kinshasa;
                    setCommune(list[0] || '');
                  }}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold"
                >
                  {DRC_PROVINCES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">{t.problemCommuneLabel} *</label>
                <select
                  value={commune}
                  onChange={(e) => setCommune(e.target.value)}
                  className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold"
                >
                  {cities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="prob-whatsapp" className="block text-xs font-bold text-slate-700 mb-1">{t.problemWhatsappLabel} *</label>
                <input
                  id="prob-whatsapp"
                  type="tel"
                  required
                  value={whatsapp}
                  onChange={(e) => {
                    setWhatsapp(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, 'prob-whatsapp': '' }));
                  }}
                  placeholder="+243 812 345 678"
                  className={fieldErrorClass(
                    Boolean(fieldErrors['prob-whatsapp']),
                    'w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-xs font-mono-num'
                  )}
                />
                <FieldErrorText message={fieldErrors['prob-whatsapp']} />
              </div>
            </div>

            {!currentUser && (
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  {tx(lang, 'Votre Nom (facultatif)', 'Nkombo na yo (soki olingi)', 'Your Name (optional)', 'Jina lako (si lazima)')}
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder={tx(lang, 'Ex. Maman Marie / Papa Jean', 'Ndakisa: Mama Marie / Papa Jean', 'E.g. Marie / Jean', 'Mfano: Mama Marie / Papa Jean')}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 text-xs"
                />
              </div>
            )}

            {/* Case Conditions obligatoirement décochée par défaut */}
            <div>
              <label
                id="prob-conditions"
                className={fieldErrorClass(
                  Boolean(fieldErrors['prob-conditions']),
                  'flex items-start gap-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 cursor-pointer text-xs text-slate-700'
                )}
              >
                <input
                  type="checkbox"
                  checked={conditionsAccepted}
                  onChange={(e) => {
                    setConditionsAccepted(e.target.checked);
                    setFieldErrors((prev) => ({ ...prev, 'prob-conditions': '' }));
                  }}
                  className="mt-0.5 w-4 h-4 accent-[#00C2A8] shrink-0"
                />
                <span className="leading-snug">
                  <strong>{t.acceptTermsLabel}.</strong>{' '}
                  Le logo / la photo de profil est obligatoire selon votre type de compte. Seules les vraies photos prises avec un appareil photo sont acceptées. Les photos générées par IA sont interdites. Un compte sans logo / sans photo peut être suspendu.{' '}
                  <button
                    type="button"
                    onClick={(ev) => {
                      ev.preventDefault();
                      onOpenConditions();
                    }}
                    className="font-extrabold text-[#071A3E] underline hover:text-[#00C2A8]"
                  >
                    ({t.conditionsBtn})
                  </button>
                </span>
              </label>
              <FieldErrorText message={fieldErrors['prob-conditions']} />
            </div>

            <button
              type="submit"
              disabled={submitting || compressing || isLocked('prob-submit')}
              className="w-full min-h-[50px] rounded-2xl bg-[#00C2A8] text-[#071A3E] font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 hover:bg-[#00d4b7] disabled:opacity-50"
            >
              <BusyLabel
                busy={submitting || isLocked('prob-submit')}
                label={t.problemSubmitBtn}
                loadingText={tx(lang, 'Chargement...', 'Ezali kotindama...', 'Loading...', 'Inapakia...')}
                icon={<Send className="w-4 h-4" />}
              />
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
