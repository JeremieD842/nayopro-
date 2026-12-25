/**
 * SOURCE UNIQUE DE VÉRITÉ — IDENTITÉ DU BOSS FONDATEUR NAYO PRO
 *
 * Utilisée partout (site React, panneau Admin, serveur Express et apps liées).
 * Règle absolue : seul l'email canonique ci-dessous (en minuscule, sans espace)
 * est reconnu comme Boss. Tout autre email n'a JAMAIS les droits Boss.
 */

export const BOSS_EMAIL = 'dimbelejeremie50@gmail.com' as const;
export const BOSS_UID = 'CBa2erbfivNE3Sdji5Zgc9ruerT2' as const;
export const BOSS_ROLES = ['admin', 'super-admin', 'fondateur'] as const;

export function normalizeBossEmail(email?: string | null): string {
  return String(email ?? '').trim().toLowerCase();
}

export function isBossEmail(email?: string | null): boolean {
  return normalizeBossEmail(email) === BOSS_EMAIL;
}

export function normalizeBossPhoneDigits(raw?: string | null): string {
  const digits = String(raw ?? '').replace(/[^\d]/g, '');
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

export function isSamePhoneNumber(a?: string | null, b?: string | null): boolean {
  const na = normalizeBossPhoneDigits(a);
  const nb = normalizeBossPhoneDigits(b);
  return na.length >= 8 && nb.length >= 8 && na === nb;
}

export interface BossIdentityCandidate {
  email?: string | null;
  uid?: string | null;
  id?: string | null;
  role?: string | null;
  suspended?: boolean | null;
}

/**
 * Vérification centrale côté client (UI / bypass blocage pays / Marché Ciel Ouvert).
 * NOTE SÉCURITÉ : côté serveur et Firestore, la vérification d'écriture exige
 * TOUJOURS une session authentifiée vérifiée + email Boss canonique.
 */
export function isBossUser(user?: BossIdentityCandidate | null): boolean {
  if (!user) return false;
  if (user.uid && user.uid === BOSS_UID) return true;
  return isBossEmail(user.email);
}

/**
 * Vérifie strictement que la session courante est autorisée à utiliser les
 * actions d'administration (Admin Boss connecté).
 */
export function isStrictBossSession(
  user?: BossIdentityCandidate | null
): boolean {
  if (!user) return false;
  if (user.suspended) return false;
  return isBossUser(user);
}
