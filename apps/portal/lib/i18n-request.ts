// Configuration de requête de next-intl (désignée par next.config.ts) : langue du segment [locale] et ses messages.
import { getRequestConfig } from 'next-intl/server';
import { DEFAULT_LOCALE, isLocale } from './i18n';

export default getRequestConfig(async ({ requestLocale }) => {
  const asked = await requestLocale;
  const locale = isLocale(asked) ? asked : DEFAULT_LOCALE;
  return { locale, messages: (await import(`../messages/${locale}.json`)).default };
});
