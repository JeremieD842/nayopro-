import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Send,
  Cog,
  Handshake,
  MessageCircle,
  ShieldAlert,
  ExternalLink,
  AlertTriangle,
  Lightbulb,
} from 'lucide-react';
import { api } from '../lib/api.ts';
import { useLanguage } from '../lib/i18n.tsx';
import {
  detectAssistantInteractionKind,
  getForbiddenAssistantReply,
  getPricingRedirectReply,
  hasPriceAmount,
  isForbiddenAssistantTopic,
  isPricingQuestion,
  mapKnowledgeKeyToCategory,
  matchSiteKnowledgeKey,
  recordAssistantInteraction,
  repondreAssistant,
} from '../lib/nayoAssistantRules.ts';
import type { R32AssistantConfig } from '../../shared/r32Settings.ts';

interface ChatMessageItem {
  id: string;
  sender: 'assistant' | 'user';
  text: string;
  whatsappUrl?: string;
  isWarning?: boolean;
  time: string;
}

type AssistantComposerMode = 'chat' | 'issue' | 'suggestion';

function getAnonVisitorId(): string {
  try {
    const key = 'nayo_chat_anon_id';
    let id = sessionStorage.getItem(key);
    if (!id) {
      id = `a-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
      sessionStorage.setItem(key, id);
    }
    return id;
  } catch {
    return 'anon-session';
  }
}

function nowTimeLabel(isEn: boolean): string {
  return new Date().toLocaleTimeString(isEn ? 'en-US' : 'fr-FR', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

interface NayoAssistantChatProps {
  onOpenAuth?: () => void;
  onOpenConditions?: () => void;
  aboveBottomBar?: boolean;
  assistantConfig?: R32AssistantConfig | null;
}

export const NayoAssistantChat: React.FC<NayoAssistantChatProps> = ({
  onOpenAuth,
  onOpenConditions,
  aboveBottomBar = false,
  assistantConfig,
}) => {
  const { lang } = useLanguage();
  const assistantLang = lang === 'en' ? 'en' : 'fr';
  const isEn = assistantLang === 'en';

  const defaultWelcomeText = isEn
    ? 'Hello! I can help with: registration, payments, library, sellers, experts, and markets. For any current amount, please check the updated announcement banner and in-app rates.'
    : "Bonjour ! Je peux t'aider sur : inscription, paiements, bibliothèque, vendeurs, experts et marchés. Pour tout montant, consulte la bande d'annonces actualisée et les tarifs affichés dans l'application.";
  const customWelcome = assistantConfig?.welcomeMessage?.trim();
  const welcomeText = !isEn && customWelcome ? customWelcome : defaultWelcomeText;

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [composerMode, setComposerMode] = useState<AssistantComposerMode>('chat');
  const [messages, setMessages] = useState<ChatMessageItem[]>([
    {
      id: 'welcome-1',
      sender: 'assistant',
      text: welcomeText,
      time: nowTimeLabel(isEn),
    },
  ]);

  useEffect(() => {
    setMessages((prev) =>
      prev.map((m) => (m.id === 'welcome-1' ? { ...m, text: welcomeText } : m))
    );
  }, [welcomeText]);

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, typing, open]);

  useEffect(() => {
    if (open) {
      const t = window.setTimeout(() => inputRef.current?.focus(), 180);
      return () => window.clearTimeout(t);
    }
  }, [open]);

  const sendMessage = async (rawText: string, explicitMode?: AssistantComposerMode) => {
    const clean = rawText.trim();
    if (!clean || typing) return;

    const activeMode = explicitMode ?? composerMode;

    const userMsg: ChatMessageItem = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: clean,
      time: nowTimeLabel(isEn),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setComposerMode('chat');
    setTyping(true);

    // 1. SÉCURITÉ : refus strict sans détail sensible, sans appel serveur et sans stocker le texte brut
    if (isForbiddenAssistantTopic(clean)) {
      recordAssistantInteraction({ kind: 'question', category: 'SECURITE' });
      await new Promise((r) => setTimeout(r, 200));
      setMessages((prev) => [
        ...prev,
        {
          id: `a-sec-${Date.now()}`,
          sender: 'assistant',
          text: getForbiddenAssistantReply(assistantLang),
          isWarning: true,
          time: nowTimeLabel(isEn),
        },
      ]);
      setTyping(false);
      return;
    }

    // 2. SIGNALEMENT DE PROBLÈME OU PROPOSITION D'AMÉLIORATION (données anonymisées)
    const kind = detectAssistantInteractionKind(clean, activeMode);
    if (kind === 'issue' || kind === 'suggestion') {
      recordAssistantInteraction({
        kind,
        category: kind === 'issue' ? 'PROBLEME' : 'SUGGESTION',
        rawText: clean,
      });
      await new Promise((r) => setTimeout(r, 220));
      setMessages((prev) => [
        ...prev,
        {
          id: `a-fbk-${Date.now()}`,
          sender: 'assistant',
          text:
            kind === 'issue'
              ? isEn
                ? 'Thank you. Your issue report has been logged anonymously for the Administrator (no password or personal data saved).'
                : "Merci. Votre signalement a été transmis de façon anonymisée à l'Administrateur (aucun mot de passe ni donnée personnelle stockée)."
              : isEn
                ? 'Thank you for your improvement idea! It has been logged anonymously for the Administrator.'
                : "Merci pour votre proposition d'amélioration ! Elle a été transmise de façon anonymisée à l'Administrateur.",
          time: nowTimeLabel(isEn),
        },
      ]);
      setTyping(false);
      return;
    }

    // 3. MONTANTS / TARIFS : renvoie systématiquement vers la bande d'annonces / tarifs affichés dans l'app
    if (isPricingQuestion(clean)) {
      recordAssistantInteraction({
        kind: 'question',
        category: 'PRIX_TARIFS',
        rawText: clean,
      });
      await new Promise((r) => setTimeout(r, 220));
      setMessages((prev) => [
        ...prev,
        {
          id: `a-price-${Date.now()}`,
          sender: 'assistant',
          text: getPricingRedirectReply(assistantLang),
          time: nowTimeLabel(isEn),
        },
      ]);
      setTyping(false);
      return;
    }

    // 4. CONNAISSANCES OFFICIELLES DU SITE : inscription, paiements, bibliothèque, vendeurs, experts, marchés
    const matchedKey = matchSiteKnowledgeKey(clean);
    if (matchedKey) {
      recordAssistantInteraction({
        kind: 'question',
        category: mapKnowledgeKeyToCategory(matchedKey),
        rawText: clean,
      });
      await new Promise((r) => setTimeout(r, 220));
      setMessages((prev) => [
        ...prev,
        {
          id: `a-kb-${Date.now()}`,
          sender: 'assistant',
          text: repondreAssistant(clean, assistantLang),
          time: nowTimeLabel(isEn),
        },
      ]);
      setTyping(false);
      return;
    }

    // 5. Question libre : interroge le serveur sans nom/email/mot de passe + double filtre sécurité & prix
    recordAssistantInteraction({
      kind: 'question',
      category: 'GENERAL',
      rawText: clean,
    });
    try {
      const res = await api.chatAssistant({
        message: clean,
        visitorId: getAnonVisitorId(),
      });

      const rawReply =
        typeof res.reply === 'string' && res.reply.trim()
          ? res.reply
          : repondreAssistant(clean, assistantLang);

      const safeReply = isForbiddenAssistantTopic(rawReply)
        ? getForbiddenAssistantReply(assistantLang)
        : hasPriceAmount(rawReply)
          ? getPricingRedirectReply(assistantLang)
          : rawReply;

      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          sender: 'assistant',
          text: safeReply,
          whatsappUrl: res.whatsappUrl,
          isWarning: Boolean(res.strikeCount && res.strikeCount > 0 && res.category === 'SECURITE'),
          time: nowTimeLabel(isEn),
        },
      ]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-fb-${Date.now()}`,
          sender: 'assistant',
          text: repondreAssistant(clean, assistantLang),
          time: nowTimeLabel(isEn),
        },
      ]);
    } finally {
      setTyping(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessage(input);
  };

  const handleQuickAction = (label: string) => {
    void sendMessage(label, 'chat');
  };

  const startComposerMode = (mode: AssistantComposerMode) => {
    setComposerMode(mode);
    inputRef.current?.focus();
  };

  if (assistantConfig?.enabled === false) {
    return null;
  }

  return (
    <>
      {/* Bouton rond Assistant NAYOpro — icône seule, texte en infobulle et aria-label */}
      {!open && (
        <button
          id="nayo-assistant-fab"
          data-btn-id="btn-assistant"
          type="button"
          onClick={() => setOpen(true)}
          title={isEn ? 'NAYOpro Assistant — Questions & help' : 'Assistant NAYOpro — Questions & aide'}
          aria-label={isEn ? 'NAYOpro Assistant — Questions & help' : 'Assistant NAYOpro — Questions & aide'}
          className={`fixed right-[calc(0.625rem+env(safe-area-inset-right,0px))] sm:right-5 z-[9990] group w-11 h-11 sm:w-14 sm:h-14 p-0.5 sm:p-1 rounded-full bg-[#071A3E] text-white border-2 border-[#00C2A8] shadow-[0_6px_18px_rgba(10,140,166,0.35)] hover:bg-[#0A2557] hover:scale-[1.06] active:scale-95 opacity-90 hover:opacity-100 transition-all flex items-center justify-center cursor-pointer ${
            aboveBottomBar
              ? 'bottom-[calc(76px+env(safe-area-inset-bottom,0px))] sm:bottom-20'
              : 'bottom-[calc(76px+env(safe-area-inset-bottom,0px))] sm:bottom-5'
          }`}
        >
          <span className="relative w-full h-full rounded-full overflow-hidden flex items-center justify-center bg-gradient-to-br from-[#0A8CA6] via-[#0A8CA6] to-[#1A1A1A] border border-white/80">
            <span
              className="absolute left-0.5 top-1 w-5 h-5 sm:w-5.5 sm:h-5.5 rounded-full border border-white flex items-center justify-center"
              style={{ backgroundColor: '#0A8CA6' }}
            >
              <Cog className="w-3 h-3 text-white group-hover:rotate-90 transition-transform duration-500" />
            </span>
            <span
              className="absolute right-0.5 bottom-1 w-5 h-5 sm:w-5.5 sm:h-5.5 rounded-full border border-white flex items-center justify-center"
              style={{ backgroundColor: '#1A1A1A' }}
            >
              <Handshake className="w-3 h-3 text-white" />
            </span>
          </span>
        </button>
      )}

      {/* Fenêtre de chat */}
      {open && (
        <div
          id="nayo-assistant-window"
          className={`fixed right-[calc(1rem+env(safe-area-inset-right,0px))] sm:right-4 z-[9995] w-[calc(100vw-2rem-env(safe-area-inset-left,0px)-env(safe-area-inset-right,0px))] sm:w-[calc(100vw-2rem)] max-w-[395px] h-[585px] max-h-[calc(100dvh-11.5rem-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))] sm:max-h-[84vh] bg-white rounded-3xl shadow-[0_20px_60px_rgba(0,0,0,0.32)] border border-slate-200 flex flex-col overflow-hidden transition-all duration-300 ${
            aboveBottomBar
              ? 'bottom-[calc(5rem+env(safe-area-inset-bottom,0px))] sm:bottom-20'
              : 'bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] sm:bottom-4'
          }`}
          role="dialog"
          aria-label={isEn ? 'NAYOpro Assistant' : 'Assistant NAYOpro'}
        >
          <div
            className="px-4 py-3.5 text-white flex items-start justify-between gap-2 shrink-0"
            style={{ background: 'linear-gradient(135deg, #0A8CA6 0%, #07596B 48%, #1A1A1A 100%)' }}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative w-11 h-11 shrink-0">
                <span
                  className="absolute left-0 top-0 w-7 h-7 rounded-full border-2 border-white flex items-center justify-center shadow"
                  style={{ backgroundColor: '#0A8CA6' }}
                >
                  <Cog className="w-3.5 h-3.5 text-white" />
                </span>
                <span
                  className="absolute right-0 bottom-0 w-7 h-7 rounded-full border-2 border-white flex items-center justify-center shadow"
                  style={{ backgroundColor: '#1A1A1A' }}
                >
                  <Handshake className="w-3.5 h-3.5 text-white" />
                </span>
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-black text-sm tracking-wide">
                    {isEn ? 'NAYOpro Assistant' : 'Assistant NAYOpro'}
                  </span>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                </div>
                <p className="text-[10.5px] font-semibold text-white/90 leading-tight mt-0.5">
                  {isEn
                    ? 'No password or sensitive data collected'
                    : 'Aucun mot de passe ni donnée sensible collectée'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label={isEn ? 'Close chat' : 'Fermer le chat'}
              className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center text-white shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-3.5 py-3 space-y-2.5 bg-slate-50"
          >
            {messages.map((m) => {
              const isUser = m.sender === 'user';
              return (
                <div key={m.id} className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-line shadow-sm ${
                      isUser
                        ? 'text-white rounded-br-sm'
                        : m.isWarning
                          ? 'bg-red-50 text-red-900 border border-red-200 rounded-bl-sm'
                          : 'bg-white text-[#1A1A1A] border border-slate-200 rounded-bl-sm'
                    }`}
                    style={isUser ? { backgroundColor: '#0A8CA6' } : undefined}
                  >
                    {m.isWarning && (
                      <div className="flex items-center gap-1.5 font-bold text-red-700 text-[11px] mb-1">
                        <ShieldAlert className="w-3.5 h-3.5" />
                        {isEn ? 'Administrator Contact' : 'Contact Administrateur'}
                      </div>
                    )}
                    <div>{m.text}</div>
                    {m.whatsappUrl && assistantConfig?.handoffWhatsappEnabled !== false && (
                      <a
                        href={m.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        {isEn ? 'Contact NAYOpro on WhatsApp' : 'Contacter NAYOpro sur WhatsApp'}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <div
                      className={`text-[10px] mt-1 text-right ${
                        isUser ? 'text-white/75' : 'text-slate-400'
                      }`}
                    >
                      {m.time}
                    </div>
                  </div>
                </div>
              );
            })}

            {typing && (
              <div className="flex justify-start">
                <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-sm px-4 py-2 text-slate-600 text-sm font-bold shadow-sm">
                  <span className="inline-flex gap-1 items-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#0A8CA6] animate-bounce" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#0A8CA6] animate-bounce [animation-delay:120ms]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#1A1A1A] animate-bounce [animation-delay:240ms]" />
                  </span>
                </div>
              </div>
            )}

            {/* Boutons rapides : les 6 rubriques publiques demandées */}
            <div className="pt-1 grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={typing}
                onClick={() => handleQuickAction(isEn ? 'How to register?' : "Comment s'inscrire ?")}
                className="px-2.5 py-2 rounded-xl text-[11.5px] font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: '#0A8CA6' }}
              >
                {isEn ? 'Registration' : 'Inscription'}
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => handleQuickAction(isEn ? 'Payments' : 'Paiements')}
                className="px-2.5 py-2 rounded-xl text-[11.5px] font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: '#1A1A1A' }}
              >
                {isEn ? 'Payments' : 'Paiements'}
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => handleQuickAction(isEn ? 'Library' : 'Bibliothèque')}
                className="px-2.5 py-2 rounded-xl text-[11.5px] font-bold bg-white shadow-sm hover:bg-cyan-50 disabled:opacity-50 cursor-pointer"
                style={{ color: '#0A8CA6', border: '1.5px solid #0A8CA6' }}
              >
                {isEn ? 'Library' : 'Bibliothèque'}
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => handleQuickAction(isEn ? 'Sellers' : 'Vendeurs')}
                className="px-2.5 py-2 rounded-xl text-[11.5px] font-bold bg-white shadow-sm hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                style={{ color: '#1A1A1A', border: '1.5px solid #1A1A1A' }}
              >
                {isEn ? 'Sellers' : 'Vendeurs'}
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => handleQuickAction(isEn ? 'Experts' : 'Experts')}
                className="px-2.5 py-2 rounded-xl text-[11.5px] font-bold bg-white shadow-sm hover:bg-cyan-50 disabled:opacity-50 cursor-pointer"
                style={{ color: '#071A3E', border: '1.5px solid #071A3E' }}
              >
                {isEn ? 'Experts' : 'Experts'}
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => handleQuickAction(isEn ? 'Markets' : 'Marchés')}
                className="px-2.5 py-2 rounded-xl text-[11.5px] font-bold bg-white shadow-sm hover:bg-emerald-50 disabled:opacity-50 cursor-pointer"
                style={{ color: '#047857', border: '1.5px solid #047857' }}
              >
                {isEn ? 'Markets' : 'Marchés'}
              </button>
            </div>

            {/* Signalement de problème & proposition d'amélioration (anonymisés) */}
            <div className="grid grid-cols-2 gap-1.5 pt-0.5">
              <button
                type="button"
                disabled={typing}
                onClick={() => startComposerMode('issue')}
                className="px-2 py-1.5 rounded-xl text-[11px] font-bold bg-amber-50 text-amber-900 border border-amber-300 hover:bg-amber-100 inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{isEn ? 'Report issue' : 'Signaler un problème'}</span>
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => startComposerMode('suggestion')}
                className="px-2 py-1.5 rounded-xl text-[11px] font-bold bg-sky-50 text-sky-900 border border-sky-300 hover:bg-sky-100 inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Lightbulb className="w-3.5 h-3.5 shrink-0" />
                <span>{isEn ? 'Suggest idea' : 'Proposer amélioration'}</span>
              </button>
            </div>

            {(onOpenAuth || onOpenConditions) && (
              <div className="flex items-center justify-center gap-3 pt-1">
                {onOpenAuth && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenAuth();
                    }}
                    className="text-[11px] font-bold underline cursor-pointer"
                    style={{ color: '#0A8CA6' }}
                  >
                    {isEn ? 'Open Register' : "Ouvrir S'inscrire"}
                  </button>
                )}
                {onOpenConditions && (
                  <button
                    type="button"
                    onClick={() => {
                      setOpen(false);
                      onOpenConditions();
                    }}
                    className="text-[11px] font-bold text-slate-600 underline cursor-pointer"
                  >
                    {isEn ? 'Read Terms' : 'Lire les conditions'}
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="bg-white border-t border-slate-200 shrink-0">
            {composerMode !== 'chat' && (
              <div className="px-3 pt-2 flex items-center justify-between text-[11px] font-bold">
                <span className={composerMode === 'issue' ? 'text-amber-800' : 'text-sky-800'}>
                  {composerMode === 'issue'
                    ? isEn
                      ? 'Anonymous issue report (no password)'
                      : 'Signalement anonymisé (sans mot de passe)'
                    : isEn
                      ? 'Anonymous improvement suggestion'
                      : "Proposition d'amélioration anonymisée"}
                </span>
                <button
                  type="button"
                  onClick={() => setComposerMode('chat')}
                  className="text-slate-500 hover:text-slate-800 underline cursor-pointer"
                >
                  {isEn ? 'Cancel' : 'Annuler'}
                </button>
              </div>
            )}
            <form onSubmit={handleSubmit} className="p-2.5 flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={input}
                disabled={typing}
                onChange={(e) => setInput(e.target.value)}
                placeholder={
                  composerMode === 'issue'
                    ? isEn
                      ? 'Describe the issue...'
                      : 'Décris le problème...'
                    : composerMode === 'suggestion'
                      ? isEn
                        ? 'Write your idea...'
                        : 'Écris ta proposition...'
                      : isEn
                        ? 'Ask your question...'
                        : 'Pose ta question...'
                }
                className="flex-1 px-3.5 py-2.5 rounded-full bg-slate-100 text-sm text-[#1A1A1A] placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0A8CA6] disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={!input.trim() || typing}
                aria-label={isEn ? 'Send' : 'Envoyer'}
                className="w-10 h-10 rounded-full text-white flex items-center justify-center shadow disabled:opacity-40 cursor-pointer shrink-0"
                style={{ backgroundColor: '#0A8CA6' }}
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
