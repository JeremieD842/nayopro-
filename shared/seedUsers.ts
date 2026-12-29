/**
 * Liste unique et canonique des 27 profils fictifs / seed initiaux de NAYOpro.
 * Utilisée par :
 * - le blocage anti-réinjection dans syncFullCatalogToFirestore / syncFullCatalogToFirestoreVerified
 * - le dry-run GO 3 (suppression ciblée dans `utilisateurs/` uniquement, zéro impact sur les cartes publiques)
 */
export const SEED_UTILISATEURS_IDS: readonly string[] = [
  // Experts & fournisseur seed (20)
  'usr-exp-1',
  'usr-exp-2',
  'usr-exp-3',
  'usr-exp-4',
  'usr-exp-5',
  'usr-exp-6',
  'usr-exp-7',
  'usr-exp-8',
  'usr-exp-dept06',
  'usr-exp-dept07',
  'usr-exp-dept10',
  'usr-exp-dept11',
  'usr-exp-dept12',
  'usr-exp-dept14',
  'usr-exp-dept16',
  'usr-exp-dept17',
  'usr-exp-dept18',
  'usr-exp-dept20',
  'usr-exp-p1',
  'usr-exp-e1',
  // Vendeurs seed (3)
  'usr-ven-1',
  'usr-ven-2',
  'usr-ven-p1',
  // Entreprises seed (3)
  'usr-comp-1',
  'usr-comp-2',
  'usr-comp-p1',
  // Compte test codé en dur dans server/store.ts (1)
  'JgR34kkwR8hRFHxzkC8K',
] as const;

export const SEED_UTILISATEURS_ID_SET: ReadonlySet<string> = new Set(SEED_UTILISATEURS_IDS);

export const SEED_UTILISATEURS_PREFIXES: readonly string[] = [
  'usr-exp-',
  'usr-ven-',
  'usr-comp-',
  'usr-client-demo',
] as const;

export const SEED_DEMO_MATRICULES: ReadonlySet<string> = new Set([
  'NAYO-EX-0001',
  'NAYO-EX-0002',
  'NAYO-EX-0003',
  'NAYO-EX-0004',
  'NAYO-EX-0005',
  'NAYO-EX-0006',
  'NAYO-EX-0007',
  'NAYO-EX-0008',
  'NAYO-EX-0009',
  'NAYO-EX-0010',
  'NAYO-EX-0011',
  'NAYO-EX-0012',
  'NAYO-EX-0013',
  'NAYO-EX-0014',
  'NAYO-EX-0015',
  'NAYO-EX-0016',
  'NAYO-EX-0017',
  'NAYO-EX-0018',
  'NAYO-EX-0019',
  'NAYO-VD-0001',
  'NAYO-VD-0002',
  'NAYO-VD-0003',
  'NAYO-FO-0001',
  'NAYO-EN-0001',
  'NAYO-EN-0002',
  'NAYO-EN-0003',
  'NAYO-CL-9121UX7',
]);

/**
 * Retourne true uniquement pour les profils seed/fictifs qui ne doivent jamais
 * être réinjectés dans la collection Firestore `utilisateurs/`.
 * Ne s'applique JAMAIS aux cartes publiques (`experts/`, `vendeurs/`, `entreprises/`, `produits_marche/`).
 */
export function isSeedDemoUserForFirestore(user: {
  id?: string | null;
  matricule?: string | null;
  email?: string | null;
  role?: string | null;
}): boolean {
  const id = String(user?.id || '').trim();
  if (!id || id === 'usr-admin-owner') return false;
  if (String(user?.role || '').trim().toUpperCase() === 'ADMIN') return false;
  if (SEED_UTILISATEURS_ID_SET.has(id)) return true;
  if (SEED_UTILISATEURS_PREFIXES.some((prefix) => id.startsWith(prefix))) return true;
  const email = String(user?.email || '').trim().toLowerCase();
  if (email === 'test@nayopro.pro') return true;
  const matricule = String(user?.matricule || '').trim().toUpperCase();
  if (matricule && SEED_DEMO_MATRICULES.has(matricule)) return true;
  return false;
}
