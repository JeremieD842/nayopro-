import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Search, ShieldAlert, XCircle } from 'lucide-react';
import { api } from '../lib/api.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';

interface VerifyResult {
  verificationStatus: 'VALIDE' | 'ANNULEE' | 'INTROUVABLE';
  found: boolean;
  signatureVerified: boolean;
  tamperDetected: boolean;
  invoiceNumber?: string;
  invoiceCategory?: string;
  badge?: string;
  title?: string;
  issuedAt?: string;
  amountCdf?: number;
  originalAmount?: number;
  originalCurrency?: string;
  paymentStatus?: string;
  issuerName?: string;
  issuerMatricule?: string;
  clientMatriculeMasked?: string;
  cancelledAt?: string;
  correctionsCount?: number;
  message: string;
  notice: string;
}

export const InvoiceVerifyView: React.FC = () => {
  const { lang } = useLanguage();
  const [ref, setRef] = useState('');
  const [sig, setSig] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const runVerify = async (nextRef: string, nextCode: string, nextSig: string) => {
    const cleanRef = nextRef.trim().toUpperCase();
    const cleanCode = nextCode.trim().toUpperCase();
    if (!cleanRef && !cleanCode) {
      setErrorMsg(
        tx(lang, 'Entrez un numéro de facture (NAYO-FAC-...) ou un code de vérification.', 'Koma nimero ya faktire.', 'Enter an invoice number or verification code.', 'Weka nambari ya ankara au msimbo.')
      );
      return;
    }
    setErrorMsg(null);
    setLoading(true);
    try {
      const data = await api.verifyPublicInvoice({
        ref: cleanRef || undefined,
        code: cleanCode || undefined,
        sig: nextSig.trim() || undefined,
      });
      setResult(data);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 404) {
        setResult({
          verificationStatus: 'INTROUVABLE',
          found: false,
          signatureVerified: false,
          tamperDetected: false,
          message: err instanceof Error ? err.message : 'Aucune facture officielle trouvée.',
          notice: 'Le QR code seul ne constitue pas une preuve. Vérifiez la référence exacte sur NAYOpro.',
        });
      } else if (status === 400) {
        setResult({
          verificationStatus: 'INTROUVABLE',
          found: true,
          signatureVerified: false,
          tamperDetected: true,
          message: err instanceof Error ? err.message : 'Signature numérique invalide ou falsifiée.',
          notice: 'Ne vous fiez pas à une copie modifiée ou falsifiée.',
        });
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Erreur lors de la vérification.');
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const qs = new URLSearchParams(window.location.search);
    const qRef = qs.get('ref') || '';
    const qCode = qs.get('code') || '';
    const qSig = qs.get('sig') || '';
    if (qRef) setRef(qRef);
    if (qCode) setCode(qCode);
    if (qSig) setSig(qSig);
    if (qRef || qCode) {
      void runVerify(qRef, qCode, qSig);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runVerify(ref, code, sig);
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 space-y-6">
      <div className="bg-[#071A3E] text-white rounded-3xl p-6 space-y-2">
        <p className="text-xs font-bold uppercase tracking-wider text-[#00C2A8]">
          {tx(lang, 'Vérification officielle NAYOpro', 'Kotala faktire ya solo', 'Official NAYOpro Verification', 'Uthibitishaji Rasmi NAYOpro')}
        </p>
        <h1 className="font-display font-extrabold text-2xl">
          {tx(lang, 'Vérifier une facture', 'Tala soki faktire ezali ya solo', 'Verify an Invoice', 'Thibitisha Ankara')}
        </h1>
        <p className="text-xs text-slate-200 leading-relaxed">
          {tx(
            lang,
            'Cette page affiche uniquement le minimum nécessaire pour confirmer l’authenticité d’une facture. Le QR seul n’est pas une preuve : comparez le numéro, le montant, la date et le statut.',
            'QR moko ekoki te : kokanisa nimero, motuya, mokolo mpe statut.',
            'Only minimal information is shown here. A QR code alone is not proof — always compare the reference, amount, date and status.',
            'Maelezo machache tu yanaonyeshwa. QR pekee si ushahidi.'
          )}
        </p>
      </div>

      <form onSubmit={handleSubmit} className="bg-white rounded-3xl border border-slate-200 p-5 space-y-4 shadow-xs">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {tx(lang, 'Numéro de facture', 'Nimero ya faktire', 'Invoice Number', 'Nambari ya Ankara')}
            </label>
            <input
              type="text"
              value={ref}
              onChange={(e) => setRef(e.target.value)}
              placeholder="NAYO-FAC-0001"
              className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono-num"
            />
          </div>
          <div>
            <label className="block font-bold text-slate-700 mb-1">
              {tx(lang, 'Code de vérification (optionnel)', 'Code ya kotala', 'Verification Code (optional)', 'Msimbo wa uthibitisho')}
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="VER-XXXXXXXX"
              className="w-full h-11 rounded-xl border border-slate-300 px-3 text-sm font-mono-num"
            />
          </div>
        </div>
        <div className="text-xs">
          <label className="block font-bold text-slate-700 mb-1">
            {tx(lang, 'Signature numérique du lien QR (optionnel)', 'Signature numérique', 'Digital signature (optional)', 'Saini ya kidijitali')}
          </label>
          <input
            type="text"
            value={sig}
            onChange={(e) => setSig(e.target.value)}
            placeholder="Empreinte hexadécimale HMAC-SHA256"
            className="w-full h-11 rounded-xl border border-slate-300 px-3 text-xs font-mono-num"
          />
        </div>
        {errorMsg && <div className="p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-bold">{errorMsg}</div>}
        <button
          type="submit"
          disabled={loading}
          className="w-full min-h-[46px] rounded-xl bg-[#00C2A8] hover:bg-emerald-400 text-[#071A3E] font-black text-sm inline-flex items-center justify-center gap-2 disabled:opacity-60"
        >
          <Search className="w-4 h-4" />
          {loading
            ? tx(lang, 'Vérification en cours...', 'Ezali kotala...', 'Checking...', 'Inakagua...')
            : tx(lang, 'Vérifier maintenant', 'Tala sikoyo', 'Verify now', 'Thibitisha sasa')}
        </button>
      </form>

      {result && (
        <div
          className={`rounded-3xl border p-5 space-y-3 ${
            result.tamperDetected
              ? 'bg-rose-50 border-rose-300 text-rose-950'
              : result.verificationStatus === 'VALIDE'
                ? 'bg-emerald-50 border-emerald-300 text-emerald-950'
                : result.verificationStatus === 'ANNULEE'
                  ? 'bg-amber-50 border-amber-300 text-amber-950'
                  : 'bg-slate-50 border-slate-300 text-slate-900'
          }`}
        >
          <div className="flex items-center gap-2.5 font-display font-black text-lg">
            {result.tamperDetected ? (
              <ShieldAlert className="w-6 h-6 text-rose-600 shrink-0" />
            ) : result.verificationStatus === 'VALIDE' ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0" />
            ) : result.verificationStatus === 'ANNULEE' ? (
              <AlertTriangle className="w-6 h-6 text-amber-600 shrink-0" />
            ) : (
              <XCircle className="w-6 h-6 text-slate-500 shrink-0" />
            )}
            <span>
              {result.tamperDetected
                ? 'ALERTE : COPIE ALTÉRÉE / FALSIFIÉE'
                : result.verificationStatus === 'VALIDE'
                  ? 'STATUT : VALIDE'
                  : result.verificationStatus === 'ANNULEE'
                    ? 'STATUT : ANNULÉE'
                    : 'STATUT : INTROUVABLE'}
            </span>
          </div>
          <p className="text-sm font-semibold">{result.message}</p>

          {result.found && !result.tamperDetected && (
            <div className="grid grid-cols-2 gap-2.5 text-xs bg-white/80 rounded-2xl p-3.5 border border-black/5">
              <div>
                <span className="text-slate-500 block">Référence</span>
                <strong className="font-mono-num">{result.invoiceNumber}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Catégorie</span>
                <strong>{result.badge || result.invoiceCategory}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Émetteur</span>
                <strong>{result.issuerName} ({result.issuerMatricule})</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Date</span>
                <strong>{result.issuedAt ? new Date(result.issuedAt).toLocaleDateString('fr-FR') : '—'}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">Montant officiel</span>
                <strong className="font-mono-num">
                  {(result.amountCdf || 0).toLocaleString('fr-FR')} CDF
                  {result.originalCurrency && result.originalCurrency !== 'CDF'
                    ? ` (${result.originalAmount} ${result.originalCurrency})`
                    : ''}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">Paiement</span>
                <strong>
                  {result.paymentStatus === 'PAYEE_CONFIRMEE'
                    ? 'Payée (confirmée)'
                    : result.paymentStatus === 'ANNULEE'
                      ? 'Annulée'
                      : 'En attente de paiement'}
                </strong>
              </div>
            </div>
          )}
          <p className="text-[11px] font-medium opacity-80">{result.notice}</p>
        </div>
      )}
    </div>
  );
};
