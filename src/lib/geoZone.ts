// Geo-targeting and secret zone filtering for NAYOPRO Panneau Publicitaire.
// Secret rule: Visitors NEVER see badges or labels such as "Par Province", "Par Pays", "International".
// In case of any missing info, never block or crash: default to showing ads cleanly.

import type { BillboardAd, UserAccount, VisitorGeoZone } from '../types.ts';
import type { GeoPoint } from './geo.ts';
import { DRC_PROVINCES, DRC_PROVINCE_CITIES } from '../data/kinshasaData.ts';

export const BILLBOARD_COUNTRY_OPTIONS: string[] = [
  'RDC',
  'Congo Brazzaville',
  'Cameroun',
  'Angola',
  'Gabon',
  'Côte d\'Ivoire',
  'Sénégal',
  'Belgique',
  'France',
  'Canada',
  'États-Unis',
  'Afrique du Sud',
];

export const BILLBOARD_PROVINCE_OPTIONS: string[] = [...DRC_PROVINCES];

export const BILLBOARD_TOP_CITY_OPTIONS: string[] = [
  'Kinshasa',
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
  'Gemena',
  'Zongo',
  'Beni',
  'Butembo',
  'Brazzaville',
  'Pointe-Noire',
  'Dolisie',
  'Paris (France)',
  'Bruxelles (Belgique)',
];

export function resolveProvinceAndCountryFromCity(
  cityOrProvince?: string,
  provinceHint?: string,
  countryHint?: string
): { province: string; pays: string; ville: string } {
  const input = (cityOrProvince || '').trim();
  const prov = (provinceHint || '').trim();
  const country = (countryHint || 'RDC').trim();

  if (!input && !prov) {
    return { province: 'Kinshasa', pays: country || 'RDC', ville: 'Kinshasa' };
  }

  // Handle combined labels like "Lubumbashi - Ruashi", "Kinshasa - Bandal", "Brazzaville - Poto-Poto"
  const parts = input.split(' - ').map((s) => s.trim()).filter(Boolean);
  const baseToken = parts[0] || input;
  const subToken = parts[1] || '';

  const inferCountry = (resolvedProvince: string) => {
    if (resolvedProvince === 'Congo-Brazzaville') return 'Congo Brazzaville';
    if (resolvedProvince === 'International') return 'International';
    return country || 'RDC';
  };

  // Check if input or baseToken is a known province/region
  const matchingProvince = DRC_PROVINCES.find(
    (p) =>
      p.toLowerCase() === input.toLowerCase() ||
      p.toLowerCase() === baseToken.toLowerCase() ||
      p.toLowerCase().replace(/[^a-z]/g, '') === input.toLowerCase().replace(/[^a-z]/g, '')
  );
  if (matchingProvince) {
    const defaultCity =
      subToken && subToken.toLowerCase() !== 'rdc'
        ? subToken
        : DRC_PROVINCE_CITIES[matchingProvince]?.[0] || matchingProvince;
    return {
      province: matchingProvince,
      pays: inferCountry(matchingProvince),
      ville: defaultCity,
    };
  }

  // Check if input or baseToken is a known city/commune under any region
  for (const [pName, cities] of Object.entries(DRC_PROVINCE_CITIES)) {
    const exactMatch = cities.find(
      (c) => c.toLowerCase() === input.toLowerCase() || c.toLowerCase() === baseToken.toLowerCase()
    );
    if (exactMatch) {
      return {
        province: pName,
        pays: inferCountry(pName),
        ville: cities.includes(input) ? input : exactMatch,
      };
    }
  }

  return {
    province: prov || input || 'Kinshasa',
    pays: inferCountry(prov || input || 'Kinshasa'),
    ville: input || prov || 'Kinshasa',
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
  visitorZone?: VisitorGeoZone
): boolean {
  // If ad has no secret zone or is INTERNATIONAL, show everywhere to all visitors
  if (!ad.zone_secrete || ad.zone_secrete === 'INTERNATIONAL') {
    return true;
  }

  // If no visitor zone info is known, NEVER hide the ad (user rule: le panneau ne doit JAMAIS être bloqué par la géo)
  if (!visitorZone) {
    return true;
  }

  const visitorProvince = (visitorZone.province || '').toLowerCase().trim();
  const visitorPays = (visitorZone.pays || '').toLowerCase().trim();
  const visitorVille = (visitorZone.ville || '').toLowerCase().trim();

  if (ad.zone_secrete === 'PROVINCE') {
    const targetProvince = (ad.province_secrete || ad.targetProvince || '').toLowerCase().trim();
    const targetVille = (ad.ville_secrete || ad.targetCommune || '').toLowerCase().trim();
    if (!targetProvince && !targetVille) return true;
    if (targetProvince && visitorProvince && (visitorProvince.includes(targetProvince) || targetProvince.includes(visitorProvince))) {
      return true;
    }
    if (targetVille && visitorVille && (visitorVille.includes(targetVille) || targetVille.includes(visitorVille))) {
      return true;
    }
    // If visitor province is not known, default to showing
    if (!visitorProvince && !visitorVille) return true;
    return false;
  }

  if (ad.zone_secrete === 'PAYS') {
    const targetPays = (ad.pays_secret || '').toLowerCase().trim();
    if (!targetPays) return true;
    if (visitorPays && (visitorPays.includes(targetPays) || targetPays.includes(visitorPays))) {
      return true;
    }
    // Default to RDC
    if (!visitorPays || visitorPays === 'rdc' || targetPays === 'rdc') return true;
    return false;
  }

  return true;
}

export interface DetectVisitorZoneSilentOptions {
  currentUser?: UserAccount | null;
  gpsCoords?: GeoPoint | null;
  ipGeo?: { province?: string; ville?: string; pays?: string } | null;
  referenceProvince?: string;
  referenceCommune?: string;
}

export function detectVisitorZoneSilent(options: DetectVisitorZoneSilentOptions = {}): VisitorGeoZone {
  try {
    // 1) Priority: User account if logged in
    if (options.currentUser) {
      const u = options.currentUser;
      const prov = u.currentProvince || u.province;
      const com = u.currentCommune || u.commune;
      if (prov || com) {
        return {
          province: prov || 'Kinshasa',
          ville: com || 'Kinshasa',
          pays: 'RDC',
          zone: 'PROVINCE',
          source: 'account',
        };
      }
    }

    // 2) Priority: Reference province / commune if manually chosen
    if (options.referenceProvince || options.referenceCommune) {
      return {
        province: options.referenceProvince || 'Kinshasa',
        ville: options.referenceCommune || options.referenceProvince || 'Kinshasa',
        pays: 'RDC',
        zone: 'PROVINCE',
        source: 'manual',
      };
    }

    // 3) Priority: IP geo hint if provided
    if (options.ipGeo && (options.ipGeo.province || options.ipGeo.ville || options.ipGeo.pays)) {
      return {
        province: options.ipGeo.province || 'Kinshasa',
        ville: options.ipGeo.ville || 'Kinshasa',
        pays: options.ipGeo.pays || 'RDC',
        zone: options.ipGeo.province ? 'PROVINCE' : 'PAYS',
        source: 'ip',
      };
    }

    // 4) Check localStorage cached geo
    if (typeof localStorage !== 'undefined') {
      const cached = localStorage.getItem('nayo_user_geo');
      if (cached) {
        try {
          const parsed = JSON.parse(cached);
          if (parsed && typeof parsed === 'object') {
            return {
              province: parsed.province || 'Kinshasa',
              ville: parsed.ville || parsed.commune || 'Kinshasa',
              pays: parsed.pays || 'RDC',
              zone: 'PROVINCE',
              source: 'cached',
            };
          }
        } catch {
          // ignore JSON parse error
        }
      }
    }

    // 5) Default fallback: Kinshasa, RDC (never crash, never block)
    return {
      province: 'Kinshasa',
      ville: 'Gombe',
      pays: 'RDC',
      zone: 'PROVINCE',
      source: 'default',
    };
  } catch {
    return {
      province: 'Kinshasa',
      ville: 'Gombe',
      pays: 'RDC',
      zone: 'PROVINCE',
      source: 'fallback',
    };
  }
}
