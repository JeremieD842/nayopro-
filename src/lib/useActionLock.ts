import React, { useCallback, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

export function useActionLock() {
  const locksRef = useRef<Set<string>>(new Set());
  const [busyKeys, setBusyKeys] = useState<Record<string, boolean>>({});

  const isLocked = useCallback((key: string): boolean => {
    return Boolean(busyKeys[key]) || locksRef.current.has(key);
  }, [busyKeys]);

  const runLocked = useCallback(async <T>(
    key: string,
    fn: () => Promise<T> | T,
    options: { minSpinnerMs?: number } = {}
  ): Promise<T | undefined> => {
    if (locksRef.current.has(key)) return undefined;
    locksRef.current.add(key);
    setBusyKeys((prev) => ({ ...prev, [key]: true }));
    const minMs = options.minSpinnerMs ?? 0;
    const start = Date.now();
    try {
      const result = await fn();
      const elapsed = Date.now() - start;
      if (minMs > 0 && elapsed < minMs) {
        await new Promise((resolve) => window.setTimeout(resolve, minMs - elapsed));
      }
      return result;
    } finally {
      locksRef.current.delete(key);
      setBusyKeys((prev) => {
        if (!prev[key]) return prev;
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  }, []);

  return { isLocked, runLocked, busyKeys };
}

export function BusyLabel({
  busy,
  label,
  loadingText = 'Chargement...',
  icon,
}: {
  busy: boolean;
  label: React.ReactNode;
  loadingText?: string;
  icon?: React.ReactNode;
}): React.ReactElement {
  return React.createElement(
    'span',
    { className: 'inline-flex items-center justify-center gap-1.5' },
    busy
      ? React.createElement(Loader2, { className: 'w-4 h-4 animate-spin shrink-0' })
      : icon || null,
    React.createElement('span', null, busy ? loadingText : label)
  );
}
