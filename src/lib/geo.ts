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
};

export const KINSHASA_NEIGHBORS: Record<string, string[]> = {
  Gombe: ['Lingwala', 'Barumbu', 'Kintambo', 'Ngaliema', 'Kasa-Vubu'],
  Lingwala: ['Gombe', 'Barumbu', 'Kasa-Vubu', 'Kintambo', 'Bandal'],
  Barumbu: ['Gombe', 'Lingwala', 'Limete', 'Kasa-Vubu'],
  Kintambo: ['Gombe', 'Ngaliema', 'Bandal', 'Lingwala'],
  Ngaliema: ['Kintambo', 'Bandal', 'Mont Ngafula', 'Gombe'],
  Bandal: ['Kintambo', 'Ngaliema', 'Lingwala', 'Kasa-Vubu', 'Ngiri-Ngiri'],
  'Kasa-Vubu': ['Lingwala', 'Bandal', 'Ngiri-Ngiri', 'Limete', 'Barumbu'],
  'Ngiri-Ngiri': ['Bandal', 'Kasa-Vubu', 'Limete', 'Lemba'],
  Limete: ['Barumbu', 'Kasa-Vubu', 'Matete', 'Lemba', 'Masina'],
  Lemba: ['Limete', 'Matete', 'Ngiri-Ngiri', 'Mont Ngafula', 'Ndjili'],
  Matete: ['Limete', 'Lemba', 'Ndjili', 'Masina'],
  'Mont Ngafula': ['Ngaliema', 'Lemba'],
  Masina: ['Limete', 'Matete', 'Ndjili'],
  Ndjili: ['Matete', 'Lemba', 'Masina'],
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
};

export const DRC_CITY_COORDS: Record<string, GeoPoint> = {
  ...KINSHASA_COMMUNE_COORDS,
  Matadi: { lat: -5.8167, lng: 13.45 },
  Boma: { lat: -5.85, lng: 13.05 },
  Moanda: { lat: -5.934, lng: 12.349 },
  'Mbanza-Ngungu': { lat: -5.2584, lng: 14.8584 },
  Kisantu: { lat: -5.134, lng: 15.095 },
  Kenge: { lat: -4.8333, lng: 17.0333 },
  Bandundu: { lat: -3.3169, lng: 17.3806 },
  Kikwit: { lat: -5.041, lng: 18.8162 },
  Inongo: { lat: -1.95, lng: 18.2667 },
  Tshikapa: { lat: -6.4167, lng: 20.8 },
  Kananga: { lat: -5.8962, lng: 22.4166 },
  'Mbuji-Mayi': { lat: -6.136, lng: 23.5898 },
  Kabinda: { lat: -6.1379, lng: 24.4818 },
  'Mwene-Ditu': { lat: -7.0, lng: 23.45 },
  Lusambo: { lat: -4.9667, lng: 23.4333 },
  Lodja: { lat: -3.4833, lng: 23.4333 },
  Kindu: { lat: -2.9437, lng: 25.9224 },
  Bukavu: { lat: -2.5083, lng: 28.8608 },
  Uvira: { lat: -3.3953, lng: 29.1378 },
  Goma: { lat: -1.6771, lng: 29.2285 },
  Beni: { lat: 0.4911, lng: 29.4731 },
  Butembo: { lat: 0.1416, lng: 29.2912 },
  Bunia: { lat: 1.5644, lng: 30.2522 },
  Isiro: { lat: 2.7739, lng: 27.616 },
  Buta: { lat: 2.7858, lng: 24.73 },
  Kisangani: { lat: 0.5153, lng: 25.191 },
  Boende: { lat: -0.2816, lng: 20.8805 },
  Mbandaka: { lat: 0.0487, lng: 18.2603 },
  Lisala: { lat: 2.15, lng: 21.5167 },
  Bumba: { lat: 2.1877, lng: 22.4683 },
  Gbadolite: { lat: 4.279, lng: 21.0028 },
  Gemena: { lat: 3.2565, lng: 19.7723 },
  Kamina: { lat: -8.7386, lng: 24.9906 },
  Lubumbashi: { lat: -11.6609, lng: 27.4794 },
  Likasi: { lat: -10.983, lng: 26.733 },
  Kolwezi: { lat: -10.7148, lng: 25.4667 },
  Kalemie: { lat: -5.9475, lng: 29.1947 },
};

export function normalizeKinshasaPhone(raw: string): string {
  const digits = typeof raw === 'string' ? raw.replace(/[^\d]/g, '') : '';
  if (!digits) return '';
  if (digits.startsWith('00243')) return `243${digits.slice(5)}`;
  if (digits.startsWith('243')) return digits;
  if (digits.startsWith('0') && digits.length >= 9) return `243${digits.slice(1)}`;
  if (digits.length === 9 && (digits.startsWith('8') || digits.startsWith('9'))) return `243${digits}`;
  return digits;
}

export function getCommuneCoords(commune?: string, province?: string): GeoPoint {
  if (typeof commune === 'string' && DRC_CITY_COORDS[commune]) return DRC_CITY_COORDS[commune];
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
