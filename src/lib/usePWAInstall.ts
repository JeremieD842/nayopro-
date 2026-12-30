import { useEffect, useState } from 'react';
import { APP_BUILD_ID, clearOnlyCacheStorage } from './appAutoUpdate.ts';

const CLIENT_VERSION_KEY = 'nayopro_client_version';
const SW_RELOAD_GUARD_KEY = 'nayopro_sw_reloaded_build_v1';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    let reloading = false;
    const hadController =
      typeof navigator !== 'undefined' &&
      'serviceWorker' in navigator &&
      Boolean(navigator.serviceWorker.controller);

    const onControllerChange = () => {
      if (reloading || !hadController) return;
      try {
        if (window.sessionStorage.getItem(SW_RELOAD_GUARD_KEY) === APP_BUILD_ID) {
          return;
        }
        window.sessionStorage.setItem(SW_RELOAD_GUARD_KEY, APP_BUILD_ID);
      } catch {
        // ignore storage errors
      }
      reloading = true;
      window.location.reload();
    };

    try {
      const prevVersion = window.localStorage.getItem(CLIENT_VERSION_KEY);
      if (prevVersion !== APP_BUILD_ID) {
        window.localStorage.setItem(CLIENT_VERSION_KEY, APP_BUILD_ID);
        // Vide uniquement Cache Storage — ne touche JAMAIS aux jetons de session Admin/Boss
        void clearOnlyCacheStorage();
      }
    } catch {
      // Ignore storage errors
    }

    let activeReg: ServiceWorkerRegistration | null = null;
    const triggerSwUpdate = () => {
      if (document.visibilityState === 'visible' && activeReg) {
        activeReg.update().catch(() => {});
      }
    };

    if ('serviceWorker' in navigator && import.meta.env.PROD) {
      navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
      navigator.serviceWorker
        .register('/sw.js', { updateViaCache: 'none' })
        .then((reg) => {
          activeReg = reg;
          reg.update().catch(() => {});
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
          reg.addEventListener('updatefound', () => {
            const installing = reg.installing;
            if (!installing) return;
            installing.addEventListener('statechange', () => {
              if (installing.state === 'installed' && navigator.serviceWorker.controller) {
                installing.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          });
        })
        .catch(() => {});
      document.addEventListener('visibilitychange', triggerSwUpdate);
      window.addEventListener('focus', triggerSwUpdate);
    }

    const standalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(standalone);

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));

    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
      }
      document.removeEventListener('visibilitychange', triggerSwUpdate);
      window.removeEventListener('focus', triggerSwUpdate);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  const install = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return 'accepted';
    }
    return 'dismissed';
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}
