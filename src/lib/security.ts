// Security utilities for NAYOPRO: Sanitization, WAF payload detection, phishing prevention, visitor ID.

export const MAX_SEARCH_LENGTH = 150;
export const MAX_MESSAGE_LENGTH = 1000;
export const MAX_COMMENT_LENGTH = 500;

export function sanitizeUserInput(input: unknown, maxLen = 400): string {
  if (typeof input !== 'string') return '';
  // Strip control characters, keep printable text, trim, slice to maxLen
  return input
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
    .trim()
    .slice(0, maxLen);
}

export function detectMaliciousPayload(input: unknown): { malicious: boolean; reason?: string } {
  if (typeof input !== 'string') return { malicious: false };
  const lower = input.toLowerCase();

  // XSS attack vectors
  if (
    /<script[\s>]/i.test(input) ||
    /javascript:/i.test(lower) ||
    /on(error|load|click|mouseover|focus|blur|submit)\s*=/i.test(lower) ||
    /<\s*iframe/i.test(lower) ||
    /data:text\/html/i.test(lower)
  ) {
    return { malicious: true, reason: 'Tentative d’injection de script détectée.' };
  }

  // SQL injection attack vectors
  if (
    /\b(union\s+select|insert\s+into|drop\s+table|delete\s+from|exec(\s|\+)+(s|x)p_)\b/i.test(lower) ||
    /(\%27)|(\')|(--)|(\%23)|(#)/i.test(lower) && /\b(or|and)\b\s+["']?\d+["']?\s*=\s*["']?\d+/i.test(lower)
  ) {
    return { malicious: true, reason: 'Tentative d’injection SQL suspecte détectée.' };
  }

  // Path traversal
  if (/(\.\.\/|\.\.\\)/.test(input)) {
    return { malicious: true, reason: 'Chemin de fichier interdit.' };
  }

  return { malicious: false };
}

export function detectPhishingOrScamUrl(url: unknown): { suspicious: boolean; reason?: string } {
  if (typeof url !== 'string' || !url.trim()) return { suspicious: false };
  const trimmed = url.trim();

  // Must start with http:// or https:// or be relative or WhatsApp
  if (!/^https?:\/\//i.test(trimmed) && !/^\/(media|icon|assets)/i.test(trimmed) && !/^wa\.me\//i.test(trimmed)) {
    return { suspicious: true, reason: 'Format d’URL invalide. Doit commencer par https://' };
  }

  // Reject malicious schemes disguised
  if (/^(javascript|vbscript|data|file):/i.test(trimmed)) {
    return { suspicious: true, reason: 'Protocole interdit.' };
  }

  // Suspicious phishing patterns
  const lower = trimmed.toLowerCase();
  if (
    lower.includes('@') || // credentials in URL
    /\b(free-money|win-bonus|hacked|phish|account-suspended-verify)\b/i.test(lower)
  ) {
    return { suspicious: true, reason: 'Lien suspect ou non sécurisé détecté.' };
  }

  return { suspicious: false };
}

export function validateSafeUploadFileName(
  name: unknown,
  allowedExtensions: string[] = ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'mov', 'webm', 'pdf']
): { valid: boolean; reason?: string } {
  if (typeof name !== 'string' || !name.trim()) {
    return { valid: false, reason: 'Nom de fichier vide.' };
  }
  const clean = name.trim();

  // Reject double extension tricks like image.php.jpg or dangerous executables
  const dangerous = /\.(php|phtml|exe|sh|bat|cmd|vbs|js|jsx|ts|tsx|py|rb|cgi|pl|jar|war|scr|com|msi)$/i;
  if (dangerous.test(clean)) {
    return { valid: false, reason: 'Ce type de fichier est strictement interdit pour des raisons de sécurité.' };
  }

  const parts = clean.split('.');
  if (parts.length < 2) {
    return { valid: false, reason: 'Le fichier doit avoir une extension valide.' };
  }
  const ext = (parts.pop() || '').toLowerCase();
  const lowerAllowed = allowedExtensions.map((e) => e.toLowerCase().replace(/^\./, ''));
  if (!lowerAllowed.includes(ext)) {
    return { valid: false, reason: `Format .${ext} non autorisé. Formats acceptés : ${lowerAllowed.join(', ')}` };
  }

  return { valid: true };
}

export function getOrCreateVisitorClientId(): string {
  const STORAGE_KEY = 'nayo_visitor_client_id';
  try {
    if (typeof localStorage !== 'undefined') {
      const existing = localStorage.getItem(STORAGE_KEY);
      if (existing && existing.length > 8) return existing;
      const created = 'vis_' + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
      localStorage.setItem(STORAGE_KEY, created);
      return created;
    }
  } catch {
    // LocalStorage disabled or in private window
  }
  return 'vis_anon_' + Math.random().toString(36).substring(2, 10);
}

export function getVisitorDateKey(): string {
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function sanitizeSafeHttpUrl(
  rawUrl: unknown,
  options?: { defaultHttps?: boolean; allowRelativeMedia?: boolean }
): string {
  if (typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!trimmed || trimmed.length > 2048 || /[\s<>"'`\\]/.test(trimmed)) return '';
  if (options?.allowRelativeMedia && /^\/media\/panneau_publicitaire\/[a-zA-Z0-9._-]+$/i.test(trimmed)) {
    return trimmed;
  }
  const hasExplicitScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed);
  let candidate = trimmed;
  if (hasExplicitScheme) {
    if (!/^https?:\/\//i.test(trimmed)) return '';
  } else {
    if (!options?.defaultHttps || trimmed.startsWith('//')) return '';
    candidate = `https://${trimmed}`;
  }
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    if (parsed.username || parsed.password || !parsed.hostname) return '';
    return parsed.toString();
  } catch {
    return '';
  }
}

export function sanitizeSafeImageSrc(rawSrc: unknown): string {
  if (typeof rawSrc !== 'string') return '';
  const trimmed = rawSrc.replace(/[\u0000-\u001F\u007F]/g, '').trim();
  if (!trimmed || trimmed.length > 2_800_000) return '';
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^\/media\/panneau_publicitaire\/[a-zA-Z0-9._-]+$/i.test(trimmed)) {
    return trimmed;
  }
  const safeUrl = sanitizeSafeHttpUrl(trimmed);
  if (safeUrl && safeUrl.startsWith('https://')) {
    return safeUrl;
  }
  return '';
}

// Empreinte SHA-256 de l'adresse secrète Fondateur (l'URL n'est jamais écrite en clair dans le code client)
export const ADMIN_SECRET_PATH_SHA256 =
  '6e4f74b93ffe0be2bb1e955c26875abbdb7d921b9baadf2a2a2ffc9a56a8afaa';

const SHA256_K = [
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

export function sha256HexSync(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i += 1) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }
    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

export function normalizeRoutePathname(pathname: string): string {
  const raw = String(pathname || '').trim();
  if (!raw) return '/';
  const withoutQueryOrHash = raw.split(/[?#]/)[0] || '';
  const trimmed = withoutQueryOrHash.trim().replace(/\/+$/, '').toLowerCase();
  if (!trimmed || trimmed === '/') return '/';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
}

const KNOWN_PUBLIC_CLIENT_PATHS = new Set([
  '/',
  '/login',
  '/connexion',
  '/auth',
  '/inscription',
  '/register',
  '/conditions-nayopro',
  '/verifier-facture',
  '/paiement-stripe',
  '/test-upload',
]);

export function isClientLoginPathname(pathname: string): boolean {
  const normalized = normalizeRoutePathname(pathname);
  return normalized === '/login' || normalized === '/connexion' || normalized === '/auth';
}

export function isClientSignupPathname(pathname: string): boolean {
  const normalized = normalizeRoutePathname(pathname);
  return normalized === '/inscription' || normalized === '/register';
}

export function isSecretAdminPathname(pathname: string): boolean {
  const normalized = normalizeRoutePathname(pathname);
  if (!normalized || normalized === '/' || KNOWN_PUBLIC_CLIENT_PATHS.has(normalized)) {
    return false;
  }
  return sha256HexSync(normalized) === ADMIN_SECRET_PATH_SHA256;
}

export function isSecretAdminRouteActive(pathname?: string): boolean {
  const targetPath =
    typeof pathname === 'string'
      ? pathname
      : typeof window !== 'undefined'
        ? window.location.pathname
        : '/';
  if (isSecretAdminPathname(targetPath)) {
    return true;
  }
  const normalized = normalizeRoutePathname(targetPath);
  if (normalized === '/' || KNOWN_PUBLIC_CLIENT_PATHS.has(normalized)) {
    return false;
  }
  if (typeof document !== 'undefined') {
    const serverGateMeta = document.querySelector('meta[name="nayopro-admin-gate"]');
    if (serverGateMeta?.getAttribute('content') === '1') {
      return true;
    }
  }
  return false;
}
