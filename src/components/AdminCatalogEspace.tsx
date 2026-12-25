import React from 'react';
import { X } from 'lucide-react';
import { DRC_PROVINCES, DRC_PROVINCE_CITIES } from '../data/kinshasaData.ts';
import { api } from '../lib/api.ts';
import { MultiPrice } from '../lib/currency.tsx';
import { publishMaterialOnline, uploadBillboardMediaToStorage } from '../lib/firestoreSync.ts';
import { tx } from '../lib/i18n.tsx';
import {
  PHOTO_ONLY_INPUT_ACCEPT,
  compressPhotoForBillboard,
  validatePhotoFile,
} from '../lib/mediaUpload.ts';
import type { EspacePost } from '../types.ts';
import type { AdminCoreContext } from './admin/AdminShared.ts';
import type { AdminMembersController, AdminOpsCatalogController } from './admin/useAdminOpsCatalog.ts';

interface AdminCatalogEspaceProps {
  core: AdminCoreContext;
  ops: AdminOpsCatalogController;
  members: AdminMembersController;
}

export const AdminCatalogEspace: React.FC<AdminCatalogEspaceProps> = ({ core, ops, members }) => {
  const { lang, data, menu, setActionNotice, setActionError, loadOverview, onDataChanged } = core;

  const {
    catalogTab,
    setCatalogTab,
    newDeptName,
    setNewDeptName,
    newDeptDesc,
    setNewDeptDesc,
    newDeptServices,
    setNewDeptServices,
    newDeptPrice,
    setNewDeptPrice,
    newDeptProvince,
    setNewDeptProvince,
    newDeptCommune,
    setNewDeptCommune,
    newDeptPhoto,
    setNewDeptPhoto,
    newDeptPriority,
    setNewDeptPriority,
    editingDept,
    setEditingDept,
    serviceDeptTargetId,
    setServiceDeptTargetId,
    newServiceInput,
    setNewServiceInput,
    newMatName,
    setNewMatName,
    newMatPrice,
    setNewMatPrice,
    newMatUnit,
    setNewMatUnit,
    newMatSupplier,
    setNewMatSupplier,
    newMatPhone,
    setNewMatPhone,
    newMatProvince,
    setNewMatProvince,
    newMatCommune,
    setNewMatCommune,
    newMatCategory,
    setNewMatCategory,
    newMatDesc,
    setNewMatDesc,
    newMatPhoto,
    newMatVideo,
    matUploading,
    matUploadProgress,
    matUploadLabel,
    editingMat,
    setEditingMat,
    handleAddDept,
    handleSaveEditDept,
    handleAddServiceToDept,
    handleRemoveServiceFromDept,
    handleUploadMaterialMedia,
    handleCreateMaterialSubmit,
    handleSaveEditMaterial,
    handleDeleteMaterial,
    espaceReplyDrafts,
    setEspaceReplyDrafts,
    setEspaceDetailModal,
    newEspaceOpen,
    setNewEspaceOpen,
    newEspaceType,
    setNewEspaceType,
    newEspaceTitle,
    setNewEspaceTitle,
    newEspaceDesc,
    setNewEspaceDesc,
    newEspaceProvince,
    setNewEspaceProvince,
    newEspaceCommune,
    setNewEspaceCommune,
    newEspacePriceCdf,
    setNewEspacePriceCdf,
    newEspacePhotoUrl,
    newEspaceVideoUrl,
    espaceUploading,
    espaceUploadProgress,
    editingEspacePost,
    setEditingEspacePost,
    handleCreateEspaceAdmin,
    handleSaveEditEspace,
    handleEspaceMediaUpload,
  } = ops;

  const { handleBlockUser } = members;

  if (!data) return null;

  return (
    <>
      {menu === 'catalogue' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['departments', `${tx(lang, 'Gestion Départements & Services', 'Boyangeli Départements & Misala', 'Departments & Services Management', 'Usimamizi wa Idara & Huduma')} (${data.departments.length})`],
                ['services', tx(lang, 'Services par Départements & Services', 'Misala na Départements', 'Services by Department', 'Huduma kwa Idara')],
                ['products', `${tx(lang, 'Produits Marché', 'Biloko ya Zando', 'Market Products', 'Bidhaa za Soko')} (${data.materials.length})`],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setCatalogTab(k)}
                className={`px-4 py-2 rounded-xl text-xs font-extrabold ${
                  catalogTab === k ? 'bg-[#071A3E] text-white' : 'bg-white border border-slate-200 text-[#071A3E]'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {catalogTab === 'departments' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <form onSubmit={handleAddDept} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
                <h3 className="font-display font-bold text-sm text-[#071A3E]">
                  {tx(lang, 'Créer un Poste / Département & Service', 'Bakisa Poste / Département & Misala', 'Create Post / Department & Service', 'Unda Kazi / Idara & Huduma')}
                </h3>
                <input
                  type="text"
                  required
                  value={newDeptName}
                  onChange={(e) => setNewDeptName(e.target.value)}
                  placeholder={tx(lang, 'Nom du poste / département *', 'Kombo ya poste / département *', 'Post / Department name *', 'Jina la kazi / idara *')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={newDeptDesc}
                  onChange={(e) => setNewDeptDesc(e.target.value)}
                  placeholder={tx(lang, 'Description détaillée', 'Ndimbola ya malamu', 'Description', 'Maelezo')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={newDeptServices}
                  onChange={(e) => setNewDeptServices(e.target.value)}
                  placeholder={tx(lang, 'Métiers (séparés par virgule)', 'Misala (ekabwami na virgule)', 'Trades (comma separated)', 'Kazi (tenganisha kwa mkato)')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newDeptProvince}
                    onChange={(e) => {
                      const p = e.target.value;
                      setNewDeptProvince(p);
                      setNewDeptCommune((DRC_PROVINCE_CITIES[p] || ['Toutes'])[0]);
                    }}
                    className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
                  >
                    {DRC_PROVINCES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newDeptCommune}
                    onChange={(e) => setNewDeptCommune(e.target.value)}
                    placeholder="Commune / Ville"
                    className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
                <input
                  type="number"
                  min={0}
                  value={newDeptPrice}
                  onChange={(e) => setNewDeptPrice(e.target.value)}
                  placeholder={tx(lang, 'Prix de base (CDF)', 'Ntalo (CDF)', 'Base price (CDF)', 'Bei ya msingi (CDF)')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono-num"
                />
                <div className="flex items-center justify-between gap-2 text-xs">
                  <label className="inline-flex items-center gap-1.5 font-bold text-[#071A3E] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={newDeptPriority}
                      onChange={(e) => setNewDeptPriority(e.target.checked)}
                    />
                    <span>Prioritaire (À la une)</span>
                  </label>
                  <label className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 font-bold text-[#071A3E] cursor-pointer">
                    {newDeptPhoto ? 'Photo ✓' : 'Photo (50 Mo)'}
                    <input
                      type="file"
                      accept={PHOTO_ONLY_INPUT_ACCEPT}
                      className="hidden"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        e.target.value = '';
                        if (!f) return;
                        const chk = validatePhotoFile(f);
                        if (!chk.ok) {
                          setActionError(chk.error);
                          return;
                        }
                        const comp = await compressPhotoForBillboard(f);
                        const url = await uploadBillboardMediaToStorage(comp).catch(() => '');
                        if (url) setNewDeptPhoto(url);
                      }}
                    />
                  </label>
                </div>
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold"
                >
                  {tx(lang, 'Créer le Poste / Département', 'Bakisa Poste / Département', 'Create Post / Department', 'Unda Idara na Huduma')}
                </button>
              </form>

              <div className="lg:col-span-2 space-y-3">
                {editingDept && (
                  <form onSubmit={handleSaveEditDept} className="bg-amber-50 border border-[#071A3E] rounded-2xl p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <strong>{tx(lang, 'Modifier le Poste / Département', 'Bongola Poste / Département', 'Edit Post / Department', 'Hariri')} : {editingDept.name}</strong>
                      <button type="button" onClick={() => setEditingDept(null)}><X className="w-4 h-4" /></button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        required
                        value={editingDept.name}
                        onChange={(e) => setEditingDept({ ...editingDept, name: e.target.value })}
                        placeholder="Nom du poste *"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                      />
                      <input
                        type="number"
                        min={0}
                        value={editingDept.basePriceCdf}
                        onChange={(e) => setEditingDept({ ...editingDept, basePriceCdf: e.target.value })}
                        placeholder="Prix de base (CDF)"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                      />
                      <select
                        value={editingDept.province}
                        onChange={(e) => setEditingDept({ ...editingDept, province: e.target.value })}
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                      >
                        {DRC_PROVINCES.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={editingDept.commune}
                        onChange={(e) => setEditingDept({ ...editingDept, commune: e.target.value })}
                        placeholder="Commune / Ville"
                        className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                      />
                    </div>
                    <input
                      type="text"
                      value={editingDept.services}
                      onChange={(e) => setEditingDept({ ...editingDept, services: e.target.value })}
                      placeholder="Catégories / Métiers (séparés par virgule)"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                    />
                    <textarea
                      rows={2}
                      value={editingDept.description}
                      onChange={(e) => setEditingDept({ ...editingDept, description: e.target.value })}
                      placeholder="Description du poste / département..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 font-bold text-[#071A3E] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingDept.priority}
                          onChange={(e) => setEditingDept({ ...editingDept, priority: e.target.checked })}
                        />
                        <span>Prioritaire</span>
                      </label>
                      <div className="flex items-center gap-2">
                        <label className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 font-bold text-[#071A3E] cursor-pointer">
                          {editingDept.photoDataUrl ? 'Changer photo (50 Mo)' : 'Ajouter photo (50 Mo)'}
                          <input
                            type="file"
                            accept={PHOTO_ONLY_INPUT_ACCEPT}
                            className="hidden"
                            onChange={async (e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (!f) return;
                              const chk = validatePhotoFile(f);
                              if (!chk.ok) {
                                setActionError(chk.error);
                                return;
                              }
                              const comp = await compressPhotoForBillboard(f);
                              const url = await uploadBillboardMediaToStorage(comp).catch(() => '');
                              if (url) setEditingDept((prev) => (prev ? { ...prev, photoDataUrl: url } : prev));
                            }}
                          />
                        </label>
                        <button type="submit" className="px-4 py-2 rounded-xl bg-[#071A3E] text-white font-bold">
                          {tx(lang, 'Enregistrer', 'Bomba', 'Save', 'Hifadhi')}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {(data.departments || []).length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-500">
                    Aucune donnée pour le moment.
                  </div>
                ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {data.departments.map((d) => (
                    <div key={d.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className={`text-[11px] font-bold ${d.active ? 'text-[#00C2A8]' : 'text-amber-700'}`}>
                          {d.active ? tx(lang, 'Actif', 'Azali', 'Active', 'Hai') : tx(lang, 'Désactivé', 'Etelemi', 'Disabled', 'Imezimwa')}
                        </span>
                        <span className="text-[11px] text-slate-400">
                          {d.province || 'Kinshasa'} · {d.commune || 'Toutes'} · {d.basePriceCdf ? `${d.basePriceCdf.toLocaleString('fr-FR')} CDF` : `${d.services.length} métiers`}
                        </span>
                      </div>
                      <p className="font-display font-bold text-sm text-[#071A3E]">{d.name}</p>
                      <p className="text-xs text-slate-500 line-clamp-2">{d.description || d.services.join(', ')}</p>
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            setEditingDept({
                              id: d.id,
                              name: d.name,
                              description: d.description,
                              services: d.services.join(', '),
                              priority: d.priority,
                              basePriceCdf: String(d.basePriceCdf || ''),
                              province: d.province || 'Kinshasa',
                              commune: d.commune || 'Toutes',
                              photoDataUrl: d.photoDataUrl || '',
                            })
                          }
                          className="px-2.5 py-1 rounded-lg border border-slate-300 text-[11px] font-bold"
                        >
                          {tx(lang, 'Modifier', 'Bongola', 'Edit', 'Hariri')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void api.adminToggleDepartment(d.id).then(() => { loadOverview(); onDataChanged(); })}
                          className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-950 text-[11px] font-bold"
                        >
                          {d.active ? tx(lang, 'Désactiver', 'Telemisa', 'Disable', 'Zima') : tx(lang, 'Activer', 'Fungola', 'Activate', 'Washa')}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void api.adminDeleteDepartment(d.id).then(() => {
                              loadOverview();
                              onDataChanged();
                            })
                          }
                          className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 text-[11px] font-bold"
                        >
                          {tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                )}
              </div>
            </div>
          )}

          {catalogTab === 'services' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <form onSubmit={handleAddServiceToDept} className="flex flex-col sm:flex-row gap-2">
                <select
                  value={serviceDeptTargetId}
                  onChange={(e) => setServiceDeptTargetId(e.target.value)}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white font-bold"
                >
                  {data.departments.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  required
                  value={newServiceInput}
                  onChange={(e) => setNewServiceInput(e.target.value)}
                  placeholder={tx(lang, 'Nouveau métier / service à ajouter...', 'Mosala ya sika ya kobakisa...', 'New trade / service to add...', 'Kazi / huduma mpya ya kuongeza...')}
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap"
                >
                  {tx(lang, '+ Ajouter Service', '+ Bakisa Mosala', '+ Add Service', '+ Ongeza Huduma')}
                </button>
              </form>
              <div className="space-y-3">
                {data.departments.map((d) => (
                  <div key={d.id} className="rounded-xl border border-slate-200 p-3.5 space-y-2">
                    <p className="font-bold text-xs text-[#071A3E]">{d.name}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {d.services.map((srv) => (
                        <span
                          key={srv}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-xs text-slate-800 font-semibold"
                        >
                          {srv}
                          <button
                            type="button"
                            onClick={() => void handleRemoveServiceFromDept(d, srv)}
                            className="text-slate-400 hover:text-red-600"
                            aria-label={`${tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')} ${srv}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {catalogTab === 'products' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <form onSubmit={handleCreateMaterialSubmit} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit">
                <h3 className="font-display font-bold text-sm text-[#071A3E]">{tx(lang, 'Ajouter un Produit Marché', 'Bakisa Eloko na Zando', 'Add Market Product', 'Ongeza Bidhaa ya Soko')}</h3>
                <input
                  type="text"
                  required
                  value={newMatName}
                  onChange={(e) => setNewMatName(e.target.value)}
                  placeholder={tx(lang, 'Nom du produit *', 'Kombo ya eloko *', 'Product name *', 'Jina la bidhaa *')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    required
                    min={1}
                    value={newMatPrice}
                    onChange={(e) => setNewMatPrice(e.target.value)}
                    placeholder={tx(lang, 'Prix CDF *', 'Ntalo CDF *', 'Price CDF *', 'Bei CDF *')}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono-num"
                  />
                  <input
                    type="text"
                    value={newMatUnit}
                    onChange={(e) => setNewMatUnit(e.target.value)}
                    placeholder={tx(lang, 'Unité (Sac, m³...)', 'Unité (Saki, m³...)', 'Unit (Bag, m³...)', 'Kipimo (Mfuko...)')}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newMatCategory}
                    onChange={(e) => setNewMatCategory(e.target.value)}
                    className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white font-bold"
                  >
                    <option value="Matériaux">Matériaux</option>
                    <option value="Boutique">Boutique</option>
                    <option value="Location Grue">Location / Engin</option>
                    <option value="Électronique">Électronique</option>
                    <option value="Outillage">Outillage</option>
                  </select>
                  <input
                    type="text"
                    value={newMatSupplier}
                    onChange={(e) => setNewMatSupplier(e.target.value)}
                    placeholder={tx(lang, 'Fournisseur', 'Moteki', 'Supplier', 'Msambazaji')}
                    className="rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <input
                  type="tel"
                  value={newMatPhone}
                  onChange={(e) => setNewMatPhone(e.target.value)}
                  placeholder={tx(lang, 'Téléphone WhatsApp', 'Telefone WhatsApp', 'WhatsApp Phone', 'Simu WhatsApp')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={newMatProvince}
                    onChange={(e) => {
                      setNewMatProvince(e.target.value);
                      setNewMatCommune((DRC_PROVINCE_CITIES[e.target.value] || ['Centre-Ville'])[0]);
                    }}
                    className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
                  >
                    {DRC_PROVINCES.map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={newMatCommune}
                    onChange={(e) => setNewMatCommune(e.target.value)}
                    placeholder={tx(lang, 'Commune', 'Komini', 'Municipality', 'Wilaya')}
                    className="rounded-xl border border-slate-300 px-2.5 py-2 text-xs"
                  />
                </div>
                <textarea
                  rows={2}
                  value={newMatDesc}
                  onChange={(e) => setNewMatDesc(e.target.value)}
                  placeholder="Description du produit..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="px-2.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 font-bold text-center text-[#071A3E] cursor-pointer">
                    {newMatPhoto ? 'Photo 50 Mo ✓' : '+ Photo (50 Mo)'}
                    <input
                      type="file"
                      accept={PHOTO_ONLY_INPUT_ACCEPT}
                      disabled={matUploading}
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadMaterialMedia(e.target.files?.[0] || null, 'PHOTO', 'CREATE');
                        e.target.value = '';
                      }}
                    />
                  </label>
                  <label className="px-2.5 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 font-bold text-center text-blue-900 cursor-pointer">
                    {newMatVideo ? 'Vidéo 500 Mo ✓' : '+ Vidéo (500 Mo)'}
                    <input
                      type="file"
                      accept="video/*"
                      disabled={matUploading}
                      className="hidden"
                      onChange={(e) => {
                        void handleUploadMaterialMedia(e.target.files?.[0] || null, 'VIDEO', 'CREATE');
                        e.target.value = '';
                      }}
                    />
                  </label>
                </div>
                {(matUploading || matUploadProgress !== null) && (
                  <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-300 space-y-1 text-[11px] font-bold text-[#071A3E]">
                    <div className="flex justify-between">
                      <span>{matUploadLabel || 'Chargement média...'}</span>
                      <span>{matUploadProgress ?? 0}%</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div className="h-full bg-[#00C2A8] transition-all" style={{ width: `${Math.max(4, matUploadProgress ?? 0)}%` }} />
                    </div>
                  </div>
                )}
                <button type="submit" disabled={matUploading} className="w-full py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold disabled:opacity-50">
                  {tx(lang, 'Ajouter Produit', 'Bakisa Eloko', 'Add Product', 'Ongeza Bidhaa')}
                </button>
              </form>

              <div className="lg:col-span-2 space-y-3">
                {editingMat && (
                  <form onSubmit={handleSaveEditMaterial} className="bg-amber-50 border-2 border-[#071A3E] rounded-2xl p-4 space-y-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <strong>{tx(lang, 'Modifier Produit Complet', 'Bongola Eloko', 'Edit Product', 'Hariri')} : {editingMat.name}</strong>
                      <button type="button" onClick={() => setEditingMat(null)}><X className="w-4 h-4" /></button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="text"
                        required
                        value={editingMat.name}
                        onChange={(e) => setEditingMat({ ...editingMat, name: e.target.value })}
                        placeholder="Nom du produit *"
                        className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                      />
                      <input
                        type="number"
                        min={1}
                        required
                        value={editingMat.priceCdf}
                        onChange={(e) => setEditingMat({ ...editingMat, priceCdf: Number(e.target.value) || 0 })}
                        placeholder="Prix CDF *"
                        className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                      />
                      <input
                        type="text"
                        value={editingMat.category}
                        onChange={(e) => setEditingMat({ ...editingMat, category: e.target.value })}
                        placeholder="Catégorie"
                        className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                      />
                      <input
                        type="text"
                        value={editingMat.supplier}
                        onChange={(e) => setEditingMat({ ...editingMat, supplier: e.target.value })}
                        placeholder="Vendeur / Fournisseur"
                        className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                      />
                      <input
                        type="tel"
                        value={editingMat.sellerPhone || editingMat.whatsapp || ''}
                        onChange={(e) => setEditingMat({ ...editingMat, sellerPhone: e.target.value, whatsapp: e.target.value })}
                        placeholder="WhatsApp vendeur"
                        className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                      />
                      <input
                        type="text"
                        value={editingMat.unit}
                        onChange={(e) => setEditingMat({ ...editingMat, unit: e.target.value })}
                        placeholder="Unité"
                        className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                      />
                      <select
                        value={editingMat.province || 'Kinshasa'}
                        onChange={(e) => setEditingMat({ ...editingMat, province: e.target.value })}
                        className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                      >
                        {DRC_PROVINCES.map((p) => (
                          <option key={p} value={p}>{p}</option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={editingMat.commune}
                        onChange={(e) => setEditingMat({ ...editingMat, commune: e.target.value, stockCommune: e.target.value })}
                        placeholder="Commune / Ville"
                        className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                      />
                      <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-slate-300 font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingMat.inStock}
                          onChange={(e) => setEditingMat({ ...editingMat, inStock: e.target.checked })}
                        />
                        <span>En stock / Actif</span>
                      </label>
                    </div>
                    <textarea
                      rows={2}
                      value={editingMat.description || ''}
                      onChange={(e) => setEditingMat({ ...editingMat, description: e.target.value })}
                      placeholder="Description du produit..."
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="px-3 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold cursor-pointer">
                        {(editingMat.photoUrl || editingMat.photoDataUrl) ? 'Changer Photo (50 Mo)' : '+ Photo (50 Mo)'}
                        <input
                          type="file"
                          accept={PHOTO_ONLY_INPUT_ACCEPT}
                          disabled={matUploading}
                          className="hidden"
                          onChange={(e) => {
                            void handleUploadMaterialMedia(e.target.files?.[0] || null, 'PHOTO', 'EDIT');
                            e.target.value = '';
                          }}
                        />
                      </label>
                      <label className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold cursor-pointer">
                        {(editingMat.videoUrl || editingMat.videoDataUrl) ? 'Changer Vidéo (500 Mo)' : '+ Vidéo (500 Mo)'}
                        <input
                          type="file"
                          accept="video/*"
                          disabled={matUploading}
                          className="hidden"
                          onChange={(e) => {
                            void handleUploadMaterialMedia(e.target.files?.[0] || null, 'VIDEO', 'EDIT');
                            e.target.value = '';
                          }}
                        />
                      </label>
                      {(editingMat.videoUrl || editingMat.videoDataUrl) && (
                        <button
                          type="button"
                          onClick={() => setEditingMat({ ...editingMat, videoUrl: '', videoDataUrl: '' })}
                          className="px-2.5 py-1.5 rounded-lg bg-red-100 text-red-700 font-bold"
                        >
                          Retirer vidéo
                        </button>
                      )}
                      <button type="submit" disabled={matUploading} className="ml-auto px-4 py-2 rounded-xl bg-[#071A3E] text-white font-bold disabled:opacity-50">
                        {tx(lang, 'Enregistrer Modifications', 'Bomba', 'Save', 'Hifadhi')}
                      </button>
                    </div>
                    {(matUploading || matUploadProgress !== null) && (
                      <div className="p-2.5 rounded-xl bg-sky-50 border border-sky-300 space-y-1 text-[11px] font-bold text-[#071A3E]">
                        <div className="flex justify-between">
                          <span>{matUploadLabel || 'Chargement média...'}</span>
                          <span>{matUploadProgress ?? 0}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                          <div className="h-full bg-[#00C2A8] transition-all" style={{ width: `${Math.max(4, matUploadProgress ?? 0)}%` }} />
                        </div>
                      </div>
                    )}
                  </form>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {data.materials.map((m) => {
                    const rawSt = String(m.statut || m.status || '').trim().toLowerCase();
                    const isPending = rawSt === 'en_attente' || rawSt === 'pending' || rawSt === 'brouillon';
                    const isRefused = rawSt === 'refuse' || rawSt === 'refusee' || rawSt === 'rejected';
                    const badgeCls = isPending
                      ? 'bg-amber-100 text-amber-950'
                      : isRefused
                        ? 'bg-red-100 text-red-900'
                        : !m.inStock || m.visible === false
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-emerald-100 text-emerald-900';
                    const badgeLabel = isPending
                      ? 'EN ATTENTE'
                      : isRefused
                        ? 'REFUSÉ'
                        : !m.inStock || m.visible === false
                          ? 'DÉSACTIVÉ'
                          : 'APPROUVÉ · ACTIF';
                    const handleModerate = (patch: { inStock: boolean; statut: string; status: string; approved: boolean; visible: boolean }, notice: string) => {
                      const nextLocal = { ...m, ...patch };
                      void (async () => {
                        await api.adminUpdateMaterial(m.id, patch).catch(() => null);
                        await publishMaterialOnline(nextLocal, { requireGoogleAuth: false }).catch(() => {});
                        setActionNotice(notice);
                        loadOverview();
                        onDataChanged();
                      })();
                    };
                    return (
                    <div key={m.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-bold text-[#071A3E] truncate">{m.name}</p>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black whitespace-nowrap ${badgeCls}`}>
                          {badgeLabel}
                        </span>
                      </div>
                      <p className="text-slate-500">
                        {m.category} · {m.supplier} · {m.province} ({m.commune})
                      </p>
                      <MultiPrice amountCdf={m.priceCdf} size="xs" />
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {(isPending || isRefused) && (
                          <button
                            type="button"
                            onClick={() =>
                              handleModerate(
                                { inStock: true, statut: 'approuve', status: 'approuve', approved: true, visible: true },
                                `Produit "${m.name}" approuvé et visible sur le Marché.`
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold"
                          >
                            Approuver
                          </button>
                        )}
                        {isPending && (
                          <button
                            type="button"
                            onClick={() =>
                              handleModerate(
                                { inStock: false, statut: 'refuse', status: 'refuse', approved: false, visible: false },
                                `Produit "${m.name}" refusé et masqué du Marché.`
                              )
                            }
                            className="px-2.5 py-1 rounded-lg bg-red-600 text-white font-bold"
                          >
                            Refuser
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setEditingMat({ ...m })}
                          className="px-2.5 py-1 rounded-lg border border-slate-300 font-bold"
                        >
                          {tx(lang, 'Modifier', 'Bongola', 'Edit', 'Hariri')}
                        </button>
                        {!isPending && !isRefused && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextInStock = !m.inStock;
                              const nextStatus = rawSt || 'approuve';
                              handleModerate(
                                {
                                  inStock: nextInStock,
                                  statut: nextStatus,
                                  status: nextStatus,
                                  approved: true,
                                  visible: nextInStock,
                                },
                                nextInStock
                                  ? `Produit "${m.name}" activé et affiché sur le Marché.`
                                  : `Produit "${m.name}" désactivé et masqué du Marché.`
                              );
                            }}
                            className="px-2.5 py-1 rounded-lg bg-amber-100 text-amber-950 font-bold"
                          >
                            {m.inStock ? 'Désactiver' : 'Activer'}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleDeleteMaterial(m.id)}
                          className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 font-bold"
                        >
                          {tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')}
                        </button>
                      </div>
                    </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {menu === 'espace' && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-base text-[#071A3E]">
              {tx(lang, 'Espace NAYO', 'Esika ya NAYO', 'NAYO Space', 'Nafasi ya NAYO')} ({data.espacePosts?.length || 0} {tx(lang, 'publications', 'makomi', 'posts', 'machapisho')})
            </h2>
            <button
              type="button"
              onClick={() => setNewEspaceOpen((v) => !v)}
              className="px-3.5 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold"
            >
              {newEspaceOpen ? 'Fermer' : '+ Créer une publication Admin'}
            </button>
          </div>

          {newEspaceOpen && (
            <form onSubmit={handleCreateEspaceAdmin} className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={newEspaceType}
                  onChange={(e) => setNewEspaceType(e.target.value as EspacePost['type'])}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="TRAVAIL">TRAVAIL / RÉALISATION</option>
                  <option value="VENTE">VENTE MATÉRIAUX</option>
                  <option value="DEMANDE">DEMANDE</option>
                </select>
                <input
                  type="text"
                  required
                  value={newEspaceTitle}
                  onChange={(e) => setNewEspaceTitle(e.target.value)}
                  placeholder="Titre de la publication *"
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white sm:col-span-2 font-bold"
                />
                <select
                  value={newEspaceProvince}
                  onChange={(e) => {
                    const p = e.target.value;
                    setNewEspaceProvince(p);
                    setNewEspaceCommune((DRC_PROVINCE_CITIES[p] || ['Centre-Ville'])[0]);
                  }}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                >
                  {DRC_PROVINCES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newEspaceCommune}
                  onChange={(e) => setNewEspaceCommune(e.target.value)}
                  placeholder="Commune / Ville"
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                />
                <input
                  type="number"
                  min={0}
                  value={newEspacePriceCdf}
                  onChange={(e) => setNewEspacePriceCdf(e.target.value)}
                  placeholder="Prix CDF (optionnel)"
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                />
              </div>
              <textarea
                rows={2}
                required
                value={newEspaceDesc}
                onChange={(e) => setNewEspaceDesc(e.target.value)}
                placeholder="Description détaillée *"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
              />
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold cursor-pointer">
                  {newEspacePhotoUrl ? 'Photo 50 Mo ✓' : '+ Photo (50 Mo)'}
                  <input
                    type="file"
                    accept={PHOTO_ONLY_INPUT_ACCEPT}
                    disabled={espaceUploading}
                    className="hidden"
                    onChange={(e) => {
                      void handleEspaceMediaUpload(e.target.files?.[0] || null, 'PHOTO', 'CREATE');
                      e.target.value = '';
                    }}
                  />
                </label>
                <label className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold cursor-pointer">
                  {newEspaceVideoUrl ? 'Vidéo 500 Mo ✓' : '+ Vidéo (500 Mo)'}
                  <input
                    type="file"
                    accept="video/*"
                    disabled={espaceUploading}
                    className="hidden"
                    onChange={(e) => {
                      void handleEspaceMediaUpload(e.target.files?.[0] || null, 'VIDEO', 'CREATE');
                      e.target.value = '';
                    }}
                  />
                </label>
                <button type="submit" disabled={espaceUploading} className="ml-auto px-4 py-2 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold">
                  Publier dans Espace NAYO
                </button>
              </div>
              {espaceUploading && espaceUploadProgress !== null && (
                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full bg-[#00C2A8] transition-all" style={{ width: `${Math.max(4, espaceUploadProgress)}%` }} />
                </div>
              )}
            </form>
          )}

          {editingEspacePost && (
            <form onSubmit={handleSaveEditEspace} className="p-4 rounded-2xl bg-amber-50 border-2 border-[#071A3E] space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <strong>Modifier Publication : {editingEspacePost.title}</strong>
                <button type="button" onClick={() => setEditingEspacePost(null)}><X className="w-4 h-4" /></button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={editingEspacePost.type}
                  onChange={(e) => setEditingEspacePost({ ...editingEspacePost, type: e.target.value as EspacePost['type'] })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-bold"
                >
                  <option value="TRAVAIL">TRAVAIL</option>
                  <option value="VENTE">VENTE</option>
                  <option value="DEMANDE">DEMANDE</option>
                </select>
                <input
                  type="text"
                  required
                  value={editingEspacePost.title}
                  onChange={(e) => setEditingEspacePost({ ...editingEspacePost, title: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white sm:col-span-2 font-bold"
                />
                <input
                  type="text"
                  value={editingEspacePost.province}
                  onChange={(e) => setEditingEspacePost({ ...editingEspacePost, province: e.target.value })}
                  placeholder="Province"
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                />
                <input
                  type="text"
                  value={editingEspacePost.commune}
                  onChange={(e) => setEditingEspacePost({ ...editingEspacePost, commune: e.target.value })}
                  placeholder="Commune"
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white"
                />
                <input
                  type="number"
                  value={editingEspacePost.priceCdf}
                  onChange={(e) => setEditingEspacePost({ ...editingEspacePost, priceCdf: e.target.value })}
                  placeholder="Prix CDF"
                  className="rounded-xl border border-slate-300 px-3 py-2 bg-white font-mono-num"
                />
              </div>
              <textarea
                rows={2}
                required
                value={editingEspacePost.description}
                onChange={(e) => setEditingEspacePost({ ...editingEspacePost, description: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 bg-white"
              />
              <div className="flex flex-wrap items-center gap-2">
                <label className="px-3 py-1.5 rounded-lg bg-[#071A3E] text-white font-bold cursor-pointer">
                  {editingEspacePost.photoDataUrl ? 'Changer Photo (50 Mo)' : '+ Photo (50 Mo)'}
                  <input
                    type="file"
                    accept={PHOTO_ONLY_INPUT_ACCEPT}
                    disabled={espaceUploading}
                    className="hidden"
                    onChange={(e) => {
                      void handleEspaceMediaUpload(e.target.files?.[0] || null, 'PHOTO', 'EDIT');
                      e.target.value = '';
                    }}
                  />
                </label>
                <label className="px-3 py-1.5 rounded-lg bg-blue-600 text-white font-bold cursor-pointer">
                  {editingEspacePost.videoUrl ? 'Changer Vidéo (500 Mo)' : '+ Vidéo (500 Mo)'}
                  <input
                    type="file"
                    accept="video/*"
                    disabled={espaceUploading}
                    className="hidden"
                    onChange={(e) => {
                      void handleEspaceMediaUpload(e.target.files?.[0] || null, 'VIDEO', 'EDIT');
                      e.target.value = '';
                    }}
                  />
                </label>
                <button type="submit" disabled={espaceUploading} className="ml-auto px-4 py-2 rounded-xl bg-[#071A3E] text-white font-bold">
                  Enregistrer Modifications
                </button>
              </div>
              {espaceUploading && espaceUploadProgress !== null && (
                <div className="w-full h-2 rounded-full bg-slate-200 overflow-hidden">
                  <div className="h-full bg-[#00C2A8] transition-all" style={{ width: `${Math.max(4, espaceUploadProgress)}%` }} />
                </div>
              )}
            </form>
          )}

          {!data.espacePosts || data.espacePosts.length === 0 ? (
            <p className="text-xs text-slate-500">{tx(lang, 'Aucune publication Espace NAYO.', 'Likomi moko te na Espace NAYO.', 'No NAYO Space posts.', 'Hakuna chapisho.')}</p>
          ) : (
            <div className="space-y-3">
              {data.espacePosts.map((post) => (
                <div
                  key={post.id}
                  className={`rounded-2xl border p-4 space-y-2.5 text-xs ${
                    post.reported ? 'border-red-300 bg-red-50/40' : post.hidden ? 'border-slate-300 bg-slate-50 opacity-80' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-[#071A3E] text-white font-extrabold text-[10px]">
                          {post.type}
                        </span>
                        <span className="font-bold text-slate-900">{post.title}</span>
                        {post.pinned && (
                          <span className="px-2 py-0.5 rounded bg-[#FFC107] text-[#071A3E] font-extrabold text-[10px]">
                            {tx(lang, 'ÉPINGLÉ', 'EKANGAMI', 'PINNED', 'IMEBANDIKWA')}
                          </span>
                        )}
                        {post.hidden && (
                          <span className="px-2 py-0.5 rounded bg-slate-700 text-white font-extrabold text-[10px]">
                            MASQUÉ
                          </span>
                        )}
                        {post.reported && (
                          <span className="px-2 py-0.5 rounded bg-red-600 text-white font-extrabold text-[10px]">
                            {tx(lang, 'SIGNALÉ', 'EFUNDAMI', 'REPORTED', 'IMERIPOTIWA')}
                          </span>
                        )}
                      </div>
                      <p className="text-slate-600">{post.description}</p>
                      <p className="text-[11px] text-slate-500 font-mono-num">
                        {tx(lang, 'Par', 'Na', 'By', 'Na')} {post.authorName} ({post.authorMatricule}) · {post.province} / {post.commune}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => setEspaceDetailModal(post)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 font-bold text-[#071A3E]"
                      >
                        {tx(lang, 'Voir', 'Tala', 'View', 'Tazama')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingEspacePost({
                            id: post.id,
                            type: post.type,
                            title: post.title,
                            description: post.description,
                            province: post.province,
                            commune: post.commune,
                            priceCdf: post.priceCdf ? String(post.priceCdf) : '',
                            photoDataUrl: post.photoDataUrl || '',
                            videoUrl: post.videoUrl || '',
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-950 font-bold"
                      >
                        Modifier
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void api.adminModerateEspace(post.id, post.hidden ? 'show' : 'hide').then(() => {
                            loadOverview();
                            onDataChanged();
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-slate-200 text-slate-800 font-bold"
                      >
                        {post.hidden ? 'Réactiver / Afficher' : 'Désactiver / Masquer'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void api.adminModerateEspace(post.id, post.pinned ? 'unpin' : 'pin').then(() => {
                            loadOverview();
                            onDataChanged();
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-amber-100 text-amber-950 font-bold"
                      >
                        {post.pinned ? tx(lang, 'Désépingler', 'Longola libanga', 'Unpin', 'Bandua') : tx(lang, 'Épingler', 'Kanga likolo', 'Pin', 'Bandika')}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleBlockUser(post.authorUserId, 'BLOCK', `Espace NAYO: ${post.title}`)}
                        className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white font-bold"
                      >
                        {tx(lang, 'Bloquer auteur', 'Kanga mokomi', 'Block author', 'Zuia mwandishi')}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void api.adminModerateEspace(post.id, 'delete').then(() => {
                            loadOverview();
                            onDataChanged();
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-red-600 text-white font-bold"
                      >
                        {tx(lang, 'Supprimer', 'Longola', 'Delete', 'Futa')}
                      </button>
                    </div>
                  </div>

                  {/* Admin Répondre */}
                  <div className="flex gap-2 pt-1">
                    <input
                      type="text"
                      value={espaceReplyDrafts[post.id] || ''}
                      onChange={(e) =>
                        setEspaceReplyDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                      }
                      placeholder={tx(lang, 'Répondre en tant que Administrateur NAYOPRO...', 'Yanola lokola Administrateur NAYOPRO...', 'Reply as NAYOPRO Administrator...', 'Jibu kama Msimamizi...')}
                      className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const txt = (espaceReplyDrafts[post.id] || '').trim();
                        if (!txt) return;
                        void api.adminReplyEspacePost(post.id, txt).then(() => {
                          setEspaceReplyDrafts((prev) => ({ ...prev, [post.id]: '' }));
                          setActionNotice(tx(lang, 'Réponse Administrateur NAYOPRO publiée.', 'Eyano ya Administrateur NAYOPRO ebimi.', 'NAYOPRO Administrator reply published.', 'Jibu limechapishwa.'));
                          loadOverview();
                          onDataChanged();
                        });
                      }}
                      className="px-3.5 py-1.5 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold whitespace-nowrap"
                    >
                      {tx(lang, 'Répondre Admin', 'Yanola Admin', 'Admin Reply', 'Jibu la Admin')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
};
