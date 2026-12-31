import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Navigation,
  Send,
  Share2,
  Star,
  Video,
  X,
} from 'lucide-react';
import {
  DRC_PROVINCES,
  DRC_PROVINCE_CITIES,
  KINSHASA_LOCATIONS_INDEX,
  estimateKinshasaCourse,
} from '../data/kinshasaData.ts';
import { api, buildWhatsAppLink, isClientPreviewUser } from '../lib/api.ts';
import { MultiPrice } from '../lib/currency.tsx';
import { formatHeureCongo, saveDemandeOnline } from '../lib/firestoreSync.ts';
import { fieldErrorClass, FieldErrorText, focusAndShakeField } from '../lib/formValidation.ts';
import { compressImageFile } from '../lib/v5Assets.ts';
import { MAX_PHOTO_BYTES, MEDIA_UPLOAD_LIMIT_BANNER } from '../lib/mediaUpload.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';
import { detectMaliciousPayload, MAX_MESSAGE_LENGTH, sanitizeUserInput } from '../lib/security.ts';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import type { ExpertProfile, PaymentOperator, QuoteRequest, UserAccount } from '../types.ts';
import { ExpertAvatar } from './BrandVisuals.tsx';
import { PaymentMethodsPanel } from './PaymentMethodsPanel.tsx';

interface QuoteFlowModalProps {
  provider: ExpertProfile;
  currentUser: UserAccount | null;
  onClose: () => void;
  onSubmitted: (quote: QuoteRequest, dispatchedCount: number) => void;
  onRequireAuth: () => void;
}

export const QuoteFlowModal: React.FC<QuoteFlowModalProps> = ({
  provider,
  currentUser,
  onClose,
  onSubmitted,
  onRequireAuth,
}) => {
  const { lang } = useLanguage();
  const isSeller = provider.accountCategory === 'VENDEUR';
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedChecks, setSelectedChecks] = useState<string[]>([]);
  const [tonnageLabel, setTonnageLabel] = useState('');
  const [details, setDetails] = useState('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [videoDataUrl, setVideoDataUrl] = useState('');
  const [province, setProvince] = useState(
    currentUser?.currentProvince || currentUser?.province || provider.province || 'Kinshasa'
  );
  const [commune, setCommune] = useState(
    currentUser?.currentCommune || currentUser?.commune || provider.commune || 'Gombe'
  );
  const [quartier, setQuartier] = useState(currentUser?.quartier || '');
  const [avenue, setAvenue] = useState(currentUser?.avenue || '');
  const [desiredDate, setDesiredDate] = useState(new Date().toISOString().slice(0, 10));
  const [urgency, setUrgency] = useState<QuoteRequest['urgency']>("Aujourd'hui");
  const [budgetCdf, setBudgetCdf] = useState('');
  const [dispatchToTopDispo, setDispatchToTopDispo] = useState(true);
  const [termsAccepted, setTermsAccepted] = useState(false);
  const [preferredPayment, setPreferredPayment] = useState<PaymentOperator>('M-Pesa');
  const [destinationText, setDestinationText] = useState('');
  const [showDestSuggestions, setShowDestSuggestions] = useState(false);
  const [gpsLat, setGpsLat] = useState<number | null>(currentUser?.gpsLat ?? null);
  const [gpsLng, setGpsLng] = useState<number | null>(currentUser?.gpsLng ?? null);
  const [gpsStatus, setGpsStatus] = useState<'detecting' | 'ok' | 'fallback'>('detecting');
  const [firestoreNotice, setFirestoreNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { isLocked, runLocked } = useActionLock();

  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          setGpsLat(pos.coords.latitude);
          setGpsLng(pos.coords.longitude);
          setGpsStatus('ok');
        },
        () => {
          setGpsStatus('fallback');
        },
        { enableHighAccuracy: true, timeout: 5000 }
      );
    } else {
      setGpsStatus('fallback');
    }
  }, []);

  const destinationSuggestions = useMemo(() => {
    const q = destinationText.trim().toLowerCase();
    if (!q) return KINSHASA_LOCATIONS_INDEX.slice(0, 6);
    return KINSHASA_LOCATIONS_INDEX.filter(
      (loc) =>
        loc.label.toLowerCase().includes(q) ||
        loc.commune.toLowerCase().includes(q) ||
        loc.quartier.toLowerCase().includes(q)
    ).slice(0, 8);
  }, [destinationText]);

  const courseEstimate = useMemo(
    () => estimateKinshasaCourse(commune, destinationText),
    [commune, destinationText]
  );

  const shareTripText = useMemo(() => {
    const gpsLink =
      gpsLat != null && gpsLng != null
        ? `https://maps.google.com/?q=${gpsLat},${gpsLng}`
        : `Kinshasa (${commune})`;
    return tx(
      lang,
      `Trajet NAYOPRO en temps réel : Départ ${commune}${avenue ? ` (${avenue})` : ''}${destinationText ? ` -> Destination : ${destinationText}` : ''}. Expert : ${provider.name} (${provider.rating.toFixed(1)}★). Position GPS : ${gpsLink}`,
      `Nzela ya NAYOPRO sikoyo : Kobanda ${commune}${avenue ? ` (${avenue})` : ''}${destinationText ? ` -> Esika ya kokoma : ${destinationText}` : ''}. Moyebi : ${provider.name} (${provider.rating.toFixed(1)}★). Esika ya GPS : ${gpsLink}`,
      `NAYOPRO Live Trip: From ${commune}${avenue ? ` (${avenue})` : ''}${destinationText ? ` -> Destination: ${destinationText}` : ''}. Expert: ${provider.name} (${provider.rating.toFixed(1)}★). GPS location: ${gpsLink}`,
      `Safari ya NAYOPRO Moja kwa Moja: Kuanzia ${commune}${avenue ? ` (${avenue})` : ''}${destinationText ? ` -> Unakoenda: ${destinationText}` : ''}. Mtaalamu: ${provider.name} (${provider.rating.toFixed(1)}★). Mahali pa GPS: ${gpsLink}`
    );
  }, [gpsLat, gpsLng, commune, avenue, destinationText, provider.name, provider.rating, lang]);

  const checklistOptions = useMemo(() => {
    if (isSeller) {
      return [
        tx(lang, 'Sable du fleuve / Rivière', 'Zelo ya ebale', 'River sand', 'Mchanga wa mtoni'),
        tx(lang, 'Ciment gris 32.5 / 42.5', 'Sima ya pembe 32.5 / 42.5', 'Grey cement 32.5 / 42.5', 'Saruji ya kijivu 32.5 / 42.5'),
        tx(lang, 'Caillasse / Gravier', 'Mabanga ya construction / Gravier', 'Crushed stone / Gravel', 'Kokoto / Changarawe'),
        tx(lang, 'Fer à béton / Tôles', 'Ebende ya béton / Batole', 'Rebar / Roofing sheets', 'Nondo / Mabati'),
        tx(lang, 'Briques / Pavés', 'Babriki / Bapavé', 'Bricks / Pavers', 'Matofali / Vigae vya barabara'),
      ];
    }
    const byDept: Record<string, string[]> = {
      batiment: [
        tx(lang, 'Fuite d’eau / Tuyauterie', 'Mayi ezali kobima / Tuyaux', 'Water leak / Plumbing', 'Uvujaji wa maji / Mabomba'),
        tx(lang, 'Panne électrique / Tableau', 'Kura ekufi / Tablo ya kura', 'Electrical fault / Panel', 'Hitilafu ya umeme / Bodi'),
        tx(lang, 'Construction / Maçonnerie', 'Kotonga / Mosala ya sima', 'Construction / Masonry', 'Ujenzi / Uashi'),
        tx(lang, 'Peinture / Carrelage / Plafond', 'Langi / Bakaro / Plafond', 'Painting / Tiling / Ceiling', 'Rangi / Vigae / Dari'),
        tx(lang, 'Menuiserie / Porte / Fenêtre', 'Mosala ya mabaya / Ekuke / Lininisa', 'Carpentry / Door / Window', 'Useremala / Mlango / Dirisha'),
      ],
      appareils: [
        tx(lang, 'Clim / Split ne refroidit plus', 'Climatiseur ezali kopesa malili te', 'AC / Split not cooling', 'Kiyoyozi hakipoozi tena'),
        tx(lang, 'Congélateur / Frigo en panne', 'Frigo / Congélateur ekufi', 'Freezer / Fridge broken', 'Jokofu / Friza imeharibika'),
        tx(lang, 'Entretien & Gaz réfrigérant', 'Kobongisa & Gaz ya malili', 'Maintenance & Refrigerant gas', 'Matengenezo na Gesi ya baridi'),
        tx(lang, 'Électroménager en panne', 'Biloko ya kura ya ndako ekufi', 'Broken home appliance', 'Kifaa cha nyumbani kimeharibika'),
      ],
      energie: [
        tx(lang, 'Installation panneaux solaires', 'Kotia bapanneau solaire', 'Solar panel installation', 'Ufungaji wa paneli za jua'),
        tx(lang, 'Onduleur / Batteries', 'Onduleur / Babatterie', 'Inverter / Batteries', 'Inverter / Betri'),
        tx(lang, 'Groupe électrogène entretien', 'Kobongisa groupe électrogène', 'Generator maintenance', 'Matengenezo ya jenereta'),
      ],
      automobile: [
        tx(lang, 'Panne moteur / Diagnostic', 'Motere ekufi / Diagnostic', 'Engine fault / Diagnostics', 'Hitilafu ya injini / Uchunguzi'),
        tx(lang, 'Freinage / Suspension', 'Bafrein / Suspension', 'Brakes / Suspension', 'Breki / Kusimamishwa'),
        tx(lang, 'Entretien / Vidange', 'Kobongisa / Vidange', 'Service / Oil change', 'Huduma / Kubadilisha mafuta'),
        tx(lang, 'Électricité auto', 'Kura ya motuka', 'Auto electrical', 'Umeme wa gari'),
      ],
      transport: [
        tx(lang, 'Déménagement complet', 'Kokende ndako mosusu mobimba', 'Full home move', 'Kuhama nyumba kikamilifu'),
        tx(lang, 'Livraison matériaux / colis', 'Komema biloko ya kotonga / paketi', 'Materials / parcel delivery', 'Usafirishaji wa vifaa / vifurushi'),
        tx(lang, 'Location véhicule avec chauffeur', 'Kofutela motuka na sofele', 'Vehicle rental with driver', 'Kukodisha gari na dereva'),
      ],
    };
    return (
      byDept[provider.departmentId] || [
        provider.profession,
        tx(lang, 'Installation neuve', 'Kotia ya sika', 'New installation', 'Ufungaji mpya'),
        tx(lang, 'Réparation / Dépannage', 'Kobongisa / Dépannage', 'Repair / Troubleshooting', 'Matengenezo / Utatuzi wa hitilafu'),
        tx(lang, 'Entretien / Inspection', 'Kobatela / Kotala', 'Maintenance / Inspection', 'Matengenezo / Ukaguzi'),
      ]
    );
  }, [isSeller, provider.departmentId, provider.profession, lang]);

  const cities = useMemo(
    () => DRC_PROVINCE_CITIES[province] || [tx(lang, 'Centre-Ville', 'Kati ya Engumba', 'City Center', 'Katikati ya Mji')],
    [province, lang]
  );

  const toggleCheck = (item: string) => {
    setSelectedChecks((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const isDocumentProfession =
    provider.departmentId === 'dept-19' ||
    provider.departmentId === 'dept-04' ||
    /(immobilier|parcelle|terrain|juridique|avocat|notaire|comptab|audit|fiscal)/i.test(provider.profession || '');

  const handlePhotoFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, 4 - photos.length);
    for (const f of files) {
      const limitBytes = f.type.startsWith('image/') ? MAX_PHOTO_BYTES : 4_000_000;
      if (f.size > limitBytes) {
        setError(
          f.type.startsWith('image/')
            ? tx(
                lang,
                `Photo trop lourde (${MEDIA_UPLOAD_LIMIT_BANNER}).`,
                `Fɔtɔ eleki kilo (${MEDIA_UPLOAD_LIMIT_BANNER}).`,
                `Photo too large (${MEDIA_UPLOAD_LIMIT_BANNER}).`,
                `Picha ni kubwa sana.`
              )
            : tx(
                lang,
                'Ce document PDF dépasse la limite du formulaire.',
                'Mokanda oyo eleki ndelo ya formulaire.',
                'This document exceeds the form limit.',
                'Faili hii imezidi kikomo.'
              )
        );
        continue;
      }
      try {
        if (f.type.startsWith('image/')) {
          const compressed = await compressImageFile(f, 1024, 0.78);
          setPhotos((prev) => [...prev, compressed].slice(0, 4));
        } else {
          const reader = new FileReader();
          const dataUrl = await new Promise<string>((resolve, reject) => {
            reader.onload = () => (typeof reader.result === 'string' ? resolve(reader.result) : reject());
            reader.onerror = reject;
            reader.readAsDataURL(f);
          });
          setPhotos((prev) => [...prev, dataUrl].slice(0, 4));
        }
      } catch {
        setError(
          tx(lang, 'Impossible de traiter ce fichier.', 'Ekoki kosala na fishi oyo te.', 'Unable to process this file.', 'Haiwezekani kuchakata faili hii.')
        );
      }
    }
  };

  const handleVideoFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 3_800_000) {
      setError(
        tx(
          lang,
          'Vidéo directe trop volumineuse pour ce devis rapide.',
          'Video eleki kilo mpo na devis oyo.',
          'Inline video too large for this quick quote.',
          'Video ni kubwa mno kwa ombi hili la haraka.'
        )
      );
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setVideoDataUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const canAdvance = () => {
    setError('');
    setFieldErrors({});
    if (step === 1) {
      if (selectedChecks.length === 0 && details.trim().length < 4) {
        const msg = tx(
          lang,
          'Cochez au moins un élément ou écrivez une ligne de description.',
          'Tia elembo na eloko moko to koma molongo moko ya bolimboli.',
          'Check at least one item or write one line of description.',
          'Chagua angalau kipengele kimoja au andika mstari mmoja wa maelezo.'
        );
        setError(msg);
        setFieldErrors({ 'quote-step1-details': msg });
        focusAndShakeField('quote-step1-details');
        return false;
      }
    }
    if (step === 2 && !isSeller && photos.length === 0) {
      const msg = tx(
        lang,
        'Ajoutez au moins 1 photo du problème (obligatoire pour un devis précis).',
        'Bakisa ata foto 1 ya likambo (esengeli mpo na ntalo ya solo).',
        'Add at least 1 photo of the issue (required for an accurate quote).',
        'Ongeza angalau picha 1 ya tatizo (inahitajika kwa makadirio sahihi).'
      );
      setError(msg);
      setFieldErrors({ 'quote-step2-photos': msg });
      focusAndShakeField('quote-step2-photos');
      return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    if (!currentUser) {
      onRequireAuth();
      return;
    }
    if (!termsAccepted) {
      const msg = tx(
        lang,
        'Veuillez cocher obligatoirement la case « J’accepte les Conditions NAYOPRO » avant d’envoyer.',
        'Tia elembo na « Nandimi Mibeko ya NAYOPRO » liboso ya kotinda.',
        'You must check "I accept the NAYOPRO Terms" before sending.',
        'Lazima uchague "Ninakubali Masharti ya NAYOPRO" kabla ya kutuma.'
      );
      setError(msg);
      setFieldErrors({ 'quote-terms': msg });
      focusAndShakeField('quote-terms');
      return;
    }
    const threat = detectMaliciousPayload(`${details} ${destinationText}`);
    if (threat.malicious) {
      setError('Contenu suspect bloqué pour raisons de sécurité.');
      return;
    }
    setFieldErrors({});
    await runLocked('quote-submit', async () => {
      setSubmitting(true);
      setError('');
      setFirestoreNotice(null);
    try {
      const combinedDetails = sanitizeUserInput(
        [
          selectedChecks.length > 0 ? `${tx(lang, 'Besoins :', 'Bosenga :', 'Needs:', 'Mahitaji:')} ${selectedChecks.join(', ')}` : '',
          isSeller && tonnageLabel ? `${tx(lang, 'Quantité / Tonnage :', 'Motango / Kilo :', 'Quantity / Tonnage:', 'Kiasi / Uzito:')} ${tonnageLabel}` : '',
          destinationText.trim() ? `${tx(lang, 'Destination :', 'Esika ya kokoma :', 'Destination:', 'Unakoenda:')} ${sanitizeUserInput(destinationText, 160)}` : '',
          sanitizeUserInput(details, MAX_MESSAGE_LENGTH),
        ]
          .filter(Boolean)
          .join(' · '),
        MAX_MESSAGE_LENGTH
      );

      const isClientPreview = isClientPreviewUser(currentUser);
      if (!isClientPreview) {
        const demandeId = `dem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        await saveDemandeOnline({
          id: demandeId,
          requestType: destinationText.trim() ? 'COURSE' : isSeller ? 'MATERIAUX' : 'DEVIS',
          clientName: currentUser.name,
          clientPhone: currentUser.phone,
          providerId: provider.id,
          providerName: provider.name,
          serviceLabel: selectedChecks[0] || provider.profession,
          commune,
          destinationText: destinationText.trim() || undefined,
          estimatedPriceCdf: courseEstimate.estimatedPriceCdf,
          etaMinutes: courseEstimate.etaMinutes,
          gpsLat: gpsLat ?? undefined,
          gpsLng: gpsLng ?? undefined,
          details: combinedDetails || provider.profession,
        });
      }

      const res = await api.createQuote({
        providerId: provider.id,
        service: selectedChecks[0] || provider.profession,
        problemCategory: provider.profession,
        problemChecklist: selectedChecks,
        urgency,
        province,
        commune,
        quartier,
        avenue,
        address: `${commune}${quartier ? `, Q/${quartier}` : ''}`,
        destinationText: destinationText.trim() || undefined,
        estimatedPriceCdf: courseEstimate.estimatedPriceCdf,
        etaMinutes: courseEstimate.etaMinutes,
        gpsLat: gpsLat ?? undefined,
        gpsLng: gpsLng ?? undefined,
        details: combinedDetails || provider.profession,
        photosDataUrls: photos,
        videoDataUrl: videoDataUrl || undefined,
        desiredDate,
        budgetCdf: budgetCdf.trim() || `${courseEstimate.estimatedPriceCdf.toLocaleString('fr-FR')} CDF`,
        dispatchToTopDispo,
      });
      setFirestoreNotice(
        isClientPreview
          ? `DEVIS TEST SIMULÉ (${res.quote.quoteNumber}) — aucun devis réel ni notification envoyée.`
          : `${tx(lang, 'Enregistré en ligne', 'Ekomami na internet', 'Saved online', 'Imehifadhiwa mtandaoni')} - ${formatHeureCongo()}`
      );
      onSubmitted(
        {
          ...res.quote,
          destinationText: destinationText.trim() || undefined,
          estimatedPriceCdf: courseEstimate.estimatedPriceCdf,
          etaMinutes: courseEstimate.etaMinutes,
          gpsLat: gpsLat ?? undefined,
          gpsLng: gpsLng ?? undefined,
        },
        res.dispatchedQuotes?.length || 1
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? `${tx(lang, 'Erreur d’envoi :', 'Libunga ya kotinda :', 'Sending error:', 'Hitilafu ya kutuma:')} ${err.message}`
          : tx(lang, 'Erreur lors de l’envoi.', 'Libunga ntango ya kotinda.', 'Error while sending.', 'Hitilafu wakati wa kutuma.')
      );
      } finally {
        setSubmitting(false);
      }
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
      <div className="w-full max-w-xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto sm:my-6">
        {/* Header */}
        <div className="bg-[#071A3E] text-white px-5 py-4 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-[#00C2A8]">
              {tx(lang, 'Devis Rapide 4 Étapes', 'Ntalo Mbangu Etape 4', 'Quick 4-Step Quote', 'Makadirio ya Haraka Hatua 4')} · {provider.name}
            </div>
            <h2 className="text-lg font-extrabold">
              {isSeller
                ? tx(lang, 'Demander un Devis Matériaux', 'Senga Ntalo ya Biloko', 'Request Materials Quote', 'Omba Makadirio ya Vifaa')
                : tx(lang, 'Demander un Devis Gratuit', 'Senga Ntalo Ofele', 'Request a Free Quote', 'Omba Makadirio ya Bure')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
            className="p-2 rounded-xl hover:bg-white/10"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Stepper */}
        <div className="grid grid-cols-4 gap-1 bg-slate-100 p-2 text-[11px] font-bold">
          {(
            [
              [1, tx(lang, '1. Besoin', '1. Bosenga', '1. Need', '1. Hitaji')],
              [2, tx(lang, '2. Photos', '2. Bafoto', '2. Photos', '2. Picha')],
              [3, tx(lang, '3. Lieu & Date', '3. Esika & Mokolo', '3. Place & Date', '3. Mahali & Tarehe')],
              [4, tx(lang, '4. Envoi', '4. Kotinda', '4. Send', '4. Tuma')],
            ] as const
          ).map(([num, label]) => (
            <div
              key={num}
              className={`text-center py-1.5 rounded-xl transition ${
                step === num
                  ? 'bg-[#071A3E] text-white'
                  : step > num
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'text-slate-500'
              }`}
            >
              {label}
            </div>
          ))}
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div className="bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold px-3.5 py-2.5 rounded-xl">
              {error}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-3">
              <div className="text-sm font-extrabold text-slate-900">
                {isSeller
                  ? tx(lang, 'Choisissez les matériaux souhaités :', 'Pona biloko olingi :', 'Choose desired materials:', 'Chagua vifaa unavyohitaji:')
                  : tx(
                      lang,
                      'Cochez votre problème (pas besoin d’écrire un long texte) :',
                      'Tia elembo na likambo na yo (esengeli te kokoma mingi) :',
                      'Check your issue (no need to write a long message):',
                      'Chagua tatizo lako (hakuna haja ya kuandika maelezo marefu):'
                    )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {checklistOptions.map((opt) => {
                  const active = selectedChecks.includes(opt);
                  return (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => toggleCheck(opt)}
                      className={`text-left px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center gap-2 transition ${
                        active
                          ? 'bg-emerald-50 border-[#00C2A8] text-[#071A3E]'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <CheckCircle2
                        className={`w-4 h-4 shrink-0 ${active ? 'text-[#00C2A8]' : 'text-slate-300'}`}
                      />
                      <span>{opt}</span>
                    </button>
                  );
                })}
              </div>
              {isSeller && (
                <input
                  type="text"
                  value={tonnageLabel}
                  onChange={(e) => setTonnageLabel(e.target.value)}
                  placeholder={tx(
                    lang,
                    'Tonnage ou quantité exacte (ex: 10 Tonnes / 150 sacs)',
                    'Kilo to motango ya solo (ndakisa: 10 Tonnes / 150 basaki)',
                    'Exact tonnage or quantity (e.g. 10 Tons / 150 bags)',
                    'Uzito au kiasi kamili (mfano: Tani 10 / mifuko 150)'
                  )}
                  className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              )}
              <div>
                <input
                  id="quote-step1-details"
                  type="text"
                  value={details}
                  onChange={(e) => {
                    setDetails(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, 'quote-step1-details': '' }));
                  }}
                  placeholder={tx(
                    lang,
                    '1 ligne de précision (optionnel)...',
                    'Molongo 1 ya bolimboli (soki olingi)...',
                    '1 line of detail (optional)...',
                    'Mstari 1 wa maelezo (hiari)...'
                  )}
                  className={fieldErrorClass(
                    Boolean(fieldErrors['quote-step1-details']),
                    'w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm'
                  )}
                />
                <FieldErrorText message={fieldErrors['quote-step1-details']} />
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div className="text-sm font-extrabold text-slate-900">
                {isDocumentProfession
                  ? tx(
                      lang,
                      'JOINDRE DOCUMENTS (Contrat, Titre parcelle, Relevé) — max 4 :',
                      'BAKISA MIKANDA (Boyokani, Mokanda ya lopango, Botali) — max 4 :',
                      'ATTACH DOCUMENTS (Contract, Land Title, Statement) — max 4:',
                      'AMBATISHA NYARAKA (Mkataba, Hati ya kiwanja, Taarifa) — kiwango 4:'
                    )
                  : isSeller
                    ? tx(
                        lang,
                        'Photos du chantier / accès livraison (optionnel, max 4) :',
                        'Bafoto ya esika ya mosala / nzela ya komema biloko (soki olingi, max 4) :',
                        'Site / delivery access photos (optional, max 4):',
                        'Picha za eneo la kazi / njia ya uwasilishaji (hiari, kiwango 4):'
                      )
                    : tx(
                        lang,
                        'Ajoutez 1 à 4 photos du problème (obligatoire pour un devis juste) :',
                        'Bakisa bafoto 1 tii 4 ya likambo (esengeli mpo na ntalo ya solo) :',
                        'Add 1 to 4 photos of the issue (required for a fair quote):',
                        'Ongeza picha 1 hadi 4 za tatizo (lazima kwa makadirio sahihi):'
                      )}
              </div>
              <div>
                <label
                  id="quote-step2-photos"
                  className={fieldErrorClass(
                    Boolean(fieldErrors['quote-step2-photos']),
                    'flex flex-col items-center justify-center gap-2 border-2 border-dashed border-[#00C2A8] bg-emerald-50/40 rounded-2xl p-6 cursor-pointer hover:bg-emerald-50'
                  )}
                >
                  <Camera className="w-7 h-7 text-[#00C2A8]" />
                  <span className="text-xs font-extrabold text-[#071A3E] text-center">
                    {isDocumentProfession
                      ? `${tx(
                          lang,
                          'JOINDRE DOCUMENTS (Contrat, Titre parcelle, Relevé)',
                          'BAKISA MIKANDA (Boyokani, Mokanda ya lopango, Botali)',
                          'ATTACH DOCUMENTS (Contract, Land Title, Statement)',
                          'AMBATISHA NYARAKA (Mkataba, Hati ya kiwanja, Taarifa)'
                        )} (${photos.length}/4)`
                      : `${tx(
                          lang,
                          'AJOUTER PHOTOS DU PROBLÈME',
                          'BAKISA BAFOTO YA LIKAMBO',
                          'ADD PHOTOS OF THE ISSUE',
                          'ONGEZA PICHA ZA TATIZO'
                        )} (${photos.length}/4)`}
                  </span>
                  <input
                    type="file"
                    accept={isDocumentProfession ? 'image/*,.pdf' : 'image/*'}
                    multiple
                    onChange={(ev) => {
                      setFieldErrors((prev) => ({ ...prev, 'quote-step2-photos': '' }));
                      void handlePhotoFiles(ev);
                    }}
                    className="hidden"
                  />
                </label>
                <FieldErrorText message={fieldErrors['quote-step2-photos']} />
              </div>

              {photos.length > 0 && (
                <div className="grid grid-cols-4 gap-2">
                  {photos.map((src, i) => (
                    <div key={i} className="relative">
                      <img
                        src={src}
                        alt={`${tx(lang, 'Aperçu', 'Etaleli', 'Preview', 'Hakiki')} ${i + 1}`}
                        className="w-full h-20 object-cover rounded-xl border border-slate-200"
                      />
                      <button
                        type="button"
                        onClick={() => setPhotos((prev) => prev.filter((_, idx) => idx !== i))}
                        className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <label className="flex items-center justify-between rounded-xl border border-slate-200 px-3.5 py-2.5 text-xs font-bold text-slate-700 cursor-pointer hover:bg-slate-50">
                <span className="inline-flex items-center gap-2">
                  <Video className="w-4 h-4 text-[#071A3E]" />
                  {videoDataUrl
                    ? tx(lang, 'Vidéo courte (10s) ajoutée', 'Video mokuse (10s) ebakisami', 'Short video (10s) added', 'Video fupi (10s) imeongezwa')
                    : tx(lang, 'Vidéo courte 10 sec (optionnel)', 'Video mokuse 10s (soki olingi)', 'Short 10s video (optional)', 'Video fupi ya sekunde 10 (hiari)')}
                </span>
                <span className="text-[#00C2A8]">{tx(lang, 'Choisir', 'Pona', 'Choose', 'Chagua')}</span>
                <input type="file" accept="video/*" onChange={handleVideoFile} className="hidden" />
              </label>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-extrabold text-slate-900 flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#00C2A8]" />
                  {tx(
                    lang,
                    'Départ GPS automatique & Destination',
                    'Esika ya GPS na yo moko & Esika ya kokoma',
                    'Automatic GPS Start & Destination',
                    'Kuanzia GPS Kiotomatiki & Unakoenda'
                  )}
                </div>
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 inline-flex items-center gap-1">
                  <Navigation className="w-3 h-3" />
                  {gpsStatus === 'ok' && gpsLat != null
                    ? `GPS : ${gpsLat.toFixed(4)}, ${gpsLng?.toFixed(4)}`
                    : `Kinshasa (${commune})`}
                </span>
              </div>

              {/* CHAMP ON VA OÙ ? AUTOCOMPLETE KINSHASA */}
              <div className="relative">
                <label className="block text-xs font-extrabold text-[#071A3E] mb-1">
                  {tx(
                    lang,
                    'ON VA OÙ ? (Avenue, Quartier ou Commune à Kinshasa)',
                    'TOKO KENDE WAPI ? (Balabala, Kartie to Komini na Kinshasa)',
                    'WHERE TO? (Avenue, Neighborhood or Commune in Kinshasa)',
                    'TUNAENDA WAPI? (Mtaa, Kata au Manispaa mjini Kinshasa)'
                  )}
                </label>
                <input
                  type="text"
                  value={destinationText}
                  onFocus={() => setShowDestSuggestions(true)}
                  onChange={(e) => {
                    setDestinationText(e.target.value);
                    setShowDestSuggestions(true);
                  }}
                  placeholder={tx(
                    lang,
                    'Tapez ex: Kasa, Gombe, Avenue Kasaï, Bandal...',
                    'Koma ndakisa: Kasa, Gombe, Avenue Kasaï, Bandal...',
                    'Type e.g.: Kasa, Gombe, Kasaï Ave, Bandal...',
                    'Andika mfano: Kasa, Gombe, Mtaa wa Kasaï, Bandal...'
                  )}
                  className="w-full rounded-xl border-2 border-[#00C2A8] bg-white px-3.5 py-2.5 text-sm font-semibold focus:outline-none"
                />
                {showDestSuggestions && destinationSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full mt-1 z-20 bg-white border border-slate-200 rounded-2xl shadow-xl max-h-48 overflow-y-auto divide-y divide-slate-100">
                    {destinationSuggestions.map((loc) => (
                      <button
                        key={loc.label}
                        type="button"
                        onClick={() => {
                          setDestinationText(loc.label);
                          setQuartier(loc.quartier);
                          setShowDestSuggestions(false);
                        }}
                        className="w-full text-left px-3.5 py-2 text-xs hover:bg-emerald-50 flex items-center justify-between gap-2"
                      >
                        <span className="font-bold text-[#071A3E]">{loc.label}</span>
                        <span className="text-[11px] text-slate-500">{loc.commune}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <select
                  value={province}
                  onChange={(e) => {
                    const p = e.target.value;
                    setProvince(p);
                    setCommune((DRC_PROVINCE_CITIES[p] || ['Centre-Ville'])[0]);
                  }}
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white"
                >
                  {DRC_PROVINCES.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <select
                  value={commune}
                  onChange={(e) => setCommune(e.target.value)}
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm bg-white"
                >
                  {cities.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={quartier}
                  onChange={(e) => setQuartier(e.target.value)}
                  placeholder={tx(lang, 'Quartier', 'Kartie', 'Neighborhood', 'Mtaa')}
                  className="rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                />
                <input
                  type="text"
                  value={avenue}
                  onChange={(e) => setAvenue(e.target.value)}
                  placeholder={tx(
                    lang,
                    'Avenue / Repère (privé)',
                    'Balabala / Elembo (ya sekele)',
                    'Avenue / Landmark (private)',
                    'Barabara / Alama (faragha)'
                  )}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    {tx(lang, 'Date souhaitée', 'Mokolo olingi', 'Preferred date', 'Tarehe inayotarajiwa')}
                  </label>
                  <input
                    type="date"
                    value={desiredDate}
                    onChange={(e) => setDesiredDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-500 mb-1">
                    {tx(
                      lang,
                      'Budget estimatif (optionnel)',
                      'Mbongo okanisi (soki olingi)',
                      'Estimated budget (optional)',
                      'Bajeti inayokadiriwa (hiari)'
                    )}
                  </label>
                  <input
                    type="text"
                    value={budgetCdf}
                    onChange={(e) => setBudgetCdf(e.target.value)}
                    placeholder={tx(lang, 'Ex: 80.000 CDF', 'Ndakisa: 80.000 CDF', 'E.g.: 80,000 CDF', 'Mfano: 80,000 CDF')}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <div className="text-[11px] font-bold text-slate-500 mb-1.5 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" />{' '}
                  {tx(lang, "Niveau d'urgence", 'Ndenga ya mbangu', 'Urgency level', 'Kiwango cha dharura')}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['Normale', tx(lang, 'Normale', 'Pola', 'Normal', 'Kawaida')],
                      ["Aujourd'hui", tx(lang, "Aujourd'hui", 'Lelo', 'Today', 'Leo')],
                      ['Urgente', tx(lang, 'Urgente', 'Mbangu', 'Urgent', 'Dharura')],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setUrgency(val)}
                      className={`py-2 rounded-xl text-xs font-extrabold border ${
                        urgency === val
                          ? 'bg-[#071A3E] text-white border-[#071A3E]'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 4 && (
            <div className="space-y-3">
              {firestoreNotice && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-extrabold">
                  {firestoreNotice}
                </div>
              )}

              {/* APERÇU PRÉ-CONFIRMATION : PRIX + DURÉE + PRESTATAIRE PROCHE */}
              <div className="bg-[#071A3E] text-white rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <ExpertAvatar
                      name={provider.name}
                      avatarKey={provider.avatarKey}
                      avatarDataUrl={provider.avatarDataUrl}
                      size="sm"
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold truncate">{provider.name}</p>
                      <p className="text-xs text-slate-300 flex items-center gap-1">
                        {Number(provider.reviewCount || 0) > 0 && Number(provider.rating || 0) > 0 ? (
                          <>
                            <Star className="w-3.5 h-3.5 fill-[#FFC107] text-[#FFC107]" />
                            {Number(provider.rating).toFixed(1)} ★ · {provider.profession}
                          </>
                        ) : (
                          provider.profession
                        )}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-xs text-[#00C2A8] font-extrabold">
                      {tx(lang, 'Arrivée', 'Kokoma', 'Arrival', 'Kuwasili')} ~{courseEstimate.etaMinutes} min
                    </div>
                    <MultiPrice amountCdf={courseEstimate.estimatedPriceCdf} size="sm" />
                  </div>
                </div>

                <a
                  href={buildWhatsAppLink(shareTripText, '')}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold hover:bg-[#00d4b7]"
                >
                  <Share2 className="w-4 h-4" />
                  {tx(
                    lang,
                    'Partager mon trajet en temps réel avec un proche',
                    'Kabola nzela na ngai sikoyo na ndeko moko',
                    'Share my live trip with a relative',
                    'Shiriki safari yangu ya moja kwa moja na ndugu'
                  )}
                </a>
              </div>

              <div className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 space-y-2 text-xs text-slate-800 dark:text-slate-200">
                <div className="font-extrabold text-[#071A3E] dark:text-white text-sm">
                  {tx(lang, 'Récapitulatif de votre demande', 'Bosukisi ya senga na yo', 'Summary of your request', 'Muhtasari wa ombi lako')}
                </div>
                <div>
                  <span className="font-bold">{tx(lang, 'Besoins :', 'Bosenga :', 'Needs:', 'Mahitaji:')}</span>{' '}
                  {selectedChecks.length > 0 ? selectedChecks.join(', ') : provider.profession}
                </div>
                {destinationText.trim() && (
                  <div>
                    <span className="font-bold">{tx(lang, 'Destination :', 'Esika ya kokoma :', 'Destination:', 'Unakoenda:')}</span>{' '}
                    {destinationText}
                  </div>
                )}
                {details && (
                  <div>
                    <span className="font-bold">{tx(lang, 'Précision :', 'Bolimboli :', 'Detail:', 'Maelezo:')}</span> {details}
                  </div>
                )}
                <div>
                  <span className="font-bold">{tx(lang, 'Lieu :', 'Esika :', 'Location:', 'Mahali:')}</span> {province} · {commune}
                  {quartier ? ` · Q/${quartier}` : ''} · {desiredDate} (
                  {urgency === 'Normale'
                    ? tx(lang, 'Normale', 'Pola', 'Normal', 'Kawaida')
                    : urgency === "Aujourd'hui"
                      ? tx(lang, "Aujourd'hui", 'Lelo', 'Today', 'Leo')
                      : tx(lang, 'Urgente', 'Mbangu', 'Urgent', 'Dharura')}
                  )
                </div>
                <div>
                  <span className="font-bold">{tx(lang, 'Médias :', 'Bafoto/Video :', 'Media:', 'Picha/Video:')}</span> {photos.length}{' '}
                  {tx(lang, 'photo(s)', 'foto', 'photo(s)', 'picha')}
                  {videoDataUrl ? ` + 1 ${tx(lang, 'vidéo', 'video', 'video', 'video')}` : ''}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-3">
                <PaymentMethodsPanel
                  selected={preferredPayment}
                  onSelect={setPreferredPayment}
                  includeCash
                  cashLabel={tx(lang, 'Cash après travaux', 'Mbongo na maboko sima ya mosala', 'Cash after work', 'Pesa taslimu baada ya kazi')}
                  compact
                />
              </div>

              <label className="flex items-start gap-2.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-2xl p-3.5 cursor-pointer text-xs">
                <input
                  type="checkbox"
                  checked={dispatchToTopDispo}
                  onChange={(e) => setDispatchToTopDispo(e.target.checked)}
                  className="mt-0.5 rounded text-emerald-600"
                />
                <span className="text-emerald-950 dark:text-emerald-200 font-semibold">
                  {tx(
                    lang,
                    'Envoyer aussi aux 3 experts DISPO les plus proches pour recevoir plusieurs devis comparatifs plus vite.',
                    'Tinda mpe epai ya bayebi 3 oyo bazali DISPO pene pene mpo na kozwa bantalo mingi mbangu.',
                    'Also send to the 3 closest AVAILABLE experts to get multiple quotes faster.',
                    'Tuma pia kwa wataalamu 3 walio KARIBU NA WANAOPATIKANA ili kupata makadirio mengi haraka.'
                  )}
                </span>
              </label>

              <div>
                <label
                  id="quote-terms"
                  className={fieldErrorClass(
                    Boolean(fieldErrors['quote-terms']),
                    'flex items-start gap-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-3.5 cursor-pointer text-xs'
                  )}
                >
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => {
                      setTermsAccepted(e.target.checked);
                      setFieldErrors((prev) => ({ ...prev, 'quote-terms': '' }));
                    }}
                    className="mt-0.5 rounded accent-[#00C2A8]"
                  />
                  <span className="text-slate-800 dark:text-slate-200 font-semibold">
                    {tx(lang, "J'ai lu et j'accepte les", 'Natangi mpe nandimi', 'I have read and accept the', 'Nimesoma na ninakubali')}{' '}
                    <a
                      href="/conditions-nayopro"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline font-extrabold text-[#071A3E] dark:text-[#FFC107]"
                    >
                      {tx(lang, 'Conditions NAYOPRO', 'Mibeko ya NAYOPRO', 'NAYOPRO Terms', 'Masharti ya NAYOPRO')}
                    </a>{' '}
                    {tx(lang, '(obligatoire).', '(esengeli).', '(required).', '(lazima).')}
                  </span>
                </label>
                <FieldErrorText message={fieldErrors['quote-terms']} />
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="flex items-center justify-between pt-3 border-t border-slate-100">
            {step > 1 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s - 1) as 1 | 2 | 3 | 4)}
                className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 hover:bg-slate-100"
              >
                <ChevronLeft className="w-4 h-4" /> {tx(lang, 'Retour', 'Zonga', 'Back', 'Rudi')}
              </button>
            ) : (
              <span />
            )}

            {step < 4 ? (
              <button
                type="button"
                onClick={() => {
                  if (canAdvance()) setStep((s) => (s + 1) as 1 | 2 | 3 | 4);
                }}
                className="inline-flex items-center gap-1.5 bg-[#071A3E] text-white font-extrabold text-xs px-5 py-2.5 rounded-xl"
              >
                {tx(lang, 'Suivant', 'Landa', 'Next', 'Inayofuata')} <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={submitting || isLocked('quote-submit')}
                onClick={() => void handleSubmit()}
                className="inline-flex items-center gap-2 bg-[#00C2A8] hover:bg-[#00b098] disabled:opacity-60 text-[#071A3E] font-extrabold text-xs sm:text-sm px-5 py-3 rounded-xl shadow-md"
              >
                <BusyLabel
                  busy={submitting || isLocked('quote-submit')}
                  label={tx(lang, 'ENVOYER MA DEMANDE DE DEVIS', 'TINDA SENGA NA NGAI YA NTALO', 'SEND MY QUOTE REQUEST', 'TUMA OMBI LANGU LA MAKADIRIO')}
                  loadingText={tx(lang, 'Chargement...', 'Ezali kotinda...', 'Loading...', 'Inapakia...')}
                  icon={<Send className="w-4 h-4" />}
                />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
