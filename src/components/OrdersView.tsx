import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  ClipboardList,
  CreditCard,
  FileText,
  MessageCircle,
  MessageSquareText,
  Package,
  Phone,
  Star,
} from 'lucide-react';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import { api, buildWhatsAppLink } from '../lib/api.ts';
import { MultiPrice, useCurrency } from '../lib/currency.tsx';
import { formatHeureCongo } from '../lib/firestoreSync.ts';
import { fieldErrorClass, FieldErrorText, focusAndShakeField } from '../lib/formValidation.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import type {
  InvoiceRecord,
  JobApplication,
  MaterialOrder,
  QuoteRequest,
  SiteSettings,
  UserAccount,
} from '../types.ts';
import { InvoiceModal } from './InvoiceModal.tsx';

interface OrdersViewProps {
  currentUser: UserAccount | null;
  siteSettings?: SiteSettings;
  onRequireAuth: () => void;
  onOpenSearch: () => void;
  onOpenConversations?: () => void;
  onOpenSos?: () => void;
}

export const OrdersView: React.FC<OrdersViewProps> = ({
  currentUser,
  siteSettings,
  onRequireAuth,
  onOpenSearch,
  onOpenConversations,
  onOpenSos,
}) => {
  const { lang } = useLanguage();
  const { currency, rates } = useCurrency();
  const [quotes, setQuotes] = useState<QuoteRequest[]>([]);
  const [materialOrders, setMaterialOrders] = useState<MaterialOrder[]>([]);
  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [invoices, setInvoices] = useState<InvoiceRecord[]>([]);
  const [loading, setLoading] = useState(false);

  const [selectedInvoice, setSelectedInvoice] = useState<InvoiceRecord | null>(null);
  const [paymentChoiceByQuote, setPaymentChoiceByQuote] = useState<Record<string, string>>({});
  const [negotiateNoteByProp, setNegotiateNoteByProp] = useState<Record<string, string>>({});
  const [decisionLoadingId, setDecisionLoadingId] = useState<string | null>(null);
  const [decisionFeedback, setDecisionFeedback] = useState<string | null>(null);
  const [phase2PayQuoteId, setPhase2PayQuoteId] = useState<string | null>(null);

  const [reviewingQuote, setReviewingQuote] = useState<QuoteRequest | null>(null);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [reviewSentId, setReviewSentId] = useState<string | null>(null);
  const { isLocked, runLocked } = useActionLock();

  const loadAll = async () => {
    if (!currentUser) return;
    setLoading(true);
    try {
      const [ordersRes, invRes] = await Promise.all([api.getMyOrders(), api.getMyInvoices()]);
      setQuotes(ordersRes.quotes);
      setMaterialOrders(ordersRes.materialOrders);
      setApplications(ordersRes.applications);
      setInvoices(invRes.invoices);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  const handleDecision = async (
    quoteId: string,
    decision: 'ACCEPTER' | 'REFUSER' | 'NEGOCIER'
  ) => {
    await runLocked(`quote-decision-${quoteId}-${decision}`, async () => {
      setDecisionLoadingId(quoteId);
      setDecisionFeedback(null);
      try {
        const res = await api.clientQuoteDecision(quoteId, {
          decision,
          negotiationNote: negotiateNoteByProp[quoteId],
          paymentMethod: paymentChoiceByQuote[quoteId] || 'M-Pesa',
        });
        setQuotes((prev) => prev.map((q) => (q.id === quoteId ? res.quote : q)));
        if (res.invoice) {
          setInvoices((prev) => [res.invoice!, ...prev]);
          setSelectedInvoice(res.invoice);
          setDecisionFeedback(
            tx(
              lang,
              `Devis accepté ! Facture officielle ${res.invoice.invoiceNumber} générée.`,
              `Devis endimami ! Fakitire ya NAYO ${res.invoice.invoiceNumber} esalemi.`,
              `Quote accepted! Official invoice ${res.invoice.invoiceNumber} generated.`,
              `Nukuu imekubaliwa! Ankara rasmi ${res.invoice.invoiceNumber} imetolewa.`
            )
          );
        } else {
          setDecisionFeedback(
            decision === 'REFUSER'
              ? tx(lang, 'Proposition refusée.', 'Likanisi eboyami.', 'Proposal declined.', 'Pendekezo limekataliwa.')
              : tx(lang, 'Contre-proposition envoyée à l’expert.', 'Ntalo ya sika etindami epai ya mosalisi.', 'Counter-offer sent to the expert.', 'Pendekezo mbadala limetumwa kwa mtaalamu.')
          );
        }
      } catch (err) {
        setDecisionFeedback(
          err instanceof Error
            ? err.message
            : tx(lang, 'Erreur décision devis.', 'Libunga na ekateli ya devis.', 'Quote decision error.', 'Hitilafu ya uamuzi wa nukuu.')
        );
      } finally {
        setDecisionLoadingId(null);
      }
    });
  };

  const handleLeaveReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingQuote) return;
    if (comment.trim().length < 3) {
      setReviewError(
        tx(lang, 'Veuillez écrire votre avis (min. 3 caractères).', 'Koma likanisi na yo (ata makomi 3).', 'Please write your review (min. 3 chars).', 'Tafadhali andika maoni yako (angalau herufi 3).')
      );
      focusAndShakeField('orders-review-comment');
      return;
    }
    setReviewError('');
    await runLocked('orders-leave-review', async () => {
      await api.createReview({
        providerId: reviewingQuote.providerId,
        rating,
        comment: comment.trim(),
      });
      setReviewSentId(reviewingQuote.id);
      setDecisionFeedback(
        tx(
          lang,
          `Note ${rating}/5 ★ publiée pour ${reviewingQuote.providerName} - ${formatHeureCongo()}`,
          `Likanisi ${rating}/5 ★ etyami mpo na ${reviewingQuote.providerName} - ${formatHeureCongo()}`,
          `Rating ${rating}/5 ★ published for ${reviewingQuote.providerName} - ${formatHeureCongo()}`,
          `Alama ${rating}/5 ★ imechapishwa kwa ${reviewingQuote.providerName} - ${formatHeureCongo()}`
        )
      );
      setReviewingQuote(null);
      setComment('');
    });
  };

  if (!currentUser) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-[#071A3E]/10 text-[#071A3E] flex items-center justify-center mx-auto">
            <ClipboardList className="w-7 h-7" />
          </div>
          <h1 className="font-display font-bold text-xl text-[#071A3E]">
            {tx(lang, 'Suivez vos devis, commandes & factures', 'Landá ba-devis, komande & fakitire na yo', 'Track your quotes, orders & invoices', 'Fuatilia nukuu, oda na ankara zako')}
          </h1>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {tx(
              lang,
              'Connectez-vous ou inscrivez-vous pour comparer vos devis reçus et accéder à vos factures officielles NAYO-FAC.',
              'Kɔtá to komisa nkombo mpo na kokokanisa ba-devis mpe komona bafakitire na yo ya NAYO-FAC.',
              'Sign in or register to compare received quotes and access your official NAYO-FAC invoices.',
              'Ingia au jisajili ili kulinganisha nukuu ulizopokea na kuona ankara zako rasmi za NAYO-FAC.'
            )}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onRequireAuth}
              className="px-6 py-3 rounded-xl bg-[#071A3E] text-white text-sm font-bold"
            >
              {tx(lang, 'Entrer avec mon Code NAYOPRO', 'Kɔtá na Kode na ngai ya NAYOPRO', 'Sign in with my NAYOPRO Code', 'Ingia kwa Nambari yangu ya NAYOPRO')}
            </button>
            {onOpenSos && (
              <button
                type="button"
                onClick={onOpenSos}
                className="inline-flex items-center gap-1.5 px-5 py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-extrabold"
              >
                <AlertTriangle className="w-4 h-4" />
                {tx(lang, 'SOS URGENCE', 'SOS NOKINOKI', 'SOS EMERGENCY', 'SOS DHARURA')}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-4 lg:px-8 py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display font-bold text-2xl text-[#071A3E]">
            {tx(lang, 'Mes Devis, Commandes & Factures', 'Ba-Devis, Komande & Fakitire na ngai', 'My Quotes, Orders & Invoices', 'Nukuu, Oda na Ankara Zangu')}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            {tx(
              lang,
              'Comparez les devis NAYO-DEV, validez et téléchargez vos factures officielles NAYO-FAC',
              'Kokanisa ba-devis NAYO-DEV, ndima mpe kamatá bafakitire na yo ya NAYO-FAC',
              'Compare NAYO-DEV quotes, approve and download your official NAYO-FAC invoices',
              'Linganisha nukuu za NAYO-DEV, idhinisha na pakua ankara zako rasmi za NAYO-FAC'
            )}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start">
          {onOpenSos && (
            <button
              type="button"
              onClick={onOpenSos}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-red-600 text-white text-xs font-extrabold whitespace-nowrap hover:bg-red-700"
            >
              <AlertTriangle className="w-4 h-4" />
              {tx(lang, 'SOS - J’AI UN PROBLÈME', 'SOS - NAZALI NA LIKAMBO', 'SOS - I HAVE A PROBLEM', 'SOS - NINA TATIZO')}
            </button>
          )}
          {onOpenConversations && (
            <button
              type="button"
              onClick={onOpenConversations}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#071A3E] text-white text-xs font-bold whitespace-nowrap"
            >
              <MessageSquareText className="w-4 h-4 text-[#00C2A8]" />
              {tx(lang, 'Mes Discussions', 'Masolo na ngai', 'My Chats', 'Mazungumzo Yangu')}
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSearch}
            className="px-4 py-2.5 rounded-xl bg-[#00C2A8] text-[#071A3E] text-xs font-extrabold whitespace-nowrap"
          >
            {tx(lang, '+ Nouvelle demande', '+ Bosɛngi ya sika', '+ New request', '+ Ombi jipya')}
          </button>
        </div>
      </div>

      {decisionFeedback && (
        <div className="p-3.5 rounded-2xl bg-[#00C2A8]/15 border border-[#00C2A8] text-xs font-bold text-[#071A3E] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-[#00C2A8] shrink-0" />
          <span>{decisionFeedback}</span>
        </div>
      )}

      {loading && (
        <p className="text-sm text-slate-500">
          {tx(lang, 'Chargement de votre historique...', 'Ezali koluka misala na yo...', 'Loading your history...', 'Inapakia historia yako...')}
        </p>
      )}

      {/* MES FACTURES OFFICIELLES NAYO-FAC */}
      <section className="space-y-3">
        <h2 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
          <FileText className="w-4 h-4 text-[#00C2A8]" />
          {tx(lang, 'Mes Factures Officielles', 'Bafakitire na ngai ya Leta', 'My Official Invoices', 'Ankara Zangu Rasmi')} ({invoices.length})
        </h2>
        {invoices.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-5 text-xs text-slate-500">
            {tx(
              lang,
              'Aucune facture émise pour le moment. Une facture officielle NAYO-FAC est générée dès que vous acceptez un devis.',
              'Fakitire moko te ebimi nanu. Fakitire ya NAYO-FAC esalemaka ntango ondimi devis.',
              'No invoice issued yet. An official NAYO-FAC invoice is generated as soon as you accept a quote.',
              'Hakuna ankara iliyotolewa bado. Ankara rasmi ya NAYO-FAC hutolewa mara tu unapokubali nukuu.'
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {invoices.map((inv) => (
              <div
                key={inv.id}
                className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono-num font-extrabold text-xs text-[#071A3E]">
                      {inv.invoiceNumber}
                    </span>
                    <span className="text-[11px] font-bold text-emerald-700">
                      · {inv.disputeFlagged ? tx(lang, 'Litige signalé', 'Matata eyébami', 'Dispute flagged', 'Mgogoro umeripotiwa') : tx(lang, 'Officielle', 'Ya solosolo', 'Official', 'Rasmi')}
                    </span>
                  </div>
                  <p className="font-bold text-sm text-slate-900 truncate">{inv.service}</p>
                  <p className="text-xs text-slate-500 truncate">
                    {inv.providerName} ({inv.providerMatricule}) · {inv.paymentMethod}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {tx(lang, 'TVA non applicable', 'TVA ezali te', 'VAT not applicable', 'VAT haihusiki')}
                  </p>
                </div>
                <div className="text-right shrink-0 space-y-2">
                  <MultiPrice amountCdf={inv.amountCdf} size="sm" />
                  <button
                    type="button"
                    onClick={() => setSelectedInvoice(inv)}
                    className="px-3 py-1.5 rounded-xl bg-[#071A3E] text-white text-xs font-bold hover:bg-[#0A2A5E]"
                  >
                    {tx(lang, 'Ouvrir Facture', 'Fungola Fakitire', 'Open Invoice', 'Fungua Ankara')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Demandes de Devis + Comparatif Propositions */}
      <section className="space-y-3">
        <h2 className="font-display font-bold text-base text-[#071A3E]">
          {tx(lang, 'Mes Demandes de Devis', 'Bosɛngi ya ba-Devis na ngai', 'My Quote Requests', 'Maombi Yangu ya Nukuu')} ({quotes.length})
        </h2>
        {quotes.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-500">
            {tx(lang, 'Aucune demande de devis envoyée pour le moment.', 'Bosɛngi ya devis moko te etindami nanu.', 'No quote requests sent yet.', 'Hakuna maombi ya nukuu yaliyotumwa bado.')}
          </div>
        ) : (
          <div className="space-y-4">
            {quotes.map((q) => {
              const linkedInvoice = q.invoiceId
                ? invoices.find((i) => i.id === q.invoiceId)
                : undefined;

              return (
                <div key={q.id} className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-mono-num font-bold text-[#00C2A8]">
                        {q.quoteNumber || `#${q.id}`}
                        {q.urgency ? ` · ${q.urgency}` : ''}
                      </p>
                      <h3 className="font-display font-bold text-base text-slate-900">{q.service}</h3>
                      <p className="text-xs text-slate-500">
                        {tx(lang, 'Expert principal :', 'Mosalisi monene :', 'Main expert:', 'Mtaalamu mkuu:')} {q.providerName} · {q.commune} ({q.address})
                      </p>
                    </div>
                    <span className="text-xs font-bold text-[#071A3E] bg-slate-100 px-3 py-1 rounded-lg">
                      {q.status}
                    </span>
                  </div>

                  {q.problemChecklist && q.problemChecklist.length > 0 && (
                    <p className="text-xs font-medium text-[#071A3E]">
                      {tx(lang, 'Problèmes :', 'Mikakatano :', 'Issues:', 'Matatizo:')} {q.problemChecklist.join(' · ')}
                    </p>
                  )}

                  <p className="text-xs text-slate-600">{q.details}</p>

                  {q.photosDataUrls && q.photosDataUrls.length > 0 && (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {q.photosDataUrls.map((src: string, idx: number) => (
                        <img
                          key={idx}
                          src={src}
                          alt={`Photo ${idx + 1}`}
                          className="w-16 h-16 rounded-xl object-cover border border-slate-200 shrink-0"
                        />
                      ))}
                    </div>
                  )}

                  {/* PROPOSITION REÇUE À COMPARER */}
                  {q.proposal && (
                    <div className="pt-2 border-t border-slate-100 space-y-2.5">
                      <p className="text-xs font-extrabold text-[#071A3E]">
                        {tx(lang, 'Proposition de devis reçue', 'Likanisi ya devis oyo ezwami', 'Quote proposal received', 'Pendekezo la nukuu lililopokelewa')} ({q.proposal.quoteNumber}) :
                      </p>
                      <div className="rounded-xl bg-[#F5F7FB] border border-slate-200 p-3.5 space-y-2.5 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-bold text-[#071A3E]">
                              {q.providerName} {q.providerMatricule ? `(${q.providerMatricule})` : ''}
                            </p>
                            <p className="text-slate-600">
                              {q.proposal.description} · {tx(lang, 'Qté :', 'Motuya :', 'Qty:', 'Idadi:')} {q.proposal.quantity} · {tx(lang, 'Délai :', 'Ntango :', 'Timeline:', 'Muda:')} {q.proposal.estimatedDate}
                            </p>
                          </div>
                          <div className="text-right">
                            <MultiPrice amountCdf={q.proposal.totalCdf} size="sm" />
                            <p className="font-bold text-[#071A3E] mt-0.5">{q.status}</p>
                          </div>
                        </div>

                        {!q.locked && q.status === 'Proposé' && (
                          <div className="space-y-2 pt-1 border-t border-slate-200">
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                value={paymentChoiceByQuote[q.id] || 'M-Pesa'}
                                onChange={(e) =>
                                  setPaymentChoiceByQuote((prev) => ({ ...prev, [q.id]: e.target.value }))
                                }
                                className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold"
                              >
                                <option value="M-Pesa">M-Pesa</option>
                                <option value="Airtel Money">Airtel Money</option>
                                <option value="Orange Money">Orange Money</option>
                                <option value="Espèces">{tx(lang, 'Espèces / Cash', 'Mbongo na maboko / Cash', 'Cash', 'Taslimu')}</option>
                              </select>
                              <button
                                type="button"
                                disabled={decisionLoadingId === q.id || isLocked(`quote-decision-${q.id}-ACCEPTER`)}
                                onClick={() => void handleDecision(q.id, 'ACCEPTER')}
                                className="px-3.5 py-2 rounded-lg bg-[#00C2A8] text-[#071A3E] font-extrabold hover:bg-[#00d4b7] disabled:opacity-60"
                              >
                                <BusyLabel
                                  busy={isLocked(`quote-decision-${q.id}-ACCEPTER`)}
                                  label={tx(lang, 'J’ACCEPTE & FACTURE', 'NANDIMI & FAKITIRE', 'ACCEPT & INVOICE', 'NAKUBALI & ANKARA')}
                                  loadingText={tx(lang, 'Chargement...', 'Ezali...', 'Loading...', 'Inapakia...')}
                                />
                              </button>
                              <button
                                type="button"
                                onClick={() => setPhase2PayQuoteId((cur) => (cur === q.id ? null : q.id))}
                                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg bg-[#FFC107] text-[#071A3E] font-extrabold hover:bg-[#ffca2c]"
                              >
                                <CreditCard className="w-3.5 h-3.5" />
                                {tx(lang, 'PAYER MAINTENANT (Airtel / Orange / M-Pesa)', 'FUTA SIKOYO (Airtel / Orange / M-Pesa)', 'PAY NOW (Airtel / Orange / M-Pesa)', 'LIPA SASA (Airtel / Orange / M-Pesa)')}
                              </button>
                              <button
                                type="button"
                                disabled={decisionLoadingId === q.id || isLocked(`quote-decision-${q.id}-REFUSER`)}
                                onClick={() => void handleDecision(q.id, 'REFUSER')}
                                className="px-3.5 py-2 rounded-lg bg-red-50 text-red-700 font-bold hover:bg-red-100 disabled:opacity-60"
                              >
                                <BusyLabel
                                  busy={isLocked(`quote-decision-${q.id}-REFUSER`)}
                                  label={tx(lang, 'JE REFUSE', 'NABOYI', 'DECLINE', 'NAKATAA')}
                                  loadingText={tx(lang, 'Chargement...', 'Ezali...', 'Loading...', 'Inapakia...')}
                                />
                              </button>
                            </div>
                            {phase2PayQuoteId === q.id && (
                              <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] text-amber-950 font-semibold">
                                {tx(
                                  lang,
                                  'Paiement Mobile Money intégré activable en Phase 2 — en Phase 1, payez directement au prestataire ou cliquez sur « J’ACCEPTE & FACTURE ».',
                                  'Kofuta na Mobile Money ekokɔta na Phase 2 — na Phase 1, futa mbala moko epai ya mosalisi to finá « NANDIMI & FAKITIRE ».',
                                  'Integrated Mobile Money checkout activates in Phase 2 — in Phase 1, pay the provider directly or click "ACCEPT & INVOICE".',
                                  'Malipo ya Mobile Money yatawashwa katika Awamu ya 2 — katika Awamu ya 1, lipa mtoa huduma moja kwa moja au bofya "NAKUBALI & ANKARA".'
                                )}
                              </div>
                            )}
                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={negotiateNoteByProp[q.id] || ''}
                                onChange={(e) =>
                                  setNegotiateNoteByProp((prev) => ({
                                    ...prev,
                                    [q.id]: e.target.value,
                                  }))
                                }
                                placeholder={tx(lang, 'Proposer un prix ou délai (optionnel)...', 'Pesa ntalo to ntango (soki olingi)...', 'Propose a price or timeline (optional)...', 'Pendekeza bei au muda (si lazima)...')}
                                className="flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              />
                              <button
                                type="button"
                                disabled={decisionLoadingId === q.id || isLocked(`quote-decision-${q.id}-NEGOCIER`)}
                                onClick={() => void handleDecision(q.id, 'NEGOCIER')}
                                className="px-3 py-1.5 rounded-lg bg-[#FFC107] text-[#071A3E] font-extrabold shrink-0 disabled:opacity-60"
                              >
                                <BusyLabel
                                  busy={isLocked(`quote-decision-${q.id}-NEGOCIER`)}
                                  label={tx(lang, 'JE NÉGOCIE', 'SOLOLA NTALO', 'NEGOTIATE', 'JADILIANA')}
                                  loadingText={tx(lang, 'Chargement...', 'Ezali...', 'Loading...', 'Inapakia...')}
                                />
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono-num text-slate-500">
                      {tx(lang, 'Date :', 'Mokolo :', 'Date:', 'Tarehe:')} {q.desiredDate} · {tx(lang, 'Budget :', 'Budget :', 'Budget:', 'Bajeti:')} {q.budgetCdf}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      {linkedInvoice && (
                        <button
                          type="button"
                          onClick={() => setSelectedInvoice(linkedInvoice)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#071A3E] text-[#FFC107] font-bold"
                        >
                          <FileText className="w-3.5 h-3.5" />
                          {tx(lang, 'Voir', 'Tala', 'View', 'Ona')} {linkedInvoice.invoiceNumber}
                        </button>
                      )}
                      {reviewSentId === q.id ? (
                        <span className="text-emerald-700 font-semibold">
                          {tx(lang, 'Avis publié !', 'Likanisi etyami !', 'Review published!', 'Maoni yamechapishwa!')}
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setReviewingQuote(q)}
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FFC107]/20 text-[#071A3E] font-bold"
                        >
                          <Star className="w-3.5 h-3.5 fill-[#FFC107] text-[#FFC107]" />
                          {tx(lang, 'Noter 1-5 ★', 'Pesa 1-5 ★', 'Rate 1-5 ★', 'Kadiria 1-5 ★')}
                        </button>
                      )}
                      <a
                        href={`tel:+${BRAND_INFO.phoneRaw}`}
                        onClick={() =>
                          void api.logCall({
                            providerId: q.providerId,
                            targetName: q.providerName,
                            targetMatricule: q.providerMatricule,
                            service: q.service,
                            sourceBlock: 'orders',
                            callerName: currentUser.name,
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white font-bold"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        {tx(lang, 'Appeler', 'Benga', 'Call', 'Piga simu')}
                      </a>
                      <a
                        href={buildWhatsAppLink(
                          tx(
                            lang,
                            `Bonjour NAYOPRO, suivi de ma demande ${q.quoteNumber || q.id} avec ${q.providerName}.`,
                            `Mbote NAYOPRO, bolandi ya bosɛngi na ngai ${q.quoteNumber || q.id} na ${q.providerName}.`,
                            `Hello NAYOPRO, following up on my request ${q.quoteNumber || q.id} with ${q.providerName}.`,
                            `Habari NAYOPRO, ufuatiliaji wa ombi langu ${q.quoteNumber || q.id} na ${q.providerName}.`
                          )
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#071A3E] text-white font-semibold"
                      >
                        <MessageCircle className="w-3.5 h-3.5 text-[#00C2A8]" />
                        WhatsApp {BRAND_INFO.phoneDisplay}
                      </a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Commandes Matériaux */}
      <section className="space-y-3">
        <h2 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
          <Package className="w-4 h-4 text-[#00C2A8]" />
          {tx(lang, 'Commandes Matériaux', 'Komande ya Biloko', 'Material Orders', 'Oda za Vifaa')} ({materialOrders.length})
        </h2>
        {materialOrders.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-500">
            {tx(lang, 'Aucune commande matériaux enregistrée.', 'Komande ya biloko moko te ekomami.', 'No material orders recorded.', 'Hakuna oda za vifaa zilizorekodiwa.')}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {materialOrders.map((ord) => {
              const statusColor =
                ord.status === 'LIVRÉE'
                  ? 'bg-emerald-100 text-emerald-800'
                  : ord.status === 'EN LIVRAISON'
                    ? 'bg-sky-100 text-sky-900'
                    : ord.status === 'EN PRÉPARATION'
                      ? 'bg-[#00C2A8]/20 text-[#071A3E]'
                      : ord.status === 'ANNULÉE'
                        ? 'bg-red-100 text-red-700'
                        : 'bg-amber-100 text-amber-900';
              return (
                <div key={ord.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="font-mono-num text-[11px] font-extrabold px-2 py-0.5 rounded bg-[#071A3E] text-[#FFC107]">
                          {ord.orderNumber || ord.id}
                        </span>
                        <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded ${statusColor}`}>
                          {ord.status}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-sm text-slate-900">{ord.materialName}</h3>
                      <p className="text-xs text-slate-500">
                        {tx(lang, 'Qté :', 'Motuya :', 'Qty:', 'Idadi:')} {ord.quantity} · {ord.province ? `${ord.province} · ` : ''}{ord.commune}
                      </p>
                    </div>
                    <MultiPrice amountCdf={ord.totalCdf} size="sm" className="text-right shrink-0" />
                  </div>

                  {ord.whatsappAlertMessage && (
                    <p className="text-[11px] font-semibold bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-3 py-1.5">
                      {ord.whatsappAlertMessage}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                    <a
                      href={`tel:+${BRAND_INFO.phoneRaw}`}
                      onClick={() =>
                        void api.logCall({
                          targetName: ord.materialName,
                          service: `Commande Matériaux (${ord.orderNumber || ord.id})`,
                          sourceBlock: 'orders_material',
                          callerName: currentUser.name,
                        })
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#071A3E] text-white text-[11px] font-bold"
                    >
                      <Phone className="w-3 h-3 text-[#00C2A8]" />
                      {tx(lang, 'Appeler', 'Benga', 'Call', 'Piga simu')}
                    </a>
                    <a
                      href={buildWhatsAppLink(
                        tx(
                          lang,
                          `Bonjour NAYOPRO, suivi de ma commande matériaux ${ord.orderNumber || ord.id} (${ord.materialName}, statut : ${ord.status}).`,
                          `Mbote NAYOPRO, bolandi ya komande na ngai ya biloko ${ord.orderNumber || ord.id} (${ord.materialName}, ezalela : ${ord.status}).`,
                          `Hello NAYOPRO, following up on my material order ${ord.orderNumber || ord.id} (${ord.materialName}, status: ${ord.status}).`,
                          `Habari NAYOPRO, ufuatiliaji wa oda yangu ya vifaa ${ord.orderNumber || ord.id} (${ord.materialName}, hali: ${ord.status}).`
                        )
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#00C2A8] text-[#071A3E] text-[11px] font-extrabold"
                    >
                      <MessageCircle className="w-3 h-3" />
                      WhatsApp
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Candidatures Emploi & Stages */}
      <section className="space-y-3">
        <h2 className="font-display font-bold text-base text-[#071A3E] flex items-center gap-2">
          <Briefcase className="w-4 h-4 text-[#00C2A8]" />
          {tx(lang, 'Mes Candidatures Emploi & Stages', 'Mikanda na ngai ya Mosala & Stage', 'My Job & Internship Applications', 'Maombi Yangu ya Kazi na Mafunzo')} ({applications.length})
        </h2>
        {applications.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-500">
            {tx(lang, 'Vous n’avez pas encore postulé avec ce compte.', 'Osɛngi nanu mosala na kɔnti oyo te.', 'You have not applied to any jobs with this account yet.', 'Bado hujaomba kazi ukitumia akaunti hii.')}
          </div>
        ) : (
          <div className="space-y-2.5">
            {applications.map((app) => (
              <div key={app.id} className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-3">
                <div>
                  <h3 className="font-display font-bold text-sm text-slate-900">{app.jobTitle}</h3>
                  <p className="text-xs text-slate-500">
                    {app.companyName} · {app.commune}
                  </p>
                </div>
                <span className="text-xs font-bold px-3 py-1 rounded-lg bg-[#00C2A8]/15 text-[#071A3E]">
                  {app.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Modal Facture Officielle */}
      {selectedInvoice && (
        <InvoiceModal
          invoice={selectedInvoice}
          currency={currency}
          exchangeRates={rates}
          siteSettings={siteSettings}
          onClose={() => setSelectedInvoice(null)}
          onUpdated={(updated) => {
            setInvoices((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
            setSelectedInvoice(updated);
          }}
        />
      )}

      {/* Modal avis rapide */}
      {reviewingQuote && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
          <form noValidate onSubmit={handleLeaveReview} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 border border-slate-200 my-auto">
            <h3 className="font-display font-bold text-lg text-[#071A3E]">
              {tx(lang, 'Noter', 'Pesa note na', 'Rate', 'Kadiria')} {reviewingQuote.providerName}
            </h3>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" onClick={() => setRating(n)} className="p-1.5">
                  <Star className={`w-6 h-6 ${n <= rating ? 'fill-[#FFC107] text-[#FFC107]' : 'text-slate-300'}`} />
                </button>
              ))}
            </div>
            <div>
              <textarea
                id="orders-review-comment"
                rows={3}
                value={comment}
                onChange={(e) => {
                  setComment(e.target.value);
                  if (reviewError) setReviewError('');
                }}
                placeholder={tx(lang, 'Votre avis après la prestation...', 'Likanisi na yo nsima ya mosala...', 'Your review after the service...', 'Maoni yako baada ya huduma...')}
                className={fieldErrorClass(Boolean(reviewError), 'w-full rounded-xl border border-slate-300 p-3 text-sm')}
              />
              <FieldErrorText message={reviewError} />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReviewingQuote(null)} className="px-4 py-2 rounded-xl border border-slate-300 text-xs font-bold">
                {tx(lang, 'Annuler', 'Boya', 'Cancel', 'Ghairi')}
              </button>
              <button
                type="submit"
                disabled={isLocked('orders-leave-review')}
                className="px-4 py-2 rounded-xl bg-[#071A3E] text-white text-xs font-bold disabled:opacity-60"
              >
                <BusyLabel
                  busy={isLocked('orders-leave-review')}
                  label={tx(lang, 'Envoyer l’avis', 'Tinda likanisi', 'Submit Review', 'Tuma Maoni')}
                  loadingText={tx(lang, 'Chargement...', 'Ezali...', 'Loading...', 'Inapakia...')}
                />
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
