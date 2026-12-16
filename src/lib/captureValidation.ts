export interface CaptureValidationInput {
  screenshotUrl?: string;
  transactionRef?: string;
  paymentDate?: string;
  amount?: number;
  expectedAmount?: number;
}

export interface CaptureValidationResult {
  valid: boolean;
  reason?: string;
  normalizedRef?: string;
}

const FAKE_REF_PATTERNS = [
  '0000',
  '1111',
  '2222',
  '3333',
  '4444',
  '5555',
  '6666',
  '7777',
  '8888',
  '9999',
  '12345',
  'test',
  'fake',
  'faux',
  'fausse',
  'demo',
  'sample',
  'abcd',
  'azerty',
  'qwerty',
  'montage',
];

export function validateMobileMoneyCapture(input: CaptureValidationInput): CaptureValidationResult {
  const shot = (input.screenshotUrl || '').trim();
  const ref = (input.transactionRef || '').trim();
  const dateStr = (input.paymentDate || '').trim();
  const amount = Number(input.amount || 0);
  const expectedAmount = Number(input.expectedAmount || 0);

  // 1. Vérifier que la capture est une vraie image importée (data:image/... ou URL valide non factice)
  if (!shot) {
    return {
      valid: false,
      reason: 'Capture refusée : veuillez joindre la capture d’écran réelle de votre paiement Mobile Money.',
    };
  }
  const isDataUrl = shot.startsWith('data:image/');
  if (isDataUrl && shot.length < 800) {
    return {
      valid: false,
      reason: 'Capture refusée : fichier image vide ou corrompu. Envoyez une vraie capture lisible.',
    };
  }
  if (!isDataUrl && !/^https?:\/\//i.test(shot)) {
    return {
      valid: false,
      reason: 'Capture refusée : format d’image invalide.',
    };
  }

  // 2. Vérifier la référence Mobile Money (format réaliste, non factice)
  if (ref.length < 8) {
    return {
      valid: false,
      reason: 'Capture refusée : référence de transaction trop courte (minimum 8 caractères avec chiffres).',
    };
  }
  if (!/\d/.test(ref) || !/[A-Za-z0-9]{6,}/.test(ref)) {
    return {
      valid: false,
      reason: 'Capture refusée : référence Mobile Money invalide (doit contenir des chiffres réels).',
    };
  }
  const lowRef = ref.toLowerCase();
  if (FAKE_REF_PATTERNS.some((p) => lowRef.includes(p))) {
    return {
      valid: false,
      reason: 'Capture refusée : référence détectée comme test ou fausse capture. Utilisez le vrai ID reçu par SMS.',
    };
  }
  if (/^(.)\1{4,}$/.test(ref.replace(/[\s-]/g, ''))) {
    return {
      valid: false,
      reason: 'Capture refusée : suite de caractères répétée non valide.',
    };
  }

  // 3. Vérifier la date & l'heure de transaction (obligatoire, ni future, ni > 30 jours)
  if (!dateStr) {
    return {
      valid: false,
      reason: 'Capture refusée : veuillez renseigner la date et l’heure exactes indiquées sur la capture.',
    };
  }
  const parsedDate = new Date(dateStr);
  if (Number.isNaN(parsedDate.getTime())) {
    return {
      valid: false,
      reason: 'Capture refusée : date/heure de paiement invalide.',
    };
  }
  const nowMs = Date.now();
  if (parsedDate.getTime() > nowMs + 10 * 60 * 1000) {
    return {
      valid: false,
      reason: 'Capture refusée : la date de la capture ne peut pas être dans le futur.',
    };
  }
  if (nowMs - parsedDate.getTime() > 30 * 24 * 60 * 60 * 1000) {
    return {
      valid: false,
      reason: 'Capture refusée : cette capture date de plus de 30 jours.',
    };
  }

  // 4. Vérifier la cohérence du montant si précisé
  if (amount <= 0) {
    return {
      valid: false,
      reason: 'Capture refusée : montant payé invalide.',
    };
  }
  if (expectedAmount > 0 && amount + 0.01 < expectedAmount) {
    return {
      valid: false,
      reason: `Capture refusée : montant payé (${amount.toFixed(2)}) inférieur au montant requis (${expectedAmount.toFixed(2)}).`,
    };
  }

  return {
    valid: true,
    normalizedRef: ref.toUpperCase(),
  };
}

// Persistent Follow ("Suivre") store synced across all cards and modals
const FOLLOW_STORAGE_KEY = 'nayopro_followed_ids';
export const FOLLOW_UPDATED_EVENT = 'nayopro_follow_updated';

export function getFollowedIds(): string[] {
  if (typeof localStorage === 'undefined') return [];
  try {
    const raw = localStorage.getItem(FOLLOW_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function isFollowingId(id: string): boolean {
  return getFollowedIds().includes(id);
}

export function toggleFollowId(id: string): boolean {
  const current = getFollowedIds();
  const exists = current.includes(id);
  const next = exists ? current.filter((item) => item !== id) : [id, ...current];
  try {
    localStorage.setItem(FOLLOW_STORAGE_KEY, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(FOLLOW_UPDATED_EVENT, { detail: next }));
  } catch {
    // ignore storage errors
  }
  return !exists;
}
