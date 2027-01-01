import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AppLanguage, SiteLanguage } from '../types.ts';
import {
  SITE_LANGUAGES,
  formatTranslation,
  getSiteTranslations,
  translations,
  type SiteTranslations,
} from './translations/index.ts';

export { SITE_LANGUAGES, formatTranslation, getSiteTranslations, translations, type SiteTranslations };

export interface Dictionary {
  heroTitleFr: string;
  heroTitleLn: string;
  heroSub: string;
  ctaSearch: string;
  ctaSell: string;
  ctaJob: string;
  ctaRegister: string;
  ctaCode: string;
  voiceWelcome: string;
  listenBtn: string;
  voiceSearchBtn: string;
  photoSearchBtn: string;
  callHelpBtn: string;
  mapTitle: string;
  callNormalBtn: string;
  whatsappBtn: string;
  likeBtn: string;
  commentBtn: string;
  reportBtn: string;
  seeAllAdsBtn: string;
  seeVideoBtn: string;
  seeHighQualityBtn: string;
  searchPlaceholder: string;
  searchKinshasaPlaceholder: string;
  searchBtn: string;
  deptsTitle: string;
  deptsAndServicesTitle: string;
  deptsAdminTitle: string;
  chooseDeptTitle: string;
  chooseServiceTitle: string;
  slogan: string;
  lightModeLabel: string;
  lightModeActive: string;
  darkModeLabel: string;
  darkModeActive: string;
  weakConnBanner: string;
  loginBtn: string;
  registerBtn: string;
  conditionsBtn: string;
  partnersTickerTitle: string;
  partnersSectionTitle: string;
  billboardHeaderTitle: string;
  problemModalTitle: string;
  problemPhotoStepBtn: string;
  problemDescPlaceholder: string;
  problemDeptLabel: string;
  problemCommuneLabel: string;
  problemWhatsappLabel: string;
  problemSubmitBtn: string;
  problemSuccessPrefix: string;
  acceptTermsLabel: string;
  acceptTermsRequired: string;
  backHomeBtn: string;
  comingSoonJoin: string;
  // Navigation & Drawer
  navHome: string;
  navExperts: string;
  navMarket: string;
  navProfile: string;
  drawerProfile: string;
  drawerEspace: string;
  drawerLoginCode: string;
  drawerDeptsServices: string;
  drawerLanguage: string;
  drawerLightMode: string;
  drawerDarkMode: string;
  drawerSettings: string;
  drawerHelp: string;
  drawerConditions: string;
  drawerContact: string;
  drawerAbout: string;
  drawerCallNayo: string;
  installAppBtn: string;
  installAppSubtitle: string;
  // Home A-K sections
  trustBarText: string;
  howItWorksTitle: string;
  howStep1Title: string;
  howStep1Desc: string;
  howStep2Title: string;
  howStep2Desc: string;
  howStep3Title: string;
  howStep3Desc: string;
  featuredExpertsTitle: string;
  seeAllExpertsBtn: string;
  featuredMarketTitle: string;
  seeAllMarketBtn: string;
  addReserveBtn: string;
  testimonialsTitle: string;
  verifiedBadgeLabel: string;
  busyBadgeLabel: string;
  availableBadgeLabel: string;
  // Footer
  footerSettings: string;
  footerConditions: string;
  footerPrivacy: string;
  footerCopyright: string;
  // Market
  marketTitle: string;
  marketTabMaterials: string;
  marketTabCrane: string;
  marketTabShop: string;
  // Espace NAYOPRO (Provider Dashboard)
  proGreeting: string;
  proMetricRequests: string;
  proMetricClients: string;
  proMetricEarnings: string;
  proAvailableToggleOn: string;
  proAvailableToggleOff: string;
  // Mon Profil
  profileRequests: string;
  profileEarnings: string;
  profileFavorites: string;
  profileMyShop: string;
  profilePhone: string;
  profileQuartier: string;
  profileVerifiedPendingHint: string;
  // Payments & Plans
  paymentMethodsTitle: string;
  planFreeLabel: string;
  planExpertLabel: string;
  planShopLabel: string;
  planPartnerWeekLabel: string;
  planPartnerMonthLabel: string;
  planCommissionLabel: string;
  // Privacy / Help / About / Settings
  privacyTitle: string;
  helpTitle: string;
  aboutTitle: string;
  settingsTitle: string;
}

const DICTIONARIES: Record<AppLanguage, Dictionary> = {
  fr: {
    heroTitleFr: 'Tu cherches un expert proche de toi ?',
    heroTitleLn: 'Oza na posa ya moto ya musala ?',
    heroSub: 'Experts vérifiés, matériaux & services partout à Kinshasa et en RDC.',
    ctaSearch: 'JE CHERCHE UN EXPERT',
    ctaSell: 'JE VEUX VENDRE',
    ctaJob: 'JE CHERCHE UN EMPLOI',
    ctaRegister: "JE M'INSCRIS - C'EST GRATUIT",
    ctaCode: "J'AI DÉJÀ MON CODE",
    voiceWelcome: "Oyo eza NAYOPRO, pona koluka moto ya musala pembeni na yo. Finika na bouton ya vert pona koluka.",
    listenBtn: 'Écouter Lingala / FR',
    voiceSearchBtn: 'Parler (Micro)',
    photoSearchBtn: 'Photo problème',
    callHelpBtn: 'Appeler NAYOPRO',
    mapTitle: 'Carte NAYOPRO - Trouve ton expert proche de toi',
    callNormalBtn: 'Appeler',
    whatsappBtn: 'WhatsApp',
    likeBtn: "J'AIME",
    commentBtn: 'COMMENTAIRE',
    reportBtn: 'Signaler',
    seeAllAdsBtn: 'VOIR TOUTES LES PUBS',
    seeVideoBtn: 'VOIR LA VIDÉO',
    seeHighQualityBtn: 'VOIR EN HAUTE QUALITÉ',
    searchPlaceholder: 'Plombier, Électricien, Sable, Ciment...',
    searchKinshasaPlaceholder: 'Que cherchez-vous à Kinshasa ?',
    searchBtn: 'Rechercher',
    deptsTitle: 'Départements & Services',
    deptsAndServicesTitle: 'Départements & Services',
    deptsAdminTitle: 'Gestion Départements & Services',
    chooseDeptTitle: 'Choisissez un Département & Service',
    chooseServiceTitle: 'Choisissez un Service',
    slogan: "L'EXPERTISE SANS FRONTIÈRES",
    lightModeLabel: 'Mode Léger',
    lightModeActive: 'Mode Léger ON',
    darkModeLabel: 'Mode Sombre',
    darkModeActive: 'Mode Sombre ON',
    weakConnBanner: 'Connexion faible - Affichage optimisé 2G (Mode Léger)',
    loginBtn: 'SE CONNECTER',
    registerBtn: "S'INSCRIRE",
    conditionsBtn: 'Conditions',
    partnersTickerTitle: 'NOS PARTENAIRES',
    partnersSectionTitle: 'NOS PARTENAIRES',
    billboardHeaderTitle: 'PANNEAU PUBLICITAIRE NAYOPRO - Nos Experts et Nos Offres',
    problemModalTitle: "MONTRE TON PROBLÈME EN PHOTO - On va t'envoyer le bon expert",
    problemPhotoStepBtn: '+ PRENDRE UNE PHOTO / CHOISIR UNE PHOTO',
    problemDescPlaceholder: 'Écris ton problème en 1 phrase (ex: Mon tuyau a cassé dans la cuisine, l’eau coule partout)',
    problemDeptLabel: 'Choisis 1 seul dans Départements & Services',
    problemCommuneLabel: 'Ta Commune / Ville',
    problemWhatsappLabel: 'Ton Numéro WhatsApp',
    problemSubmitBtn: 'ENVOYER MON PROBLÈME',
    problemSuccessPrefix: 'Merci, ton problème est envoyé. Un expert va te contacter sur WhatsApp dans quelques minutes.',
    acceptTermsLabel: "J'ai lu et j'accepte les Conditions NAYOPRO",
    acceptTermsRequired: 'Cochez obligatoirement la case « J’ai lu et j’accepte les Conditions NAYOPRO » avant de continuer.',
    backHomeBtn: "RETOUR À L'ACCUEIL",
    comingSoonJoin: 'Bientôt disponible, inscris-toi',
    navHome: 'Accueil',
    navExperts: 'Experts',
    navMarket: 'Marché',
    navProfile: 'Mon Profil',
    drawerProfile: 'Mon Profil',
    drawerEspace: 'Espace NAYOPRO',
    drawerLoginCode: "Se Connecter / J'ai déjà mon code",
    drawerDeptsServices: 'Départements & Services',
    drawerLanguage: 'Langue',
    drawerLightMode: 'Mode Léger',
    drawerDarkMode: 'Mode Sombre',
    drawerSettings: 'Paramètres',
    drawerHelp: 'Aide',
    drawerConditions: 'Conditions',
    drawerContact: 'Contact',
    drawerAbout: 'À propos de NAYOPRO',
    drawerCallNayo: 'Appeler NAYOPRO',
    installAppBtn: "Installer l'application",
    installAppSubtitle: 'PWA rapide <2s même en 2G',
    trustBarText: '500+ Experts Vérifiés | 1.200+ Clients Satisfaits | Kinshasa - Gombe, Bandal, Matonge, Kintambo',
    howItWorksTitle: 'COMMENT ÇA MARCHE',
    howStep1Title: '1. Recherchez',
    howStep1Desc: 'Tapez un métier ou choisissez dans Départements & Services.',
    howStep2Title: '2. Appelez ou WhatsApp',
    howStep2Desc: 'Contactez directement un expert vérifié dans votre commune.',
    howStep3Title: '3. Intervention & Paiement',
    howStep3Desc: 'Travail validé sur place, paiement sécurisé après satisfaction.',
    featuredExpertsTitle: 'EXPERTS EN VEDETTE',
    seeAllExpertsBtn: 'Voir tous les Experts',
    featuredMarketTitle: 'MARCHÉ',
    seeAllMarketBtn: 'Voir tout le Marché',
    addReserveBtn: 'Ajouter / Réserver',
    testimonialsTitle: 'TÉMOIGNAGES',
    verifiedBadgeLabel: 'Vérifié',
    busyBadgeLabel: 'Occupé',
    availableBadgeLabel: 'Disponible',
    footerSettings: 'Paramètres',
    footerConditions: 'Conditions',
    footerPrivacy: 'Confidentialité',
    footerCopyright: '© NAYOPRO 2026 Kinshasa',
    marketTitle: 'Marché NAYOPRO Kinshasa',
    marketTabMaterials: 'Matériaux',
    marketTabCrane: 'Location Grue',
    marketTabShop: 'Boutique',
    proGreeting: 'Bonjour',
    proMetricRequests: 'Demandes',
    proMetricClients: 'Clients',
    proMetricEarnings: 'Gains',
    proAvailableToggleOn: 'Je suis Disponible',
    proAvailableToggleOff: 'Occupé (Hors ligne)',
    profileRequests: 'Mes Demandes',
    profileEarnings: 'Mes Gains',
    profileFavorites: 'Mes Favoris',
    profileMyShop: 'Ma Boutique',
    profilePhone: 'Téléphone',
    profileQuartier: 'Quartier',
    profileVerifiedPendingHint: 'Badge Vérifié attribué uniquement avec Photo réelle + Pièce ID vérifiée + WhatsApp vérifié.',
    paymentMethodsTitle: 'Moyens de paiement acceptés',
    planFreeLabel: 'Gratuit — Inscription & recherche',
    planExpertLabel: 'Pack Expert : 5.000 Fc / mois',
    planShopLabel: 'Pack Boutique : 10.000 Fc / mois',
    planPartnerWeekLabel: 'Bannière Partenaires : 50.000 Fc / semaine',
    planPartnerMonthLabel: 'Bannière Partenaires : 150.000 Fc / mois',
    planCommissionLabel: '0% commission · Paiement en Francs Congolais uniquement.',
    privacyTitle: 'Confidentialité & Protection des Données',
    helpTitle: 'Centre d’Aide NAYOPRO Kinshasa',
    aboutTitle: 'À propos de NAYOPRO',
    settingsTitle: 'Paramètres de l’Application',
  },
  ln: {
    heroTitleFr: 'Oza na posa ya moto ya musala pembeni na yo ?',
    heroTitleLn: 'Bato ya mosala ya solo mpe ya mbangu na Kinshasa',
    heroSub: 'Ba experts ya solo, bisaleli mpe mosala na Kinshasa mpe RDC mobimba.',
    ctaSearch: 'NALUKI EXPERT',
    ctaSell: 'NALINGI KOTEKA',
    ctaJob: 'NALUKI MUSALA',
    ctaRegister: 'KOMIKOMISA - OFELE',
    ctaCode: 'NAZA NA CODE NA NGAI',
    voiceWelcome: "Mbote! Oyo eza NAYOPRO. Finika na bouton ya vert pona koluka plombier, électricien to zelu pembeni na yo.",
    listenBtn: 'Yoka na Lingala',
    voiceSearchBtn: 'Loba (Micro)',
    photoSearchBtn: 'Photo ya Likambo',
    callHelpBtn: 'Bengisa NAYOPRO',
    mapTitle: 'Carte NAYOPRO - Zua moto ya musala pembeni na yo',
    callNormalBtn: 'Benga',
    whatsappBtn: 'WhatsApp',
    likeBtn: 'LINGA',
    commentBtn: 'TIKA COMMENTAIRE',
    reportBtn: 'Signaler',
    seeAllAdsBtn: 'TALA BA PUBS NYONSO',
    seeVideoBtn: 'TALA VIDÉO',
    seeHighQualityBtn: 'TALA NA QUALITÉ YA MALAMU',
    searchPlaceholder: 'Plombier, Zelu, Courant, Ciment...',
    searchKinshasaPlaceholder: 'Ozali koluka nini na Kinshasa ?',
    searchBtn: 'Luka',
    deptsTitle: 'Bitape & Misala',
    deptsAndServicesTitle: 'Bitape & Misala',
    deptsAdminTitle: 'Bobongisi Bitape & Misala',
    chooseDeptTitle: 'Pona Etape & Mosala moko',
    chooseServiceTitle: 'Pona Mosala moko',
    slogan: 'BOYEBI KOZANGA NDELO',
    lightModeLabel: 'Mode ya Pɛpɛlɛ',
    lightModeActive: 'Mode ya Pɛpɛlɛ ON',
    darkModeLabel: 'Mode ya Molili',
    darkModeActive: 'Mode ya Molili ON',
    weakConnBanner: 'Réseau elɛmbi - Mode ya Pɛpɛlɛ 2G eza kosala',
    loginBtn: 'KOTA',
    registerBtn: 'KOMIKOMISA',
    conditionsBtn: 'Mibeko',
    partnersTickerTitle: 'BANINGA NA BISO',
    partnersSectionTitle: 'BANINGA NA BISO',
    billboardHeaderTitle: 'ETANDA YA BA PUBS NAYOPRO - Ba Experts mpe Ba Offres',
    problemModalTitle: 'LAKISA LIKAMBO NA YO NA PHOTO - Tokotindela yo expert ya malamu',
    problemPhotoStepBtn: '+ KANGOLA PHOTO / PONA PHOTO',
    problemDescPlaceholder: 'Koma likambo na yo na phrase moko (ndakisa: Tuyau epasuki na cuisine, mayi ezali kotanga)',
    problemDeptLabel: 'Pona etape moko na Bitape & Misala',
    problemCommuneLabel: 'Commune / Engumba na yo',
    problemWhatsappLabel: 'Numéro WhatsApp na yo',
    problemSubmitBtn: 'TINDA LIKAMBO NA NGAI',
    problemSuccessPrefix: 'Matondi, likambo na yo etindami. Expert akobenga yo na WhatsApp mwa miniti moke.',
    acceptTermsLabel: 'Natangi mpe nandimi Mibeko ya NAYOPRO',
    acceptTermsRequired: 'Finika liboso na case « Natangi mpe nandimi Mibeko ya NAYOPRO ».',
    backHomeBtn: 'ZONGELA ACCUEIL',
    comingSoonJoin: 'Ekozala mosika te, komikomisa',
    navHome: 'Accueil',
    navExperts: 'Experts',
    navMarket: 'Zando',
    navProfile: 'Profil na Ngai',
    drawerProfile: 'Profil na Ngai',
    drawerEspace: 'Espace NAYOPRO',
    drawerLoginCode: 'Kokota / Naza na code na ngai',
    drawerDeptsServices: 'Bitape & Misala',
    drawerLanguage: 'Lokota',
    drawerLightMode: 'Mode ya Pɛpɛlɛ',
    drawerDarkMode: 'Mode ya Molili',
    drawerSettings: 'Mabongisi',
    drawerHelp: 'Lisalisi',
    drawerConditions: 'Mibeko',
    drawerContact: 'Boyokani (Contact)',
    drawerAbout: 'Mpo na NAYOPRO',
    drawerCallNayo: 'Bengisa NAYOPRO',
    installAppBtn: 'Tia application na téléphone',
    installAppSubtitle: 'PWA mbangu <2s ata na 2G',
    trustBarText: '500+ Ba Experts Endimami | 1.200+ Ba Clients Basɛpɛli | Kinshasa - Gombe, Bandal, Matonge, Kintambo',
    howItWorksTitle: 'NDENGE ESALAKA',
    howStep1Title: '1. Luka',
    howStep1Desc: 'Koma mosala to pona na Bitape & Misala.',
    howStep2Title: '2. Benga to WhatsApp',
    howStep2Desc: 'Solola mbala moko na expert ya solo na commune na yo.',
    howStep3Title: '3. Mosala & Kofuta',
    howStep3Desc: 'Mosala esalemi malamu, futa sima ya mosala.',
    featuredExpertsTitle: 'BA EXPERTS YA MALAMU MINGI',
    seeAllExpertsBtn: 'Tala ba Experts nyonso',
    featuredMarketTitle: 'ZANDO NAYOPRO',
    seeAllMarketBtn: 'Tala Zando mobimba',
    addReserveBtn: 'Bakisa / Bomba',
    testimonialsTitle: 'MALOBA YA BA CLIENTS',
    verifiedBadgeLabel: 'Endimami',
    busyBadgeLabel: 'Na mosala',
    availableBadgeLabel: 'Azali wana',
    footerSettings: 'Mabongisi',
    footerConditions: 'Mibeko',
    footerPrivacy: 'Bomoi bwa Nkuku',
    footerCopyright: '© NAYOPRO 2026 Kinshasa',
    marketTitle: 'Zando NAYOPRO Kinshasa',
    marketTabMaterials: 'Biloko ya Botongi',
    marketTabCrane: 'Kofutela Grue & Engins',
    marketTabShop: 'Boutique',
    proGreeting: 'Mbote',
    proMetricRequests: 'Basɛngi',
    proMetricClients: 'Ba Clients',
    proMetricEarnings: 'Mbongo',
    proAvailableToggleOn: 'Nazali wana (Disponible)',
    proAvailableToggleOff: 'Nazali na mosala',
    profileRequests: 'Ba Demandes na Ngai',
    profileEarnings: 'Mbongo na Ngai',
    profileFavorites: 'Ba Favoris',
    profileMyShop: 'Boutique na Ngai',
    profilePhone: 'Téléphone',
    profileQuartier: 'Quartier',
    profileVerifiedPendingHint: 'Badge Endimami epesamaka kaka soki Photo + Carte ID + WhatsApp endimami.',
    paymentMethodsTitle: 'Ndenge ya kofuta',
    planFreeLabel: 'Ofele — Komikomisa mpe koluka',
    planExpertLabel: 'Pack Expert : 5.000 Fc / sanza',
    planShopLabel: 'Pack Boutique : 10.000 Fc / sanza',
    planPartnerWeekLabel: 'Bannière Baninga : 50.000 Fc / poso',
    planPartnerMonthLabel: 'Bannière Baninga : 150.000 Fc / sanza',
    planCommissionLabel: '0% kɔmisiɔ · Kofuta na Francs Congolais kaka.',
    privacyTitle: 'Bobateli ya ba données',
    helpTitle: 'Lisalisi NAYOPRO Kinshasa',
    aboutTitle: 'Mpo na NAYOPRO',
    settingsTitle: 'Mabongisi ya Application',
  },
  sw: {
    heroTitleFr: 'Unatafuta mtaalamu au fundi karibu nawe ?',
    heroTitleLn: 'Wataalamu waliothibitishwa na wa haraka Kinshasa',
    heroSub: 'Wataalamu waliothibitishwa, vifaa na ajira Kinshasa na DRC kote.',
    ctaSearch: 'NATAFUTA MTAALAMU',
    ctaSell: 'NATAKA KUUZA',
    ctaJob: 'NATAFUTA KAZI',
    ctaRegister: 'JISAJILI - NI BURE',
    ctaCode: 'NINA CODE YANGU TAYARI',
    voiceWelcome: "Karibu NAYOPRO! Bonyeza kitufe cha kijani kutafuta fundi au vifaa vya ujenzi karibu nawe.",
    listenBtn: 'Sikiliza Sauti',
    voiceSearchBtn: 'Sema (Micro)',
    photoSearchBtn: 'Picha ya Tatizo',
    callHelpBtn: 'Piga Simu NAYOPRO',
    mapTitle: 'Ramani ya NAYOPRO - Pata mtaalamu karibu nawe',
    callNormalBtn: 'Piga Simu',
    whatsappBtn: 'WhatsApp',
    likeBtn: 'NAPENDA',
    commentBtn: 'ACHA MAONI',
    reportBtn: 'Ripoti',
    seeAllAdsBtn: 'ONA MATANGAZO YOTE',
    seeVideoBtn: 'TAZAMA VIDEO',
    seeHighQualityBtn: 'ONA KWA UBORA WA JUU',
    searchPlaceholder: 'Fundi bomba, Mchanga, Umeme, Saruji...',
    searchKinshasaPlaceholder: 'Unatafuta nini Kinshasa ?',
    searchBtn: 'Tafuta',
    deptsTitle: 'Idara & Huduma',
    deptsAndServicesTitle: 'Idara & Huduma',
    deptsAdminTitle: 'Usimamizi wa Idara & Huduma',
    chooseDeptTitle: 'Chagua Idara & Huduma',
    chooseServiceTitle: 'Chagua Huduma',
    slogan: 'UTAALAMU BILA MIPAKA',
    lightModeLabel: 'Hali Nyepesi',
    lightModeActive: 'Hali Nyepesi ON',
    darkModeLabel: 'Hali ya Giza',
    darkModeActive: 'Hali ya Giza ON',
    weakConnBanner: 'Mtandao dhaifu - Hali nyepesi ya 2G imewashwa',
    loginBtn: 'INGIA',
    registerBtn: 'JISAJILI',
    conditionsBtn: 'Masharti',
    partnersTickerTitle: 'WASHIRIKA WETU',
    partnersSectionTitle: 'WASHIRIKA WETU',
    billboardHeaderTitle: 'UBAO WA MATANGAZO NAYOPRO - Wataalamu na Ofa Zetu',
    problemModalTitle: 'ONYESHA TATIZO LAKO KWA PICHA - Tutakutumia mtaalamu sahihi',
    problemPhotoStepBtn: '+ PIGA PICHA / CHAGUA PICHA',
    problemDescPlaceholder: 'Andika tatizo lako kwa sentensi 1 (mfano: Bomba limepasuka jikoni, maji yanamwagika)',
    problemDeptLabel: 'Chagua moja kwenye Idara & Huduma',
    problemCommuneLabel: 'Komini / Mji wako',
    problemWhatsappLabel: 'Namba yako ya WhatsApp',
    problemSubmitBtn: 'TUMA TATIZO LANGU',
    problemSuccessPrefix: 'Asante, tatizo lako limetumwa. Mtaalamu atawasiliana nawe kwenye WhatsApp baada ya dakika chache.',
    acceptTermsLabel: 'Nimesoma na ninakubali Masharti ya NAYOPRO',
    acceptTermsRequired: 'Tafadhali weka alama kwenye « Nimesoma na ninakubali Masharti ya NAYOPRO » kabla ya kuendelea.',
    backHomeBtn: 'RUDI MWANZO',
    comingSoonJoin: 'Inakuja hivi karibuni, jisajili sasa',
    navHome: 'Mwanzo',
    navExperts: 'Wataalamu',
    navMarket: 'Soko',
    navProfile: 'Wasifu Wangu',
    drawerProfile: 'Wasifu Wangu',
    drawerEspace: 'Espace NAYOPRO',
    drawerLoginCode: 'Ingia / Nina code yangu',
    drawerDeptsServices: 'Idara & Huduma',
    drawerLanguage: 'Lugha',
    drawerLightMode: 'Hali Nyepesi',
    drawerDarkMode: 'Hali ya Giza',
    drawerSettings: 'Mipangilio',
    drawerHelp: 'Msaada',
    drawerConditions: 'Masharti',
    drawerContact: 'Mawasiliano',
    drawerAbout: 'Kuhusu NAYOPRO',
    drawerCallNayo: 'Piga Simu NAYOPRO',
    installAppBtn: 'Sakinisha Programu',
    installAppSubtitle: 'PWA ya haraka <2s hata kwa 2G',
    trustBarText: '500+ Wataalamu Waliothibitishwa | 1.200+ Wateja Walioridhika | Kinshasa - Gombe, Bandal, Matonge, Kintambo',
    howItWorksTitle: 'JINSI INAVYOFANYA KAZI',
    howStep1Title: '1. Tafuta',
    howStep1Desc: 'Andika kazi au chagua kwenye Idara & Huduma.',
    howStep2Title: '2. Piga au WhatsApp',
    howStep2Desc: 'Wasiliana moja kwa moja na mtaalamu aliye karibu nawe.',
    howStep3Title: '3. Kazi & Malipo',
    howStep3Desc: 'Kazi ikikamilika vizuri, lipa kwa usalama.',
    featuredExpertsTitle: 'WATAALAMU BORA',
    seeAllExpertsBtn: 'Ona Wataalamu Wote',
    featuredMarketTitle: 'SOKO NAYOPRO',
    seeAllMarketBtn: 'Ona Soko Lote',
    addReserveBtn: 'Ongeza / Weka Nafasi',
    testimonialsTitle: 'SHUHUDA ZA WATEJA',
    verifiedBadgeLabel: 'Imethibitishwa',
    busyBadgeLabel: 'Ana shughuli',
    availableBadgeLabel: 'Nipo tayari',
    footerSettings: 'Mipangilio',
    footerConditions: 'Masharti',
    footerPrivacy: 'Faragha',
    footerCopyright: '© NAYOPRO 2026 Kinshasa',
    marketTitle: 'Soko la NAYOPRO Kinshasa',
    marketTabMaterials: 'Vifaa vya Ujenzi',
    marketTabCrane: 'Kukodisha Kreni & Mitambo',
    marketTabShop: 'Duka',
    proGreeting: 'Habari',
    proMetricRequests: 'Maombi',
    proMetricClients: 'Wateja',
    proMetricEarnings: 'Mapato',
    proAvailableToggleOn: 'Nipo tayari',
    proAvailableToggleOff: 'Niko na kazi (Busy)',
    profileRequests: 'Maombi Yangu',
    profileEarnings: 'Mapato Yangu',
    profileFavorites: 'Vipendwa',
    profileMyShop: 'Duka Langu',
    profilePhone: 'Simu',
    profileQuartier: 'Mtaa',
    profileVerifiedPendingHint: 'Beji ya Uthibitisho inatolewa tu kwa Picha halisi + Kitambulisho + WhatsApp iliyothibitishwa.',
    paymentMethodsTitle: 'Njia za Malipo Zinazokubalika',
    planFreeLabel: 'Bure — Usajili na utafutaji',
    planExpertLabel: 'Kifurushi Mtaalamu : 5.000 Fc / mwezi',
    planShopLabel: 'Kifurushi Duka : 10.000 Fc / mwezi',
    planPartnerWeekLabel: 'Bango la Washirika : 50.000 Fc / wiki',
    planPartnerMonthLabel: 'Bango la Washirika : 150.000 Fc / mwezi',
    planCommissionLabel: '0% kamisheni · Malipo kwa Faranga za Kongo pekee.',
    privacyTitle: 'Faragha na Ulinzi wa Data',
    helpTitle: 'Kituo cha Msaada NAYOPRO',
    aboutTitle: 'Kuhusu NAYOPRO',
    settingsTitle: 'Mipangilio ya Programu',
  },
  en: {
    heroTitleFr: 'Looking for a trusted expert near you?',
    heroTitleLn: 'Fast verified professionals across DRC',
    heroSub: 'Verified experts, materials & jobs across Kinshasa & all 26 DRC provinces.',
    ctaSearch: "I'M LOOKING FOR AN EXPERT",
    ctaSell: 'I WANT TO SELL',
    ctaJob: "I'M LOOKING FOR A JOB",
    ctaRegister: 'SIGN UP - FREE',
    ctaCode: 'ENTER WITH MY CODE',
    voiceWelcome: 'Welcome to NAYOPRO! Tap the green button to find a verified expert near you.',
    listenBtn: 'Listen Audio',
    voiceSearchBtn: 'Speak (Mic)',
    photoSearchBtn: 'Photo problem',
    callHelpBtn: 'Call NAYOPRO',
    mapTitle: 'NAYOPRO Map - Find an expert near you',
    callNormalBtn: 'Call',
    whatsappBtn: 'WhatsApp',
    likeBtn: 'LIKE',
    commentBtn: 'COMMENT',
    reportBtn: 'Report',
    seeAllAdsBtn: 'SEE ALL ADS',
    seeVideoBtn: 'WATCH VIDEO',
    seeHighQualityBtn: 'WATCH IN HIGH QUALITY',
    searchPlaceholder: 'Plumber, Electrician, Sand, Cement...',
    searchKinshasaPlaceholder: 'What are you looking for in Kinshasa?',
    searchBtn: 'Search',
    deptsTitle: 'Departments & Services',
    deptsAndServicesTitle: 'Departments & Services',
    deptsAdminTitle: 'Manage Departments & Services',
    chooseDeptTitle: 'Choose a Department & Service',
    chooseServiceTitle: 'Choose a Service',
    slogan: 'EXPERTISE WITHOUT BORDERS',
    lightModeLabel: 'Light Mode',
    lightModeActive: 'Light Mode ON',
    darkModeLabel: 'Dark Mode',
    darkModeActive: 'Dark Mode ON',
    weakConnBanner: 'Slow connection - Fast 2G Light Mode active',
    loginBtn: 'LOG IN',
    registerBtn: 'SIGN UP',
    conditionsBtn: 'Terms',
    partnersTickerTitle: 'OUR PARTNERS',
    partnersSectionTitle: 'OUR PARTNERS',
    billboardHeaderTitle: 'NAYOPRO BILLBOARD - Our Experts & Offers',
    problemModalTitle: 'SHOW YOUR PROBLEM IN A PHOTO - We will send the right expert',
    problemPhotoStepBtn: '+ TAKE A PHOTO / CHOOSE PHOTO',
    problemDescPlaceholder: 'Write your problem in 1 sentence (e.g. Pipe broke in my kitchen, water is leaking everywhere)',
    problemDeptLabel: 'Select 1 in Departments & Services',
    problemCommuneLabel: 'Your Commune / City',
    problemWhatsappLabel: 'Your WhatsApp Number',
    problemSubmitBtn: 'SEND MY PROBLEM',
    problemSuccessPrefix: 'Thank you, your problem has been sent. An expert will contact you on WhatsApp shortly.',
    acceptTermsLabel: 'I have read and accept the NAYOPRO Terms & Conditions',
    acceptTermsRequired: 'Please check « I have read and accept the NAYOPRO Terms & Conditions » before continuing.',
    backHomeBtn: 'BACK TO HOME',
    comingSoonJoin: 'Coming soon, register now',
    navHome: 'Home',
    navExperts: 'Experts',
    navMarket: 'Market',
    navProfile: 'My Profile',
    drawerProfile: 'My Profile',
    drawerEspace: 'NAYOPRO Space',
    drawerLoginCode: 'Log In / I already have my code',
    drawerDeptsServices: 'Departments & Services',
    drawerLanguage: 'Language',
    drawerLightMode: 'Light Mode',
    drawerDarkMode: 'Dark Mode',
    drawerSettings: 'Settings',
    drawerHelp: 'Help',
    drawerConditions: 'Terms',
    drawerContact: 'Contact',
    drawerAbout: 'About NAYOPRO',
    drawerCallNayo: 'Call NAYOPRO',
    installAppBtn: 'Install App',
    installAppSubtitle: 'Fast PWA <2s even on 2G',
    trustBarText: '500+ Verified Experts | 1,200+ Happy Clients | Kinshasa - Gombe, Bandal, Matonge, Kintambo',
    howItWorksTitle: 'HOW IT WORKS',
    howStep1Title: '1. Search',
    howStep1Desc: 'Search a trade or browse Departments & Services.',
    howStep2Title: '2. Call or WhatsApp',
    howStep2Desc: 'Contact a verified expert directly in your commune.',
    howStep3Title: '3. Job Done & Pay',
    howStep3Desc: 'Expert completes the job, pay securely after work.',
    featuredExpertsTitle: 'FEATURED EXPERTS',
    seeAllExpertsBtn: 'View all Experts',
    featuredMarketTitle: 'MARKET',
    seeAllMarketBtn: 'View full Market',
    addReserveBtn: 'Add / Reserve',
    testimonialsTitle: 'TESTIMONIALS',
    verifiedBadgeLabel: 'Verified',
    busyBadgeLabel: 'Busy',
    availableBadgeLabel: 'Available',
    footerSettings: 'Settings',
    footerConditions: 'Terms',
    footerPrivacy: 'Privacy',
    footerCopyright: '© NAYOPRO 2026 Kinshasa',
    marketTitle: 'NAYOPRO Market Kinshasa',
    marketTabMaterials: 'Materials',
    marketTabCrane: 'Crane & Equipment Rental',
    marketTabShop: 'Shop',
    proGreeting: 'Hello',
    proMetricRequests: 'Requests',
    proMetricClients: 'Clients',
    proMetricEarnings: 'Earnings',
    proAvailableToggleOn: "I'm available",
    proAvailableToggleOff: 'Busy (Offline)',
    profileRequests: 'My Requests',
    profileEarnings: 'My Earnings',
    profileFavorites: 'My Favorites',
    profileMyShop: 'My Shop',
    profilePhone: 'Phone',
    profileQuartier: 'Neighborhood',
    profileVerifiedPendingHint: 'Verified badge requires real photo + verified ID document + verified WhatsApp.',
    paymentMethodsTitle: 'Accepted Payment Methods',
    planFreeLabel: 'Free — Sign up & search',
    planExpertLabel: 'Expert Pack : 5,000 Fc / month',
    planShopLabel: 'Shop Pack : 10,000 Fc / month',
    planPartnerWeekLabel: 'Partners Banner : 50,000 Fc / week',
    planPartnerMonthLabel: 'Partners Banner : 150,000 Fc / month',
    planCommissionLabel: '0% commission · Payment in Congolese Francs only.',
    privacyTitle: 'Privacy & Data Protection',
    helpTitle: 'NAYOPRO Kinshasa Help Center',
    aboutTitle: 'About NAYOPRO',
    settingsTitle: 'App Settings',
  },
  pt: {
    heroTitleFr: 'Procura um especialista de confiança perto de si?',
    heroTitleLn: 'Profissionais verificados e rápidos na RDC',
    heroSub: 'Especialistas verificados, materiais e empregos em Kinshasa e em toda a RDC.',
    ctaSearch: 'PROCURO UM ESPECIALISTA',
    ctaSell: 'QUERO VENDER',
    ctaJob: 'PROCURO EMPREGO',
    ctaRegister: 'REGISTAR-ME - É GRÁTIS',
    ctaCode: 'ENTRAR COM O MEU CÓDIGO',
    voiceWelcome: 'Bem-vindo ao NAYOPRO! Toque no botão verde para encontrar um especialista verificado perto de si.',
    listenBtn: 'Ouvir Áudio',
    voiceSearchBtn: 'Falar (Micro)',
    photoSearchBtn: 'Foto do problema',
    callHelpBtn: 'Ligar NAYOPRO',
    mapTitle: 'Mapa NAYOPRO - Encontre um especialista perto de si',
    callNormalBtn: 'Ligar',
    whatsappBtn: 'WhatsApp',
    likeBtn: 'GOSTO',
    commentBtn: 'COMENTAR',
    reportBtn: 'Denunciar',
    seeAllAdsBtn: 'VER TODOS OS ANÚNCIOS',
    seeVideoBtn: 'VER VÍDEO',
    seeHighQualityBtn: 'VER EM ALTA QUALIDADE',
    searchPlaceholder: 'Canalizador, Eletricista, Areia, Cimento...',
    searchKinshasaPlaceholder: 'O que procura em Kinshasa?',
    searchBtn: 'Pesquisar',
    deptsTitle: 'Departamentos & Serviços',
    deptsAndServicesTitle: 'Departamentos & Serviços',
    deptsAdminTitle: 'Gerir Departamentos & Serviços',
    chooseDeptTitle: 'Escolha um Departamento & Serviço',
    chooseServiceTitle: 'Escolha um Serviço',
    slogan: 'EXPERIÊNCIA SEM FRONTEIRAS',
    lightModeLabel: 'Modo Leve',
    lightModeActive: 'Modo Leve ATIVO',
    darkModeLabel: 'Modo Escuro',
    darkModeActive: 'Modo Escuro ATIVO',
    weakConnBanner: 'Ligação lenta - Modo Leve 2G ativo',
    loginBtn: 'ENTRAR',
    registerBtn: 'REGISTAR',
    conditionsBtn: 'Condições',
    partnersTickerTitle: 'NOSSOS PARCEIROS',
    partnersSectionTitle: 'NOSSOS PARCEIROS',
    billboardHeaderTitle: 'PAINEL PUBLICITÁRIO NAYOPRO - Os Nossos Especialistas e Ofertas',
    problemModalTitle: 'MOSTRE O SEU PROBLEMA EM FOTO - Enviaremos o especialista certo',
    problemPhotoStepBtn: '+ TIRAR FOTO / ESCOLHER FOTO',
    problemDescPlaceholder: 'Descreva o problema em 1 frase (ex: O cano partiu-se na cozinha)',
    problemDeptLabel: 'Escolha 1 em Departamentos & Serviços',
    problemCommuneLabel: 'A sua Comuna / Cidade',
    problemWhatsappLabel: 'O seu Número WhatsApp',
    problemSubmitBtn: 'ENVIAR O MEU PROBLEMA',
    problemSuccessPrefix: 'Obrigado, o seu problema foi enviado. Um especialista irá contactá-lo pelo WhatsApp em breve.',
    acceptTermsLabel: 'Li e aceito os Termos e Condições NAYOPRO',
    acceptTermsRequired: 'Por favor marque « Li e aceito os Termos e Condições NAYOPRO » antes de continuar.',
    backHomeBtn: 'VOLTAR AO INÍCIO',
    comingSoonJoin: 'Em breve disponível, registe-se agora',
    navHome: 'Início',
    navExperts: 'Especialistas',
    navMarket: 'Mercado',
    navProfile: 'Meu Perfil',
    drawerProfile: 'Meu Perfil',
    drawerEspace: 'Espaço NAYOPRO',
    drawerLoginCode: 'Entrar / Já tenho o meu código',
    drawerDeptsServices: 'Departamentos & Serviços',
    drawerLanguage: 'Idioma',
    drawerLightMode: 'Modo Leve',
    drawerDarkMode: 'Modo Escuro',
    drawerSettings: 'Definições',
    drawerHelp: 'Ajuda',
    drawerConditions: 'Condições',
    drawerContact: 'Contacto',
    drawerAbout: 'Sobre a NAYOPRO',
    drawerCallNayo: 'Ligar NAYOPRO',
    installAppBtn: 'Instalar Aplicação',
    installAppSubtitle: 'PWA rápida <2s mesmo em 2G',
    trustBarText: '500+ Especialistas Verificados | 1.200+ Clientes Satisfeitos | Kinshasa - Gombe, Bandal, Matonge, Kintambo',
    howItWorksTitle: 'COMO FUNCIONA',
    howStep1Title: '1. Pesquisar',
    howStep1Desc: 'Digite uma profissão ou escolha em Departamentos & Serviços.',
    howStep2Title: '2. Ligar ou WhatsApp',
    howStep2Desc: 'Contacte diretamente um especialista verificado na sua comuna.',
    howStep3Title: '3. Serviço & Pagamento',
    howStep3Desc: 'Trabalho concluído no local, pagamento seguro após aprovação.',
    featuredExpertsTitle: 'ESPECIALISTAS EM DESTAQUE',
    seeAllExpertsBtn: 'Ver todos os Especialistas',
    featuredMarketTitle: 'MERCADO',
    seeAllMarketBtn: 'Ver todo o Mercado',
    addReserveBtn: 'Adicionar / Reservar',
    testimonialsTitle: 'TESTEMUNHOS',
    verifiedBadgeLabel: 'Verificado',
    busyBadgeLabel: 'Ocupado',
    availableBadgeLabel: 'Disponível',
    footerSettings: 'Definições',
    footerConditions: 'Condições',
    footerPrivacy: 'Privacidade',
    footerCopyright: '© NAYOPRO 2026 Kinshasa',
    marketTitle: 'Mercado NAYOPRO Kinshasa',
    marketTabMaterials: 'Materiais',
    marketTabCrane: 'Aluguer de Grua',
    marketTabShop: 'Loja',
    proGreeting: 'Olá',
    proMetricRequests: 'Pedidos',
    proMetricClients: 'Clientes',
    proMetricEarnings: 'Ganhos',
    proAvailableToggleOn: 'Estou Disponível',
    proAvailableToggleOff: 'Ocupado (Offline)',
    profileRequests: 'Meus Pedidos',
    profileEarnings: 'Meus Ganhos',
    profileFavorites: 'Favoritos',
    profileMyShop: 'Minha Loja',
    profilePhone: 'Telefone',
    profileQuartier: 'Bairro',
    profileVerifiedPendingHint: 'Selo Verificado requer foto real + Documento ID autenticado + WhatsApp verificado.',
    paymentMethodsTitle: 'Métodos de pagamento aceites',
    planFreeLabel: 'Grátis — Registo & pesquisa',
    planExpertLabel: 'Pack Especialista : 5.000 Fc / mês',
    planShopLabel: 'Pack Loja : 10.000 Fc / mês',
    planPartnerWeekLabel: 'Banner Parceiros : 50.000 Fc / semana',
    planPartnerMonthLabel: 'Banner Parceiros : 150.000 Fc / mês',
    planCommissionLabel: '0% comissão · Pagamento apenas em Francos Congoleses.',
    privacyTitle: 'Privacidade & Proteção de Dados',
    helpTitle: 'Centro de Ajuda NAYOPRO Kinshasa',
    aboutTitle: 'Sobre a NAYOPRO',
    settingsTitle: 'Definições da Aplicação',
  },
  es: {
    heroTitleFr: '¿Buscas un experto de confianza cerca de ti?',
    heroTitleLn: 'Profesionales verificados y rápidos en RDC',
    heroSub: 'Expertos verificados, materiales y empleos en Kinshasa y en toda la RDC.',
    ctaSearch: 'BUSCO UN EXPERTO',
    ctaSell: 'QUIERO VENDER',
    ctaJob: 'BUSCO EMPLEO',
    ctaRegister: 'REGISTRARME - ES GRATIS',
    ctaCode: 'ENTRAR CON MI CÓDIGO',
    voiceWelcome: '¡Bienvenido a NAYOPRO! Toca el botón verde para encontrar un experto verificado cerca de ti.',
    listenBtn: 'Escuchar Audio',
    voiceSearchBtn: 'Hablar (Micrófono)',
    photoSearchBtn: 'Foto del problema',
    callHelpBtn: 'Llamar a NAYOPRO',
    mapTitle: 'Mapa NAYOPRO - Encuentra un experto cerca de ti',
    callNormalBtn: 'Llamar',
    whatsappBtn: 'WhatsApp',
    likeBtn: 'ME GUSTA',
    commentBtn: 'COMENTAR',
    reportBtn: 'Reportar',
    seeAllAdsBtn: 'VER TODOS LOS ANUNCIOS',
    seeVideoBtn: 'VER VIDEO',
    seeHighQualityBtn: 'VER EN ALTA CALIDAD',
    searchPlaceholder: 'Fontanero, Electricista, Arena, Cemento...',
    searchKinshasaPlaceholder: '¿Qué buscas en Kinshasa?',
    searchBtn: 'Buscar',
    deptsTitle: 'Departamentos & Servicios',
    deptsAndServicesTitle: 'Departamentos & Servicios',
    deptsAdminTitle: 'Gestionar Departamentos & Servicios',
    chooseDeptTitle: 'Elige un Departamento & Servicio',
    chooseServiceTitle: 'Elige un Servicio',
    slogan: 'EXPERIENCIA SIN FRONTERAS',
    lightModeLabel: 'Modo Ligero',
    lightModeActive: 'Modo Ligero ACTIVO',
    darkModeLabel: 'Modo Oscuro',
    darkModeActive: 'Modo Oscuro ACTIVO',
    weakConnBanner: 'Conexión lenta - Modo Ligero 2G activo',
    loginBtn: 'INICIAR SESIÓN',
    registerBtn: 'REGISTRARSE',
    conditionsBtn: 'Condiciones',
    partnersTickerTitle: 'NUESTROS SOCIOS',
    partnersSectionTitle: 'NUESTROS SOCIOS',
    billboardHeaderTitle: 'PANEL PUBLICITARIO NAYOPRO - Nuestros Expertos y Ofertas',
    problemModalTitle: 'MUESTRA TU PROBLEMA EN FOTO - Te enviaremos al experto indicado',
    problemPhotoStepBtn: '+ TOMAR FOTO / ELEGIR FOTO',
    problemDescPlaceholder: 'Escribe tu problema en 1 frase (ej: Se rompió una tubería en mi cocina)',
    problemDeptLabel: 'Elige 1 en Departamentos & Servicios',
    problemCommuneLabel: 'Tu Comuna / Ciudad',
    problemWhatsappLabel: 'Tu Número de WhatsApp',
    problemSubmitBtn: 'ENVIAR MI PROBLEMA',
    problemSuccessPrefix: 'Gracias, tu problema fue enviado. Un experto te contactará por WhatsApp en unos minutos.',
    acceptTermsLabel: 'He leído y acepto los Términos y Condiciones de NAYOPRO',
    acceptTermsRequired: 'Marca obligatoriamente « He leído y acepto los Términos y Condiciones de NAYOPRO » antes de continuar.',
    backHomeBtn: 'VOLVER AL INICIO',
    comingSoonJoin: 'Próximamente disponible, regístrate ahora',
    navHome: 'Inicio',
    navExperts: 'Expertos',
    navMarket: 'Mercado',
    navProfile: 'Mi Perfil',
    drawerProfile: 'Mi Perfil',
    drawerEspace: 'Espacio NAYOPRO',
    drawerLoginCode: 'Iniciar Sesión / Ya tengo mi código',
    drawerDeptsServices: 'Departamentos & Servicios',
    drawerLanguage: 'Idioma',
    drawerLightMode: 'Modo Ligero',
    drawerDarkMode: 'Modo Oscuro',
    drawerSettings: 'Ajustes',
    drawerHelp: 'Ayuda',
    drawerConditions: 'Condiciones',
    drawerContact: 'Contacto',
    drawerAbout: 'Acerca de NAYOPRO',
    drawerCallNayo: 'Llamar a NAYOPRO',
    installAppBtn: 'Instalar Aplicación',
    installAppSubtitle: 'PWA rápida <2s incluso en 2G',
    trustBarText: '500+ Expertos Verificados | 1.200+ Clientes Satisfechos | Kinshasa - Gombe, Bandal, Matonge, Kintambo',
    howItWorksTitle: 'CÓMO FUNCIONA',
    howStep1Title: '1. Buscar',
    howStep1Desc: 'Escribe un oficio o elige en Departamentos & Servicios.',
    howStep2Title: '2. Llamar o WhatsApp',
    howStep2Desc: 'Contacta directamente con un experto verificado en tu comuna.',
    howStep3Title: '3. Servicio & Pago',
    howStep3Desc: 'Trabajo completado en el lugar, pago seguro tras tu aprobación.',
    featuredExpertsTitle: 'EXPERTOS DESTACADOS',
    seeAllExpertsBtn: 'Ver todos los Expertos',
    featuredMarketTitle: 'MERCADO',
    seeAllMarketBtn: 'Ver todo el Mercado',
    addReserveBtn: 'Añadir / Reservar',
    testimonialsTitle: 'TESTIMONIOS',
    verifiedBadgeLabel: 'Verificado',
    busyBadgeLabel: 'Ocupado',
    availableBadgeLabel: 'Disponible',
    footerSettings: 'Ajustes',
    footerConditions: 'Condiciones',
    footerPrivacy: 'Privacidad',
    footerCopyright: '© NAYOPRO 2026 Kinshasa',
    marketTitle: 'Mercado NAYOPRO Kinshasa',
    marketTabMaterials: 'Materiales',
    marketTabCrane: 'Alquiler de Grúa',
    marketTabShop: 'Tienda',
    proGreeting: 'Hola',
    proMetricRequests: 'Solicitudes',
    proMetricClients: 'Clientes',
    proMetricEarnings: 'Ganancias',
    proAvailableToggleOn: 'Estoy Disponible',
    proAvailableToggleOff: 'Ocupado (Desconectado)',
    profileRequests: 'Mis Solicitudes',
    profileEarnings: 'Mis Ganancias',
    profileFavorites: 'Favoritos',
    profileMyShop: 'Mi Tienda',
    profilePhone: 'Teléfono',
    profileQuartier: 'Barrio',
    profileVerifiedPendingHint: 'La insignia Verificado requiere foto real + Documento de identidad + WhatsApp verificado.',
    paymentMethodsTitle: 'Métodos de pago aceptados',
    planFreeLabel: 'Gratis — Registro & búsqueda',
    planExpertLabel: 'Pack Experto : 5.000 Fc / mes',
    planShopLabel: 'Pack Tienda : 10.000 Fc / mes',
    planPartnerWeekLabel: 'Banner Socios : 50.000 Fc / semana',
    planPartnerMonthLabel: 'Banner Socios : 150.000 Fc / mes',
    planCommissionLabel: '0% comisión · Pago solo en Francos Congoleños.',
    privacyTitle: 'Privacidad & Protección de Datos',
    helpTitle: 'Centro de Ayuda NAYOPRO Kinshasa',
    aboutTitle: 'Acerca de NAYOPRO',
    settingsTitle: 'Ajustes de la Aplicación',
  },
};

export interface ConditionsTranslation {
  title: string;
  subtitle: string;
  updated: string;
  intro: string;
  articles: Array<{ num: number; title: string; body: string }>;
  closing: string;
}

export const CONDITIONS_ARTICLES: Record<AppLanguage, ConditionsTranslation> = {
  fr: {
    title: "Conditions d'utilisation NAYOpro — Projet à valider juridiquement",
    subtitle: "PROJET NON VALIDÉ PAR UN JURISTE · VERSION DE DÉVELOPPEMENT",
    updated: 'Projet mis à jour — Janvier 2027 (à faire valider par un juriste avant mise en production)',
    intro:
      "Ce texte est un projet de travail en environnement de développement. Il doit impérativement être revu et validé par un juriste compétent avant toute mise en production. Il n'est pas présenté comme un document juridique validé.",
    closing: "J'ai lu et j'accepte ce projet de Conditions d'utilisation NAYOpro",
    articles: [
      {
        num: 1,
        title: '1. Objet et périmètre de la plateforme',
        body: 'NAYOpro réunit plusieurs espaces : Bibliothèque (livres, auteurs, lecture), Communauté (échanges, groupes), Marché (services, matériaux, produits), Ciel Ouvert (ventes en direct), Emploi & CV (recrutement local et international), Entreprises, NAYOpro TV et Panneau Publicitaire.',
      },
      {
        num: 2,
        title: '2. Comptes, exactitude et sécurité',
        body: 'Un compte par personne avec des informations exactes et vérifiables. Chaque utilisateur est responsable de la confidentialité de ses accès. Les fraudes, usurpations ou fausses preuves de paiement entraînent la suspension ou la fermeture du compte.',
      },
      {
        num: 3,
        title: '3. Abonnements, quotas et commissions',
        body: "L'accès à certains outils professionnels (publication de produits, services, livres, offres, tables Ciel Ouvert) dépend d'un abonnement actif et de quotas définis par l'Admin. Les tarifs et éventuelles commissions de mise en relation ou de service sont configurables par l'Admin et affichés avant validation. Aucun prix n'est définitivement figé dans le code.",
      },
      {
        num: 4,
        title: '4. Ciel Ouvert et Corbeille 90 jours',
        body: "Les vendeurs disposant d'un abonnement actif peuvent organiser des ventes en direct (Ciel Ouvert). À l'expiration de l'abonnement, le compte vendeur n'est pas supprimé immédiatement : il est placé en corbeille pendant 90 jours afin qu'un client ayant commandé en ligne ou en direct puisse retrouver l'identité autorisée et les coordonnées de suivi via son code d'achat ou sa facture. Toute suppression définitive après ce délai reste soumise aux règles légales et administratives.",
      },
      {
        num: 5,
        title: '5. Paiements, réclamations, remboursements et protection transactionnelle',
        body: "Aucun paiement n'est réputé réussi sans confirmation serveur vérifiée (référence réelle). Tant que les passerelles automatiques ou l'entiercement (escrow) ne sont pas activés, les paiements sont traités en attente jusqu'à vérification réelle. En cas de litige, de retard de livraison ou de non-conformité, le client peut déposer une réclamation tracée. Les remboursements sont examinés au cas par cas selon la preuve de paiement réelle et le statut de la prestation ou de la publication.",
      },
      {
        num: 6,
        title: '6. Expiration et comptes inactifs',
        body: "Un abonnement expiré suspend l'accès aux fonctionnalités payantes mais conserve l'historique des transactions et des factures selon les délais légaux de conservation. Les comptes inactifs peuvent faire l'objet de rappels avant toute mesure d'archivage.",
      },
      {
        num: 7,
        title: '7. Factures officielles vérifiables',
        body: "Chaque facture porte une référence unique créée côté serveur (NAYO-FAC-...), un thème distinct selon la catégorie (Expert, Vendeur, Fournisseur, Entreprise), le détail des articles, le montant et la devise d'origine, ainsi que le statut de paiement réel (en attente, payée confirmée ou annulée). Une signature numérique HMAC-SHA256 et un QR code permettent la vérification publique minimale sur /verifier-facture. Le QR seul n'est pas une preuve : il faut toujours comparer le numéro, le montant, la date et le statut. Les corrections et annulations autorisées sont journalisées.",
      },
      {
        num: 8,
        title: '8. Bibliothèque, vues et visibilité automatique',
        body: "La lecture d'un livre compte au maximum 1 vue par personne et par jour (hors vues de l'auteur). Le livre en tête du trimestre peut être mis en avant sur le Panneau Publicitaire et NAYOpro TV pour une durée déterminée (7 jours par défaut), sous réserve du contrôle Admin.",
      },
      {
        num: 9,
        title: '9. Emploi, CV et recrutement international',
        body: "Les candidats peuvent déposer un CV (PDF ou image) ou créer un CV guidé en choisissant sa visibilité (privé, sur candidature ou annuaire contrôlé). Les CV privés ne sont jamais exposés publiquement et tout partage avec un recruteur exige le consentement explicite du candidat. Seules les entreprises vérifiées et actives peuvent publier des offres d'emploi ou de recrutement international ; tout signalement d'offre frauduleuse est examiné.",
      },
      {
        num: 10,
        title: '10. Communauté, modération et publications payantes',
        body: "Sont interdits : le partage illégal d'œuvres protégées, les arnaques, le harcèlement, la violence et les contenus illicites. Les publications sponsorisées sont identifiées comme telles. Les contenus contraires aux règles peuvent être retirés ou refusés après modération.",
      },
      {
        num: 11,
        title: '11. Confidentialité et conservation des données',
        body: "Les données personnelles privées (téléphones, e-mails, adresses, CV privés, pièces justificatives KYC) ne doivent pas être exposées publiquement. Elles sont destinées aux seules parties autorisées (propriétaire du compte, Admin et, avec consentement ou transaction légitime, contrepartie concernée). La durée de conservation des données de facturation, de litige et d'audit est définie selon les obligations applicables.",
      },
      {
        num: 12,
        title: '12. Pays, monnaies et langues',
        body: "L'utilisateur peut confirmer ou modifier son pays, sa devise (USD et EUR proposés en permanence, devise locale si prise en charge, CDF non imposé) et sa langue. Le français et l'anglais sont les langues principales ; des langues régionales/nationales (lingala, kiswahili, portugais, espagnol) sont proposées avec une couverture pouvant être partielle. Le choix explicite de l'utilisateur est conservé dans son compte et n'est jamais écrasé automatiquement.",
      },
      {
        num: 13,
        title: '13. Assistant, sécurité et responsabilité',
        body: "L'Assistant informe sur l'usage de la plateforme et ne divulgue jamais de secrets techniques ni de données privées. NAYOpro met en œuvre des mesures raisonnables de sécurité mais ne garantit pas l'exécution directe des accords conclus hors plateforme entre membres. Vérifiez l'identité du prestataire ou vendeur et l'authenticité des factures avant tout versement.",
      },
    ],
  },
  en: {
    title: 'NAYOpro Terms of Use — Draft Pending Legal Review',
    subtitle: 'NOT YET APPROVED BY LEGAL COUNSEL · DEVELOPMENT DRAFT',
    updated: 'Draft updated — January 2027 (must be reviewed by a qualified lawyer before production)',
    intro:
      'This document is a development working draft. It must be reviewed and approved by qualified legal counsel before any production launch. It is not presented as legally validated.',
    closing: 'I have read and accept this NAYOpro Terms of Use draft',
    articles: [
      { num: 1, title: '1. Platform Scope', body: 'NAYOpro includes Library (books, authors), Community, Marketplace (services, materials, products), Ciel Ouvert (live commerce), Jobs & CV (local and international recruitment), Companies, NAYOpro TV, and Billboard.' },
      { num: 2, title: '2. Accounts & Security', body: 'One account per person with accurate information. Users are responsible for keeping credentials confidential. Fraud, impersonation, or forged payment proofs lead to suspension or termination.' },
      { num: 3, title: '3. Subscriptions, Quotas & Commissions', body: 'Professional features rely on active subscriptions and Admin-configured quotas. Pricing and applicable fees/commissions are configurable by Admin and shown before confirmation.' },
      { num: 4, title: '4. Ciel Ouvert & 90-Day Recycle Bin', body: 'Active sellers may host live sales on Ciel Ouvert. When a subscription expires, the seller account is kept in a 90-day recycle bin so buyers with a purchase or invoice code can retrieve authorized seller contact details. Permanent deletion follows applicable legal and Admin rules.' },
      { num: 5, title: '5. Payments, Disputes, Refunds & Transaction Protection', body: 'No payment is treated as paid without verified server-side confirmation (real payment reference). While automated gateways or escrow are disabled, payments remain pending until real verification. Disputes and refund claims are logged and reviewed on real evidence.' },
      { num: 6, title: '6. Expiration & Inactive Accounts', body: 'Expired subscriptions pause paid tools while retaining transaction and invoice history per legal retention periods. Inactive accounts may receive reminders prior to archiving.' },
      { num: 7, title: '7. Verifiable Official Invoices', body: 'Invoices carry a server-generated reference (NAYO-FAC-...), distinct category theme (Expert, Seller, Supplier, Company), line items, original amount/currency, and real payment status. An HMAC-SHA256 signature and QR code link to /verifier-facture with minimal public details. A QR code alone is not proof — always verify the reference, amount, date, and status. Authorized corrections and cancellations are audited.' },
      { num: 8, title: '8. Library Views & Visibility', body: 'Reads count up to 1 view per person per day (excluding author self-views). The top quarterly book may be featured automatically on Billboard and NAYOpro TV subject to Admin control.' },
      { num: 9, title: '9. Jobs, CVs & International Recruitment', body: 'Candidates may upload a PDF/image CV or build a guided CV and control visibility. Private CVs are never public and sharing requires explicit consent. Only verified active companies may post job or international recruitment offers.' },
      { num: 10, title: '10. Community & Moderation', body: 'Pirated full books, scams, harassment, violence, and illegal content are prohibited. Sponsored content is labeled. Non-compliant posts may be removed.' },
      { num: 11, title: '11. Privacy & Data Retention', body: 'Private personal data (phone numbers, emails, addresses, private CVs, KYC files) must not be publicly exposed. Access is limited to authorized parties (owner, Admin, and consented/transacting counterparties).' },
      { num: 12, title: '12. Country, Currency & Languages', body: 'Users choose their country, currency (USD/EUR always available, local currency if supported, CDF not forced), and language. French and English are primary languages; regional languages (Lingala, Swahili, Portuguese, Spanish) are offered with partial coverage honestly noted. Explicit user choices are saved and never overwritten automatically.' },
      { num: 13, title: '13. Assistant, Security & Liability', body: 'The Assistant helps explain platform usage without revealing technical secrets or private data. Verify counterparties and invoice authenticity before paying outside verified flows.' },
    ],
  },
  ln: {
    title: 'Mibeko ya NAYOpro — Projet (ebongisami mpo na juriste)',
    subtitle: 'PROJET · EKOKI KOZALA YA KOBONGISAMA NA JURISTE',
    updated: 'Projet — Yanuali 2027 (makomi mosusu ezali naino na Français / English)',
    intro: 'Mokanda oyo ezali projet ya développement, endimami naino na juriste te. Tanga version mobimba na Français to English.',
    closing: 'Natangi mpe nandimi projet ya Mibeko ya NAYOpro',
    articles: [
      { num: 1, title: '1. Site, ba Abonnement mpe Ciel Ouvert', body: 'NAYOpro ezali Bibliothèque, Communauté, Marché, Ciel Ouvert, Emploi & CV, Entreprises. Soki abonnement esili, compte ya moteki etikalaka na corbeille mikolo 90 mpo mosombi azwa ye na code ya faktire.' },
      { num: 2, title: '2. Kofuta, Litige mpe Factures', body: 'Paiement moko te endimami soki serveur etali yango te. Facture ezali na signature mpe QR ya kotala na /verifier-facture. QR moko ekoki te.' },
      { num: 3, title: '3. CV, Confidentialité mpe Minoko', body: 'CV ya moto moko etalaka bato nyonso te kozanga ndingisa. Minoko ya liboso ezali Français mpe Anglais; Lingala, Swahili, Português, Español ezali na biteni mosusu kaka.' },
    ],
  },
  sw: {
    title: 'Masharti ya NAYOpro — Rasimu (haijathibitishwa kisheria)',
    subtitle: 'RASIMU YA MAENDELEO · INASUBIRI MWANASHERIA',
    updated: 'Rasimu — Januari 2027 (maelezo kamili yako kwa Kifaransa / Kiingereza)',
    intro: 'Hii ni rasimu ya maendeleo; haijathibitishwa na mwanasheria. Tafadhali soma toleo kamili kwa Kifaransa au Kiingereza.',
    closing: 'Nimesoma na ninakubali rasimu ya Masharti ya NAYOpro',
    articles: [
      { num: 1, title: '1. Jukwaa, Usajili na Ciel Ouvert', body: 'NAYOpro inajumuisha Maktaba, Jumuiya, Soko, Ciel Ouvert, Ajira & CV, Makampuni. Akaunti za wauzaji waliokwisha muda huhifadhiwa siku 90.' },
      { num: 2, title: '2. Malipo, Migogoro na Ankara', body: 'Hakuna malipo yanayothibitishwa bila uthibitisho wa seva. Ankara zina saini na QR ya /verifier-facture. QR pekee si ushahidi.' },
      { num: 3, title: '3. CV, Faragha na Lugha', body: 'CV binafsi hazifunuliwi hadharani bila idhini. Lugha kuu ni Kifaransa na Kiingereza; lugha nyingine zina tafsiri ya sehemu.' },
    ],
  },
  pt: {
    title: 'Termos NAYOpro — Rascunho para revisão jurídica',
    subtitle: 'RASCUNHO · NÃO VALIDADO POR ADVOGADO',
    updated: 'Rascunho — Janeiro de 2027 (texto completo em Francês / Inglês)',
    intro: 'Este é um rascunho de desenvolvimento ainda não validado juridicamente. Consulte a versão completa em Francês ou Inglês.',
    closing: 'Li e aceito este rascunho dos Termos NAYOpro',
    articles: [
      { num: 1, title: '1. Plataforma, Assinaturas e Ciel Ouvert', body: 'NAYOpro reúne Biblioteca, Comunidade, Mercado, Ciel Ouvert, Emprego & CV e Empresas. Contas expiradas ficam 90 dias na lixeira de acompanhamento.' },
      { num: 2, title: '2. Pagamentos e Faturas Verificáveis', body: 'Nenhum pagamento é confirmado sem validação real do servidor. Faturas usam assinatura e QR em /verifier-facture. O QR sozinho não é prova.' },
      { num: 3, title: '3. Privacidade e Idiomas', body: 'CVs privados nunca são públicos sem consentimento. Francês e Inglês são os idiomas principais; outros idiomas têm cobertura parcial.' },
    ],
  },
  es: {
    title: 'Condiciones NAYOpro — Borrador pendiente de revisión legal',
    subtitle: 'BORRADOR · NO VALIDADO POR UN JURISTA',
    updated: 'Borrador — Enero de 2027 (texto completo en Francés / Inglés)',
    intro: 'Este es un borrador de desarrollo aún no validado por un jurista. Consulta la versión completa en Francés o Inglés.',
    closing: 'He leído y acepto este borrador de Condiciones NAYOpro',
    articles: [
      { num: 1, title: '1. Plataforma, Suscripciones y Ciel Ouvert', body: 'NAYOpro incluye Biblioteca, Comunidad, Mercado, Ciel Ouvert, Empleo & CV y Empresas. Las cuentas expiradas se conservan 90 días en la papelera de seguimiento.' },
      { num: 2, title: '2. Pagos y Facturas Verificables', body: 'Ningún pago se considera confirmado sin verificación real del servidor. Las facturas incluyen firma y QR en /verifier-facture. El QR solo no es prueba.' },
      { num: 3, title: '3. Privacidad e Idiomas', body: 'Los CV privados nunca son públicos sin consentimiento. Francés e Inglés son los idiomas principales; otros idiomas tienen cobertura parcial.' },
    ],
  },
};

function detectWeakNetwork(): boolean {
  if (typeof navigator === 'undefined') return false;
  const nav = navigator as Navigator & {
    connection?: { effectiveType?: string; saveData?: boolean; downlink?: number };
  };
  const conn = nav.connection;
  if (!conn) return false;
  if (conn.saveData) return true;
  if (conn.effectiveType === 'slow-2g' || conn.effectiveType === '2g') return true;
  if (typeof conn.downlink === 'number' && conn.downlink > 0 && conn.downlink < 0.7) return true;
  return false;
}

interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (lang: AppLanguage) => void;
  t: Dictionary;
  tr: SiteTranslations;
  defaultLanguage: SiteLanguage;
  enabledLanguages: SiteLanguage[];
  syncAdminLanguageConfig: (defaultLang?: SiteLanguage, enabled?: SiteLanguage[]) => void;
  lightMode: boolean;
  setLightMode: (enabled: boolean) => void;
  darkMode: boolean;
  setDarkMode: (enabled: boolean) => void;
  weakConnection: boolean;
}

const LanguageContext = createContext<LanguageContextValue>({
  lang: 'fr',
  setLang: () => {},
  t: DICTIONARIES.fr,
  tr: translations.fr,
  defaultLanguage: 'fr',
  enabledLanguages: ['fr', 'en', 'ln', 'sw', 'pt', 'es'],
  syncAdminLanguageConfig: () => {},
  lightMode: false,
  setLightMode: () => {},
  darkMode: false,
  setDarkMode: () => {},
  weakConnection: false,
});

const LANG_COOKIE_NAME = 'nayopro_lang';
const USER_LANG_STORAGE_KEY = 'nayopro_user_lang_choice';
const VALID_LANGS: AppLanguage[] = ['fr', 'en', 'ln', 'sw', 'pt', 'es'];
const SITE_LANG_CODES: SiteLanguage[] = ['fr', 'en', 'ln', 'sw', 'pt', 'es'];

function hasExplicitUserLangChoice(): AppLanguage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(USER_LANG_STORAGE_KEY) as AppLanguage | null;
      if (saved && VALID_LANGS.includes(saved)) return saved;
    }
  } catch {
    // ignore storage restriction
  }
  return null;
}

function writeUserLangChoice(lang: AppLanguage): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(USER_LANG_STORAGE_KEY, lang);
    }
  } catch {
    // ignore storage restriction
  }
}

function readCookieLang(): AppLanguage {
  const stored = hasExplicitUserLangChoice();
  if (stored) return stored;
  if (typeof document === 'undefined') return 'fr';
  const parts = document.cookie ? document.cookie.split(';') : [];
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(`${LANG_COOKIE_NAME}=`)) {
      const val = decodeURIComponent(trimmed.slice(LANG_COOKIE_NAME.length + 1)) as AppLanguage;
      if (VALID_LANGS.includes(val)) return val;
    }
  }
  return 'fr';
}

function writeCookieLang(lang: AppLanguage): void {
  if (typeof document === 'undefined') return;
  document.cookie = `${LANG_COOKIE_NAME}=${encodeURIComponent(lang)}; max-age=31536000; path=/; SameSite=Lax`;
}

export function tx(
  lang: AppLanguage,
  fr: string,
  ln: string,
  en: string,
  sw?: string,
  pt?: string,
  es?: string
): string {
  switch (lang) {
    case 'ln':
      return ln;
    case 'en':
      return en;
    case 'sw':
      return sw || en;
    case 'pt':
      return pt || en;
    case 'es':
      return es || en;
    default:
      return fr;
  }
}

export const LANGUAGE_LABELS: Record<AppLanguage, string> = {
  fr: 'Français',
  en: 'English',
  ln: 'Lingala',
  sw: 'Kiswahili',
  pt: 'Português',
  es: 'Español',
};

const LIGHT_MODE_PREF_KEY = 'nayopro_light_mode_user_v2';

function readLightModeOverride(): boolean | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(LIGHT_MODE_PREF_KEY);
    if (raw === '1') return true;
    if (raw === '0') return false;
  } catch {
    // ignore storage errors
  }
  return null;
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLanguage>(() => readCookieLang());
  const [defaultLanguage, setDefaultLanguage] = useState<SiteLanguage>('fr');
  const [enabledLanguages, setEnabledLanguages] = useState<SiteLanguage[]>(['fr', 'en', 'ln', 'sw', 'pt', 'es']);
  // Décision stricte du Boss : Haute Qualité par défaut (false), TOUTES les animations bougent.
  // Le Mode Léger ne s'active QUE si l'utilisateur l'a explicitement choisi dans l'interface.
  const [lightMode, setLightModeState] = useState<boolean>(() => {
    const override = readLightModeOverride();
    return override === true;
  });
  const [darkMode, setDarkModeState] = useState<boolean>(false);
  const [weakConnection, setWeakConnection] = useState<boolean>(() => detectWeakNetwork());

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', darkMode);
    }
  }, [darkMode]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('nayo-light-mode', lightMode);
      document.documentElement.setAttribute('data-nayo-light-mode', lightMode ? 'true' : 'false');
    }
  }, [lightMode]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
      writeCookieLang(lang);
    }
  }, [lang]);

  useEffect(() => {
    const nav = navigator as Navigator & {
      connection?: {
        addEventListener?: (t: string, cb: () => void) => void;
        removeEventListener?: (t: string, cb: () => void) => void;
      };
    };
    const conn = nav.connection;
    if (!conn || !conn.addEventListener) return;
    const onChange = () => {
      const weak = detectWeakNetwork();
      setWeakConnection(weak);
      // Règle Boss : Ne jamais forcer lightMode automatiquement. Le choix utilisateur prime toujours.
    };
    conn.addEventListener('change', onChange);
    return () => conn.removeEventListener?.('change', onChange);
  }, []);

  const setLang = useCallback((next: AppLanguage) => {
    setLangState(next);
    writeCookieLang(next);
    writeUserLangChoice(next);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('nayopro_user_lang_changed', { detail: next }));
    }
  }, []);

  const syncAdminLanguageConfig = useCallback(
    (rawDefault?: SiteLanguage, rawEnabled?: SiteLanguage[]) => {
      const nextDefault: SiteLanguage =
        rawDefault && SITE_LANG_CODES.includes(rawDefault) ? rawDefault : 'fr';
      const cleaned = Array.isArray(rawEnabled)
        ? Array.from(new Set(rawEnabled.filter((c): c is SiteLanguage => SITE_LANG_CODES.includes(c))))
        : (['fr', 'en', 'ln', 'sw', 'pt', 'es'] as SiteLanguage[]);
      const mergedList =
        cleaned.length === 0
          ? [...SITE_LANG_CODES]
          : cleaned.length <= 3 && !cleaned.includes('sw') && !cleaned.includes('pt') && !cleaned.includes('es')
            ? [...SITE_LANG_CODES]
            : cleaned;
      const nextEnabled: SiteLanguage[] = mergedList.includes(nextDefault)
        ? mergedList
        : [nextDefault, ...mergedList].slice(0, 6);

      setDefaultLanguage(nextDefault);
      setEnabledLanguages(nextEnabled);

      const explicitChoice = hasExplicitUserLangChoice();
      setLangState((current) => {
        // Règle Phase 6 : ne JAMAIS modifier le choix explicite de l'utilisateur
        if (explicitChoice) {
          return explicitChoice;
        }
        writeCookieLang(nextDefault);
        return nextDefault;
      });
    },
    []
  );

  const setLightMode = (enabled: boolean) => {
    setLightModeState(enabled);
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(LIGHT_MODE_PREF_KEY, enabled ? '1' : '0');
      }
    } catch {
      // ignore storage errors
    }
  };

  const setDarkMode = (enabled: boolean) => {
    setDarkModeState(enabled);
  };

  return (
    <LanguageContext.Provider
      value={{
        lang,
        setLang,
        t: DICTIONARIES[lang] || DICTIONARIES.fr,
        tr: getSiteTranslations(lang),
        defaultLanguage,
        enabledLanguages,
        syncAdminLanguageConfig,
        lightMode,
        setLightMode,
        darkMode,
        setDarkMode,
        weakConnection,
      }}
    >
      {children}
    </LanguageContext.Provider>
  );
};

const DYNAMIC_TRANSLATIONS_EN: Record<string, string> = {
  'maçon': 'Mason',
  'électricien': 'Electrician',
  'plombier': 'Plumber',
  'mécanicien': 'Mechanic',
  'peintre': 'Painter',
  'menuisier': 'Carpenter',
  'forgeron': 'Blacksmith',
  'soudeur': 'Welder',
  'chauffeur': 'Driver',
  'ingénieur': 'Engineer',
  'architecte': 'Architect',
  'comptable': 'Accountant',
  'avocat': 'Lawyer',
  'docteur': 'Doctor',
  'infirmier': 'Nurse',
  'pharmacie': 'Pharmacy',
  'quincaillerie': 'Hardware store',
  'matériaux': 'Materials',
  'ciment': 'Cement',
  'brique': 'Brick',
  'sable': 'Sand',
  'gravier': 'Gravel',
  'fer à béton': 'Rebar',
  'grue': 'Crane',
  'excavatrice': 'Excavator',
  'camion': 'Truck',
  'location': 'Rental',
  'vente': 'Sale',
  'service': 'Service',
  'entreprise': 'Company',
  'fournisseur': 'Supplier',
  'vendeur': 'Seller',
  'expert': 'Expert',
  'abonnement': 'Subscription',
  'renouvellement': 'Renewal',
  'actif': 'Active',
  'expiré': 'Expired',
  'en attente': 'Pending',
};

export function translateDynamicContent(text: string, lang: AppLanguage): string {
  if (!text || typeof text !== 'string') return '';
  if (lang !== 'en') return text;
  let translated = text;
  for (const [fr, en] of Object.entries(DYNAMIC_TRANSLATIONS_EN)) {
    const regex = new RegExp(`\\b${fr}\\b`, 'gi');
    translated = translated.replace(regex, (match) => {
      if (match[0] === match[0].toUpperCase()) {
        return en.charAt(0).toUpperCase() + en.slice(1);
      }
      return en;
    });
  }
  return translated;
}

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}

