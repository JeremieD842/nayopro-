import type { ExpertProfile } from '../types.ts';

export interface GeoPoint {
  lat: number;
  lng: number;
}

export interface RouteResult {
  coordinates: [number, number][];
  distanceKm: number;
  durationMinutes: number;
  walkingMinutes: number;
  isRoadRoute: boolean;
}

export const KINSHASA_CENTER: GeoPoint = { lat: -4.325, lng: 15.3222 };
export const DRC_CENTER: GeoPoint = { lat: -2.8, lng: 23.6 };

export const KINSHASA_COMMUNE_COORDS: Record<string, GeoPoint> = {
  Gombe: { lat: -4.3088, lng: 15.3089 },
  Bandal: { lat: -4.3422, lng: 15.2764 },
  Lemba: { lat: -4.4036, lng: 15.3189 },
  Ngaliema: { lat: -4.3711, lng: 15.2494 },
  Kintambo: { lat: -4.3264, lng: 15.2669 },
  'Mont Ngafula': { lat: -4.4472, lng: 15.2614 },
  Limete: { lat: -4.3558, lng: 15.3356 },
  'Kasa-Vubu': { lat: -4.3375, lng: 15.3008 },
  Lingwala: { lat: -4.3219, lng: 15.2981 },
  Barumbu: { lat: -4.3164, lng: 15.3311 },
  Matete: { lat: -4.3917, lng: 15.3469 },
  'Ngiri-Ngiri': { lat: -4.3528, lng: 15.2964 },
  Masina: { lat: -4.3836, lng: 15.3914 },
  Ndjili: { lat: -4.3992, lng: 15.3742 },
  Kalamu: { lat: -4.3492, lng: 15.3167 },
  Matonge: { lat: -4.348, lng: 15.3165 },
  Kimbanseke: { lat: -4.432, lng: 15.401 },
  Kisenso: { lat: -4.421, lng: 15.343 },
  Kinshasa: { lat: -4.325, lng: 15.311 },
  Bumbu: { lat: -4.375, lng: 15.286 },
  Makala: { lat: -4.386, lng: 15.284 },
  Maluku: { lat: -4.063, lng: 15.55 },
  Ngaba: { lat: -4.382, lng: 15.317 },
  Nsele: { lat: -4.374, lng: 15.442 },
  Selembao: { lat: -4.378, lng: 15.268 },
};

export const KINSHASA_NEIGHBORS: Record<string, string[]> = {
  Gombe: ['Lingwala', 'Barumbu', 'Kinshasa', 'Kintambo', 'Ngaliema', 'Kasa-Vubu'],
  Lingwala: ['Gombe', 'Kinshasa', 'Barumbu', 'Kasa-Vubu', 'Kintambo', 'Bandal'],
  Kinshasa: ['Gombe', 'Barumbu', 'Lingwala', 'Kasa-Vubu', 'Kalamu'],
  Barumbu: ['Gombe', 'Kinshasa', 'Lingwala', 'Limete', 'Kasa-Vubu'],
  Kintambo: ['Gombe', 'Ngaliema', 'Bandal', 'Lingwala'],
  Ngaliema: ['Kintambo', 'Bandal', 'Selembao', 'Mont Ngafula', 'Gombe'],
  Bandal: ['Kintambo', 'Ngaliema', 'Lingwala', 'Kasa-Vubu', 'Ngiri-Ngiri', 'Bumbu'],
  'Kasa-Vubu': ['Lingwala', 'Kinshasa', 'Bandal', 'Kalamu', 'Ngiri-Ngiri', 'Limete'],
  Kalamu: ['Kasa-Vubu', 'Limete', 'Ngiri-Ngiri', 'Makala', 'Ngaba'],
  'Ngiri-Ngiri': ['Bandal', 'Kasa-Vubu', 'Kalamu', 'Bumbu', 'Makala', 'Ngaba'],
  Bumbu: ['Bandal', 'Ngiri-Ngiri', 'Selembao', 'Makala'],
  Selembao: ['Ngaliema', 'Bumbu', 'Makala', 'Mont Ngafula'],
  Makala: ['Ngiri-Ngiri', 'Kalamu', 'Ngaba', 'Bumbu', 'Selembao', 'Lemba'],
  Ngaba: ['Kalamu', 'Makala', 'Lemba', 'Limete', 'Matete'],
  Limete: ['Barumbu', 'Kasa-Vubu', 'Kalamu', 'Matete', 'Lemba', 'Masina'],
  Lemba: ['Limete', 'Ngaba', 'Makala', 'Matete', 'Kisenso', 'Mont Ngafula', 'Ndjili'],
  Matete: ['Limete', 'Lemba', 'Ngaba', 'Kisenso', 'Ndjili', 'Masina'],
  Kisenso: ['Matete', 'Lemba', 'Ndjili', 'Mont Ngafula'],
  'Mont Ngafula': ['Ngaliema', 'Selembao', 'Lemba', 'Kisenso'],
  Masina: ['Limete', 'Matete', 'Ndjili', 'Kimbanseke', 'Nsele'],
  Ndjili: ['Matete', 'Lemba', 'Kisenso', 'Masina', 'Kimbanseke'],
  Kimbanseke: ['Masina', 'Ndjili', 'Nsele'],
  Nsele: ['Masina', 'Kimbanseke', 'Maluku'],
  Maluku: ['Nsele'],
};

export function getNeighboringCommunes(commune: string, province?: string): string[] {
  const clean = typeof commune === 'string' ? commune.trim() : '';
  if (!clean) return [];
  if (KINSHASA_NEIGHBORS[clean]) return KINSHASA_NEIGHBORS[clean];
  // Pour les autres provinces, retourne les communes/villes proches par distance GPS si connues
  const base = getCommuneCoords(clean, province);
  const candidates = Object.entries(DRC_CITY_COORDS)
    .filter(([name]) => name.toLowerCase() !== clean.toLowerCase())
    .map(([name, pt]) => ({ name, km: haversineDistanceKm(base, pt) }))
    .filter((item) => item.km <= 180)
    .sort((a, b) => a.km - b.km)
    .slice(0, 5)
    .map((item) => item.name);
  return candidates;
}

export const DRC_PROVINCE_COORDS: Record<string, GeoPoint> = {
  Kinshasa: { lat: -4.325, lng: 15.3222 },
  'Kongo-Central': { lat: -5.8167, lng: 13.45 },
  Kwango: { lat: -4.8333, lng: 17.0333 },
  Kwilu: { lat: -5.041, lng: 18.8162 },
  'Mai-Ndombe': { lat: -1.95, lng: 18.2667 },
  'Kasaï': { lat: -6.4167, lng: 20.8 },
  'Kasaï-Central': { lat: -5.8962, lng: 22.4166 },
  'Kasaï-Oriental': { lat: -6.136, lng: 23.5898 },
  Lomami: { lat: -6.1379, lng: 24.4818 },
  Sankuru: { lat: -4.9667, lng: 23.4333 },
  Maniema: { lat: -2.9437, lng: 25.9224 },
  'Sud-Kivu': { lat: -2.5083, lng: 28.8608 },
  'Nord-Kivu': { lat: -1.6771, lng: 29.2285 },
  Ituri: { lat: 1.5644, lng: 30.2522 },
  'Haut-Uele': { lat: 2.7739, lng: 27.616 },
  'Bas-Uele': { lat: 2.7858, lng: 24.73 },
  Tshopo: { lat: 0.5153, lng: 25.191 },
  Tshuapa: { lat: -0.2816, lng: 20.8805 },
  'Équateur': { lat: 0.0487, lng: 18.2603 },
  Mongala: { lat: 2.15, lng: 21.5167 },
  'Nord-Ubangi': { lat: 4.279, lng: 21.0028 },
  'Sud-Ubangi': { lat: 3.2565, lng: 19.7723 },
  'Haut-Lomami': { lat: -8.7386, lng: 24.9906 },
  'Haut-Katanga': { lat: -11.6609, lng: 27.4794 },
  Lualaba: { lat: -10.7148, lng: 25.4667 },
  Tanganyika: { lat: -5.9475, lng: 29.1947 },
  'Congo-Brazzaville': { lat: -4.2634, lng: 15.2429 },
  International: { lat: 48.8566, lng: 2.3522 },
};

export const DRC_CITY_COORDS: Record<string, GeoPoint> = {
  ...KINSHASA_COMMUNE_COORDS,
  Matadi: { lat: -5.8167, lng: 13.45 },
  Boma: { lat: -5.85, lng: 13.05 },
  Moanda: { lat: -5.934, lng: 12.349 },
  'Mbanza-Ngungu': { lat: -5.2584, lng: 14.8584 },
  Kisantu: { lat: -5.134, lng: 15.095 },
  Inkisi: { lat: -5.133, lng: 15.066 },
  Kasangulu: { lat: -4.583, lng: 15.166 },
  Kenge: { lat: -4.8333, lng: 17.0333 },
  Bandundu: { lat: -3.3169, lng: 17.3806 },
  Kikwit: { lat: -5.041, lng: 18.8162 },
  Inongo: { lat: -1.95, lng: 18.2667 },
  Tshikapa: { lat: -6.4167, lng: 20.8 },
  Ilebo: { lat: -4.331, lng: 20.586 },
  Kananga: { lat: -5.8962, lng: 22.4166 },
  'Mbuji-Mayi': { lat: -6.136, lng: 23.5898 },
  Kabinda: { lat: -6.1379, lng: 24.4818 },
  'Mwene-Ditu': { lat: -7.0, lng: 23.45 },
  Lusambo: { lat: -4.9667, lng: 23.4333 },
  Lodja: { lat: -3.4833, lng: 23.4333 },
  Kindu: { lat: -2.9437, lng: 25.9224 },
  Bukavu: { lat: -2.5083, lng: 28.8608 },
  Uvira: { lat: -3.3953, lng: 29.1378 },
  Baraka: { lat: -4.104, lng: 29.094 },
  Kamituga: { lat: -3.059, lng: 28.181 },
  Goma: { lat: -1.6771, lng: 29.2285 },
  Beni: { lat: 0.4911, lng: 29.4731 },
  Butembo: { lat: 0.1416, lng: 29.2912 },
  Rutshuru: { lat: -1.183, lng: 29.449 },
  Bunia: { lat: 1.5644, lng: 30.2522 },
  Aru: { lat: 2.866, lng: 30.85 },
  Mahagi: { lat: 2.297, lng: 30.985 },
  Isiro: { lat: 2.7739, lng: 27.616 },
  Watsa: { lat: 3.037, lng: 29.535 },
  Durba: { lat: 3.128, lng: 29.566 },
  Buta: { lat: 2.7858, lng: 24.73 },
  Kisangani: { lat: 0.5153, lng: 25.191 },
  Boende: { lat: -0.2816, lng: 20.8805 },
  Mbandaka: { lat: 0.0487, lng: 18.2603 },
  Lisala: { lat: 2.15, lng: 21.5167 },
  Bumba: { lat: 2.1877, lng: 22.4683 },
  Gbadolite: { lat: 4.279, lng: 21.0028 },
  Gemena: { lat: 3.2565, lng: 19.7723 },
  Zongo: { lat: 4.348, lng: 18.601 },
  Kamina: { lat: -8.7386, lng: 24.9906 },
  Lubumbashi: { lat: -11.6609, lng: 27.4794 },
  Likasi: { lat: -10.983, lng: 26.733 },
  Kipushi: { lat: -11.761, lng: 27.251 },
  Kasumbalesa: { lat: -12.266, lng: 27.801 },
  Kambove: { lat: -10.876, lng: 26.597 },
  Kolwezi: { lat: -10.7148, lng: 25.4667 },
  Fungurume: { lat: -10.619, lng: 26.306 },
  Kalemie: { lat: -5.9475, lng: 29.1947 },
  Kongolo: { lat: -5.385, lng: 27.001 },
  Moba: { lat: -7.041, lng: 29.768 },
  Brazzaville: { lat: -4.2634, lng: 15.2429 },
  Kintélé: { lat: -4.148, lng: 15.324 },
  'Pointe-Noire': { lat: -4.7761, lng: 11.8635 },
  Dolisie: { lat: -4.1983, lng: 12.6666 },
  Nkayi: { lat: -4.1819, lng: 13.2844 },
  Ouesso: { lat: 1.6136, lng: 16.0517 },
  Owando: { lat: -0.4819, lng: 15.8999 },
  Oyo: { lat: -1.1603, lng: 15.97 },
  Sibiti: { lat: -3.6819, lng: 13.3499 },
  'Paris (France)': { lat: 48.8566, lng: 2.3522 },
  'Lyon (France)': { lat: 45.764, lng: 4.8357 },
  'Marseille (France)': { lat: 43.2965, lng: 5.3698 },
  'Bruxelles (Belgique)': { lat: 50.8503, lng: 4.3517 },
  'Montréal (Canada)': { lat: 45.5017, lng: -73.5673 },
  'Washington / New York (USA)': { lat: 40.7128, lng: -74.006 },
  'Londres (Royaume-Uni)': { lat: 51.5072, lng: -0.1276 },
  'Genève (Suisse)': { lat: 46.2044, lng: 6.1432 },
  'Luanda (Angola)': { lat: -8.839, lng: 13.2894 },
  'Douala (Cameroun)': { lat: 4.0511, lng: 9.7679 },
  'Yaoundé (Cameroun)': { lat: 3.848, lng: 11.5021 },
  'Libreville (Gabon)': { lat: 0.4162, lng: 9.4673 },
  "Abidjan (Côte d'Ivoire)": { lat: 5.3599, lng: -4.0083 },
  'Dakar (Sénégal)': { lat: 14.7167, lng: -17.4677 },
  'Kigali (Rwanda)': { lat: -1.9441, lng: 30.0619 },
  'Bujumbura (Burundi)': { lat: -3.3614, lng: 29.3599 },
  'Kampala (Ouganda)': { lat: 0.3476, lng: 32.5825 },
  'Nairobi (Kenya)': { lat: -1.2921, lng: 36.8219 },
  'Lusaka (Zambie)': { lat: -15.3875, lng: 28.3228 },
  'Johannesburg (Afrique du Sud)': { lat: -26.2041, lng: 28.0473 },
  'Dubaï (Émirats Arabes Unis)': { lat: 25.2048, lng: 55.2708 },
};

export function normalizeKinshasaPhone(raw: string): string {
  const digits = typeof raw === 'string' ? raw.replace(/[^\d]/g, '') : '';
  if (!digits) return '';
  if (digits.startsWith('00243')) {
    const rest = digits.slice(5);
    return rest.startsWith('0') && rest.length >= 10 ? `243${rest.slice(1)}` : `243${rest}`;
  }
  if (digits.startsWith('243')) {
    const rest = digits.slice(3);
    return rest.startsWith('0') && rest.length >= 10 ? `243${rest.slice(1)}` : digits;
  }
  if (digits.startsWith('00242')) return `242${digits.slice(5)}`;
  if (digits.startsWith('242')) return digits;
  if (digits.startsWith('00') && digits.length >= 10) return digits.slice(2);
  if (digits.startsWith('0') && digits.length >= 9) return `243${digits.slice(1)}`;
  if (digits.length === 9 && (digits.startsWith('8') || digits.startsWith('9'))) return `243${digits}`;
  return digits;
}

export function getCommuneCoords(commune?: string, province?: string): GeoPoint {
  if (typeof commune === 'string' && commune.trim()) {
    const c = commune.trim();
    if (DRC_CITY_COORDS[c]) return DRC_CITY_COORDS[c];
    const prefix = c.split(' - ')[0].trim();
    if (prefix && DRC_CITY_COORDS[prefix]) return DRC_CITY_COORDS[prefix];
    const lowerC = c.toLowerCase();
    const matchedKey = Object.keys(DRC_CITY_COORDS).find((k) => k.toLowerCase() === lowerC);
    if (matchedKey) return DRC_CITY_COORDS[matchedKey];
  }
  if (typeof province === 'string' && DRC_PROVINCE_COORDS[province]) return DRC_PROVINCE_COORDS[province];
  return KINSHASA_CENTER;
}

export function getProviderCoords(
  provider?: Pick<ExpertProfile, 'commune' | 'province' | 'currentCommune' | 'currentProvince' | 'gpsLat' | 'gpsLng'> | null
): GeoPoint {
  if (!provider) return KINSHASA_CENTER;
  if (
    typeof provider.gpsLat === 'number' &&
    typeof provider.gpsLng === 'number' &&
    Number.isFinite(provider.gpsLat) &&
    Number.isFinite(provider.gpsLng)
  ) {
    return { lat: provider.gpsLat, lng: provider.gpsLng };
  }
  return getCommuneCoords(
    provider.currentCommune || provider.commune,
    provider.currentProvince || provider.province
  );
}

export function haversineDistanceKm(a: GeoPoint, b: GeoPoint): number {
  if (!a || !b || !Number.isFinite(a.lat) || !Number.isFinite(a.lng) || !Number.isFinite(b.lat) || !Number.isFinite(b.lng)) {
    return 0;
  }
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const h =
    sinLat * sinLat + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * sinLng * sinLng;
  return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export function formatDistanceLabel(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '';
  if (km < 1) {
    const meters = Math.max(100, Math.round((km * 1000) / 50) * 50);
    return `à ~${meters} m`;
  }
  return `à ~${km.toFixed(1).replace('.', ',')} km`;
}

export function formatKmValue(km: number): string {
  if (!Number.isFinite(km) || km < 0) return '0 km';
  if (km < 1) {
    const meters = Math.max(100, Math.round((km * 1000) / 50) * 50);
    return `${meters} m (${km.toFixed(2).replace('.', ',')} km)`;
  }
  return `${km.toFixed(1).replace('.', ',')} km`;
}

export function estimateDrivingMinutes(km: number): number {
  return Math.max(2, Math.round((km / 22) * 60));
}

export function estimateWalkingMinutes(km: number): number {
  return Math.max(3, Math.round((km / 4.5) * 60));
}

export function formatDurationLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m} min` : `${h}h`;
}

// Itinéraire interne dans la carte Leaflet (sans jamais quitter NAYOPRO)
export async function fetchInAppRoute(from: GeoPoint, to: GeoPoint): Promise<RouteResult> {
  const fallbackKm = Math.max(0.15, haversineDistanceKm(from, to));
  const fallback: RouteResult = {
    coordinates: [
      [from.lat, from.lng],
      [to.lat, to.lng],
    ],
    distanceKm: fallbackKm,
    durationMinutes: estimateDrivingMinutes(fallbackKm),
    walkingMinutes: estimateWalkingMinutes(fallbackKm),
    isRoadRoute: false,
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const url = `https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
    const res = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return fallback;
    const data = (await res.json()) as {
      routes?: Array<{
        distance: number;
        duration: number;
        geometry?: { coordinates?: [number, number][] };
      }>;
    };
    const route = data.routes?.[0];
    const rawCoords = route?.geometry?.coordinates;
    if (!route || !Array.isArray(rawCoords) || rawCoords.length < 2) {
      return fallback;
    }
    const distanceKm = Math.max(0.1, route.distance / 1000);
    const osrmMin = Math.max(2, Math.round(route.duration / 60));
    const urbanMin = estimateDrivingMinutes(distanceKm);
    return {
      coordinates: rawCoords.map(([lng, lat]) => [lat, lng] as [number, number]),
      distanceKm,
      durationMinutes: Math.max(osrmMin, Math.round((osrmMin + urbanMin) / 2)),
      walkingMinutes: estimateWalkingMinutes(distanceKm),
      isRoadRoute: true,
    };
  } catch {
    return fallback;
  }
}
