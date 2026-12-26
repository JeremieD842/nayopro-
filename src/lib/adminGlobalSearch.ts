import type {
  BillboardAd,
  ContactMessageRecord,
  ExpertProfile,
  InvoiceRecord,
  JobApplication,
  MachineryRental,
  MaterialOrder,
  ProblemRequest,
  QuoteRequest,
  ReportItem,
  SosAlert,
  SubscriptionPayment,
  UserAccount,
  WaitingDemand,
} from '../types.ts';

export type AdminSearchEntityKind =
  | 'membre'
  | 'devis'
  | 'facture'
  | 'commande'
  | 'candidature'
  | 'demande'
  | 'autre';

export type AdminSearchTargetMenu =
  | 'members'
  | 'quotes'
  | 'invoices'
  | 'orders-market'
  | 'demandes-photo'
  | 'subscriptions'
  | 'ads'
  | 'machinery'
  | 'security'
  | 'assistant'
  | 'dashboard';

export interface AdminGlobalSearchResult {
  key: string;
  id: string;
  kind: AdminSearchEntityKind;
  typeLabel: string;
  subTypeLabel?: string;
  name: string;
  reference: string;
  secondaryReferences?: string[];
  whatsapp?: string;
  quartier?: string;
  commune?: string;
  province?: string;
  subtitle?: string;
  status?: string;
  amountLabel?: string;
  createdAt?: string;
  targetMenu: AdminSearchTargetMenu;
  userId?: string;
  providerId?: string;
  matchedFields: string[];
  score: number;
  details: Array<{ label: string; value: string }>;
}

export interface AdminSearchDataset {
  users?: UserAccount[];
  providers?: ExpertProfile[];
  quotes?: QuoteRequest[];
  invoices?: InvoiceRecord[];
  materialOrders?: MaterialOrder[];
  cielOuvertOrders?: Array<Record<string, unknown>>;
  commerceOrders?: Array<Record<string, unknown>>;
  applications?: JobApplication[];
  problemRequests?: ProblemRequest[];
  waitingDemands?: WaitingDemand[];
  contactMessages?: ContactMessageRecord[];
  payments?: SubscriptionPayment[];
  billboardAds?: BillboardAd[];
  machineryRentals?: MachineryRental[];
  sosAlerts?: SosAlert[];
  reports?: ReportItem[];
  deletedBillboardAdIds?: string[];
  deletedUserIds?: string[];
}

export const SUPPORTED_NAYO_PREFIXES = [
  'CL',
  'EX',
  'VD',
  'FO',
  'EN',
  'CV',
  'DEV',
  'FAC',
  'DEM',
  'CMD',
  'COCMD',
  'COFAC',
  'REC',
  'LOC',
  'SOS',
  'TRC',
] as const;

/** Normalise une chaîne pour recherche tolérante : minuscules, sans accents, espaces unifiés */
export function normalizeSearchText(val?: string | null): string {
  if (!val) return '';
  return String(val)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u2010-\u2015\u2212\uFE63\uFF0D]/g, '-')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Normalise une référence/matricule en majuscules sans espaces */
export function normalizeRefToken(val?: string | null): string {
  if (!val) return '';
  return String(val)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[\u2010-\u2015\u2212\uFE63\uFF0D]/g, '-')
    .toUpperCase()
    .replace(/\s+/g, '')
    .trim();
}

/** Extrait les formes numériques normalisées d'un numéro WhatsApp/téléphone (avec ou sans +243 / 0) */
export function normalizePhoneVariants(raw?: string | null): string[] {
  if (!raw) return [];
  const digits = String(raw).replace(/\D/g, '');
  if (digits.length < 3) return [];
  const variants = new Set<string>([digits]);
  if (digits.startsWith('00243') && digits.length > 5) {
    const local = digits.slice(5);
    variants.add(`243${local}`);
    variants.add(local);
    variants.add(`0${local}`);
  } else if (digits.startsWith('243') && digits.length >= 9) {
    const local = digits.slice(3);
    variants.add(local);
    variants.add(`0${local}`);
  } else if (digits.startsWith('0') && digits.length >= 9) {
    const local = digits.slice(1);
    variants.add(local);
    variants.add(`243${local}`);
  } else if (digits.length >= 8 && digits.length <= 10 && !digits.startsWith('0')) {
    variants.add(`243${digits}`);
    variants.add(`0${digits}`);
  }
  return Array.from(variants);
}

/** Vérifie si un champ texte/WhatsApp correspond à une requête tolérante */
export function matchesTolerantQuery(fields: Array<string | undefined | null>, query: string): boolean {
  const cleanQ = normalizeSearchText(query);
  if (!cleanQ) return true;
  const qPhoneVariants = normalizePhoneVariants(query);
  const looksLikePhone = qPhoneVariants.length > 0 && /^[\d+\s().-]+$/.test(query.trim());

  const normFields = fields.map((f) => normalizeSearchText(f)).filter(Boolean);
  const compactRefQ = normalizeRefToken(query);

  if (looksLikePhone) {
    for (const f of fields) {
      const fVariants = normalizePhoneVariants(f);
      for (const qv of qPhoneVariants) {
        if (fVariants.some((fv) => fv.includes(qv))) {
          return true;
        }
      }
    }
  }

  const tokens = cleanQ.split(' ').filter(Boolean);
  return tokens.every((tok) => {
    const tokPhone = normalizePhoneVariants(tok);
    const tokLooksPhone = tokPhone.length > 0 && /^[\d+()-]+$/.test(tok) && tok.replace(/\D/g, '').length >= 4;
    if (normFields.some((nf) => nf.includes(tok))) return true;
    if (compactRefQ && fields.some((f) => normalizeRefToken(f).includes(normalizeRefToken(tok)))) return true;
    if (tokLooksPhone) {
      for (const f of fields) {
        const fVariants = normalizePhoneVariants(f);
        if (tokPhone.some((qv) => fVariants.some((fv) => fv.includes(qv)))) return true;
      }
    }
    return false;
  });
}

interface SearchCandidate {
  key: string;
  id: string;
  kind: AdminSearchEntityKind;
  typeLabel: string;
  subTypeLabel?: string;
  name: string;
  reference: string;
  secondaryReferences: string[];
  prefixAliases: string[];
  whatsapp: string;
  extraPhones: string[];
  quartier: string;
  commune: string;
  province: string;
  subtitle: string;
  extraText: string[];
  status?: string;
  amountLabel?: string;
  createdAt?: string;
  targetMenu: AdminSearchTargetMenu;
  userId?: string;
  providerId?: string;
  details: Array<{ label: string; value: string }>;
}

function scoreCandidate(candidate: SearchCandidate, rawQuery: string): { score: number; matchedFields: string[] } {
  const normQ = normalizeSearchText(rawQuery);
  if (!normQ) return { score: 0, matchedFields: [] };

  const refQ = normalizeRefToken(rawQuery);
  const queryPhoneVariants = normalizePhoneVariants(rawQuery);
  const isPureDigitsOrPhone = queryPhoneVariants.length > 0 && /^[\d+\s().-]+$/.test(rawQuery.trim());
  const tokens = normQ.split(' ').filter(Boolean);

  const primaryRef = normalizeRefToken(candidate.reference);
  const secondaryRefs = candidate.secondaryReferences.map(normalizeRefToken).filter(Boolean);
  const aliasRefs = candidate.prefixAliases.map(normalizeRefToken).filter(Boolean);
  const allRefs = [primaryRef, ...secondaryRefs, ...aliasRefs].filter(Boolean);
  const allPhones = [candidate.whatsapp, ...candidate.extraPhones].filter(Boolean);
  const allPhoneVariants = allPhones.flatMap((p) => normalizePhoneVariants(p));

  const nameNorm = normalizeSearchText(candidate.name);
  const quartierNorm = normalizeSearchText(candidate.quartier);
  const communeNorm = normalizeSearchText(candidate.commune);
  const provinceNorm = normalizeSearchText(candidate.province);
  const locationNorm = [quartierNorm, communeNorm, provinceNorm].filter(Boolean).join(' ');
  const subtitleNorm = normalizeSearchText(candidate.subtitle);
  const typeNorm = normalizeSearchText(`${candidate.typeLabel} ${candidate.subTypeLabel || ''}`);
  const extraNorm = candidate.extraText.map(normalizeSearchText).filter(Boolean).join(' ');

  const matched = new Set<string>();
  let score = 0;

  // 1. Correspondance directe référence / matricule / préfixe (la référence principale prime sur les références liées)
  if (refQ.length >= 2) {
    if (primaryRef) {
      if (primaryRef === refQ) {
        score = Math.max(score, 140);
        matched.add('Matricule / Référence');
      } else if (primaryRef.startsWith(refQ)) {
        score = Math.max(score, 118);
        matched.add('Préfixe / Référence');
      } else if (primaryRef.startsWith('NAYO-') && primaryRef.slice(5).startsWith(refQ)) {
        score = Math.max(score, 114);
        matched.add('Préfixe / Référence');
      } else if (primaryRef.includes(refQ)) {
        score = Math.max(score, 96);
        matched.add('Référence');
      }
    }

    for (const alias of aliasRefs) {
      if (alias === refQ || (refQ.startsWith('NAYO-') && alias === refQ.slice(5))) {
        score = Math.max(score, 106);
        matched.add('Préfixe / Référence');
      } else if (alias.startsWith(refQ) || (alias.startsWith('NAYO-') && alias.slice(5).startsWith(refQ))) {
        score = Math.max(score, 102);
        matched.add('Préfixe / Référence');
      }
    }

    for (const sec of secondaryRefs) {
      if (sec === refQ) {
        score = Math.max(score, 94);
        matched.add('Référence liée');
      } else if (sec.startsWith(refQ) || (sec.startsWith('NAYO-') && sec.slice(5).startsWith(refQ))) {
        score = Math.max(score, 84);
        matched.add('Référence liée');
      } else if (sec.includes(refQ)) {
        score = Math.max(score, 72);
        matched.add('Référence liée');
      }
    }
  }

  // 2. Correspondance WhatsApp / téléphone tolérante (+243, 0, espaces)
  if (queryPhoneVariants.length > 0 && (isPureDigitsOrPhone || rawQuery.replace(/\D/g, '').length >= 4)) {
    for (const qv of queryPhoneVariants) {
      if (qv.length < 3) continue;
      if (allPhoneVariants.some((fv) => fv === qv)) {
        score = Math.max(score, 115);
        matched.add('WhatsApp');
      } else if (allPhoneVariants.some((fv) => fv.endsWith(qv) || fv.startsWith(qv))) {
        score = Math.max(score, 92);
        matched.add('WhatsApp');
      } else if (allPhoneVariants.some((fv) => fv.includes(qv))) {
        score = Math.max(score, 80);
        matched.add('WhatsApp');
      }
    }
  }

  // 3. Correspondance Nom, Quartier/Commune, et multi-mots tolérants (accents / casse)
  if (tokens.length === 1) {
    const tok = tokens[0];
    if (nameNorm === tok) {
      score = Math.max(score, 110);
      matched.add('Nom');
    } else if (nameNorm.startsWith(tok) || nameNorm.split(' ').some((w) => w.startsWith(tok))) {
      score = Math.max(score, 90);
      matched.add('Nom');
    } else if (nameNorm.includes(tok)) {
      score = Math.max(score, 76);
      matched.add('Nom');
    }

    if (quartierNorm && quartierNorm.includes(tok)) {
      score = Math.max(score, 86);
      matched.add('Quartier');
    } else if (communeNorm && communeNorm.includes(tok)) {
      score = Math.max(score, 78);
      matched.add('Commune / Quartier');
    } else if (provinceNorm && provinceNorm.includes(tok)) {
      score = Math.max(score, 62);
      matched.add('Province');
    }

    if (subtitleNorm.includes(tok)) {
      score = Math.max(score, 66);
      matched.add('Détails');
    } else if (extraNorm.includes(tok) || typeNorm.includes(tok)) {
      score = Math.max(score, 58);
      matched.add('Détails');
    }
  } else {
    // Requête multi-mots : tous les mots doivent correspondre (nom + quartier, ou préfixe + nom, etc.)
    const tokenHits = tokens.every((tok) => {
      const tokRef = normalizeRefToken(tok);
      const tokPhone = normalizePhoneVariants(tok);
      const hitRef =
        tokRef.length >= 2 &&
        allRefs.some((r) => r.includes(tokRef) || (r.startsWith('NAYO-') && r.slice(5).startsWith(tokRef)));
      const hitPhone =
        tokPhone.length > 0 &&
        tok.replace(/\D/g, '').length >= 3 &&
        tokPhone.some((qv) => allPhoneVariants.some((fv) => fv.includes(qv)));
      const hitName = nameNorm.includes(tok);
      const hitLoc = locationNorm.includes(tok);
      const hitOther = subtitleNorm.includes(tok) || extraNorm.includes(tok) || typeNorm.includes(tok);
      if (hitRef) matched.add('Référence');
      if (hitPhone) matched.add('WhatsApp');
      if (hitName) matched.add('Nom');
      if (hitLoc) matched.add('Quartier');
      if (hitOther && !hitName && !hitLoc && !hitRef && !hitPhone) matched.add('Détails');
      return hitRef || hitPhone || hitName || hitLoc || hitOther;
    });

    if (tokenHits) {
      score = Math.max(score, 88);
    } else if (score < 80) {
      // Si la requête entière ne matche pas tous les mots et n'était pas un match téléphone/référence fort
      return { score: 0, matchedFields: [] };
    }
  }

  return { score, matchedFields: Array.from(matched) };
}

function getMemberSubTypeLabel(role?: string, accountCategory?: string, matricule?: string): string {
  const mat = normalizeRefToken(matricule);
  if (mat.startsWith('NAYO-EX')) return 'Expert';
  if (mat.startsWith('NAYO-VD')) return 'Vendeur';
  if (mat.startsWith('NAYO-FO')) return 'Fournisseur';
  if (mat.startsWith('NAYO-EN')) return 'Entreprise';
  if (mat.startsWith('NAYO-CV')) return 'Candidat / CV';
  if (mat.startsWith('NAYO-CL')) return 'Client';
  if (accountCategory === 'VENDEUR') return 'Vendeur';
  if (accountCategory === 'FOURNISSEUR') return 'Fournisseur';
  if (accountCategory === 'ENTREPRISE' || role === 'ENTREPRISE') return 'Entreprise';
  if (accountCategory === 'EXPERT' || role === 'PRESTATAIRE') return 'Expert';
  return 'Client';
}

function formatMoney(amount?: number, currency = 'CDF'): string | undefined {
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) return undefined;
  return `${Math.round(amount).toLocaleString('fr-FR')} ${currency}`;
}

export function searchAdminGlobalRecords(
  dataset: AdminSearchDataset,
  rawQuery: string,
  limit = 60
): AdminGlobalSearchResult[] {
  const trimmed = rawQuery.trim();
  if (!trimmed) return [];

  const deletedAdSet = new Set([
    'ad-patio-restaurant',
    'ad-1',
    'ad-2',
    'ad-pending-1',
    'ad-expired-1',
    'test-pub-proof-695231',
    ...(dataset.deletedBillboardAdIds || []),
  ]);
  const deletedUserSet = new Set(dataset.deletedUserIds || []);

  const candidates: SearchCandidate[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (c: SearchCandidate) => {
    if (!c.key || seenKeys.has(c.key)) return;
    seenKeys.add(c.key);
    candidates.push(c);
  };

  // 1. MEMBRES : fusion sans doublon entre users et providers
  const providersByUserId = new Map<string, ExpertProfile>();
  const providersById = new Map<string, ExpertProfile>();
  const providersByMatricule = new Map<string, ExpertProfile>();
  for (const p of dataset.providers || []) {
    if (!p || !p.id) continue;
    providersById.set(p.id, p);
    if (p.userId) providersByUserId.set(p.userId, p);
    const matKey = normalizeRefToken(p.matricule);
    if (matKey) providersByMatricule.set(matKey, p);
  }

  const coveredProviderIds = new Set<string>();
  const seenMemberMatricules = new Set<string>();

  for (const u of dataset.users || []) {
    if (!u || !u.id || u.role === 'ADMIN' || deletedUserSet.has(u.id)) continue;
    const matKey = normalizeRefToken(u.matricule);
    const linkedProvider =
      (u.providerId ? providersById.get(u.providerId) : undefined) ||
      providersByUserId.get(u.id) ||
      (matKey ? providersByMatricule.get(matKey) : undefined);

    if (linkedProvider?.id) coveredProviderIds.add(linkedProvider.id);

    const primaryRef = (u.matricule || linkedProvider?.matricule || u.jobMatricule || u.id).trim();
    const primaryRefKey = normalizeRefToken(primaryRef);
    if (primaryRefKey && primaryRefKey.startsWith('NAYO-') && seenMemberMatricules.has(primaryRefKey)) {
      continue;
    }
    if (primaryRefKey && primaryRefKey.startsWith('NAYO-')) {
      seenMemberMatricules.add(primaryRefKey);
    }

    const secondaryRefs = [linkedProvider?.matricule, u.jobMatricule, u.id]
      .filter((r): r is string => Boolean(r && normalizeRefToken(r) !== primaryRefKey));

    const name = u.name || linkedProvider?.name || 'Membre NAYOpro';
    const whatsapp = u.phone || linkedProvider?.phone || '';
    const extraPhones = [linkedProvider?.phone].filter((p): p is string => Boolean(p && p !== whatsapp));
    const quartier = u.quartier || linkedProvider?.quartier || '';
    const commune = u.commune || linkedProvider?.commune || '';
    const province = u.province || linkedProvider?.province || '';
    const subType = getMemberSubTypeLabel(u.role, linkedProvider?.accountCategory, primaryRef);

    const prefixAliases: string[] = [];
    if (subType === 'Client') prefixAliases.push('NAYO-CL', 'CL');
    if (subType === 'Expert') prefixAliases.push('NAYO-EX', 'EX');
    if (subType === 'Vendeur') prefixAliases.push('NAYO-VD', 'VD');
    if (subType === 'Fournisseur') prefixAliases.push('NAYO-FO', 'FO');
    if (subType === 'Entreprise') prefixAliases.push('NAYO-EN', 'EN');
    if (subType === 'Candidat / CV' || normalizeRefToken(u.jobMatricule).startsWith('NAYO-CV')) {
      prefixAliases.push('NAYO-CV', 'CV');
    }

    const details: Array<{ label: string; value: string }> = [
      { label: 'Type', value: `Membre — ${subType}` },
      { label: 'Nom', value: name },
      { label: 'Matricule', value: primaryRef },
    ];
    if (whatsapp) details.push({ label: 'WhatsApp', value: whatsapp });
    if (u.email) details.push({ label: 'Email', value: u.email });
    if (quartier || commune || province) {
      details.push({
        label: 'Localisation',
        value: [quartier, commune, province].filter(Boolean).join(' · '),
      });
    }
    if (linkedProvider?.profession) details.push({ label: 'Métier / Activité', value: linkedProvider.profession });
    details.push({ label: 'Statut', value: u.suspended ? 'Suspendu' : 'Actif' });

    pushUnique({
      key: `member:${u.id}`,
      id: u.id,
      kind: 'membre',
      typeLabel: 'Membre',
      subTypeLabel: subType,
      name,
      reference: primaryRef,
      secondaryReferences: secondaryRefs,
      prefixAliases,
      whatsapp,
      extraPhones,
      quartier,
      commune,
      province,
      subtitle: [subType, linkedProvider?.profession, u.email].filter(Boolean).join(' · '),
      extraText: [u.email || '', linkedProvider?.profession || '', linkedProvider?.description || '', u.avenue || ''],
      status: u.suspended ? 'Suspendu' : linkedProvider?.subscriptionStatus || 'Actif',
      createdAt: u.createdAt,
      targetMenu: 'members',
      userId: u.id,
      providerId: linkedProvider?.id,
      details,
    });
  }

  // Prestataires/entreprises orphelins (sans entrée correspondante dans users)
  for (const p of dataset.providers || []) {
    if (!p || !p.id || coveredProviderIds.has(p.id)) continue;
    const primaryRef = (p.matricule || p.id).trim();
    const primaryRefKey = normalizeRefToken(primaryRef);
    if (primaryRefKey && primaryRefKey.startsWith('NAYO-') && seenMemberMatricules.has(primaryRefKey)) {
      continue;
    }
    if (primaryRefKey && primaryRefKey.startsWith('NAYO-')) {
      seenMemberMatricules.add(primaryRefKey);
    }

    const subType = getMemberSubTypeLabel(undefined, p.accountCategory, primaryRef);
    const prefixAliases: string[] = [];
    if (subType === 'Expert') prefixAliases.push('NAYO-EX', 'EX');
    if (subType === 'Vendeur') prefixAliases.push('NAYO-VD', 'VD');
    if (subType === 'Fournisseur') prefixAliases.push('NAYO-FO', 'FO');
    if (subType === 'Entreprise') prefixAliases.push('NAYO-EN', 'EN');

    pushUnique({
      key: `member:provider:${p.id}`,
      id: p.id,
      kind: 'membre',
      typeLabel: 'Membre',
      subTypeLabel: subType,
      name: p.name || 'Prestataire NAYOpro',
      reference: primaryRef,
      secondaryReferences: [p.id].filter((id) => id !== primaryRef),
      prefixAliases,
      whatsapp: p.phone || '',
      extraPhones: [],
      quartier: p.quartier || '',
      commune: p.commune || '',
      province: p.province || '',
      subtitle: [subType, p.profession].filter(Boolean).join(' · '),
      extraText: [p.profession || '', p.description || ''],
      status: p.subscriptionStatus || 'Actif',
      createdAt: p.createdAt,
      targetMenu: 'members',
      userId: p.userId,
      providerId: p.id,
      details: [
        { label: 'Type', value: `Membre — ${subType}` },
        { label: 'Nom', value: p.name },
        { label: 'Matricule', value: primaryRef },
        ...(p.phone ? [{ label: 'WhatsApp', value: p.phone }] : []),
        { label: 'Localisation', value: [p.quartier, p.commune, p.province].filter(Boolean).join(' · ') || '—' },
        ...(p.profession ? [{ label: 'Métier', value: p.profession }] : []),
      ],
    });
  }

  // 2. DEVIS (NAYO-DEV)
  for (const q of dataset.quotes || []) {
    if (!q || !q.id) continue;
    const ref = (q.quoteNumber || q.id).trim();
    const linkedClient = (dataset.users || []).find((u) => u.id === q.clientId);
    const linkedProv = (dataset.providers || []).find((p) => p.id === q.providerId);
    const quartier = q.address || linkedClient?.quartier || linkedProv?.quartier || '';
    const commune = q.commune || linkedClient?.commune || '';
    pushUnique({
      key: `quote:${q.id}`,
      id: q.id,
      kind: 'devis',
      typeLabel: 'Devis',
      name: `${q.clientName} → ${q.providerName}`,
      reference: ref,
      secondaryReferences: [q.id, linkedClient?.matricule, linkedProv?.matricule].filter((x): x is string => Boolean(x)),
      prefixAliases: ['NAYO-DEV', 'DEV'],
      whatsapp: q.clientPhone || linkedClient?.phone || '',
      extraPhones: [linkedProv?.phone || ''].filter(Boolean),
      quartier,
      commune,
      province: linkedClient?.province || linkedProv?.province || 'Kinshasa',
      subtitle: [q.service, q.budgetCdf].filter(Boolean).join(' · '),
      extraText: [q.service || '', q.details || '', q.address || '', q.clientName || '', q.providerName || ''],
      status: q.status,
      amountLabel: q.budgetCdf,
      createdAt: q.createdAt,
      targetMenu: 'quotes',
      userId: q.clientId,
      providerId: q.providerId,
      details: [
        { label: 'Type', value: 'Devis (NAYO-DEV)' },
        { label: 'Référence', value: ref },
        { label: 'Client', value: q.clientName },
        { label: 'Prestataire', value: q.providerName },
        ...(q.clientPhone ? [{ label: 'WhatsApp client', value: q.clientPhone }] : []),
        { label: 'Service', value: q.service },
        { label: 'Quartier / Commune', value: [quartier, commune].filter(Boolean).join(' · ') || '—' },
        ...(q.budgetCdf ? [{ label: 'Budget estimé', value: q.budgetCdf }] : []),
        { label: 'Statut', value: q.status },
        ...(q.details ? [{ label: 'Détails', value: q.details }] : []),
      ],
    });
  }

  // 3. FACTURES (NAYO-FAC)
  for (const inv of dataset.invoices || []) {
    if (!inv || !inv.id) continue;
    const ref = (inv.invoiceNumber || inv.id).trim();
    const linkedClient = (dataset.users || []).find((u) => u.id === inv.clientId);
    const linkedProv = (dataset.providers || []).find((p) => p.id === inv.providerId);
    const quartier = linkedClient?.quartier || linkedProv?.quartier || '';
    const commune = linkedClient?.commune || linkedProv?.commune || '';
    const amountLabel = formatMoney(inv.amountCdf, inv.currency || 'CDF');
    pushUnique({
      key: `invoice:${inv.id}`,
      id: inv.id,
      kind: 'facture',
      typeLabel: 'Facture',
      name: `${inv.clientName} — ${inv.service}`,
      reference: ref,
      secondaryReferences: [inv.id, inv.clientMatricule, inv.providerMatricule, inv.quoteId].filter(
        (x): x is string => Boolean(x)
      ),
      prefixAliases: ['NAYO-FAC', 'FAC'],
      whatsapp: inv.clientPhone || '',
      extraPhones: [inv.providerPhone || ''].filter(Boolean),
      quartier,
      commune,
      province: linkedClient?.province || 'Kinshasa',
      subtitle: [inv.providerName, amountLabel, inv.paymentMethod].filter(Boolean).join(' · '),
      extraText: [inv.clientName, inv.providerName, inv.service, inv.description || '', inv.paymentMethod || ''],
      status: inv.disputeFlagged ? 'Litige' : inv.locked ? 'Verrouillée' : 'Active',
      amountLabel,
      createdAt: inv.createdAt,
      targetMenu: 'invoices',
      userId: inv.clientId,
      providerId: inv.providerId,
      details: [
        { label: 'Type', value: 'Facture officielle (NAYO-FAC)' },
        { label: 'Numéro facture', value: ref },
        { label: 'Client', value: `${inv.clientName}${inv.clientMatricule ? ` (${inv.clientMatricule})` : ''}` },
        ...(inv.clientPhone ? [{ label: 'WhatsApp client', value: inv.clientPhone }] : []),
        { label: 'Prestataire', value: `${inv.providerName}${inv.providerMatricule ? ` (${inv.providerMatricule})` : ''}` },
        ...(inv.providerPhone ? [{ label: 'WhatsApp prestataire', value: inv.providerPhone }] : []),
        { label: 'Service', value: inv.service },
        ...(quartier || commune ? [{ label: 'Quartier / Commune', value: [quartier, commune].filter(Boolean).join(' · ') }] : []),
        ...(amountLabel ? [{ label: 'Montant', value: amountLabel }] : []),
        { label: 'Paiement', value: inv.paymentMethod || '—' },
        ...(inv.description ? [{ label: 'Description', value: inv.description }] : []),
      ],
    });
  }

  // 4. COMMANDES (materialOrders NAYO-CMD, cielOuvertOrders NAYO-COCMD, commerceOrders)
  for (const ord of dataset.materialOrders || []) {
    if (!ord || !ord.id) continue;
    const ref = (ord.orderNumber || ord.id).trim();
    const amountLabel = formatMoney(ord.totalCdf, 'CDF');
    pushUnique({
      key: `order:material:${ord.id}`,
      id: ord.id,
      kind: 'commande',
      typeLabel: 'Commande',
      subTypeLabel: 'Matériaux',
      name: `${ord.clientName} — ${ord.materialName}`,
      reference: ref,
      secondaryReferences: [ord.id, ord.clientMatricule].filter((x): x is string => Boolean(x)),
      prefixAliases: ['NAYO-CMD', 'CMD'],
      whatsapp: ord.clientPhone || '',
      extraPhones: [],
      quartier: ord.commune || '',
      commune: ord.commune || '',
      province: ord.province || 'Kinshasa',
      subtitle: [`Qté ${ord.quantity}`, amountLabel, ord.status].filter(Boolean).join(' · '),
      extraText: [ord.materialName, ord.commune || '', ord.province || ''],
      status: ord.status,
      amountLabel,
      createdAt: ord.createdAt,
      targetMenu: 'orders-market',
      userId: ord.clientId,
      details: [
        { label: 'Type', value: 'Commande Matériaux (NAYO-CMD)' },
        { label: 'Référence', value: ref },
        { label: 'Client', value: `${ord.clientName}${ord.clientMatricule ? ` (${ord.clientMatricule})` : ''}` },
        ...(ord.clientPhone ? [{ label: 'WhatsApp client', value: ord.clientPhone }] : []),
        { label: 'Produit', value: `${ord.materialName} (Qté : ${ord.quantity})` },
        { label: 'Commune / Province', value: [ord.commune, ord.province].filter(Boolean).join(' · ') || '—' },
        ...(amountLabel ? [{ label: 'Total', value: amountLabel }] : []),
        { label: 'Statut', value: ord.status },
      ],
    });
  }

  for (const co of dataset.cielOuvertOrders || []) {
    const id = String(co?.id || '');
    if (!id) continue;
    const ref = String(co.orderNumber || co.invoiceNumber || id);
    const buyerName = String(co.buyerName || co.clientName || 'Acheteur Ciel Ouvert');
    const sellerName = String(co.sellerName || '');
    const productName = String(co.productName || co.title || 'Commande Ciel Ouvert');
    pushUnique({
      key: `order:ciel:${id}`,
      id,
      kind: 'commande',
      typeLabel: 'Commande',
      subTypeLabel: 'Ciel Ouvert',
      name: `${buyerName} — ${productName}`,
      reference: ref,
      secondaryReferences: [String(co.invoiceNumber || ''), String(co.buyerMatricule || ''), String(co.sellerMatricule || '')].filter(Boolean),
      prefixAliases: ['NAYO-COCMD', 'COCMD', 'NAYO-COFAC', 'COFAC', 'CMD'],
      whatsapp: String(co.buyerPhone || co.clientPhone || ''),
      extraPhones: [String(co.sellerPhone || '')].filter(Boolean),
      quartier: String(co.quartier || co.deliveryAddress || ''),
      commune: String(co.commune || ''),
      province: String(co.province || 'Kinshasa'),
      subtitle: [sellerName, String(co.status || '')].filter(Boolean).join(' · '),
      extraText: [productName, sellerName, buyerName],
      status: String(co.status || ''),
      createdAt: String(co.createdAt || ''),
      targetMenu: 'orders-market',
      details: [
        { label: 'Type', value: 'Commande Ciel Ouvert' },
        { label: 'Référence', value: ref },
        { label: 'Acheteur', value: buyerName },
        ...(sellerName ? [{ label: 'Vendeur', value: sellerName }] : []),
        { label: 'Article', value: productName },
        ...(co.buyerPhone ? [{ label: 'WhatsApp', value: String(co.buyerPhone) }] : []),
        { label: 'Statut', value: String(co.status || '—') },
      ],
    });
  }

  for (const com of dataset.commerceOrders || []) {
    const id = String(com?.id || '');
    if (!id) continue;
    const ref = String(com.orderNumber || id);
    const buyerName = String(com.buyerName || com.clientName || 'Acheteur Marché');
    const productName = String(com.productTitle || com.productName || 'Commande Marché');
    pushUnique({
      key: `order:commerce:${id}`,
      id,
      kind: 'commande',
      typeLabel: 'Commande',
      subTypeLabel: 'Marché',
      name: `${buyerName} — ${productName}`,
      reference: ref,
      secondaryReferences: [id, String(com.buyerMatricule || ''), String(com.sellerMatricule || '')].filter(Boolean),
      prefixAliases: ['NAYO-CMD', 'CMD'],
      whatsapp: String(com.buyerPhone || ''),
      extraPhones: [String(com.sellerPhone || '')].filter(Boolean),
      quartier: String(com.quartier || com.deliveryAddress || ''),
      commune: String(com.commune || ''),
      province: String(com.province || 'Kinshasa'),
      subtitle: [String(com.sellerName || ''), String(com.status || '')].filter(Boolean).join(' · '),
      extraText: [productName, buyerName, String(com.sellerName || '')],
      status: String(com.status || ''),
      createdAt: String(com.createdAt || ''),
      targetMenu: 'orders-market',
      details: [
        { label: 'Type', value: 'Commande Marché' },
        { label: 'Référence', value: ref },
        { label: 'Acheteur', value: buyerName },
        { label: 'Produit', value: productName },
        ...(com.buyerPhone ? [{ label: 'WhatsApp', value: String(com.buyerPhone) }] : []),
        { label: 'Statut', value: String(com.status || '—') },
      ],
    });
  }

  // 5. CANDIDATURES / CV (NAYO-CV)
  for (const app of dataset.applications || []) {
    if (!app || !app.id) continue;
    const ref = (app.matricule || app.id).trim();
    pushUnique({
      key: `application:${app.id}`,
      id: app.id,
      kind: 'candidature',
      typeLabel: 'Candidature / CV',
      name: app.fullName || 'Candidat',
      reference: ref,
      secondaryReferences: [app.id].filter((id) => id !== ref),
      prefixAliases: ['NAYO-CV', 'CV'],
      whatsapp: app.whatsapp || '',
      extraPhones: [],
      quartier: app.commune || '',
      commune: app.commune || '',
      province: app.province || 'Kinshasa',
      subtitle: [app.jobTitle, app.companyName].filter(Boolean).join(' · '),
      extraText: [app.skills || '', app.presentation || '', app.jobTitle || '', app.companyName || '', app.email || ''],
      status: app.status,
      createdAt: app.createdAt,
      targetMenu: 'members',
      details: [
        { label: 'Type', value: 'Candidature / CV (NAYO-CV)' },
        { label: 'Matricule CV', value: ref },
        { label: 'Candidat', value: app.fullName },
        ...(app.whatsapp ? [{ label: 'WhatsApp', value: app.whatsapp }] : []),
        ...(app.email ? [{ label: 'Email', value: app.email }] : []),
        { label: 'Poste visé', value: `${app.jobTitle} — ${app.companyName}` },
        { label: 'Quartier / Commune', value: [app.commune, app.province].filter(Boolean).join(' · ') || '—' },
        ...(app.skills ? [{ label: 'Compétences', value: app.skills }] : []),
        { label: 'Statut', value: app.status },
      ],
    });
  }

  // 6. DEMANDES PHOTO PROBLÈME (NAYO-DEM) & DEMANDES EN ATTENTE
  for (const reqItem of dataset.problemRequests || []) {
    if (!reqItem || !reqItem.id) continue;
    const ref = (reqItem.requestNumber || reqItem.id).trim();
    const clientDisplay = reqItem.clientName || reqItem.userName || 'Client';
    pushUnique({
      key: `demand:problem:${reqItem.id}`,
      id: reqItem.id,
      kind: 'demande',
      typeLabel: 'Demande',
      subTypeLabel: 'Photo Problème',
      name: clientDisplay,
      reference: ref,
      secondaryReferences: [reqItem.id, reqItem.clientMatricule, reqItem.userMatricule, reqItem.assignedProviderMatricule].filter(
        (x): x is string => Boolean(x && x !== ref)
      ),
      prefixAliases: ['NAYO-DEM', 'DEM'],
      whatsapp: reqItem.whatsapp || '',
      extraPhones: [],
      quartier: reqItem.commune || '',
      commune: reqItem.commune || '',
      province: reqItem.province || 'Kinshasa',
      subtitle: [reqItem.departmentLabel, reqItem.description?.slice(0, 70)].filter(Boolean).join(' · '),
      extraText: [reqItem.description || '', reqItem.departmentLabel || '', reqItem.adminNote || '', reqItem.assignedProviderName || ''],
      status: reqItem.status,
      createdAt: reqItem.createdAt,
      targetMenu: 'demandes-photo',
      userId: reqItem.clientUserId || reqItem.userId,
      details: [
        { label: 'Type', value: 'Demande Photo Problème (NAYO-DEM)' },
        { label: 'Référence', value: ref },
        { label: 'Client', value: clientDisplay },
        ...(reqItem.whatsapp ? [{ label: 'WhatsApp', value: reqItem.whatsapp }] : []),
        { label: 'Quartier / Commune', value: [reqItem.commune, reqItem.province].filter(Boolean).join(' · ') || '—' },
        ...(reqItem.departmentLabel ? [{ label: 'Département', value: reqItem.departmentLabel }] : []),
        { label: 'Description', value: reqItem.description || '—' },
        { label: 'Statut', value: reqItem.status },
      ],
    });
  }

  for (const wd of dataset.waitingDemands || []) {
    if (!wd || !wd.id) continue;
    const ref = wd.id.toUpperCase().startsWith('NAYO-') ? wd.id : wd.id;
    pushUnique({
      key: `demand:waiting:${wd.id}`,
      id: wd.id,
      kind: 'demande',
      typeLabel: 'Demande',
      subTypeLabel: 'En attente',
      name: wd.userName || 'Demandeur',
      reference: ref,
      secondaryReferences: [wd.userMatricule].filter((x): x is string => Boolean(x)),
      prefixAliases: ['NAYO-DEM', 'DEM'],
      whatsapp: wd.userPhone || '',
      extraPhones: [],
      quartier: wd.commune || '',
      commune: wd.commune || '',
      province: wd.province || 'Kinshasa',
      subtitle: [wd.service, wd.query].filter(Boolean).join(' · '),
      extraText: [wd.service || '', wd.query || ''],
      status: wd.status,
      createdAt: wd.createdAt,
      targetMenu: 'demandes-photo',
      userId: wd.userId,
      details: [
        { label: 'Type', value: 'Demande en attente' },
        { label: 'Référence', value: ref },
        { label: 'Demandeur', value: `${wd.userName}${wd.userMatricule ? ` (${wd.userMatricule})` : ''}` },
        ...(wd.userPhone ? [{ label: 'WhatsApp', value: wd.userPhone }] : []),
        { label: 'Service recherché', value: wd.service },
        { label: 'Quartier / Commune', value: [wd.commune, wd.province].filter(Boolean).join(' · ') || '—' },
        { label: 'Message', value: wd.query },
        { label: 'Statut', value: wd.status },
      ],
    });
  }

  for (const cm of dataset.contactMessages || []) {
    if (!cm || !cm.id) continue;
    pushUnique({
      key: `contact:${cm.id}`,
      id: cm.id,
      kind: 'demande',
      typeLabel: 'Contact',
      subTypeLabel: 'Message direct',
      name: cm.name || 'Contact NAYOpro',
      reference: cm.messageNumber || cm.id,
      secondaryReferences: [cm.id],
      prefixAliases: ['NAYO-CT', 'CT'],
      whatsapp: cm.phone || '',
      extraPhones: [],
      quartier: cm.commune || '',
      commune: cm.commune || '',
      province: 'Kinshasa',
      subtitle: [cm.subject, cm.message].filter(Boolean).join(' · '),
      extraText: [cm.subject || '', cm.message || '', cm.email || ''],
      status: cm.status,
      createdAt: cm.createdAt,
      targetMenu: 'assistant',
      userId: cm.clientUserId,
      details: [
        { label: 'Type', value: 'Message contact direct' },
        { label: 'Référence', value: cm.messageNumber || cm.id },
        { label: 'Client', value: cm.name },
        ...(cm.phone ? [{ label: 'Téléphone / WhatsApp', value: cm.phone }] : []),
        ...(cm.email ? [{ label: 'Email', value: cm.email }] : []),
        { label: 'Objet', value: cm.subject },
        { label: 'Commune', value: cm.commune || '—' },
        { label: 'Message', value: cm.message },
        { label: 'Statut', value: cm.status },
      ],
    });
  }

  // 7. AUTRES ÉLÉMENTS AUTORISÉS (Paiements, Publicités, Locations engins, SOS, Signalements)
  for (const pay of dataset.payments || []) {
    if (!pay || !pay.id) continue;
    const ref = (pay.receiptCode || pay.transactionRef || pay.id).trim();
    const amountLabel = formatMoney(pay.amountCdf, pay.currency || 'CDF');
    pushUnique({
      key: `payment:${pay.id}`,
      id: pay.id,
      kind: 'autre',
      typeLabel: 'Autre',
      subTypeLabel: 'Paiement',
      name: pay.providerName || 'Paiement NAYOpro',
      reference: ref,
      secondaryReferences: [pay.transactionRef, pay.id].filter((x): x is string => Boolean(x && x !== ref)),
      prefixAliases: ['NAYO-REC', 'REC'],
      whatsapp: '',
      extraPhones: [],
      quartier: '',
      commune: '',
      province: '',
      subtitle: [pay.operator, amountLabel, pay.status].filter(Boolean).join(' · '),
      extraText: [pay.operator, pay.transactionRef || '', pay.receiptCode || ''],
      status: pay.status,
      amountLabel,
      createdAt: pay.createdAt,
      targetMenu: 'subscriptions',
      providerId: pay.providerId,
      details: [
        { label: 'Type', value: 'Paiement / Reçu' },
        { label: 'Reçu', value: ref },
        { label: 'Membre / Compte', value: pay.providerName },
        { label: 'Opérateur', value: pay.operator },
        { label: 'Référence transaction', value: pay.transactionRef || '—' },
        ...(amountLabel ? [{ label: 'Montant', value: amountLabel }] : []),
        { label: 'Statut', value: pay.status },
      ],
    });
  }

  for (const ad of dataset.billboardAds || []) {
    if (!ad || !ad.id || deletedAdSet.has(ad.id) || ad.id.startsWith('test-pub-proof')) continue;
    const displayName = ad.nomSociete || ad.providerName || ad.nomCompte || ad.title;
    pushUnique({
      key: `ad:${ad.id}`,
      id: ad.id,
      kind: 'autre',
      typeLabel: 'Autre',
      subTypeLabel: 'Publicité',
      name: `${displayName} — ${ad.title}`,
      reference: ad.id,
      secondaryReferences: [ad.transactionRef].filter((x): x is string => Boolean(x)),
      prefixAliases: ['PUB', 'AD'],
      whatsapp: ad.numeroWhatsapp || ad.whatsappLink || '',
      extraPhones: [],
      quartier: ad.providerCommune || ad.targetCommune || '',
      commune: ad.providerCommune || ad.targetCommune || '',
      province: ad.providerProvince || ad.targetProvince || 'Kinshasa',
      subtitle: [ad.mediaType === 'VIDEO' ? 'Vidéo' : 'Photo', ad.status, typeof ad.vues === 'number' ? `${ad.vues} vues` : '']
        .filter(Boolean)
        .join(' · '),
      extraText: [ad.title || '', ad.description || '', ad.providerName || '', ad.nomSociete || ''],
      status: ad.status,
      createdAt: ad.createdAt || ad.dateCreation,
      targetMenu: 'ads',
      details: [
        { label: 'Type', value: 'Publicité Panneau' },
        { label: 'Identifiant', value: ad.id },
        { label: 'Annonceur', value: displayName },
        { label: 'Titre', value: ad.title },
        { label: 'Type média', value: ad.mediaType || 'PHOTO' },
        ...(ad.numeroWhatsapp || ad.whatsappLink ? [{ label: 'WhatsApp', value: ad.numeroWhatsapp || ad.whatsappLink || '' }] : []),
        { label: 'Zone', value: [ad.providerCommune, ad.providerProvince].filter(Boolean).join(' · ') || '—' },
        { label: 'Statut', value: ad.status },
      ],
    });
  }

  for (const loc of dataset.machineryRentals || []) {
    if (!loc || !loc.id) continue;
    const ref = (loc.rentalNumber || loc.id).trim();
    const amountLabel = formatMoney(loc.totalCdf, 'CDF');
    pushUnique({
      key: `rental:${loc.id}`,
      id: loc.id,
      kind: 'autre',
      typeLabel: 'Autre',
      subTypeLabel: 'Location Engin',
      name: `${loc.clientName} — ${loc.machineryName}`,
      reference: ref,
      secondaryReferences: [loc.id, loc.clientMatricule].filter((x): x is string => Boolean(x)),
      prefixAliases: ['NAYO-LOC', 'LOC'],
      whatsapp: loc.clientPhone || '',
      extraPhones: [],
      quartier: loc.commune || '',
      commune: loc.commune || '',
      province: loc.province || 'Kinshasa',
      subtitle: [`${loc.totalDays} jour(s)`, amountLabel, loc.status].filter(Boolean).join(' · '),
      extraText: [loc.machineryName, loc.notes || '', loc.clientName],
      status: loc.status,
      amountLabel,
      createdAt: loc.createdAt,
      targetMenu: 'machinery',
      userId: loc.clientUserId,
      details: [
        { label: 'Type', value: 'Location Engin (NAYO-LOC)' },
        { label: 'Référence', value: ref },
        { label: 'Client', value: `${loc.clientName}${loc.clientMatricule ? ` (${loc.clientMatricule})` : ''}` },
        ...(loc.clientPhone ? [{ label: 'WhatsApp', value: loc.clientPhone }] : []),
        { label: 'Engin', value: loc.machineryName },
        { label: 'Période', value: `${loc.startDate} → ${loc.endDate} (${loc.totalDays} j)` },
        { label: 'Commune / Province', value: [loc.commune, loc.province].filter(Boolean).join(' · ') || '—' },
        ...(amountLabel ? [{ label: 'Total', value: amountLabel }] : []),
        { label: 'Statut', value: loc.status },
      ],
    });
  }

  for (const sos of dataset.sosAlerts || []) {
    if (!sos || !sos.id) continue;
    const ref = (sos.sosNumber || sos.id).trim();
    pushUnique({
      key: `sos:${sos.id}`,
      id: sos.id,
      kind: 'autre',
      typeLabel: 'Autre',
      subTypeLabel: 'Alerte SOS',
      name: sos.userName || 'Alerte SOS',
      reference: ref,
      secondaryReferences: [sos.id, sos.userMatricule, sos.counterpartMatricule, sos.quoteOrInvoiceRef].filter(
        (x): x is string => Boolean(x && x !== ref)
      ),
      prefixAliases: ['NAYO-SOS', 'SOS'],
      whatsapp: sos.userPhone || '',
      extraPhones: [sos.counterpartPhone || ''].filter(Boolean),
      quartier: sos.quartier || sos.avenue || '',
      commune: sos.commune || '',
      province: sos.province || 'Kinshasa',
      subtitle: [sos.service || sos.reason, sos.status].filter(Boolean).join(' · '),
      extraText: [sos.service || '', sos.reason || '', sos.counterpartName || ''],
      status: sos.status,
      createdAt: sos.createdAt,
      targetMenu: 'security',
      userId: sos.userId,
      details: [
        { label: 'Type', value: 'Alerte SOS (NAYO-SOS)' },
        { label: 'Référence', value: ref },
        { label: 'Demandeur', value: `${sos.userName}${sos.userMatricule ? ` (${sos.userMatricule})` : ''}` },
        ...(sos.userPhone ? [{ label: 'WhatsApp', value: sos.userPhone }] : []),
        { label: 'Motif / Service', value: [sos.service, sos.reason].filter(Boolean).join(' — ') || '—' },
        { label: 'Quartier / Commune', value: [sos.quartier, sos.commune, sos.province].filter(Boolean).join(' · ') || '—' },
        { label: 'Statut', value: sos.status },
      ],
    });
  }

  for (const rep of dataset.reports || []) {
    if (!rep || !rep.id) continue;
    const targetDisplay = rep.reportedUserName || rep.providerName || rep.targetId;
    const targetMat = rep.reportedUserMatricule || '';
    pushUnique({
      key: `report:${rep.id}`,
      id: rep.id,
      kind: 'autre',
      typeLabel: 'Autre',
      subTypeLabel: 'Signalement',
      name: `${targetDisplay} (signalé par ${rep.reporterName})`,
      reference: rep.id,
      secondaryReferences: [targetMat, rep.reporterMatricule].filter((x): x is string => Boolean(x)),
      prefixAliases: ['SIG', 'REPORT'],
      whatsapp: rep.reporterPhone || '',
      extraPhones: [],
      quartier: '',
      commune: '',
      province: '',
      subtitle: [rep.reason, rep.status].filter(Boolean).join(' · '),
      extraText: [rep.reason || '', targetDisplay, rep.reporterName, rep.providerName || ''],
      status: rep.status,
      createdAt: rep.createdAt,
      targetMenu: 'security',
      userId: rep.reportedUserId || rep.reporterUserId,
      providerId: rep.providerId,
      details: [
        { label: 'Type', value: 'Signalement' },
        { label: 'Identifiant', value: rep.id },
        { label: 'Cible', value: `${targetDisplay}${targetMat ? ` (${targetMat})` : ''}` },
        { label: 'Auteur', value: `${rep.reporterName}${rep.reporterMatricule ? ` (${rep.reporterMatricule})` : ''}` },
        { label: 'Motif', value: rep.reason },
        { label: 'Statut', value: rep.status },
      ],
    });
  }

  const scored: AdminGlobalSearchResult[] = [];
  for (const c of candidates) {
    const { score, matchedFields } = scoreCandidate(c, trimmed);
    if (score > 0) {
      scored.push({
        key: c.key,
        id: c.id,
        kind: c.kind,
        typeLabel: c.typeLabel,
        subTypeLabel: c.subTypeLabel,
        name: c.name,
        reference: c.reference,
        secondaryReferences: c.secondaryReferences.length > 0 ? c.secondaryReferences : undefined,
        whatsapp: c.whatsapp || undefined,
        quartier: c.quartier || undefined,
        commune: c.commune || undefined,
        province: c.province || undefined,
        subtitle: c.subtitle || undefined,
        status: c.status,
        amountLabel: c.amountLabel,
        createdAt: c.createdAt,
        targetMenu: c.targetMenu,
        userId: c.userId,
        providerId: c.providerId,
        matchedFields,
        score,
        details: c.details,
      });
    }
  }

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    const tb = Date.parse(b.createdAt || '') || 0;
    const ta = Date.parse(a.createdAt || '') || 0;
    if (tb !== ta) return tb - ta;
    return a.name.localeCompare(b.name, 'fr');
  });

  return scored.slice(0, Math.max(1, Math.min(200, limit)));
}
