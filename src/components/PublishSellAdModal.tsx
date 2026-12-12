import React, { useState } from 'react';
import { Store, Camera, X, Check } from 'lucide-react';
import { useLanguage } from '../lib/i18n.tsx';
import type { MaterialItem, CurrencyCode } from '../types.ts';
import { compressImageFile } from '../lib/v5Assets.ts';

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

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setPhotoDataUrl(compressed);
    } catch {
      // fallback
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
      inStock: true,
      marketCategory: category === 'Matériaux' ? 'Matériaux' : category === 'Location' ? 'Location Grue' : 'Boutique',
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-fadeIn">
      <div className="bg-white dark:bg-zinc-900 w-full max-w-lg rounded-3xl shadow-2xl border border-zinc-200 dark:border-zinc-800 overflow-hidden max-h-[90vh] flex flex-col">
        <div className="p-6 border-b border-zinc-100 dark:border-zinc-800 flex items-center justify-between">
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

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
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

          <div>
            <label className="block text-xs font-bold text-zinc-600 dark:text-zinc-400 mb-1">Photo du produit</label>
            <label className="flex items-center justify-center gap-2 p-4 border-2 border-dashed border-zinc-300 dark:border-zinc-700 rounded-2xl cursor-pointer hover:border-orange-500 transition-all bg-zinc-50 dark:bg-zinc-800/50">
              <Camera className="w-5 h-5 text-orange-600" />
              <span className="text-xs font-bold text-zinc-700 dark:text-zinc-300">
                {photoDataUrl ? 'Photo chargée avec succès ✓' : 'Ajouter une photo'}
              </span>
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>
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
              className="flex-1 py-3.5 bg-orange-600 hover:bg-orange-500 text-white font-bold rounded-2xl shadow-lg flex items-center justify-center gap-2"
            >
              <Check className="w-5 h-5" />
              PUBLIER L'ANNONCE
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
