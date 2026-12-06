import type { AppLanguage, SiteLanguage } from '../../types.ts';

export interface SiteLanguageOption {
  code: SiteLanguage;
  short: string;
  label: string;
  flag: string;
}

export const SITE_LANGUAGES: SiteLanguageOption[] = [
  { code: 'fr', short: 'FR', label: 'Français', flag: '🇫🇷' },
  { code: 'ln', short: 'LN', label: 'Lingala', flag: '🇨🇩' },
  { code: 'en', short: 'EN', label: 'English', flag: '🇬🇧' },
];

export interface SiteTranslations {
  // Header & Navigation
  header_tagline: string;
  btn_open_menu: string;
  btn_close_menu: string;
  nav_main_menu: string;
  nav_mobile_bar: string;
  nav_expert: string;
  nav_market: string;
  nav_jobs: string;
  nav_companies: string;
  btn_signup: string;
  footer_scan_qr: string;
  footer_copyright: string;

  // Splash Priority Photo
  splash_title: string;
  splash_tagline: string;
  splash_skip: string;
  splash_discover: string;

  // Hero & Home
  title_home: string;
  subtitle_home: string;
  hero_img_alt: string;
  btn_find_expert: string;
  stat_reviews: string;
  stat_verified_experts: string;
  stat_interventions: string;

  // Popular Services
  services_popular_title: string;
  service_badge_247: string;
  service_features: string;
  service_btn_find_nayo: string;
  service_btn_book_online: string;
  service_from_prefix: string;
  svc_plumber_title: string;
  svc_plumber_sub: string;
  svc_mason_title: string;
  svc_mason_sub: string;
  svc_electrician_title: string;
  svc_electrician_sub: string;
  svc_mechanic_title: string;
  svc_mechanic_sub: string;
  svc_carpenter_title: string;
  svc_carpenter_sub: string;
  svc_painter_title: string;
  svc_painter_sub: string;
  svc_hairdresser_title: string;
  svc_hairdresser_sub: string;
  svc_photographer_title: string;
  svc_photographer_sub: string;

  // Top-Rated Experts & Filters
  experts_top_rated_title: string;
  experts_see_more: string;
  filter_all: string;
  filter_available: string;
  filter_nearby: string;
  filter_under_prefix: string;
  badge_verified_expert: string;
  badge_available: string;
  badge_busy: string;
  price_from_prefix: string;
  btn_call: string;
  btn_whatsapp: string;
  btn_quick_quote: string;

  // Billboard & Partners
  billboard_title: string;
  partners_title: string;
  partner_singular: string;
  partner_plural: string;
  whatsapp_ad_prefill: string;
  whatsapp_partner_prefill: string;

  // Market (Marché / Zando)
  market_buy: string;
  market_sell: string;
  market_publish_title: string;
  market_publish_desc: string;
  market_publish_cta: string;
  market_whatsapp_seller: string;
  market_whatsapp_buy_prefill: string;
  market_samp_cement_name: string;
  market_samp_cement_cat: string;
  market_samp_cement_unit: string;
  market_samp_cement_desc: string;
  market_samp_sand_name: string;
  market_samp_sand_cat: string;
  market_samp_sand_unit: string;
  market_samp_sand_desc: string;
  market_samp_iron_name: string;
  market_samp_iron_cat: string;
  market_samp_iron_unit: string;
  market_samp_iron_desc: string;
  market_samp_paint_name: string;
  market_samp_paint_cat: string;
  market_samp_paint_unit: string;
  market_samp_paint_desc: string;

  // Jobs & Companies
  jobs_per_month: string;
  jobs_type_cdi: string;
  jobs_type_cdd: string;
  jobs_type_internship: string;
  jobs_apply_btn: string;
  jobs_whatsapp_help: string;
  companies_view_profile: string;

  // App Shell & Errors
  app_inactivity_warning: string;
  app_profile_intervention: string;
  app_orders_quotes_invoices: string;
  error_connection_title: string;
  error_unexpected: string;
  error_reload: string;

  // Admin Settings & Controls
  admin_lang_section_badge: string;
  admin_lang_section_title: string;
  admin_lang_section_desc: string;
  admin_lang_default_label: string;
  admin_lang_enabled_label: string;
  admin_lang_publish_btn: string;
  admin_lang_publishing: string;
  admin_lang_saved_notice: string;
  admin_lang_min_one_error: string;
  admin_publish_btn: string;
  admin_publishing: string;
  admin_save_publish_btn: string;
  admin_cancel_btn: string;
  admin_clear_btn: string;
  admin_change_btn: string;
  admin_delete_btn: string;
  admin_save_settings_btn: string;
}

const FR_TRANSLATIONS: SiteTranslations = {
  header_tagline: "L'EXPERTISE SANS FRONTIÈRES",
  btn_open_menu: 'Ouvrir le menu',
  btn_close_menu: 'Fermer le menu',
  nav_main_menu: 'Menu principal',
  nav_mobile_bar: 'Barre de navigation mobile',
  nav_expert: 'Expert',
  nav_market: 'Marché',
  nav_jobs: 'Emploi',
  nav_companies: 'Entreprises',
  btn_signup: "S'inscrire",
  footer_scan_qr: 'Scanne le QR Code pour ouvrir NAYOpro',
  footer_copyright: '© 2026 NAYOpro - Kinshasa, RDC',

  splash_title: "NAYOpro - L'expertise sans frontières",
  splash_tagline: "L'expertise sans frontières",
  splash_skip: 'Passer →',
  splash_discover: 'Découvrir →',

  title_home: 'Trouvez un expert à Kinshasa en 2 minutes',
  subtitle_home: 'Plombier, maçon, électricien, dès 10.000 CDF. 24h/24 7j/7.',
  hero_img_alt: 'Artisan congolais au travail à Kinshasa - NAYOpro',
  btn_find_expert: 'Trouver un expert',
  stat_reviews: '★ 4.8/5 (avis clients)',
  stat_verified_experts: 'experts vérifiés',
  stat_interventions: 'interventions',

  services_popular_title: 'Services Populaires à Kinshasa',
  service_badge_247: '24h/24 7j/7',
  service_features: 'Caractéristiques',
  service_btn_find_nayo: 'Trouver un expert NAYOpro',
  service_btn_book_online: 'Réservez en ligne',
  service_from_prefix: 'À partir de',
  svc_plumber_title: 'Plombier',
  svc_plumber_sub: "ÉVITEZ LES FUITES D'EAU",
  svc_mason_title: 'Maçon',
  svc_mason_sub: 'CONSTRUCTION & GROS ŒUVRE',
  svc_electrician_title: 'Électricien',
  svc_electrician_sub: 'DÉPANNAGE & INSTALLATION',
  svc_mechanic_title: 'Mécanicien',
  svc_mechanic_sub: 'RÉPARATION AUTO DOMICILE',
  svc_carpenter_title: 'Menuisier',
  svc_carpenter_sub: 'MEUBLES & BOISERIE SUR MESURE',
  svc_painter_title: 'Peintre',
  svc_painter_sub: 'FINITION & DÉCORATION',
  svc_hairdresser_title: 'Coiffeur',
  svc_hairdresser_sub: 'SALON & DOMICILE',
  svc_photographer_title: 'Photographe',
  svc_photographer_sub: 'ÉVÉNEMENTS & PORTRAITS',

  experts_top_rated_title: 'Experts les mieux notés près de vous',
  experts_see_more: "Voir plus d'experts →",
  filter_all: 'Tous',
  filter_available: 'Disponible maintenant',
  filter_nearby: 'Proche de moi',
  filter_under_prefix: 'Moins de',
  badge_verified_expert: '✓ Expert vérifié',
  badge_available: 'Disponible',
  badge_busy: 'Occupé',
  price_from_prefix: 'Dès',
  btn_call: 'Appeler',
  btn_whatsapp: 'WhatsApp',
  btn_quick_quote: 'Devis Rapide',

  billboard_title: 'Panneau Publicitaire',
  partners_title: 'Nos partenaires de confiance',
  partner_singular: 'partenaire',
  partner_plural: 'partenaires',
  whatsapp_ad_prefill: 'Bonjour, je vous contacte suite à votre campagne « {title} » sur NAYOpro.',
  whatsapp_partner_prefill: 'Bonjour {name}, je viens depuis la bannière Partenaires NAYOpro.',

  market_buy: 'Acheter',
  market_sell: 'Vendre',
  market_publish_title: 'Publier une annonce sur NAYOpro Marché',
  market_publish_desc: 'Vendez vos matériaux de construction, ciment, sable, fer ou louez vos engins BTP directement à des acheteurs à Kinshasa.',
  market_publish_cta: 'Devenir Vendeur / Publier un produit',
  market_whatsapp_seller: 'WhatsApp Vendeur',
  market_whatsapp_buy_prefill: 'Bonjour, je souhaite acheter {name} ({price}) vu sur NAYOpro Marché.',
  market_samp_cement_name: 'Ciment Giraf / Lukala - Sac 50kg',
  market_samp_cement_cat: 'Ciment',
  market_samp_cement_unit: 'Sac 50kg',
  market_samp_cement_desc: 'Ciment gris haute résistance, norme RDC.',
  market_samp_sand_name: 'Sable jaune de rivière - Camion 10m³',
  market_samp_sand_cat: 'Sable',
  market_samp_sand_unit: 'Camion',
  market_samp_sand_desc: 'Sable fin de rivière pour béton et maçonnerie.',
  market_samp_iron_name: 'Fer à béton 12mm - Barre 12m',
  market_samp_iron_cat: 'Fer',
  market_samp_iron_unit: 'Barre',
  market_samp_iron_desc: 'Fer torsadé de construction certifié.',
  market_samp_paint_name: 'Peinture satinée blanc 20L',
  market_samp_paint_cat: 'Peinture',
  market_samp_paint_unit: 'Seau 20L',
  market_samp_paint_desc: 'Peinture murale lessivable haute durabilité.',

  jobs_per_month: '/ mois',
  jobs_type_cdi: 'Emploi CDI',
  jobs_type_cdd: 'CDD',
  jobs_type_internship: 'Stage',
  jobs_apply_btn: 'Postuler',
  jobs_whatsapp_help: 'Bonjour NAYOpro - Emploi & Stages.',
  companies_view_profile: 'Voir le profil',

  app_inactivity_warning: 'Attention : votre compte est inactif depuis plus de 55 jours. Sans activité, il sera automatiquement mis en pause à 60 jours.',
  app_profile_intervention: 'Profil / Intervention',
  app_orders_quotes_invoices: 'Suivi commandes / devis / factures',
  error_connection_title: 'Connexion aux données en ligne interrompue',
  error_unexpected: 'Erreur inattendue de chargement.',
  error_reload: 'Recharger NAYOpro',

  admin_lang_section_badge: 'F) Langues du site · Firebase settings/app',
  admin_lang_section_title: 'Langue par défaut & Langues actives sur NAYOpro',
  admin_lang_section_desc: 'Choisissez la langue par défaut pour les nouveaux visiteurs et activez ou désactivez les langues disponibles (FR, LN, EN). Chaque utilisateur peut choisir sa langue et la mémoriser sur son téléphone.',
  admin_lang_default_label: 'Langue par défaut du site',
  admin_lang_enabled_label: 'Langues actives pour les utilisateurs',
  admin_lang_publish_btn: 'Publier',
  admin_lang_publishing: 'Publication...',
  admin_lang_saved_notice: 'Langues enregistrées dans Firebase (settings/app) — Défaut : {def} · Actives : {list} !',
  admin_lang_min_one_error: 'Au moins une langue doit rester active sur le site.',
  admin_publish_btn: 'Publier',
  admin_publishing: 'Publication...',
  admin_save_publish_btn: 'Enregistrer & Publier',
  admin_cancel_btn: 'Annuler',
  admin_clear_btn: 'Effacer',
  admin_change_btn: 'Changer',
  admin_delete_btn: 'Supprimer',
  admin_save_settings_btn: 'Enregistrer les Paramètres',
};

const LN_TRANSLATIONS: SiteTranslations = {
  header_tagline: 'BOYEBI KOZANGA NDELO',
  btn_open_menu: 'Fungola menu',
  btn_close_menu: 'Kanga menu',
  nav_main_menu: 'Menu monene',
  nav_mobile_bar: 'Nzela ya navigation na téléphone',
  nav_expert: 'Expert',
  nav_market: 'Zando',
  nav_jobs: 'Mosala',
  nav_companies: 'Ba Entreprises',
  btn_signup: 'Komikomisa',
  footer_scan_qr: 'Scanne QR Code mpo na kofungola NAYOpro',
  footer_copyright: '© 2026 NAYOpro - Kinshasa, RDC',

  splash_title: 'NAYOpro - Boyebi kozanga ndelo',
  splash_tagline: 'Boyebi kozanga ndelo',
  splash_skip: 'Leka →',
  splash_discover: 'Tala →',

  title_home: 'Luka expert na Kinshasa na miniti 2',
  subtitle_home: 'Plombier, maçon, électricien, banda 10.000 CDF. 24h/24 7j/7.',
  hero_img_alt: 'Moto ya mosala ya Congo na Kinshasa - NAYOpro',
  btn_find_expert: 'Luka expert',
  stat_reviews: '★ 4.8/5 (makanisi ya ba clients)',
  stat_verified_experts: 'ba experts endimami',
  stat_interventions: 'misala esalami',

  services_popular_title: 'Misala oyo elukamaka mingi na Kinshasa',
  service_badge_247: '24h/24 7j/7',
  service_features: 'Makambo ya mosala',
  service_btn_find_nayo: 'Luka expert NAYOpro',
  service_btn_book_online: 'Bomba esika na ligne',
  service_from_prefix: 'Kobanda na',
  svc_plumber_title: 'Plombier',
  svc_plumber_sub: 'BÓYA KOTANGA YA MAYI',
  svc_mason_title: 'Maçon',
  svc_mason_sub: 'BOTONGI & MISALA MINENE',
  svc_electrician_title: 'Électricien',
  svc_electrician_sub: 'BOBONGISI & KURA YA NDAKO',
  svc_mechanic_title: 'Mécanicien',
  svc_mechanic_sub: 'BOBONGISI MITUKA NA NDAKO',
  svc_carpenter_title: 'Menuisier',
  svc_carpenter_sub: 'MEUBLES & MABAYA YA MALAMU',
  svc_painter_title: 'Peintre',
  svc_painter_sub: 'LANGI & KITOKO YA NDAKO',
  svc_hairdresser_title: 'Coiffeur',
  svc_hairdresser_sub: 'SALON & NA NDAKO',
  svc_photographer_title: 'Photographe',
  svc_photographer_sub: 'BAFƐTI & BAFOTO',

  experts_top_rated_title: 'Ba experts ya malamu mingi pembeni na yo',
  experts_see_more: 'Tala ba experts mosusu →',
  filter_all: 'Nyonso',
  filter_available: 'Azali sikoyo',
  filter_nearby: 'Pembeni na ngai',
  filter_under_prefix: 'Na nse ya',
  badge_verified_expert: '✓ Expert endimami',
  badge_available: 'Azali',
  badge_busy: 'Na mosala',
  price_from_prefix: 'Banda',
  btn_call: 'Benga',
  btn_whatsapp: 'WhatsApp',
  btn_quick_quote: 'Devis Mbangu',

  billboard_title: 'Panneau ya Publicité',
  partners_title: 'Baninga na biso ya motema',
  partner_singular: 'moninga',
  partner_plural: 'baninga',
  whatsapp_ad_prefill: 'Mbote, nabengi yo mpo na campagne « {title} » na NAYOpro.',
  whatsapp_partner_prefill: 'Mbote {name}, nawuti na bannière ya Baninga NAYOpro.',

  market_buy: 'Kosomba',
  market_sell: 'Koteka',
  market_publish_title: 'Tia eloko ya koteka na Zando NAYOpro',
  market_publish_desc: 'Teka biloko na yo ya botongi, ciment, zelu, fer to futisa ba engins BTP mbala moko na Kinshasa.',
  market_publish_cta: 'Koma Moteki / Tia eloko',
  market_whatsapp_seller: 'WhatsApp Moteki',
  market_whatsapp_buy_prefill: 'Mbote, nalingi kosomba {name} ({price}) oyo namoni na Zando NAYOpro.',
  market_samp_cement_name: 'Ciment Giraf / Lukala - Libenga 50kg',
  market_samp_cement_cat: 'Ciment',
  market_samp_cement_unit: 'Libenga 50kg',
  market_samp_cement_desc: 'Ciment ya makasi mingi, norme ya RDC.',
  market_samp_sand_name: 'Zelu ya langi ya jaune - Camion 10m³',
  market_samp_sand_cat: 'Zelu',
  market_samp_sand_unit: 'Camion',
  market_samp_sand_desc: 'Zelu ya malamu mpo na béton mpe botongi.',
  market_samp_iron_name: 'Fer à béton 12mm - Barre 12m',
  market_samp_iron_cat: 'Fer',
  market_samp_iron_unit: 'Barre',
  market_samp_iron_desc: 'Fer ya makasi mpo na botongi ya solo.',
  market_samp_paint_name: 'Langi ya mpɛmbɛ 20L',
  market_samp_paint_cat: 'Langi',
  market_samp_paint_unit: 'Katini 20L',
  market_samp_paint_desc: 'Langi ya ndako oyo esukolamaka mpe eumelaka.',

  jobs_per_month: '/ sanza',
  jobs_type_cdi: 'Mosala CDI',
  jobs_type_cdd: 'CDD',
  jobs_type_internship: 'Stage',
  jobs_apply_btn: 'Tinda dossier',
  jobs_whatsapp_help: 'Mbote NAYOpro - Misala & Stages.',
  companies_view_profile: 'Tala profil',

  app_inactivity_warning: 'Keba : compte na yo esali mikolo 55 te. Soki mikolo 60 ekoki kozanga mosala, ekokangama na pause.',
  app_profile_intervention: 'Profil / Mosala',
  app_orders_quotes_invoices: 'Bolandi ba commandes / devis / factures',
  error_connection_title: 'Boyokani na ba données ya internet ekatani',
  error_unexpected: 'Libunga ya kofungola ebimi.',
  error_reload: 'Fungola NAYOpro lisusu',

  admin_lang_section_badge: 'F) Nkota ya site · Firebase settings/app',
  admin_lang_section_title: 'Lokota ya liboso & Nkota oyo ezali kosala na NAYOpro',
  admin_lang_section_desc: 'Pona lokota ya liboso mpo na bapaya ya sika mpe fungola to kanga nkota (FR, LN, EN). Moto nyonso akoki kopona lokota na ye mpe ebombamaka na téléphone na ye.',
  admin_lang_default_label: 'Lokota ya liboso ya site',
  admin_lang_enabled_label: 'Nkota oyo efungwami mpo na bato',
  admin_lang_publish_btn: 'Bimisa (Publier)',
  admin_lang_publishing: 'Ezali kobimisa...',
  admin_lang_saved_notice: 'Nkota ebombami na Firebase (settings/app) — Ya liboso : {def} · Efingwami : {list} !',
  admin_lang_min_one_error: 'Esengeli ata lokota moko etikala efungwami na site.',
  admin_publish_btn: 'Bimisa (Publier)',
  admin_publishing: 'Ezali kobimisa...',
  admin_save_publish_btn: 'Bomba & Bimisa',
  admin_cancel_btn: 'Tika',
  admin_clear_btn: 'Longola',
  admin_change_btn: 'Bongola',
  admin_delete_btn: 'Longola',
  admin_save_settings_btn: 'Bomba Mabongisi',
};

const EN_TRANSLATIONS: SiteTranslations = {
  header_tagline: 'EXPERTISE WITHOUT BORDERS',
  btn_open_menu: 'Open menu',
  btn_close_menu: 'Close menu',
  nav_main_menu: 'Main menu',
  nav_mobile_bar: 'Mobile navigation bar',
  nav_expert: 'Experts',
  nav_market: 'Market',
  nav_jobs: 'Jobs',
  nav_companies: 'Companies',
  btn_signup: 'Sign up',
  footer_scan_qr: 'Scan the QR Code to open NAYOpro',
  footer_copyright: '© 2026 NAYOpro - Kinshasa, DRC',

  splash_title: 'NAYOpro - Expertise without borders',
  splash_tagline: 'Expertise without borders',
  splash_skip: 'Skip →',
  splash_discover: 'Discover →',

  title_home: 'Find an expert in Kinshasa in 2 minutes',
  subtitle_home: 'Plumber, mason, electrician, starting at 10,000 CDF. 24/7.',
  hero_img_alt: 'Congolese artisan working in Kinshasa - NAYOpro',
  btn_find_expert: 'Find an expert',
  stat_reviews: '★ 4.8/5 (client reviews)',
  stat_verified_experts: 'verified experts',
  stat_interventions: 'completed jobs',

  services_popular_title: 'Popular Services in Kinshasa',
  service_badge_247: '24/7',
  service_features: 'Features',
  service_btn_find_nayo: 'Find a NAYOpro expert',
  service_btn_book_online: 'Book online',
  service_from_prefix: 'Starting at',
  svc_plumber_title: 'Plumber',
  svc_plumber_sub: 'FIX WATER LEAKS FAST',
  svc_mason_title: 'Mason',
  svc_mason_sub: 'CONSTRUCTION & MASONRY',
  svc_electrician_title: 'Electrician',
  svc_electrician_sub: 'REPAIRS & WIRING',
  svc_mechanic_title: 'Mechanic',
  svc_mechanic_sub: 'HOME AUTO REPAIR',
  svc_carpenter_title: 'Carpenter',
  svc_carpenter_sub: 'CUSTOM FURNITURE & WOODWORK',
  svc_painter_title: 'Painter',
  svc_painter_sub: 'FINISHING & DECORATION',
  svc_hairdresser_title: 'Hairdresser',
  svc_hairdresser_sub: 'SALON & HOME CARE',
  svc_photographer_title: 'Photographer',
  svc_photographer_sub: 'EVENTS & PORTRAITS',

  experts_top_rated_title: 'Top-rated experts near you',
  experts_see_more: 'See more experts →',
  filter_all: 'All',
  filter_available: 'Available now',
  filter_nearby: 'Near me',
  filter_under_prefix: 'Under',
  badge_verified_expert: '✓ Verified expert',
  badge_available: 'Available',
  badge_busy: 'Busy',
  price_from_prefix: 'From',
  btn_call: 'Call',
  btn_whatsapp: 'WhatsApp',
  btn_quick_quote: 'Quick Quote',

  billboard_title: 'Advertising Billboard',
  partners_title: 'Our trusted partners',
  partner_singular: 'partner',
  partner_plural: 'partners',
  whatsapp_ad_prefill: 'Hello, I am contacting you regarding your campaign "{title}" on NAYOpro.',
  whatsapp_partner_prefill: 'Hello {name}, I am reaching out from the NAYOpro Partners banner.',

  market_buy: 'Buy',
  market_sell: 'Sell',
  market_publish_title: 'Post an item on NAYOpro Market',
  market_publish_desc: 'Sell building materials, cement, sand, rebar or rent construction equipment directly to buyers in Kinshasa.',
  market_publish_cta: 'Become a Seller / Post a product',
  market_whatsapp_seller: 'WhatsApp Seller',
  market_whatsapp_buy_prefill: 'Hello, I would like to buy {name} ({price}) listed on NAYOpro Market.',
  market_samp_cement_name: 'Giraf / Lukala Cement - 50kg Bag',
  market_samp_cement_cat: 'Cement',
  market_samp_cement_unit: '50kg Bag',
  market_samp_cement_desc: 'High-strength grey cement, DRC standard.',
  market_samp_sand_name: 'River Yellow Sand - 10m³ Truck',
  market_samp_sand_cat: 'Sand',
  market_samp_sand_unit: 'Truck',
  market_samp_sand_desc: 'Fine river sand for concrete and masonry.',
  market_samp_iron_name: 'Rebar 12mm - 12m Bar',
  market_samp_iron_cat: 'Steel',
  market_samp_iron_unit: 'Bar',
  market_samp_iron_desc: 'Certified twisted construction steel rebar.',
  market_samp_paint_name: 'White Satin Wall Paint 20L',
  market_samp_paint_cat: 'Paint',
  market_samp_paint_unit: '20L Bucket',
  market_samp_paint_desc: 'Washable high-durability interior/exterior wall paint.',

  jobs_per_month: '/ month',
  jobs_type_cdi: 'Permanent Job',
  jobs_type_cdd: 'Contract',
  jobs_type_internship: 'Internship',
  jobs_apply_btn: 'Apply',
  jobs_whatsapp_help: 'Hello NAYOpro - Jobs & Internships.',
  companies_view_profile: 'View Profile',

  app_inactivity_warning: 'Warning: your account has been inactive for over 55 days. Without activity, it will be paused automatically at 60 days.',
  app_profile_intervention: 'Profile / Job',
  app_orders_quotes_invoices: 'Orders / Quotes / Invoices',
  error_connection_title: 'Connection to online data interrupted',
  error_unexpected: 'Unexpected loading error.',
  error_reload: 'Reload NAYOpro',

  admin_lang_section_badge: 'F) Site Languages · Firebase settings/app',
  admin_lang_section_title: 'Default Language & Active Languages on NAYOpro',
  admin_lang_section_desc: 'Choose the default language for new visitors and enable or disable available site languages (FR, LN, EN). Each user can pick their own language and save it on their phone.',
  admin_lang_default_label: 'Default site language',
  admin_lang_enabled_label: 'Enabled languages for users',
  admin_lang_publish_btn: 'Publish',
  admin_lang_publishing: 'Publishing...',
  admin_lang_saved_notice: 'Languages saved to Firebase (settings/app) — Default: {def} · Enabled: {list}!',
  admin_lang_min_one_error: 'At least one language must remain active on the site.',
  admin_publish_btn: 'Publish',
  admin_publishing: 'Publishing...',
  admin_save_publish_btn: 'Save & Publish',
  admin_cancel_btn: 'Cancel',
  admin_clear_btn: 'Clear',
  admin_change_btn: 'Edit',
  admin_delete_btn: 'Delete',
  admin_save_settings_btn: 'Save Settings',
};

export const translations: Record<SiteLanguage, SiteTranslations> = {
  fr: FR_TRANSLATIONS,
  ln: LN_TRANSLATIONS,
  en: EN_TRANSLATIONS,
};

export function getSiteTranslations(lang: AppLanguage): SiteTranslations {
  if (lang === 'ln') return translations.ln;
  if (lang === 'en') return translations.en;
  return translations.fr;
}

export function formatTranslation(template: string, vars: Record<string, string | number>): string {
  let out = template;
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{${k}}`).join(String(v));
  }
  return out;
}
