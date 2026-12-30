import React, { useMemo, useState } from 'react';
import {
  BadgeCheck,
  Briefcase,
  Building2,
  Globe,
  MapPin,
  MessageCircle,
  MessageSquareText,
  Phone,
  ShoppingBag,
  Star,
} from 'lucide-react';
import { getContactGoUrl } from '../lib/api.ts';
import { hasCardPhone } from '../lib/cardFormat.ts';
import { MultiPrice } from '../lib/currency.tsx';
import { tx, useLanguage } from '../lib/i18n.tsx';
import { sanitizeSafeHttpUrl } from '../lib/security.ts';
import type { ExpertProfile } from '../types.ts';
import { ExpertAvatar } from './BrandVisuals.tsx';

interface CompaniesViewProps {
  companies: ExpertProfile[];
  onSelectCompany: (company: ExpertProfile) => void;
  onContactCompany?: (company: ExpertProfile) => void;
  onOpenMarket: () => void;
  onOpenJobs: () => void;
  onBecomeCompany: () => void;
}

export const CompaniesView: React.FC<CompaniesViewProps> = ({
  companies,
  onSelectCompany,
  onContactCompany,
  onOpenMarket,
  onOpenJobs,
  onBecomeCompany,
}) => {
  const { lang, t, tr } = useLanguage();
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'VENTE' | 'SERVICE' | 'RECRUTEMENT'>('ALL');

  const inferCategory = (comp: ExpertProfile): 'VENTE' | 'SERVICE' | 'RECRUTEMENT' => {
    if (comp.companyCategory) return comp.companyCategory;
    if ((comp.productsSummary && comp.productsSummary.length > 0) || comp.priceCdf) return 'VENTE';
    if (/(recrutement|emploi|rh|stage)/i.test(`${comp.profession} ${comp.description}`)) return 'RECRUTEMENT';
    return 'SERVICE';
  };

  const effectiveCompanies = useMemo<ExpertProfile[]>(() => {
    if (companies.length > 0) return companies;
    return [
      {
        id: 'sample-comp-1',
        userId: 'u-comp-1',
        accountType: 'ENTREPRISE',
        accountCategory: 'ENTREPRISE',
        matricule: 'NAYO-ENT-101',
        name: 'Congo BTP & Construction SARL',
        profession: tx(lang, 'Génie Civil & Construction', 'Botongi & Génie Civil', 'Civil Engineering & Construction', 'Uhandisi wa Ujenzi'),
        departmentId: 'dept-01',
        province: 'Kinshasa',
        commune: 'Gombe',
        zones: ['Gombe', 'Ngaliema', 'Limete'],
        phone: '+243810000101',
        email: 'contact@congobtp.cd',
        priceCdf: 250000,
        priceLabel: `${tr.price_from_prefix} 250 000 CDF`,
        description: tx(
          lang,
          'Entreprise vérifiée spécialisée dans la construction, rénovation de bâtiments et travaux publics à Kinshasa.',
          'Entreprise endimami na makambo ya botongi, kobongisa bandako mpe misala minene na Kinshasa.',
          'Verified company specialized in construction, building renovation and public works in Kinshasa.',
          'Kampuni iliyothibitishwa katika ujenzi, ukarabati wa majengo na kazi za umma Kinshasa.'
        ),
        verified: true,
        idVerified: true,
        whatsappVerified: true,
        rating: 4.9,
        reviewCount: 24,
        viewsCount: 120,
        requestsCount: 34,
        declaredRevenueCdf: 0,
        realizations: [],
        status: 'ACTIF',
        availability: 'Disponible',
        avatarKey: 'entreprise',
        companyCategory: 'SERVICE',
        activities: [
          tx(lang, 'Construction', 'Botongi', 'Construction', 'Ujenzi'),
          tx(lang, 'Rénovation', 'Bobongisi', 'Renovation', 'Ukarabati'),
          tx(lang, 'Gros œuvre', 'Misala minene', 'Structural work', 'Kazi kuu'),
        ],
        servicesList: [
          tx(lang, 'Bâtiment clé en main', 'Ndako mobimba', 'Turnkey building', 'Jengo kamili'),
          tx(lang, 'Architecture', 'Architecture', 'Architecture', 'Usanifu'),
          tx(lang, 'Devis chantier', 'Devis ya chantier', 'Site estimate', 'Makadirio'),
        ],
        subscriptionStatus: 'ACTIF',
        subscriptionStartAt: '2025-01-01T00:00:00.000Z',
        subscriptionEndAt: '2027-01-01T00:00:00.000Z',
        createdAt: '2025-01-01T00:00:00.000Z',
      },
      {
        id: 'sample-comp-2',
        userId: 'u-comp-2',
        accountType: 'ENTREPRISE',
        accountCategory: 'ENTREPRISE',
        matricule: 'NAYO-ENT-102',
        name: 'Kinshasa Énergie Solaire',
        profession: tx(lang, 'Énergie Solaire & Électricité', 'Kura ya Moi & Électricité', 'Solar Energy & Electrical', 'Nishati ya Jua & Umeme'),
        departmentId: 'dept-01',
        province: 'Kinshasa',
        commune: 'Ngaliema',
        zones: ['Ngaliema', 'Gombe', 'Bandalungwa'],
        phone: '+243820000102',
        email: 'contact@kinsolaire.cd',
        priceCdf: 150000,
        priceLabel: `${tr.price_from_prefix} 150 000 CDF`,
        description: tx(
          lang,
          'Installation complète de kits solaires, batteries lithium, onduleurs et maintenance électrique 24h/24.',
          'Kotia ba kits solaires mobimba, batteries lithium, onduleurs mpe bobongisi kura 24h/24.',
          'Complete installation of solar kits, lithium batteries, inverters and 24/7 electrical maintenance.',
          'Ufungaji kamili wa vifaa vya jua, betri za lithiamu na matengenezo ya umeme 24/7.'
        ),
        verified: true,
        idVerified: true,
        whatsappVerified: true,
        rating: 4.8,
        reviewCount: 19,
        viewsCount: 95,
        requestsCount: 28,
        declaredRevenueCdf: 0,
        realizations: [],
        status: 'ACTIF',
        availability: 'Disponible',
        avatarKey: 'entreprise',
        companyCategory: 'SERVICE',
        activities: [
          tx(lang, 'Solaire', 'Solaire', 'Solar', 'Jua'),
          tx(lang, 'Électricité industrielle', 'Kura ya ba usines', 'Industrial electrical', 'Umeme wa viwanda'),
        ],
        servicesList: [
          tx(lang, 'Panneaux solaires', 'Panneaux solaires', 'Solar panels', 'Paneli za jua'),
          tx(lang, 'Groupes électrogènes', 'Ba groupes électrogènes', 'Generators', 'Jenereta'),
        ],
        subscriptionStatus: 'ACTIF',
        subscriptionStartAt: '2025-02-01T00:00:00.000Z',
        subscriptionEndAt: '2027-02-01T00:00:00.000Z',
        createdAt: '2025-02-01T00:00:00.000Z',
      },
      {
        id: 'sample-comp-3',
        userId: 'u-comp-3',
        accountType: 'ENTREPRISE',
        accountCategory: 'ENTREPRISE',
        matricule: 'NAYO-ENT-103',
        name: 'Matériaux Limete Distribution',
        profession: tx(lang, 'Matériaux de Construction & Engins', 'Bisaleli ya Botongi & Ba Engins', 'Construction Materials & Equipment', 'Vifaa vya Ujenzi & Mitambo'),
        departmentId: 'dept-02',
        province: 'Kinshasa',
        commune: 'Limete',
        zones: ['Limete', 'Matete', 'Kalamu'],
        phone: '+243830000103',
        email: 'ventes@limetedistrib.cd',
        priceCdf: 28500,
        priceLabel: `${tr.price_from_prefix} 28 500 CDF`,
        description: tx(
          lang,
          'Fournisseur agréé de ciment, fer à béton, sable, gravier et location d’engins BTP avec livraison rapide.',
          'Moteki endimami ya ciment, fer à béton, zelu, gravier mpe kofutisa ba engins BTP na livraison mbangu.',
          'Certified supplier of cement, rebar, sand, gravel and construction equipment rental with fast delivery.',
          'Msambazaji aliyeidhinishwa wa saruji, chuma, mchanga, kokoto na ukodishaji mitambo.'
        ),
        verified: true,
        idVerified: true,
        whatsappVerified: true,
        rating: 4.9,
        reviewCount: 31,
        viewsCount: 180,
        requestsCount: 54,
        declaredRevenueCdf: 0,
        realizations: [],
        status: 'ACTIF',
        availability: 'Disponible',
        avatarKey: 'entreprise',
        companyCategory: 'VENTE',
        activities: [
          tx(lang, 'Quincaillerie', 'Quincaillerie', 'Hardware Store', 'Duka la Vifaa'),
          tx(lang, 'Distribution BTP', 'Kabola ya BTP', 'Construction Supply', 'Usambazaji Ujenzi'),
        ],
        productsSummary: [
          tx(lang, 'Ciment 50kg', 'Ciment 50kg', 'Cement 50kg', 'Saruji 50kg'),
          tx(lang, 'Fer à béton', 'Fer à béton', 'Rebar steel', 'Nondo'),
          tx(lang, 'Sable & Gravier', 'Zelu & Gravier', 'Sand & Gravel', 'Mchanga & Kokoto'),
        ],
        subscriptionStatus: 'ACTIF',
        subscriptionStartAt: '2025-03-01T00:00:00.000Z',
        subscriptionEndAt: '2027-03-01T00:00:00.000Z',
        createdAt: '2025-03-01T00:00:00.000Z',
      },
    ];
  }, [companies, lang, tr.price_from_prefix]);

  const filteredCompanies = useMemo(() => {
    if (categoryFilter === 'ALL') return effectiveCompanies;
    return effectiveCompanies.filter((c) => inferCategory(c) === categoryFilter);
  }, [effectiveCompanies, categoryFilter]);

  return (
    <div id="entreprises" className="max-w-7xl mx-auto px-4 lg:px-8 py-6 space-y-6 scroll-mt-24">
      {/* En-tête Entreprises */}
      <div className="bg-[#0A2A5E] text-white rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div>
          <p className="text-xs font-semibold text-[#00C2A8]">
            {tx(
              lang,
              'Entreprises & Partenaires B2B · Kinshasa & RDC',
              'Ba Entreprises & Partenaires B2B · Kinshasa & RDC',
              'Companies & B2B Partners · Kinshasa & DRC',
              'Kampuni & Washirika B2B · Kinshasa & DRC'
            )}
          </p>
          <h1 className="font-display font-extrabold text-2xl sm:text-3xl mt-1">
            {tx(
              lang,
              'Entreprises Vérifiées en RDC',
              'Ba Entreprises Vérifiées na RDC',
              'Verified Companies in DRC',
              'Kampuni Zilizothibitishwa nchini DRC'
            )}
          </h1>
          <p className="text-sm text-slate-200 mt-1.5 max-w-2xl">
            {tx(
              lang,
              'Vente de produits, prestations de services ou recrutement : contactez directement les sociétés actives et vérifiées.',
              'Koteka biloko, kosala misala to kozwa bato ya musala : solola mbala moko na ba sociétés vérifiées.',
              'Product sales, professional services or recruitment: contact verified active companies directly.',
              'Uuzaji wa bidhaa, huduma au ajira: wasiliana moja kwa moja na kampuni zilizothibitishwa.'
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={onBecomeCompany}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#FFC107] text-[#0A2A5E] text-xs font-extrabold whitespace-nowrap shrink-0 hover:bg-[#ffca2c]"
        >
          <Building2 className="w-4 h-4" />
          {tx(
            lang,
            'Inscrire mon Entreprise (NAYO-ENT)',
            'Komisa Entreprise na ngai (NAYO-ENT)',
            'Register My Company (NAYO-ENT)',
            'Sajili Kampuni Yangu (NAYO-ENT)'
          )}
        </button>
      </div>

      {/* Filtres Vente / Service / Recrutement */}
      <div className="flex flex-wrap items-center gap-2">
        {(
          [
            ['ALL', `${tx(lang, 'Toutes', 'Nyonso', 'All', 'Zote')} (${effectiveCompanies.length})`],
            ['VENTE', tx(lang, 'Vente (Produits)', 'Koteka (Biloko)', 'Sales (Products)', 'Mauzo (Bidhaa)')],
            ['SERVICE', tx(lang, 'Services', 'Misala', 'Services', 'Huduma')],
            ['RECRUTEMENT', tx(lang, 'Recrutement', 'Kozwa bato', 'Recruitment', 'Ajira')],
          ] as const
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setCategoryFilter(key)}
            className={`px-4 py-2 rounded-xl text-xs font-extrabold border transition-colors ${
              categoryFilter === key
                ? 'bg-[#0A2A5E] text-white border-[#0A2A5E]'
                : 'bg-white text-[#0A2A5E] border-slate-200 hover:border-[#00C2A8]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {filteredCompanies.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          {tx(
            lang,
            'Aucune entreprise active dans cette catégorie pour le moment.',
            'Entreprise ezali nanu te na catégorie oyo.',
            'No active company in this category at the moment.',
            'Hakuna kampuni hai katika aina hii kwa sasa.'
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filteredCompanies.map((comp) => {
            const cat = inferCategory(comp);
            const isRecruitment = cat === 'RECRUTEMENT' || comp.pricingMode === 'NO_PRICE';
            const isProduct = cat === 'VENTE';
            const hasRealRating = Number(comp.reviewCount || 0) > 0 && Number(comp.rating || 0) > 0;
            const stars = hasRealRating ? Math.min(5, Math.max(1, Math.round(Number(comp.rating)))) : 0;

            return (
            <div
              key={comp.id}
              className="bg-white rounded-3xl border border-slate-200 p-6 flex flex-col justify-between gap-5 hover:border-[#00C2A8] transition-colors"
            >
              <div className="space-y-4">
                <div className="flex items-start gap-4">
                  <ExpertAvatar
                    name={comp.name}
                    avatarKey="entreprise"
                    avatarDataUrl={comp.avatarDataUrl}
                    size="lg"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-display font-extrabold text-lg text-[#0A2A5E]">{comp.name}</h2>
                      {comp.verified && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-[#00C2A8]">
                          <BadgeCheck className="w-4 h-4" />
                          {tx(lang, 'Vérifiée · Tél confirmé', 'Vérifiée · Tél endimami', 'Verified · Phone confirmed', 'Imethibitishwa · Simu sahihi')}
                        </span>
                      )}
                      <span className="text-[11px] font-extrabold px-2 py-0.5 rounded-lg bg-[#0A2A5E]/10 text-[#0A2A5E]">
                        {cat === 'VENTE'
                          ? tx(lang, 'Vente', 'Koteka', 'Sales', 'Mauzo')
                          : cat === 'RECRUTEMENT'
                            ? tx(lang, 'Recrutement', 'Kozwa bato', 'Hiring', 'Ajira')
                            : tx(lang, 'Service', 'Musala', 'Service', 'Huduma')}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-slate-700 mt-0.5">{comp.profession}</p>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      {hasRealRating && (
                        <span className="inline-flex items-center gap-0.5 text-xs font-bold text-[#0A2A5E]">
                          {Array.from({ length: 5 }).map((_, idx) => (
                            <Star
                              key={idx}
                              className={`w-3.5 h-3.5 ${idx < stars ? 'fill-[#FFC107] text-[#FFC107]' : 'text-slate-300'}`}
                            />
                          ))}
                          <span className="ml-1">{Number(comp.rating).toFixed(1)}</span>
                        </span>
                      )}
                      <span className="text-xs text-slate-500 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#00C2A8]" />
                        {comp.province ? `${comp.province} · ` : ''}
                        {comp.commune}
                      </span>
                    </div>
                  </div>
                </div>

                <p className="text-sm text-slate-600 leading-relaxed">{comp.description}</p>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="font-bold text-[#0A2A5E] mb-1">
                      {tx(lang, 'Activités', 'Misala', 'Activities', 'Shughuli')}
                    </p>
                    <p className="text-slate-600">{(comp.activities && comp.activities.join(' · ')) || comp.profession}</p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="font-bold text-[#0A2A5E] mb-1">
                      {tx(lang, 'Services', 'Misala', 'Services', 'Huduma')}
                    </p>
                    <p className="text-slate-600">
                      {(comp.servicesList && comp.servicesList.join(' · ')) ||
                        tx(lang, 'Prestations sur devis', 'Misala na devis', 'Quote on request', 'Huduma kwa makubaliano')}
                    </p>
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                    <p className="font-bold text-[#0A2A5E] mb-1">
                      {tx(lang, 'Produits', 'Biloko', 'Products', 'Bidhaa')}
                    </p>
                    <p className="text-slate-600">
                      {(comp.productsSummary && comp.productsSummary.join(' · ')) ||
                        tx(lang, 'Catalogue Marché NAYOPRO', 'Catalogue Zando NAYOPRO', 'NAYOPRO Market Catalog', 'Katalogi ya Soko la NAYOPRO')}
                    </p>
                  </div>
                </div>

                {comp.commercialOffers && comp.commercialOffers.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-bold text-[#0A2A5E]">
                      {tx(lang, 'Offres Commerciales en cours', 'Ba offres ya sikoyo', 'Current Commercial Offers', 'Ofa za Kibiashara za Sasa')}
                    </p>
                    {comp.commercialOffers.map((offer, i) => (
                      <p key={i} className="text-xs text-slate-700 bg-[#00C2A8]/10 rounded-xl px-3 py-2">
                        {offer}
                      </p>
                    ))}
                  </div>
                )}

                {!isRecruitment && (
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-[#0A2A5E]">
                      {isProduct
                        ? tx(lang, 'Prix affiché (obligatoire) :', 'Talo emonisami :', 'Listed price:', 'Bei iliyoonyeshwa:')
                        : tx(lang, 'Tarif indicatif :', 'Talo ya boyokani :', 'Starting rate:', 'Kiwango cha awali:')}
                    </span>
                    {comp.priceCdf ? (
                      <MultiPrice amountCdf={comp.priceCdf} size="sm" />
                    ) : (
                      <span className="text-xs font-bold text-[#0A2A5E]">
                        {comp.priceLabel ||
                          (isProduct
                            ? tx(lang, 'Prix sur fiche produit', 'Talo na fiche ya eloko', 'Price on product page', 'Bei kwenye ukurasa wa bidhaa')
                            : tx(lang, 'Prix à discuter', 'Talo ya kosolola', 'Price negotiable', 'Bei ya makubaliano'))}
                      </span>
                    )}
                  </div>
                )}

                <div className="text-xs text-slate-600 flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span>
                    {tx(lang, 'Matricule :', 'Matricule :', 'ID Code:', 'Namba ya Usajili:')}{' '}
                    <strong className="font-mono-num text-[#0A2A5E]">{comp.matricule || 'NAYO-ENT'}</strong>
                  </span>
                  {(() => {
                    const safeSite = sanitizeSafeHttpUrl(comp.websiteUrl, { defaultHttps: true });
                    if (!safeSite) return null;
                    return (
                      <a
                        href={safeSite}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-bold text-[#00C2A8] hover:underline"
                      >
                        <Globe className="w-3.5 h-3.5" />
                        {tx(lang, 'Site web', 'Site web', 'Website', 'Tovuti')}
                      </a>
                    );
                  })()}
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => onSelectCompany(comp)}
                  className="col-span-2 sm:col-span-1 min-h-[42px] rounded-xl bg-[#0A2A5E] text-white text-xs font-bold flex items-center justify-center gap-1.5"
                >
                  <Building2 className="w-4 h-4 text-[#00C2A8]" />
                  {tr.companies_view_profile}
                </button>
                {hasCardPhone(comp.whatsapp || comp.phone) ? (
                  <>
                    <a
                      href={getContactGoUrl('provider', comp.id, 'tel', undefined, 'companies')}
                      className="min-h-[42px] rounded-xl bg-slate-900 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 hover:bg-slate-800"
                    >
                      <Phone className="w-3.5 h-3.5 text-[#00C2A8]" />
                      {t.callNormalBtn}
                    </a>
                    <a
                      href={getContactGoUrl(
                        'provider',
                        comp.id,
                        'whatsapp',
                        tx(
                          lang,
                          `Bonjour ${comp.name} (${comp.matricule || ''}) - NAYOPRO.`,
                          `Mbote ${comp.name} (${comp.matricule || ''}) - NAYOPRO.`,
                          `Hello ${comp.name} (${comp.matricule || ''}) - NAYOPRO.`,
                          `Habari ${comp.name} (${comp.matricule || ''}) - NAYOPRO.`
                        ),
                        'companies'
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[42px] rounded-xl bg-[#00C2A8] text-[#0A2A5E] text-xs font-extrabold flex items-center justify-center gap-1.5 hover:bg-[#00d4b7]"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      {t.whatsappBtn}
                    </a>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => (onContactCompany ? onContactCompany(comp) : onSelectCompany(comp))}
                    className="col-span-2 min-h-[42px] rounded-xl bg-[#00C2A8] text-[#0A2A5E] text-xs font-extrabold flex items-center justify-center gap-1.5 hover:bg-[#00d4b7]"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    {tx(lang, 'Contacter via la plateforme', 'Solola na NAYOPRO', 'Contact via platform', 'Wasiliana kupitia NAYOPRO')}
                  </button>
                )}
                {onContactCompany && (
                  <button
                    type="button"
                    onClick={() => onContactCompany(comp)}
                    className="min-h-[42px] rounded-xl bg-[#FFC107] text-[#0A2A5E] text-xs font-extrabold flex items-center justify-center gap-1 hover:bg-[#ffca2c]"
                  >
                    <MessageSquareText className="w-3.5 h-3.5" />
                    {tx(lang, 'Message', 'Sango', 'Message', 'Ujumbe')}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onOpenMarket}
                  className="min-h-[42px] rounded-xl bg-slate-100 text-[#0A2A5E] text-xs font-bold flex items-center justify-center gap-1 hover:bg-slate-200"
                >
                  <ShoppingBag className="w-3.5 h-3.5 text-[#00C2A8]" />
                  {tx(lang, 'Produits', 'Biloko', 'Products', 'Bidhaa')}
                </button>
                <button
                  type="button"
                  onClick={onOpenJobs}
                  className="min-h-[42px] rounded-xl bg-[#00C2A8]/15 text-[#0A2A5E] text-xs font-bold flex items-center justify-center gap-1 hover:bg-[#00C2A8]/25"
                >
                  <Briefcase className="w-3.5 h-3.5" />
                  {tx(lang, 'Emplois', 'Misala', 'Jobs', 'Ajira')}
                </button>
              </div>
            </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
