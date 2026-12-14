import { BRAND_INFO } from '../data/kinshasaData.ts';

export function formatPubDate(isoOrDate?: unknown): string {
  if (!isoOrDate) return "Aujourd'hui";
  const parsed =
    typeof isoOrDate === 'number'
      ? isoOrDate
      : typeof isoOrDate === 'string'
        ? Date.parse(isoOrDate)
        : typeof (isoOrDate as { seconds?: unknown })?.seconds === 'number'
          ? Number((isoOrDate as { seconds: number }).seconds) * 1000
          : NaN;
  if (!Number.isFinite(parsed) || parsed <= 0) return "Aujourd'hui";
  const d = new Date(parsed);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return `Aujourd'hui · ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`;
  }
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function normalizeWhatsappDigits(raw?: unknown): string {
  const trimmed = typeof raw === 'string' ? raw.trim() : typeof raw === 'number' ? String(raw) : '';
  if (!trimmed) return BRAND_INFO.phoneRaw;
  const digits = trimmed.replace(/[^\d]/g, '');
  if (digits.length < 8) return BRAND_INFO.phoneRaw;
  if (digits.startsWith('0') && digits.length === 10) {
    return `243${digits.slice(1)}`;
  }
  return digits;
}

export function formatWhatsappDisplay(raw?: unknown): string {
  const cleaned = typeof raw === 'string' ? raw.trim() : typeof raw === 'number' ? String(raw) : '';
  if (!cleaned) return BRAND_INFO.phoneDisplay;
  if (/^https?:\/\//i.test(cleaned)) {
    const match = cleaned.match(/wa\.me\/(\d+)/i);
    if (match) return `+${match[1]}`;
    return 'WhatsApp';
  }
  const digits = cleaned.replace(/[^\d]/g, '');
  if (digits.length < 8) return BRAND_INFO.phoneDisplay;
  const normalized = digits.startsWith('0') && digits.length === 10 ? `243${digits.slice(1)}` : digits;
  return `+${normalized}`;
}

export function buildCardWhatsappUrl(rawPhone: unknown, message: string): string {
  const trimmed = typeof rawPhone === 'string' ? rawPhone.trim() : typeof rawPhone === 'number' ? String(rawPhone) : '';
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  const digits = normalizeWhatsappDigits(trimmed);
  return `https://wa.me/${digits}?text=${encodeURIComponent(String(message || ''))}`;
}
