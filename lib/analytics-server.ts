import { adminDb, getAllCategoriesRaw } from './supabase-data';

/**
 * Besucherstatistik auf dem Server: speichert Aufrufe in der Tabelle `page_views`
 * (Anlage: supabase/page_views.sql) und liefert sie für den Admin-Bereich.
 * Gespeichert wird keine IP-Adresse – nur der daraus von Vercel abgeleitete
 * ungefähre Ort (Land, Region, Stadt).
 */

export const RETENTION_DAYS = 400; // gut 13 Monate

const BOT = /bot|crawl|spider|slurp|scrape|preview|facebookexternalhit|whatsapp|telegram|headless|lighthouse|pingdom|uptime|monitor|curl|wget|python|go-http|node-fetch|axios/i;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LOCALES = ['de', 'en', 'pl'];

export interface PageView {
  id: number;
  created_at: string;
  visitor_id: string | null;
  kind: 'view' | 'inquiry';
  path: string;
  locale: string | null;
  category_id: string | null;
  model_id: string | null;
  part_id: string | null;
  referrer: string | null;
  country: string | null;
  region: string | null;
  city: string | null;
  device: string | null;
  browser: string | null;
  os: string | null;
}

function clip(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null;
  const v = value.trim();
  return v ? v.slice(0, max) : null;
}

function header(headers: Headers, name: string): string | null {
  const v = headers.get(name);
  if (!v) return null;
  try {
    return decodeURIComponent(v).slice(0, 80);
  } catch {
    return v.slice(0, 80);
  }
}

export function parseUserAgent(ua: string) {
  const device = /iPad|Tablet/i.test(ua) ? 'Tablet' : /Mobi|Android|iPhone/i.test(ua) ? 'Handy' : 'Computer';
  const browser = /Edg\//.test(ua) ? 'Edge'
    : /OPR\/|Opera/.test(ua) ? 'Opera'
    : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /Firefox|FxiOS/.test(ua) ? 'Firefox'
    : /Chrome|CriOS/.test(ua) ? 'Chrome'
    : /Safari/.test(ua) ? 'Safari'
    : 'Andere';
  const os = /Windows/.test(ua) ? 'Windows'
    : /iPhone|iPad|iPod/.test(ua) ? 'iOS'
    : /Android/.test(ua) ? 'Android'
    : /Mac OS X|Macintosh/.test(ua) ? 'macOS'
    : /Linux/.test(ua) ? 'Linux'
    : 'Andere';
  return { device, browser, os };
}

/** "/de/categories/a/b/c?x=1" → Sprache und Katalog-IDs */
export function parsePath(path: string) {
  const clean = path.split(/[?#]/)[0].replace(/\/+$/, '') || '/';
  const seg = clean.split('/').filter(Boolean);
  const locale = LOCALES.includes(seg[0]) ? seg[0] : null;
  const rest = locale ? seg.slice(1) : seg;
  const inCatalog = rest[0] === 'categories';
  return {
    path: clean,
    locale,
    category_id: inCatalog ? rest[1] ?? null : null,
    model_id: inCatalog ? rest[2] ?? null : null,
    part_id: inCatalog ? rest[3] ?? null : null,
  };
}

export async function recordPageView(body: Record<string, unknown>, headers: Headers) {
  const ua = headers.get('user-agent') ?? '';
  if (!ua || BOT.test(ua)) return;

  const rawPath = clip(body.path, 300);
  if (!rawPath || !rawPath.startsWith('/') || rawPath.includes('/admin')) return;

  const kind = body.kind === 'inquiry' ? 'inquiry' : 'view';
  const vid = typeof body.vid === 'string' && UUID.test(body.vid) ? body.vid.toLowerCase() : null;
  const ref = clip(body.ref, 120);

  const { error } = await adminDb().from('page_views').insert({
    kind,
    visitor_id: vid,
    ...parsePath(rawPath),
    referrer: ref && /^[a-z0-9.-]+$/i.test(ref) ? ref.replace(/^www\./, '') : null,
    country: header(headers, 'x-vercel-ip-country'),
    region: header(headers, 'x-vercel-ip-country-region'),
    city: header(headers, 'x-vercel-ip-city'),
    ...parseUserAgent(ua),
  });
  if (error) console.error('Statistik: Speichern fehlgeschlagen', error.message);
}

export interface CatalogNames {
  categories: Record<string, string>;
  models: Record<string, string>;
  parts: Record<string, string>;
}

async function loadCatalogNames(): Promise<CatalogNames> {
  const categories = await getAllCategoriesRaw();
  const names: CatalogNames = { categories: {}, models: {}, parts: {} };
  for (const c of categories) {
    names.categories[c.id] = c.name;
    for (const m of c.models) {
      names.models[m.id] = `${m.brand} ${m.designation}`.trim();
      for (const p of m.parts) {
        names.parts[p.id] = p.code ? `${p.code} ${p.name}` : p.name;
      }
    }
  }
  return names;
}

/** Aufrufe der letzten `days` Tage (neueste zuerst) plus Klarnamen der Katalogeinträge. */
export async function loadPageViews(days: number): Promise<{ views: PageView[]; names: CatalogNames; truncated: boolean }> {
  const since = new Date(Date.now() - days * 86400_000).toISOString();
  const LIMIT = 20000;
  const [{ data, error }, names] = await Promise.all([
    adminDb()
      .from('page_views')
      .select('*')
      .gte('created_at', since)
      .order('created_at', { ascending: false })
      .limit(LIMIT),
    loadCatalogNames(),
  ]);
  if (error) throw new Error(error.message);
  const views = (data ?? []) as PageView[];
  return { views, names, truncated: views.length >= LIMIT };
}

/**
 * Gesamter gespeicherter Verlauf eines Besuchers (neueste zuerst).
 * `query` ist die volle Kennung oder die Kurzform aus der Anfrage-E-Mail
 * („#3FA2C1“ = die ersten 6 Hex-Zeichen). Bei der Kurzform können in seltenen
 * Fällen mehrere Besucher passen – dann kommen alle zurück.
 */
export async function loadVisitorHistory(query: string): Promise<{ views: PageView[]; names: CatalogNames; truncated: boolean }> {
  const q = query.trim().replace(/^#/, '').toLowerCase();
  let request = adminDb().from('page_views').select('*');
  if (UUID.test(q)) {
    request = request.eq('visitor_id', q);
  } else {
    const hex = q.replace(/-/g, '');
    if (!/^[0-9a-f]{6,32}$/.test(hex)) throw new Error('INVALID_VISITOR');
    // UUIDs sortieren in Postgres wie ihre Hex-Schreibweise → Präfix als Bereich
    const toUuid = (h: string) => `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
    request = request.gte('visitor_id', toUuid(hex.padEnd(32, '0'))).lte('visitor_id', toUuid(hex.padEnd(32, 'f')));
  }
  const LIMIT = 5000;
  const [{ data, error }, names] = await Promise.all([
    request.order('created_at', { ascending: false }).limit(LIMIT),
    loadCatalogNames(),
  ]);
  if (error) throw new Error(error.message);
  const views = (data ?? []) as PageView[];
  return { views, names, truncated: views.length >= LIMIT };
}

/** Löscht Einträge, die älter als die Aufbewahrungsfrist sind (täglich per Cron). */
export async function deleteOldPageViews(): Promise<number | null> {
  const cutoff = new Date(Date.now() - RETENTION_DAYS * 86400_000).toISOString();
  const { count, error } = await adminDb()
    .from('page_views')
    .delete({ count: 'exact' })
    .lt('created_at', cutoff);
  if (error) throw new Error(error.message);
  return count;
}
