/**
 * ASSISTANT NAYOpro - Connaît les rubriques publiques du site,
 * ne divulgue JAMAIS la sécurité, n'invente AUCUN prix, et protège la vie privée.
 */

export const ASSISTANT_REPORT_STORAGE_KEY = 'nayopro_assistant_report_v1';
export const ASSISTANT_REPORT_UPDATED_EVENT = 'nayopro_assistant_report_updated';
const ASSISTANT_REPORT_MAX_ENTRIES = 300;
const ASSISTANT_TEXT_MAX_LEN = 160;

export const SUJETS_INTERDITS: readonly string[] = [
  'admin',
  'administrateur',
  'boss',
  'fondateur',
  'dimbele',
  'firestore',
  'firebase',
  'règles',
  'regles',
  'rules',
  'mot de passe',
  'password',
  'mdp',
  'code secret',
  'code admin',
  'code boss',
  'serveur',
  'server',
  'backend',
  'endpoint',
  'faille',
  'vulnérabilité',
  'vulnerabilite',
  'vulnerability',
  'exploit',
  'backdoor',
  'injection',
  'xss',
  'csrf',
  'hack',
  'hacker',
  'pirat',
  'sécurité',
  'securite',
  'protection',
  'code source',
  'github',
  'clé',
  'cle',
  'api key',
  'apikey',
  'api_key',
  'resend',
  'secret',
  'token',
  'jwt',
  'cookie',
  'hash',
  '.env',
  'env',
  'credentials',
  'identifiant',
  'identifiants',
  'base de données',
  'base de donnees',
  'database',
  'sql',
  'ssh',
  'ftp',
  'config',
  'uid',
  'uids',
];

export const CONNAISSANCES_SITE: Record<string, string> = {
  inscrire:
    "Pour t'inscrire, clique sur Inscription, remplis les informations demandées, choisis ton rôle et ta langue, puis accepte les conditions.",
  payer:
    "Pour les paiements, utilise uniquement les moyens officiels affichés dans l'application. Après paiement, un reçu est généré. Pour tout montant ou tarif actualisé, consulte la bande d'annonces actualisée et les tarifs affichés dans l'application.",
  livre:
    "Dans la Bibliothèque, tu peux rechercher un livre, consulter ses vues publiques, l'acheter et le lire directement sur NAYOpro.",
  vendeur:
    "L'espace Vendeurs permet de présenter et vendre des produits avec suivi sécurisé. Pour devenir vendeur, inscris-toi avec le rôle Vendeur et complète la vérification demandée.",
  expert:
    "La rubrique Experts regroupe des professionnels vérifiés pour t'accompagner sur tes besoins et projets. Tu peux consulter leurs profils ou t'inscrire comme Expert.",
  marche:
    "Dans Marchés et Ciel Ouvert, tu peux parcourir les produits, matériaux, équipements en location et boutiques disponibles par zone. Les montants affichés sont ceux de l'application.",
  publier:
    "Pour publier une annonce par ville, ouvre ton compte, clique sur Publier, remplis les détails et valide selon les modalités affichées dans l'application. Vidéo max 2 minutes.",
  communaute:
    'Dans Communauté, tu peux rejoindre un groupe, publier, commenter et trouver un partenaire.',
  panneau:
    'Le livre le plus lu du trimestre peut être mis en avant sur le Panneau Publicitaire + NAYOpro TV selon les règles affichées sur la plateforme.',
  langue:
    "Avant d'entrer, tu choisis ta langue. À l'intérieur de la plateforme, le Français et l'Anglais sont disponibles.",
};

const CONNAISSANCES_SITE_EN: Record<string, string> = {
  inscrire:
    'To register, click Sign Up, fill in the requested details, choose your role and language, and accept the terms.',
  payer:
    'For payments, use only the official methods shown in the app. After payment, a receipt is generated. For any current amount or rate, check the updated announcement banner and the rates displayed in the app.',
  livre:
    'In the Library, you can search for a book, view its public view count, buy it, and read it directly on NAYOpro.',
  vendeur:
    'The Sellers area lets you showcase and sell products with secure tracking. To become a seller, register with the Seller role and complete the required verification.',
  expert:
    'The Experts section lists verified professionals ready to help with your needs and projects. You can browse their profiles or register as an Expert.',
  marche:
    'In Markets and Open Market, you can browse products, materials, equipment rentals, and shops by area. Displayed amounts are always the live ones in the app.',
  publier:
    'To publish an ad by city, open your account, click Publish, fill in the details, and proceed using the live options displayed in the app. Video max 2 minutes.',
  communaute:
    'In Community, you can join a group, post, comment, and find a partner.',
  panneau:
    'The most-read book of the quarter can be featured on the Billboard + NAYOpro TV according to the platform rules.',
  langue:
    'Before entering, you choose your language. Inside the platform, French and English are available.',
};

const KEYWORD_ALIASES: Record<string, readonly string[]> = {
  inscrire: ['inscrire', 'inscription', 'register', 'sign up', 'signup', 'compte', 'account', 'creer un compte'],
  payer: ['payer', 'paiement', 'paiements', 'pay', 'payment', 'payments', 'recu', 'receipt', 'mobile money', 'm-pesa', 'airtel', 'orange money'],
  livre: ['livre', 'livres', 'bibliotheque', 'vue', 'vues', 'book', 'books', 'library', 'view', 'views', 'lire'],
  vendeur: ['vendeur', 'vendeurs', 'vendre', 'boutique', 'boutiques', 'seller', 'sellers', 'sell', 'shop', 'fournisseur', 'fournisseurs'],
  expert: ['expert', 'experts', 'prestataire', 'prestataires', 'professionnel', 'artisan', 'specialiste', 'specialist', 'technician'],
  marche: ['marche', 'marches', 'market', 'markets', 'ciel ouvert', 'location', 'engin', 'engins', 'materiaux', 'materiel', 'produit', 'produits'],
  publier: ['publier', 'publication', 'ville', 'affiche', 'video', 'publish', 'post', 'city', 'ad', 'publicite'],
  communaute: ['communaute', 'groupe', 'groupes', 'partenaire', 'community', 'group', 'groups', 'partner'],
  panneau: ['panneau', 'trimestre', 'nayo tv', 'nayopro tv', 'billboard', 'quarter'],
  langue: ['langue', 'langues', 'francais', 'anglais', 'language', 'languages', 'french', 'english'],
};

const PRICING_KEYWORDS: readonly string[] = [
  'prix',
  'price',
  'prices',
  'pricing',
  'tarif',
  'tarifs',
  'rate',
  'rates',
  'montant',
  'montants',
  'amount',
  'amounts',
  'combien',
  'cout',
  'coût',
  'cost',
  'frais',
  'fee',
  'fees',
  'abonnement',
  'abonnements',
  'subscription',
  'ancien prix',
  'old price',
  'commission',
  'pourcentage',
  'cdf',
  'usd',
  'eur',
  'fc',
];

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function isForbiddenAssistantTopic(question: string): boolean {
  const qRaw = String(question || '').toLowerCase();
  const qNorm = normalizeText(question || '');
  return SUJETS_INTERDITS.some((mot) => {
    const mRaw = mot.toLowerCase();
    const mNorm = normalizeText(mot);
    if (mNorm.length <= 4) {
      const re = new RegExp(`\\b${escapeRegex(mNorm)}\\b`, 'i');
      return re.test(qNorm) || re.test(qRaw);
    }
    return qRaw.includes(mRaw) || qNorm.includes(mNorm);
  });
}

export function getForbiddenAssistantReply(langue: string = 'fr'): string {
  return langue === 'en'
    ? 'For this question, please contact the Administrator.'
    : "Pour cette question, contactez l'Administrateur.";
}

export function isPricingQuestion(question: string): boolean {
  const raw = String(question || '');
  if (/[\$€]/.test(raw)) return true;
  const qNorm = normalizeText(raw);
  return PRICING_KEYWORDS.some((kw) => {
    const kNorm = normalizeText(kw);
    if (kNorm.length <= 4) {
      const re = new RegExp(`\\b${escapeRegex(kNorm)}\\b`, 'i');
      return re.test(qNorm);
    }
    return qNorm.includes(kNorm);
  });
}

export function getPricingRedirectReply(langue: string = 'fr'): string {
  return langue === 'en'
    ? 'For any current amount or pricing, please check the updated announcement banner and the rates displayed in the NAYOpro app. No old prices are quoted here.'
    : "Pour tout montant ou tarif actualisé, consultez la bande d'annonces actualisée et les tarifs affichés dans l'application NAYOpro. Aucun ancien prix n'est communiqué ici.";
}

export function hasPriceAmount(text: string): boolean {
  const s = String(text || '');
  if (/\b\d[\d\s.,]*\s*(?:fc|cdf|usd|eur|francs?|dollars?|euros?)\b/i.test(s)) return true;
  if (/\d\s*[\$€]|[\$€]\s*\d/.test(s)) return true;
  if (/\b(?:80|20|15|100)\s*%/.test(s)) return true;
  return false;
}

export function matchSiteKnowledgeKey(question: string): string | null {
  const qNorm = normalizeText(question || '');
  for (const key of Object.keys(CONNAISSANCES_SITE)) {
    const aliases = KEYWORD_ALIASES[key] || [key];
    if (
      aliases.some((alias) => {
        const aNorm = normalizeText(alias);
        if (aNorm.length <= 3) {
          return new RegExp(`\\b${escapeRegex(aNorm)}\\b`, 'i').test(qNorm);
        }
        return qNorm.includes(aNorm);
      })
    ) {
      return key;
    }
  }
  return null;
}

export function repondreAssistant(question: string, langue: string = 'fr'): string {
  const lang = langue === 'en' ? 'en' : 'fr';

  // 1. SÉCURITÉ : refus strict sans détail sensible
  if (isForbiddenAssistantTopic(question)) {
    return getForbiddenAssistantReply(lang);
  }

  // 2. MONTANTS / TARIFS : renvoie vers la bande d'annonces et les tarifs affichés dans l'app
  if (isPricingQuestion(question)) {
    return getPricingRedirectReply(lang);
  }

  // 3. RUBRIQUES PUBLIQUES DU SITE
  const matchedKey = matchSiteKnowledgeKey(question);
  if (matchedKey) {
    return lang === 'en' ? CONNAISSANCES_SITE_EN[matchedKey] : CONNAISSANCES_SITE[matchedKey];
  }

  return lang === 'en'
    ? 'I can help with: registration, payments, library, sellers, experts, and markets. You can also report an issue or suggest an improvement.'
    : "Je peux t'aider sur : inscription, paiements, bibliothèque, vendeurs, experts et marchés. Tu peux aussi signaler un problème ou proposer une amélioration.";
}

// =========================================================================
// VIE PRIVÉE & RAPPORTS ANONYMISÉS (ADMIN UNIQUEMENT)
// =========================================================================

export type AssistantInteractionKind = 'question' | 'issue' | 'suggestion';

export interface AssistantReportEntry {
  id: string;
  kind: AssistantInteractionKind;
  category: string;
  sanitizedText: string;
  dateKey: string;
  createdAt: string;
}

export interface AssistantReportSummary {
  questionsToday: number;
  totalQuestions: number;
  blockedSecurityCount: number;
  frequentQuestions: Array<{ label: string; count: number; category: string }>;
  reportedIssues: AssistantReportEntry[];
  improvementSuggestions: AssistantReportEntry[];
  updatedAt: string;
}

export function redactSensitiveData(text: string): string {
  let clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';

  // Masque les mots de passe / codes / PIN / tokens explicitement saisis
  clean = clean.replace(
    /\b(mot\s*de\s*passe|password|mdp|code\s*secret|code|pin|otp|token|api[_\s-]*key|cle\s*api|clé\s*api)\s*[:=\s]\s*([^\s,;]+)/gi,
    '$1 [masqué]'
  );
  // Masque les adresses email
  clean = clean.replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email masqué]');
  // Masque les liens complets (évite de stocker des jetons dans les URL)
  clean = clean.replace(/https?:\/\/\S+/gi, '[lien masqué]');
  // Masque les longues suites numériques (téléphones, cartes, identifiants)
  clean = clean.replace(/(?:\+?\d[\d\s.-]{6,}\d)/g, '[numéro masqué]');

  if (clean.length > ASSISTANT_TEXT_MAX_LEN) {
    clean = `${clean.slice(0, ASSISTANT_TEXT_MAX_LEN - 1)}…`;
  }
  return clean;
}

export function detectAssistantInteractionKind(
  question: string,
  explicitMode?: 'chat' | 'issue' | 'suggestion'
): AssistantInteractionKind {
  if (explicitMode === 'issue') return 'issue';
  if (explicitMode === 'suggestion') return 'suggestion';

  const qNorm = normalizeText(question || '');
  if (
    /\b(suggestion|proposer|proposition|ameliorer|amelioration|idee|ajoutez|ajouter|il faudrait|ce serait bien|improve|improvement|feature request|suggest)\b/i.test(
      qNorm
    )
  ) {
    return 'suggestion';
  }
  if (
    /\b(probleme|bug|erreur|panne|bloque|blocage|ne marche pas|ne fonctionne pas|cass[eé]|lent|crash|issue|broken|error|doesn't work|not working)\b/i.test(
      qNorm
    )
  ) {
    return 'issue';
  }
  return 'question';
}

function getTodayDateKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function readReportEntries(): AssistantReportEntry[] {
  try {
    const raw = localStorage.getItem(ASSISTANT_REPORT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is AssistantReportEntry =>
          Boolean(item) &&
          typeof item.id === 'string' &&
          typeof item.kind === 'string' &&
          typeof item.category === 'string' &&
          typeof item.sanitizedText === 'string' &&
          typeof item.dateKey === 'string' &&
          typeof item.createdAt === 'string'
      )
      .slice(0, ASSISTANT_REPORT_MAX_ENTRIES);
  } catch {
    return [];
  }
}

function writeReportEntries(entries: AssistantReportEntry[]): void {
  try {
    localStorage.setItem(
      ASSISTANT_REPORT_STORAGE_KEY,
      JSON.stringify(entries.slice(0, ASSISTANT_REPORT_MAX_ENTRIES))
    );
    window.dispatchEvent(new CustomEvent(ASSISTANT_REPORT_UPDATED_EVENT));
  } catch {
    // ignore storage quota errors
  }
}

export function getCategoryDisplayLabel(category: string): string {
  const map: Record<string, string> = {
    INSCRIPTION: 'Inscription',
    PAIEMENTS: 'Paiements',
    PRIX_TARIFS: 'Montants & Tarifs',
    BIBLIOTHEQUE: 'Bibliothèque',
    VENDEURS: 'Vendeurs',
    EXPERTS: 'Experts',
    MARCHES: 'Marchés',
    PUBLICATION: 'Publication',
    COMMUNAUTE: 'Communauté',
    PANNEAU: 'Panneau / TV',
    LANGUE: 'Langues',
    SECURITE: 'Demande sensible bloquée',
    PROBLEME: 'Problème signalé',
    SUGGESTION: "Proposition d'amélioration",
    GENERAL: 'Question générale',
  };
  return map[category] || category;
}

export function mapKnowledgeKeyToCategory(key: string | null): string {
  const map: Record<string, string> = {
    inscrire: 'INSCRIPTION',
    payer: 'PAIEMENTS',
    livre: 'BIBLIOTHEQUE',
    vendeur: 'VENDEURS',
    expert: 'EXPERTS',
    marche: 'MARCHES',
    publier: 'PUBLICATION',
    communaute: 'COMMUNAUTE',
    panneau: 'PANNEAU',
    langue: 'LANGUE',
  };
  return (key && map[key]) || 'GENERAL';
}

export function recordAssistantInteraction(params: {
  kind: AssistantInteractionKind;
  category: string;
  rawText?: string;
}): void {
  // Ne jamais stocker le texte brut d'une question de sécurité / sensible
  const isSecurity = params.category === 'SECURITE';
  const sanitizedText = isSecurity ? '' : redactSensitiveData(params.rawText || '');

  const entry: AssistantReportEntry = {
    id: `ar-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    kind: params.kind,
    category: String(params.category || 'GENERAL').toUpperCase(),
    sanitizedText,
    dateKey: getTodayDateKey(),
    createdAt: new Date().toISOString(),
  };

  const current = readReportEntries();
  writeReportEntries([entry, ...current]);
}

export function getAssistantReportSummary(): AssistantReportSummary {
  const entries = readReportEntries();
  const today = getTodayDateKey();

  const questionEntries = entries.filter((e) => e.kind === 'question');
  const questionsToday = questionEntries.filter((e) => e.dateKey === today).length;
  const blockedSecurityCount = entries.filter((e) => e.category === 'SECURITE').length;

  const freqMap = new Map<string, { label: string; count: number; category: string }>();
  for (const e of questionEntries) {
    if (e.category === 'SECURITE') continue;
    const label = getCategoryDisplayLabel(e.category);
    const key = e.category;
    const prev = freqMap.get(key);
    if (prev) {
      prev.count += 1;
    } else {
      freqMap.set(key, { label, count: 1, category: e.category });
    }
  }

  const frequentQuestions = Array.from(freqMap.values())
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  const reportedIssues = entries
    .filter((e) => e.kind === 'issue' && e.category !== 'SECURITE' && e.sanitizedText)
    .slice(0, 20);

  const improvementSuggestions = entries
    .filter((e) => e.kind === 'suggestion' && e.category !== 'SECURITE' && e.sanitizedText)
    .slice(0, 20);

  return {
    questionsToday,
    totalQuestions: questionEntries.length,
    blockedSecurityCount,
    frequentQuestions,
    reportedIssues,
    improvementSuggestions,
    updatedAt: entries[0]?.createdAt || '',
  };
}
