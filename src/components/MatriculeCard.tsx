import React, { useState } from 'react';
import { Check, Copy, MessageCircle, ShieldCheck } from 'lucide-react';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import { buildWhatsAppLink } from '../lib/api.ts';
import { useLanguage, tx } from '../lib/i18n.tsx';

interface MatriculeCardProps {
  matricule: string;
  roleLabel: string;
  status?: 'EN ATTENTE' | 'ACTIF' | 'EXPIRÉ' | 'SUSPENDU' | 'INACTIF';
  userName?: string;
  compact?: boolean;
}

export const MatriculeCard: React.FC<MatriculeCardProps> = ({
  matricule,
  roleLabel,
  status = 'ACTIF',
  userName,
  compact = false,
}) => {
  const { lang } = useLanguage();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(matricule);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      const input = document.createElement('input');
      input.value = matricule;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  const isPending = status !== 'ACTIF';
  const statusLabel =
    status === 'ACTIF'
      ? tx(lang, 'ACTIF', 'EZALI KOSALA', 'ACTIVE', 'HAI')
      : status === 'EXPIRÉ'
        ? tx(lang, 'EXPIRÉ', 'ESILI', 'EXPIRED', 'IMEKWISHA')
        : status === 'SUSPENDU'
          ? tx(lang, 'SUSPENDU', 'EKANGAMI', 'SUSPENDED', 'IMESIMAMISHWA')
          : status === 'INACTIF'
            ? tx(lang, 'INACTIF', 'EZALI TE', 'INACTIVE', 'SI HAI')
            : tx(lang, 'EN ATTENTE', 'EZALI KOZELA', 'PENDING', 'INASUBIRI');

  const waMessage = tx(
    lang,
    `Bonjour Administrateur NAYOpro, je viens de m'inscrire (${roleLabel}${userName ? ` : ${userName}` : ''}). Mon Code Matricule est : ${matricule}. Merci de vérifier mon paiement et d'activer mon compte.`,
    `Mbote Administrateur NAYOpro, nawuti kokomisa kombo (${roleLabel}${userName ? ` : ${userName}` : ''}). Code Matricule na ngai ezali : ${matricule}. Tala mbongo mpe fungola compte na ngai.`,
    `Hello NAYOpro Admin, I just registered (${roleLabel}${userName ? `: ${userName}` : ''}). My ID Code is: ${matricule}. Please verify my payment and activate my account.`,
    `Habari Msimamizi wa NAYOpro, nimejisajili (${roleLabel}${userName ? `: ${userName}` : ''}). Nambari yangu ya Usajili ni: ${matricule}. Tafadhali thibitisha malipo na uwashe akaunti yangu.`
  );

  return (
    <div
      className={`rounded-2xl border-2 ${
        isPending ? 'border-[#FFC107] bg-amber-50/60' : 'border-[#00C2A8]/50 bg-[#0A2A5E]'
      } ${compact ? 'p-4' : 'p-5 sm:p-6'} space-y-3`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShieldCheck className={`w-4 h-4 ${isPending ? 'text-[#0A2A5E]' : 'text-[#00C2A8]'}`} />
          <span
            className={`text-xs font-extrabold uppercase tracking-wide ${
              isPending ? 'text-[#0A2A5E]' : 'text-[#00C2A8]'
            }`}
          >
            {tx(lang, 'Code Matricule', 'Code Matricule', 'ID Code', 'Nambari ya Usajili')} {roleLabel}
          </span>
        </div>
        <span
          className={`px-2.5 py-0.5 rounded-lg text-[11px] font-extrabold ${
            status === 'ACTIF'
              ? 'bg-[#00C2A8] text-[#0A2A5E]'
              : 'bg-[#FFC107] text-[#0A2A5E]'
          }`}
        >
          {statusLabel}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p
          className={`font-mono-num font-extrabold tracking-wider select-all ${
            compact ? 'text-2xl sm:text-3xl' : 'text-3xl sm:text-4xl'
          } ${isPending ? 'text-[#0A2A5E]' : 'text-white'}`}
        >
          {matricule}
        </p>

        <button
          type="button"
          onClick={() => void handleCopy()}
          className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors ${
            copied
              ? 'bg-emerald-500 text-white'
              : isPending
                ? 'bg-[#0A2A5E] text-white hover:bg-[#0D3678]'
                : 'bg-[#00C2A8] text-[#0A2A5E] hover:bg-[#00d6ba]'
          }`}
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          {copied
            ? tx(lang, 'Code copié ✓', 'Code ekopiami ✓', 'Code copied ✓', 'Nambari imenakiliwa ✓')
            : tx(lang, 'Copier mon Code', 'Copier Code na ngai', 'Copy my Code', 'Nakili Nambari yangu')}
        </button>
      </div>

      {isPending && (
        <div className="pt-2 border-t border-amber-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <p className="text-xs text-[#0A2A5E] font-medium">
            {tx(
              lang,
              'Votre compte est EN ATTENTE jusqu’au paiement. Envoyez votre Code Matricule à l’Administrateur NAYOpro sur WhatsApp pour activation.',
              'Compte na yo ezali KOZELA kino ofuta mbongo. Tinda Code Matricule na yo epai ya Administrateur NAYOpro na WhatsApp mpo efungwama.',
              'Your account is PENDING until payment. Send your ID Code to the NAYOpro Administrator on WhatsApp for activation.',
              'Akaunti yako INASUBIRI hadi malipo. Tuma Nambari yako ya Usajili kwa Msimamizi wa NAYOpro kwenye WhatsApp ili iwashwe.'
            )}
          </p>
          <a
            href={buildWhatsAppLink(waMessage)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#00C2A8] text-[#0A2A5E] text-xs font-extrabold whitespace-nowrap shrink-0 hover:bg-[#00d4b7]"
          >
            <MessageCircle className="w-4 h-4" />
            {tx(lang, 'Envoyer mon Code', 'Tinda Code na ngai', 'Send my Code', 'Tuma Nambari yangu')} ({BRAND_INFO.phoneDisplay})
          </a>
        </div>
      )}
    </div>
  );
};
