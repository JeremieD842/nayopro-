import React, { useState } from 'react';
import { Mail, MapPin, MessageCircle, Phone, ShieldCheck, UserCheck } from 'lucide-react';
import { BRAND_INFO, KINSHASA_COMMUNES } from '../data/kinshasaData.ts';
import { api, buildWhatsAppLink } from '../lib/api.ts';
import { saveDemandeOnline } from '../lib/firestoreSync.ts';
import { fieldErrorClass, FieldErrorText, focusAndShakeField } from '../lib/formValidation.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';

export const ContactView: React.FC = () => {
  const { lang } = useLanguage();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [commune, setCommune] = useState('Gombe');
  const [subjectKey, setSubjectKey] = useState<'info' | 'sub' | 'mat' | 'job'>('info');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);
  const [savedRef, setSavedRef] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { isLocked, runLocked } = useActionLock();

  const subjectLabels: Record<'info' | 'sub' | 'mat' | 'job', string> = {
    info: tx(lang, 'Demande de renseignements', 'Bosɛngi ya bansango', 'General inquiry', 'Ombi la taarifa'),
    sub: tx(lang, 'Validation abonnement 1 mois', 'Bondimi ya abonnement sanza 1', '1-month subscription approval', 'Uthibitishaji wa usajili wa mwezi 1'),
    mat: tx(lang, 'Commande matériaux NAYOPRO', 'Komande ya biloko NAYOPRO', 'NAYOPRO material order', 'Oda ya vifaa NAYOPRO'),
    job: tx(lang, "Recrutement / Offre d'emploi", 'Boluki mosala / Libaku ya mosala', 'Recruitment / Job offer', 'Ajira / Nafasi ya kazi'),
  };

  const subject = subjectLabels[subjectKey];

  const handleSendWhatsApp = (e: React.FormEvent) => {
    e.preventDefault();
    const errs: Record<string, string> = {};
    if (name.trim().length < 2) {
      errs['contact-name'] = tx(lang, 'Veuillez entrer votre nom.', 'Koma nkombo na yo.', 'Please enter your name.', 'Tafadhali weka jina lako.');
    }
    if (message.trim().length < 4) {
      errs['contact-message'] = tx(lang, 'Veuillez écrire votre message (min. 4 caractères).', 'Koma nsango na yo (ata makomi 4).', 'Please write your message (min. 4 chars).', 'Tafadhali andika ujumbe wako (angalau herufi 4).');
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      focusAndShakeField(Object.keys(errs)[0]);
      return;
    }
    setFieldErrors({});
    void runLocked(
      'contact-send',
      async () => {
        const cleanName = name.trim() || 'Visiteur';
        const cleanPhone = phone.trim();
        const cleanMessage = message.trim();
        try {
          const res = await api.createContactMessage({
            name: cleanName,
            phone: cleanPhone || undefined,
            commune,
            subject,
            message: cleanMessage,
          });
          setSavedRef(res.contactMessage.messageNumber);
          void saveDemandeOnline({
            id: res.contactMessage.id,
            requestType: 'SERVICE',
            clientName: cleanName,
            clientPhone: cleanPhone || undefined,
            serviceLabel: `Contact : ${subject}`.slice(0, 180),
            commune,
            details: `${res.contactMessage.messageNumber} · ${cleanMessage}`.slice(0, 1200),
          }).catch(() => {});
        } catch {
          void saveDemandeOnline({
            id: `dem_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
            requestType: 'SERVICE',
            clientName: cleanName,
            clientPhone: cleanPhone || undefined,
            serviceLabel: `Contact : ${subject}`.slice(0, 180),
            commune,
            details: cleanMessage.slice(0, 1200),
          }).catch(() => {});
        }
        setSent(true);
        const fullText = tx(
          lang,
          `Bonjour NAYOPRO (${subject})\nNom : ${cleanName}${cleanPhone ? `\nTél/WhatsApp : ${cleanPhone}` : ''}\nCommune : ${commune}\nMessage : ${cleanMessage}`,
          `Mbote NAYOPRO (${subject})\nNkombo : ${cleanName}${cleanPhone ? `\nWhatsApp : ${cleanPhone}` : ''}\nKomini : ${commune}\nNsango : ${cleanMessage}`,
          `Hello NAYOPRO (${subject})\nName: ${cleanName}${cleanPhone ? `\nWhatsApp: ${cleanPhone}` : ''}\nDistrict: ${commune}\nMessage: ${cleanMessage}`,
          `Habari NAYOPRO (${subject})\nJina: ${cleanName}${cleanPhone ? `\nWhatsApp: ${cleanPhone}` : ''}\nWilaya: ${commune}\nUjumbe: ${cleanMessage}`
        );
        const a = document.createElement('a');
        a.href = buildWhatsAppLink(fullText);
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        document.body.appendChild(a);
        a.click();
        a.remove();
      },
      { minSpinnerMs: 280 }
    );
  };

  return (
    <div className="max-w-5xl mx-auto px-4 lg:px-8 py-6 space-y-6">
      <div className="bg-[#0A2A5E] text-white rounded-2xl p-6 sm:p-8">
        <p className="text-xs font-semibold text-[#FFC107] uppercase tracking-wider">
          {tx(lang, 'Support & Accompagnement', 'Lisungi & Bolandi', 'Support & Assistance', 'Msaada & Usaidizi')}
        </p>
        <h1 className="font-display font-bold text-2xl sm:text-3xl mt-1">
          {tx(lang, 'Contacter NAYOPRO Kinshasa', 'Solola na NAYOPRO Kinshasa', 'Contact NAYOPRO Kinshasa', 'Wasiliana na NAYOPRO Kinshasa')}
        </h1>
        <p className="text-sm text-slate-200 mt-2 max-w-2xl">
          {tx(
            lang,
            'Une question sur un devis, une commande de matériaux, un abonnement expert/entreprise ou une offre d’emploi ? Notre équipe vous répond rapidement par WhatsApp, téléphone ou email.',
            'Motuna mpo na devis, komande ya biloko, abonnement ya mosalisi/kompanyi to mosala ? Ekipi na biso ezali koyanola yo nokinoki na WhatsApp, telefone to email.',
            'Have a question about a quote, material order, expert/company subscription, or job offer? Our team replies quickly via WhatsApp, phone, or email.',
            'Una swali kuhusu nukuu, oda ya vifaa, usajili wa mtaalamu/kampuni au nafasi ya kazi? Timu yetu inakujibu haraka kupitia WhatsApp, simu au barua pepe.'
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-4">
            <h2 className="font-display font-bold text-lg text-[#0A2A5E] dark:text-white">
              {tx(lang, 'Coordonnées Officielles', 'Adresi ya Solosolo', 'Official Contact Details', 'Mawasiliano Rasmi')}
            </h2>

            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#0A2A5E]/10 dark:bg-slate-800 text-[#0A2A5E] dark:text-[#FFC107] flex items-center justify-center shrink-0">
                <UserCheck className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tx(lang, 'Fondateur', 'Mobandisi', 'Founder', 'Mwanzilishi')}
                </p>
                <p className="font-semibold text-slate-900 dark:text-white">{BRAND_INFO.founder}</p>
                <p className="text-xs text-slate-500 dark:text-slate-400">Fondateur &amp; CEO de NAYOpro</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#00C2A8]/15 text-[#0A2A5E] dark:text-[#00C2A8] flex items-center justify-center shrink-0">
                <Phone className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tx(lang, 'Téléphone / WhatsApp', 'Telefone / WhatsApp', 'Phone / WhatsApp', 'Simu / WhatsApp')}
                </p>
                <a href={`tel:${BRAND_INFO.phoneRaw}`} className="font-semibold text-[#0A2A5E] dark:text-[#FFC107] hover:underline">
                  {BRAND_INFO.phoneDisplay}
                </a>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-[#FFC107]/20 text-[#0A2A5E] dark:text-[#FFC107] flex items-center justify-center shrink-0">
                <Mail className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tx(lang, 'Email officiel', 'Email ya solosolo', 'Official email', 'Barua pepe rasmi')}
                </p>
                <a href={`mailto:${BRAND_INFO.email}`} className="font-semibold text-[#0A2A5E] dark:text-[#00C2A8] hover:underline">
                  {BRAND_INFO.email}
                </a>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0">
                <MapPin className="w-5 h-5" />
              </div>
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {tx(lang, 'Siège & Couverture', 'Esika & Bizinga', 'Headquarters & Coverage', 'Makao Makuu & Huduma')}
                </p>
                <p className="font-semibold text-slate-900 dark:text-white">
                  {BRAND_INFO.city} ({tx(lang, 'Toutes les communes', 'Bakomini nyonso', 'All districts', 'Wilaya zote')})
                </p>
              </div>
            </div>

            <a
              href={buildWhatsAppLink(
                tx(lang, "Bonjour NAYOPRO, j'aimerais discuter avec le support.", 'Mbote NAYOPRO, nalingi kosolola na lisungi.', 'Hello NAYOPRO, I would like to chat with support.', 'Habari NAYOPRO, ningependa kuzungumza na msaada.')
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-[#00C2A8] text-[#0A2A5E] font-bold text-sm hover:bg-[#00d4b7] transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              {tx(lang, 'Ouvrir WhatsApp', 'Fungola WhatsApp', 'Open WhatsApp', 'Fungua WhatsApp')} ({BRAND_INFO.phoneDisplay})
            </a>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 space-y-3 text-center">
            <h3 className="font-display font-bold text-base text-[#0A2A5E] dark:text-white">
              Scannez pour ouvrir NAYOPRO
            </h3>
            <div className="flex justify-center">
              <img
                src="/assets/aistudio/t_l_chargement_65007543.png"
                alt="QR Code officiel NAYOPRO"
                className="w-40 h-40 object-contain rounded-xl border border-slate-100 p-2 bg-white shadow-sm"
              />
            </div>
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
              Scannez avec l'appareil photo - www.nayopro.pro
            </p>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-5 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-[#00C2A8] shrink-0 mt-0.5" />
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              <strong>{tx(lang, 'Zéro commission sur prestations :', 'Kɔmisiɔ ezali te na misala :', 'Zero commission on services:', 'Hakuna kamisheni kwenye huduma:')}</strong>{' '}
              {tx(
                lang,
                'NAYOPRO met en relation directe clients et experts à Kinshasa. Seul l’abonnement mensuel des prestataires et entreprises finance la plateforme.',
                'NAYOPRO ekangisaka mbala moko bakiliya mpe basalisisi na Kinshasa. Kaka abonnement ya sanza ya basalisisi mpe bakompanyi nde efutaka site.',
                'NAYOPRO directly connects clients and experts in Kinshasa. Only the monthly subscription for providers and companies funds the platform.',
                'NAYOPRO inaunganisha wateja na wataalamu moja kwa moja Kinshasa. Usajili wa kila mwezi wa watoa huduma na makampuni pekee ndio unaofadhili jukwaa.'
              )}
            </p>
          </div>
        </div>

        <form noValidate onSubmit={handleSendWhatsApp} className="lg:col-span-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 space-y-4">
          <h2 className="font-display font-bold text-lg text-[#0A2A5E] dark:text-white">
            {tx(lang, 'Envoyer un message direct', 'Tinda nsango mbala moko', 'Send a direct message', 'Tuma ujumbe wa moja kwa moja')}
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {tx(lang, 'Votre nom', 'Nkombo na yo', 'Your name', 'Jina lako')}
              </label>
              <input
                id="contact-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (fieldErrors['contact-name']) setFieldErrors((prev) => ({ ...prev, 'contact-name': '' }));
                }}
                placeholder={tx(lang, 'Ex. Patrick Kabeya', 'Ndakisa: Patrick Kabeya', 'E.g. Patrick Kabeya', 'Mfano: Patrick Kabeya')}
                className={fieldErrorClass(Boolean(fieldErrors['contact-name']), 'w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#00C2A8] focus:outline-none')}
              />
              <FieldErrorText message={fieldErrors['contact-name']} />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {tx(lang, 'Commune', 'Komini', 'District', 'Wilaya')}
              </label>
              <select
                value={commune}
                onChange={(e) => setCommune(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:border-[#00C2A8] focus:outline-none"
              >
                {KINSHASA_COMMUNES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {tx(lang, 'Téléphone / WhatsApp', 'Telefone / WhatsApp', 'Phone / WhatsApp', 'Simu / WhatsApp')}
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+243 812 345 678"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#00C2A8] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                {tx(lang, 'Sujet', 'Motó ya likambo', 'Subject', 'Mada')}
              </label>
              <select
                value={subjectKey}
                onChange={(e) => setSubjectKey(e.target.value as 'info' | 'sub' | 'mat' | 'job')}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:border-[#00C2A8] focus:outline-none"
              >
                <option value="info">{subjectLabels.info}</option>
                <option value="sub">{subjectLabels.sub}</option>
                <option value="mat">{subjectLabels.mat}</option>
                <option value="job">{subjectLabels.job}</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              {tx(lang, 'Votre message', 'Nsango na yo', 'Your message', 'Ujumbe wako')}
            </label>
            <textarea
              id="contact-message"
              rows={4}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                if (fieldErrors['contact-message']) setFieldErrors((prev) => ({ ...prev, 'contact-message': '' }));
              }}
              placeholder={tx(lang, 'Décrivez votre besoin...', 'Limbola bosɛnga na yo...', 'Describe your need...', 'Eleza hitaji lako...')}
              className={fieldErrorClass(Boolean(fieldErrors['contact-message']), 'w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-[#00C2A8] focus:outline-none')}
            />
            <FieldErrorText message={fieldErrors['contact-message']} />
          </div>

          {sent && (
            <div className="p-3 rounded-xl bg-[#00C2A8]/15 text-[#0A2A5E] text-xs font-medium">
              {savedRef ? <strong>[{savedRef}] </strong> : null}
              {tx(
                lang,
                `Message enregistré automatiquement pour l’équipe NAYOPRO et prêt pour WhatsApp (${BRAND_INFO.phoneDisplay}).`,
                `Nsango ekomami na NAYOPRO mpe ezali pene mpo na WhatsApp (${BRAND_INFO.phoneDisplay}).`,
                `Message automatically recorded for NAYOPRO and ready for WhatsApp (${BRAND_INFO.phoneDisplay}).`,
                `Ujumbe umehifadhiwa kiotomatiki kwa NAYOPRO na uko tayari kwa WhatsApp (${BRAND_INFO.phoneDisplay}).`
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            <button
              type="submit"
              disabled={isLocked('contact-send')}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0A2A5E] text-white font-semibold text-sm hover:bg-[#0E387E] transition-colors disabled:opacity-60"
            >
              <BusyLabel
                busy={isLocked('contact-send')}
                label={tx(lang, 'Envoyer sur WhatsApp', 'Tinda na WhatsApp', 'Send on WhatsApp', 'Tuma kwenye WhatsApp')}
                loadingText={tx(lang, 'Chargement...', 'Ezali...', 'Loading...', 'Inapakia...')}
                icon={<MessageCircle className="w-4 h-4 text-[#00C2A8]" />}
              />
            </button>
            <a
              href={`mailto:${BRAND_INFO.email}?subject=${encodeURIComponent(`NAYOPRO - ${subject}`)}&body=${encodeURIComponent(message)}`}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-slate-300 text-slate-800 font-semibold text-sm hover:bg-slate-50 transition-colors"
            >
              <Mail className="w-4 h-4" />
              {tx(lang, 'Envoyer par Email', 'Tinda na Email', 'Send by Email', 'Tuma kwa Barua Pepe')}
            </a>
          </div>
        </form>
      </div>
    </div>
  );
};
