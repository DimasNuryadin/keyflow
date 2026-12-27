'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useSyncExternalStore,
} from 'react';
import type { ReactNode } from 'react';
import { DEFAULT_LOCALE, getDictionary, isValidLocale } from '@/i18n';
import { createStorageStore } from '@/lib/storage-store';
import type { Dictionary, Locale } from '@/types/i18n';

const localeStore = createStorageStore<Locale>(
  'keyflow.locale',
  DEFAULT_LOCALE,
  (locale) => locale,
  (raw) => (isValidLocale(raw) ? raw : null),
);

interface I18nContextValue {
  locale: Locale;
  t: Dictionary;
  setLocale: (next: Locale) => void;
}

const I18nContext = createContext<I18nContextValue | null>(null);

interface I18nProviderProps {
  children: ReactNode;
}

/**
 * Provides typed Indonesian / English translations across Keyflow.
 * Persists user preference in localStorage and keeps `<html lang>` synced.
 */
export function I18nProvider({ children }: I18nProviderProps) {
  const locale = useSyncExternalStore(
    localeStore.subscribe,
    localeStore.getSnapshot,
    localeStore.getServerSnapshot,
  );

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    localeStore.set(next);
  }, []);

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      t: getDictionary(locale),
      setLocale,
    }),
    [locale, setLocale],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used inside <I18nProvider>.');
  }
  return context;
}
