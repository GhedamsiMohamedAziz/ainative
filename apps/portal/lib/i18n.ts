import { defineRouting } from 'next-intl/routing';

export const LOCALES = ['fr', 'ar', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'fr';

export const routing = defineRouting({ locales: LOCALES, defaultLocale: DEFAULT_LOCALE });

export const isLocale = (x: unknown): x is Locale => LOCALES.includes(x as Locale);
export const dirOf = (locale: Locale): 'rtl' | 'ltr' => (locale === 'ar' ? 'rtl' : 'ltr');

// Chiffres latins dans les trois langues (D.3) : extension -u-nu-latn.
export const formatNumber = (locale: Locale, n: number): string => new Intl.NumberFormat(`${locale}-u-nu-latn`).format(n);
export const formatDate = (locale: Locale, d: Date): string =>
  new Intl.DateTimeFormat(`${locale}-u-nu-latn`, { dateStyle: 'medium', timeStyle: 'short' }).format(d);
