// Gestionnaire d'auto-actualisation NAYOpro sans déconnexion Admin/Boss.
// Ne supprime JAMAIS localStorage, les jetons de session Admin, ni Firebase Auth.

const BUILD_RELOAD_GUARD_KEY = 'nayopro_reloaded_for_build_v1';
const ADMIN_MENU_SESSION_KEY = 'nayopro_admin_active_menu_v1';
const ADMIN_EMBEDDED_PAGE_SESSION_KEY = 'nayopro_admin_embedded_page_v1';
const CHECK_INTERVAL_MS = 2 * 60 * 1000;

export const APP_BUILD_ID: string =
  typeof __APP_BUILD_ID__ !== 'undefined' && __APP_BUILD_ID__
    ? __APP_BUILD_ID__
    : 'dev';

export const APP_BUILD_TIME: string =
  typeof __APP_BUILD_TIME__ !== 'undefined' && __APP_BUILD_TIME__
    ? __APP_BUILD_TIME__
    : '';

export interface AppUpdateCheckResult {
  updated: boolean;
  remoteBuildId: string | null;
}

let inFlightCheck: Promise<AppUpdateCheckResult> | null = null;
let reloadScheduled = false;

export function saveAdminActiveMenu(menuId: string): void {
  if (typeof window === 'undefined' || !menuId || menuId === 'ciel-ouvert') return;
  try {
    window.sessionStorage.setItem(ADMIN_MENU_SESSION_KEY, menuId);
  } catch {
    // ignore storage errors
  }
}

export function getSavedAdminActiveMenu(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const val = window.sessionStorage.getItem(ADMIN_MENU_SESSION_KEY) || null;
    return val === 'ciel-ouvert' ? null : val;
  } catch {
    return null;
  }
}

const VALID_PERSISTED_ADMIN_PAGES = ['home', 'experts', 'market', 'profile', 'wallet'] as const;
export type PersistedAdminEmbeddedPage = (typeof VALID_PERSISTED_ADMIN_PAGES)[number];

export function saveAdminEmbeddedPage(page: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (
      page &&
      page !== 'ciel-ouvert' &&
      (VALID_PERSISTED_ADMIN_PAGES as readonly string[]).includes(page)
    ) {
      window.sessionStorage.setItem(ADMIN_EMBEDDED_PAGE_SESSION_KEY, page);
    } else {
      window.sessionStorage.removeItem(ADMIN_EMBEDDED_PAGE_SESSION_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getSavedAdminEmbeddedPage(): PersistedAdminEmbeddedPage | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.sessionStorage.getItem(ADMIN_EMBEDDED_PAGE_SESSION_KEY);
    if (!raw || raw === 'ciel-ouvert') return null;
    return (VALID_PERSISTED_ADMIN_PAGES as readonly string[]).includes(raw)
      ? (raw as PersistedAdminEmbeddedPage)
      : null;
  } catch {
    return null;
  }
}

export async function clearOnlyCacheStorage(): Promise<void> {
  if (typeof window === 'undefined' || !('caches' in window)) return;
  try {
    const keys = await window.caches.keys();
    await Promise.all(keys.map((key) => window.caches.delete(key).catch(() => false)));
  } catch {
    // ignore cache errors
  }
}

export async function triggerServiceWorkerUpdate(): Promise<void> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const regs = await navigator.serviceWorker.getRegistrations();
    await Promise.all(
      regs.map(async (reg) => {
        try {
          reg.active?.postMessage({ type: 'CLEAR_ALL_CACHES' });
        } catch {
          // ignore postMessage errors
        }
        try {
          await reg.update();
        } catch {
          // ignore update errors
        }
        try {
          if (reg.waiting) {
            reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        } catch {
          // ignore skipWaiting errors
        }
      })
    );
  } catch {
    // ignore SW errors
  }
}

async function fetchRemoteBuildId(): Promise<string | null> {
  const ts = Date.now();
  const endpoints = [`/version.json?t=${ts}`, `/api/version?t=${ts}`];
  for (const url of endpoints) {
    try {
      const res = await fetch(url, {
        method: 'GET',
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache',
        },
      });
      if (!res.ok) continue;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) continue;
      const data = (await res.json()) as { buildId?: unknown };
      if (typeof data?.buildId === 'string' && data.buildId.trim().length > 0) {
        return data.buildId.trim();
      }
    } catch {
      // try next endpoint
    }
  }
  return null;
}

export function shouldReloadForBuild(remoteBuildId: string, force = false): boolean {
  if (!remoteBuildId || remoteBuildId === APP_BUILD_ID) return false;
  if (force) return true;
  if (typeof window === 'undefined') return false;
  try {
    const lastReloaded = window.sessionStorage.getItem(BUILD_RELOAD_GUARD_KEY);
    return lastReloaded !== remoteBuildId;
  } catch {
    return false;
  }
}

export async function applyUpdateKeepingSession(remoteBuildId: string): Promise<void> {
  if (typeof window === 'undefined' || reloadScheduled) return;
  reloadScheduled = true;
  try {
    window.sessionStorage.setItem(BUILD_RELOAD_GUARD_KEY, remoteBuildId);
  } catch {
    // ignore storage errors
  }
  await Promise.all([clearOnlyCacheStorage(), triggerServiceWorkerUpdate()]);
  // Recharge la page exacte (URL secrète Admin conservée, session localStorage intacte)
  window.location.reload();
}

export async function checkAndApplyAppUpdate(
  options: { force?: boolean } = {}
): Promise<AppUpdateCheckResult> {
  if (typeof window === 'undefined') {
    return { updated: false, remoteBuildId: null };
  }
  const { force = false } = options;
  if (inFlightCheck && !force) return inFlightCheck;

  const task = (async (): Promise<AppUpdateCheckResult> => {
    const remoteBuildId = await fetchRemoteBuildId();
    if (!remoteBuildId) {
      return { updated: false, remoteBuildId: null };
    }
    if (shouldReloadForBuild(remoteBuildId, force)) {
      await applyUpdateKeepingSession(remoteBuildId);
      return { updated: true, remoteBuildId };
    }
    return { updated: false, remoteBuildId };
  })();

  if (!force) {
    inFlightCheck = task.finally(() => {
      inFlightCheck = null;
    });
    return inFlightCheck;
  }
  return task;
}

export function startAppAutoUpdateWatcher(): () => void {
  if (typeof window === 'undefined') return () => {};

  const initialTimer = window.setTimeout(() => {
    void checkAndApplyAppUpdate();
  }, 1500);

  const onVisibilityChange = () => {
    if (document.visibilityState === 'visible') {
      void checkAndApplyAppUpdate();
    }
  };

  const onFocus = () => {
    void checkAndApplyAppUpdate();
  };

  const intervalId = window.setInterval(() => {
    if (document.visibilityState === 'visible') {
      void checkAndApplyAppUpdate();
    }
  }, CHECK_INTERVAL_MS);

  document.addEventListener('visibilitychange', onVisibilityChange);
  window.addEventListener('focus', onFocus);

  return () => {
    window.clearTimeout(initialTimer);
    window.clearInterval(intervalId);
    document.removeEventListener('visibilitychange', onVisibilityChange);
    window.removeEventListener('focus', onFocus);
  };
}
