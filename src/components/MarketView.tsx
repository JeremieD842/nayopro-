import React, { useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  ClipboardList,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Phone,
  Search,
  Send,
  ShoppingBag,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import { api, buildWhatsAppLink, getContactGoUrl } from '../lib/api.ts';
import { MultiPrice, useCurrency } from '../lib/currency.tsx';
import { fieldErrorClass, FieldErrorText, focusAndShakeField } from '../lib/formValidation.ts';
import { formatTranslation, tx, useLanguage } from '../lib/i18n.tsx';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import type { MachineryItem, MaterialItem, PaymentOperator, UserAccount } from '../types.ts';
import { MaterialVisual } from './BrandVisuals.tsx';
import { DrcLocationFields } from './DrcLocationFields.tsx';
import { PaymentMethodsPanel } from './PaymentMethodsPanel.tsx';

export type MarketTabFilter = 'Tout' | 'Matériaux' | 'Location Grue' | 'Boutique';

interface MarketViewProps {
  materials: MaterialItem[];
  machineryFleet?: MachineryItem[];
  currentUser?: UserAccount | null;
  initialQuery?: string;
  initialCatTab?: MarketTabFilter;
  initialReserveItem?: MaterialItem | null;
  onClearInitialReserve?: () => void;
  onOrderMaterial: (material: MaterialItem) => void;
  onContactSeller?: (material: MaterialItem) => void;
  onRequestSellerQuote?: (material: MaterialItem) => void;
  onBecomeSeller: () => void;
  onMachineryBooked?: () => void;
}

const MARKET_TAGS = ['Tout', 'Sable', 'Ciment', 'Caillasse', 'Bois', 'Tôles', 'Fer', 'Gravier', 'Briques', 'Peinture', 'Carrelage'];

export const MarketView: React.FC<MarketViewProps> = ({
  materials,
  machineryFleet = [],
  currentUser,
  initialQuery = '',
  initialCatTab = 'Tout',
  initialReserveItem = null,
  onClearInitialReserve,
  onOrderMaterial,
  onContactSeller,
  onRequestSellerQuote,
  onBecomeSeller,
  onMachineryBooked,
}) => {
  const { lang, t, tr, lightMode } = useLanguage();
  const [activeCatTab, setActiveCatTab] = useState<MarketTabFilter>(initialCatTab);
  const [keyword, setKeyword] = useState(initialQuery);
  const [marketMainTab, setMarketMainTab] = useState<'acheter' | 'vendre'>('acheter');

  React.useEffect(() => {
    setActiveCatTab(initialCatTab);
  }, [initialCatTab]);

  React.useEffect(() => {
    setKeyword(initialQuery);
  }, [initialQuery]);
  const [filterProvince, setFilterProvince] = useState('all');
  const [commune, setCommune] = useState('all');
  const [demandNeed, setDemandNeed] = useState('');
  const [demandPhone, setDemandPhone] = useState(currentUser?.phone || '');
  const [demandSent, setDemandSent] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const { formatTriple, formatPrimary } = useCurrency();

  // Panier / Réservation Produit
  const [reserveItem, setReserveItem] = useState<MaterialItem | null>(initialReserveItem);
  const [reserveQty, setReserveQty] = useState(1);
  const [reserveCommune, setReserveCommune] = useState(currentUser?.commune || 'Gombe');
  const [reservePhone, setReservePhone] = useState(currentUser?.phone || '');
  const [reserveOperator, setReserveOperator] = useState<PaymentOperator>('M-Pesa');
  const [reserveBusy, setReserveBusy] = useState(false);
  const [reserveSuccess, setReserveSuccess] = useState<string | null>(null);
  const [reserveError, setReserveError] = useState<string | null>(null);

  React.useEffect(() => {
    if (initialReserveItem) {
      setReserveItem(initialReserveItem);
      setReserveQty(1);
      setReserveSuccess(null);
      setReserveError(null);
    }
  }, [initialReserveItem]);

  // Location Engins BTP
  const [bookingMachine, setBookingMachine] = useState<MachineryItem | null>(null);
  const [rentStartDate, setRentStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rentEndDate, setRentEndDate] = useState(() => {
    const d = new Date(Date.now() + 2 * 86400000);
    return d.toISOString().slice(0, 10);
  });
  const [rentClientName, setRentClientName] = useState(currentUser?.name || '');
  const [rentClientPhone, setRentClientPhone] = useState(currentUser?.phone || '');
  const [rentCommune, setRentCommune] = useState(currentUser?.commune || 'Gombe');
  const [rentPaymentOperator, setRentPaymentOperator] = useState<PaymentOperator>('M-Pesa');
  const [rentNotes, setRentNotes] = useState('');
  const [rentBusy, setRentBusy] = useState(false);
  const [rentError, setRentError] = useState<string | null>(null);
  const [rentSuccess, setRentSuccess] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { isLocked, runLocked } = useActionLock();

  const resolveMarketBucket = (m: MaterialItem): Exclude<MarketTabFilter, 'Tout'> => {
    if (m.marketCategory) return m.marketCategory;
    if (m.isRental || /grue|location|engin/i.test(`${m.name} ${m.category}`)) return 'Location Grue';
    if (/perceuse|outil|boutique|peinture/i.test(`${m.name} ${m.category}`)) return 'Boutique';
    return 'Matériaux';
  };

  const filtered = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    const sampleMaterials: MaterialItem[] = [
      {
        id: 'samp-1',
        sellerId: 'sel-1',
        name: tr.market_samp_cement_name,
        category: tr.market_samp_cement_cat,
        unit: tr.market_samp_cement_unit,
        priceCdf: 28500,
        supplier: 'Quincaillerie Kinshasa',
        sellerPhone: BRAND_INFO.phoneRaw,
        commune: 'Limete',
        visualKey: 'ciment',
        description: tr.market_samp_cement_desc,
        inStock: true,
      },
      {
        id: 'samp-2',
        sellerId: 'sel-2',
        name: tr.market_samp_sand_name,
        category: tr.market_samp_sand_cat,
        unit: tr.market_samp_sand_unit,
        priceCdf: 125000,
        supplier: 'Congo Sable Pro',
        sellerPhone: BRAND_INFO.phoneRaw,
        commune: 'Ngaliema',
        visualKey: 'sable',
        description: tr.market_samp_sand_desc,
        inStock: true,
      },
      {
        id: 'samp-3',
        sellerId: 'sel-3',
        name: tr.market_samp_iron_name,
        category: tr.market_samp_iron_cat,
        unit: tr.market_samp_iron_unit,
        priceCdf: 18000,
        supplier: 'Kinshasa Fer & Acier',
        sellerPhone: BRAND_INFO.phoneRaw,
        commune: 'Gombe',
        visualKey: 'fer',
        description: tr.market_samp_iron_desc,
        inStock: true,
      },
      {
        id: 'samp-4',
        sellerId: 'sel-4',
        name: tr.market_samp_paint_name,
        category: tr.market_samp_paint_cat,
        unit: tr.market_samp_paint_unit,
        priceCdf: 65000,
        supplier: 'Deco Kin Peintures',
        sellerPhone: BRAND_INFO.phoneRaw,
        commune: 'Bandalungwa',
        visualKey: 'peinture',
        description: tr.market_samp_paint_desc,
        inStock: true,
      },
    ];
    const list = materials.length > 0 ? materials : sampleMaterials;
    return list.filter((m) => {
      if (activeCatTab !== 'Tout' && resolveMarketBucket(m) !== activeCatTab) return false;
      if (filterProvince !== 'all' && (m.province || 'Kinshasa') !== filterProvince) return false;
      if (commune !== 'all' && (m.stockCommune || m.commune) !== commune && m.commune !== commune) return false;
      if (q) {
        const hay = `${m.name} ${m.category} ${m.supplier} ${m.province || ''} ${m.commune} ${m.stockCommune || ''} ${m.stockQuantityLabel || ''} ${m.description}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [materials, activeCatTab, keyword, filterProvince, commune, tr]);

  const handleConfirmReserve = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reserveItem) return;
    setReserveError(null);
    const errs: Record<string, string> = {};
    if (!reserveQty || reserveQty < 1) {
      errs['reserve-qty'] = tx(lang, 'Quantité minimale : 1.', 'Motango ya nse : 1.', 'Minimum quantity: 1.', 'Kiasi cha chini: 1.');
    }
    if (!reserveCommune.trim()) {
      errs['reserve-commune'] = tx(lang, 'Indiquez la commune de livraison.', 'Koma commune ya komema.', 'Enter delivery commune.', 'Weka wilaya ya kupeleka.');
    }
    if (!reservePhone.trim()) {
      errs['reserve-phone'] = tx(lang, 'Indiquez votre numéro WhatsApp.', 'Koma nimero na yo ya WhatsApp.', 'Enter your WhatsApp number.', 'Weka nambari yako ya WhatsApp.');
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      const firstId = Object.keys(errs)[0];
      setReserveError(errs[firstId]);
      focusAndShakeField(firstId);
      return;
    }
    setFieldErrors((prev) => ({ ...prev, 'reserve-qty': '', 'reserve-commune': '', 'reserve-phone': '' }));
    await runLocked('market-reserve', async () => {
      setReserveBusy(true);
      try {
        await api.createMaterialOrder({
          materialId: reserveItem.id,
          quantity: reserveQty,
          province: filterProvince !== 'all' ? filterProvince : currentUser?.province || reserveItem.province || 'Kinshasa',
          commune: reserveCommune.trim() || reserveItem.commune,
        });
        onOrderMaterial(reserveItem);
        const unitCdf = reserveItem.isRental && reserveItem.pricePerDayCdf ? reserveItem.pricePerDayCdf : reserveItem.priceCdf;
        const totalCdf = unitCdf * reserveQty;
        setReserveSuccess(
          tx(
            lang,
            `Réservation confirmée : ${reserveQty} × ${reserveItem.name} (${formatPrimary(totalCdf)}) via ${reserveOperator}. Le vendeur ${reserveItem.supplier} vous contacte rapidement.`,
            `Kobomba endimami : ${reserveQty} × ${reserveItem.name} (${formatPrimary(totalCdf)}) na ${reserveOperator}. Moteki ${reserveItem.supplier} akobenga yo noki.`,
            `Reservation confirmed: ${reserveQty} × ${reserveItem.name} (${formatPrimary(totalCdf)}) via ${reserveOperator}. Seller ${reserveItem.supplier} will contact you shortly.`,
            `Uhifadhi umethibitishwa: ${reserveQty} × ${reserveItem.name} (${formatPrimary(totalCdf)}) kupitia ${reserveOperator}. Muuzaji ${reserveItem.supplier} atawasiliana nawe hivi karibuni.`
          )
        );
      } catch (err) {
        setReserveError(
          err instanceof Error
            ? err.message
            : tx(lang, 'Erreur lors de la réservation.', 'Libunga na kobomba.', 'Reservation error.', 'Hitilafu ya kuhifadhi.')
        );
      } finally {
        setReserveBusy(false);
      }
    });
  };

  const handleLeaveMaterialDemand = async (e: React.FormEvent) => {
    e.preventDefault();
    setDemandSent(null);
    if (!demandNeed.trim()) {
      const msg = tx(lang, 'Décrivez les matériaux recherchés.', 'Koma bisaleli oyo oluki.', 'Describe the materials you need.', 'Eleza vifaa unavyohitaji.');
      setFieldErrors((prev) => ({ ...prev, 'market-demand-need': msg }));
      focusAndShakeField('market-demand-need');
      return;
    }
    setFieldErrors((prev) => ({ ...prev, 'market-demand-need': '' }));
    await runLocked('market-demand', async () => {
      setSending(true);
      try {
        await api.createDemand({
          query: demandNeed.trim() || `Matériaux : ${keyword || 'Commande chantier'}`,
          service: 'Vendeur Matériaux',
          province: filterProvince !== 'all' ? filterProvince : 'Kinshasa',
          commune: commune !== 'all' ? commune : 'Gombe',
          userPhone: demandPhone.trim() || currentUser?.phone,
          userName: currentUser?.name,
          urgent: true,
        });
        setDemandSent(
          tx(
            lang,
            'Votre demande matériaux a été transmise à NAYOpro et aux vendeurs proches !',
            'Senga na yo ya bisaleli etindami na NAYOpro mpe na bateki ya pene!',
            'Your materials request has been sent to NAYOpro and nearby sellers!',
            'Ombi lako la vifaa limetumwa kwa NAYOpro na wauzaji wa karibu!'
          )
        );
        setDemandNeed('');
      } catch (err) {
        setDemandSent(
          err instanceof Error
            ? err.message
            : tx(lang, 'Erreur lors de l’envoi.', 'Libunga na kotinda.', 'Sending error.', 'Hitilafu ya kutuma.')
        );
      } finally {
        setSending(false);
      }
    });
  };

  const handleConfirmMachineryBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingMachine) return;
    setRentError(null);
    const errs: Record<string, string> = {};
    if (!rentStartDate) {
      errs['rent-start-date'] = tx(lang, 'Date début requise.', 'Mokolo ya kobanda esengeli.', 'Start date required.', 'Tarehe ya kuanza inahitajika.');
    }
    if (!rentEndDate || (rentStartDate && rentEndDate < rentStartDate)) {
      errs['rent-end-date'] = tx(lang, 'Date fin invalide.', 'Mokolo ya kosila ezali malamu te.', 'Invalid end date.', 'Tarehe ya mwisho si sahihi.');
    }
    if (!rentClientName.trim()) {
      errs['rent-client-name'] = tx(lang, 'Entrez votre nom complet.', 'Koma kombo na yo mobimba.', 'Enter your full name.', 'Weka jina lako kamili.');
    }
    if (!rentClientPhone.trim()) {
      errs['rent-client-phone'] = tx(lang, 'Entrez votre numéro WhatsApp.', 'Koma nimero na yo ya WhatsApp.', 'Enter your WhatsApp number.', 'Weka nambari yako ya WhatsApp.');
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors((prev) => ({ ...prev, ...errs }));
      const firstId = Object.keys(errs)[0];
      setRentError(errs[firstId]);
      focusAndShakeField(firstId);
      return;
    }
    setFieldErrors((prev) => ({
      ...prev,
      'rent-start-date': '',
      'rent-end-date': '',
      'rent-client-name': '',
      'rent-client-phone': '',
    }));
    await runLocked('market-rent', async () => {
      setRentBusy(true);
      try {
        const res = await api.requestMachineryRent(bookingMachine.id, {
          startDate: rentStartDate,
          endDate: rentEndDate,
          clientName: rentClientName.trim() || currentUser?.name || 'Client NAYOpro',
          clientPhone: rentClientPhone.trim(),
          province: filterProvince !== 'all' ? filterProvince : 'Kinshasa',
          commune: rentCommune.trim() || bookingMachine.commune,
          notes: rentNotes.trim() || undefined,
        });
        setRentSuccess(
          tx(
            lang,
            `Réservation confirmée (${res.rental.rentalNumber}) pour ${bookingMachine.name} du ${rentStartDate} au ${rentEndDate}.`,
            `Kobomba endimami (${res.rental.rentalNumber}) mpo na ${bookingMachine.name} banda ${rentStartDate} kino ${rentEndDate}.`,
            `Booking confirmed (${res.rental.rentalNumber}) for ${bookingMachine.name} from ${rentStartDate} to ${rentEndDate}.`,
            `Uhifadhi umethibitishwa (${res.rental.rentalNumber}) kwa ${bookingMachine.name} kuanzia ${rentStartDate} hadi ${rentEndDate}.`
          )
        );
        setBookingMachine(null);
        setRentNotes('');
        onMachineryBooked?.();
      } catch (err) {
        setRentError(
          err instanceof Error
            ? err.message
            : tx(lang, 'Erreur réservation engin.', 'Libunga na kobomba engin.', 'Equipment booking error.', 'Hitilafu ya kuhifadhi mtambo.')
        );
      } finally {
        setRentBusy(false);
      }
    });
  };

  return (
    <div id="marche" className="max-w-7xl mx-auto px-4 lg:px-8 py-6 space-y-6 scroll-mt-24">
      {/* En-tête Marché */}
      <div className="bg-[#071A3E] text-white rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div>
          <p className="text-xs font-semibold text-[#00C2A8]">
            {tx(
              lang,
              'Marché NAYOpro · Stocks, Matériaux & Location Engins BTP · 26 Provinces RDC',
              'Zando NAYOpro · Stocks, Bisaleli & Kofutela Ba Engins BTP · Ba Provinces 26 RDC',
              'NAYOpro Market · Stock, Materials & Construction Equipment Rental · 26 DRC Provinces',
              'Soko NAYOpro · Akiba, Vifaa & Ukodishaji Mitambo ya Ujenzi · Mikoa 26 DRC'
            )}
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl mt-1">
            {tx(
              lang,
              'Marché NAYOpro — Matériaux & Engins',
              'Zando NAYOpro — Bisaleli & Ba Engins',
              'NAYOpro Market — Materials & Machinery',
              'Soko NAYOpro — Vifaa & Mitambo'
            )}
          </h1>
          <p className="text-sm text-slate-200 mt-1.5 max-w-2xl">
            {tx(
              lang,
              'Achetez directement en CDF, $ ou € auprès de vendeurs actifs ou réservez un engin BTP avec livraison rapide en RDC.',
              'Somba mbala moko na CDF, $ to € epai ya bateki to bomba engin moko na livraison mbangu na RDC.',
              'Buy directly in CDF, USD or EUR from active sellers or reserve construction equipment with fast DRC delivery.',
              'Nunua moja kwa moja kwa CDF, $ au € kutoka kwa wauzaji au kodi mitambo ya ujenzi kwa uwasilishaji wa haraka DRC.'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={onBecomeSeller}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap shrink-0 hover:bg-[#00d4b7]"
        >
          <Store className="w-4 h-4" />
          {tx(lang, 'Devenir Vendeur (NAYO-VD)', 'Koma Moteki (NAYO-VD)', 'Become a Seller (NAYO-VD)', 'Kuwa Muuzaji (NAYO-VD)')}
        </button>
      </div>

      {/* 2 ONGLET EN HAUT : ACHETER / VENDRE */}
      <div className="flex bg-slate-100 dark:bg-slate-800 p-1.5 rounded-2xl max-w-sm mx-auto sm:mx-0">
        <button
          type="button"
          onClick={() => setMarketMainTab('acheter')}
          className={`flex-1 py-2.5 rounded-xl font-display font-black text-xs sm:text-sm transition-all ${
            marketMainTab === 'acheter'
              ? 'bg-[#071A3E] text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
          }`}
        >
          {tr.market_buy}
        </button>
        <button
          type="button"
          onClick={() => setMarketMainTab('vendre')}
          className={`flex-1 py-2.5 rounded-xl font-display font-black text-xs sm:text-sm transition-all ${
            marketMainTab === 'vendre'
              ? 'bg-[#071A3E] text-white shadow-sm'
              : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
          }`}
        >
          {tr.market_sell}
        </button>
      </div>

      {marketMainTab === 'vendre' ? (
        <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-8 text-center space-y-4">
          <h2 className="font-display font-black text-xl text-[#071A3E] dark:text-white">{tr.market_publish_title}</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 max-w-md mx-auto">
            {tr.market_publish_desc}
          </p>
          <button
            type="button"
            onClick={onBecomeSeller}
            className="px-6 py-3 rounded-xl bg-[#00C2A8] text-[#071A3E] font-extrabold text-sm shadow-md"
          >
            {tr.market_publish_cta}
          </button>
        </div>
      ) : (
        <>
          {/* Onglets Marché : Tout / Matériaux / Location Grue / Boutique */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            { id: 'Tout', label: tx(lang, 'Tout le Marché', 'Zando Mobimba', 'All Market', 'Soko Lote') },
            { id: 'Matériaux', label: t.marketTabMaterials },
            { id: 'Location Grue', label: t.marketTabCrane },
            { id: 'Boutique', label: t.marketTabShop },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveCatTab(tab.id)}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-black transition-colors ${
              activeCatTab === tab.id
                ? 'bg-[#071A3E] text-[#FFC107] shadow-sm'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#071A3E] dark:text-slate-200 hover:border-[#00C2A8]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Recherche & Filtres */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 items-end">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder={tx(
                lang,
                'Rechercher : Ciment, Grue, Perceuse, Peinture, Sable...',
                'Luka : Ciment, Grue, Perceuse, Langi, Zelu...',
                'Search: Cement, Crane, Drill, Paint, Sand...',
                'Tafuta: Saruji, Kreni, Rangi, Mchanga...'
              )}
              className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white text-sm focus:border-[#00C2A8] focus:outline-none"
            />
          </div>

          <DrcLocationFields
            province={filterProvince}
            commune={commune}
            onChangeProvince={setFilterProvince}
            onChangeCommune={setCommune}
            provinceLabel={tx(lang, 'Province (RDC)', 'Province (RDC)', 'Province (DRC)', 'Mkoa (DRC)')}
            communeLabel={tx(lang, 'Commune du dépôt', 'Commune ya dépôt', 'Depot Commune', 'Komini ya Ghala')}
            compact
            includeAllOption
          />
        </div>

        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
          {MARKET_TAGS.map((tag) => {
            const active = (tag === 'Tout' && keyword === '') || keyword.toLowerCase() === tag.toLowerCase();
            const labelMap: Record<string, string> = {
              Tout: tx(lang, 'Tout', 'Nyonso', 'All', 'Zote'),
              Sable: tx(lang, 'Sable', 'Zelu', 'Sand', 'Mchanga'),
              Ciment: tx(lang, 'Ciment', 'Ciment', 'Cement', 'Saruji'),
              Caillasse: tx(lang, 'Caillasse', 'Mabanga', 'Crushed Stone', 'Kokoto'),
              Bois: tx(lang, 'Bois', 'Mabaya', 'Timber', 'Mbao'),
              'Tôles': tx(lang, 'Tôles', 'Manzanza', 'Roofing Sheets', 'Mabati'),
              Fer: tx(lang, 'Fer', 'Fer / Bibende', 'Rebar Steel', 'Nondo'),
              Gravier: tx(lang, 'Gravier', 'Gravier', 'Gravel', 'Changarawe'),
              Briques: tx(lang, 'Briques', 'Briques', 'Bricks', 'Matofali'),
              Peinture: tx(lang, 'Peinture', 'Langi', 'Paint', 'Rangi'),
              Carrelage: tx(lang, 'Carrelage', 'Carreaux', 'Tiles', 'Vigae'),
            };
            return (
              <button
                key={tag}
                type="button"
                onClick={() => setKeyword(tag === 'Tout' ? '' : tag)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  active
                    ? 'bg-[#071A3E] text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200'
                }`}
              >
                {labelMap[tag] || tag}
              </button>
            );
          })}
        </div>
      </div>

      {reserveSuccess && !reserveItem && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            {reserveSuccess}
          </span>
          <button type="button" onClick={() => setReserveSuccess(null)} className="text-xs underline">
            OK
          </button>
        </div>
      )}

      {/* Grille des Produits ou Formulaire Demande Fallback */}
      {filtered.length === 0 ? (
        <form
          noValidate
          onSubmit={(e) => void handleLeaveMaterialDemand(e)}
          className="bg-white dark:bg-slate-900 rounded-2xl border border-[#00C2A8]/50 p-6 sm:p-8 space-y-4"
        >
          <div className="flex items-start gap-3">
            <ShoppingBag className="w-7 h-7 text-[#00C2A8] shrink-0" />
            <div>
              <h2 className="font-display font-extrabold text-lg text-[#071A3E] dark:text-white">
                {tx(
                  lang,
                  'Aucun produit direct trouvé — Laisser ma demande à NAYOpro',
                  'Eloko emonani te — Tika likambo na yo na NAYOpro',
                  'No direct product found — Send my request to NAYOpro',
                  'Hakuna bidhaa iliyopatikana — Tuma ombi kwa NAYOpro'
                )}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {tx(
                  lang,
                  'Indiquez les matériaux et le tonnage recherchés, un vendeur NAYOpro disponible vous contactera vite.',
                  'Koma bisaleli mpe bozito oyo oluki, moteki ya NAYOpro akobenga yo mbangu.',
                  'Specify the materials and quantity needed; an available NAYOpro seller will contact you fast.',
                  'Taja vifaa na kiasi unachohitaji; muuzaji wa NAYOpro atawasiliana nawe haraka.'
                )}
              </p>
            </div>
          </div>

          {demandSent && (
            <p className="p-3 rounded-xl bg-[#00C2A8]/15 text-xs font-bold text-[#071A3E] dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#00C2A8]" />
              {demandSent}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <input
                id="market-demand-need"
                type="text"
                required
                value={demandNeed}
                onChange={(e) => {
                  setDemandNeed(e.target.value);
                  setFieldErrors((prev) => ({ ...prev, 'market-demand-need': '' }));
                }}
                placeholder={tx(
                  lang,
                  'Ex: 20 tonnes de sable + 50 sacs ciment...',
                  'Ndakisa: 20 tonnes ya zelu + 50 sacs ciment...',
                  'E.g.: 20 tons sand + 50 bags cement...',
                  'Mfano: tani 20 za mchanga + mifuko 50 ya saruji...'
                )}
                className={fieldErrorClass(
                  Boolean(fieldErrors['market-demand-need']),
                  'w-full rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3.5 py-2.5 text-sm'
                )}
              />
              <FieldErrorText message={fieldErrors['market-demand-need']} />
            </div>
            <input
              type="tel"
              value={demandPhone}
              onChange={(e) => setDemandPhone(e.target.value)}
              placeholder={t.problemWhatsappLabel}
              className="rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3.5 py-2.5 text-sm font-mono-num"
            />
          </div>
          <button
            type="submit"
            disabled={sending || isLocked('market-demand')}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#071A3E] disabled:opacity-60 text-white text-xs font-extrabold"
          >
            <BusyLabel
              busy={sending || isLocked('market-demand')}
              label={tx(lang, 'Laisser ma demande à NAYOpro', 'Tinda likambo na NAYOpro', 'Send my request to NAYOpro', 'Tuma ombi kwa NAYOpro')}
              loadingText={tx(lang, 'Chargement...', 'Ezali kotinda...', 'Loading...', 'Inapakia...')}
              icon={<Send className="w-3.5 h-3.5 text-[#00C2A8]" />}
            />
          </button>
        </form>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {filtered.map((mat) => (
            <div
              key={mat.id}
              className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3.5 hover:border-[#00C2A8] transition-colors"
            >
              <div>
                {!lightMode &&
                  (mat.photoDataUrl ? (
                    <img
                      src={mat.photoDataUrl}
                      alt={mat.name}
                      className="w-full h-36 object-cover rounded-xl border border-slate-100 dark:border-slate-800"
                    />
                  ) : (
                    <MaterialVisual visualKey={mat.visualKey} name={mat.name} />
                  ))}
                <div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin className="w-3.5 h-3.5 text-[#00C2A8] shrink-0" />
                    {mat.province ? `${mat.province} · ` : ''}
                    {mat.stockCommune || mat.commune}
                  </span>
                  <span className="shrink-0">{mat.unit}</span>
                </div>
                <h2 className="font-display font-bold text-base text-slate-900 dark:text-white mt-1 leading-snug">{mat.name}</h2>
                <p className="text-xs font-semibold text-[#071A3E] dark:text-[#00C2A8] mt-1 truncate">
                  {tx(lang, 'Vendeur', 'Moteki', 'Seller', 'Muuzaji')} : {mat.supplier}
                  {mat.stockQuantityLabel ? ` · ${tx(lang, 'Stock', 'Stock', 'Stock', 'Akiba')} : ${mat.stockQuantityLabel}` : ''}
                </p>
                {mat.isRental && (
                  <div className="mt-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 px-2.5 py-1.5 text-[11px] font-bold text-amber-950 dark:text-amber-200 space-y-0.5">
                    <div>{tx(lang, 'Location matériel disponible', 'Kofutela bisaleli ezali', 'Equipment rental available', 'Ukodishaji vifaa unapatikana')}</div>
                    <div className="font-mono-num">
                      {mat.pricePerHourCdf ? `${tx(lang, 'Heure', 'Ngonga', 'Hour', 'Saa')} : ${mat.pricePerHourCdf.toLocaleString('fr-FR')} CDF` : ''}
                      {mat.pricePerHourCdf && mat.pricePerDayCdf ? ' · ' : ''}
                      {mat.pricePerDayCdf ? `${tx(lang, 'Jour', 'Mokolo', 'Day', 'Siku')} : ${mat.pricePerDayCdf.toLocaleString('fr-FR')} CDF` : ''}
                      {mat.cautionCdf ? ` · ${tx(lang, 'Caution', 'Garantie', 'Deposit', 'Amana')} : ${mat.cautionCdf.toLocaleString('fr-FR')} CDF` : ''}
                    </div>
                  </div>
                )}
                {mat.deliveryToday && (
                  <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 mt-1 inline-flex items-center gap-1">
                    <Truck className="w-3.5 h-3.5" />
                    {tx(lang, 'Livraison possible aujourd’hui', 'Livraison ekoki lelo', 'Same-day delivery available', 'Uwasilishaji leo unapatikana')}
                  </p>
                )}
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-1.5 line-clamp-2">{mat.description}</p>
                <MultiPrice amountCdf={mat.priceCdf} size="md" className="mt-2.5" />
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    setReserveItem(mat);
                    setReserveQty(1);
                    setReserveSuccess(null);
                    setReserveError(null);
                  }}
                  className="w-full min-h-[40px] rounded-xl bg-[#FFC107] hover:bg-amber-300 text-[#071A3E] text-xs font-black flex items-center justify-center gap-1.5 shadow-xs transition-colors"
                >
                  <ShoppingBag className="w-4 h-4" />
                  {t.addReserveBtn}
                </button>
                {onRequestSellerQuote && (
                  <button
                    type="button"
                    onClick={() => onRequestSellerQuote(mat)}
                    className="w-full min-h-[38px] rounded-xl border border-[#071A3E] dark:border-slate-600 text-[#071A3E] dark:text-slate-100 text-xs font-bold flex items-center justify-center gap-1.5 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <ClipboardList className="w-3.5 h-3.5 text-[#00C2A8]" />
                    {tx(lang, 'Demander un Devis Matériaux', 'Senga Devis ya Bisaleli', 'Request Materials Quote', 'Omba Bei ya Vifaa')}
                  </button>
                )}
                {onContactSeller && (
                  <button
                    type="button"
                    onClick={() => onContactSeller(mat)}
                    className="w-full min-h-[38px] rounded-xl bg-[#071A3E] text-white text-xs font-bold flex items-center justify-center gap-2 hover:bg-[#0A2A5E] transition-colors"
                  >
                    <MessageSquareText className="w-4 h-4 text-[#00C2A8]" />
                    {tx(lang, 'Message au Vendeur', 'Tinda Message na Moteki', 'Message Seller', 'Tuma Ujumbe kwa Muuzaji')}
                  </button>
                )}
                <a
                  href={buildWhatsAppLink(
                    formatTranslation(tr.market_whatsapp_buy_prefill, {
                      name: mat.name,
                      price: `${mat.priceCdf.toLocaleString()} CDF`,
                    }),
                    mat.sellerPhone || BRAND_INFO.phoneRaw
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[38px] rounded-xl bg-[#25D366] text-white text-xs font-black flex items-center justify-center gap-2 hover:opacity-90 transition-opacity shadow-sm"
                >
                  <MessageCircle className="w-4 h-4" />
                  {tr.market_whatsapp_seller}
                </a>
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={getContactGoUrl('material', mat.id, 'tel', undefined, 'market')}
                    className="min-h-[42px] rounded-xl bg-slate-900 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 hover:bg-slate-800 transition-colors"
                  >
                    <Phone className="w-4 h-4 text-[#00C2A8]" />
                    {t.callNormalBtn}
                  </a>
                  <a
                    href={getContactGoUrl(
                      'material',
                      mat.id,
                      'whatsapp',
                      tx(
                        lang,
                        `Bonjour NAYOpro, je commande dans le Marché : ${mat.name} (${formatTriple(mat.priceCdf)} / ${mat.unit}) — Vendeur : ${mat.supplier} (${mat.province ? `${mat.province}, ` : ''}${mat.stockCommune || mat.commune}).`,
                        `Mbote NAYOpro, nasombi na Zando : ${mat.name} (${formatTriple(mat.priceCdf)} / ${mat.unit}) — Moteki : ${mat.supplier}.`,
                        `Hello NAYOpro, ordering from Market: ${mat.name} (${formatTriple(mat.priceCdf)} / ${mat.unit}) — Seller: ${mat.supplier}.`,
                        `Habari NAYOpro, naagiza Sokoni: ${mat.name} (${formatTriple(mat.priceCdf)} / ${mat.unit}) — Muuzaji: ${mat.supplier}.`
                      ),
                      'market'
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onOrderMaterial(mat)}
                    className="min-h-[42px] rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold flex items-center justify-center gap-1.5 hover:bg-[#00d4b7] transition-colors"
                  >
                    <MessageCircle className="w-4 h-4" />
                    {t.whatsappBtn}
                  </a>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* LOCATION D'ENGINS BTP (GRUE, BÉTONNIÈRE, CAMION BENNE...) */}
      {machineryFleet.length > 0 && (
        <section id="louer" className="pt-4 space-y-4 scroll-mt-24">
          <div className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-extrabold text-[#00C2A8] uppercase tracking-wider">
                  {tx(lang, 'Parc Officiel NAYOpro RDC', 'Parc ya Solo NAYOpro RDC', 'Official NAYOpro DRC Fleet', 'Kikosi Rasmi NAYOpro DRC')}
                </p>
                <h2 className="font-display font-extrabold text-xl sm:text-2xl text-[#071A3E] dark:text-white">
                  {tx(
                    lang,
                    "Location d'Engins BTP (Grue, Bétonnière, Camion Benne...)",
                    'Kofutela Ba Engins BTP (Grue, Bétonnière, Camion Benne...)',
                    'Heavy Equipment Rental (Crane, Mixer, Dump Truck...)',
                    'Ukodishaji Mitambo ya Ujenzi (Kreni, Mchanganyaji, Lori...)'
                  )}
                </h2>
              </div>
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-xl">
                {machineryFleet.filter((m) => m.status === 'DISPO').length} {tx(lang, 'disponible(s)', 'ezali', 'available', 'zinapatikana')} / {machineryFleet.length}
              </span>
            </div>

            {rentSuccess && (
              <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-900 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{rentSuccess}</span>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {machineryFleet.map((eng) => {
                const statusBadge =
                  eng.status === 'DISPO'
                    ? 'bg-emerald-100 text-emerald-800'
                    : eng.status === 'LOUÉ'
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-red-100 text-red-700';
                return (
                  <div
                    key={eng.id}
                    className="rounded-2xl border border-slate-200 dark:border-slate-700 p-4 flex flex-col justify-between gap-3 bg-[#F5F7FB]/50 dark:bg-slate-800/50"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold text-slate-500 uppercase">{eng.category}</span>
                        <span className={`px-2 py-0.5 rounded text-[10px] font-extrabold ${statusBadge}`}>
                          {eng.status === 'DISPO'
                            ? tx(lang, 'DISPO', 'EZALI', 'AVAILABLE', 'INAPATIKANA')
                            : eng.status === 'LOUÉ'
                              ? tx(lang, 'LOUÉ', 'EFUTELAMI', 'RENTED', 'IMEKODISHWA')
                              : tx(lang, 'EN MAINTENANCE', 'EZOBONGISAMA', 'MAINTENANCE', 'MATENGENEZO')}
                        </span>
                      </div>
                      {eng.photoDataUrl ? (
                        <img
                          src={eng.photoDataUrl}
                          alt={eng.name}
                          className="w-full h-36 object-cover rounded-xl border border-slate-200"
                        />
                      ) : (
                        <div className="h-28 rounded-xl bg-[#071A3E] text-white flex flex-col items-center justify-center gap-1.5">
                          <Truck className="w-8 h-8 text-[#00C2A8]" />
                          <span className="text-[11px] font-bold text-slate-200">{eng.category}</span>
                        </div>
                      )}
                      <h3 className="font-display font-extrabold text-base text-[#071A3E] dark:text-white">{eng.name}</h3>
                      <p className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#00C2A8] shrink-0" />
                        <span>{eng.province} · {eng.commune}</span>
                        {eng.operatorIncluded && (
                          <span className="ml-1 text-[#071A3E] dark:text-[#FFC107] font-bold">
                            · {tx(lang, 'Chauffeur inclus', 'Na Chauffeur', 'Driver included', 'Dereva yumo')}
                          </span>
                        )}
                      </p>
                      {eng.description && <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">{eng.description}</p>}
                      <div>
                        <p className="text-[10px] font-bold text-slate-500 uppercase">
                          {tx(lang, 'Tarif Journalier', 'Ntalo ya Mokolo', 'Daily Rate', 'Bei ya Siku')}
                        </p>
                        <MultiPrice amountCdf={eng.pricePerDayCdf} size="sm" />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setRentError(null);
                          setRentSuccess(null);
                          setBookingMachine(eng);
                          setRentClientName(currentUser?.name || '');
                          setRentClientPhone(currentUser?.phone || '');
                          setRentCommune(currentUser?.commune || eng.commune);
                        }}
                        className="min-h-[42px] rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs font-extrabold flex items-center justify-center gap-1.5"
                      >
                        <Calendar className="w-3.5 h-3.5 text-[#00C2A8]" />
                        {tx(lang, 'Louer cet engin', 'Futela engin oyo', 'Rent this machine', 'Kodi mtambo huu')}
                      </button>
                      <a
                        href={buildWhatsAppLink(
                          tx(
                            lang,
                            `Bonjour NAYOpro, je veux louer l'engin : ${eng.name} (${eng.pricePerDayCdf.toLocaleString('fr-FR')} CDF/jour à ${eng.commune}).`,
                            `Mbote NAYOpro, nalingi kofutela engin : ${eng.name} (${eng.pricePerDayCdf.toLocaleString('fr-FR')} CDF/mokolo na ${eng.commune}).`,
                            `Hello NAYOpro, I want to rent: ${eng.name} (${eng.pricePerDayCdf.toLocaleString('fr-FR')} CDF/day in ${eng.commune}).`,
                            `Habari NAYOpro, nataka kukodi: ${eng.name} (${eng.pricePerDayCdf.toLocaleString('fr-FR')} CDF/siku huko ${eng.commune}).`
                          )
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[42px] rounded-xl bg-[#00C2A8] hover:bg-[#00d4b7] text-[#071A3E] text-xs font-extrabold flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        {t.whatsappBtn}
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Modal Réservation Engin */}
      {bookingMachine && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            noValidate
            onSubmit={(e) => void handleConfirmMachineryBooking(e)}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-md w-full p-6 space-y-4 border border-slate-200 dark:border-slate-700 shadow-2xl text-xs"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold text-[#00C2A8] uppercase">
                  {tx(lang, 'Réservation Engin BTP', 'Kobomba Engin BTP', 'Equipment Booking', 'Uhifadhi wa Mtambo')}
                </p>
                <h3 className="font-display font-extrabold text-base text-[#071A3E] dark:text-white">{bookingMachine.name}</h3>
              </div>
              <button type="button" onClick={() => setBookingMachine(null)} className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800">
                <X className="w-5 h-5" />
              </button>
            </div>

            {rentError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold">
                {rentError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="rent-start-date" className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Date début *', 'Mokolo ya kobanda *', 'Start date *', 'Tarehe ya kuanza *')}
                </label>
                <input
                  id="rent-start-date"
                  type="date"
                  required
                  value={rentStartDate}
                  onChange={(e) => {
                    setRentStartDate(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, 'rent-start-date': '' }));
                  }}
                  className={fieldErrorClass(
                    Boolean(fieldErrors['rent-start-date']),
                    'w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num'
                  )}
                />
                <FieldErrorText message={fieldErrors['rent-start-date']} />
              </div>
              <div>
                <label htmlFor="rent-end-date" className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Date fin *', 'Mokolo ya kosila *', 'End date *', 'Tarehe ya mwisho *')}
                </label>
                <input
                  id="rent-end-date"
                  type="date"
                  required
                  value={rentEndDate}
                  onChange={(e) => {
                    setRentEndDate(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, 'rent-end-date': '' }));
                  }}
                  className={fieldErrorClass(
                    Boolean(fieldErrors['rent-end-date']),
                    'w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num'
                  )}
                />
                <FieldErrorText message={fieldErrors['rent-end-date']} />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="rent-client-name" className="block font-bold text-slate-700 mb-1">
                  {tx(lang, 'Nom complet', 'Kombo mobimba', 'Full name', 'Jina kamili')}
                </label>
                <input
                  id="rent-client-name"
                  type="text"
                  required
                  value={rentClientName}
                  onChange={(e) => {
                    setRentClientName(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, 'rent-client-name': '' }));
                  }}
                  placeholder={tx(lang, 'Votre nom', 'Kombo na yo', 'Your name', 'Jina lako')}
                  className={fieldErrorClass(
                    Boolean(fieldErrors['rent-client-name']),
                    'w-full rounded-xl border border-slate-300 px-3 py-2'
                  )}
                />
                <FieldErrorText message={fieldErrors['rent-client-name']} />
              </div>
              <div>
                <label htmlFor="rent-client-phone" className="block font-bold text-slate-700 mb-1">WhatsApp *</label>
                <input
                  id="rent-client-phone"
                  type="tel"
                  required
                  value={rentClientPhone}
                  onChange={(e) => {
                    setRentClientPhone(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, 'rent-client-phone': '' }));
                  }}
                  placeholder="+243..."
                  className={fieldErrorClass(
                    Boolean(fieldErrors['rent-client-phone']),
                    'w-full rounded-xl border border-slate-300 px-3 py-2 font-mono-num'
                  )}
                />
                <FieldErrorText message={fieldErrors['rent-client-phone']} />
              </div>
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, 'Commune du chantier', 'Commune ya mosala', 'Site commune', 'Wilaya ya kazi')}
              </label>
              <input
                type="text"
                value={rentCommune}
                onChange={(e) => setRentCommune(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-bold text-slate-700 mb-1">
                {tx(lang, 'Précisions chantier (optionnel)', 'Makambo ya mosala (soki olingi)', 'Site notes (optional)', 'Maelezo ya kazi (hiari)')}
              </label>
              <input
                type="text"
                value={rentNotes}
                onChange={(e) => setRentNotes(e.target.value)}
                placeholder={tx(lang, 'Ex: Chantier immeuble R+3...', 'Ndakisa: Ndako ya etaje R+3...', 'E.g., 3-story building site...', 'Mfano: Ujenzi wa ghorofa 3...')}
                className="w-full rounded-xl border border-slate-300 px-3 py-2"
              />
            </div>

            <PaymentMethodsPanel
              includeCash
              compact
              selected={rentPaymentOperator}
              onSelect={setRentPaymentOperator}
            />

            <button
              type="submit"
              disabled={rentBusy || isLocked('market-rent')}
              className="w-full min-h-[44px] rounded-xl bg-[#00C2A8] disabled:opacity-60 text-[#071A3E] font-extrabold hover:bg-[#00d4b7] inline-flex items-center justify-center"
            >
              <BusyLabel
                busy={rentBusy || isLocked('market-rent')}
                label={tx(lang, 'Confirmer la réservation', 'Ndima kobomba', 'Confirm booking', 'Thibitisha uhifadhi')}
                loadingText={tx(lang, 'Chargement...', 'Ezali kotala...', 'Loading...', 'Inapakia...')}
              />
            </button>
          </form>
        </div>
      )}

      {/* Modal Ajouter / Réserver Produit avec 5 Moyens de Paiement + Cash */}
      {reserveItem && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            noValidate
            onSubmit={(e) => void handleConfirmReserve(e)}
            className="bg-white dark:bg-slate-900 rounded-3xl max-w-lg w-full p-6 space-y-4 border border-slate-200 dark:border-slate-700 shadow-2xl text-xs my-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[11px] font-black text-[#00C2A8] uppercase">{t.addReserveBtn}</p>
                <h3 className="font-display font-extrabold text-base text-[#071A3E] dark:text-white">
                  {reserveItem.name}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {tx(lang, 'Boutique', 'Magasin', 'Shop', 'Duka')} : {reserveItem.supplier} · {reserveItem.commune}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setReserveItem(null);
                  onClearInitialReserve?.();
                }}
                className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {reserveSuccess ? (
              <div className="space-y-3">
                <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-bold flex items-start gap-2">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  <span>{reserveSuccess}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setReserveItem(null);
                    onClearInitialReserve?.();
                  }}
                  className="w-full min-h-[44px] rounded-xl bg-[#071A3E] text-white font-black"
                >
                  {tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
                </button>
              </div>
            ) : (
              <>
                {reserveError && (
                  <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-bold">
                    {reserveError}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="reserve-qty" className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      {tx(lang, 'Quantité', 'Motango', 'Quantity', 'Kiasi')} ({reserveItem.unit})
                    </label>
                    <input
                      id="reserve-qty"
                      type="number"
                      min={1}
                      max={999}
                      required
                      value={reserveQty}
                      onChange={(e) => {
                        setReserveQty(Math.max(1, Number(e.target.value) || 1));
                        setFieldErrors((prev) => ({ ...prev, 'reserve-qty': '' }));
                      }}
                      className={fieldErrorClass(
                        Boolean(fieldErrors['reserve-qty']),
                        'w-full rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 py-2 font-mono-num'
                      )}
                    />
                    <FieldErrorText message={fieldErrors['reserve-qty']} />
                  </div>
                  <div>
                    <label htmlFor="reserve-commune" className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                      {tx(lang, 'Commune livraison', 'Commune ya komema', 'Delivery commune', 'Wilaya ya kupeleka')}
                    </label>
                    <input
                      id="reserve-commune"
                      type="text"
                      required
                      value={reserveCommune}
                      onChange={(e) => {
                        setReserveCommune(e.target.value);
                        setFieldErrors((prev) => ({ ...prev, 'reserve-commune': '' }));
                      }}
                      className={fieldErrorClass(
                        Boolean(fieldErrors['reserve-commune']),
                        'w-full rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 py-2'
                      )}
                    />
                    <FieldErrorText message={fieldErrors['reserve-commune']} />
                  </div>
                </div>

                <div>
                  <label htmlFor="reserve-phone" className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    {tx(lang, 'Votre numéro WhatsApp', 'Nimero na yo ya WhatsApp', 'Your WhatsApp number', 'Nambari yako ya WhatsApp')}
                  </label>
                  <input
                    id="reserve-phone"
                    type="tel"
                    value={reservePhone}
                    onChange={(e) => {
                      setReservePhone(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, 'reserve-phone': '' }));
                    }}
                    placeholder="+243..."
                    className={fieldErrorClass(
                      Boolean(fieldErrors['reserve-phone']),
                      'w-full rounded-xl border border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-white px-3 py-2 font-mono-num'
                    )}
                  />
                  <FieldErrorText message={fieldErrors['reserve-phone']} />
                </div>

                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 flex items-center justify-between">
                  <span className="font-bold text-slate-600 dark:text-slate-300">
                    {tx(lang, 'Total estimé', 'Total ya mosolo', 'Estimated total', 'Jumla inayokadiriwa')}
                  </span>
                  <span className="font-black text-base text-[#071A3E] dark:text-[#FFC107] font-mono-num">
                    {formatPrimary(
                      (reserveItem.isRental && reserveItem.pricePerDayCdf
                        ? reserveItem.pricePerDayCdf
                        : reserveItem.priceCdf) * reserveQty
                    )}
                  </span>
                </div>

                <PaymentMethodsPanel
                  includeCash
                  compact
                  selected={reserveOperator}
                  onSelect={setReserveOperator}
                />

                <button
                  type="submit"
                  disabled={reserveBusy || isLocked('market-reserve')}
                  className="w-full min-h-[44px] rounded-xl bg-[#00C2A8] hover:bg-emerald-400 disabled:opacity-60 text-[#071A3E] font-black inline-flex items-center justify-center"
                >
                  <BusyLabel
                    busy={reserveBusy || isLocked('market-reserve')}
                    label={tx(lang, 'Confirmer ma commande / réservation', 'Ndima commande / kobomba', 'Confirm order / booking', 'Thibitisha oda / uhifadhi')}
                    loadingText={tx(lang, 'Chargement...', 'Ezondima...', 'Loading...', 'Inapakia...')}
                  />
                </button>
              </>
            )}
          </form>
        </div>
      )}
      </>
      )}

      {/* Bandeau Moyens de paiement acceptés en bas du Marché */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 sm:p-5">
        <PaymentMethodsPanel includeCash compact />
      </section>
    </div>
  );
};
