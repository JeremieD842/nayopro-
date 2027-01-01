import { tx } from './i18n.tsx';
import { sanitizeSafeImageSrc } from './security.ts';
import type { AppLanguage, InvoiceRecord, QuoteRequest, SiteSettings } from '../types.ts';

function esc(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildOfficialInvoiceHtml(
  invoice: InvoiceRecord,
  settings?: Partial<SiteSettings>,
  lang: AppLanguage = 'fr',
  isQuote = false,
  qrDataUrl?: string
): string {
  const companyName = settings?.invoiceCompanyName || settings?.siteName || 'NAYOPRO RDC';
  const companyAddress = settings?.invoiceAddress || 'Kinshasa, RDC';
  const companyWhatsapp = settings?.invoiceWhatsapp || settings?.supportWhatsapp || '+243 821 338 794';
  const signatureLabel = settings?.invoiceSignatureLabel || 'Direction NAYOPRO';
  const qty = Math.max(1, invoice.quantity || 1);
  const unitPrice = invoice.unitPriceCdf || Math.round(invoice.amountCdf / qty);
  const locale = lang === 'en' ? 'en-US' : lang === 'sw' ? 'sw-KE' : 'fr-FR';
  const dateLabel = new Date(invoice.createdAt).toLocaleDateString(locale, {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });

  const cat = (invoice.invoiceCategory || 'EXPERT').toUpperCase();
  const theme =
    cat === 'VENDEUR'
      ? { primary: '#0F766E', accent: '#F59E0B', badge: 'VENDEUR', title: 'Facture Vente Marchand' }
      : cat === 'FOURNISSEUR'
        ? { primary: '#92400E', accent: '#FBBF24', badge: 'FOURNISSEUR', title: 'Facture Fourniture & Matériaux' }
        : cat === 'ENTREPRISE'
          ? { primary: '#3730A3', accent: '#2DD4BF', badge: 'ENTREPRISE', title: 'Facture Entreprise Officielle' }
          : { primary: '#071A3E', accent: '#00C2A8', badge: 'EXPERT', title: 'Facture Prestation Expert' };

  const docTypeLabel = isQuote
    ? tx(lang, 'Devis Officiel NAYOPRO', 'Devis ya Solosolo NAYOPRO', 'Official NAYOPRO Quote', 'Nukuu Rasmi ya NAYOPRO')
    : `${theme.title} · ${theme.badge}`;

  const isCancelled = invoice.status === 'ANNULEE' || invoice.paymentStatus === 'ANNULEE';
  const isConfirmedPaid = !isCancelled && invoice.paymentStatus === 'PAYEE_CONFIRMEE';
  const realStatusLabel = isQuote
    ? tx(lang, 'DEVIS PROPOSITION', 'DEVIS', 'QUOTE PROPOSAL', 'NUKUU')
    : isCancelled
      ? tx(lang, 'FACTURE ANNULÉE', 'FAKTIRE EBOYAMI', 'CANCELLED INVOICE', 'ANKARA IMEGHAIRIWA')
      : isConfirmedPaid
        ? tx(lang, 'PAYÉE (CONFIRMÉE)', 'EFUTAMI (ENDIMAMI)', 'PAID (CONFIRMED)', 'IMELIPWA (IMETHIBITISHWA)')
        : tx(lang, 'EN ATTENTE DE PAIEMENT', 'KOZELA KOFUTA', 'PENDING PAYMENT', 'INASUBIRI MALIPO');

  const statusColor = isCancelled ? '#be123c' : isConfirmedPaid ? '#047857' : '#b45309';

  const safeLogoSrc = sanitizeSafeImageSrc(settings?.logoDataUrl);
  const logoBlock = safeLogoSrc
    ? `<img src="${esc(safeLogoSrc)}" alt="Logo ${esc(companyName)}" style="height:64px;width:64px;object-fit:contain;border-radius:14px;border:1px solid #cbd5e1;padding:4px;background:#fff;" />`
    : `<div style="height:64px;width:64px;border-radius:14px;background:${theme.primary};color:${theme.accent};display:flex;align-items:center;justify-content:center;font-weight:900;font-size:28px;border:2px solid ${theme.accent};">N</div>`;

  const stampTitle = tx(lang, 'CACHET OFFICIEL', 'KASHɛ YA LETA', 'OFFICIAL STAMP', 'MUHURI RASMI');
  const safeStampSrc = sanitizeSafeImageSrc(settings?.invoiceStampDataUrl);
  const stampBlock = safeStampSrc
    ? `<img src="${esc(safeStampSrc)}" alt="${esc(stampTitle)}" style="max-height:96px;max-width:140px;object-fit:contain;" />`
    : `<div style="display:inline-block;border:3px solid ${theme.primary};border-radius:14px;padding:8px 16px;color:${theme.primary};font-weight:900;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;transform:rotate(-4deg);">${esc(stampTitle)}<br/>${esc(companyName)}<br/><span style="color:${statusColor};">${esc(realStatusLabel)}</span></div>`;

  const safeQrSrc = sanitizeSafeImageSrc(qrDataUrl);
  const qrBlock = safeQrSrc
    ? `<div style="text-align:center;"><img src="${esc(safeQrSrc)}" alt="QR" style="width:92px;height:92px;border:1px solid #cbd5e1;border-radius:10px;padding:4px;background:#fff;" /><div style="font-size:9px;color:#475569;max-width:120px;margin-top:4px;">${esc(tx(lang, 'Le QR seul n’est pas une preuve.', 'QR moko ekoki te.', 'QR alone is not proof.', 'QR pekee si ushahidi.'))}</div></div>`
    : '';

  const lineItems = Array.isArray(invoice.items) && invoice.items.length > 0
    ? invoice.items
        .map(
          (item) => `<tr>
            <td><strong>${esc(item.label)}</strong></td>
            <td class="num">${esc(item.quantity)}</td>
            <td class="num">${Number(item.unitPrice).toLocaleString('fr-FR')} CDF</td>
            <td class="num">${Number(item.total).toLocaleString('fr-FR')} CDF</td>
          </tr>`
        )
        .join('')
    : `<tr>
        <td>
          <strong>${esc(invoice.service)}</strong><br/>
          <span style="color:#475569;font-size:12px;">${esc(invoice.description)}</span>
        </td>
        <td class="num">${qty}</td>
        <td class="num">${unitPrice.toLocaleString('fr-FR')} CDF</td>
        <td class="num">${invoice.amountCdf.toLocaleString('fr-FR')} CDF</td>
      </tr>`;

  const origNote =
    invoice.originalCurrency && invoice.originalAmount
      ? `${invoice.originalAmount.toLocaleString('fr-FR')} ${invoice.originalCurrency}`
      : `${invoice.amountCdf.toLocaleString('fr-FR')} CDF`;
  const rateSourceLabel =
    invoice.exchangeRateSnapshot?.source === 'admin'
      ? tx(lang, 'Taux Admin NAYOpro', 'Taux ya Admin', 'Admin Rate', 'Kiwango cha Msimamizi')
      : tx(lang, 'Taux indicatif (non officiel)', 'Taux ya koyebisa', 'Indicative rate', 'Kiwango cha makadirio');

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8" />
  <title>${esc(docTypeLabel)} ${esc(invoice.invoiceNumber)} - ${esc(companyName)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 0; padding: 28px; color: #0f172a; background: #f8fafc; }
    .sheet { max-width: 820px; margin: 0 auto; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 30px rgba(7,26,62,0.08); }
    .header { background: ${theme.primary}; color: #ffffff; padding: 26px 32px; display: flex; justify-content: space-between; align-items: center; gap: 20px; }
    .brand { display: flex; align-items: center; gap: 16px; }
    .brand-title { font-size: 24px; font-weight: 900; margin: 0; letter-spacing: -0.02em; }
    .brand-sub { font-size: 12px; color: ${theme.accent}; font-weight: 700; margin: 4px 0 0; }
    .doc-meta { text-align: right; }
    .doc-badge { display: inline-block; background: ${theme.accent}; color: #071A3E; font-weight: 900; font-size: 11px; padding: 5px 12px; border-radius: 999px; text-transform: uppercase; letter-spacing: 0.08em; }
    .doc-status { display: inline-block; margin-top: 6px; padding: 3px 10px; border-radius: 8px; background: ${statusColor}; color: #fff; font-size: 10px; font-weight: 800; letter-spacing: 0.06em; }
    .doc-num { font-size: 20px; font-weight: 900; margin: 8px 0 2px; font-family: monospace; }
    .body { padding: 28px 32px; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px; }
    .card { border: 1px solid #e2e8f0; border-radius: 14px; padding: 16px; background: #f8fafc; }
    .card-label { font-size: 11px; font-weight: 800; color: ${theme.primary}; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 6px; }
    .card-name { font-size: 16px; font-weight: 800; color: #071A3E; margin: 0 0 4px; }
    .card-sub { font-size: 12px; color: #475569; margin: 2px 0; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 22px; }
    th { background: ${theme.primary}; color: #fff; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; padding: 11px 14px; text-align: left; }
    td { border-bottom: 1px solid #e2e8f0; padding: 13px 14px; font-size: 13px; color: #1e293b; vertical-align: top; }
    .num { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
    .total-box { display: flex; justify-content: space-between; align-items: center; background: ${theme.primary}; color: #fff; border-radius: 14px; padding: 18px 22px; margin-bottom: 24px; }
    .total-val { font-size: 24px; font-weight: 900; color: ${theme.accent}; }
    .footer-sign { display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; padding-top: 14px; border-top: 1px dashed #cbd5e1; }
    .note { font-size: 11px; color: #64748b; max-width: 340px; line-height: 1.5; }
    @media print { body { background: #fff; padding: 0; } .sheet { box-shadow: none; border: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div class="brand">
        ${logoBlock}
        <div>
          <p class="brand-title">${esc(companyName)}</p>
          <p class="brand-sub">${esc(tx(lang, "L'EXPERTISE SANS FRONTIÈRES", 'MAYƐLƐ EZANGI NDELO', 'EXPERTISE WITHOUT BORDERS', 'UTAALAMU BILA MIPAKA'))}</p>
          <p style="font-size:11px;color:#e2e8f0;margin:4px 0 0;">${esc(companyAddress)} · WhatsApp : ${esc(companyWhatsapp)}</p>
        </div>
      </div>
      <div class="doc-meta">
        <span class="doc-badge">${esc(docTypeLabel)}</span><br/>
        <span class="doc-status">${esc(realStatusLabel)}</span>
        <p class="doc-num">${esc(invoice.invoiceNumber)}</p>
        <p style="font-size:12px;color:#e2e8f0;margin:0;">${esc(tx(lang, 'Date :', 'Mokolo :', 'Date:', 'Tarehe:'))} ${esc(dateLabel)}</p>
      </div>
    </div>
    <div class="body">
      <div class="grid-2">
        <div class="card">
          <div class="card-label">${esc(tx(lang, 'Client Facturé', 'Kiliya Afutami', 'Billed Client', 'Mteja Anayedaiwa'))}</div>
          <p class="card-name">${esc(invoice.clientName)}</p>
          <p class="card-sub">${esc(tx(lang, 'Matricule :', 'Kode :', 'ID Code:', 'Nambari:'))} <strong>${esc(invoice.clientMatricule)}</strong></p>
          <p class="card-sub">WhatsApp : ${esc(invoice.clientPhone || '—')}</p>
        </div>
        <div class="card">
          <div class="card-label">${esc(theme.badge)}</div>
          <p class="card-name">${esc(invoice.providerName)}</p>
          <p class="card-sub">${esc(tx(lang, 'Matricule :', 'Kode :', 'ID Code:', 'Nambari:'))} <strong>${esc(invoice.providerMatricule)}</strong></p>
          <p class="card-sub">${esc(tx(lang, 'Mode de paiement :', 'Ndenge ya kofuta :', 'Payment method:', 'Njia ya malipo:'))} <strong>${esc(invoice.paymentMethod)}</strong></p>
        </div>
      </div>
      <table>
        <thead>
          <tr>
            <th>${esc(tx(lang, 'Description de la prestation / fourniture', 'Ndimbola ya mosala / biloko', 'Service / Supply Description', 'Maelezo ya huduma / bidhaa'))}</th>
            <th class="num">${esc(tx(lang, 'Qté', 'Motuya', 'Qty', 'Idadi'))}</th>
            <th class="num">${esc(tx(lang, 'Prix Unitaire', 'Ntalo ya moko', 'Unit Price', 'Bei ya Kimoja'))}</th>
            <th class="num">${esc(tx(lang, 'Total CDF', 'Nyonso CDF', 'Total CDF', 'Jumla CDF'))}</th>
          </tr>
        </thead>
        <tbody>
          ${lineItems}
        </tbody>
      </table>
      <div class="total-box">
        <div>
          <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#e2e8f0;">${esc(tx(lang, 'Total Net (TVA non applicable)', 'Nyonso (TVA ezali te)', 'Net Total (VAT not applicable)', 'Jumla Halisi (bila VAT)'))}</div>
          <div style="font-size:12px;color:#e2e8f0;margin-top:4px;">${esc(tx(lang, 'Montant d’origine :', 'Motuya ya ebandeli :', 'Original amount:', 'Kiasi cha awali:'))} <strong>${esc(origNote)}</strong> · ${esc(rateSourceLabel)}</div>
        </div>
        <div class="total-val">${invoice.amountCdf.toLocaleString('fr-FR')} CDF</div>
      </div>
      <div class="footer-sign">
        <div class="note">
          <strong>${esc(tx(lang, 'Document officiel verrouillé NAYOPRO.', 'Mokanda ya solosolo ekangami.', 'Official locked NAYOPRO document.', 'Hati rasmi iliyofungwa NAYOPRO.'))}</strong><br/>
          ${invoice.signatureHmac ? `${esc(tx(lang, 'Empreinte :', 'Elembo :', 'Digest:', 'Alama:'))} <span style="font-family:monospace;">${esc(invoice.signatureHmac.slice(0, 16))}…</span><br/>` : ''}
          ${esc(tx(lang, 'Vérification en ligne obligatoire — le QR seul n’est pas une preuve.', 'Tala na internet — QR moko ekoki te.', 'Online verification required — QR alone is not proof.', 'Uthibitishaji mtandaoni unahitajika.'))}<br/>
          ${esc(tx(lang, 'Contact Direction :', 'Bakambi :', 'Management contact:', 'Usimamizi:'))} ${esc(companyWhatsapp)}
        </div>
        ${qrBlock}
        <div style="text-align:center;">
          ${stampBlock}
          <div style="font-size:11px;font-weight:800;color:#071A3E;margin-top:8px;">${esc(signatureLabel)}</div>
        </div>
      </div>
    </div>
  </div>
</body>
</html>`;
}

export function buildOfficialQuoteHtml(
  quote: QuoteRequest,
  settings?: Partial<SiteSettings>,
  lang: AppLanguage = 'fr'
): string {
  const pseudoInvoice: InvoiceRecord = {
    id: quote.id,
    invoiceNumber: quote.quoteNumber || `DEV-${quote.id.slice(-4).toUpperCase()}`,
    clientId: quote.clientId,
    clientName: quote.clientName,
    clientMatricule: quote.clientMatricule || 'NAYO-CL',
    clientPhone: quote.clientPhone,
    providerId: quote.providerId,
    providerName: quote.providerName,
    providerMatricule: quote.providerMatricule || 'NAYO-EX',
    providerPhone: settings?.invoiceWhatsapp || settings?.supportWhatsapp || '+243 821 338 794',
    service: quote.service,
    description: quote.proposal?.description || quote.details,
    quantity: quote.proposal?.quantity || 1,
    unitPriceCdf: quote.proposal?.unitPriceCdf || (Number(String(quote.budgetCdf || '').replace(/[^\d]/g, '')) || 0),
    amountCdf: quote.proposal?.totalCdf || (Number(String(quote.budgetCdf || '').replace(/[^\d]/g, '')) || 0),
    currency: 'CDF',
    paymentMethod: 'Mobile Money',
    tvaApplicable: false,
    beforePhotos: quote.photosDataUrls || [],
    afterPhotos: [],
    locked: true,
    createdAt: quote.createdAt,
  };
  return buildOfficialInvoiceHtml(pseudoInvoice, settings, lang, true);
}

export function downloadHtmlDocument(html: string, filename: string): void {
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
