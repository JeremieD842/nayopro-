import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Copy, CreditCard, Download, FileText, History, Lock, Printer, QrCode, Share2, X } from 'lucide-react';
import { api, buildWhatsAppLink } from '../lib/api.ts';
import { formatPriceInCurrency } from '../lib/currencyMath.ts';
import { fieldErrorClass, FieldErrorText, focusAndShakeField } from '../lib/formValidation.ts';
import { buildOfficialInvoiceHtml, downloadHtmlDocument } from '../lib/invoiceHtml.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import type { CurrencyCode, ExchangeRates, InvoiceRecord, SiteSettings } from '../types.ts';

interface InvoiceModalProps {
  invoice: InvoiceRecord;
  currency: CurrencyCode;
  exchangeRates: ExchangeRates;
  siteSettings?: SiteSettings;
  onClose: () => void;
  onUpdated: (invoice: InvoiceRecord) => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({
  invoice,
  currency,
  exchangeRates,
  siteSettings,
  onClose,
  onUpdated,
}) => {
  const { lang } = useLanguage();
  const dateLocale = lang === 'en' ? 'en-US' : lang === 'sw' ? 'sw-KE' : 'fr-FR';
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [disputeReason, setDisputeReason] = useState('');
  const [disputeError, setDisputeError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [paymentInfoOpen, setPaymentInfoOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [verifyUrl, setVerifyUrl] = useState<string>('');
  const [qrError, setQrError] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const { isLocked, runLocked } = useActionLock();

  const cat = (invoice.invoiceCategory || 'EXPERT').toUpperCase();
  const theme =
    cat === 'VENDEUR'
      ? { primary: '#0F766E', accent: '#F59E0B', badge: 'VENDEUR', title: 'Facture Vente Marchand' }
      : cat === 'FOURNISSEUR'
        ? { primary: '#92400E', accent: '#FBBF24', badge: 'FOURNISSEUR', title: 'Facture Fourniture & Matériaux' }
        : cat === 'ENTREPRISE'
          ? { primary: '#3730A3', accent: '#2DD4BF', badge: 'ENTREPRISE', title: 'Facture Entreprise Officielle' }
          : { primary: '#071A3E', accent: '#00C2A8', badge: 'EXPERT', title: 'Facture Prestation Expert' };

  const isCancelled = invoice.status === 'ANNULEE' || invoice.paymentStatus === 'ANNULEE';
  const isConfirmedPaid = !isCancelled && invoice.paymentStatus === 'PAYEE_CONFIRMEE';
  const paymentStatusLabel = isCancelled
    ? tx(lang, 'ANNULÉE', 'EBOYAMI', 'CANCELLED', 'IMEGHAIRIWA')
    : isConfirmedPaid
      ? tx(lang, 'PAYÉE (CONFIRMÉE)', 'EFUTAMI (ENDIMAMI)', 'PAID (CONFIRMED)', 'IMELIPWA (IMETHIBITISHWA)')
      : tx(lang, 'EN ATTENTE DE PAIEMENT', 'KOZELA KOFUTA', 'PENDING PAYMENT', 'INASUBIRI MALIPO');

  useEffect(() => {
    let active = true;
    setQrError('');
    api
      .getInvoiceQr(invoice.id)
      .then((res) => {
        if (!active) return;
        setQrDataUrl(res.qrDataUrl || '');
        setVerifyUrl(res.verifyUrl || '');
      })
      .catch(() => {
        if (!active) return;
        setQrError(
          tx(
            lang,
            'QR de vérification indisponible hors connexion.',
            'QR ezali te sikoyo.',
            'Verification QR unavailable right now.',
            'QR ya uthibitisho haipatikani sasa.'
          )
        );
      });
    return () => {
      active = false;
    };
  }, [invoice.id, lang]);

  const formattedTotal = formatPriceInCurrency(invoice.amountCdf, currency, exchangeRates);
  const qty = Math.max(1, invoice.quantity || 1);
  const unitPrice = invoice.unitPriceCdf || Math.round(invoice.amountCdf / qty);
  const originalAmountDisplay =
    invoice.originalCurrency && typeof invoice.originalAmount === 'number'
      ? `${invoice.originalAmount.toLocaleString(dateLocale)} ${invoice.originalCurrency}`
      : `${invoice.amountCdf.toLocaleString(dateLocale)} CDF`;
  const rateSourceText =
    invoice.exchangeRateSnapshot && exchangeRates.rateSource === 'admin'
      ? tx(lang, 'Taux validé Admin', 'Taux endimami na Admin', 'Admin-confirmed rate', 'Kiwango kilichothibitishwa na Admin')
      : tx(lang, 'Taux indicatif interne (non officiel)', 'Taux ya kolakisa kaka', 'Internal indicative rate (not official)', 'Kiwango cha ndani cha makadirio');
  const companyName = siteSettings?.invoiceCompanyName || siteSettings?.siteName || 'NAYOPRO RDC';
  const companyAddress =
    siteSettings?.invoiceAddress ||
    tx(
      lang,
      'Kinshasa, République Démocratique du Congo',
      'Kinshasa, Ekolo ya RDC',
      'Kinshasa, Democratic Republic of the Congo',
      'Kinshasa, Jamhuri ya Kidemokrasia ya Kongo'
    );
  const signatureLabel =
    siteSettings?.invoiceSignatureLabel ||
    tx(
      lang,
      'Direction Générale NAYOPRO',
      'Bokambi ya NAYOPRO',
      'NAYOPRO General Management',
      'Uongozi Mkuu wa NAYOPRO'
    );

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadOfficial = () => {
    void runLocked(
      'invoice-download',
      () => {
        const html = buildOfficialInvoiceHtml(invoice, siteSettings, lang, false, qrDataUrl || undefined);
        downloadHtmlDocument(html, `${invoice.invoiceNumber}.html`);
      },
      { minSpinnerMs: 280 }
    );
  };

  const handleCopyInvoice = async () => {
    try {
      await navigator.clipboard.writeText(verifyUrl ? `${shareText}\nVérifier : ${verifyUrl}` : shareText);
      setCopied(true);
      setFeedback(
        tx(lang, 'Facture copiée dans le presse-papiers.', 'Faktire ekopami.', 'Invoice copied to clipboard.', 'Ankara imenakiliwa.')
      );
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setFeedback(
        tx(lang, 'Copie automatique impossible sur ce navigateur.', 'Kokopa ekoki te.', 'Automatic copy unavailable in this browser.', 'Kunakili hakupatikani.')
      );
    }
  };

  const handleDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (disputeReason.trim().length < 4) {
      setDisputeError(
        tx(
          lang,
          'Veuillez décrire le litige (minimum 4 caractères).',
          'Limbola likambo (ata makomi 4).',
          'Please describe the dispute (minimum 4 characters).',
          'Tafadhali eleza mgogoro (angalau herufi 4).'
        )
      );
      focusAndShakeField('invoice-dispute-reason');
      return;
    }
    setDisputeError('');
    await runLocked('invoice-dispute', async () => {
      setSubmitting(true);
      try {
        const res = await api.disputeInvoice(invoice.id, disputeReason.trim());
        onUpdated(res.invoice);
        setDisputeOpen(false);
        setFeedback(
          tx(
            lang,
            'Litige enregistré et transmis immédiatement au Fondateur NAYOPRO.',
            'Likambo ekomami mpe etindami mbala moko epai ya Mokeli ya NAYOPRO.',
            'Dispute recorded and sent immediately to the NAYOPRO Founder.',
            'Mgogoro umesajiliwa na kutumwa mara moja kwa Mwanzilishi wa NAYOPRO.'
          )
        );
      } catch (err) {
        setFeedback(
          err instanceof Error
            ? err.message
            : tx(
                lang,
                'Erreur lors du signalement.',
                'Libunga ntango ya kotinda liyebisi.',
                'Error while submitting report.',
                'Hitilafu wakati wa kuripoti.'
              )
        );
      } finally {
        setSubmitting(false);
      }
    });
  };

  const shareText = tx(
    lang,
    `Facture Officielle ${companyName} ${invoice.invoiceNumber} — Prestataire : ${invoice.providerName} (${invoice.providerMatricule}) · Client : ${invoice.clientName} (${invoice.clientMatricule}) · Service : ${invoice.service} (Qté : ${qty}) · Montant Total : ${formattedTotal} — TVA non applicable · Paiement : ${invoice.paymentMethod} · www.nayopro.pro`,
    `Faktire ya Leta ${companyName} ${invoice.invoiceNumber} — Mosali : ${invoice.providerName} (${invoice.providerMatricule}) · Mosombi : ${invoice.clientName} (${invoice.clientMatricule}) · Mosala : ${invoice.service} (Motango : ${qty}) · Motuya Mobimba : ${formattedTotal} — TVA ezali te · Kofuta : ${invoice.paymentMethod} · www.nayopro.pro`,
    `Official Invoice ${companyName} ${invoice.invoiceNumber} — Provider: ${invoice.providerName} (${invoice.providerMatricule}) · Client: ${invoice.clientName} (${invoice.clientMatricule}) · Service: ${invoice.service} (Qty: ${qty}) · Total Amount: ${formattedTotal} — VAT not applicable · Payment: ${invoice.paymentMethod} · www.nayopro.pro`,
    `Ankara Rasmi ${companyName} ${invoice.invoiceNumber} — Mtoa huduma: ${invoice.providerName} (${invoice.providerMatricule}) · Mteja: ${invoice.clientName} (${invoice.clientMatricule}) · Huduma: ${invoice.service} (Idadi: ${qty}) · Jumla: ${formattedTotal} — Bila VAT · Malipo: ${invoice.paymentMethod} · www.nayopro.pro`
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
      <div className="w-full max-w-2xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden my-auto sm:my-6">
        {/* Top bar avec Logo, Catégorie distincte & Statut réel */}
        <div
          style={{ backgroundColor: theme.primary }}
          className="text-white px-6 py-4 flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-3">
            {siteSettings?.logoDataUrl ? (
              <img
                src={siteSettings.logoDataUrl}
                alt={companyName}
                className="w-11 h-11 rounded-xl object-contain bg-white p-1 shrink-0"
              />
            ) : (
              <div
                style={{ backgroundColor: theme.accent, color: theme.primary }}
                className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              >
                <FileText className="w-5 h-5" />
              </div>
            )}
            <div>
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  style={{ backgroundColor: theme.accent, color: theme.primary }}
                  className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded"
                >
                  {theme.badge}
                </span>
                <span className="text-[11px] font-bold uppercase tracking-wider text-white/90">
                  {companyName} · {theme.title}
                </span>
              </div>
              <div className="font-mono-num text-lg font-extrabold">{invoice.invoiceNumber}</div>
              <div className="text-[10px] text-white/80">{companyAddress}</div>
            </div>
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

        <div className="p-6 space-y-5">
          {feedback && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 rounded-xl px-4 py-2.5 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              <span>{feedback}</span>
            </div>
          )}

          {/* Parties */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200">
              <div className="text-[11px] font-bold uppercase text-slate-400">
                {tx(lang, 'Prestataire / Vendeur', 'Mosali / Moteki', 'Provider / Seller', 'Mtoa huduma / Muuzaji')}
              </div>
              <div className="font-extrabold text-slate-900 text-sm mt-0.5">{invoice.providerName}</div>
              <div className="font-mono-num font-bold text-[#0A2A5E] mt-0.5">
                {invoice.providerMatricule}
              </div>
              {invoice.providerPhone && <div className="text-slate-600 mt-0.5">{invoice.providerPhone}</div>}
            </div>
            <div className="bg-slate-50 rounded-2xl p-3.5 border border-slate-200">
              <div className="text-[11px] font-bold uppercase text-slate-400">
                {tx(lang, 'Client', 'Mosombi', 'Client', 'Mteja')}
              </div>
              <div className="font-extrabold text-slate-900 text-sm mt-0.5">{invoice.clientName}</div>
              <div className="font-mono-num font-bold text-[#0A2A5E] mt-0.5">
                {invoice.clientMatricule}
              </div>
              {invoice.clientPhone && <div className="text-slate-600 mt-0.5">{invoice.clientPhone}</div>}
            </div>
          </div>

          {/* Service & Montant détaillé (Qté x Prix unitaire) */}
          <div className="rounded-2xl border border-slate-200 p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-extrabold text-[#071A3E]">{invoice.service}</span>
              <span className="text-xs font-bold text-slate-500">
                {tx(lang, 'Émise le', 'Ebimisami na', 'Issued on', 'Imetolewa tarehe')}{' '}
                {new Date(invoice.createdAt).toLocaleDateString(dateLocale)} · {invoice.paymentMethod}
              </span>
            </div>
            <p className="text-xs text-slate-600">{invoice.description}</p>
            {Array.isArray(invoice.items) && invoice.items.length > 0 ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 overflow-hidden text-xs">
                <div className="grid grid-cols-12 gap-2 px-3 py-1.5 bg-slate-100 text-[10px] font-bold uppercase text-slate-500">
                  <span className="col-span-6">{tx(lang, 'Désignation', 'Nkombo', 'Item', 'Kipengee')}</span>
                  <span className="col-span-2 text-right">{tx(lang, 'Qté', 'Qté', 'Qty', 'Idadi')}</span>
                  <span className="col-span-2 text-right">{tx(lang, 'P.U.', 'P.U.', 'Unit', 'Bei')}</span>
                  <span className="col-span-2 text-right">{tx(lang, 'Total', 'Mobimba', 'Total', 'Jumla')}</span>
                </div>
                {invoice.items.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 px-3 py-2 border-t border-slate-200/70">
                    <span className="col-span-6 font-bold text-slate-800">{item.label}</span>
                    <span className="col-span-2 text-right font-mono-num">{item.quantity}</span>
                    <span className="col-span-2 text-right font-mono-num">{Number(item.unitPrice).toLocaleString(dateLocale)}</span>
                    <span className="col-span-2 text-right font-mono-num font-bold">{Number(item.total).toLocaleString(dateLocale)}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    {tx(lang, 'Quantité', 'Motango', 'Quantity', 'Idadi')}
                  </span>
                  <span className="font-mono-num font-extrabold text-[#071A3E]">{qty}</span>
                </div>
                <div>
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    {tx(lang, 'Prix Unitaire', 'Ntalo ya Moko', 'Unit Price', 'Bei ya Kimoja')}
                  </span>
                  <span className="font-mono-num font-extrabold text-[#071A3E]">
                    {unitPrice.toLocaleString(dateLocale)} CDF
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] font-bold uppercase text-slate-400 block">
                    {tx(lang, 'Total', 'Mobimba', 'Total', 'Jumla')}
                  </span>
                  <span className="font-mono-num font-extrabold text-[#00A38C]">{formattedTotal}</span>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-slate-50 rounded-xl px-3 py-2 border border-slate-200">
              <span className="text-slate-600">
                <strong>{tx(lang, 'Montant d’origine :', 'Motuya ya liboso :', 'Original amount:', 'Kiasi cha awali:')}</strong>{' '}
                <span className="font-mono-num font-bold text-slate-900">{originalAmountDisplay}</span> · {rateSourceText}
              </span>
              <span
                className={`font-extrabold uppercase px-2 py-0.5 rounded text-[10px] ${
                  isCancelled
                    ? 'bg-rose-100 text-rose-800'
                    : isConfirmedPaid
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-amber-100 text-amber-800'
                }`}
              >
                {paymentStatusLabel}
              </span>
            </div>

            <div className="pt-2 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-base sm:text-lg font-extrabold text-[#071A3E] font-mono-num">
                  {tx(lang, 'Montant Total :', 'Motuya Mobimba :', 'Total Amount:', 'Jumla ya Kiasi:')} {formattedTotal} —{' '}
                  {tx(lang, 'TVA non applicable', 'TVA ezali te', 'VAT not applicable', 'Bila VAT')}
                </div>
                <div className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 mt-0.5">
                  <Lock className="w-3.5 h-3.5 text-[#00C2A8]" />
                  {tx(
                    lang,
                    'Référence créée côté serveur · Montant protégé',
                    'Nimero esalami na serveur · Motuya ebatelami',
                    'Server-issued reference · Protected amount',
                    'Nambari imeundwa na seva · Kiasi kimelindwa'
                  )}
                </div>
                {invoice.verificationCode && (
                  <div className="text-[11px] text-slate-600 mt-0.5 font-mono-num">
                    {tx(lang, 'Code de vérification :', 'Code ya kotala :', 'Verification code:', 'Msimbo wa uthibitisho:')}{' '}
                    <strong>{invoice.verificationCode}</strong>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 shrink-0">
                {/* QR de vérification */}
                <div className="text-center">
                  {qrDataUrl ? (
                    <img
                      src={qrDataUrl}
                      alt={tx(lang, 'QR de vérification', 'QR ya kotala', 'Verification QR', 'QR ya uthibitisho')}
                      className="w-20 h-20 rounded-xl border border-slate-200 p-1 bg-white mx-auto"
                    />
                  ) : (
                    <div className="w-20 h-20 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex flex-col items-center justify-center text-slate-400 text-[9px] p-1">
                      <QrCode className="w-5 h-5 mb-0.5" />
                      <span>{qrError ? 'Indispo.' : 'QR...'}</span>
                    </div>
                  )}
                  <p className="text-[9px] font-semibold text-slate-500 max-w-[100px] leading-tight mt-1">
                    {tx(lang, 'Le QR seul n’est pas une preuve.', 'QR moko ekoki te.', 'QR alone is not proof.', 'QR pekee si ushahidi.')}
                  </p>
                </div>

                {/* Cachet Officiel + Signature (statut réel) */}
                <div className="text-center shrink-0">
                  {siteSettings?.invoiceStampDataUrl ? (
                    <img
                      src={siteSettings.invoiceStampDataUrl}
                      alt={tx(lang, 'Cachet Officiel', 'Kashe ya Leta', 'Official Stamp', 'Muhuri Rasmi')}
                      className="h-14 w-auto mx-auto object-contain"
                    />
                  ) : (
                    <div
                      style={{ borderColor: theme.primary, color: theme.primary }}
                      className="inline-block border-2 rounded-xl px-2.5 py-1.5 text-[9px] font-extrabold uppercase tracking-wider -rotate-2"
                    >
                      {tx(lang, 'CACHET OFFICIEL', 'KASHE YA LETA', 'OFFICIAL STAMP', 'MUHURI RASMI')}
                      <span
                        className={`block mt-0.5 ${
                          isCancelled ? 'text-rose-700' : isConfirmedPaid ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {paymentStatusLabel}
                      </span>
                    </div>
                  )}
                  <p className="text-[10px] font-bold text-slate-500 mt-1">{signatureLabel}</p>
                </div>
              </div>
            </div>
          </div>

          {/* Historique des corrections / annulations */}
          {Array.isArray(invoice.history) && invoice.history.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-3.5 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-extrabold text-slate-700">
                <History className="w-4 h-4 text-slate-500" />
                {tx(lang, 'Historique d’audit de la facture', 'Lisolo ya faktire', 'Invoice Audit History', 'Historia ya Ankara')}
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto">
                {invoice.history.map((entry, idx) => (
                  <div key={entry.id || idx} className="flex flex-wrap items-center justify-between gap-2 text-[11px] bg-white rounded-lg px-2.5 py-1.5 border border-slate-200/70">
                    <span className="font-bold text-slate-800">{entry.action}</span>
                    <span className="text-slate-600">{entry.note}</span>
                    <span className="text-slate-400 font-mono-num">{new Date(entry.createdAt).toLocaleDateString(dateLocale)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Photos Avant / Après */}
          {(invoice.beforePhotos.length > 0 || invoice.afterPhotos.length > 0) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {invoice.beforePhotos.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-slate-500 mb-1.5">
                    {tx(lang, 'Photos Avant', 'Bafoto Liboso', 'Before Photos', 'Picha Kabla')}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {invoice.beforePhotos.map((p, idx) => (
                      <img
                        key={idx}
                        src={p}
                        alt={tx(lang, 'Avant', 'Liboso', 'Before', 'Kabla')}
                        className="h-16 w-full object-cover rounded-xl"
                      />
                    ))}
                  </div>
                </div>
              )}
              {invoice.afterPhotos.length > 0 && (
                <div>
                  <div className="text-[11px] font-bold text-slate-500 mb-1.5">
                    {tx(lang, 'Photos Après', 'Bafoto Sima', 'After Photos', 'Picha Baada')}
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {invoice.afterPhotos.map((p, idx) => (
                      <img
                        key={idx}
                        src={p}
                        alt={tx(lang, 'Après', 'Sima', 'After', 'Baada')}
                        className="h-16 w-full object-cover rounded-xl"
                      />
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {invoice.disputeFlagged && (
            <div className="bg-rose-50 border border-rose-200 rounded-2xl p-3 text-xs text-rose-900">
              <strong>{tx(lang, 'Litige signalé :', 'Likambo eyebisami :', 'Dispute reported:', 'Mgogoro umeripotiwa:')}</strong>{' '}
              {invoice.disputeReason}
            </div>
          )}

          {disputeOpen && (
            <form noValidate onSubmit={handleDispute} className="bg-rose-50 border border-rose-200 rounded-2xl p-4 space-y-2.5">
              <div className="text-xs font-extrabold text-rose-900">
                {tx(
                  lang,
                  'Signaler un litige sur cette facture',
                  'Yebisa likambo mpo na faktire oyo',
                  'Report a dispute on this invoice',
                  'Ripoti mgogoro kuhusu ankara hii'
                )}
              </div>
              <div>
                <textarea
                  id="invoice-dispute-reason"
                  rows={2}
                  value={disputeReason}
                  onChange={(e) => {
                    setDisputeReason(e.target.value);
                    if (disputeError) setDisputeError('');
                  }}
                  placeholder={tx(
                    lang,
                    'Décrivez le problème constaté (travail incomplet, montant non respecté...)...',
                    'Limbola likambo omoni (mosala esili te, ntalo etosami te...)...',
                    'Describe the issue observed (incomplete work, incorrect amount...)...',
                    'Eleza tatizo lililoonekana (kazi haijakamilika, kiasi hakikuzingatiwa...)...'
                  )}
                  className={fieldErrorClass(Boolean(disputeError), 'w-full rounded-xl border border-rose-200 bg-white p-2.5 text-xs')}
                />
                <FieldErrorText message={disputeError} />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setDisputeOpen(false)}
                  className="px-3 py-1.5 text-xs font-bold text-slate-600"
                >
                  {tx(lang, 'Annuler', 'Tika', 'Cancel', 'Ghairi')}
                </button>
                <button
                  type="submit"
                  disabled={submitting || isLocked('invoice-dispute')}
                  className="px-4 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-extrabold disabled:opacity-60"
                >
                  <BusyLabel
                    busy={submitting || isLocked('invoice-dispute')}
                    label={tx(lang, 'Confirmer le litige', 'Ndima likambo', 'Confirm Dispute', 'Thibitisha Mgogoro')}
                    loadingText={tx(lang, 'Chargement...', 'Ezali kotinda...', 'Loading...', 'Inapakia...')}
                  />
                </button>
              </div>
            </form>
          )}

          {paymentInfoOpen && (
            <div className="bg-amber-50 border border-amber-200 rounded-2xl p-3.5 text-xs text-amber-950 space-y-1">
              <div className="font-extrabold">
                {tx(
                  lang,
                  'Paiement Mobile Money (Phase 2 prête) : Airtel Money / Orange Money / M-Pesa',
                  'Kofuta na Mobile Money (Etape 2 ebongisami) : Airtel Money / Orange Money / M-Pesa',
                  'Mobile Money Payment (Phase 2 ready): Airtel Money / Orange Money / M-Pesa',
                  'Malipo ya Mobile Money (Awamu ya 2 tayari): Airtel Money / Orange Money / M-Pesa'
                )}
              </div>
              <p>
                {tx(
                  lang,
                  'Paiement Mobile Money intégré activable en Phase 2 — en Phase 1, payez directement au prestataire ou confirmez avec le code reçu.',
                  'Kofuta na Mobile Money ekofungwama na Etape 2 — na Etape 1, futa mbala moko na mosali to ndima na kode ozwaki.',
                  'Integrated Mobile Money payment activates in Phase 2 — in Phase 1, pay the provider directly or confirm with the received code.',
                  'Malipo ya Mobile Money yatawashwa Awamu ya 2 — katika Awamu ya 1, lipa moja kwa moja kwa mtoa huduma au thibitisha kwa msimbo uliopokea.'
                )}
              </p>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setDisputeOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs font-extrabold text-rose-600 hover:bg-rose-50 px-3 py-2 rounded-xl"
            >
              <AlertTriangle className="w-4 h-4" />
              {tx(lang, 'Signaler un Litige', 'Yebisa Likambo', 'Report a Dispute', 'Ripoti Mgogoro')}
            </button>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPaymentInfoOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 bg-[#FFC107] hover:bg-[#ffca2c] text-[#071A3E] text-xs font-extrabold px-3.5 py-2.5 rounded-xl"
              >
                <CreditCard className="w-4 h-4" />
                {tx(lang, 'PAYER MAINTENANT', 'FUTA SIKOYO', 'PAY NOW', 'LIPA SASA')}
              </button>
              <button
                type="button"
                disabled={isLocked('invoice-download')}
                onClick={handleDownloadOfficial}
                className="inline-flex items-center gap-1.5 bg-[#071A3E] hover:bg-[#0A2A5E] text-white text-xs font-extrabold px-4 py-2.5 rounded-xl disabled:opacity-60"
              >
                <BusyLabel
                  busy={isLocked('invoice-download')}
                  label={tx(lang, 'Télécharger Facture', 'Zwa Faktire', 'Download Invoice', 'Pakua Ankara')}
                  loadingText={tx(lang, 'Chargement...', 'Ezali kokamata...', 'Loading...', 'Inapakia...')}
                  icon={<Download className="w-4 h-4 text-[#00C2A8]" />}
                />
              </button>
              <button
                type="button"
                onClick={() => void handleCopyInvoice()}
                className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold px-3.5 py-2.5 rounded-xl"
              >
                <Copy className="w-4 h-4" />
                {copied
                  ? tx(lang, 'Copiée !', 'Ekopami!', 'Copied!', 'Imenakiliwa!')
                  : tx(lang, 'Copier', 'Kopa', 'Copy', 'Nakili')}
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-extrabold px-4 py-2.5 rounded-xl"
              >
                <Printer className="w-4 h-4" />{' '}
                {tx(lang, 'Imprimer / PDF', 'Nyata / PDF', 'Print / PDF', 'Chapisha / PDF')}
              </button>
              <a
                href={buildWhatsAppLink(verifyUrl ? `${shareText}\nVérifier : ${verifyUrl}` : shareText, invoice.clientPhone || invoice.providerPhone)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 bg-[#00C2A8] hover:bg-[#00b098] text-[#071A3E] text-xs font-extrabold px-4 py-2.5 rounded-xl"
              >
                <Share2 className="w-4 h-4" /> WhatsApp
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
