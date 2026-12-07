import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: ['de', 'en', 'pl'],
  // Browsersprache DE/EN/PL wird erkannt; alle anderen Sprachen landen auf Englisch
  defaultLocale: 'en',
  // Kein Sprach-Cookie: die Sprache steht in der URL (/de, /en, /pl). So setzt die Seite keine Cookies.
  localeCookie: false,
});
