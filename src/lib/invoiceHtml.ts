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
  isQuote = false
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

  const docTypeLabel = isQuote
    ? tx(lang, 'Devis Officiel NAYOPRO', 'Devis ya Solosolo NAYOPRO', 'Official NAYOPRO Quote', 'Nukuu Rasmi ya NAYOPRO')
    : tx(lang, 'Facture Officielle', 'Fakitire ya Solosolo', 'Official Invoice', 'Ankara Rasmi');

  const safeLogoSrc = sanitizeSafeImageSrc(settings?.logoDataUrl);
  const logoBlock = safeLogoSrc
    ? `<img src="${esc(safeLogoSrc)}" alt="Logo ${esc(companyName)}" style="height:64px;width:64px;object-fit:contain;border-radius:14px;border:1px solid #cbd5e1;padding:4px;background:#fff;" />`
    : `<div style="height:64px;width:64px;border-radius:14px;background:#071A3E;color:#00C2A8;display:flex;align-items:center;justify-content:center;font-weight:900;font-size:28px;">N</div>`;

  const stampTitle = tx(lang, 'CACHET OFFICIEL', 'KASHɛ YA LETA', 'OFFICIAL STAMP', 'MUHURI RASMI');
  const stampCertified = tx(lang, 'CERTIFIÉ PAYÉ / VALIDÉ', 'ENDIMAMI / EFUTAMI', 'CERTIFIED PAID / APPROVED', 'IMETHIBITISHWA / IMELIPWA');

  const safeStampSrc = sanitizeSafeImageSrc(settings?.invoiceStampDataUrl);
  const stampBlock = safeStampSrc
    ? `<img src="${esc(safeStampSrc)}" alt="${esc(stampTitle)}" style="max-height:96px;max-width:140px;object-fit:contain;" />`
    : `<div style="display:inline-block;border:3px solid #071A3E;border-radius:14px;padding:8px 16px;color:#071A3E;font-weight:900;font-size:11px;letter-spacing:1.5px;text-transform:uppercase;transform:rotate(-4deg);">${esc(stampTitle)}<br/>${esc(companyName)}<br/><span style="color:#00A38C;">${esc(stampCertified)}</span></div>`;

  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="UTF-8" />
  <title>${esc(docTypeLabel)} ${esc(invoice.invoiceNumber)} - ${esc(companyName)}</title>
  <style>
    * { box-sizing: border-box; }
    body { font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; margin: 0; padding: 28px; color: #0f172a; background: #f8fafc; }
    .sheet { max-width: 820px; margin: 0 auto; background: #ffffff; border: 1px solid #cbd5e1; border-radius: 18px; overflow: hidden; box-shadow: 0 10px 30px rgba(7,26,62,0.08); }
    .header { background: #071A3E; color: #ffffff; padding: 26px 32px; display: flex; justify-content: space-between; align-items: center; gap: 20px; }
    .brand { display: flex; align-items: center; gap: 16px; }
    .brand-title { font-size: 24px; font-weight: 900; margin: 0; letter-spacing: -0.02em; }
    .brand-sub { font-size: 12px; color: #00C2A8; font-weight: 700; margin: 4px 0 0; }
    .doc-meta { text-align: right; }
    .doc-badge { display: inline-block; background: #00C2A8; color: #071A3E; font-weight: 900; font-size: 11px; padding: 5px 12px; border-radius: 999px; text-transform: uppercase; letter-spacing: 0.08em; }
    .doc-num { font-size: 20px; font-weight: 900; margin: 8px 0 2px; font-family: monospace; }
    .body { padding: 28px 32px; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-bottom: 24px; }
    .card { border: 1px solid #e2e8f0; border-radius: 14px; padding: 16px; background: #f8fafc; }
    .card-label { font-size: 11px; font-weight: 800; color: #008b78; text-transform: uppercase; letter-spacing: 0.08em; margin-bottom: 6px; }
    .card-name { font-size: 16px; font-weight: 800; color: #071A3E; margin: 0 0 4px; }
    .card-sub { font-size: 12px; color: #475569; margin: 2px 0; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 22px; }
    th { background: #071A3E; color: #fff; font-size: 11px; text-transform: uppercase; letter-spacing: 0.06em; padding: 11px 14px; text-align: left; }
    td { border-bottom: 1px solid #e2e8f0; padding: 13px 14px; font-size: 13px; color: #1e293b; vertical-align: top; }
    .num { text-align: right; font-weight: 700; font-variant-numeric: tabular-nums; }
    .total-box { display: flex; justify-content: space-between; align-items: center; background: #071A3E; color: #fff; border-radius: 14px; padding: 18px 22px; margin-bottom: 24px; }
    .total-val { font-size: 24px; font-weight: 900; color: #00C2A8; }
    .footer-sign { display: flex; justify-content: space-between; align-items: flex-end; gap: 20px; padding-top: 14px; border-top: 1px dashed #cbd5e1; }
    .note { font-size: 11px; color: #64748b; max-width: 420px; line-height: 1.5; }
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
          <p style="font-size:11px;color:#cbd5e1;margin:4px 0 0;">${esc(companyAddress)} · WhatsApp : ${esc(companyWhatsapp)}</p>
        </div>
      </div>
      <div class="doc-meta">
        <span class="doc-badge">${esc(docTypeLabel)}</span>
        <p class="doc-num">${esc(invoice.invoiceNumber)}</p>
        <p style="font-size:12px;color:#cbd5e1;margin:0;">${esc(tx(lang, 'Date :', 'Mokolo :', 'Date:', 'Tarehe:'))} ${esc(dateLabel)}</p>
      </div>
    </div>
    <div class="body">
      <div class="grid-2">
        <div class="card">
          <div class="card-label">${esc(tx(lang, 'Client Facturé', 'Kiliya Afutami', 'Billed Client', 'Mteja Anayedaiwa'))}</div>
          <p class="card-name">${esc(invoice.clientName)}</p>
          <p class="card-sub">${esc(tx(lang, 'Matricule :', 'Kode :', 'ID Code:', 'Nambari:'))} <strong>${esc(invoice.clientMatricule)}</strong></p>
          <p class="card-sub">WhatsApp : ${esc(invoice.clientPhone)}</p>
        </div>
        <div class="card">
          <div class="card-label">${esc(tx(lang, 'Expert / Fournisseur', 'Mosalisi / Motɛkisi', 'Expert / Supplier', 'Mtaalamu / Msambazaji'))}</div>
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
          <tr>
            <td>
              <strong>${esc(invoice.service)}</strong><br/>
              <span style="color:#475569;font-size:12px;">${esc(invoice.description)}</span>
            </td>
            <td class="num">${qty}</td>
            <td class="num">${unitPrice.toLocaleString('fr-FR')} CDF</td>
            <td class="num">${invoice.amountCdf.toLocaleString('fr-FR')} CDF</td>
          </tr>
        </tbody>
      </table>
      <div class="total-box">
        <div>
          <div style="font-size:11px;font-weight:800;text-transform:uppercase;color:#94a3b8;">${esc(tx(lang, 'Total Net à Payer (TVA non applicable)', 'Nyonso ya Kofuta (TVA ezali te)', 'Net Total Due (VAT not applicable)', 'Jumla Halisi ya Kulipa (VAT haihusiki)'))}</div>
          <div style="font-size:12px;color:#e2e8f0;margin-top:4px;">${esc(tx(lang, 'Mode de règlement :', 'Ndenge ya kofuta :', 'Payment method:', 'Njia ya malipo:'))} ${esc(invoice.paymentMethod)}</div>
        </div>
        <div class="total-val">${invoice.amountCdf.toLocaleString('fr-FR')} CDF</div>
      </div>
      <div class="footer-sign">
        <div class="note">
          <strong>${esc(tx(lang, 'Document officiel certifié NAYOPRO.', 'Mokanda ya solosolo endimami na NAYOPRO.', 'Official NAYOPRO certified document.', 'Hati rasmi iliyothibitishwa na NAYOPRO.'))}</strong><br/>
          ${esc(tx(lang, 'Archivé de façon sécurisée et non falsifiable sur la plateforme NAYOPRO RDC.', 'Ebombami na bokɛngi na NAYOPRO RDC.', 'Securely archived on the NAYOPRO DRC platform.', 'Imehifadhiwa kwa usalama kwenye jukwaa la NAYOPRO DRC.'))}<br/>
          ${esc(tx(lang, 'Contact Direction :', 'Bakambi :', 'Management contact:', 'Mawasiliano ya Usimamizi:'))} ${esc(companyWhatsapp)}
        </div>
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
