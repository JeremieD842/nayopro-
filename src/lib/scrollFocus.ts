let activeTimer: number | null = null;
let activeCleanupEl: HTMLElement | null = null;

const HIGHLIGHT_CLASSES = ['ring-4', 'ring-[#FFC107]', 'shadow-xl', 'transition-all', 'duration-300', 'rounded-2xl'];

export function scrollToTargetId(rawId?: string | null): void {
  if (typeof window === 'undefined' || typeof document === 'undefined' || !rawId) return;
  const targetId = rawId.replace(/^#/, '').trim();
  if (!targetId) return;

  if (activeTimer !== null) {
    window.clearTimeout(activeTimer);
    activeTimer = null;
  }
  if (activeCleanupEl) {
    activeCleanupEl.classList.remove(...HIGHLIGHT_CLASSES);
    activeCleanupEl = null;
  }

  let attempts = 0;
  const maxAttempts = 24;

  const tryScroll = () => {
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      el.classList.add(...HIGHLIGHT_CLASSES);
      activeCleanupEl = el;
      activeTimer = window.setTimeout(() => {
        el.classList.remove(...HIGHLIGHT_CLASSES);
        if (activeCleanupEl === el) activeCleanupEl = null;
        activeTimer = null;
      }, 1000);
      return;
    }
    attempts += 1;
    if (attempts < maxAttempts) {
      window.requestAnimationFrame(tryScroll);
    }
  };

  window.requestAnimationFrame(tryScroll);
}
