'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { getConsent, OPEN_CONSENT_EVENT, setConsent, track, type Consent } from '@/lib/analytics-client';

/** Cookie-Banner für die Besucherstatistik und Meldung jedes Seitenaufrufs. */
export default function SiteAnalytics() {
  const t = useTranslations('consent');
  const locale = useLocale();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  // Bis zur Entscheidung im Banner (höchstens 10 s) werden Aufrufe zurückgehalten,
  // damit die Landeseite bei Zustimmung schon die Besucherkennung trägt.
  const [ready, setReady] = useState(false);
  const pending = useRef<{ path: string; ref?: string }[]>([]);
  const lastPath = useRef<string | null>(null);

  useEffect(() => {
    // Gespeicherte Wahl erst nach dem Hydrieren lesen (Local Storage gibt es nur im Browser)
    const undecided = getConsent() === null;
    const show = setTimeout(() => setOpen(undecided), 0);
    const timer = setTimeout(() => setReady(true), undecided ? 10000 : 0);
    const reopen = () => setOpen(true);
    window.addEventListener(OPEN_CONSENT_EVENT, reopen);
    return () => {
      clearTimeout(show);
      clearTimeout(timer);
      window.removeEventListener(OPEN_CONSENT_EVENT, reopen);
    };
  }, []);

  // Jeden Seitenwechsel einmal vormerken
  useEffect(() => {
    if (lastPath.current === pathname) return;
    let ref: string | undefined;
    if (lastPath.current === null && document.referrer) {
      try {
        const host = new URL(document.referrer).hostname;
        if (host !== window.location.hostname) ref = host;
      } catch {
        // ungültiger Referrer
      }
    }
    lastPath.current = pathname;
    pending.current.push({ path: pathname, ref });
  }, [pathname]);

  // Vorgemerkte Aufrufe senden, sobald entschieden ist
  useEffect(() => {
    if (!ready) return;
    for (const v of pending.current.splice(0)) track('view', v.path, v.ref);
  }, [ready, pathname]);

  const decide = (value: Consent) => {
    setConsent(value);
    setOpen(false);
    setReady(true);
  };

  if (!open || pathname.includes('/admin')) return null;

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label={t('title')}
      className="fixed inset-x-0 bottom-0 z-[60] p-3 sm:p-4"
    >
      <div className="mx-auto max-w-3xl bg-ink text-white border-t-2 border-accent-red shadow-2xl p-5 sm:p-6">
        <p className="font-display italic font-extrabold uppercase tracking-wide text-lg">{t('title')}</p>
        <p className="mt-2 text-sm text-white/80 leading-relaxed">
          {t('text')}{' '}
          <Link href={`/${locale}/datenschutz`} className="underline hover:text-white">
            {t('more')}
          </Link>
        </p>
        <div className="mt-4 flex flex-col sm:flex-row gap-2">
          <button
            type="button"
            onClick={() => decide('yes')}
            className="px-5 py-2.5 bg-accent-red hover:bg-red-700 font-semibold text-sm transition-colors"
          >
            {t('accept')}
          </button>
          <button
            type="button"
            onClick={() => decide('no')}
            className="px-5 py-2.5 border border-white/40 hover:border-white font-semibold text-sm transition-colors"
          >
            {t('decline')}
          </button>
        </div>
      </div>
    </div>
  );
}
