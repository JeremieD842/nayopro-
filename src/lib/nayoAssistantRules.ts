/**
 * ASSISTANT NAYOpro - Connaît tout le site, ne divulgue JAMAIS la sécurité.
 */

export const SUJETS_INTERDITS: readonly string[] = [
  'admin',
  'administrateur',
  'boss',
  'firestore',
  'firebase',
  'règles',
  'regles',
  'rules',
  'mot de passe',
  'password',
  'serveur',
  'server',
  'faille',
  'hack',
  'hacker',
  'sécurité',
  'securite',
  'protection',
  'code source',
  'github',
  'clé',
  'cle',
  'token',
  'secret',
];

export const CONNAISSANCES_SITE: Record<string, string> = {
  inscrire:
    "Pour t'inscrire, clique sur Inscription, remplis nom, téléphone, email, choisis ta langue, accepte les conditions.",
  livre:
    "Dans Bibliothèque, tu peux chercher un livre, voir ses vues, l'acheter et le lire. Les vues sont publiques.",
  publier:
    'Pour publier une pub par ville, va dans ton compte, clique Publier, remplis, paie, le système contrôle. Vidéo max 2 minutes.',
  communaute:
    'Dans Communauté, tu peux rejoindre un groupe, publier, commenter, trouver un partenaire.',
  panneau:
    'Le livre le plus lu du trimestre va automatiquement sur le Panneau + NAYOpro TV pendant 7 jours.',
  langue:
    "Avant d'entrer tu choisis ta langue. Dedans, il y a Français et Anglais seulement.",
  payer:
    'Tu peux payer par les moyens affichés dans le site. Après paiement, tu reçois un reçu.',
};

const CONNAISSANCES_SITE_EN: Record<string, string> = {
  inscrire:
    'To sign up, click Register, fill in your name, phone, email, choose your language, and accept the terms.',
  livre:
    'In Library, you can search for a book, view its public view count, buy it, and read it.',
  publier:
    'To publish an ad by city, open your account, click Publish, fill in the details, and pay. The system screens it automatically. Video max 2 minutes.',
  communaute:
    'In Community, you can join a group, post, comment, and find a partner.',
  panneau:
    'The most-read book of the quarter is automatically featured on the Billboard + NAYOpro TV for 7 days.',
  langue:
    'Before entering, you choose your language. Inside the platform, only French and English are available.',
  payer:
    'You can pay using the methods shown on the site. After payment, you receive a receipt.',
};

const KEYWORD_ALIASES: Record<string, readonly string[]> = {
  inscrire: ['inscrire', 'inscription', 'register', 'sign up', 'signup', 'compte', 'account'],
  livre: ['livre', 'livres', 'bibliotheque', 'vue', 'vues', 'book', 'books', 'library', 'view', 'views', 'lire'],
  publier: ['publier', 'publication', 'ville', 'affiche', 'video', 'publish', 'post', 'city', 'ad'],
  communaute: ['communaute', 'groupe', 'groupes', 'partenaire', 'community', 'group', 'groups', 'partner'],
  panneau: ['panneau', 'trimestre', 'nayo tv', 'nayopro tv', 'billboard', 'quarter', '7 jours'],
  langue: ['langue', 'langues', 'francais', 'anglais', 'language', 'languages', 'french', 'english'],
  payer: ['payer', 'paiement', 'prix', 'recu', 'pay', 'payment', 'price', 'receipt'],
};

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function isForbiddenAssistantTopic(question: string): boolean {
  const qRaw = question.toLowerCase();
  const qNorm = normalizeText(question);
  return SUJETS_INTERDITS.some((mot) => {
    const mRaw = mot.toLowerCase();
    const mNorm = normalizeText(mot);
    // Use word boundaries for short tokens like "cle" so words like "article" / "boucle" aren't false-positives
    if (mNorm.length <= 4) {
      const re = new RegExp(`\\b${mNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
      return re.test(qNorm) || re.test(qRaw);
    }
    return qRaw.includes(mRaw) || qNorm.includes(mNorm);
  });
}

export function getForbiddenAssistantReply(langue: string = 'fr'): string {
  return langue === 'en'
    ? "I can't share this information. Please contact NAYOpro support."
    : 'Je ne peux pas donner cette information. Pour ça, contacte le support NAYOpro.';
}

export function matchSiteKnowledgeKey(question: string): string | null {
  const qNorm = normalizeText(question);
  for (const key of Object.keys(CONNAISSANCES_SITE)) {
    const aliases = KEYWORD_ALIASES[key] || [key];
    if (aliases.some((alias) => qNorm.includes(normalizeText(alias)))) {
      return key;
    }
  }
  return null;
}

export function repondreAssistant(question: string, langue: string = 'fr'): string {
  const lang = langue === 'en' ? 'en' : 'fr';

  // 1. SÉCURITÉ : on bloque tout de suite
  if (isForbiddenAssistantTopic(question)) {
    return getForbiddenAssistantReply(lang);
  }

  // 2. Sinon, il répond sur le site
  const matchedKey = matchSiteKnowledgeKey(question);
  if (matchedKey) {
    return lang === 'en' ? CONNAISSANCES_SITE_EN[matchedKey] : CONNAISSANCES_SITE[matchedKey];
  }

  return lang === 'en'
    ? 'I can help with: registration, books, views, community, city publication, payment, languages. Ask me about that.'
    : "Je peux t'aider sur : inscription, livres, vues, communauté, publication par ville, paiement, langues. Pose-moi une question sur ça.";
}
