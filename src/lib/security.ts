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

