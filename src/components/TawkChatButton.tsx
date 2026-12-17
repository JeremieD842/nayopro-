import React, { useEffect, useState } from 'react';
import { MessageCircle } from 'lucide-react';

interface TawkWindow extends Window {
  Tawk_API?: {
    showWidget?: () => void;
    hideWidget?: () => void;
    maximize?: () => void;
    popup?: () => void;
    isChatMaximized?: () => boolean;
  };
  __nayoOpenTawkPending?: boolean;
  __nayoTawkMaximized?: boolean;
}

export const TawkChatButton: React.FC = () => {
  const [chatOpen, setChatOpen] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return Boolean((window as TawkWindow).__nayoTawkMaximized);
  });

  useEffect(() => {
    const win = window as TawkWindow;
    if (!win.__nayoTawkMaximized && win.Tawk_API?.hideWidget) {
      try {
        win.Tawk_API.hideWidget();
      } catch {
        // Ignore if widget is not yet initialized
      }
    }

    const onTawkState = (evt: Event) => {
      const detail = (evt as CustomEvent<{ open?: boolean }>).detail;
      setChatOpen(Boolean(detail?.open));
    };

    window.addEventListener('nayo-tawk-state', onTawkState);
    return () => {
      window.removeEventListener('nayo-tawk-state', onTawkState);
      if (win.Tawk_API?.hideWidget) {
        try {
          win.Tawk_API.hideWidget();
        } catch {
          // Ignore cleanup errors
        }
      }
    };
  }, []);

  if (chatOpen) return null;

  const handleOpenTawk = () => {
    const win = window as TawkWindow;
    const api = win.Tawk_API;
    if (api && (api.maximize || api.showWidget)) {
      try {
        api.showWidget?.();
        if (api.maximize) {
          api.maximize();
          setChatOpen(true);
        } else {
          api.popup?.();
        }
      } catch {
        win.__nayoOpenTawkPending = true;
      }
    } else {
      win.__nayoOpenTawkPending = true;
    }
  };

  return (
    <button
      type="button"
      onClick={handleOpenTawk}
      aria-label="Tawk.to Chat"
      className="fixed bottom-[80px] right-4 z-40 w-12 h-12 rounded-full bg-[#071A3E] hover:bg-[#0A2A5E] border-2 border-[#00C2A8] text-[#00C2A8] shadow-lg flex items-center justify-center transition-transform active:scale-95 cursor-pointer"
    >
      <MessageCircle className="w-6 h-6" strokeWidth={2.3} />
    </button>
  );
};
