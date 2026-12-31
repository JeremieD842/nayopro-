import React, { useEffect, useRef, useState } from 'react';
import {
  AlertOctagon,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Navigation,
  Share2,
  ShieldAlert,
  X,
} from 'lucide-react';
import { BRAND_INFO } from '../data/kinshasaData.ts';
import { api, buildWhatsAppLink } from '../lib/api.ts';
import { formatHeureCongo, saveAlerteSosOnline } from '../lib/firestoreSync.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import type { UserAccount } from '../types.ts';

interface SosModalProps {
  currentUser?: UserAccount | null;
  autoSendOnOpen?: boolean;
  counterpartName?: string;
  counterpartMatricule?: string;
  counterpartPhone?: string;
  service?: string;
  quoteOrInvoiceRef?: string;
  conversationId?: string;
  onClose: () => void;
}

export const SosModal: React.FC<SosModalProps> = ({
  currentUser,
  autoSendOnOpen = true,
  counterpartName,
  counterpartMatricule,
  counterpartPhone,
  service,
  quoteOrInvoiceRef,
  conversationId,
  onClose,
}) => {
  const { lang } = useLanguage();
  const defaultSosReason = tx(
    lang,
    'Urgence SOS déclenchée à Kinshasa',
    'SOS nokinoki etindami na Kinshasa',
    'SOS emergency triggered in Kinshasa',
    'Dharura ya SOS imeanzishwa Kinshasa'
  );
  const [reason, setReason] = useState(defaultSosReason);
  const [avenue, setAvenue] = useState(currentUser?.avenue || '');
  const [parcelNumber, setParcelNumber] = useState(currentUser?.parcelNumber || '');
  const [gpsLat, setGpsLat] = useState<number | null>(currentUser?.gpsLat ?? null);
  const [gpsLng, setGpsLng] = useState<number | null>(currentUser?.gpsLng ?? null);
  const [locating, setLocating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [showDetailsForm, setShowDetailsForm] = useState(false);
  const [sentInfo, setSentInfo] = useState<{
    id: string;
    heure: string;
    mapsUrl: string;
    whatsappShareText: string;
  } | null>(null);
  const hasAutoSentRef = useRef(false);
  const { isLocked, runLocked } = useActionLock();

  const sendSosImmediately = async (customReason?: string) => {
    await runLocked('sos-send', async () => {
      setSubmitting(true);
      setError('');

    let lat = gpsLat;
    let lng = gpsLng;

    if (lat == null && typeof navigator !== 'undefined' && navigator.geolocation) {
      setLocating(true);
      await new Promise<void>((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (pos) => {
            lat = pos.coords.latitude;
            lng = pos.coords.longitude;
            setGpsLat(lat);
            setGpsLng(lng);
            setLocating(false);
            resolve();
          },
          () => {
            setLocating(false);
            resolve();
          },
          { enableHighAccuracy: true, timeout: 3500 }
        );
      });
    }

    const commune = currentUser?.currentCommune || currentUser?.commune || 'Kinshasa';
    const quartier = currentUser?.quartier || '';
    const mapsUrl =
      lat != null && lng != null
        ? `https://maps.google.com/?q=${lat},${lng}`
        : `https://maps.google.com/?q=${encodeURIComponent(`${commune}, Kinshasa, RDC`)}`;

    const sosId = `sos_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const reporterName = currentUser?.name || tx(lang, 'Utilisateur Kinshasa', 'Mosaleli Kinshasa', 'Kinshasa User', 'Mtumiaji wa Kinshasa');
    const finalReason = customReason || reason || defaultSosReason;

    try {
      await saveAlerteSosOnline({
        id: sosId,
        reporterId: currentUser?.id,
        reporterName,
        reporterPhone: currentUser?.phone || undefined,
        reporterMatricule: currentUser?.matricule || undefined,
        accountType:
          currentUser?.role === 'ENTREPRISE'
            ? 'ENTREPRISE'
            : currentUser?.role === 'PRESTATAIRE'
              ? 'PRESTATAIRE'
              : currentUser
                ? 'CLIENT'
                : 'VISITEUR',
        commune,
        quartier: quartier || undefined,
        avenue: avenue.trim() || undefined,
        gpsLat: lat,
        gpsLng: lng,
        mapsUrl,
        orderId: quoteOrInvoiceRef || undefined,
        note: counterpartName
          ? `${finalReason} · ${counterpartName} ${counterpartMatricule || ''}`
          : finalReason,
      });

      if (currentUser) {
        try {
          await api.triggerSos({
            reason: finalReason,
            gpsLat: lat,
            gpsLng: lng,
            avenue: avenue.trim() || undefined,
            parcelNumber: parcelNumber.trim() || undefined,
            counterpartName,
            counterpartMatricule,
            counterpartPhone,
            service,
            quoteOrInvoiceRef,
            conversationId,
          });
        } catch {
          // Fallback already saved online
        }
      }

      const heure = formatHeureCongo();
      const shareText = tx(
        lang,
        `ALERTE SOS NAYOPRO (${heure}) - ${reporterName} (${currentUser?.phone || 'Sans tél'}). Zone : ${commune}${avenue ? `, Av. ${avenue}` : ''}. Position Google Maps : ${mapsUrl}`,
        `LIYEBISI YA SOS NAYOPRO (${heure}) - ${reporterName} (${currentUser?.phone || 'Ezangi nimero'}). Esika : ${commune}${avenue ? `, Av. ${avenue}` : ''}. Esika na Google Maps : ${mapsUrl}`,
        `NAYOPRO SOS ALERT (${heure}) - ${reporterName} (${currentUser?.phone || 'No phone'}). Area: ${commune}${avenue ? `, Av. ${avenue}` : ''}. Google Maps location: ${mapsUrl}`,
        `TAHADHARI YA SOS NAYOPRO (${heure}) - ${reporterName} (${currentUser?.phone || 'Bila simu'}). Eneo: ${commune}${avenue ? `, Av. ${avenue}` : ''}. Mahali Google Maps: ${mapsUrl}`
      );

      setSentInfo({
        id: sosId,
        heure,
        mapsUrl,
        whatsappShareText: shareText,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? `${tx(lang, 'Erreur SOS :', 'Libunga ya SOS :', 'SOS Error:', 'Hitilafu ya SOS:')} ${err.message}`
          : tx(lang, 'Impossible d’enregistrer l’alerte SOS.', 'Ekoki kobomba liyebisi ya SOS te.', 'Unable to save the SOS alert.', 'Imeshindwa kuhifadhi tahadhari ya SOS.')
      );
      } finally {
        setSubmitting(false);
      }
    });
  };

  useEffect(() => {
    if (autoSendOnOpen && !hasAutoSentRef.current) {
      hasAutoSentRef.current = true;
      void sendSosImmediately(
        tx(lang, 'Urgence SOS 1-clic déclenchée', 'SOS ya mbala moko etindami', '1-click SOS emergency triggered', 'Dharura ya SOS ya kubofya mara moja imeanzishwa')
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoSendOnOpen]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-xs flex items-start sm:items-center justify-center p-4 pt-safe pb-safe overflow-y-auto overscroll-contain">
      <div
        id="sos"
        className="w-full max-w-lg bg-white rounded-3xl shadow-2xl border-2 border-red-600 overflow-hidden scroll-mt-24 my-auto"
      >
        <div className="bg-red-600 text-white px-5 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <AlertOctagon className="w-6 h-6" />
            <div>
              <div className="text-[11px] font-bold uppercase tracking-wider text-red-100">
                {tx(lang, 'Urgence & Protection 24h/24 NAYOPRO', 'Nokinoki & Bobateli 24h/24 NAYOPRO', 'NAYOPRO 24/7 Emergency & Protection', 'Dharura & Ulinzi 24/7 NAYOPRO')}
              </div>
              <h2 className="text-lg font-extrabold">
                {tx(lang, 'SOS URGENCE', 'SOS NOKINOKI', 'SOS EMERGENCY', 'SOS DHARURA')}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl hover:bg-white/15"
            aria-label={tx(lang, 'Fermer SOS', 'Kanga SOS', 'Close SOS', 'Funga SOS')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {submitting && !sentInfo && (
            <div className="p-5 rounded-2xl bg-red-50 border border-red-200 text-center space-y-2">
              <p className="font-extrabold text-red-700 text-base">
                {tx(
                  lang,
                  'Envoi immédiat de votre alerte SOS et de votre position GPS...',
                  'Ezali kotinda mbala moko liyebisi ya SOS mpe esika na yo ya GPS...',
                  'Sending your SOS alert and GPS location immediately...',
                  'Inatuma tahadhari yako ya SOS na mahali pa GPS mara moja...'
                )}
              </p>
              <p className="text-xs text-slate-600">
                {locating
                  ? tx(lang, 'Capture de la position GPS en cours...', 'Ezali koluka esika ya GPS...', 'Capturing GPS position...', 'Inakamata mahali pa GPS...')
                  : tx(lang, 'Enregistrement sécurisé en ligne...', 'Ezali kobombama na bokɛngi...', 'Saving securely online...', 'Inahifadhiwa kwa usalama mtandaoni...')}
              </p>
            </div>
          )}

          {error && (
            <div className="space-y-3">
              <div className="bg-red-50 border border-red-300 text-red-700 text-xs font-extrabold px-4 py-3 rounded-xl">
                {error}
              </div>
              <button
                type="button"
                disabled={submitting || isLocked('sos-send')}
                onClick={() => void sendSosImmediately()}
                className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-extrabold text-sm inline-flex items-center justify-center gap-2"
              >
                <BusyLabel
                  busy={submitting || isLocked('sos-send')}
                  label={tx(lang, 'RÉESSAYER L’ENVOI SOS', 'MEKA LISUSU KOTINDA SOS', 'RETRY SENDING SOS', 'JARIBU TENA KUTUMA SOS')}
                  loadingText={tx(lang, 'Chargement...', 'Ezali kotinda...', 'Loading...', 'Inapakia...')}
                />
              </button>
            </div>
          )}

          {sentInfo && (
            <div className="space-y-4">
              <div className="bg-emerald-50 border border-emerald-300 rounded-2xl p-4 text-emerald-950 space-y-2">
                <div className="font-extrabold text-base flex items-start gap-2 text-emerald-800">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  <span>
                    {tx(
                      lang,
                      'SOS envoyé. NAYOPRO a reçu ta position. Reste calme, on te contacte.',
                      'SOS etindami. NAYOPRO ezwi esika na yo. Fanda kimia, tozali kobenga yo.',
                      'SOS sent. NAYOPRO received your location. Stay calm, we are contacting you.',
                      'SOS imetumwa. NAYOPRO imepokea mahali ulipo. Tulia, tunawasiliana nawe.'
                    )}
                  </span>
                </div>
                <p className="text-xs font-extrabold text-emerald-700">
                  {tx(lang, 'Enregistré en ligne', 'Ekomami na linya', 'Saved online', 'Imehifadhiwa mtandaoni')} - {sentInfo.heure}
                </p>
                <div className="text-xs text-slate-700 flex items-center gap-1.5 pt-1">
                  <MapPin className="w-4 h-4 text-red-600 shrink-0" />
                  {gpsLat != null && gpsLng != null ? (
                    <span className="font-mono-num font-bold">
                      GPS : {gpsLat.toFixed(5)}, {gpsLng.toFixed(5)}
                    </span>
                  ) : (
                    <span>{tx(lang, 'Zone :', 'Esika :', 'Zone:', 'Eneo:')} {currentUser?.commune || 'Kinshasa'}</span>
                  )}
                  <a
                    href={sentInfo.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto text-xs font-extrabold text-[#071A3E] underline"
                  >
                    {tx(lang, 'Voir sur la carte', 'Tala na karte', 'View on map', 'Ona kwenye ramani')}
                  </a>
                </div>
              </div>

              <div className="bg-[#071A3E] text-white rounded-2xl p-4 space-y-2">
                <p className="text-xs font-extrabold text-[#FFC107]">
                  {tx(lang, 'Support NAYOPRO 24h/24', 'Lisungi NAYOPRO 24h/24', 'NAYOPRO 24/7 Support', 'Msaada NAYOPRO 24/7')} - WhatsApp {BRAND_INFO.phoneDisplay}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <a
                    href={buildWhatsAppLink(
                      `URGENCE SOS NAYOPRO (${sentInfo.heure}) - ${sentInfo.whatsappShareText}`,
                      BRAND_INFO.phoneRaw
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 bg-[#00C2A8] text-[#071A3E] font-extrabold text-xs py-3 px-3 rounded-xl"
                  >
                    <MessageCircle className="w-4 h-4" />
                    {tx(lang, 'WhatsApp Support NAYOPRO', 'Lisungi WhatsApp NAYOPRO', 'NAYOPRO WhatsApp Support', 'Msaada wa WhatsApp NAYOPRO')}
                  </a>
                  <a
                    href={buildWhatsAppLink(sentInfo.whatsappShareText, '')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 bg-white text-[#071A3E] font-extrabold text-xs py-3 px-3 rounded-xl"
                  >
                    <Share2 className="w-4 h-4 text-red-600" />
                    {tx(lang, 'Partager position à un proche', 'Kabola esika na ndeko', 'Share location with family', 'Shiriki mahali na ndugu')}
                  </a>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setShowDetailsForm((v) => !v)}
                className="w-full py-2 text-xs font-bold text-[#071A3E] underline"
              >
                {showDetailsForm
                  ? tx(lang, 'Masquer les détails complémentaires', 'Bomba makambo mosusu', 'Hide extra details', 'Ficha maelezo ya ziada')
                  : tx(lang, 'Ajouter un détail complémentaire (optionnel)', 'Bakisa likambo mosusu (soki olingi)', 'Add extra details (optional)', 'Ongeza maelezo ya ziada (si lazima)')}
              </button>
            </div>
          )}

          {(!autoSendOnOpen || showDetailsForm) && !submitting && (
            <div className="space-y-3 border-t border-slate-200 pt-3">
              <div className="bg-red-50 border border-red-200 rounded-2xl p-3 text-xs text-red-950 flex items-start gap-2">
                <ShieldAlert className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <span>
                  {tx(
                    lang,
                    'Précisez votre avenue, numéro de parcelle ou message si nécessaire.',
                    'Koma balabala, nimero ya lopango to nsango na yo soki esengeli.',
                    'Specify your street, house number, or message if needed.',
                    'Taja mtaa wako, namba ya nyumba au ujumbe ikihitajika.'
                  )}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={avenue}
                  onChange={(e) => setAvenue(e.target.value)}
                  placeholder={tx(lang, 'Avenue exacte', 'Balabala ya solosolo', 'Exact street / avenue', 'Mtaa halisi')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  value={parcelNumber}
                  onChange={(e) => setParcelNumber(e.target.value)}
                  placeholder={tx(lang, 'Numéro parcelle / repère', 'Nimero ya lopango / elembo', 'Plot number / landmark', 'Namba ya kiwanja / alama')}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <textarea
                rows={2}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={tx(lang, 'Que se passe-t-il ?', 'Nini ezali kosalema ?', 'What is happening?', 'Nini kinaendelea?')}
                className="w-full rounded-xl border border-slate-300 p-2.5 text-xs"
              />

              <button
                type="button"
                disabled={submitting || isLocked('sos-send')}
                onClick={() => void sendSosImmediately(reason)}
                className="w-full inline-flex items-center justify-center gap-2 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white font-extrabold text-xs py-3 rounded-xl"
              >
                <BusyLabel
                  busy={submitting || isLocked('sos-send')}
                  label={
                    sentInfo
                      ? tx(lang, 'Mettre à jour mon alerte SOS', 'Bongisa liyebisi na ngai ya SOS', 'Update my SOS alert', 'Sasisha tahadhari yangu ya SOS')
                      : tx(lang, 'ENVOYER L’ALERTE SOS', 'TINDA LIYEBISI YA SOS', 'SEND SOS ALERT', 'TUMA TAHADHARI YA SOS')
                  }
                  loadingText={tx(lang, 'Chargement...', 'Ezali kotinda...', 'Loading...', 'Inapakia...')}
                  icon={<Navigation className="w-4 h-4" />}
                />
              </button>
            </div>
          )}

          {sentInfo && (
            <button
              type="button"
              onClick={onClose}
              className="w-full py-2.5 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs"
            >
              {tx(lang, 'Fermer', 'Kanga', 'Close', 'Funga')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

