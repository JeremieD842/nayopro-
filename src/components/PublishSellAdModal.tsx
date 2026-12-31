import React, { useState } from 'react';
import { Store, Camera, Video, X, Check } from 'lucide-react';
import { useLanguage } from '../lib/i18n.tsx';
import type { MaterialItem, CurrencyCode } from '../types.ts';
import { compressImageFile } from '../lib/v5Assets.ts';
import { uploadUserMediaToStorage } from '../lib/firestoreSync.ts';
import {
  MAX_VIDEO_DURATION_SECONDS,
  MEDIA_UPLOAD_LIMIT_BANNER,
  PHOTO_ONLY_INPUT_ACCEPT,
  validatePhotoFile,
  validateVideoFile,
} from '../lib/mediaUpload.ts';

interface PublishSellAdModalProps {
  onClose: () => void;
  onPublish: (newItem: Partial<MaterialItem>) => void;
  tauxUSD: number;
}

export function PublishSellAdModal({ onClose, onPublish, tauxUSD }: PublishSellAdModalProps) {
  const { lang } = useLanguage();
  const [name, setName] = useState('');
  const [category, setCategory] = useState('Matériaux');
  const [priceInput, setPriceInput] = useState('');
  const [priceCurrency, setPriceCurrency] = useState<CurrencyCode>('USD');
  const [commune, setCommune] = useState('Gombe');
  const [description, setDescription] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadStatus, setUploadStatus] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
    const check = validatePhotoFile(file);
    if (!check.ok) {
      setUploadError(check.error);
      return;
    }
    setUploading(true);
    setUploadProgress(5);
    setUploadStatus(`Chargement photo (${(file.size / (1024 * 1024)).toFixed(1)} Mo)...`);
    try {
      if (file.size <= 4_000_000) {
        const compressed = await compressImageFile(file);
        setPhotoDataUrl(compressed);
        setUploadProgress(100);
      } else {
        const url = await uploadUserMediaToStorage(file, {
          onProgress: (pct) => setUploadProgress(Math.max(5, Math.min(100, Math.round(pct)))),
          onStatusNotice: (msg) => setUploadStatus(msg),
        });
        setPhotoDataUrl(url);
        setUploadProgress(100);
      }
    } catch {
      try {
        const compressed = await compressImageFile(file);
        setPhotoDataUrl(compressed);
        setUploadProgress(100);
      } catch (err) {
        setUploadError(err instanceof Error ? err.message : 'Erreur chargement photo.');
      }
    } finally {
      setUploading(false);
    }
  };

  const handleVideoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadError(null);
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
      setUploadError(check.error);
      return;
    }
    if (dur > MAX_VIDEO_DURATION_SECONDS) {
      setUploadError('Vidéo trop longue (max 5 minutes / 500 Mo).');
      return;
    }
    setUploading(true);
    setUploadProgress(2);
    setUploadStatus(`Compression auto & envoi vidéo (${(file.size / (1024 * 1024)).toFixed(1)} Mo)...`);
    try {
      const url = await uploadUserMediaToStorage(file, {
        onProgress: (pct) => setUploadProgress(Math.max(2, Math.min(100, Math.round(pct)))),
        onStatusNotice: (msg) => setUploadStatus(msg),
      });
      setVideoUrl(url);
      setUploadProgress(100);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur chargement vidéo.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name || !priceInput) return;
    const rawPrice = parseFloat(priceInput) || 0;
    const priceCdf = priceCurrency === 'USD' ? rawPrice * tauxUSD : priceCurrency === 'EUR' ? rawPrice * 1.15 * tauxUSD : rawPrice;

    onPublish({
      id: `prod_${Date.now()}`,
      sellerId: 'sel_admin_user',
      name,
      category,
      unit: 'unité',
      priceCdf,
      supplier: 'Vendeur Indépendant NAYO',
      commune,
      province: 'Kinshasa',
      visualKey: 'ciment',
      description,
      photoDataUrl: photoDataUrl || 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
      ...(videoUrl ? { videoUrl, videoDataUrl: videoUrl } : {}),
      inStock: true,
      marketCategory: category === 'Matériaux' ? 'Matériaux' : category === 'Location' ? 'Location Grue' : 'Boutique',
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 pt-safe pb-safe overscroll-contain animate-fadeIn">
      <div className="bg-white dark:bg-zinc-900 w-full max-w-lg rounded-3xl shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden max-h-[calc(100dvh-2rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[90vh] flex flex-col">
        <div className="p-6 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-orange-500/10 text-orange-600 flex items-center justify-center">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-zinc-900 dark:text-white">
                {lang === 'ln' ? 'Teka eloko (Publier une annonce)' : lang === 'en' ? 'Publish Sale Listing' : 'Publier une annonce à Vendre'}
              </h2>
              <p className="text-xs text-zinc-500">Marché & Boutique NAYOPRO</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto overscroll-contain space-y-4">
          {uploadError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
              {uploadError}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1">Nom du produit / article</label>
            <input
              type="text"
              required
              placeholder="Ex: Sac de Ciment Cimerwa 50kg"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-4 py-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-white font-medium outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1">Catégorie</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-4 py-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-white font-medium outline-none"
              >
                <option value="Matériaux">Matériaux de construction</option>
                <option value="Location">Location (Engins/Matériel)</option>
                <option value="Boutique">Boutique & Électronique</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1">Commune à Kinshasa</label>
              <input
                type="text"
                required
                value={commune}
                onChange={(e) => setCommune(e.target.value)}
                className="w-full px-4 py-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-white font-medium outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1">Prix</label>
              <input
                type="number"
                required
                placeholder="150"
                value={priceInput}
                onChange={(e) => setPriceInput(e.target.value)}
                className="w-full px-4 py-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-white font-bold outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1">Monnaie</label>
              <select
                value={priceCurrency}
                onChange={(e) => setPriceCurrency(e.target.value as CurrencyCode)}
                className="w-full px-4 py-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-white font-medium outline-none"
              >
                <option value="USD">$ USD</option>
                <option value="CDF">CDF Franc</option>
                <option value="EUR">€ EUR</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1">Description</label>
            <textarea
              rows={3}
              placeholder="Décrivez votre produit, état, livraison disponible..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-4 py-3 bg-zinc-50 dark:bg-zinc-800 border border-zinc-200 dark:border-zinc-700 rounded-xl text-zinc-900 dark:text-white font-medium outline-none"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold text-zinc-600 dark:text-zinc-400">
              Photo (max 50 Mo) ou Vidéo (max 500 Mo / 5 min)
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-zinc-300 dark:border-zinc-700 rounded-2xl cursor-pointer hover:border-orange-500 transition-all bg-zinc-50 dark:bg-zinc-800/50">
                <Camera className="w-4 h-4 text-orange-600 shrink-0" />
                <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300 truncate">
                  {photoDataUrl ? 'Photo prête ✓' : 'Photo (50 Mo)'}
                </span>
                <input
                  type="file"
                  accept={PHOTO_ONLY_INPUT_ACCEPT}
                  disabled={uploading}
                  onChange={handlePhotoUpload}
                  className="hidden"
                />
              </label>
              <label className="flex items-center justify-center gap-2 p-3 border-2 border-dashed border-amber-400 dark:border-amber-600 rounded-2xl cursor-pointer hover:border-amber-500 transition-all bg-zinc-50 dark:bg-zinc-800/50">
                <Video className="w-4 h-4 text-amber-600 shrink-0" />
                <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300 truncate">
                  {videoUrl ? 'Vidéo prête ✓' : 'Vidéo (500 Mo)'}
                </span>
                <input
                  type="file"
                  accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
                  disabled={uploading}
                  onChange={handleVideoUpload}
                  className="hidden"
                />
              </label>
            </div>
            {(uploading || uploadProgress > 0) && (
              <div className="p-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-800 border border-[#00C2A8]/50 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-zinc-800 dark:text-zinc-200">
                  <span className="truncate">{uploadStatus || 'Chargement...'}</span>
                  <span className="font-mono-num">{uploadProgress}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-zinc-300 dark:bg-zinc-700 overflow-hidden">
                  <div
                    className="h-full bg-[#00C2A8] transition-all duration-200"
                    style={{ width: `${Math.min(100, Math.max(0, uploadProgress))}%` }}
                  />
                </div>
              </div>
            )}
            <p className="text-[11px] text-zinc-500 font-semibold">{MEDIA_UPLOAD_LIMIT_BANNER}</p>
          </div>

          <div className="pt-4 flex gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3.5 bg-zinc-100 dark:bg-zinc-800 hover:bg-zinc-200 font-bold text-zinc-700 dark:text-zinc-300 rounded-2xl"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={uploading}
              className="flex-1 py-3.5 bg-orange-600 hover:bg-orange-500 disabled:opacity-60 text-white font-bold rounded-2xl shadow-lg flex items-center justify-center gap-2"
            >
              <Check className="w-5 h-5" />
              {uploading ? `Envoi ${uploadProgress}%...` : "PUBLIER L'ANNONCE"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
