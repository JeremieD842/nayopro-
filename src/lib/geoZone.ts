// Geo-targeting and secret 5-zone filtering for NAYO.PRO Panneau Publicitaire.
// Secret rule: Visitors NEVER see badges or labels such as "INTERNATIONAL", "CONTINENTAL", "NATIONAL", "PROVINCIAL", "VILLE", continent, country, or province.
// In case of any missing info, never crash: default cleanly to RDC / Kinshasa.

import type { BillboardAd, SecretAdZone5, UserAccount, VisitorGeoZone } from '../types.ts';
import type { GeoPoint } from './geo.ts';
import { DRC_PROVINCES, DRC_PROVINCE_CITIES } from '../data/kinshasaData.ts';

export type ContinentName = 'Afrique' | 'Europe' | 'Amérique' | 'Asie' | 'Océanie';

export const BILLBOARD_CONTINENT_OPTIONS: ContinentName[] = [
  'Afrique',
  'Europe',
  'Amérique',
  'Asie',
  'Océanie',
];

export const BILLBOARD_COUNTRY_OPTIONS: string[] = [
  'RDC',
  'Congo Brazzaville',
  'Cameroun',
  'Angola',
  'Gabon',
  "Côte d'Ivoire",
  'Sénégal',
  'Afrique du Sud',
  'Maroc',
  'Nigeria',
  'France',
  'Belgique',
  'Suisse',
  'Royaume-Uni',
  'Allemagne',
  'Turquie',
  'Canada',
  'États-Unis',
  'Brésil',
  'Chine',
  'Émirats arabes unis',
  'Inde',
  'Japon',
  'Australie',
];

export const COUNTRY_TO_CONTINENT: Record<string, ContinentName> = {
  rdc: 'Afrique',
  cd: 'Afrique',
  'congo': 'Afrique',
  'congo brazzaville': 'Afrique',
  'république du congo': 'Afrique',
  'république démocratique du congo': 'Afrique',
  cameroun: 'Afrique',
  cm: 'Afrique',
  angola: 'Afrique',
  ao: 'Afrique',
  gabon: 'Afrique',
  ga: 'Afrique',
  "côte d'ivoire": 'Afrique',
  ci: 'Afrique',
  sénégal: 'Afrique',
  sn: 'Afrique',
  'afrique du sud': 'Afrique',
  za: 'Afrique',
  maroc: 'Afrique',
  ma: 'Afrique',
  nigeria: 'Afrique',
  ng: 'Afrique',
  france: 'Europe',
  fr: 'Europe',
  belgique: 'Europe',
  be: 'Europe',
  suisse: 'Europe',
  ch: 'Europe',
  'royaume-uni': 'Europe',
  gb: 'Europe',
  uk: 'Europe',
  allemagne: 'Europe',
  de: 'Europe',
  turquie: 'Asie',
  turkey: 'Asie',
  tr: 'Asie',
  canada: 'Amérique',
  ca: 'Amérique',
  'états-unis': 'Amérique',
  usa: 'Amérique',
  us: 'Amérique',
  brésil: 'Amérique',
  br: 'Amérique',
  chine: 'Asie',
  cn: 'Asie',
  'émirats arabes unis': 'Asie',
  ae: 'Asie',
  inde: 'Asie',
  in: 'Asie',
  japon: 'Asie',
  jp: 'Asie',
  australie: 'Océanie',
  au: 'Océanie',
};

export const COUNTRY_PROVINCES_MAP: Record<string, string[]> = {
  RDC: [...DRC_PROVINCES],
  'Congo Brazzaville': ['Brazzaville', 'Pointe-Noire', 'Dolisie', 'Nkayi', 'Owando'],
  Cameroun: ['Littoral', 'Centre', 'Ouest', 'Nord', 'Sud'],
  "Côte d'Ivoire": ['Abidjan', 'Yamoussoukro', 'Bouaké', 'San-Pédro'],
  France: ['Île-de-France', 'Auvergne-Rhône-Alpes', 'Provence-Alpes-Côte d’Azur', 'Nouvelle-Aquitaine', 'Occitanie', 'Hauts-de-France'],
  Belgique: ['Bruxelles-Capitale', 'Wallonie', 'Flandre'],
  Turquie: ['Istanbul', 'Ankara', 'Izmir', 'Bursa', 'Antalya'],
  Canada: ['Québec', 'Ontario', 'Colombie-Britannique', 'Alberta'],
  'États-Unis': ['New York', 'California', 'Texas', 'Florida', 'Illinois'],
  Chine: ['Guangdong', 'Zhejiang', 'Shanghai', 'Beijing', 'Jiangsu'],
};

export const PROVINCE_CITIES_MAP: Record<string, string[]> = {
  ...DRC_PROVINCE_CITIES,
  Brazzaville: ['Brazzaville', 'Poto-Poto', 'Bacongo', 'Moungali', 'Talangaï'],
  'Pointe-Noire': ['Pointe-Noire', 'Loandjili', 'Lumumba'],
  Littoral: ['Douala', 'Bonabéri', 'Nkongsamba'],
  Centre: ['Yaoundé', 'Mbalmayo'],
  Abidjan: ['Cocody', 'Plateau', 'Yopougon', 'Marcory', 'Treichville'],
  'Île-de-France': ['Paris', 'Boulogne-Billancourt', 'Saint-Denis', 'Créteil', 'Nanterre'],
  'Auvergne-Rhône-Alpes': ['Lyon', 'Grenoble', 'Saint-Étienne'],
  'Bruxelles-Capitale': ['Bruxelles', 'Ixelles', 'Schaerbeek', 'Anderlecht'],
  Wallonie: ['Liège', 'Charleroi', 'Namur'],
  Istanbul: ['Istanbul', 'Fatih', 'Kadıköy', 'Beşiktaş', 'Merter'],
  Québec: ['Montréal', 'Québec', 'Laval'],
  Ontario: ['Toronto', 'Ottawa', 'Mississauga'],
  Guangdong: ['Guangzhou', 'Shenzhen', 'Foshan', 'Dongguan'],
  Zhejiang: ['Yiwu', 'Hangzhou', 'Ningbo'],
};

export function inferContinentFromCountry(country?: string): ContinentName {
  const key = (country || '').trim().toLowerCase();
  if (!key) return 'Afrique';
  if (COUNTRY_TO_CONTINENT[key]) return COUNTRY_TO_CONTINENT[key];
  for (const [k, c] of Object.entries(COUNTRY_TO_CONTINENT)) {
    if (key.includes(k) || k.includes(key)) return c;
  }
  return 'Afrique';
}

export function getProvincesForCountry(country?: string): string[] {
  const c = (country || 'RDC').trim();
  return COUNTRY_PROVINCES_MAP[c] || [c];
}

export function getCitiesForProvince(province?: string): string[] {
  const p = (province || 'Kinshasa').trim();
  return PROVINCE_CITIES_MAP[p] || [p];
}

export function normalizeSecretAdZone(raw?: string): SecretAdZone5 {
  const v = String(raw || '').toUpperCase().trim();
  if (v === 'CONTINENTAL') return 'CONTINENTAL';
  if (v === 'NATIONAL' || v === 'PAYS') return 'NATIONAL';
  if (v === 'PROVINCIAL' || v === 'PROVINCE') return 'PROVINCIAL';
  if (v === 'VILLE') return 'VILLE';
  return 'INTERNATIONAL';
}

export const BILLBOARD_PROVINCE_OPTIONS: string[] = [...DRC_PROVINCES];

export const BILLBOARD_TOP_CITY_OPTIONS: string[] = [
  'Kinshasa',
  'Gombe',
  'Lingwala',
  'Ngaliema',
  'Kalamu',
  'Bandalungwa',
  'Lemba',
  'Limete',
  'Lubumbashi',
  'Goma',
  'Kisangani',
  'Bukavu',
  'Mbuji-Mayi',
  'Kananga',
  'Kolwezi',
  'Likasi',
  'Matadi',
  'Bunia',
  'Boma',
  'Bandundu',
  'Kikwit',
  'Mbandaka',
  'Tshikapa',
  'Kindu',
  'Uvira',
  'Moanda',
  'Kalemie',
  'Isiro',
  'Brazzaville',
  'Pointe-Noire',
  'Dolisie',
  'Paris',
  'Lyon',
  'Bruxelles',
  'Liège',
  'Istanbul',
  'Douala',
  'Abidjan',
  'Montréal',
  'Toronto',
  'Guangzhou',
  'Yiwu',
];

function normToken(v?: string): string {
  return String(v || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function tokenMatch(a?: string, b?: string): boolean {
  const na = normToken(a);
  const nb = normToken(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 4 && nb.length >= 4) {
    return na.includes(nb) || nb.includes(na);
  }
  return false;
}

export function resolveProvinceAndCountryFromCity(
  cityOrProvince?: string,
  provinceHint?: string,
  countryHint?: string
): { province: string; pays: string; ville: string; continent: ContinentName } {
  const input = (cityOrProvince || '').trim();
  const prov = (provinceHint || '').trim();
  const country = (countryHint || 'RDC').trim();

  if (!input && !prov) {
    return {
      province: 'Kinshasa',
      pays: country || 'RDC',
      ville: 'Kinshasa',
      continent: inferContinentFromCountry(country || 'RDC'),
    };
  }

  const parts = input.split(' - ').map((s) => s.trim()).filter(Boolean);
  const baseToken = parts[0] || input;
  const subToken = parts[1] || '';

  const inferCountry = (resolvedProvince: string) => {
    if (resolvedProvince === 'Congo-Brazzaville' || resolvedProvince === 'Brazzaville') return 'Congo Brazzaville';
    if (resolvedProvince === 'Île-de-France' || resolvedProvince === 'Auvergne-Rhône-Alpes') return 'France';
    if (resolvedProvince === 'Bruxelles-Capitale' || resolvedProvince === 'Wallonie') return 'Belgique';
    if (resolvedProvince === 'Istanbul') return 'Turquie';
    if (resolvedProvince === 'International') return 'International';
    return country || 'RDC';
  };

  const matchingProvince = Object.keys(PROVINCE_CITIES_MAP).find(
    (p) => normToken(p) === normToken(input) || normToken(p) === normToken(baseToken)
  );
  if (matchingProvince) {
    const resolvedCountry = inferCountry(matchingProvince);
    const defaultCity =
      subToken && normToken(subToken) !== 'rdc'
        ? subToken
        : PROVINCE_CITIES_MAP[matchingProvince]?.[0] || matchingProvince;
    return {
      province: matchingProvince,
      pays: resolvedCountry,
      ville: defaultCity,
      continent: inferContinentFromCountry(resolvedCountry),
    };
  }

  for (const [pName, cities] of Object.entries(PROVINCE_CITIES_MAP)) {
    const exactMatch = cities.find(
      (c) => normToken(c) === normToken(input) || normToken(c) === normToken(baseToken)
    );
    if (exactMatch) {
      const resolvedCountry = inferCountry(pName);
      return {
        province: pName,
        pays: resolvedCountry,
        ville: exactMatch,
        continent: inferContinentFromCountry(resolvedCountry),
      };
    }
  }

  const resolvedCountry = inferCountry(prov || input || 'Kinshasa');
  return {
    province: prov || input || 'Kinshasa',
    pays: resolvedCountry,
    ville: input || prov || 'Kinshasa',
    continent: inferContinentFromCountry(resolvedCountry),
  };
}

export function formatViewsCountFr(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return '0';
  if (count < 1000) return `${Math.round(count)}`;
  if (count < 1_000_000) {
    const formatted = (count / 1000).toFixed(count % 1000 === 0 ? 0 : 1);
    return `${formatted}k`;
  }
  return `${(count / 1_000_000).toFixed(1)}M`;
}

export function shouldShowBillboardAdForZone(
  ad: BillboardAd,
  visitorZone?: VisitorGeoZone & { continent?: string }
): boolean {
  const zone = normalizeSecretAdZone(ad.zone_secrete);

  // 1. INTERNATIONAL = Monde entier (5 continents)
  if (zone === 'INTERNATIONAL') {
    return true;
  }

  // Fallback safe: if no visitor zone is provided, default to RDC / Kinshasa / Afrique
  const visitorPays = (visitorZone?.pays || 'RDC').trim();
  const visitorContinent =
    visitorZone?.continent || inferContinentFromCountry(visitorPays || 'RDC');
  const visitorProvince = (visitorZone?.province || '').trim();
  const visitorVille = (visitorZone?.ville || '').trim();

  // 2. CONTINENTAL = 1 continent seulement (Afrique / Europe / Amérique / Asie / Océanie)
  if (zone === 'CONTINENTAL') {
    const targetContinent = (
      ad.continent_secret || inferContinentFromCountry(ad.pays_secret || 'RDC')
    ).trim();
    return tokenMatch(visitorContinent, targetContinent);
  }

  // 3. NATIONAL = 1 pays seulement
  if (zone === 'NATIONAL') {
    const targetPays = (ad.pays_secret || 'RDC').trim();
    return tokenMatch(visitorPays, targetPays);
  }

  // 4. PROVINCIAL = 1 province d'un pays (ou TOUTES LES PROVINCES => comme NATIONAL)
  if (zone === 'PROVINCIAL') {
    const targetPays = (ad.pays_secret || 'RDC').trim();
    if (!tokenMatch(visitorPays, targetPays)) return false;
    if (ad.allProvinces || !ad.province_secrete || normToken(ad.province_secrete) === 'toutes') {
      return true;
    }
    const targetProvince = (ad.province_secrete || ad.targetProvince || '').trim();
    if (!visitorProvince) return false;
    return tokenMatch(visitorProvince, targetProvince) || tokenMatch(visitorVille, targetProvince);
  }

  // 5. VILLE = 1 ville/commune précise (ex: RDC > Kinshasa > Gombe)
  if (zone === 'VILLE') {
    const targetPays = (ad.pays_secret || 'RDC').trim();
    if (targetPays && !tokenMatch(visitorPays, targetPays)) return false;
    const targetProvince = (ad.province_secrete || ad.targetProvince || '').trim();
    if (targetProvince && visitorProvince && !tokenMatch(visitorProvince, targetProvince) && !tokenMatch(visitorVille, targetProvince)) {
      return false;
    }
    const targetVille = (ad.ville_secrete || ad.targetCommune || '').trim();
    if (!targetVille) return true;
    if (!visitorVille && !visitorProvince) return false;
    return tokenMatch(visitorVille, targetVille) || tokenMatch(visitorProvince, targetVille);
  }

  return true;
}

export interface DetectVisitorZoneSilentOptions {
  currentUser?: UserAccount | null;
  gpsCoords?: GeoPoint | null;
  ipGeo?: { province?: string; ville?: string; pays?: string; continent?: string } | null;
  referenceProvince?: string;
  referenceCommune?: string;
}

export function detectVisitorZoneSilent(
  options: DetectVisitorZoneSilentOptions = {}
): VisitorGeoZone & { continent?: ContinentName } {
  try {
    // 1) Province / Ville / Pays déclarés à l'inscription
    if (options.currentUser) {
      const u = options.currentUser;
      const pays = u.country || 'RDC';
      const prov = u.currentProvince || u.province;
      const com = u.currentCommune || u.commune;
      if (prov || com || u.country) {
        const resolved = resolveProvinceAndCountryFromCity(com || prov || '', prov, pays);
        return {
          province: prov || resolved.province || 'Kinshasa',
          ville: com || resolved.ville || 'Kinshasa',
          pays: pays || resolved.pays || 'RDC',
          continent: inferContinentFromCountry(pays || resolved.pays || 'RDC'),
          zone: 'PROVINCE',
          source: 'account',
        };
      }
    }

    // 2) Référence locale / GPS accepté (si caché en localStorage ou fourni)
    if (options.referenceProvince || options.referenceCommune) {
      const resolved = resolveProvinceAndCountryFromCity(
        options.referenceCommune || options.referenceProvince || '',
        options.referenceProvince
      );
      return {
        province: options.referenceProvince || resolved.province,
        ville: options.referenceCommune || resolved.ville,
        pays: resolved.pays || 'RDC',
        continent: resolved.continent,
        zone: 'PROVINCE',
        source: 'manual',
      };
    }

    // 3) Pays / Ville de connexion IP
    if (options.ipGeo && (options.ipGeo.province || options.ipGeo.ville || options.ipGeo.pays)) {
      const pays = options.ipGeo.pays || 'RDC';
      return {
        province: options.ipGeo.province || 'Kinshasa',
        ville: options.ipGeo.ville || options.ipGeo.province || 'Kinshasa',
        pays,
        continent: (options.ipGeo.continent as ContinentName) || inferContinentFromCountry(pays),
        zone: options.ipGeo.province ? 'PROVINCE' : 'PAYS',
        source: 'ip',
      };
    }

    // 4) Cache navigateur
    if (typeof localStorage !== 'undefined') {
      const cached = localStorage.getItem('nayo_user_geo');
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (parsed && typeof parsed === 'object') {
            const pays = parsed.pays || 'RDC';
            return {
              province: parsed.province || 'Kinshasa',
              ville: parsed.ville || parsed.commune || 'Kinshasa',
              pays,
              continent: (parsed.continent as ContinentName) || inferContinentFromCountry(pays),
              zone: 'PROVINCE',
              source: 'cached',
            };
          }
        } catch {
          // ignore
        }
      }
    }

    // 5) Défaut : RDC / Kinshasa / Afrique
    return {
      province: 'Kinshasa',
      ville: 'Gombe',
      pays: 'RDC',
      continent: 'Afrique',
      zone: 'PROVINCE',
      source: 'default',
    };
  } catch {
    return {
      province: 'Kinshasa',
      ville: 'Gombe',
      pays: 'RDC',
      continent: 'Afrique',
      zone: 'PROVINCE',
      source: 'fallback',
    };
  }
}
