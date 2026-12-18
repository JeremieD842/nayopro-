import type { AppLanguage, SiteLanguage } from '../../types.ts';

export interface SiteLanguageOption {
  code: SiteLanguage;
  short: string;
  label: string;
  flag: string;
}

export const SITE_LANGUAGES: SiteLanguageOption[] = [
  { code: 'fr', short: 'FR', label: 'Français', flag: '🇫🇷' },
  { code: 'en', short: 'EN', label: 'English', flag: '🇬🇧' },
  { code: 'ln', short: 'LN', label: 'Lingala', flag: '🇨🇩' },
  { code: 'sw', short: 'SW', label: 'Kiswahili', flag: '🇨🇩' },
  { code: 'pt', short: 'PT', label: 'Português', flag: '🇵🇹' },
  { code: 'es', short: 'ES', label: 'Español', flag: '🇪🇸' },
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
  footer_scan_qr: 'Scanne le QR Code pour ouvrir NAYOPRO',
  footer_copyright: '© 2026 NAYOPRO - Kinshasa, RDC',

  splash_title: "NAYOPRO - L'expertise sans frontières",
  splash_tagline: "L'expertise sans frontières",
  splash_skip: 'Passer →',
  splash_discover: 'Découvrir →',

  title_home: 'Trouvez un expert à Kinshasa en 2 minutes',
  subtitle_home: 'Plombier, maçon, électricien, dès 10.000 CDF. 24h/24 7j/7.',
  hero_img_alt: 'Artisan congolais au travail à Kinshasa - NAYOPRO',
  btn_find_expert: 'Trouver un expert',
  stat_reviews: '★ 4.8/5 (avis clients)',
  stat_verified_experts: 'experts vérifiés',
  stat_interventions: 'interventions',

  services_popular_title: 'Services Populaires à Kinshasa',
  service_badge_247: '24h/24 7j/7',
  service_features: 'Caractéristiques',
  service_btn_find_nayo: 'Trouver un expert NAYOPRO',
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
  whatsapp_ad_prefill: 'Bonjour, je vous contacte suite à votre campagne « {title} » sur NAYOPRO.',
  whatsapp_partner_prefill: 'Bonjour {name}, je viens depuis la bannière Partenaires NAYOPRO.',

  market_buy: 'Acheter',
  market_sell: 'Vendre',
  market_publish_title: 'Publier une annonce sur NAYOPRO Marché',
  market_publish_desc: 'Vendez vos matériaux de construction, ciment, sable, fer ou louez vos engins BTP directement à des acheteurs à Kinshasa.',
  market_publish_cta: 'Devenir Vendeur / Publier un produit',
  market_whatsapp_seller: 'WhatsApp Vendeur',
  market_whatsapp_buy_prefill: 'Bonjour, je souhaite acheter {name} ({price}) vu sur NAYOPRO Marché.',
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
  jobs_whatsapp_help: 'Bonjour NAYOPRO - Emploi & Stages.',
  companies_view_profile: 'Voir le profil',

  app_inactivity_warning: 'Attention : votre compte est inactif depuis plus de 55 jours. Sans activité, il sera automatiquement mis en pause à 60 jours.',
  app_profile_intervention: 'Profil / Intervention',
  app_orders_quotes_invoices: 'Suivi commandes / devis / factures',
  error_connection_title: 'Connexion aux données en ligne interrompue',
  error_unexpected: 'Erreur inattendue de chargement.',
  error_reload: 'Recharger NAYOPRO',

  admin_lang_section_badge: 'F) Langues du site · Firebase settings/app',
  admin_lang_section_title: 'Langue par défaut & Langues actives sur NAYOPRO',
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
  footer_scan_qr: 'Scanne QR Code mpo na kofungola NAYOPRO',
  footer_copyright: '© 2026 NAYOPRO - Kinshasa, RDC',

  splash_title: 'NAYOPRO - Boyebi kozanga ndelo',
  splash_tagline: 'Boyebi kozanga ndelo',
  splash_skip: 'Leka →',
  splash_discover: 'Tala →',

  title_home: 'Luka expert na Kinshasa na miniti 2',
  subtitle_home: 'Plombier, maçon, électricien, banda 10.000 CDF. 24h/24 7j/7.',
  hero_img_alt: 'Moto ya mosala ya Congo na Kinshasa - NAYOPRO',
  btn_find_expert: 'Luka expert',
  stat_reviews: '★ 4.8/5 (makanisi ya ba clients)',
  stat_verified_experts: 'ba experts endimami',
  stat_interventions: 'misala esalami',

  services_popular_title: 'Misala oyo elukamaka mingi na Kinshasa',
  service_badge_247: '24h/24 7j/7',
  service_features: 'Makambo ya mosala',
  service_btn_find_nayo: 'Luka expert NAYOPRO',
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
  whatsapp_ad_prefill: 'Mbote, nabengi yo mpo na campagne « {title} » na NAYOPRO.',
  whatsapp_partner_prefill: 'Mbote {name}, nawuti na bannière ya Baninga NAYOPRO.',

  market_buy: 'Kosomba',
  market_sell: 'Koteka',
  market_publish_title: 'Tia eloko ya koteka na Zando NAYOPRO',
  market_publish_desc: 'Teka biloko na yo ya botongi, ciment, zelu, fer to futisa ba engins BTP mbala moko na Kinshasa.',
  market_publish_cta: 'Koma Moteki / Tia eloko',
  market_whatsapp_seller: 'WhatsApp Moteki',
  market_whatsapp_buy_prefill: 'Mbote, nalingi kosomba {name} ({price}) oyo namoni na Zando NAYOPRO.',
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
  jobs_whatsapp_help: 'Mbote NAYOPRO - Misala & Stages.',
  companies_view_profile: 'Tala profil',

  app_inactivity_warning: 'Keba : compte na yo esali mikolo 55 te. Soki mikolo 60 ekoki kozanga mosala, ekokangama na pause.',
  app_profile_intervention: 'Profil / Mosala',
  app_orders_quotes_invoices: 'Bolandi ba commandes / devis / factures',
  error_connection_title: 'Boyokani na ba données ya internet ekatani',
  error_unexpected: 'Libunga ya kofungola ebimi.',
  error_reload: 'Fungola NAYOPRO lisusu',

  admin_lang_section_badge: 'F) Nkota ya site · Firebase settings/app',
  admin_lang_section_title: 'Lokota ya liboso & Nkota oyo ezali kosala na NAYOPRO',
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
  footer_scan_qr: 'Scan the QR Code to open NAYOPRO',
  footer_copyright: '© 2026 NAYOPRO - Kinshasa, DRC',

  splash_title: 'NAYOPRO - Expertise without borders',
  splash_tagline: 'Expertise without borders',
  splash_skip: 'Skip →',
  splash_discover: 'Discover →',

  title_home: 'Find an expert in Kinshasa in 2 minutes',
  subtitle_home: 'Plumber, mason, electrician, starting at 10,000 CDF. 24/7.',
  hero_img_alt: 'Congolese artisan working in Kinshasa - NAYOPRO',
  btn_find_expert: 'Find an expert',
  stat_reviews: '★ 4.8/5 (client reviews)',
  stat_verified_experts: 'verified experts',
  stat_interventions: 'completed jobs',

  services_popular_title: 'Popular Services in Kinshasa',
  service_badge_247: '24/7',
  service_features: 'Features',
  service_btn_find_nayo: 'Find a NAYOPRO expert',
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
  whatsapp_ad_prefill: 'Hello, I am contacting you regarding your campaign "{title}" on NAYOPRO.',
  whatsapp_partner_prefill: 'Hello {name}, I am reaching out from the NAYOPRO Partners banner.',

  market_buy: 'Buy',
  market_sell: 'Sell',
  market_publish_title: 'Post an item on NAYOPRO Market',
  market_publish_desc: 'Sell building materials, cement, sand, rebar or rent construction equipment directly to buyers in Kinshasa.',
  market_publish_cta: 'Become a Seller / Post a product',
  market_whatsapp_seller: 'WhatsApp Seller',
  market_whatsapp_buy_prefill: 'Hello, I would like to buy {name} ({price}) listed on NAYOPRO Market.',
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
  jobs_whatsapp_help: 'Hello NAYOPRO - Jobs & Internships.',
  companies_view_profile: 'View Profile',

  app_inactivity_warning: 'Warning: your account has been inactive for over 55 days. Without activity, it will be paused automatically at 60 days.',
  app_profile_intervention: 'Profile / Job',
  app_orders_quotes_invoices: 'Orders / Quotes / Invoices',
  error_connection_title: 'Connection to online data interrupted',
  error_unexpected: 'Unexpected loading error.',
  error_reload: 'Reload NAYOPRO',

  admin_lang_section_badge: 'F) Site Languages · Firebase settings/app',
  admin_lang_section_title: 'Default Language & Active Languages on NAYOPRO',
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

const SW_TRANSLATIONS: SiteTranslations = {
  header_tagline: 'UTAALAMU BILA MIPAKA',
  btn_open_menu: 'Fungua menyu',
  btn_close_menu: 'Funga menyu',
  nav_main_menu: 'Menyu kuu',
  nav_mobile_bar: 'Upau wa menyu ya simu',
  nav_expert: 'Wataalamu',
  nav_market: 'Soko',
  nav_jobs: 'Ajira',
  nav_companies: 'Kampuni',
  btn_signup: 'Jisajili',
  footer_scan_qr: 'Changanua msimbo wa QR kufungua NAYOPRO',
  footer_copyright: '© 2026 NAYOPRO - Kinshasa, DRC',

  splash_title: 'NAYOPRO - Utaalamu bila mipaka',
  splash_tagline: 'Utaalamu bila mipaka',
  splash_skip: 'Ruka →',
  splash_discover: 'Gundua →',

  title_home: 'Pata mtaalamu Kinshasa ndani ya dakika 2',
  subtitle_home: 'Fundi bomba, mwashi, fundi umeme, kuanzia 10.000 CDF. 24/7.',
  hero_img_alt: 'Fundi wa Kikongo akifanya kazi Kinshasa - NAYOPRO',
  btn_find_expert: 'Tafuta mtaalamu',
  stat_reviews: '★ 4.8/5 (maoni ya wateja)',
  stat_verified_experts: 'wataalamu waliothibitishwa',
  stat_interventions: 'kazi zilizokamilika',

  services_popular_title: 'Huduma Maarufu Kinshasa',
  service_badge_247: '24/7',
  service_features: 'Sifa za huduma',
  service_btn_find_nayo: 'Pata mtaalamu wa NAYOPRO',
  service_btn_book_online: 'Weka nafasi mtandaoni',
  service_from_prefix: 'Kuanzia',
  svc_plumber_title: 'Fundi Bomba',
  svc_plumber_sub: 'ZUIA UVUJAJI WA MAJI',
  svc_mason_title: 'Mwashi',
  svc_mason_sub: 'UJENZI & MSINGI',
  svc_electrician_title: 'Fundi Umeme',
  svc_electrician_sub: 'MATENGENEZO & WAYA',
  svc_mechanic_title: 'Fundi Magari',
  svc_mechanic_sub: 'MATENGENEZO NYUMBANI',
  svc_carpenter_title: 'Seremala',
  svc_carpenter_sub: 'SAMANI & MBAO MAALUM',
  svc_painter_title: 'Mpaka Rangi',
  svc_painter_sub: 'UMALIZIAJI & MAPAMBO',
  svc_hairdresser_title: 'Kinyozi / Saluni',
  svc_hairdresser_sub: 'SALUNI & NYUMBANI',
  svc_photographer_title: 'Mpiga Picha',
  svc_photographer_sub: 'SHEREHE & PICHA',

  experts_top_rated_title: 'Wataalamu bora karibu nawe',
  experts_see_more: 'Ona wataalamu zaidi →',
  filter_all: 'Wote',
  filter_available: 'Anapatikana sasa',
  filter_nearby: 'Karibu nami',
  filter_under_prefix: 'Chini ya',
  badge_verified_expert: '✓ Mtaalamu aliyethibitishwa',
  badge_available: 'Anapatikana',
  badge_busy: 'Ana shughuli',
  price_from_prefix: 'Kuanzia',
  btn_call: 'Piga simu',
  btn_whatsapp: 'WhatsApp',
  btn_quick_quote: 'Bei ya Haraka',

  billboard_title: 'Bango la Matangazo',
  partners_title: 'Washirika wetu wanaoaminika',
  partner_singular: 'mshirika',
  partner_plural: 'washirika',
  whatsapp_ad_prefill: 'Habari, nawasiliana nawe kuhusu tangazo lako « {title} » kwenye NAYOPRO.',
  whatsapp_partner_prefill: 'Habari {name}, nimekupata kupitia bango la Washirika NAYOPRO.',

  market_buy: 'Nunua',
  market_sell: 'Uza',
  market_publish_title: 'Chapisha bidhaa kwenye Soko la NAYOPRO',
  market_publish_desc: 'Uza vifaa vya ujenzi, saruji, mchanga, nondo au kodisha mitambo moja kwa moja Kinshasa.',
  market_publish_cta: 'Kuwa Muuzaji / Weka bidhaa',
  market_whatsapp_seller: 'WhatsApp Muuzaji',
  market_whatsapp_buy_prefill: 'Habari, nataka kununua {name} ({price}) niliyoiona kwenye Soko la NAYOPRO.',
  market_samp_cement_name: 'Saruji Giraf / Lukala - Mfuko 50kg',
  market_samp_cement_cat: 'Saruji',
  market_samp_cement_unit: 'Mfuko 50kg',
  market_samp_cement_desc: 'Saruji imara ya kijivu, kiwango cha DRC.',
  market_samp_sand_name: 'Mchanga wa njano wa mto - Lori 10m³',
  market_samp_sand_cat: 'Mchanga',
  market_samp_sand_unit: 'Lori',
  market_samp_sand_desc: 'Mchanga laini kwa zege na uashi.',
  market_samp_iron_name: 'Nondo 12mm - Fimbo 12m',
  market_samp_iron_cat: 'Chuma',
  market_samp_iron_unit: 'Fimbo',
  market_samp_iron_desc: 'Nondo iliyoidhinishwa kwa ujenzi imara.',
  market_samp_paint_name: 'Rangi nyeupe ya ukuta 20L',
  market_samp_paint_cat: 'Rangi',
  market_samp_paint_unit: 'Ndoo 20L',
  market_samp_paint_desc: 'Rangi ya kudumu inayoweza kuoshwa.',

  jobs_per_month: '/ mwezi',
  jobs_type_cdi: 'Kazi ya Kudumu (CDI)',
  jobs_type_cdd: 'Mkataba (CDD)',
  jobs_type_internship: 'Mafunzo (Stage)',
  jobs_apply_btn: 'Omba Kazi',
  jobs_whatsapp_help: 'Habari NAYOPRO - Ajira & Mafunzo.',
  companies_view_profile: 'Tazama wasifu',

  app_inactivity_warning: 'Tahadhari: akaunti yako haijatumika kwa zaidi ya siku 55. Itasimamishwa kiotomatiki baada ya siku 60.',
  app_profile_intervention: 'Wasifu / Kazi',
  app_orders_quotes_invoices: 'Maagizo / Devis / Ankara',
  error_connection_title: 'Muunganisho wa data mtandaoni umekatika',
  error_unexpected: 'Hitilafu isiyotarajiwa imetokea.',
  error_reload: 'Pakia tena NAYOPRO',

  admin_lang_section_badge: 'F) Lugha za tovuti · Firebase settings/app',
  admin_lang_section_title: 'Lugha Chaguo-msingi & Lugha Zinazotumika kwenye NAYOPRO',
  admin_lang_section_desc: 'Chagua lugha chaguo-msingi kwa wageni wapya na uwashe au uzime lugha (FR, EN, LN, SW, PT, ES). Kila mtumiaji anaweza kuhifadhi lugha yake.',
  admin_lang_default_label: 'Lugha chaguo-msingi ya tovuti',
  admin_lang_enabled_label: 'Lugha zinazopatikana kwa watumiaji',
  admin_lang_publish_btn: 'Chapisha',
  admin_lang_publishing: 'Inachapisha...',
  admin_lang_saved_notice: 'Lugha zimehifadhiwa kwenye Firebase — Chaguo-msingi: {def} · Zinazotumika: {list}!',
  admin_lang_min_one_error: 'Angalau lugha moja lazima ibaki hai.',
  admin_publish_btn: 'Chapisha',
  admin_publishing: 'Inachapisha...',
  admin_save_publish_btn: 'Hifadhi & Chapisha',
  admin_cancel_btn: 'Ghairi',
  admin_clear_btn: 'Futa',
  admin_change_btn: 'Hariri',
  admin_delete_btn: 'Ondoa',
  admin_save_settings_btn: 'Hifadhi Mipangilio',
};

const PT_TRANSLATIONS: SiteTranslations = {
  header_tagline: 'EXPERIÊNCIA SEM FRONTEIRAS',
  btn_open_menu: 'Abrir menu',
  btn_close_menu: 'Fechar menu',
  nav_main_menu: 'Menu principal',
  nav_mobile_bar: 'Barra de navegação móvel',
  nav_expert: 'Especialistas',
  nav_market: 'Mercado',
  nav_jobs: 'Empregos',
  nav_companies: 'Empresas',
  btn_signup: 'Registar',
  footer_scan_qr: 'Digitalize o Código QR para abrir o NAYOPRO',
  footer_copyright: '© 2026 NAYOPRO - Kinshasa, RDC',

  splash_title: 'NAYOPRO - Experiência sem fronteiras',
  splash_tagline: 'Experiência sem fronteiras',
  splash_skip: 'Saltar →',
  splash_discover: 'Descobrir →',

  title_home: 'Encontre um especialista em Kinshasa em 2 minutos',
  subtitle_home: 'Canalizador, pedreiro, eletricista, desde 10.000 CDF. 24h/24 7d/7.',
  hero_img_alt: 'Artesão congolês a trabalhar em Kinshasa - NAYOPRO',
  btn_find_expert: 'Encontrar especialista',
  stat_reviews: '★ 4.8/5 (avaliações de clientes)',
  stat_verified_experts: 'especialistas verificados',
  stat_interventions: 'intervenções',

  services_popular_title: 'Serviços Populares em Kinshasa',
  service_badge_247: '24h/24 7d/7',
  service_features: 'Características',
  service_btn_find_nayo: 'Encontrar especialista NAYOPRO',
  service_btn_book_online: 'Reservar online',
  service_from_prefix: 'A partir de',
  svc_plumber_title: 'Canalizador',
  svc_plumber_sub: 'EVITE FUGAS DE ÁGUA',
  svc_mason_title: 'Pedreiro',
  svc_mason_sub: 'CONSTRUÇÃO & ALVENARIA',
  svc_electrician_title: 'Eletricista',
  svc_electrician_sub: 'REPARAÇÃO & INSTALAÇÃO',
  svc_mechanic_title: 'Mecânico',
  svc_mechanic_sub: 'REPARAÇÃO AUTO AO DOMICÍLIO',
  svc_carpenter_title: 'Marceneiro',
  svc_carpenter_sub: 'MÓVEIS & CARPINTARIA SOB MEDIDA',
  svc_painter_title: 'Pintor',
  svc_painter_sub: 'ACABAMENTO & DECORAÇÃO',
  svc_hairdresser_title: 'Cabeleireiro',
  svc_hairdresser_sub: 'SALÃO & DOMICÍLIO',
  svc_photographer_title: 'Fotógrafo',
  svc_photographer_sub: 'EVENTOS & RETRATOS',

  experts_top_rated_title: 'Especialistas mais bem avaliados perto de si',
  experts_see_more: 'Ver mais especialistas →',
  filter_all: 'Todos',
  filter_available: 'Disponível agora',
  filter_nearby: 'Perto de mim',
  filter_under_prefix: 'Menos de',
  badge_verified_expert: '✓ Especialista verificado',
  badge_available: 'Disponível',
  badge_busy: 'Ocupado',
  price_from_prefix: 'Desde',
  btn_call: 'Ligar',
  btn_whatsapp: 'WhatsApp',
  btn_quick_quote: 'Orçamento Rápido',

  billboard_title: 'Painel Publicitário',
  partners_title: 'Os nossos parceiros de confiança',
  partner_singular: 'parceiro',
  partner_plural: 'parceiros',
  whatsapp_ad_prefill: 'Olá, contacto-o relativamente à sua campanha « {title} » no NAYOPRO.',
  whatsapp_partner_prefill: 'Olá {name}, venho através do banner de Parceiros NAYOPRO.',

  market_buy: 'Comprar',
  market_sell: 'Vender',
  market_publish_title: 'Publicar um anúncio no Mercado NAYOPRO',
  market_publish_desc: 'Venda materiais de construção, cimento, areia, ferro ou alugue máquinas diretamente em Kinshasa.',
  market_publish_cta: 'Tornar-se Vendedor / Publicar produto',
  market_whatsapp_seller: 'WhatsApp Vendedor',
  market_whatsapp_buy_prefill: 'Olá, gostaria de comprar {name} ({price}) visto no Mercado NAYOPRO.',
  market_samp_cement_name: 'Cimento Giraf / Lukala - Saco 50kg',
  market_samp_cement_cat: 'Cimento',
  market_samp_cement_unit: 'Saco 50kg',
  market_samp_cement_desc: 'Cimento cinzento de alta resistência, norma RDC.',
  market_samp_sand_name: 'Areia amarela do rio - Camião 10m³',
  market_samp_sand_cat: 'Areia',
  market_samp_sand_unit: 'Camião',
  market_samp_sand_desc: 'Areia fina de rio para betão e alvenaria.',
  market_samp_iron_name: 'Ferro de construção 12mm - Barra 12m',
  market_samp_iron_cat: 'Ferro',
  market_samp_iron_unit: 'Barra',
  market_samp_iron_desc: 'Varão de aço certificado para construção.',
  market_samp_paint_name: 'Tinta acetinada branca 20L',
  market_samp_paint_cat: 'Tinta',
  market_samp_paint_unit: 'Balde 20L',
  market_samp_paint_desc: 'Tinta lavável de alta durabilidade para paredes.',

  jobs_per_month: '/ mês',
  jobs_type_cdi: 'Contrato Permanente',
  jobs_type_cdd: 'Contrato a Prazo',
  jobs_type_internship: 'Estágio',
  jobs_apply_btn: 'Candidatar-se',
  jobs_whatsapp_help: 'Olá NAYOPRO - Emprego & Estágios.',
  companies_view_profile: 'Ver perfil',

  app_inactivity_warning: 'Atenção: a sua conta está inativa há mais de 55 dias. Será colocada em pausa aos 60 dias.',
  app_profile_intervention: 'Perfil / Intervenção',
  app_orders_quotes_invoices: 'Encomendas / Orçamentos / Faturas',
  error_connection_title: 'Ligação aos dados online interrompida',
  error_unexpected: 'Erro inesperado ao carregar.',
  error_reload: 'Recarregar NAYOPRO',

  admin_lang_section_badge: 'F) Idiomas do site · Firebase settings/app',
  admin_lang_section_title: 'Idioma Padrão & Idiomas Ativos no NAYOPRO',
  admin_lang_section_desc: 'Escolha o idioma padrão para novos visitantes e ative ou desative os idiomas disponíveis (FR, EN, LN, SW, PT, ES). Cada utilizador pode escolher e guardar o seu idioma.',
  admin_lang_default_label: 'Idioma padrão do site',
  admin_lang_enabled_label: 'Idiomas ativos para utilizadores',
  admin_lang_publish_btn: 'Publicar',
  admin_lang_publishing: 'A publicar...',
  admin_lang_saved_notice: 'Idiomas guardados no Firebase (settings/app) — Padrão: {def} · Ativos: {list}!',
  admin_lang_min_one_error: 'Pelo menos um idioma deve permanecer ativo no site.',
  admin_publish_btn: 'Publicar',
  admin_publishing: 'A publicar...',
  admin_save_publish_btn: 'Guardar & Publicar',
  admin_cancel_btn: 'Cancelar',
  admin_clear_btn: 'Limpar',
  admin_change_btn: 'Editar',
  admin_delete_btn: 'Eliminar',
  admin_save_settings_btn: 'Guardar Definições',
};

const ES_TRANSLATIONS: SiteTranslations = {
  header_tagline: 'EXPERIENCIA SIN FRONTERAS',
  btn_open_menu: 'Abrir menú',
  btn_close_menu: 'Cerrar menú',
  nav_main_menu: 'Menú principal',
  nav_mobile_bar: 'Barra de navegación móvil',
  nav_expert: 'Expertos',
  nav_market: 'Mercado',
  nav_jobs: 'Empleo',
  nav_companies: 'Empresas',
  btn_signup: 'Registrarse',
  footer_scan_qr: 'Escanea el código QR para abrir NAYOPRO',
  footer_copyright: '© 2026 NAYOPRO - Kinshasa, RDC',

  splash_title: 'NAYOPRO - Experiencia sin fronteras',
  splash_tagline: 'Experiencia sin fronteras',
  splash_skip: 'Saltar →',
  splash_discover: 'Descubrir →',

  title_home: 'Encuentra un experto en Kinshasa en 2 minutos',
  subtitle_home: 'Fontanero, albañil, electricista, desde 10.000 CDF. 24h/24 7d/7.',
  hero_img_alt: 'Artesano congoleño trabajando en Kinshasa - NAYOPRO',
  btn_find_expert: 'Buscar un experto',
  stat_reviews: '★ 4.8/5 (reseñas de clientes)',
  stat_verified_experts: 'expertos verificados',
  stat_interventions: 'intervenciones',

  services_popular_title: 'Servicios Populares en Kinshasa',
  service_badge_247: '24h/24 7d/7',
  service_features: 'Características',
  service_btn_find_nayo: 'Encontrar experto NAYOPRO',
  service_btn_book_online: 'Reservar en línea',
  service_from_prefix: 'Desde',
  svc_plumber_title: 'Fontanero',
  svc_plumber_sub: 'EVITA FUGAS DE AGUA',
  svc_mason_title: 'Albañil',
  svc_mason_sub: 'CONSTRUCCIÓN & OBRA',
  svc_electrician_title: 'Electricista',
  svc_electrician_sub: 'REPARACIÓN & INSTALACIÓN',
  svc_mechanic_title: 'Mecánico',
  svc_mechanic_sub: 'REPARACIÓN AUTO A DOMICILIO',
  svc_carpenter_title: 'Carpintero',
  svc_carpenter_sub: 'MUEBLES & CARPINTERÍA A MEDIDA',
  svc_painter_title: 'Pintor',
  svc_painter_sub: 'ACABADOS & DECORACIÓN',
  svc_hairdresser_title: 'Peluquero',
  svc_hairdresser_sub: 'SALÓN & DOMICILIO',
  svc_photographer_title: 'Fotógrafo',
  svc_photographer_sub: 'EVENTOS & RETRATOS',

  experts_top_rated_title: 'Expertos mejor valorados cerca de ti',
  experts_see_more: 'Ver más expertos →',
  filter_all: 'Todos',
  filter_available: 'Disponible ahora',
  filter_nearby: 'Cerca de mí',
  filter_under_prefix: 'Menos de',
  badge_verified_expert: '✓ Experto verificado',
  badge_available: 'Disponible',
  badge_busy: 'Ocupado',
  price_from_prefix: 'Desde',
  btn_call: 'Llamar',
  btn_whatsapp: 'WhatsApp',
  btn_quick_quote: 'Presupuesto Rápido',

  billboard_title: 'Panel Publicitario',
  partners_title: 'Nuestros socios de confianza',
  partner_singular: 'socio',
  partner_plural: 'socios',
  whatsapp_ad_prefill: 'Hola, te contacto por tu campaña « {title} » en NAYOPRO.',
  whatsapp_partner_prefill: 'Hola {name}, te escribo desde el banner de Socios NAYOPRO.',

  market_buy: 'Comprar',
  market_sell: 'Vender',
  market_publish_title: 'Publicar un anuncio en el Mercado NAYOPRO',
  market_publish_desc: 'Vende materiales de construcción, cemento, arena, hierro o alquila maquinaria directamente en Kinshasa.',
  market_publish_cta: 'Hacerse Vendedor / Publicar producto',
  market_whatsapp_seller: 'WhatsApp Vendedor',
  market_whatsapp_buy_prefill: 'Hola, quiero comprar {name} ({price}) visto en el Mercado NAYOPRO.',
  market_samp_cement_name: 'Cemento Giraf / Lukala - Saco 50kg',
  market_samp_cement_cat: 'Cemento',
  market_samp_cement_unit: 'Saco 50kg',
  market_samp_cement_desc: 'Cemento gris de alta resistencia, norma RDC.',
  market_samp_sand_name: 'Arena amarilla de río - Camión 10m³',
  market_samp_sand_cat: 'Arena',
  market_samp_sand_unit: 'Camión',
  market_samp_sand_desc: 'Arena fina de río para hormigón y albañilería.',
  market_samp_iron_name: 'Hierro de construcción 12mm - Barra 12m',
  market_samp_iron_cat: 'Hierro',
  market_samp_iron_unit: 'Barra',
  market_samp_iron_desc: 'Varilla de acero certificada para construcción.',
  market_samp_paint_name: 'Pintura satinada blanca 20L',
  market_samp_paint_cat: 'Pintura',
  market_samp_paint_unit: 'Cubo 20L',
  market_samp_paint_desc: 'Pintura lavable de alta durabilidad para paredes.',

  jobs_per_month: '/ mes',
  jobs_type_cdi: 'Empleo Indefinido',
  jobs_type_cdd: 'Contrato Temporal',
  jobs_type_internship: 'Prácticas',
  jobs_apply_btn: 'Postularse',
  jobs_whatsapp_help: 'Hola NAYOPRO - Empleo & Prácticas.',
  companies_view_profile: 'Ver perfil',

  app_inactivity_warning: 'Atención: tu cuenta lleva más de 55 días inactiva. Se pausará automáticamente a los 60 días.',
  app_profile_intervention: 'Perfil / Intervención',
  app_orders_quotes_invoices: 'Pedidos / Presupuestos / Facturas',
  error_connection_title: 'Conexión con los datos en línea interrumpida',
  error_unexpected: 'Error inesperado al cargar.',
  error_reload: 'Recargar NAYOPRO',

  admin_lang_section_badge: 'F) Idiomas del sitio · Firebase settings/app',
  admin_lang_section_title: 'Idioma Predeterminado & Idiomas Activos en NAYOPRO',
  admin_lang_section_desc: 'Elige el idioma predeterminado para nuevos visitantes y activa o desactiva los idiomas disponibles (FR, EN, LN, SW, PT, ES). Cada usuario puede elegir y guardar su idioma.',
  admin_lang_default_label: 'Idioma predeterminado del sitio',
  admin_lang_enabled_label: 'Idiomas activos para usuarios',
  admin_lang_publish_btn: 'Publicar',
  admin_lang_publishing: 'Publicando...',
  admin_lang_saved_notice: 'Idiomas guardados en Firebase (settings/app) — Predeterminado: {def} · Activos: {list}!',
  admin_lang_min_one_error: 'Al menos un idioma debe permanecer activo en el sitio.',
  admin_publish_btn: 'Publicar',
  admin_publishing: 'Publicando...',
  admin_save_publish_btn: 'Guardar & Publicar',
  admin_cancel_btn: 'Cancelar',
  admin_clear_btn: 'Borrar',
  admin_change_btn: 'Editar',
  admin_delete_btn: 'Eliminar',
  admin_save_settings_btn: 'Guardar Ajustes',
};

export const translations: Record<SiteLanguage, SiteTranslations> = {
  fr: FR_TRANSLATIONS,
  ln: LN_TRANSLATIONS,
  en: EN_TRANSLATIONS,
  sw: SW_TRANSLATIONS,
  pt: PT_TRANSLATIONS,
  es: ES_TRANSLATIONS,
};

export function getSiteTranslations(lang: AppLanguage): SiteTranslations {
  return translations[lang] || translations.fr;
}

export function formatTranslation(template: string, vars: Record<string, string | number>): string {
  let out = template;
  for (const [k, v] of Object.entries(vars)) {
    out = out.split(`{${k}}`).join(String(v));
  }
  return out;
}
