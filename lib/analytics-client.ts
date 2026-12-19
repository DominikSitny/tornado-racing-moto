/**
 * Besucherstatistik im Browser: Einwilligung, Besucherkennung, Aufrufe melden.
 *
 * - Ohne Einwilligung wird ein Aufruf ohne Kennung gemeldet (nicht wiedererkennbar).
 * - Mit Einwilligung wird eine zufällige Kennung im Local Storage gespeichert,
 *   damit wiederkehrende Besuche im Admin-Bereich demselben Besucher zugeordnet werden.
 * - Im Admin-Bereich kann ein Browser von der Zählung ausgenommen werden.
 */

export type Consent = 'yes' | 'no';

const CONSENT_KEY = 'tornado-consent';
const VID_KEY = 'tornado-vid';
const NO_TRACK_KEY = 'tornado-no-track';
export const OPEN_CONSENT_EVENT = 'tornado-open-consent';

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null; // z. B. Safari im privaten Modus mit gesperrtem Speicher
  }
}

export function getConsent(): Consent | null {
  const v = storage()?.getItem(CONSENT_KEY);
  return v === 'yes' || v === 'no' ? v : null;
}

export function setConsent(value: Consent) {
  const s = storage();
  if (!s) return;
  s.setItem(CONSENT_KEY, value);
  if (value === 'no') s.removeItem(VID_KEY);
}

/** Besucherkennung – nur mit Einwilligung, sonst null. */
export function visitorId(): string | null {
  const s = storage();
  if (!s || getConsent() !== 'yes') return null;
  let vid = s.getItem(VID_KEY);
  if (!vid || !/^[0-9a-f-]{36}$/i.test(vid)) {
    vid = crypto.randomUUID();
    s.setItem(VID_KEY, vid);
  }
  return vid;
}

/** Kurzform für die Anzeige, z. B. „#3FA2C1“ – gleiche Logik wie auf dem Server. */
export function shortVisitorId(vid: string): string {
  return '#' + vid.replace(/-/g, '').slice(0, 6).toUpperCase();
}

export function isTrackingDisabled(): boolean {
  return storage()?.getItem(NO_TRACK_KEY) === '1';
}

export function setTrackingDisabled(disabled: boolean) {
  const s = storage();
  if (!s) return;
  if (disabled) s.setItem(NO_TRACK_KEY, '1');
  else s.removeItem(NO_TRACK_KEY);
}

export function openConsentSettings() {
  window.dispatchEvent(new Event(OPEN_CONSENT_EVENT));
}

/** Meldet einen Seitenaufruf oder eine gesendete Anfrage. Fehler werden ignoriert. */
export function track(kind: 'view' | 'inquiry', path: string, referrer?: string) {
  if (isTrackingDisabled() || path.includes('/admin')) return;
  const body = JSON.stringify({ kind, path, vid: visitorId(), ref: referrer || undefined });
  try {
    fetch('/api/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Statistik darf die Seite nie stören
  }
}
