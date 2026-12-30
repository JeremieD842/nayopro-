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
    title: "Conditions d'utilisation NAYOpro - L'expertise sans frontières",
    subtitle: "L'EXPERTISE SANS FRONTIÈRES",
    updated: 'Version mise à jour — Décembre 2026',
    intro: 'En utilisant NAYOpro, tu acceptes toutes ces conditions.',
    closing: "J'ai lu et j'accepte les Conditions NAYOpro",
    articles: [
      {
        num: 1,
        title: '1. Le site',
        body: 'NAYOpro = Bibliothèque (livres, auteurs, lecture), Communauté (réseau, groupes, échanges), Marché (services, opportunités), NAYOpro TV, Panneau Publicitaire.',
      },
      {
        num: 2,
        title: '2. Comptes',
        body: "Tu dois donner des vraies informations. 1 compte par personne. Tu es responsable de ton compte. Si tu triches, ton compte est bloqué. L'Admin peut modifier, suspendre ou supprimer tout compte.",
      },
      {
        num: 3,
        title: '3. Bibliothèque et Vues',
        body: "Quand quelqu'un lit un livre, ça compte 1 vue. 1 vue par personne par jour. L'auteur ne compte pas ses propres vues. Les vues sont publiques, tout le monde les voit : clients, auteurs, Admin. Les vues servent au marketing et au classement.",
      },
      {
        num: 4,
        title: '4. Panneau Publicitaire + NAYOpro TV - Automatique 7 jours',
        body: "Le livre qui fait le plus de vues dans le trimestre est publié AUTOMATIQUEMENT sur le Panneau Publicitaire + NAYOpro TV pendant 7 jours. Après 7 jours, ça expire tout seul. L'Admin peut remplacer manuellement si besoin.",
      },
      {
        num: 5,
        title: '5. Communauté',
        body: 'Tu peux publier, commenter, rejoindre des groupes. Pas de partage illégal de livre complet. Pas de contenu sexuel, violent, menaçant, harcelant, arnaque. Si tu ne respectes pas, ta publication est supprimée et ton compte bloqué. Les contenus sponsorisés sont marqués "Sponsorisé".',
      },
      {
        num: 6,
        title: '6. Publications Payantes par Ville',
        body: "Clients, prestataires, experts, vendeurs, fournisseurs, entreprises peuvent publier une publication / affiche / vidéo. Vidéo max 2 minutes. Publication d'abord BLOQUÉE, puis paiement, puis contrôle automatique du système. Si le contenu est compromettant, accès refusé. Si c'est bon, la pub s'affiche SEULEMENT dans la ville choisie, pour la durée choisie : heures / jours / semaines / mois. Pour Provincial, National, International, tu dois contacter NAYOpro. Le prix est fixé par NAYOpro.",
      },
      {
        num: 7,
        title: '7. Paiements',
        body: "Paiements par les moyens proposés dans le site. Aucun remboursement si la publication a déjà été affichée, sauf décision de l'Admin. Les prix sont configurables par l'Admin, aucun prix n'est définitif dans le code.",
      },
      {
        num: 8,
        title: '8. Langues',
        body: "Avant d'entrer, tu choisis ta langue, le site se traduit déjà. Dans la plateforme, seules 2 langues sont disponibles : Français et Anglais.",
      },
      {
        num: 9,
        title: '9. Assistant NAYOpro',
        body: "L'Assistant répond à tes questions sur le fonctionnement du site. Il ne donne JAMAIS d'informations sur l'Admin, la sécurité, les codes, les serveurs, la protection du site. Pour ça, contacte le support NAYOpro.",
      },
      {
        num: 10,
        title: '10. Modération',
        body: "NAYOpro peut supprimer tout contenu non conforme, sans prévenir, et bloquer le compte. Le système automatique peut refuser une publication si elle ne correspond pas aux valeurs de la plateforme.",
      },
      {
        num: 11,
        title: "11. Pouvoir de l'Admin",
        body: "L'Administrateur, le Boss, a le plein pouvoir : modifier, ajouter, supprimer tout contenu, tout champ, tout compte, partout dans le site.",
      },
      {
        num: 12,
        title: '12. Responsabilité',
        body: "NAYOpro n'est pas responsable des échanges entre membres. Vérifie avant de payer un prestataire. En cas de problème, contacte le support.",
      },
    ],
  },
  en: {
    title: "NAYOpro Terms of Use - L'expertise sans frontières",
    subtitle: "L'EXPERTISE SANS FRONTIÈRES",
    updated: 'Updated version — December 2026',
    intro: 'By using NAYOpro, you accept all of these terms.',
    closing: 'I have read and accept the NAYOpro Terms',
    articles: [
      {
        num: 1,
        title: '1. The Platform',
        body: 'NAYOpro = Library (books, authors, reading), Community (network, groups, discussions), Market (services, opportunities), NAYOpro TV, Advertising Billboard.',
      },
      {
        num: 2,
        title: '2. Accounts',
        body: 'You must provide truthful information. 1 account per person. You are responsible for your account. If you cheat, your account will be blocked. The Admin may modify, suspend, or delete any account.',
      },
      {
        num: 3,
        title: '3. Library and Views',
        body: 'When someone reads a book, it counts as 1 view. 1 view per person per day. The author does not count their own views. Views are public and visible to everyone: clients, authors, Admin. Views are used for marketing and rankings.',
      },
      {
        num: 4,
        title: '4. Advertising Billboard + NAYOpro TV - Automatic 7 Days',
        body: 'The book with the most views in the quarter is AUTOMATICALLY published on the Advertising Billboard + NAYOpro TV for 7 days. After 7 days, it expires automatically. The Admin can replace it manually if needed.',
      },
      {
        num: 5,
        title: '5. Community',
        body: 'You can post, comment, and join groups. No illegal sharing of complete books. No sexual, violent, threatening, harassing, or scam content. If you break the rules, your post will be deleted and your account blocked. Sponsored content is labeled "Sponsored".',
      },
      {
        num: 6,
        title: '6. Paid Posts by City',
        body: 'Clients, service providers, experts, sellers, suppliers, and companies can publish a post, poster, or video. Video max 2 minutes. Posts start BLOCKED, followed by payment and automatic system screening. If content is compromising, access is refused. If approved, the ad is displayed ONLY in the chosen city for the selected duration: hours / days / weeks / months. For Provincial, National, or International reach, you must contact NAYOpro. Pricing is set by NAYOpro.',
      },
      {
        num: 7,
        title: '7. Payments',
        body: 'Payments are made using the methods offered on the site. No refunds once a post has already been displayed, except by Admin decision. Prices are configurable by the Admin; no price is hardcoded.',
      },
      {
        num: 8,
        title: '8. Languages',
        body: 'Before entering, you choose your language and the site translates automatically. Inside the platform, only 2 languages are available: French and English.',
      },
      {
        num: 9,
        title: '9. NAYOpro Assistant',
        body: 'The Assistant answers questions about how the site works. It NEVER provides information about the Admin, security, codes, servers, or site protection. For those matters, contact NAYOpro support.',
      },
      {
        num: 10,
        title: '10. Moderation',
        body: 'NAYOpro may remove any non-compliant content without prior notice and block the account. The automated system may reject any post that does not align with the platform values.',
      },
      {
        num: 11,
        title: '11. Admin Authority',
        body: 'The Administrator, the Boss, has full authority to edit, add, or delete any content, field, or account anywhere on the site.',
      },
      {
        num: 12,
        title: '12. Liability',
        body: 'NAYOpro is not responsible for transactions or exchanges between members. Verify before paying a service provider. In case of an issue, contact support.',
      },
    ],
  },
  ln: {
    title: "Mibeko ya kosalela NAYOpro - L'expertise sans frontières",
    subtitle: "L'EXPERTISE SANS FRONTIÈRES",
    updated: 'Version ya sika — Desɛmbɛ 2026',
    intro: 'Soki osaleli NAYOpro, ondimi mibeko nyonso oyo.',
    closing: "Natangi mpe nandimi Mibeko ya NAYOpro",
    articles: [
      { num: 1, title: '1. Site', body: 'NAYOpro = Bibliothèque (babuku, bakomi, kotanga), Communauté (réseau, bagroupe, masolo), Marché (misala, mabaku), NAYOpro TV, Panneau Publicitaire.' },
      { num: 2, title: '2. Bacompte', body: "Osengeli kopesa makambo ya solo. Compte 1 mpo na moto 1. Ozali mokumba ya compte na yo. Soki obubi, compte na yo ekokangama. Admin akoki kobongola, kotelemisa to kolongola compte nyonso." },
      { num: 3, title: '3. Bibliothèque mpe ba Vues', body: "Soki moto atangi buku, etangami vue 1. Vue 1 mpo na moto 1 na mokolo. Mokomi atangaka ba vues na ye moko te. Ba vues emonanaka na bato nyonso : clients, bakomi, Admin." },
      { num: 4, title: '4. Panneau Publicitaire + NAYOpro TV - Automatique mikolo 7', body: "Buku oyo ezwi ba vues mingi na trimestre ebimisamaka AUTOMATIQUE na Panneau Publicitaire + NAYOpro TV na mikolo 7. Sima ya mikolo 7, esilaka yango moko. Admin akoki kotia eloko mosusu soki esengeli." },
      { num: 5, title: '5. Communauté', body: 'Okoki kobimisa, kopesa makanisi, kokota na bagroupe. Kopesa buku mobimba na ndingisa te epekisami. Makambo ya mabe, bitumba, koyiba, arnaque epekisami. Ba contenus sponsorisés ezali na elembo "Sponsorisé".' },
      { num: 6, title: '6. Publications Payantes na Engumba', body: "Clients, prestataires, experts, vendeurs, fournisseurs, entreprises bakoki kobimisa affiche to vidéo (max minit 2). Publication ebandaka EKANGAMI, sima kofuta, sima vérification automatique. Ekomonanaka KAKA na engumba oyo oponi. Mpo na Provincial, National, International, benga NAYOpro." },
      { num: 7, title: '7. Kofuta', body: "Kofuta na nzela oyo elakisami na site. Kozongisa mbongo te soki publication esili kolakisama, longola kaka mokano ya Admin. Admin abongisaka ntalo." },
      { num: 8, title: '8. Minoko', body: "Liboso ya kokota, oponaka lokota na yo. Na kati ya plateforme, minoko 2 kaka ezali : Français mpe Anglais." },
      { num: 9, title: '9. Assistant NAYOpro', body: "Assistant ayanolaka na mituna ya ndenge site esalaka. Apesaka ATA MOKO TE makambo ya Admin, sécurité, codes, serveurs. Mpo na yango, benga support NAYOpro." },
      { num: 10, title: '10. Modération', body: "NAYOpro ekoki kolongola eloko nyonso oyo elandi mibeko te kozanga koyebisa, mpe kokanga compte." },
      { num: 11, title: '11. Nguya ya Admin', body: "Administrateur, le Boss, azali na nguya nyonso : kobongola, kobakisa, kolongola eloko nyonso, champ nyonso, compte nyonso." },
      { num: 12, title: '12. Mokumba', body: "NAYOpro ezali mokumba ya masolo kati na bamembre te. Tala malamu liboso ya kofuta. Soki likambo ebimi, benga support." },
    ],
  },
  sw: {
    title: "Masharti ya matumizi NAYOpro - L'expertise sans frontières",
    subtitle: "L'EXPERTISE SANS FRONTIÈRES",
    updated: 'Toleo jipya — Desemba 2026',
    intro: 'Kwa kutumia NAYOpro, unakubali masharti haya yote.',
    closing: 'Nimesoma na ninakubali Masharti ya NAYOpro',
    articles: [
      { num: 1, title: '1. Tovuti', body: 'NAYOpro = Maktaba (vitabu, waandishi, kusoma), Jumuiya (mtandao, vikundi, mijadala), Soko (huduma, fursa), NAYOpro TV, Ubao wa Matangazo.' },
      { num: 2, title: '2. Akaunti', body: 'Lazima utoe taarifa za kweli. Akaunti 1 kwa mtu mmoja. Unawajibika kwa akaunti yako. Ukidanganya, akaunti itafungiwa. Admin anaweza kubadilisha, kusimamisha au kufuta akaunti yoyote.' },
      { num: 3, title: '3. Maktaba na Mionekano', body: 'Mtu akisoma kitabu, inahesabiwa mionekano 1 kwa siku. Mwandishi hahesabu mionekano yake mwenyewe. Mionekano inaonekana kwa wote.' },
      { num: 4, title: '4. Ubao wa Matangazo + NAYOpro TV - Siku 7 Kiotomatiki', body: 'Kitabu chenye mionekano mingi zaidi katika robo mwaka huchapishwa kiotomatiki kwenye Ubao wa Matangazo + NAYOpro TV kwa siku 7, kisha huisha vyenyewe.' },
      { num: 5, title: '5. Jumuiya', body: 'Unaweza kuchapisha, kutoa maoni na kujiunga na vikundi. Hakuna kushiriki kitabu kizima kinyume cha sheria, maudhui ya ngono, vurugu au utapeli. Maudhui yaliyofadhiliwa yana alama "Sponsorisé".' },
      { num: 6, title: '6. Matangazo ya Kulipia kwa Mji', body: 'Video max dakika 2. Chapisho huanza IMEFUNGIWA, kisha malipo na ukaguzi wa kiotomatiki. Tangazo huonekana TU katika mji uliochaguliwa. Kwa Mkoa, Taifa au Kimataifa, wasiliana na NAYOpro.' },
      { num: 7, title: '7. Malipo', body: 'Hakuna kurejesha pesa ikiwa tangazo tayari limeonyeshwa, isipokuwa kwa uamuzi wa Admin. Bei zinawekwa na Admin.' },
      { num: 8, title: '8. Lugha', body: 'Kabla ya kuingia unachagua lugha. Ndani ya jukwaa, lugha 2 pekee zinapatikana: Kifaransa na Kiingereza.' },
      { num: 9, title: '9. Msaidizi wa NAYOpro', body: 'Msaidizi hujibu maswali ya matumizi. Hatoi KAMWE taarifa kuhusu Admin, usalama, misimbo au seva.' },
      { num: 10, title: '10. Udhibiti', body: 'NAYOpro inaweza kufuta maudhui yasiyofuata sheria bila taarifa na kufunga akaunti.' },
      { num: 11, title: '11. Mamlaka ya Admin', body: 'Msimamizi (Boss) ana mamlaka kamili ya kurekebisha, kuongeza au kufuta chochote kwenye tovuti.' },
      { num: 12, title: '12. Wajibu', body: 'NAYOpro haiwajibiki kwa makubaliano kati ya wanachama. Hakikisha kabla ya kulipa.' },
    ],
  },
  pt: {
    title: "Termos de uso NAYOpro - L'expertise sans frontières",
    subtitle: "L'EXPERTISE SANS FRONTIÈRES",
    updated: 'Versão atualizada — Dezembro de 2026',
    intro: 'Ao utilizar o NAYOpro, aceitas todos estes termos.',
    closing: 'Li e aceito os Termos NAYOpro',
    articles: [
      { num: 1, title: '1. O site', body: 'NAYOpro = Biblioteca, Comunidade, Mercado, NAYOpro TV, Painel Publicitário.' },
      { num: 2, title: '2. Contas', body: 'Informações verdadeiras e 1 conta por pessoa. O Admin pode alterar, suspender ou eliminar qualquer conta.' },
      { num: 3, title: '3. Biblioteca e Visualizações', body: '1 visualização por pessoa por dia. O autor não conta as próprias visualizações. Visualizações públicas.' },
      { num: 4, title: '4. Painel + NAYOpro TV - 7 dias automático', body: 'O livro mais visto do trimestre é publicado automaticamente por 7 dias no Painel e na NAYOpro TV.' },
      { num: 5, title: '5. Comunidade', body: 'Proibida partilha ilegal de livros completos, conteúdo sexual, violento, assédio ou fraude. Conteúdos patrocinados são marcados.' },
      { num: 6, title: '6. Publicações pagas por cidade', body: 'Vídeo máx 2 minutos. Bloqueado inicialmente até pagamento e verificação automática. Exibido apenas na cidade escolhida.' },
      { num: 7, title: '7. Pagamentos', body: 'Sem reembolso após exibição, salvo decisão do Admin. Preços configuráveis pelo Admin.' },
      { num: 8, title: '8. Idiomas', body: 'Na plataforma apenas 2 idiomas estão disponíveis: Francês e Inglês.' },
      { num: 9, title: '9. Assistente NAYOpro', body: 'Nunca fornece informações sobre Admin, segurança, códigos ou servidores.' },
      { num: 10, title: '10. Moderação', body: 'NAYOpro pode remover conteúdos não conformes e bloquear contas sem aviso prévio.' },
      { num: 11, title: '11. Poder do Admin', body: 'O Administrador (Boss) tem poder total em todo o site.' },
      { num: 12, title: '12. Responsabilidade', body: 'NAYOpro não é responsável pelas trocas entre membros. Verifica antes de pagar.' },
    ],
  },
  es: {
    title: "Condiciones de uso NAYOpro - L'expertise sans frontières",
    subtitle: "L'EXPERTISE SANS FRONTIÈRES",
    updated: 'Versión actualizada — Diciembre de 2026',
    intro: 'Al utilizar NAYOpro, aceptas todas estas condiciones.',
    closing: 'He leído y acepto las Condiciones NAYOpro',
    articles: [
      { num: 1, title: '1. El sitio', body: 'NAYOpro = Biblioteca, Comunidad, Mercado, NAYOpro TV, Panel Publicitario.' },
      { num: 2, title: '2. Cuentas', body: 'Información real y 1 cuenta por persona. El Admin puede modificar, suspender o eliminar cualquier cuenta.' },
      { num: 3, title: '3. Biblioteca y Vistas', body: '1 vista por persona por día. El autor no cuenta sus propias vistas. Las vistas son públicas.' },
      { num: 4, title: '4. Panel + NAYOpro TV - 7 días automático', body: 'El libro más visto del trimestre se publica automáticamente durante 7 días en el Panel y NAYOpro TV.' },
      { num: 5, title: '5. Comunidad', body: 'Prohibido compartir libros completos ilegalmente, contenido sexual, violento, acoso o estafa. Contenido patrocinado etiquetado.' },
      { num: 6, title: '6. Publicaciones pagadas por ciudad', body: 'Vídeo máx 2 minutos. Bloqueado hasta pago y control automático. Se muestra solo en la ciudad elegida.' },
      { num: 7, title: '7. Pagos', body: 'Sin reembolso tras mostrarse, salvo decisión del Admin. Precios configurables por el Admin.' },
      { num: 8, title: '8. Idiomas', body: 'En la plataforma solo están disponibles 2 idiomas: Francés e Inglés.' },
      { num: 9, title: '9. Asistente NAYOpro', body: 'Nunca da información sobre Admin, seguridad, códigos o servidores.' },
      { num: 10, title: '10. Moderación', body: 'NAYOpro puede eliminar contenido no conforme y bloquear cuentas sin previo aviso.' },
      { num: 11, title: '11. Poder del Admin', body: 'El Administrador (Boss) tiene pleno poder en todo el sitio.' },
      { num: 12, title: '12. Responsabilidad', body: 'NAYOpro no se responsabiliza de los intercambios entre miembros. Verifica antes de pagar.' },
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
        if (!explicitChoice) {
          writeCookieLang(nextDefault);
          return nextDefault;
        }
        const effectiveSiteLang: SiteLanguage | null = SITE_LANG_CODES.includes(current)
          ? current
          : null;
        if (!effectiveSiteLang || !nextEnabled.includes(effectiveSiteLang)) {
          writeCookieLang(nextDefault);
          writeUserLangChoice(nextDefault);
          return nextDefault;
        }
        return current;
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

export function useLanguage(): LanguageContextValue {
  return useContext(LanguageContext);
}
