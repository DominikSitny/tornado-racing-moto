/** Fußzeile aller E-Mails an Kunden (Bestätigung nach Kontaktanfrage und Antworten aus dem Admin). */
export type MailLang = 'de' | 'en' | 'pl';

export const MAIL_FOOTER: Record<MailLang, string> = {
  de: 'Tornado Racing Moto | Nockenwellen & Speedway-Motorteile',
  en: 'Tornado Racing Moto | Camshafts & speedway engine parts',
  pl: 'Tornado Racing Moto | Wałki rozrządu i części żużlowe',
};

export const toMailLang = (v: unknown): MailLang => (v === 'en' || v === 'pl' ? v : 'de');

export const mailFooterHtml = (lang: MailLang) => `
            <div style="padding: 16px; text-align: center; color: #6b7280; font-size: 12px; border-top: 1px solid #e5e7eb;">
              <p style="margin: 0;">${MAIL_FOOTER[lang]}</p>
            </div>`;
