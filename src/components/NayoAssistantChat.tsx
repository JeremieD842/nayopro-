import React, { useEffect, useRef, useState } from 'react';
import { X, Send, Cog, Handshake, MessageCircle, ShieldAlert, ExternalLink } from 'lucide-react';
import { api } from '../lib/api.ts';
import { useLanguage } from '../lib/i18n.tsx';
import {
  getForbiddenAssistantReply,
  isForbiddenAssistantTopic,
  matchSiteKnowledgeKey,
  repondreAssistant,
} from '../lib/nayoAssistantRules.ts';

interface ChatMessageItem {
  id: string;
  sender: 'assistant' | 'user';
  text: string;
  whatsappUrl?: string;
  isWarning?: boolean;
  time: string;
}

function getVisitorId(): string {
  try {
    const key = 'nayo_chat_visitor_id';
    let id = localStorage.getItem(key);
    if (!id) {
      id = `v-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      localStorage.setItem(key, id);
    }
    return id;
  } catch {
    return 'visitor-local';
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
}

export const NayoAssistantChat: React.FC<NayoAssistantChatProps> = ({
  onOpenAuth,
  onOpenConditions,
}) => {
  const { lang } = useLanguage();
  const assistantLang = lang === 'en' ? 'en' : 'fr';
  const isEn = assistantLang === 'en';

  const welcomeText = isEn
    ? 'Hello! I can help with: registration, books, views, community, city publication, payment, and languages.'
    : "Bonjour ! Je peux t'aider sur : inscription, livres, vues, communauté, publication par ville, paiement et langues.";

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [firstName, setFirstName] = useState<string>(() => {
    try {
      return localStorage.getItem('nayo_chat_first_name') || '';
    } catch {
      return '';
    }
  });
  const [messages, setMessages] = useState<ChatMessageItem[]>([
    {
      id: 'welcome-1',
      sender: 'assistant',
      text: welcomeText,
      time: nowTimeLabel(isEn),
    },
  ]);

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

  const sendMessage = async (rawText: string) => {
    const clean = rawText.trim();
    if (!clean || typing) return;

    const userMsg: ChatMessageItem = {
      id: `u-${Date.now()}`,
      sender: 'user',
      text: clean,
      time: nowTimeLabel(isEn),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setTyping(true);

    // 1. SÉCURITÉ : bloqué immédiatement en local sans jamais contacter le serveur ni divulguer quoi que ce soit
    if (isForbiddenAssistantTopic(clean)) {
      await new Promise((r) => setTimeout(r, 250));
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

    // 2. CONNAISSANCES OFFICIELLES DU SITE : réponse instantanée et toujours disponible
    if (matchSiteKnowledgeKey(clean)) {
      await new Promise((r) => setTimeout(r, 280));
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

    // 3. Question hors mots-clés : interroge le serveur avec repli garanti + filtre de sécurité sur la réponse
    try {
      const res = await api.chatAssistant({
        message: clean,
        visitorId: getVisitorId(),
        firstName: firstName || undefined,
      });

      if (res.detectedFirstName && res.detectedFirstName !== firstName) {
        setFirstName(res.detectedFirstName);
        try {
          localStorage.setItem('nayo_chat_first_name', res.detectedFirstName);
        } catch {
          // ignore
        }
      }

      const rawReply = typeof res.reply === 'string' && res.reply.trim()
        ? res.reply
        : repondreAssistant(clean, assistantLang);

      const safeReply = isForbiddenAssistantTopic(rawReply)
        ? getForbiddenAssistantReply(assistantLang)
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
    void sendMessage(label);
  };

  return (
    <>
      {/* Bouton flottant rond en bas à droite — toujours visible et s'ouvre toujours */}
      {!open && (
        <button
          id="nayo-assistant-fab"
          data-btn-id="btn-assistant"
          type="button"
          onClick={() => setOpen(true)}
          aria-label={isEn ? 'Open NAYOpro Assistant' : "Ouvrir l'assistant NAYOpro"}
          className="fixed bottom-20 right-4 sm:bottom-5 sm:right-5 z-[9990] group flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-white border-[3px] border-white shadow-[0_10px_30px_rgba(10,140,166,0.45)] hover:scale-105 active:scale-95 transition-transform cursor-pointer"
        >
          <span
            className="absolute inset-0 rounded-full animate-ping opacity-35"
            style={{ backgroundColor: '#0A8CA6' }}
          />
          <span className="relative w-full h-full rounded-full overflow-hidden flex items-center justify-center bg-gradient-to-br from-[#0A8CA6] via-[#0A8CA6] to-[#1A1A1A]">
            <span
              className="absolute left-1 top-1.5 sm:left-1.5 sm:top-2 w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 border-white flex items-center justify-center shadow-md"
              style={{ backgroundColor: '#0A8CA6' }}
            >
              <Cog className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white group-hover:rotate-90 transition-transform duration-500" />
            </span>
            <span
              className="absolute right-1 bottom-1.5 sm:right-1.5 sm:bottom-2 w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 border-white flex items-center justify-center shadow-md"
              style={{ backgroundColor: '#1A1A1A' }}
            >
              <Handshake className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white" />
            </span>
          </span>
        </button>
      )}

      {/* Fenêtre de chat */}
      {open && (
        <div
          id="nayo-assistant-window"
          className="fixed bottom-4 right-4 z-[9995] w-[calc(100vw-2rem)] max-w-[390px] h-[560px] max-h-[82vh] bg-white rounded-3xl shadow-[0_20px_60px_rgba(0,0,0,0.32)] border border-slate-200 flex flex-col overflow-hidden transition-all duration-300"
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
                  <span className="font-black text-sm tracking-wide">NAYOpro</span>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" />
                </div>
                <p className="text-[11px] font-semibold leading-tight text-white/95">
                  {isEn ? 'NAYOpro Assistant' : 'Assistant NAYOpro'}
                </p>
                <p className="text-[10px] italic text-cyan-100/90 mt-0.5">
                  l&apos;expertise sans frontières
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
                        {isEn ? 'NAYOpro Support' : 'Support NAYOpro'}
                      </div>
                    )}
                    <div>{m.text}</div>
                    {m.whatsappUrl && (
                      <a
                        href={m.whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        {isEn ? 'Contact NAYOpro on WhatsApp' : 'Envoyer sur WhatsApp Nayo Pro'}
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

            {/* Boutons rapides */}
            <div className="pt-1 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={typing}
                onClick={() => handleQuickAction(isEn ? 'How to register?' : "Comment s'inscrire ?")}
                className="px-2.5 py-2 rounded-xl text-[11.5px] font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: '#0A8CA6' }}
              >
                {isEn ? 'Register' : 'Inscription'}
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => handleQuickAction(isEn ? 'Books & Library' : 'Livres et Bibliothèque')}
                className="px-2.5 py-2 rounded-xl text-[11.5px] font-bold text-white shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
                style={{ backgroundColor: '#1A1A1A' }}
              >
                {isEn ? 'Books & Views' : 'Livres & Vues'}
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => handleQuickAction(isEn ? 'Publish by city' : 'Publier par ville')}
                className="px-2.5 py-2 rounded-xl text-[11.5px] font-bold bg-white shadow-sm hover:bg-cyan-50 disabled:opacity-50 cursor-pointer"
                style={{ color: '#0A8CA6', border: '1.5px solid #0A8CA6' }}
              >
                {isEn ? 'City Ad' : 'Publier par ville'}
              </button>
              <button
                type="button"
                disabled={typing}
                onClick={() => handleQuickAction(isEn ? 'Community groups' : 'Communauté et groupes')}
                className="px-2.5 py-2 rounded-xl text-[11.5px] font-bold bg-white shadow-sm hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                style={{ color: '#1A1A1A', border: '1.5px solid #1A1A1A' }}
              >
                {isEn ? 'Community' : 'Communauté'}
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

          <form
            onSubmit={handleSubmit}
            className="p-2.5 bg-white border-t border-slate-200 flex items-center gap-2 shrink-0"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              disabled={typing}
              onChange={(e) => setInput(e.target.value)}
              placeholder={isEn ? 'Ask your question...' : 'Écris ta question...'}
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
      )}
    </>
  );
};
