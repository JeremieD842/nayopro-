import React from 'react';
import { Globe, Search } from 'lucide-react';
import { WORLD_COUNTRIES } from '../data/worldCountries.ts';
import { api } from '../lib/api.ts';
import { isFirebaseAdminSignedIn } from '../lib/firebase.ts';
import {
  saveCountryRestrictionsOnline,
  type CountryRestrictionStatus,
} from '../lib/firestoreSync.ts';
import {
  BILLBOARD_CONTINENT_OPTIONS,
  BILLBOARD_COUNTRY_OPTIONS,
  BILLBOARD_TOP_CITY_OPTIONS,
  getCitiesForProvince,
  getProvincesForCountry,
} from '../lib/geoZone.ts';
import { tx } from '../lib/i18n.tsx';
import type { AdZoneCategory } from '../types.ts';
import type { AdminCoreContext, EditingAdState } from './admin/AdminShared.ts';
import type { AdminOpsCatalogController } from './admin/useAdminOpsCatalog.ts';

interface CreateZonesProps {
  mode: 'create';
  zoneSecrete: AdZoneCategory;
  setZoneSecrete: (z: AdZoneCategory) => void;
  continentSecret: string;
  setContinentSecret: (c: string) => void;
  paysSecret: string;
  setPaysSecret: (p: string) => void;
  provinceSecrete: string;
  setProvinceSecrete: (p: string) => void;
  allProvinces: boolean;
  setAllProvinces: (v: boolean) => void;
  villeSecrete: string;
  setVilleSecrete: (v: string) => void;
}

interface EditZonesProps {
  mode: 'edit';
  editingAd: EditingAdState;
  setEditingAd: React.Dispatch<React.SetStateAction<EditingAdState | null>>;
}

export type AdminSecretZonesSelectorProps = CreateZonesProps | EditZonesProps;

export const AdminSecretZonesSelector: React.FC<AdminSecretZonesSelectorProps> = (props) => {
  if (props.mode === 'create') {
    const {
      zoneSecrete,
      setZoneSecrete,
      continentSecret,
      setContinentSecret,
      paysSecret,
      setPaysSecret,
      provinceSecrete,
      setProvinceSecrete,
      allProvinces,
      setAllProvinces,
      villeSecrete,
      setVilleSecrete,
    } = props;

    return (
      <div className="p-4 rounded-xl bg-[#071A3E]/5 border border-[#071A3E]/20 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-black text-[#071A3E]">
            Zone Secrète de Diffusion (Admin uniquement — jamais affichée au public)
          </p>
          <span className="px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107] text-[10px] font-black">
            CONFIDENTIEL
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div>
            <label className="block font-bold text-slate-700 mb-1">Zone secrète (5 choix)</label>
            <select
              value={zoneSecrete}
              onChange={(e) => {
                const z = e.target.value as AdZoneCategory;
                setZoneSecrete(z);
                if (z === 'PROVINCIAL') setAllProvinces(false);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-black text-[#071A3E]"
            >
              <option value="INTERNATIONAL">1. INTERNATIONAL (Monde — 5 continents)</option>
              <option value="CONTINENTAL">2. CONTINENTAL (1 continent)</option>
              <option value="NATIONAL">3. NATIONAL (1 pays)</option>
              <option value="PROVINCIAL">4. PROVINCIAL (pays → province)</option>
              <option value="VILLE">5. VILLE (pays → province → ville)</option>
            </select>
          </div>

          {zoneSecrete === 'CONTINENTAL' && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">Continent cible</label>
              <select
                value={continentSecret}
                onChange={(e) => setContinentSecret(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
              >
                {BILLBOARD_CONTINENT_OPTIONS.map((ct) => (
                  <option key={ct} value={ct}>{ct}</option>
                ))}
              </select>
            </div>
          )}

          {(zoneSecrete === 'NATIONAL' ||
            zoneSecrete === 'PAYS' ||
            zoneSecrete === 'PROVINCIAL' ||
            zoneSecrete === 'PROVINCE' ||
            zoneSecrete === 'VILLE') && (
            <div>
              <label className="block font-bold text-slate-700 mb-1">Étape 1 — Pays cible</label>
              <select
                value={paysSecret}
                onChange={(e) => {
                  const nextCountry = e.target.value;
                  setPaysSecret(nextCountry);
                  const provs = getProvincesForCountry(nextCountry);
                  setProvinceSecrete(provs[0] || nextCountry);
                  const cities = getCitiesForProvince(provs[0] || nextCountry);
                  setVilleSecrete(cities[0] || '');
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
              >
                {BILLBOARD_COUNTRY_OPTIONS.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
          )}

          {(zoneSecrete === 'PROVINCIAL' || zoneSecrete === 'PROVINCE') && (
            <div className="sm:col-span-2 space-y-2">
              {zoneSecrete === 'PROVINCIAL' && (
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAllProvinces(true)}
                    className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black border cursor-pointer ${
                      allProvinces
                        ? 'bg-[#0A8CA6] text-white border-[#0A8CA6]'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    [SÉLECTIONNER TOUTES LES PROVINCES]
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllProvinces(false)}
                    className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black border cursor-pointer ${
                      !allProvinces
                        ? 'bg-[#1A1A1A] text-white border-[#1A1A1A]'
                        : 'bg-white text-slate-700 border-slate-300'
                    }`}
                  >
                    [SÉLECTIONNER UNE SEULE PROVINCE]
                  </button>
                </div>
              )}
              {!allProvinces && (
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Étape 2 — Province cible</label>
                  <select
                    value={provinceSecrete}
                    onChange={(e) => setProvinceSecrete(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                  >
                    {getProvincesForCountry(paysSecret).map((p) => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </div>
              )}
            </div>
          )}

          {zoneSecrete === 'VILLE' && (
            <>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Étape 2 — Province</label>
                <select
                  value={provinceSecrete}
                  onChange={(e) => {
                    const nextProv = e.target.value;
                    setProvinceSecrete(nextProv);
                    const cities = getCitiesForProvince(nextProv);
                    setVilleSecrete(cities[0] || nextProv);
                  }}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                >
                  {getProvincesForCountry(paysSecret).map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Étape 3 — Ville / Commune</label>
                <select
                  value={villeSecrete}
                  onChange={(e) => setVilleSecrete(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-semibold"
                >
                  {Array.from(new Set([...getCitiesForProvince(provinceSecrete), ...BILLBOARD_TOP_CITY_OPTIONS])).map((v) => (
                    <option key={v} value={v}>{v}</option>
                  ))}
                </select>
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  const { editingAd, setEditingAd } = props;
  return (
    <div className="p-3 rounded-xl bg-white border border-slate-200 space-y-2">
      <p className="font-black text-[#071A3E]">
        Zone Secrète de Diffusion (Admin uniquement — invisible au public)
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
        <select
          value={editingAd.zone_secrete}
          onChange={(e) =>
            setEditingAd({
              ...editingAd,
              zone_secrete: e.target.value as AdZoneCategory,
              allProvinces: false,
            })
          }
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-black text-[#071A3E]"
        >
          <option value="INTERNATIONAL">1. INTERNATIONAL</option>
          <option value="CONTINENTAL">2. CONTINENTAL</option>
          <option value="NATIONAL">3. NATIONAL</option>
          <option value="PROVINCIAL">4. PROVINCIAL</option>
          <option value="VILLE">5. VILLE</option>
        </select>
        {editingAd.zone_secrete === 'CONTINENTAL' && (
          <select
            value={editingAd.continent_secret || 'Afrique'}
            onChange={(e) => setEditingAd({ ...editingAd, continent_secret: e.target.value })}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold"
          >
            {BILLBOARD_CONTINENT_OPTIONS.map((ct) => (
              <option key={ct} value={ct}>{ct}</option>
            ))}
          </select>
        )}
        {(editingAd.zone_secrete === 'NATIONAL' ||
          editingAd.zone_secrete === 'PAYS' ||
          editingAd.zone_secrete === 'PROVINCIAL' ||
          editingAd.zone_secrete === 'PROVINCE' ||
          editingAd.zone_secrete === 'VILLE') && (
          <select
            value={editingAd.pays_secret}
            onChange={(e) => {
              const nextCountry = e.target.value;
              const provs = getProvincesForCountry(nextCountry);
              setEditingAd({
                ...editingAd,
                pays_secret: nextCountry,
                province_secrete: provs[0] || nextCountry,
              });
            }}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold"
          >
            {BILLBOARD_COUNTRY_OPTIONS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        )}
        {(editingAd.zone_secrete === 'PROVINCIAL' ||
          editingAd.zone_secrete === 'PROVINCE' ||
          editingAd.zone_secrete === 'VILLE') && (
          <select
            value={editingAd.province_secrete}
            onChange={(e) =>
              setEditingAd({ ...editingAd, province_secrete: e.target.value, allProvinces: false })
            }
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-bold"
          >
            {getProvincesForCountry(editingAd.pays_secret || 'RDC').map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
        )}
        <select
          value={editingAd.ville_secrete}
          onChange={(e) =>
            setEditingAd({ ...editingAd, ville_secrete: e.target.value })
          }
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 font-semibold"
        >
          <option value="">Toutes villes de la zone</option>
          {BILLBOARD_TOP_CITY_OPTIONS.map((v) => (
            <option key={v} value={v}>{v}</option>
          ))}
        </select>
      </div>
    </div>
  );
};

interface AdminCountriesSectionProps {
  core: AdminCoreContext;
  ops: AdminOpsCatalogController;
}

export const AdminCountriesSection: React.FC<AdminCountriesSectionProps> = ({ core, ops }) => {
  const { lang, countryStatuses, setCountryStatuses, setErrorMsg, notifySuccess } = core;
  const {
    countrySearchQuery,
    setCountrySearchQuery,
    countryFilterStatus,
    setCountryFilterStatus,
    savingBlockedCountries,
    setSavingBlockedCountries,
    updatingCountryCode,
    setUpdatingCountryCode,
  } = ops;

  const q = countrySearchQuery.trim().toLowerCase();
  const viewOnlyCount = Object.values(countryStatuses).filter((st) => st === 'VIEW_ONLY').length;
  const blockedTotalCount = Object.values(countryStatuses).filter((st) => st === 'BLOCKED_TOTAL').length;
  const authorizedCount = Math.max(0, WORLD_COUNTRIES.length - viewOnlyCount - blockedTotalCount);

  const filteredCountries = WORLD_COUNTRIES.filter((c) => {
    const st: CountryRestrictionStatus = countryStatuses[c.code.toUpperCase()] || 'AUTHORIZED';
    if (countryFilterStatus !== 'ALL' && st !== countryFilterStatus) return false;
    if (!q) return true;
    return (
      c.name.toLowerCase().includes(q) ||
      c.dialCode.toLowerCase().includes(q) ||
      c.code.toLowerCase().includes(q)
    );
  });

  const dispatchLocalCountryEvent = (nextMap: Record<string, CountryRestrictionStatus>) => {
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nayopro_country_restrictions_updated', { detail: nextMap }));
    }
  };

  const persistAllCountryStatuses = async (nextStatuses: Record<string, CountryRestrictionStatus>) => {
    setSavingBlockedCountries(true);
    setErrorMsg(null);
    try {
      const srvRes = await api.adminUpdateCountryRestrictions({ countryStatuses: nextStatuses });
      const merged = srvRes?.countryStatuses || nextStatuses;
      setCountryStatuses(merged);
      dispatchLocalCountryEvent(merged);
      if (isFirebaseAdminSignedIn()) {
        try {
          await saveCountryRestrictionsOnline(merged, { requireGoogleAuth: true });
        } catch {
          // Server persistence succeeded; Firebase sync will retry on next Google refresh.
        }
      }
      const nextViewOnly = Object.values(merged).filter((st) => st === 'VIEW_ONLY').length;
      const nextBlocked = Object.values(merged).filter((st) => st === 'BLOCKED_TOTAL').length;
      notifySuccess(
        tx(
          lang,
          `Restrictions pays enregistrées (${nextViewOnly} Voir Seulement · ${nextBlocked} Bloqué Total).`,
          `Bokambi bikolo ebombami (${nextViewOnly} Kotala kaka · ${nextBlocked} Ekangami nyonso).`,
          `Country restrictions saved (${nextViewOnly} View Only · ${nextBlocked} Blocked Total).`
        )
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erreur sauvegarde restrictions pays.');
    } finally {
      setSavingBlockedCountries(false);
    }
  };

  const setSingleCountryStatus = async (code: string, nextStatus: CountryRestrictionStatus) => {
    const upper = code.trim().toUpperCase();
    const prevStatuses = countryStatuses;
    const nextMap: Record<string, CountryRestrictionStatus> = { ...prevStatuses };
    if (nextStatus === 'AUTHORIZED') {
      delete nextMap[upper];
    } else {
      nextMap[upper] = nextStatus;
    }
    setCountryStatuses(nextMap);
    dispatchLocalCountryEvent(nextMap);
    setUpdatingCountryCode(upper);
    setErrorMsg(null);
    try {
      const srvRes = await api.adminUpdateCountryRestrictions({ countryCode: upper, status: nextStatus });
      const merged = srvRes?.countryStatuses || nextMap;
      setCountryStatuses(merged);
      dispatchLocalCountryEvent(merged);
      if (isFirebaseAdminSignedIn()) {
        try {
          await saveCountryRestrictionsOnline(merged, { requireGoogleAuth: true });
        } catch {
          // Server persistence succeeded.
        }
      }
      const labelStatus =
        nextStatus === 'BLOCKED_TOTAL'
          ? 'BLOQUÉ TOTAL'
          : nextStatus === 'VIEW_ONLY'
            ? 'VOIR SEULEMENT'
            : 'AUTORISÉ';
      notifySuccess(`${upper} → ${labelStatus}`);
    } catch (err) {
      setCountryStatuses(prevStatuses);
      dispatchLocalCountryEvent(prevStatuses);
      setErrorMsg(err instanceof Error ? err.message : 'Erreur mise à jour du pays.');
    } finally {
      setUpdatingCountryCode(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border-2 border-[#071A3E] p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <p className="text-xs font-extrabold text-[#00C2A8] uppercase tracking-wider">
              {tx(lang, 'Contrôle d’accès par IP · 2 niveaux de blocage', 'Bokonzi na IP · Bitabe 2 ya kokanga', 'IP Access Control · 2 Blocking Levels')}
            </p>
            <h2 className="font-display font-extrabold text-xl text-[#071A3E] flex items-center gap-2">
              <Globe className="w-5 h-5 text-[#00C2A8]" />
              <span>{tx(lang, 'BLOQUER / DÉBLOQUER UN PAYS', 'KANGA / FUNGOLA EKOLO', 'BLOCK / UNBLOCK A COUNTRY')}</span>
            </h2>
            <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
              {tx(
                lang,
                'Détection automatique par IP / connexion avant le choix du pays. Choisissez pour chaque pays : AUTORISÉ (normal), VOIR SEULEMENT (navigation sans inscription/commande/achat/message) ou BLOQUÉ TOTAL (aucun accès au site). Seul le Boss peut modifier.',
                'IP ekoyebana liboso ya kopona ekolo. Pona mpo na ekolo nyonso: AUTORISÉ, VOIR SEULEMENT, to BLOQUÉ TOTAL.',
                'Detected automatically by IP/connection before country selection. Choose per country: AUTHORIZED, VIEW ONLY (browse without signup/order/buy/message), or BLOCKED TOTAL (no access). Boss only.'
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-800 font-mono-num">
              ✅ {authorizedCount}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-extrabold text-amber-800 font-mono-num">
              👁️ {viewOnlyCount}
            </span>
            <span className="px-3 py-1.5 rounded-xl bg-red-50 border border-red-200 text-xs font-extrabold text-red-800 font-mono-num">
              🚫 {blockedTotalCount}
            </span>
            <button
              type="button"
              disabled={savingBlockedCountries}
              onClick={() => void persistAllCountryStatuses(countryStatuses)}
              className="px-4 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-extrabold hover:bg-[#0A2A5E] disabled:opacity-60"
            >
              {savingBlockedCountries
                ? tx(lang, 'Enregistrement...', 'Ezali kobomba...', 'Saving...')
                : tx(lang, 'ENREGISTRER TOUT', 'BOMBA NYONSO', 'SAVE ALL')}
            </button>
          </div>
        </div>

        <div className="flex flex-col lg:flex-row gap-2.5 lg:items-center">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={countrySearchQuery}
              onChange={(e) => setCountrySearchQuery(e.target.value)}
              placeholder={tx(lang, 'Rechercher un pays ou indicatif (+243, Cameroun, France, +1...)...', 'Luka ekolo to nimero (+243, France...)...', 'Search country or dialing code (+243, France, +1...)...')}
              className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { id: 'ALL', label: `Tous (${WORLD_COUNTRIES.length})` },
                { id: 'AUTHORIZED', label: `✅ Autorisés (${authorizedCount})` },
                { id: 'VIEW_ONLY', label: `👁️ Voir Seulement (${viewOnlyCount})` },
                { id: 'BLOCKED_TOTAL', label: `🚫 Bloqués Total (${blockedTotalCount})` },
              ] as const
            ).map((flt) => (
              <button
                key={flt.id}
                type="button"
                onClick={() => setCountryFilterStatus(flt.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-extrabold border transition-colors ${
                  countryFilterStatus === flt.id
                    ? 'bg-[#071A3E] text-[#FFC107] border-[#071A3E]'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {flt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 max-h-[580px] overflow-y-auto pr-1">
          {filteredCountries.length === 0 ? (
            <p className="col-span-full text-center text-sm text-slate-500 py-8">
              {tx(lang, 'Aucun pays trouvé.', 'Ekolo moko te emonani.', 'No country found.')}
            </p>
          ) : (
            filteredCountries.map((country) => {
              const status: CountryRestrictionStatus = countryStatuses[country.code.toUpperCase()] || 'AUTHORIZED';
              const isBusy = updatingCountryCode === country.code.toUpperCase() || savingBlockedCountries;
              return (
                <div
                  key={country.code}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3.5 rounded-xl border transition-colors ${
                    status === 'BLOCKED_TOTAL'
                      ? 'bg-red-50 border-red-300'
                      : status === 'VIEW_ONLY'
                        ? 'bg-amber-50 border-amber-300'
                        : 'bg-slate-50/70 border-slate-200 hover:border-[#00C2A8]'
                  }`}
                >
                  <div className="min-w-0 flex items-center gap-2.5">
                    <span className="text-xl shrink-0" aria-hidden="true">{country.flag}</span>
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-[#071A3E] truncate">
                        {country.name}
                      </p>
                      <p className="text-[11px] font-mono-num text-slate-500">
                        {country.dialCode} · {country.code}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void setSingleCountryStatus(country.code, 'AUTHORIZED')}
                      className={`px-2.5 py-1.5 rounded-lg text-[10px] sm:text-[11px] font-black transition-all border disabled:opacity-60 whitespace-nowrap ${
                        status === 'AUTHORIZED'
                          ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400 hover:text-emerald-700'
                      }`}
                    >
                      ✅ AUTORISÉ
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void setSingleCountryStatus(country.code, 'VIEW_ONLY')}
                      className={`px-2.5 py-1.5 rounded-lg text-[10px] sm:text-[11px] font-black transition-all border disabled:opacity-60 whitespace-nowrap ${
                        status === 'VIEW_ONLY'
                          ? 'bg-amber-500 text-[#071A3E] border-amber-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-amber-400 hover:text-amber-700'
                      }`}
                    >
                      👁️ VOIR SEULEMENT
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void setSingleCountryStatus(country.code, 'BLOCKED_TOTAL')}
                      className={`px-2.5 py-1.5 rounded-lg text-[10px] sm:text-[11px] font-black transition-all border disabled:opacity-60 whitespace-nowrap ${
                        status === 'BLOCKED_TOTAL'
                          ? 'bg-red-600 text-white border-red-700 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-red-400 hover:text-red-700'
                      }`}
                    >
                      🚫 BLOQUÉ TOTAL
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
