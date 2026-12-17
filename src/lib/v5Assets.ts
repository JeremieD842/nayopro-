// Client-only V5 assets, voice/photo intelligence, image compression & audio notification utilities
// Note: never import this file from server.ts (tsx)

import type { AppLanguage } from '../types.ts';

export const V5_HERO_PHOTOS = {
  heroMamaPlumber: '/src/assets/images/hero_maman_plombier_1795692850185.jpg',
  plombier: '/src/assets/images/service_plombier_1795692850912.jpg',
  electricien: '/src/assets/images/service_electricien_1795692851445.jpg',
  comptable: '/src/assets/images/service_comptable_1795692852175.jpg',
  vendeurSable: '/src/assets/images/service_vendeur_sable_1795692852636.jpg',
} as const;

export const DEPARTMENT_PHOTO_MAP: Record<string, string> = {
  'dept-01': V5_HERO_PHOTOS.vendeurSable,
  'dept-02': V5_HERO_PHOTOS.vendeurSable,
  'dept-03': V5_HERO_PHOTOS.vendeurSable,
  'dept-04': V5_HERO_PHOTOS.heroMamaPlumber,
  'dept-05': V5_HERO_PHOTOS.comptable,
  'dept-06': V5_HERO_PHOTOS.plombier,
  'dept-07': V5_HERO_PHOTOS.electricien,
  'dept-08': V5_HERO_PHOTOS.electricien,
  'dept-09': V5_HERO_PHOTOS.plombier,
  'dept-10': V5_HERO_PHOTOS.heroMamaPlumber,
  'dept-11': V5_HERO_PHOTOS.heroMamaPlumber,
  'dept-12': V5_HERO_PHOTOS.heroMamaPlumber,
  'dept-13': V5_HERO_PHOTOS.comptable,
  'dept-14': V5_HERO_PHOTOS.comptable,
  'dept-15': V5_HERO_PHOTOS.vendeurSable,
  'dept-16': V5_HERO_PHOTOS.vendeurSable,
  'dept-17': V5_HERO_PHOTOS.electricien,
  'dept-18': V5_HERO_PHOTOS.vendeurSable,
  'dept-19': V5_HERO_PHOTOS.comptable,
  'dept-20': V5_HERO_PHOTOS.heroMamaPlumber,
};

/**
 * Compresse automatiquement toute image sélectionnée (< 350 Ko) pour connexions 3G/4G RDC.
 */
export async function compressImageFile(file: File, maxDim = 1024, quality = 0.72): Promise<string> {
  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function' && file.type.startsWith('image/')) {
    const objectUrl = URL.createObjectURL(file);
    try {
      return await new Promise<string>((resolve, reject) => {
        const img = new Image();
        img.onload = () => {
          const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
          const w = Math.max(1, Math.round(img.width * ratio));
          const h = Math.max(1, Math.round(img.height * ratio));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Compression canvas indisponible.'));
            return;
          }
          ctx.drawImage(img, 0, 0, w, h);
          resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.onerror = () => reject(new Error('Lecture du fichier impossible.'));
        img.src = objectUrl;
      });
    } catch {
      // Fallback FileReader below
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Lecture du fichier impossible.'));
    reader.onload = () => {
      const rawUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawUrl.startsWith('data:image/')) {
        resolve(rawUrl);
        return;
      }
      const img = new Image();
      img.onerror = () => resolve(rawUrl);
      img.onload = () => {
        const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const compressed = canvas.toDataURL('image/jpeg', quality);
        resolve(compressed.length < rawUrl.length ? compressed : rawUrl);
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Synthèse vocale Web Speech API (Français, Lingala, Swahili) pour Mode Illettré & appui long.
 */
export function speakNayo(text: string, lang: AppLanguage = 'fr'): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = lang === 'sw' ? 'sw-KE' : lang === 'en' ? 'en-US' : 'fr-FR';
    utter.rate = 0.94;
    utter.pitch = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore speech error on unsupported devices
  }
}

export interface ParsedVoiceIntent {
  rawTranscript: string;
  keyword: string;
  commune: string;
}

const VOICE_COMMUNES = [
  'Gombe',
  'Ngaliema',
  'Limete',
  'Bandal',
  'Lemba',
  'Kintambo',
  'Matete',
  'Masina',
  'Ndjili',
  'Kasa-Vubu',
  'Lingwala',
  'Barumbu',
  'Ngiri-Ngiri',
  'Mont Ngafula',
  'Kalamu',
  'Kimbanseke',
  'Kisenso',
  'Kinshasa',
  'Bumbu',
  'Makala',
  'Maluku',
  'Ngaba',
  'Nsele',
  'Selembao',
  'Lubumbashi',
  'Goma',
  'Bukavu',
  'Matadi',
  'Boma',
  'Kisangani',
  'Kolwezi',
  'Likasi',
  'Mbuji-Mayi',
  'Kananga',
  'Bunia',
  'Beni',
  'Butembo',
  'Uvira',
  'Tshikapa',
  'Kindu',
  'Mbandaka',
  'Kalemie',
  'Kikwit',
  'Bandundu',
  'Brazzaville',
  'Pointe-Noire',
  'Dolisie',
  'Paris',
  'Bruxelles',
  'Montreal',
];

const VOICE_SYNONYMS: Array<[string[], string]> = [
  [['plombier', 'plomberie', 'mai', 'tuyau', 'robinet', 'fuite', 'maji'], 'Plombier'],
  [['electricien', 'courant', 'moto ya courant', 'lumiere', 'snel', 'umeme', 'cable'], 'Électricien'],
  [['solaire', 'panneau', 'batterie', 'onduleur'], 'Installateur solaire'],
  [['macon', 'construction', 'ndako', 'nyumba', 'mur', 'brique', 'fondation'], 'Maçon'],
  [['sable', 'zelu', 'mchanga', 'ciment', 'simiti', 'caillasse', 'gravier', 'fer'], 'Sable'],
  [['comptable', 'impot', 'facture', 'dgi', 'syscohada'], 'Comptable'],
  [['mecanicien', 'voiture', 'mutuka', 'gari', 'moto', 'garage'], 'Mécanicien'],
  [['frigo', 'clim', 'climatiseur', 'froid', 'frigoriste'], 'Frigoriste'],
  [['gardien', 'securite', 'sentinelle', 'camera'], 'Gardien'],
  [['infirmier', 'malade', 'sante', 'docteur', 'mganga'], 'Infirmier à domicile'],
  [['coursier', 'livreur', 'moto', 'colis'], 'Coursier moto'],
  [['nounou', 'baby', 'enfant', 'menage'], 'Nounou'],
];

export function parseVoiceQuery(transcript: string): ParsedVoiceIntent {
  const norm = transcript
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  let keyword = '';
  for (const [triggers, mapped] of VOICE_SYNONYMS) {
    if (triggers.some((t) => norm.includes(t))) {
      keyword = mapped;
      break;
    }
  }

  let commune = '';
  for (const c of VOICE_COMMUNES) {
    const cn = c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (norm.includes(cn)) {
      commune = c;
      break;
    }
  }

  if (!keyword) {
    const cleaned = transcript
      .replace(/(naza na posa ya|oza na posa ya|je cherche|trouver|na|dans|à|ninataka)/gi, ' ')
      .replace(new RegExp(commune || '__none__', 'i'), ' ')
      .trim();
    keyword = cleaned.split(/\s+/).slice(0, 2).join(' ').trim();
  }

  return { rawTranscript: transcript, keyword, commune };
}

export interface PhotoProblemSuggestion {
  detectedLabel: string;
  searchQuery: string;
  departmentId: string;
  confidenceLabel: string;
}

/**
 * Analyse visuelle locale légère (nom + teintes/contraste via Canvas) pour orienter
 * l'utilisateur illettré vers le bon métier depuis une photo de panne.
 */
function trPhoto(lang: AppLanguage, fr: string, ln: string, en: string, sw: string): string {
  if (lang === 'ln') return ln;
  if (lang === 'en') return en;
  if (lang === 'sw') return sw;
  return fr;
}

export async function analyzeProblemPhoto(file: File, lang: AppLanguage = 'fr'): Promise<PhotoProblemSuggestion> {
  const fname = file.name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (fname.includes('tuyau') || fname.includes('eau') || fname.includes('fuite') || fname.includes('robinet') || fname.includes('plomb')) {
    return {
      detectedLabel: trPhoto(lang, 'Fuite eau / Tuyauterie', 'Mayi etangaka / Tuyau', 'Water leak / Plumbing', 'Uvujaji wa maji / Bomba'),
      searchQuery: 'Plombier',
      departmentId: 'dept-09',
      confidenceLabel: trPhoto(lang, 'Plomberie détectée', 'Plomberie emonani', 'Plumbing detected', 'Bomba limegunduliwa'),
    };
  }
  if (fname.includes('fil') || fname.includes('prise') || fname.includes('elec') || fname.includes('solaire') || fname.includes('panneau')) {
    return {
      detectedLabel: trPhoto(lang, 'Panne électrique / Solaire', 'Likambo ya Courant / Solaire', 'Electrical / Solar fault', 'Hitilafu ya umeme / Sola'),
      searchQuery: 'Électricien',
      departmentId: 'dept-08',
      confidenceLabel: trPhoto(lang, 'Électricité détectée', 'Courant emonani', 'Electricity detected', 'Umeme umegunduliwa'),
    };
  }
  if (fname.includes('mur') || fname.includes('fissure') || fname.includes('ciment') || fname.includes('sable') || fname.includes('brique')) {
    return {
      detectedLabel: trPhoto(lang, 'Travaux bâtiment / Maçonnerie', 'Misala ya Botongi / Maçon', 'Building / Masonry work', 'Ujenzi / Uashi'),
      searchQuery: 'Maçon',
      departmentId: 'dept-01',
      confidenceLabel: trPhoto(lang, 'BTP détecté', 'Botongi emonani', 'Construction detected', 'Ujenzi umegunduliwa'),
    };
  }
  if (fname.includes('auto') || fname.includes('voiture') || fname.includes('moto') || fname.includes('pneu') || fname.includes('moteur')) {
    return {
      detectedLabel: trPhoto(lang, 'Panne véhicule / Moto', 'Panne ya Motuka / Moto', 'Car / Motorbike fault', 'Hitilafu ya Gari / Pikipiki'),
      searchQuery: 'Mécanicien',
      departmentId: 'dept-07',
      confidenceLabel: trPhoto(lang, 'Automobile détectée', 'Motuka emonani', 'Automotive detected', 'Gari limegunduliwa'),
    };
  }
  if (fname.includes('frigo') || fname.includes('clim') || fname.includes('split')) {
    return {
      detectedLabel: trPhoto(lang, 'Panne frigo / Climatisation', 'Panne ya Frigo / Clim', 'Fridge / AC fault', 'Hitilafu ya Friji / Kiyoyozi'),
      searchQuery: 'Frigoriste',
      departmentId: 'dept-06',
      confidenceLabel: trPhoto(lang, 'Froid & Clim détecté', 'Froid & Clim emonani', 'Cooling & AC detected', 'Baridi & Kiyoyozi vimegunduliwa'),
    };
  }

  try {
    const dataUrl = await compressImageFile(file, 96, 0.6);
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = dataUrl;
    });
    const canvas = document.createElement('canvas');
    canvas.width = 32;
    canvas.height = 32;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0, 32, 32);
      const data = ctx.getImageData(0, 0, 32, 32).data;
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;
      const count = data.length / 4;
      for (let k = 0; k < data.length; k += 4) {
        rSum += data[k];
        gSum += data[k + 1];
        bSum += data[k + 2];
      }
      const rAvg = rSum / count;
      const gAvg = gSum / count;
      const bAvg = bSum / count;
      if (bAvg > rAvg + 15 && bAvg >= gAvg) {
        return {
          detectedLabel: trPhoto(lang, 'Eau / Tuyau ou Solaire', 'Mayi / Tuyau to Solaire', 'Water / Pipe or Solar', 'Maji / Bomba au Sola'),
          searchQuery: 'Plombier',
          departmentId: 'dept-09',
          confidenceLabel: trPhoto(lang, 'Analyse visuelle : Plombier conseillé', 'Botali photo : Plombier esengeli', 'Visual analysis: Plumber advised', 'Uchambuzi wa picha: Fundi bomba anashauriwa'),
        };
      }
      if (rAvg > bAvg + 25 && gAvg > 90) {
        return {
          detectedLabel: trPhoto(lang, 'Sable / Mur / Maçonnerie', 'Zelu / Mur / Botongi', 'Sand / Wall / Masonry', 'Mchanga / Ukuta / Uashi'),
          searchQuery: 'Maçon',
          departmentId: 'dept-01',
          confidenceLabel: trPhoto(lang, 'Analyse visuelle : Maçon / Matériaux', 'Botali photo : Maçon / Bisaleli', 'Visual analysis: Mason / Materials', 'Uchambuzi wa picha: Mwashi / Vifaa'),
        };
      }
      if (rAvg < 85 && gAvg < 85 && bAvg < 85) {
        return {
          detectedLabel: trPhoto(lang, 'Câblage / Mécanique / Panne', 'Singa / Mécanique / Panne', 'Wiring / Mechanics / Fault', 'Nyaya / Mitambo / Hitilafu'),
          searchQuery: 'Électricien',
          departmentId: 'dept-08',
          confidenceLabel: trPhoto(lang, 'Analyse visuelle : Électricien / Dépannage', 'Botali photo : Électricien / Bobongisi', 'Visual analysis: Electrician / Repair', 'Uchambuzi wa picha: Fundi umeme / Matengenezo'),
        };
      }
    }
  } catch {
    // ignore canvas failure
  }

  return {
    detectedLabel: trPhoto(lang, 'Dépannage & Réparation générale', 'Bobongisi nyonso', 'General Repair & Maintenance', 'Matengenezo ya Jumla'),
    searchQuery: 'Plombier',
    departmentId: 'dept-06',
    confidenceLabel: trPhoto(lang, 'Photo analysée — Experts prêts à diagnostiquer', 'Photo etalami — Ba experts bazali pene', 'Photo analyzed — Experts ready to help', 'Picha imechambuliwa — Wataalamu wako tayari'),
  };
}

/**
 * Signal sonore doux (Web Audio API) quand un nouveau devis ou demande urgente arrive.
 */
export function playQuoteChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.14);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.32);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.34);
  } catch {
    // ignore audio autoplay restriction
  }
}
