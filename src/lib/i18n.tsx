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
    title: "CONDITIONS GÉNÉRALES D'UTILISATION — NAYOPRO",
    subtitle: "L'EXPERTISE SANS FRONTIÈRES",
    updated: 'Dernière mise à jour : Novembre 2026 — Kinshasa, République Démocratique du Congo',
    intro: 'Lisez attentivement les 19 articles ci-dessous avant de vous inscrire, publier, commander ou demander un devis.',
    closing: 'EN CLIQUANT SUR « J\'ACCEPTE », TU CONFIRMES QUE TU AS LU, COMPRIS ET ACCEPTÉ TOUTES CES CONDITIONS.',
    articles: [
      {
        num: 1,
        title: "ARTICLE 1 - C'EST QUOI NAYOPRO ?",
        body: "NAYOPRO est une plateforme qui met en relation : 1. Les Clients qui cherchent un service. 2. Les Experts qui font le travail (Plombier, Électricien, Mécanicien, Coiffeuse, etc.). 3. Les Vendeurs et Fournisseurs qui vendent des produits. 4. Les Postulants qui cherchent un emploi (CV). NAYOPRO ne fait pas le travail à la place de l'Expert. NAYOPRO est l'intermédiaire de confiance, qui vérifie, qui enregistre, qui protège.",
      },
      {
        num: 2,
        title: 'ARTICLE 2 - INSCRIPTION',
        body: "Inscription avec Téléphone OU Email au choix, Email facultatif si téléphone présent. 1 seul compte, tout le monde commence CLIENT. Après, il choisit Vendeur, Fournisseur, Expert, Entreprise, mais seulement après vérification des documents. Matricule unique NAYO-CL, NAYO-EX, NAYO-VD, NAYO-FO, NAYO-CV, NAYO-EN + Code Secret à 4 chiffres. Inscription dans une bande qui monte en bas, avec case J'ai lu et j'approuve les Conditions NAYO PRO. Sans cocher, impossible de s'inscrire.",
      },
      {
        num: 3,
        title: 'ARTICLE 3 - LE CLIENT ET PROTECTION PAIEMENT',
        body: "Si Client paye PAR NAYO PRO, il est protégé. Si Client paye DEHORS, c'est son risque, NAYO PRO ne peut pas intervenir. Paye par NAYO PRO = Tu es protégé. Paye dehors = C'est ton risque.",
      },
      {
        num: 4,
        title: "ARTICLE 4 - L'EXPERT",
        body: "Expert doit fournir Pièce d'identité + Adresse + Téléphone + Là où il habite + Métier + Photo. Dès 1 réclamation, message Passe au Centre, délai 72h / 1 semaine, si pas passé blocage automatique, déblocage au Centre avec Code Matricule. Après 3 plaintes vérifiées, blocage définitif.",
      },
      {
        num: 5,
        title: 'ARTICLE 5 - LE VENDEUR & FOURNISSEUR & ENTREPRISE',
        body: "Vendeur, Fournisseur, Entreprise doivent fournir Pièce d'identité + Adresse + Téléphone + Là où il habite + Documents entreprise pour Entreprise avec RCCM / Statuts / Logo / Photo local. Sans documents, pas d'activation. Même règle réclamation que Expert.",
      },
      {
        num: 6,
        title: 'ARTICLE 6 - LE POSTULANT / CV',
        body: "Le Postulant doit mettre son vrai CV, ses vrais diplômes, sa vraie expérience. Interdit de mentir sur son CV. L'Employeur qui regarde un CV ne peut pas utiliser les coordonnées du Postulant pour un autre but que l'emploi. Interdit de harceler.",
      },
      {
        num: 7,
        title: 'ARTICLE 7 - DEVIS, FACTURES ET PAIEMENTS',
        body: "Devis NAYO-DEV-001, Facture NAYO-FAC-001. Paiement M-Pesa, Airtel Money, Orange Money, Carte, vérification auto par webhook, activation auto. Abonnements 1 Jour, 1 Semaine, 1 Mois, 3 Mois, 1 An, renouvellement auto, J-3 notification, si expiré PAUSE. Commission Marché / Experts / Entreprises : 20% sur chaque facture payée PAR NAYO PRO. Commission Ciel Ouvert : 0%, juste les Tables.",
      },
      {
        num: 8,
        title: 'ARTICLE 8 - PANNEAU PUBLICITAIRE',
        body: "Les vidéos publicitaires peuvent durer de 5 secondes à 2 minutes. Sur le panneau publicitaire en défilement, chaque vidéo passe en aperçu pendant 10 secondes puis passe à la suivante, et chaque photo / affiche s'affiche pendant 5 secondes puis passe à la suivante. Si l'utilisateur veut voir toute la vidéo, il clique sur la vidéo pour la voir en entier. Les publications défilent dans l'ordre depuis le compte Admin.",
      },
      {
        num: 9,
        title: 'ARTICLE 9 - ESPACE NAYO',
        body: "Espace NAYO est pour : Demander un service, Vendre, Montrer un travail. Interdit de publier : insultes, fake news, arnaques, pornographie, incitation à la haine, publicité non autorisée. Chaque publication peut être signalée. Après 3 signalements, la publication est mise en pause automatiquement en attendant la vérification de l'Administrateur.",
      },
      {
        num: 10,
        title: 'ARTICLE 10 - SOS ET SÉCURITÉ',
        body: "Le bouton SOS est réservé aux vraies urgences : danger, agression, vol pendant un travail, menace. Interdit d'appuyer sur SOS pour blaguer : un faux SOS entraîne un blocage définitif. En cas de SOS, NAYOPRO enregistre : Nom, Matricule, Position GPS, Heure exacte, Devis / Facture, Messages. Ces informations peuvent être transmises à la Police / Justice sur demande officielle. NAYOPRO ne remplace pas la Police : en cas de danger immédiat, appelle d'abord la Police, puis appuie sur SOS.",
      },
      {
        num: 11,
        title: 'ARTICLE 11 - INTERDICTIONS GÉNÉRALES',
        body: "Il est strictement interdit sur NAYOPRO de : insulter, menacer, harceler, voler, arnaquer, usurper l'identité de quelqu'un, publier les coordonnées personnelles d'un autre membre en public, utiliser NAYOPRO pour un acte illégal, créer un faux compte, essayer de pirater le site, essayer d'entrer dans l'accès Administrateur sans autorisation.",
      },
      {
        num: 12,
        title: 'ARTICLE 12 - SANCTIONS',
        body: "En cas de non-respect, NAYOPRO peut appliquer sans préavis : 1. Avertissement. 2. Mise en PAUSE du compte et de la pub. 3. Blocage temporaire. 4. Blocage définitif (le numéro ne peut plus jamais créer un compte). 5. Suppression de la pub, publication ou commentaire. 6. Transmission du dossier complet à la Police / Justice. L'Administrateur est seul à décider des sanctions.",
      },
      {
        num: 13,
        title: 'ARTICLE 13 - DONNÉES PERSONNELLES',
        body: "NAYOPRO protège tes données : ton numéro WhatsApp n'est jamais affiché en clair sur le site public. Seul le Fondateur voit les coordonnées complètes après connexion sécurisée côté serveur. NAYOPRO ne vend jamais tes données et ne les partage que sur réquisition officielle de la Police / Justice.",
      },
      {
        num: 14,
        title: 'ARTICLE 14 - RESPONSABILITÉ DE NAYOPRO',
        body: "NAYOPRO fait tout pour vérifier les membres, mais NAYOPRO n'est pas responsable si un membre ment malgré la vérification, ni des dommages survenus en dehors du travail convenu dans le Devis. En cas de problème, NAYOPRO aide à fournir le dossier complet (Devis, Facture, Photos, Messages, Position) pour aider à résoudre.",
      },
      {
        num: 15,
        title: 'ARTICLE 15 - MODIFICATION DES CONDITIONS',
        body: "NAYOPRO peut mettre à jour ces Conditions à tout moment pour renforcer la sécurité. Les nouvelles Conditions s'affichent sur /conditions-nayopro. Continuer à utiliser NAYOPRO après modification vaut acceptation.",
      },
      {
        num: 16,
        title: 'ARTICLE 16 - LOI APPLICABLE',
        body: 'Ces Conditions sont régies par les lois de la République Démocratique du Congo. En cas de litige, les tribunaux de Kinshasa sont compétents.',
      },
      {
        num: 17,
        title: 'ARTICLE 17 - MARCHÉ CIEL OUVERT',
        body: "Marché Ciel Ouvert à part, activé par Admin seulement, 0% commission, juste Tables, problème engage vendeurs et acheteurs.",
      },
      {
        num: 18,
        title: 'ARTICLE 18 - NAYO PRO TV / METTRE EN VEILLE',
        body: "En cliquant Mettre en Veille, tu acceptes de voir vidéos, pubs, meilleurs experts et produits. Tu peux quitter avec X QUITTER LA VEILLE. En cliquant sur un prix d'abonnement, tu acceptes de payer avec Mobile Money, même vérification.",
      },
      {
        num: 19,
        title: 'ARTICLE 19 - WALLET + DETTE 20%',
        body: "Wallet = Numéro du vendeur activé par Admin, lié à son identité et son Code Matricule. Client prend ce numéro activé, paye, envoie vraie capture avec date précise, système vérifie, refuse fausse capture IA. 20% obligatoire = Dette dans son compte. Espace pour payer sa dette avec capture, système enlève la dette si vraie. Rappel après 6 heures, toutes les 3 heures, jusqu'à 24h, puis blocage automatique si pas payé. Déblocage au Centre avec Code Matricule.",
      },
    ],
  },
  ln: {
    title: 'MIBEKO YA KOSALELA — NAYOPRO',
    subtitle: "L'EXPERTISE SANS FRONTIÈRES",
    updated: 'Kobongisama ya suka : Novɛmbɛ 2026 — Kinshasa, RDC',
    intro: 'Tanga maloba oyo 19 malamu liboso ya komikomisa, kobimisa pub, kosomba to kosenga devis.',
    closing: 'SOKI OFINIKI NA « NANDIMI », ONDIMI ETE OTANGI MPE ONDIMI MIBEKO NYONSO OYO.',
    articles: [
      { num: 1, title: 'ETENI 1 - NAYOPRO EZALI NINI ?', body: 'NAYOPRO ezali esika ya kokutana kati na : 1. Ba Clients oyo baluki mosala. 2. Ba Experts (Plombier, Électricien, Mécanicien, Coiffeuse...). 3. Ba Vendeurs mpe Fournisseurs. 4. Bato baluki mosala (CV). NAYOPRO esalaka mosala na esika ya Expert te, ezali moyi-kati ya motema oyo etalaka, ebatelaka mpe ekomaka nyonso.' },
      { num: 2, title: 'ETENI 2 - KOMIKOMISA', body: "Komikomisa na Téléphone TO Email na kopona, Email ezali facultatif soki Téléphone ezali. Compte 1 kaka, moto nyonso abandaka CLIENT. Na sima, akopona Vendeur, Fournisseur, Expert, Entreprise, kasi kaka sima ya kotala mikanda. Matricule kaka moko NAYO-CL, NAYO-EX, NAYO-VD, NAYO-FO, NAYO-CV, NAYO-EN + Code Secret ya ba chiffres 4. Komikomisa na bande oyo emataka na nse, na case Nandimi Mibeko NAYO PRO. Kozanga kofina, okoki kokota te." },
      { num: 3, title: 'ETENI 3 - BOBATELI CLIENT', body: "Soki Client afuti NA NZELA YA NAYOPRO, abatelami. Soki Client afuti LIBANDA, ezali likama na ye, NAYOPRO ekoki kokota te. Futa na NAYOPRO = Obatelami. Futa libanda = Likama na yo." },
      { num: 4, title: 'ETENI 4 - EXPERT', body: "Expert asengeli kopesa Mokanda ya mboka + Adresse + Téléphone + Esika afandaka + Mosala + Photo. Soki kofunda 1 esalemi, message Kende na Centre, délai 72h / poso 1, soki akei te kokanga automatique, kofungola na Centre na Code Matricule. Sima ya bifundeli 3 ya solo, kokangama libela." },
      { num: 5, title: 'ETENI 5 - VENDEUR, FOURNISSEUR, ENTREPRISE', body: "Vendeur, Fournisseur, Entreprise basengeli kopesa Mokanda ya mboka + Adresse + Téléphone + Esika bafandaka + Mikanda ya Entreprise (RCCM / Statuts / Logo / Photo local). Kozanga mikanda, bopelisi ezali te. Mibeko moko ya kofunda lokola Expert." },
      { num: 6, title: 'ETENI 6 - POSTULANT / CV', body: 'Postulant asengeli kotia CV ya solo mpe ba diplômes ya solo. Mokonzi ya mosala akoki kosalela ba numéros ya Postulant kaka mpo na mosala.' },
      { num: 7, title: 'ETENI 7 - DEVIS, FACTURE MPE KOFUTA', body: "Devis NAYO-DEV-001, Facture NAYO-FAC-001. Kofuta M-Pesa, Airtel Money, Orange Money, Carte, vérification auto na webhook, bopelisi auto. Abonnements Mokolo 1, Poso 1, Sanza 1, Sanza 3, Mbula 1, kobongisama auto, notification J-3, soki esili PAUSE. Commission Zando / Experts / Entreprises : 20% na facture nyonso efutami NA NAYOPRO. Commission Ciel Ouvert : 0%, kaka ba Tables." },
      { num: 8, title: 'ETENI 8 - PANNEAU PUBLICITAIRE', body: "Ba vidéos ya pub ekoki koumela sekundɛ 5 kino minit 2. Na panneau publicitaire oyo ezali kolongwa, vidéo ya sika ekolakisama sekundɛ 10 mpe ekoleka na eloko elandi, baphoto mpe ba affiches zozalaka sekundɛ 5 mpe zolekaka. Soki moto alingi kotala vidéo mobimba, akofina na vidéo mpo na kotala yango mobimba. Ba publications zolekaka na molongo uta na compte Admin." },
      { num: 9, title: 'ETENI 9 - ESPACE NAYO', body: 'Espace NAYO ezali mpo na kosenga mosala, koteka mpe kolakisa mosala. Mafinga, fake news mpe arnaque epekisami. Sima ya signalements 3, publication ekoti na PAUSE.' },
      { num: 10, title: 'ETENI 10 - SOS MPE SÉCURITÉ', body: 'Bouton SOS ezali kaka mpo na likama ya solo (moyibi, kobebisa, likama). Kosakana na SOS te (ekokanga compte libela). NAYOPRO ebatelaka GPS, ngonga mpe masolo mpo na kopesa Police / Justice soki basengi.' },
      { num: 11, title: 'ETENI 11 - MAKAMBO EPEKISAMI', body: 'Epekisami mpenza : kofinga, kobangisa, koyiba, kobuba bato, kobimisa numéro ya moninga na miso ya bato, kosala compte ya lokuta to komeka kokota na esika ya Mokambi kozanga ndingisa.' },
      { num: 12, title: 'ETENI 12 - BITUMBU (SANCTIONS)', body: 'NAYOPRO ekoki kopesa : likebisi, PAUSE, kokanga compte mwa mikolo to libela (numéro ekokoma lisusu compte te), kolongola pub, to kopesa dossier na Police / Justice.' },
      { num: 13, title: 'ETENI 13 - BOMOI BWA NKUKU (DONNÉES)', body: 'Numéro WhatsApp na yo elakisamaka na miso ya bato te. Kaka Mokambi Fondateur amonaka yango sima ya kokota na bokengi ya serveur. NAYOPRO etekaka ba données te.' },
      { num: 14, title: 'ETENI 14 - MOKUMBA YA NAYOPRO', body: 'NAYOPRO esalaka nyonso mpo na kotala bato, kasi ekoki kozala mokumba ya makambo esalami libanda ya Devis te. Soki likambo ebimi, NAYOPRO esalisaka na kopesa dossier mobimba.' },
      { num: 15, title: 'ETENI 15 - KOBONGOLA MIBEKO', body: 'NAYOPRO ekoki kobongola mibeko oyo ntango nyonso mpo na kobatela bato. Soki okobi kosalela site, elingi koloba ondimi.' },
      { num: 16, title: 'ETENI 16 - MOBEKO YA EKOLO', body: 'Mibeko oyo ezali na se ya mibeko ya République Démocratique du Congo (tribunaux ya Kinshasa).' },
      { num: 17, title: 'ETENI 17 - MARCHÉ CIEL OUVERT', body: "Marché Ciel Ouvert à part, efungolamaka kaka na Admin, 0% commission, kaka ba Tables, likambo nyonso ekangisi bateki mpe basombi." },
      { num: 18, title: 'ETENI 18 - NAYO PRO TV / METTRE EN VEILLE', body: "Na kofina Mettre en Veille, ondimi kotala vidéos, pubs, ba experts mpe biloko malamu. Okoki kobima na X QUITTER LA VEILLE. Na kofina na ntalo ya abonnement, ondimi kofuta na Mobile Money, vérification kaka moko." },
      { num: 19, title: 'ETENI 19 - WALLET + NYONGO YA 20%', body: "Wallet = Numéro ya motekisi efungolami na Admin, ekangami na identité mpe Code Matricule na ye. Client azwaka numéro oyo, afutaka, atindaka capture ya solo na date ya sikisiki, système etalaka, eboyaka capture ya lokuta ya IA. 20% ya mobeko = Nyongo na compte na ye. Esika ya kofuta nyongo na capture, système elongolaka nyongo soki ezali ya solo. Kokeleka sima ya ngonga 6, ngonga 3 nyonso, kino ngonga 24, sima kokangama soki afuti te. Kofungola na Centre na Code Matricule." },
    ],
  },
  sw: {
    title: 'MASHARTI YA MATUMIZI — NAYOPRO',
    subtitle: "L'EXPERTISE SANS FRONTIÈRES",
    updated: 'Ilisasishwa mwisho : Novemba 2026 — Kinshasa, DRC',
    intro: 'Soma kwa makini vifungu 19 vifuatavyo kabla ya kujisajili, kutangaza, kuagiza au kuomba bei (Devis).',
    closing: 'KWA KUBOFYA « NINAKUBALI », UNATHIBITISHA KUWA UMESOMA, UMEELEWA NA UMEKUBALI MASHARTI HAYA YOTE.',
    articles: [
      { num: 1, title: 'KIFUNGU 1 - NAYOPRO NI NINI ?', body: 'NAYOPRO ni jukwaa linalounganisha : 1. Wateja wanaotafuta huduma. 2. Wataalamu / Mafundi (Bomba, Umeme, Mitambo, Urembo...). 3. Wauzaji na Wasambazaji. 4. Wanaotafuta kazi (CV). NAYOPRO haifanyi kazi badala ya Mtaalamu; ni mpatanishi wa kuaminika anayethibitisha, kuhifadhi na kulinda.' },
      { num: 2, title: 'KIFUNGU 2 - USAJILI', body: "Usajili kwa Simu AU Barua pepe, Barua pepe ni ya hiari ikiwa simu ipo. Akaunti 1 tu, kila mtu huanza kama CLIENT. Baadaye, anachagua Muuzaji, Msambazaji, Mtaalamu, Kampuni, lakini baada ya uhakiki wa nyaraka pekee. Matricule ya kipekee NAYO-CL, NAYO-EX, NAYO-VD, NAYO-FO, NAYO-CV, NAYO-EN + Code Secret ya tarakimu 4. Usajili kwenye ubao wa chini, na tiki ya Nimesoma na kukubali. Bila kutiki, huwezi kujisajili." },
      { num: 3, title: 'KIFUNGU 3 - MTEJA NA ULINZI WA MALIPO', body: "Mteja akilipa KUPITIA NAYOPRO, anakingwa. Akilipa NJE, ni hatari yake, NAYOPRO haiwezi kuingilia kati. Lipa kwa NAYOPRO = Umelindwa. Lipa nje = Ni hatari yako." },
      { num: 4, title: 'KIFUNGU 4 - MTAALAMU', body: "Mtaalamu lazima atoe Kitambulisho + Anwani + Simu + Mahali anapoishi + Kazi + Picha. Malalamiko 1 yakitokea, ujumbe Fika Kituoni, muda saa 72 / wiki 1, asipofika kufungiwa kiotomatiki, kufunguliwa Kituoni kwa Code Matricule. Baada ya malalamiko 3 yaliyothibitishwa, kufungiwa kabisa." },
      { num: 5, title: 'KIFUNGU 5 - MUUZAJI, MSAMBAZAJI, KAMPUNI', body: "Muuzaji, Msambazaji, Kampuni lazima watoe Kitambulisho + Anwani + Simu + Mahali wanapoishi + Nyaraka za kampuni kwa Kampuni na RCCM / Katiba / Nembo / Picha ya ofisi. Bila nyaraka, hakuna uanzishaji. Sheria sawa ya malalamiko kama Mtaalamu." },
      { num: 6, title: 'KIFUNGU 6 - MTAFUTA KAZI / CV', body: 'Lazima aweke CV halisi na vyeti halisi. Mwajiri haruhusiwi kutumia mawasiliano ya mwombaji kwa madhumuni mengine nje ya ajira.' },
      { num: 7, title: 'KIFUNGU 7 - DEVIS, ANKARA NA MALIPO', body: "Devis NAYO-DEV-001, Ankara NAYO-FAC-001. Malipo M-Pesa, Airtel Money, Orange Money, Kadi, uthibitisho auto kwa webhook, uanzishaji auto. Usajili Siku 1, Wiki 1, Mwezi 1, Miezi 3, Mwaka 1, kurejesha auto, taarifa siku 3 kabla, ukikwisha PAUSE. Kamisheni Soko / Wataalamu / Makampuni : 20% kwa kila ankara iliyolipwa KUPITIA NAYOPRO. Kamisheni Ciel Ouvert : 0%, Meza pekee." },
      { num: 8, title: 'KIFUNGU 8 - UBAO WA MATANGAZO', body: 'Tangazo lazima lionyeshe huduma halisi, picha halisi au video ya sekunde 5–15. Picha za wizi, uongo, matusi au maudhui yasiyofaa ni marufuku. NAYOPRO inaweza kusimamisha tangazo lolote linalokiuka masharti.' },
      { num: 9, title: 'KIFUNGU 9 - ESPACE NAYO', body: 'Ni kwa kuomba huduma, kuuza au kuonyesha kazi. Matusi, habari za uongo na utapeli ni marufuku. Baada ya ripoti 3, chapisho husimamishwa moja kwa moja.' },
      { num: 10, title: 'KIFUNGU 10 - SOS NA USALAMA', body: 'Kitufe cha SOS ni kwa dharura halisi tu (hatari, wizi, tishio). Mchezo na SOS husababisha kufungiwa kabisa. Taarifa za GPS na mazungumzo zinaweza kutolewa kwa Polisi / Mahakama.' },
      { num: 11, title: 'KIFUNGU 11 - MAKATAZO YA JUMLA', body: 'Ni marufuku kutukana, kutishia, kuiba, kutapeli, kuiga utambulisho, kuchapisha namba ya mtu hadharani, au kujaribu kuingia mfumo wa Msimamizi bila ruhusa.' },
      { num: 12, title: 'KIFUNGU 12 - ADHABU', body: 'NAYOPRO inaweza kutoa onyo, kusimamisha akaunti, kufungia kabisa (namba haiwezi kujisajili tena), kufuta tangazo au kuwasilisha jalada kwa Polisi / Mahakama.' },
      { num: 13, title: 'KIFUNGU 13 - FARAGHA YA DATA', body: 'Namba yako ya WhatsApp haionyeshwi hadharani kwenye tovuti. Ni Msimamizi pekee anayeona maelezo kamili baada ya kuingia kwa usalama.' },
      { num: 14, title: 'KIFUNGU 14 - WAJIBU WA NAYOPRO', body: 'NAYOPRO hufanya bidii kuthibitisha wanachama, lakini haiwajibiki kwa uharibifu nje ya kazi iliyokubaliwa kwenye Devis. Hutoa jalada kamili kusaidia kutatua migogoro.' },
      { num: 15, title: 'KIFUNGU 15 - MABADILIKO YA MASHARTI', body: 'NAYOPRO inaweza kubadilisha Masharti haya wakati wowote ili kuboresha usalama. Kuendelea kutumia tovuti kunamaanisha unakubali.' },
      { num: 16, title: 'KIFUNGU 16 - SHERIA INAYOTUMIKA', body: 'Masharti haya yanasimamiwa na sheria za Jamhuri ya Kidemokrasia ya Kongo, chini ya mamlaka ya mahakama za Kinshasa.' },
      { num: 17, title: 'KIFUNGU 17 - SOKO LA CIEL OUVERT', body: "Soko la Ciel Ouvert la pekee, linawashwa na Admin pekee, 0% kamisheni, Meza tu, tatizo linahusu wauzaji na wanunuzi." },
      { num: 18, title: 'KIFUNGU 18 - NAYO PRO TV / STANDBY', body: "Kwa kubofya Mettre en Veille, unakubali kuona video, matangazo, wataalamu na bidhaa bora. Unaweza kuondoka na X QUITTER LA VEILLE. Ukibofya bei ya usajili, unakubali kulipa kwa Mobile Money, uthibitisho sawa." },
      { num: 19, title: 'KIFUNGU 19 - WALLET + DENI 20%', body: "Wallet = Namba ya muuzaji iliyoidhinishwa na Admin, iliyounganishwa na utambulisho na Code Matricule yake. Mteja anachukua namba hii, analipa, anatuma risiti halisi na tarehe kamili, mfumo unathibitisha na kukataa risiti feki ya AI. 20% ya lazima = Deni kwenye akaunti yake. Sehemu ya kulipa deni kwa risiti, mfumo unaondoa deni likiwa halisi. Mawaidha baada ya saa 6, kila saa 3, hadi saa 24, kisha kufungiwa kiotomatiki asipolipa. Kufunguliwa Kituoni kwa Code Matricule." },
    ],
  },
  en: {
    title: 'TERMS & CONDITIONS OF USE — NAYOPRO',
    subtitle: "L'EXPERTISE SANS FRONTIÈRES",
    updated: 'Last updated: November 2026 — Kinshasa, Democratic Republic of Congo',
    intro: 'Please read all 19 articles carefully before signing up, publishing, ordering, or requesting a quote.',
    closing: 'BY CHECKING "I ACCEPT", YOU CONFIRM THAT YOU HAVE READ, UNDERSTOOD AND ACCEPTED ALL THESE TERMS.',
    articles: [
      { num: 1, title: 'ARTICLE 1 - WHAT IS NAYOPRO?', body: 'NAYOPRO connects: 1. Clients seeking a service. 2. Experts performing work (Plumber, Electrician, Mechanic, Hairdresser, etc.). 3. Sellers and Suppliers offering products. 4. Job Applicants (CV). NAYOPRO acts as a trusted intermediary that verifies, logs and protects users.' },
      { num: 2, title: 'ARTICLE 2 - REGISTRATION', body: "Registration with Phone OR Email, Email optional if phone provided. 1 unified account, everyone starts as CLIENT. Later, user can choose Seller, Supplier, Expert, Company, but only after document verification. Unique Matricule NAYO-CL, NAYO-EX, NAYO-VD, NAYO-FO, NAYO-CV, NAYO-EN + 4-digit Secret Code. Registration in a bottom slide-up drawer with 'I have read and approve NAYO PRO Terms' checkbox. Without checking, registration is impossible." },
      { num: 3, title: 'ARTICLE 3 - CLIENT PROTECTION', body: "If Client pays THROUGH NAYO PRO, they are protected. If Client pays OUTSIDE, it is their risk, NAYO PRO cannot intervene. Pay through NAYO PRO = You are protected. Pay outside = It's your risk." },
      { num: 4, title: 'ARTICLE 4 - THE EXPERT', body: "Expert must provide ID + Address + Phone + Residence + Trade + Photo. Upon 1 complaint, 'Report to Center' message sent, 72h / 1 week deadline, automatic block if missed, unblocking at Center with Member ID. After 3 verified complaints, permanent ban." },
      { num: 5, title: 'ARTICLE 5 - SELLER, SUPPLIER, COMPANY', body: "Seller, Supplier, Company must provide ID + Address + Phone + Residence + Corporate documents for Company with RCCM / Articles of Incorporation / Logo / Premises photo. Without documents, no activation. Same complaint rules as Expert." },
      { num: 6, title: 'ARTICLE 6 - JOB APPLICANT / CV', body: 'Applicants must submit genuine CVs and diplomas. Employers may only use applicant contact info for legitimate recruitment purposes.' },
      { num: 7, title: 'ARTICLE 7 - QUOTES, INVOICES & PAYMENTS', body: "Quote NAYO-DEV-001, Invoice NAYO-FAC-001. Payment by M-Pesa, Airtel Money, Orange Money, Card, auto-verification via webhook, auto-activation. Subscriptions 1 Day, 1 Week, 1 Month, 3 Months, 1 Year, auto-renewal, D-3 notification, if expired PAUSE. Commission Market / Experts / Companies: 20% on each invoice paid THROUGH NAYO PRO. Commission Ciel Ouvert: 0%, only Tables." },
      { num: 8, title: 'ARTICLE 8 - ADVERTISING BILLBOARD', body: 'Ads require verified status and Founder approval, showing genuine services, photos, or 5–15s videos. Stolen photos, misleading pricing, insults or inappropriate content will be removed immediately.' },
      { num: 9, title: 'ARTICLE 9 - ESPACE NAYO', body: 'Used for requesting services, selling goods, or showcasing completed jobs. Hate speech, scams, fake news or spam are forbidden; 3 user reports automatically pause the post pending Admin review.' },
      { num: 10, title: 'ARTICLE 10 - SOS & SAFETY', body: 'SOS is strictly for real emergencies (danger, assault, theft, threats). False SOS alerts trigger permanent bans. GPS location, timestamps, messages and quote records may be shared with Police / Justice upon official request.' },
      { num: 11, title: 'ARTICLE 11 - GENERAL PROHIBITIONS', body: 'Strictly forbidden: insults, threats, harassment, theft, fraud, impersonation, publishing another member’s phone number publicly, fake accounts, or unauthorized access attempts to restricted Administration controls.' },
      { num: 12, title: 'ARTICLE 12 - SANCTIONS', body: 'NAYOPRO may issue warnings, pause accounts/ads, temporarily suspend or permanently ban phone numbers, delete content, or escalate full case files to Police / Justice.' },
      { num: 13, title: 'ARTICLE 13 - PERSONAL DATA PRIVACY', body: 'Your WhatsApp number is never displayed in plain text on the public site. Only the Founder sees full contact details inside server-verified Administration. NAYOPRO never sells personal data.' },
      { num: 14, title: 'ARTICLE 14 - NAYOPRO LIABILITY', body: 'NAYOPRO verifies members in good faith but is not liable for false statements by members or incidents occurring outside an agreed NAYOPRO Quote. NAYOPRO helps assemble full records when disputes arise.' },
      { num: 15, title: 'ARTICLE 15 - AMENDMENTS', body: 'NAYOPRO may update these Terms at any time on /conditions-nayopro. Continued use of the platform constitutes acceptance.' },
      { num: 16, title: 'ARTICLE 16 - GOVERNING LAW', body: 'These Terms are governed by the laws of the Democratic Republic of Congo, with jurisdiction in the courts of Kinshasa.' },
      { num: 17, title: 'ARTICLE 17 - CIEL OUVERT OPEN SKY MARKET', body: "Standalone Ciel Ouvert Open Sky Market, activated by Admin only, 0% commission, just Tables, disputes bind sellers and buyers directly." },
      { num: 18, title: 'ARTICLE 18 - NAYO PRO TV / STANDBY SCREENSAVER', body: "By clicking Mettre en Veille, you agree to view videos, ads, top experts and products. You can exit with X QUITTER LA VEILLE. Clicking a subscription price prompts Mobile Money checkout with the same verification." },
      { num: 19, title: 'ARTICLE 19 - WALLET + 20% DEBT', body: "Wallet = Vendor phone number activated by Admin, tied to identity and Member ID. Client takes activated number, pays, sends real screenshot with exact date, system verifies, rejects fake AI screenshot. 20% mandatory = Debt in their account. Dedicated space to pay debt with screenshot proof, system clears debt if authentic. Reminder after 6 hours, every 3 hours up to 24h, then automatic blocking if unpaid. Unblocking at Center with Member ID." },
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
  enabledLanguages: ['fr', 'ln', 'en'],
  syncAdminLanguageConfig: () => {},
  lightMode: false,
  setLightMode: () => {},
  darkMode: false,
  setDarkMode: () => {},
  weakConnection: false,
});

const LANG_COOKIE_NAME = 'nayopro_lang';
const USER_LANG_STORAGE_KEY = 'nayopro_user_lang_choice';
const VALID_LANGS: AppLanguage[] = ['fr', 'ln', 'sw', 'en'];
const SITE_LANG_CODES: SiteLanguage[] = ['fr', 'ln', 'en'];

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

export function tx(lang: AppLanguage, fr: string, ln: string, en: string, sw?: string): string {
  switch (lang) {
    case 'ln':
      return ln;
    case 'en':
      return en;
    case 'sw':
      return sw || en;
    default:
      return fr;
  }
}

export const LANGUAGE_LABELS: Record<AppLanguage, string> = {
  fr: 'Français',
  ln: 'Lingala',
  sw: 'Swahili',
  en: 'English',
};

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLanguage>(() => readCookieLang());
  const [defaultLanguage, setDefaultLanguage] = useState<SiteLanguage>('fr');
  const [enabledLanguages, setEnabledLanguages] = useState<SiteLanguage[]>(['fr', 'ln', 'en']);
  const [lightMode, setLightModeState] = useState<boolean>(() => detectWeakNetwork());
  const [darkMode, setDarkModeState] = useState<boolean>(false);
  const [weakConnection, setWeakConnection] = useState<boolean>(() => detectWeakNetwork());

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', darkMode);
    }
  }, [darkMode]);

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
      if (weak) {
        setLightModeState(true);
      }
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
        : (['fr', 'ln', 'en'] as SiteLanguage[]);
      const nextEnabled: SiteLanguage[] =
        cleaned.length === 0
          ? [nextDefault]
          : cleaned.includes(nextDefault)
            ? cleaned
            : [nextDefault, ...cleaned].slice(0, 3);

      setDefaultLanguage(nextDefault);
      setEnabledLanguages(nextEnabled);

      const explicitChoice = hasExplicitUserLangChoice();
      setLangState((current) => {
        if (!explicitChoice) {
          writeCookieLang(nextDefault);
          return nextDefault;
        }
        const effectiveSiteLang: SiteLanguage | null =
          current === 'fr' || current === 'ln' || current === 'en' ? current : null;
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
