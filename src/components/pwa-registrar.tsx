'use client';

import { useEffect } from 'react';

/**
 * Registers the offline-ready PWA service worker strictly in production web
 * sessions (skipped in `next dev` and inside the Tauri desktop bundle).
 */
export function PwaRegistrar() {
  useEffect(() => {
    if (process.env.NODE_ENV !== 'production') return;
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    if ('__TAURI_INTERNALS__' in window) return;

    void navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {
      // Non-fatal: app still works fully online without a service worker.
    });
  }, []);

  return null;
}
