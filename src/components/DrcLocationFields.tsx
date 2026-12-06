import React, { useState } from 'react';
import { DRC_PROVINCE_CITIES, DRC_PROVINCES } from '../data/kinshasaData.ts';
import { useLanguage, tx } from '../lib/i18n.tsx';

interface DrcLocationFieldsProps {
  province: string;
  commune: string;
  onChangeProvince: (province: string) => void;
  onChangeCommune: (commune: string) => void;
  provinceLabel?: string;
  communeLabel?: string;
  compact?: boolean;
  includeAllOption?: boolean;
  onProvinceOrCitySelected?: () => void;
}

export const DrcLocationFields: React.FC<DrcLocationFieldsProps> = ({
  province,
  commune,
  onChangeProvince,
  onChangeCommune,
  provinceLabel,
  communeLabel,
  compact = false,
  includeAllOption = false,
}) => {
  const { lang } = useLanguage();
  const cities = DRC_PROVINCE_CITIES[province] || DRC_PROVINCE_CITIES.Kinshasa;
  const isCustomInitial =
    Boolean(commune) && commune !== 'all' && !cities.includes(commune);
  const [customMode, setCustomMode] = useState(isCustomInitial);

  const handleProvinceChange = (nextProvince: string) => {
    onChangeProvince(nextProvince);
    setCustomMode(false);
    if (nextProvince === 'all') {
      onChangeCommune('all');
      return;
    }
    const nextCities = DRC_PROVINCE_CITIES[nextProvince] || [];
    if (includeAllOption) {
      onChangeCommune('all');
    } else if (nextCities.length > 0) {
      onChangeCommune(nextCities[0]);
    } else {
      onChangeCommune('');
    }
  };

  const inputClass = compact
    ? 'w-full h-10 rounded-xl border border-slate-300 px-3 text-xs bg-white focus:border-[#00C2A8] focus:outline-none'
    : 'w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:border-[#00C2A8] focus:outline-none';

  const labelClass = compact
    ? 'block text-[11px] font-semibold text-slate-600 mb-1'
    : 'block text-xs font-semibold text-slate-700 mb-1';

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      <div>
        <label className={labelClass}>
          {provinceLabel || tx(lang, 'Province (RDC) *', 'Province (RDC) *', 'Province (DRC) *', 'Mkoa (DRC) *')}
        </label>
        <select
          value={province}
          onChange={(e) => handleProvinceChange(e.target.value)}
          className={inputClass}
        >
          {includeAllOption && (
            <option value="all">
              {tx(lang, 'Toutes les 26 Provinces (RDC)', 'Ba Provinces 26 nyonso (RDC)', 'All 26 Provinces (DRC)', 'Mikoa yote 26 (DRC)')}
            </option>
          )}
          {DRC_PROVINCES.map((prov) => (
            <option key={prov} value={prov}>
              {prov}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className={labelClass}>
          {communeLabel || tx(lang, 'Ville / Commune *', 'Engumba / Commune *', 'City / Commune *', 'Jiji / Wilaya *')}
        </label>
        {customMode ? (
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              required
              value={commune === 'all' ? '' : commune}
              onChange={(e) => onChangeCommune(e.target.value)}
              placeholder={tx(lang, 'Entrez votre ville ou commune', 'Koma engumba to commune na yo', 'Enter your city or commune', 'Weka jiji au wilaya yako')}
              className={inputClass}
            />
            <button
              type="button"
              onClick={() => {
                setCustomMode(false);
                onChangeCommune(includeAllOption ? 'all' : cities[0] || '');
              }}
              className="px-2.5 py-2 rounded-xl border border-slate-300 text-[11px] font-bold text-[#0A2A5E] bg-slate-50 shrink-0"
            >
              {tx(lang, 'Liste', 'Liste', 'List', 'Orodha')}
            </button>
          </div>
        ) : (
          <select
            value={cities.includes(commune) || (includeAllOption && commune === 'all') ? commune : includeAllOption ? 'all' : cities[0] || ''}
            onChange={(e) => {
              if (e.target.value === '__CUSTOM__') {
                setCustomMode(true);
                onChangeCommune('');
              } else {
                onChangeCommune(e.target.value);
              }
            }}
            className={inputClass}
          >
            {includeAllOption && (
              <option value="all">
                {tx(lang, 'Toutes villes / communes', 'Bingumba / ba communes nyonso', 'All cities / communes', 'Miji / wilaya zote')}
              </option>
            )}
            {(province === 'all' ? [] : cities).map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
            {!includeAllOption && (
              <option value="__CUSTOM__">
                {tx(lang, 'Autre ville / commune...', 'Engumba / commune mosusu...', 'Other city / commune...', 'Jiji / wilaya nyingine...')}
              </option>
            )}
          </select>
        )}
      </div>
    </div>
  );
};
