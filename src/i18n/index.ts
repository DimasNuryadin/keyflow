import { en } from '@/i18n/dictionaries/en';
import { id } from '@/i18n/dictionaries/id';
import type { Dictionary, Locale, LocaleOption } from '@/types/i18n';

export const DEFAULT_LOCALE: Locale = 'id';

export const LOCALE_OPTIONS: LocaleOption[] = [
  { code: 'id', label: 'ID', nativeName: 'Bahasa Indonesia' },
  { code: 'en', label: 'EN', nativeName: 'English' },
];

const DICTIONARIES: Record<Locale, Dictionary> = {
  id,
  en,
};

export function getDictionary(locale: Locale): Dictionary {
  return DICTIONARIES[locale];
}

export function isValidLocale(value: string | null | undefined): value is Locale {
  return value === 'id' || value === 'en';
}
