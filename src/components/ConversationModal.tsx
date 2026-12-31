import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Flag, Megaphone, MessageCircle, Send, ShieldAlert, X } from 'lucide-react';
import { api, buildWhatsAppLink } from '../lib/api.ts';
import { fetchBroadcastsOnline, type BroadcastMessageRecord } from '../lib/firestoreSync.ts';
import { fieldErrorClass, FieldErrorText, focusAndShakeField } from '../lib/formValidation.ts';
import { tx, useLanguage } from '../lib/i18n.tsx';
import { detectMaliciousPayload, MAX_MESSAGE_LENGTH, sanitizeUserInput } from '../lib/security.ts';
import { BusyLabel, useActionLock } from '../lib/useActionLock.ts';
import type { ConversationThread, UserAccount } from '../types.ts';

interface ConversationModalProps {
  currentUser: UserAccount;
  initialConversation?: ConversationThread | null;
  onOpenSos?: (ctx: {
    counterpartName?: string;
    counterpartMatricule?: string;
    counterpartPhone?: string;
    service?: string;
    conversationId?: string;
  }) => void;
  onClose: () => void;
}

export const ConversationModal: React.FC<ConversationModalProps> = ({
  currentUser,
  initialConversation = null,
  onOpenSos,
  onClose,
}) => {
  const { lang } = useLanguage();
  const dateLocale = lang === 'en' ? 'en-US' : lang === 'sw' ? 'sw-KE' : 'fr-FR';
  const quickReportReasons = [
    tx(
      lang,
      "Tentative d'arnaque / demande d'argent suspecte",
      'Komeka moyibi / kosenga mbongo na ndenge ya mabe',
      'Scam attempt / suspicious request for money',
      'Jaribio la utapeli / ombi la pesa la kutiliwa shaka'
    ),
    tx(
      lang,
      'Menace, chantage ou insultes dans la discussion',
      'Bikela ya mabe, kofingana to kotungisa na lisolo',
      'Threats, blackmail, or insults in the chat',
      'Vitisho, usaliti au matusi katika mazungumzo'
    ),
    tx(
      lang,
      'Faux profil ou comportement dangereux',
      'Kombo ya lokuta to ezaleli ya likama',
      'Fake profile or dangerous behavior',
      'Wasifu bandia au tabia hatari'
    ),
  ];
  const [threads, setThreads] = useState<ConversationThread[]>(initialConversation ? [initialConversation] : []);
  const [selectedId, setSelectedId] = useState<string | null>(initialConversation?.id || null);
  const [loading, setLoading] = useState(!initialConversation);
  const [messageText, setMessageText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [broadcasts, setBroadcasts] = useState<BroadcastMessageRecord[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const { isLocked, runLocked } = useActionLock();

  // Signalement direct depuis la conversation
  const [showReportBox, setShowReportBox] = useState(false);
  const [reportReason, setReportReason] = useState('');
  const [reporting, setReporting] = useState(false);
  const [reportSentMsg, setReportSentMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchBroadcastsOnline().catch(() => [] as BroadcastMessageRecord[]),
      api
        .getPublicBroadcasts()
        .then((r) => r.broadcasts || [])
        .catch(() => [] as BroadcastMessageRecord[]),
    ])
      .then(([fsBc, apiBc]) => {
        if (!active) return;
        const merged = new Map<string, BroadcastMessageRecord>();
        [...fsBc, ...apiBc].forEach((b) => {
          if (!b?.message) return;
          const key = b.id || `${b.sender}:${b.message.slice(0, 40)}`;
          if (!merged.has(key)) merged.set(key, b);
        });
        setBroadcasts(
          Array.from(merged.values()).sort(
            (a, b) => (Date.parse(b.createdAt) || 0) - (Date.parse(a.createdAt) || 0)
          )
        );
      })
      .catch(() => {});

    api
      .getConversations()
      .then((res) => {
        if (!active) return;
        const list = res.conversations;
        if (initialConversation && !list.some((c) => c.id === initialConversation.id)) {
          setThreads([initialConversation, ...list]);
        } else {
          setThreads(list);
        }
        if (!selectedId && list.length > 0) {
          setSelectedId(initialConversation?.id || list[0].id);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [initialConversation?.id]);

  const activeThread = threads.find((t) => t.id === selectedId) || threads[0] || null;

  const isClientSide = activeThread ? activeThread.clientUserId === currentUser.id : true;
  const otherName = activeThread ? (isClientSide ? activeThread.partnerName : activeThread.clientName) : '';
  const otherMatricule = activeThread ? (isClientSide ? activeThread.partnerMatricule : activeThread.clientMatricule) : '';
  const otherPhone = activeThread ? (isClientSide ? activeThread.partnerPhone : activeThread.clientPhone) : '';
  const otherUserId = activeThread ? (isClientSide ? activeThread.partnerUserId : activeThread.clientUserId) : '';

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread) return;
    const rawMsg = messageText.trim();
    if (!rawMsg) {
      const msg = tx(lang, 'Veuillez écrire un message avant d’envoyer.', 'Koma sango liboso ya kotinda.', 'Please write a message before sending.', 'Tafadhali andika ujumbe kabla ya kutuma.');
      setFieldErrors((prev) => ({ ...prev, msg }));
      focusAndShakeField('conv-msg-input');
      return;
    }
    const threat = detectMaliciousPayload(rawMsg);
    if (threat.malicious) {
      setErrorMsg('Contenu suspect bloqué par sécurité.');
      return;
    }
    const cleanMsg = sanitizeUserInput(rawMsg, MAX_MESSAGE_LENGTH);
    if (!cleanMsg) {
      const msg = tx(lang, 'Message invalide.', 'Sango ezali malamu te.', 'Invalid message.', 'Ujumbe si sahihi.');
      setFieldErrors((prev) => ({ ...prev, msg }));
      focusAndShakeField('conv-msg-input');
      return;
    }
    setFieldErrors((prev) => ({ ...prev, msg: '' }));
    setErrorMsg(null);
    await runLocked('conv-send', async () => {
      setSending(true);
      try {
        const res = await api.sendConversationMessage(activeThread.id, cleanMsg);
        setThreads((prev) => prev.map((t) => (t.id === res.conversation.id ? res.conversation : t)));
        setMessageText('');
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : tx(lang, 'Erreur envoi message.', 'Libunga ntango ya kotinda sango.', 'Error sending message.', 'Hitilafu ya kutuma ujumbe.')
        );
      } finally {
        setSending(false);
      }
    });
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || reportReason.trim().length < 4) {
      const msg = tx(
        lang,
        'Veuillez décrire le problème (min. 4 caractères).',
        'Limbola likambo (ata makomi 4).',
        'Please describe the issue (min. 4 characters).',
        'Tafadhali eleza tatizo (angalau herufi 4).'
      );
      setFieldErrors((prev) => ({ ...prev, report: msg }));
      setErrorMsg(msg);
      focusAndShakeField('conv-report-reason');
      return;
    }
    setFieldErrors((prev) => ({ ...prev, report: '' }));
    setErrorMsg(null);
    await runLocked('conv-report', async () => {
      setReporting(true);
      try {
        await api.createReport({
          targetType: 'conversation',
          targetId: activeThread.id,
          providerId: activeThread.partnerProviderId,
          conversationId: activeThread.id,
          reportedUserId: otherUserId,
          reason: reportReason.trim(),
        });
        setThreads((prev) =>
          prev.map((t) =>
            t.id === activeThread.id ? { ...t, reported: true, reportCount: (t.reportCount || 0) + 1 } : t
          )
        );
        setShowReportBox(false);
        setReportReason('');
        setReportSentMsg(
          tx(
            lang,
            `Alerte envoyée directement à l'Administrateur NAYOPRO avec votre nom (${currentUser.name}), votre Code Matricule (${currentUser.matricule || '-'}) et cette conversation.`,
            `Liyebisi etindami mbala moko epai ya Mokambi ya NAYOPRO na kombo na yo (${currentUser.name}), Kode Matricule na yo (${currentUser.matricule || '-'}) mpe lisolo oyo.`,
            `Alert sent directly to the NAYOPRO Administrator with your name (${currentUser.name}), your ID Code (${currentUser.matricule || '-'}), and this conversation.`,
            `Tahadhari imetumwa moja kwa moja kwa Msimamizi wa NAYOPRO pamoja na jina lako (${currentUser.name}), Msimbo wako (${currentUser.matricule || '-'}), na mazungumzo haya.`
          )
        );
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : tx(lang, 'Erreur lors du signalement.', 'Libunga ntango ya kotinda liyebisi.', 'Error while reporting.', 'Hitilafu wakati wa kuripoti.')
        );
      } finally {
        setReporting(false);
      }
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/55 backdrop-blur-sm flex items-end sm:items-center justify-center sm:p-4 pt-safe">
      <div className="bg-white w-full sm:max-w-4xl h-[calc(100dvh-env(safe-area-inset-top,0px))] max-h-[calc(100dvh-env(safe-area-inset-top,0px))] sm:h-[82vh] sm:max-h-[82vh] rounded-t-3xl sm:rounded-3xl overflow-hidden flex flex-col border border-slate-200 shadow-2xl pb-safe sm:pb-0">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#071A3E] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <MessageCircle className="w-5 h-5 text-[#00C2A8] shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base truncate">
                {activeThread
                  ? `${tx(lang, 'Discussion :', 'Lisolo :', 'Chat:', 'Mazungumzo:')} ${otherName}`
                  : tx(lang, 'Mes Discussions NAYOPRO', 'Masolo na ngai NAYOPRO', 'My NAYOPRO Chats', 'Mazungumzo Yangu ya NAYOPRO')}
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                {activeThread
                  ? `${tx(lang, 'Matricule :', 'Matricule :', 'ID Code:', 'Nambari:')} ${otherMatricule} · ${activeThread.subject}`
                  : tx(
                      lang,
                      'Discussions protégées et surveillées contre les arnaques et menaces',
                      'Masolo ebatelami mpe ekengelami mpo na moyibi te',
                      'Chats protected and monitored against scams and threats',
                      'Mazungumzo yanalindwa na kufuatiliwa dhidi ya utapeli na vitisho'
                    )}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onOpenSos && (
              <button
                type="button"
                onClick={() =>
                  onOpenSos({
                    counterpartName: otherName || undefined,
                    counterpartMatricule: otherMatricule || undefined,
                    counterpartPhone: otherPhone || undefined,
                    service: activeThread?.subject,
                    conversationId: activeThread?.id,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-extrabold transition-colors whitespace-nowrap"
              >
                <AlertTriangle className="w-3.5 h-3.5" />
                SOS
              </button>
            )}
            {activeThread && (
              <button
                type="button"
                onClick={() => {
                  setShowReportBox((v) => !v);
                  setReportSentMsg(null);
                  setErrorMsg(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-[#071A3E] text-xs font-extrabold transition-colors whitespace-nowrap"
              >
                <Flag className="w-3.5 h-3.5" />
                {tx(lang, 'Signaler', 'Yebisa', 'Report', 'Ripoti')}
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label={tx(lang, 'Fermer les discussions', 'Kanga masolo', 'Close chats', 'Funga mazungumzo')}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Annonces Officielles NAYOPRO (toujours visibles en haut) */}
        {broadcasts.length > 0 && (
          <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-200 max-h-36 overflow-y-auto space-y-2 shrink-0">
            <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#071A3E]">
              <Megaphone className="w-4 h-4 text-[#00A38C] shrink-0" />
              <span>
                {tx(lang, 'Annonces Officielles NAYOPRO', 'Bansango ya Leta NAYOPRO', 'Official NAYOPRO Announcements', 'Matangazo Rasmi ya NAYOPRO')} ({broadcasts.length})
              </span>
            </div>
            <div className="space-y-1.5">
              {broadcasts.slice(0, 5).map((b) => (
                <div key={b.id} className="rounded-xl bg-white border border-amber-200 px-3 py-2 text-xs">
                  <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-[#0A2A5E]">
                    <span>{b.sender}</span>
                    {b.createdAt && (
                      <span className="font-mono-num text-slate-400">
                        {new Date(b.createdAt).toLocaleDateString(dateLocale)}
                      </span>
                    )}
                  </div>
                  <p className="text-slate-800 whitespace-pre-wrap mt-0.5">{b.message}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Corps : Liste à gauche + Fil de discussion à droite */}
        <div className="flex-1 min-h-0 flex flex-col sm:flex-row">
          {/* Liste des fils */}
          <aside className="sm:w-64 border-b sm:border-b-0 sm:border-r border-slate-200 bg-slate-50 overflow-y-auto max-h-40 sm:max-h-none shrink-0">
            {loading ? (
              <p className="p-4 text-xs text-slate-500">
                {tx(lang, 'Chargement des discussions...', 'Ezali kofungola masolo...', 'Loading chats...', 'Inapakia mazungumzo...')}
              </p>
            ) : threads.length === 0 ? (
              <p className="p-4 text-xs text-slate-500">
                {tx(
                  lang,
                  'Aucune discussion pour le moment. Contactez un Expert ou Vendeur pour démarrer.',
                  'Lisolo moko te sikoyo. Benga Moyebi to Moteki mpo na kobanda.',
                  'No conversations yet. Contact an Expert or Seller to start.',
                  'Hakuna mazungumzo bado. Wasiliana na Mtaalamu au Muuzaji kuanza.'
                )}
              </p>
            ) : (
              <div className="divide-y divide-slate-200">
                {threads.map((thread) => {
                  const isCli = thread.clientUserId === currentUser.id;
                  const title = isCli ? thread.partnerName : thread.clientName;
                  const code = isCli ? thread.partnerMatricule : thread.clientMatricule;
                  const active = activeThread?.id === thread.id;
                  return (
                    <button
                      key={thread.id}
                      type="button"
                      onClick={() => {
                        setSelectedId(thread.id);
                        setShowReportBox(false);
                        setReportSentMsg(null);
                        setErrorMsg(null);
                      }}
                      className={`w-full text-left p-3.5 transition-colors ${
                        active ? 'bg-[#00C2A8]/20 text-[#071A3E]' : 'hover:bg-white'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold text-xs text-[#0A2A5E] truncate">{title}</span>
                        {thread.reported && (
                          <span className="px-1.5 py-0.5 rounded bg-red-100 text-red-700 text-[10px] font-bold shrink-0">
                            {tx(lang, 'Signalé', 'Eyebisami', 'Reported', 'Imeripotiwa')}
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono-num text-slate-500 mt-0.5">{code}</p>
                      <p className="text-[11px] text-slate-600 truncate mt-0.5">{thread.subject}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Zone messages */}
          <div className="flex-1 min-h-0 flex flex-col bg-white">
            {!activeThread ? (
              <div className="flex-1 flex items-center justify-center p-6 text-center text-xs text-slate-500">
                {tx(
                  lang,
                  'Sélectionnez une discussion pour afficher les messages.',
                  'Pona lisolo moko mpo na komona bansango.',
                  'Select a conversation to view messages.',
                  'Chagua mazungumzo ili kuona ujumbe.'
                )}
              </div>
            ) : (
              <>
                {/* Bandeau alerte signalement ou sécurité */}
                {reportSentMsg && (
                  <div className="mx-4 mt-3 p-3 rounded-xl bg-emerald-50 border border-emerald-300 text-xs font-bold text-emerald-900 flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{reportSentMsg}</span>
                  </div>
                )}

                {errorMsg && (
                  <div className="mx-4 mt-3 p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
                    {errorMsg}
                  </div>
                )}

                {showReportBox && (
                  <form
                    noValidate
                    onSubmit={handleSubmitReport}
                    className="mx-4 mt-3 p-4 rounded-2xl bg-red-50 border-2 border-red-300 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-extrabold text-red-800 flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4" />
                        {tx(
                          lang,
                          `Signaler ${otherName} (${otherMatricule}) à l'Administrateur NAYOPRO`,
                          `Yebisa ${otherName} (${otherMatricule}) epai ya Mokambi ya NAYOPRO`,
                          `Report ${otherName} (${otherMatricule}) to the NAYOPRO Administrator`,
                          `Ripoti ${otherName} (${otherMatricule}) kwa Msimamizi wa NAYOPRO`
                        )}
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowReportBox(false)}
                        className="text-xs font-bold text-red-700 hover:underline"
                      >
                        {tx(lang, 'Annuler', 'Tika', 'Cancel', 'Ghairi')}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {quickReportReasons.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => {
                            setReportReason(preset);
                            setFieldErrors((prev) => ({ ...prev, report: '' }));
                          }}
                          className="px-2.5 py-1 rounded-lg bg-white border border-red-200 text-[11px] font-semibold text-red-800 hover:bg-red-100"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>
                    <div>
                      <textarea
                        id="conv-report-reason"
                        rows={2}
                        value={reportReason}
                        onChange={(e) => {
                          setReportReason(e.target.value);
                          if (fieldErrors.report) setFieldErrors((prev) => ({ ...prev, report: '' }));
                        }}
                        placeholder={tx(
                          lang,
                          'Expliquez la menace, arnaque ou insulte...',
                          'Limbola likambo ya mabe, moyibi to mafinga...',
                          'Explain the threat, scam, or insult...',
                          'Eleza tishio, utapeli au tusi...'
                        )}
                        className={fieldErrorClass(Boolean(fieldErrors.report), 'w-full rounded-xl border border-red-300 bg-white px-3 py-2 text-xs')}
                      />
                      <FieldErrorText message={fieldErrors.report} />
                    </div>
                    <button
                      type="submit"
                      disabled={reporting || isLocked('conv-report')}
                      className="w-full py-2.5 rounded-xl bg-red-600 text-white text-xs font-extrabold hover:bg-red-700 disabled:opacity-60"
                    >
                      <BusyLabel
                        busy={reporting || isLocked('conv-report')}
                        label={tx(
                          lang,
                          "Envoyer Alerte Rouge à l'Administrateur NAYOPRO",
                          'Tinda Liyebisi ya Motane epai ya Mokambi ya NAYOPRO',
                          'Send Red Alert to NAYOPRO Administrator',
                          'Tuma Tahadhari Nyekundu kwa Msimamizi wa NAYOPRO'
                        )}
                        loadingText={tx(lang, 'Chargement...', 'Ezali kotinda...', 'Loading...', 'Inapakia...')}
                      />
                    </button>
                  </form>
                )}

                {/* Fil de messages */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#F5F7FB]">
                  {activeThread.messages.length === 0 ? (
                    <div className="p-4 rounded-2xl bg-white border border-slate-200 text-center text-xs text-slate-500">
                      {tx(
                        lang,
                        'Démarrez la discussion ci-dessous. NAYOPRO protège vos échanges.',
                        'Banda lisolo awa na se. NAYOPRO ebatelaka masolo na yo.',
                        'Start the conversation below. NAYOPRO protects your messages.',
                        'Anza mazungumzo hapa chini. NAYOPRO inalinda ujumbe wako.'
                      )}
                    </div>
                  ) : (
                    activeThread.messages.map((msg) => {
                      const mine = msg.senderUserId === currentUser.id;
                      return (
                        <div key={msg.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                          <div
                            className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs space-y-1 shadow-xs ${
                              mine
                                ? 'bg-[#0A2A5E] text-white'
                                : 'bg-white border border-slate-200 text-slate-900'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-3 text-[10px] opacity-80">
                              <span className="font-bold">
                                {msg.senderName} ({msg.senderMatricule})
                              </span>
                              <span className="font-mono-num">
                                {new Date(msg.createdAt).toLocaleTimeString(dateLocale, {
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                            <p className="leading-relaxed whitespace-pre-wrap">{msg.text}</p>
                            {msg.suspectFlagged && (
                              <p className="text-[10px] font-bold text-amber-300 bg-red-900/50 px-2 py-0.5 rounded inline-flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                {tx(
                                  lang,
                                  'Alerte sécurité détectée',
                                  'Liyebisi ya bokengi emonani',
                                  'Security alert detected',
                                  'Tahadhari ya usalama imegunduliwa'
                                )}
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>

                {/* Pied : Composer + lien WhatsApp */}
                <form noValidate onSubmit={handleSend} className="p-3 border-t border-slate-200 bg-white space-y-2">
                  <div className="flex items-center gap-2">
                    <input
                      id="conv-msg-input"
                      type="text"
                      value={messageText}
                      onChange={(e) => {
                        setMessageText(e.target.value);
                        if (fieldErrors.msg) setFieldErrors((prev) => ({ ...prev, msg: '' }));
                      }}
                      placeholder={tx(
                        lang,
                        'Écrire votre message ici...',
                        'Koma sango na yo awa...',
                        'Write your message here...',
                        'Andika ujumbe wako hapa...'
                      )}
                      className={fieldErrorClass(Boolean(fieldErrors.msg), 'flex-1 h-11 rounded-xl border border-slate-300 px-3.5 text-sm focus:border-[#00C2A8] focus:outline-none')}
                    />
                    <button
                      type="submit"
                      disabled={sending || isLocked('conv-send')}
                      className="h-11 px-4 rounded-xl bg-[#00C2A8] text-[#0A2A5E] text-xs font-extrabold inline-flex items-center gap-1.5 hover:bg-[#00d4b7] disabled:opacity-50"
                    >
                      <BusyLabel
                        busy={sending || isLocked('conv-send')}
                        label={tx(lang, 'Envoyer', 'Tinda', 'Send', 'Tuma')}
                        loadingText={tx(lang, 'Chargement...', 'Ezali kotinda...', 'Loading...', 'Inapakia...')}
                        icon={<Send className="w-4 h-4" />}
                      />
                    </button>
                  </div>
                  <FieldErrorText message={fieldErrors.msg} />
                  {otherPhone && (
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>
                        {tx(
                          lang,
                          'Si urgence ou menace, cliquez sur le bouton rouge Signaler en haut.',
                          'Soki likambo ya mbangu to ya mabe, fina buto Yebisa na likolo.',
                          'If urgent or threatened, click the Report button at the top.',
                          'Kama kuna dharura au tishio, bofya kitufe cha Ripoti hapo juu.'
                        )}
                      </span>
                      <a
                        href={buildWhatsAppLink(
                          tx(
                            lang,
                            `Bonjour ${otherName}, suite à notre discussion sur NAYOPRO (${activeThread.subject}).`,
                            `Mbote ${otherName}, na kolanda lisolo na biso na NAYOPRO (${activeThread.subject}).`,
                            `Hello ${otherName}, following up on our NAYOPRO chat (${activeThread.subject}).`,
                            `Habari ${otherName}, kufuatia mazungumzo yetu kwenye NAYOPRO (${activeThread.subject}).`
                          ),
                          otherPhone
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-bold text-[#0A2A5E] hover:underline"
                      >
                        {tx(lang, 'Continuer sur WhatsApp', 'Koba na WhatsApp', 'Continue on WhatsApp', 'Endelea kwenye WhatsApp')}{' '}
                        ({otherPhone})
                      </a>
                    </div>
                  )}
                </form>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
