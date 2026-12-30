import React, { useState } from 'react';
import { MessageCircle, Send, X } from 'lucide-react';
import { useLanguage } from '../lib/i18n.tsx';
import { NayoLivingLogo } from './NayoLivingLogo.tsx';

const SUPPORT_STRINGS: Record<
  string,
  {
    title: string;
    greeting: string;
    q1: string;
    q2: string;
    q3: string;
    q4: string;
    placeholder: string;
    send: string;
    offlineNote: string;
  }
> = {
  fr: {
    title: 'Support Client NAYOpro',
    greeting: 'Bonjour ! Comment pouvons-nous vous aider ?',
    q1: 'J’ai une question',
    q2: 'Dites-m’en plus',
    q3: 'Problème de paiement',
    q4: 'Parler au Fondateur',
    placeholder: 'Écrivez ici et appuyez sur Entrée...',
    send: 'Envoyer',
    offlineNote: 'Nos experts et administrateurs vous répondent en direct.',
  },
  en: {
    title: 'NAYOpro Customer Support',
    greeting: 'Hi! How can we help?',
    q1: 'I have a question',
    q2: 'Tell me more',
    q3: 'Payment issue',
    q4: 'Talk to Founder',
    placeholder: 'Type here and press enter...',
    send: 'Send',
    offlineNote: 'Our experts and administrators reply live.',
  },
  ln: {
    title: 'Lisungi ya NAYOpro',
    greeting: 'Mbote ! Ndenge nini tokoki kosalisa yo ?',
    q1: 'Nazali na motuna',
    q2: 'Lobela ngai mingi',
    q3: 'Likambo ya lifuti',
    q4: 'Koloba na Mokambi',
    placeholder: 'Koma awa mpe finaka Enter...',
    send: 'Tinda',
    offlineNote: 'Bato ya Mayele mpe Bakambi bazali koyano.',
  },
  sw: {
    title: 'Msaada wa NAYOpro',
    greeting: 'Hujambo! Tunawezaje kukusaidia?',
    q1: 'Nina swali',
    q2: 'Niambie zaidi',
    q3: 'Tatizo la malipo',
    q4: 'Ongea na Mkuu',
    placeholder: 'Andika hapa na bonyeza Enter...',
    send: 'Tuma',
    offlineNote: 'Wataalamu na viongozi wanajibu moja kwa moja.',
  },
  pt: {
    title: 'Suporte ao Cliente NAYOpro',
    greeting: 'Olá! Como podemos ajudar?',
    q1: 'Tenho uma dúvida',
    q2: 'Diga-me mais',
    q3: 'Problema de pagamento',
    q4: 'Falar com o Fundador',
    placeholder: 'Digite aqui e pressione Enter...',
    send: 'Enviar',
    offlineNote: 'Nossos especialistas respondem ao vivo.',
  },
  es: {
    title: 'Soporte al Cliente NAYOpro',
    greeting: '¡Hola! ¿Cómo podemos ayudarle?',
    q1: 'Tengo una pregunta',
    q2: 'Cuéntame más',
    q3: 'Problema de pago',
    q4: 'Hablar con el Fundador',
    placeholder: 'Escribe aquí y presiona Enter...',
    send: 'Enviar',
    offlineNote: 'Nuestros expertos responden en directo.',
  },
  zh: {
    title: 'NAYOpro 客户支持',
    greeting: '您好！请问有什么可以帮您的？',
    q1: '我有疑问',
    q2: '告诉我更多',
    q3: '支付问题',
    q4: '联系创始人',
    placeholder: '在此输入并按回车...',
    send: '发送',
    offlineNote: '我们的专家和管理员随时在线回复。',
  },
  ar: {
    title: 'دعم عملاء NAYOpro',
    greeting: 'مرحباً! كيف يمكننا مساعدتك؟',
    q1: 'لدي سؤال',
    q2: 'أخبرني بالمزيد',
    q3: 'مشكلة في الدفع',
    q4: 'التحدث إلى المؤسس',
    placeholder: 'اكتب هنا واضغط إدخال...',
    send: 'إرسال',
    offlineNote: 'خبراؤنا ومسؤولينا يردون مباشرة.',
  },
};

export const TawkChatButton: React.FC = () => {
  const { lang } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Array<{ sender: 'support' | 'user'; text: string }>>([]);
  const [inputVal, setInputVal] = useState('');

  const t = SUPPORT_STRINGS[lang] || SUPPORT_STRINGS.fr;

  const handleSend = (txt?: string) => {
    const textToSend = txt || inputVal;
    if (!textToSend.trim()) return;
    const nextMsgs = [...messages, { sender: 'user' as const, text: textToSend }];
    setMessages(nextMsgs);
    if (!txt) setInputVal('');

    setTimeout(() => {
      setMessages([
        ...nextMsgs,
        {
          sender: 'support',
          text:
            lang === 'en'
              ? 'Thank you for your message. An administrator or expert will assist you shortly.'
              : lang === 'ln'
              ? 'Melesi mpo na message na yo. Mokambi to expert akopesa yo eyano noki.'
              : lang === 'sw'
              ? 'Asante kwa ujumbe wako. Msimamizi au mtaalamu atakusaidia hivi karibuni.'
              : 'Merci pour votre message. Un administrateur ou expert va vous répondre très rapidement.',
        },
      ]);
    }, 1000);
  };

  return (
    <>
      {isOpen && (
        <div className="fixed bottom-[140px] right-4 z-50 w-[340px] sm:w-[380px] bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4">
          <div className="bg-[#071A3E] text-white px-4 py-3.5 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-slate-900 flex items-center justify-center shrink-0 overflow-hidden border border-white/20 p-0.5">
                <NayoLivingLogo size="sm" showText={false} />
              </div>
              <div>
                <h4 className="font-display font-black text-sm">{t.title}</h4>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="text-[10px] text-emerald-300 font-bold uppercase tracking-wider">En Ligne / Online</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 bg-slate-50 dark:bg-slate-950 flex-1 min-h-[260px] max-h-[340px] overflow-y-auto space-y-3">
            <div className="flex items-start gap-2">
              <div className="w-7 h-7 rounded-full bg-[#071A3E] text-[#FFC107] font-bold text-xs flex items-center justify-center shrink-0">
                AI
              </div>
              <div className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-2xl rounded-tl-none p-3 shadow-xs text-xs font-semibold leading-relaxed max-w-[80%]">
                {t.greeting}
              </div>
            </div>

            {messages.map((m, idx) => (
              <div
                key={idx}
                className={`flex items-start gap-2 ${m.sender === 'user' ? 'flex-row-reverse' : ''}`}
              >
                {m.sender === 'support' && (
                  <div className="w-7 h-7 rounded-full bg-slate-900 flex items-center justify-center shrink-0 overflow-hidden border border-white/20 p-0.5">
                    <NayoLivingLogo size="sm" showText={false} />
                  </div>
                )}
                <div
                  className={`rounded-2xl p-3 shadow-xs text-xs font-semibold leading-relaxed max-w-[80%] ${
                    m.sender === 'user'
                      ? 'bg-[#1490A8] text-white rounded-tr-none'
                      : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-tl-none'
                  }`}
                >
                  {m.text}
                </div>
              </div>
            ))}

            {messages.length === 0 && (
              <div className="pt-2 grid grid-cols-1 gap-1.5">
                {[t.q1, t.q2, t.q3, t.q4].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => handleSend(chip)}
                    className="text-left bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-[#071A3E] dark:text-[#FFC107] rounded-xl px-3 py-2 text-xs font-bold transition-colors shadow-xs"
                  >
                    💬 {chip}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
            <input
              type="text"
              value={inputVal}
              onChange={(e) => setInputVal(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSend();
              }}
              placeholder={t.placeholder}
              className="flex-1 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#1490A8]"
            />
            <button
              type="button"
              onClick={() => handleSend()}
              className="w-10 h-10 rounded-xl bg-[#071A3E] hover:bg-[#0A2A5E] text-[#FFC107] flex items-center justify-center transition-colors shadow-sm shrink-0"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
          <div className="px-3 py-1.5 bg-slate-100 dark:bg-slate-950 text-[10px] text-slate-500 dark:text-slate-400 text-center font-bold">
            {t.offlineNote}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Support Client NAYOpro"
        className="fixed bottom-[80px] right-4 z-40 w-12 h-12 rounded-full bg-[#071A3E] hover:bg-[#0A2A5E] border-2 border-[#00C2A8] text-[#00C2A8] shadow-lg flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
      >
        <MessageCircle className="w-6 h-6" strokeWidth={2.3} />
      </button>
    </>
  );
};
