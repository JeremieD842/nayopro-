import React from 'react';

export function fieldErrorClass(hasError: boolean, base = ''): string {
  if (!hasError) return base;
  return `${base} border-rose-500 ring-2 ring-rose-500/25 bg-rose-50/40 dark:bg-rose-950/20`.trim();
}

export function focusAndShakeField(fieldId: string): void {
  if (typeof document === 'undefined' || !fieldId) return;
  const target =
    document.getElementById(fieldId) ||
    document.querySelector<HTMLElement>(`[data-field-id="${fieldId}"]`);
  if (!target) return;

  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  window.setTimeout(() => {
    try {
      if (typeof (target as HTMLElement).focus === 'function') {
        (target as HTMLElement).focus({ preventScroll: true });
      }
    } catch {
      // ignore focus errors on non-focusable containers
    }
    target.classList.remove('nayo-field-error-shake');
    void target.offsetWidth;
    target.classList.add('nayo-field-error-shake');
    window.setTimeout(() => {
      target.classList.remove('nayo-field-error-shake');
    }, 450);
  }, 120);
}

export function FieldErrorText({
  message,
  className = '',
}: {
  message?: string | null;
  className?: string;
}): React.ReactElement | null {
  if (!message) return null;
  return React.createElement(
    'p',
    {
      role: 'alert',
      className: `mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400 ${className}`.trim(),
    },
    message
  );
}
