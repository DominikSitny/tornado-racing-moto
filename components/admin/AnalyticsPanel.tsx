'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Card, CardBody, Chip, Spinner, Switch } from '@nextui-org/react';
import {
  ArrowDownRight,
  ArrowUpRight,
  Eye,
  FileText,
  Layers,
  Mail,
  MapPin,
  Monitor,
  Percent,
  Smartphone,
  Tablet,
  Users,
} from 'lucide-react';
import { isTrackingDisabled, setTrackingDisabled, shortVisitorId } from '@/lib/analytics-client';
import type { CatalogNames, PageView } from '@/lib/analytics-server';
import {
  BarList,
  ChartCard,
  Columns,
  Funnel,
  SERIES,
  ShareBar,
  Sparkline,
  StackedTimeBars,
  TooltipProvider,
  WeekHourHeatmap,
  type TimeBucket,
} from './charts';

const RANGES = [
  { days: 1, label: 'Heute', prev: 'gestern' },
  { days: 7, label: '7 Tage', prev: 'Vorwoche' },
  { days: 30, label: '30 Tage', prev: '30 Tagen davor' },
  { days: 90, label: '90 Tage', prev: '90 Tagen davor' },
  { days: 365, label: '1 Jahr', prev: '' },
];
/** Bis zu dieser Länge wird der Vorzeitraum mitgeladen (gespeichert werden gut 13 Monate). */
const MAX_COMPARE_DAYS = 200;

const PAGE_LABEL: Record<string, string> = {
  '': 'Startseite',
  categories: 'Katalog (Übersicht)',
  contact: 'Kontakt',
  about: 'Über uns',
  impressum: 'Impressum',
  datenschutz: 'Datenschutz',
};

const FLAG: Record<string, string> = { de: '🇩🇪', en: '🇬🇧', pl: '🇵🇱' };
const LANG_NAME: Record<string, string> = { de: 'Deutsch', en: 'Englisch', pl: 'Polnisch' };

// Farbe folgt dem Eintrag – nicht der Platzierung
const LANG_COLORS = { Deutsch: SERIES[0], Englisch: SERIES[1], Polnisch: SERIES[2] };
const DEVICE_COLORS = { Computer: SERIES[0], Handy: SERIES[1], Tablet: SERIES[2] };
const BROWSER_COLORS = {
  Chrome: SERIES[0],
  Safari: SERIES[1],
  Firefox: SERIES[2],
  Edge: SERIES[3],
  'Samsung Internet': SERIES[4],
  Opera: SERIES[5],
};
const OS_COLORS = { Windows: SERIES[0], Android: SERIES[1], iOS: SERIES[2], macOS: SERIES[3], Linux: SERIES[4] };
const RETURN_COLORS = { 'An 1 Tag': SERIES[0], 'An 2 Tagen': SERIES[1], 'An 3+ Tagen': SERIES[2] };

const countryName = (() => {
  let dn: Intl.DisplayNames | null = null;
  try {
    dn = new Intl.DisplayNames(['de'], { type: 'region' });
  } catch {
    dn = null;
  }
  return (code: string | null) => {
    if (!code) return 'Unbekannt';
    try {
      return dn?.of(code) ?? code;
    } catch {
      return code;
    }
  };
})();

function pageLabel(v: PageView, names: CatalogNames): string {
  if (v.part_id) return names.parts[v.part_id] ?? 'Teil (gelöscht)';
  if (v.model_id) return `Modell ${names.models[v.model_id] ?? '(gelöscht)'}`;
  if (v.category_id) return `Kategorie ${names.categories[v.category_id] ?? '(gelöscht)'}`;
  const seg = v.path.split('/').filter(Boolean);
  const key = (['de', 'en', 'pl'].includes(seg[0]) ? seg.slice(1) : seg).join('/');
  return PAGE_LABEL[key] ?? v.path;
}

function place(v: PageView): string {
  const parts = [v.city, countryName(v.country)].filter(Boolean);
  return parts.length ? parts.join(', ') : 'Unbekannt';
}

const time = (iso: string) =>
  new Date(iso).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
const dateTime = (iso: string) =>
  new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
const day = (iso: string | Date) =>
  new Date(iso).toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });

function DeviceIcon({ device }: { device: string | null }) {
  if (device === 'Handy') return <Smartphone size={14} />;
  if (device === 'Tablet') return <Tablet size={14} />;
  return <Monitor size={14} />;
}

function countBy<T>(items: T[], key: (item: T) => string | null): [string, number][] {
  const map = new Map<string, number>();
  for (const item of items) {
    const k = key(item);
    if (k) map.set(k, (map.get(k) ?? 0) + 1);
  }
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

interface Visitor {
  id: string;
  views: PageView[]; // älteste zuerst
  inquiry: boolean;
  last: string;
}

function groupVisitors(views: PageView[]): Visitor[] {
  const byVisitor = new Map<string, PageView[]>();
  for (const v of views) {
    if (!v.visitor_id) continue;
    const list = byVisitor.get(v.visitor_id) ?? [];
    list.push(v);
    byVisitor.set(v.visitor_id, list);
  }
  return [...byVisitor.entries()]
    .map(([id, list]) => ({
      id,
      views: [...list].reverse(),
      inquiry: list.some((v) => v.kind === 'inquiry'),
      last: list[0].created_at,
    }))
    .sort((a, b) => b.last.localeCompare(a.last));
}

/** Kennzahlen eines Zeitraums – für jetzt und für den Vorzeitraum gleich gerechnet */
function kpis(views: PageView[]) {
  const pageViews = views.filter((v) => v.kind === 'view');
  const visitors = groupVisitors(views);
  const recognizedViews = pageViews.filter((v) => v.visitor_id).length;
  return {
    pageViews: pageViews.length,
    visitors: visitors.length,
    inquiries: views.filter((v) => v.kind === 'inquiry').length,
    partViews: pageViews.filter((v) => v.part_id).length,
    depth: visitors.length ? recognizedViews / visitors.length : 0,
    rate: visitors.length ? (visitors.filter((v) => v.inquiry).length / visitors.length) * 100 : 0,
  };
}

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const startOfWeek = (d: Date) => {
  const s = startOfDay(d);
  s.setDate(s.getDate() - ((s.getDay() + 6) % 7));
  return s;
};
const ymd = (d: Date) => d.toLocaleDateString('sv-SE');

interface Bucket {
  start: Date;
  recognized: number;
  anonymous: number;
  inquiries: number;
  visitors: Set<string>;
  parts: number;
}

/** Zeitraum in Abschnitte teilen: Stunden (Heute), Tage (bis 90 Tage) oder Wochen (1 Jahr). */
function makeBuckets(views: PageView[], days: number, now: Date) {
  const unit: 'hour' | 'day' | 'week' = days <= 1 ? 'hour' : days <= 90 ? 'day' : 'week';
  const buckets: Bucket[] = [];
  const index = new Map<string, Bucket>();
  const keyOf = (d: Date) =>
    unit === 'hour' ? `${ymd(d)} ${d.getHours()}` : unit === 'day' ? ymd(d) : ymd(startOfWeek(d));

  const from = new Date(now.getTime() - days * 86400_000);
  let cursor =
    unit === 'hour'
      ? new Date(from.getFullYear(), from.getMonth(), from.getDate(), from.getHours())
      : unit === 'day'
        ? startOfDay(from)
        : startOfWeek(from);
  while (cursor <= now) {
    const b: Bucket = { start: new Date(cursor), recognized: 0, anonymous: 0, inquiries: 0, visitors: new Set(), parts: 0 };
    buckets.push(b);
    index.set(keyOf(cursor), b);
    cursor = new Date(cursor);
    if (unit === 'hour') cursor.setHours(cursor.getHours() + 1);
    else cursor.setDate(cursor.getDate() + (unit === 'day' ? 1 : 7));
  }
  for (const v of views) {
    const b = index.get(keyOf(new Date(v.created_at)));
    if (!b) continue;
    if (v.kind === 'inquiry') b.inquiries++;
    else {
      if (v.visitor_id) b.recognized++;
      else b.anonymous++;
      if (v.part_id) b.parts++;
    }
    if (v.visitor_id) b.visitors.add(v.visitor_id);
  }
  return { unit, buckets };
}

export default function AnalyticsPanel({
  password,
  refreshKey = 0,
  onLoadingChange,
}: {
  password: string;
  refreshKey?: number;
  onLoadingChange?: (loading: boolean) => void;
}) {
  const [days, setDays] = useState(7);
  const [data, setData] = useState<{ views: PageView[]; names: CatalogNames; truncated: boolean } | null>(null);
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; details?: string } | null>(null);
  const [onlyInquiries, setOnlyInquiries] = useState(false);
  const [shownVisitors, setShownVisitors] = useState(30);
  const [shownAnon, setShownAnon] = useState(30);
  const [excludeMe, setExcludeMe] = useState(false);
  const [showTable, setShowTable] = useState(false);

  useEffect(() => setExcludeMe(isTrackingDisabled()), []);
  useEffect(() => onLoadingChange?.(loading), [loading, onLoadingChange]);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/analytics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, days, compare: days <= MAX_COMPARE_DAYS }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError({ message: body.error || `Fehler (HTTP ${res.status})`, details: body.details });
        setData(null);
      } else {
        setData(body);
        setLoadedAt(new Date());
      }
    } catch (e) {
      setError({ message: 'Keine Verbindung zum Server.', details: e instanceof Error ? e.message : String(e) });
    } finally {
      setLoading(false);
    }
  }, [password, days]);

  useEffect(() => {
    load();
    setShownVisitors(30);
    setShownAnon(30);
    // refreshKey: der Aktualisieren-Knopf oben im Admin-Kopf
  }, [load, refreshKey]);

  const stats = useMemo(() => {
    if (!data || !loadedAt) return null;
    const { names } = data;
    const cutoff = loadedAt.getTime() - days * 86400_000;
    const views = data.views.filter((v) => new Date(v.created_at).getTime() >= cutoff);
    const prevViews = days <= MAX_COMPARE_DAYS ? data.views.filter((v) => new Date(v.created_at).getTime() < cutoff) : null;

    const pageViews = views.filter((v) => v.kind === 'view');
    const inquiries = views.filter((v) => v.kind === 'inquiry');
    const visitors = groupVisitors(views);
    const anonymous = pageViews.filter((v) => !v.visitor_id);

    // Zeitverlauf
    const { unit, buckets } = makeBuckets(views, days, loadedAt);
    const fmtAxis = (d: Date) =>
      unit === 'hour'
        ? `${d.getHours()}h`
        : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
    const fmtLong = (d: Date) =>
      unit === 'hour'
        ? `${day(d)}, ${d.getHours()}–${d.getHours() + 1} Uhr`
        : unit === 'day'
          ? d.toLocaleDateString('de-DE', { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
          : `Woche ab ${d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })}`;
    const timeBuckets: TimeBucket[] = buckets.map((b) => ({
      key: b.start.toISOString(),
      label: fmtAxis(b.start),
      long: fmtLong(b.start),
      values: [b.recognized, b.anonymous],
      marker: b.inquiries > 0,
      extra: (
        <>
          <p className="text-gray-500">Besucher (wiedererkennbar): {b.visitors.size}</p>
          <p className="text-gray-500">Teile-Aufrufe: {b.parts}</p>
          {b.inquiries > 0 && <p className="font-semibold">✉ {b.inquiries} Anfrage{b.inquiries > 1 ? 'n' : ''}</p>}
        </>
      ),
    }));

    // Wochentag × Stunde
    const grid = Array.from({ length: 7 }, () => Array<number>(24).fill(0));
    for (const v of pageViews) {
      const d = new Date(v.created_at);
      grid[(d.getDay() + 6) % 7][d.getHours()]++;
    }
    const byHour = Array.from({ length: 24 }, (_, h) => ({
      label: String(h),
      long: `${h}–${h + 1} Uhr`,
      value: grid.reduce((a, row) => a + row[h], 0),
    }));
    const byWeekday = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((label, i) => ({
      label,
      value: grid[i].reduce((a, c) => a + c, 0),
    }));

    // Weg durch den Katalog (nur wiedererkennbare Besucher)
    const reached = (pred: (v: PageView) => boolean) => visitors.filter((vis) => vis.views.some(pred)).length;
    const funnel = [
      { label: 'Besucher', value: visitors.length },
      { label: 'Katalog geöffnet', value: reached((v) => v.path.includes('/categories')) },
      { label: 'Kategorie angesehen', value: reached((v) => !!v.category_id) },
      { label: 'Modell angesehen', value: reached((v) => !!v.model_id) },
      { label: 'Teil angesehen', value: reached((v) => !!v.part_id) },
      { label: 'Anfrage gesendet', value: reached((v) => v.kind === 'inquiry') },
    ];

    // Besuchstiefe
    const depthBins = [
      { label: '1', min: 1, max: 1 },
      { label: '2', min: 2, max: 2 },
      { label: '3–5', min: 3, max: 5 },
      { label: '6–10', min: 6, max: 10 },
      { label: '11–20', min: 11, max: 20 },
      { label: '21+', min: 21, max: Infinity },
    ].map((bin) => ({
      label: bin.label,
      long: `${bin.label} ${bin.label === '1' ? 'Seite' : 'Seiten'}`,
      value: visitors.filter((vis) => {
        const n = vis.views.filter((v) => v.kind === 'view').length;
        return n >= bin.min && n <= bin.max;
      }).length,
    }));

    // Wiederkehrende Besucher
    const dayCounts = visitors.map((vis) => new Set(vis.views.map((v) => ymd(new Date(v.created_at)))).size);
    const returning: [string, number][] = (
      [
        ['An 1 Tag', dayCounts.filter((n) => n === 1).length],
        ['An 2 Tagen', dayCounts.filter((n) => n === 2).length],
        ['An 3+ Tagen', dayCounts.filter((n) => n >= 3).length],
      ] as [string, number][]
    ).filter(([, n]) => n > 0);

    const partName = (id: string) => names.parts[id] ?? 'Teil (gelöscht)';
    const topParts = countBy(pageViews.filter((v) => v.part_id), (v) => v.part_id).map(([id, n]) => [partName(id), n] as [string, number]);
    const topModels = countBy(pageViews.filter((v) => v.model_id), (v) => v.model_id).map(
      ([id, n]) => [names.models[id] ?? 'Modell (gelöscht)', n] as [string, number]
    );
    const topCategories = countBy(pageViews.filter((v) => v.category_id), (v) => v.category_id).map(
      ([id, n]) => [names.categories[id] ?? 'Kategorie (gelöscht)', n] as [string, number]
    );
    const entryPages = countBy(visitors, (vis) => {
      const first = vis.views.find((v) => v.kind === 'view');
      return first ? pageLabel(first, names) : null;
    });
    // Welche Teile haben Besucher angesehen, die danach angefragt haben? (je Besucher einmal gezählt)
    const inquiryParts = countBy(
      visitors.filter((vis) => vis.inquiry).flatMap((vis) => [...new Set(vis.views.filter((v) => v.part_id).map((v) => v.part_id as string))]),
      (id) => partName(id)
    );

    const sparkTotal = buckets.map((b) => b.recognized + b.anonymous);

    return {
      pageViews,
      inquiries,
      visitors,
      anonymous,
      now: kpis(views),
      prev: prevViews ? kpis(prevViews) : null,
      spark: {
        views: sparkTotal,
        visitors: buckets.map((b) => b.visitors.size),
        inquiries: buckets.map((b) => b.inquiries),
        parts: buckets.map((b) => b.parts),
      },
      unit,
      timeBuckets,
      grid,
      byHour,
      byWeekday,
      funnel,
      depthBins,
      returning,
      topParts,
      topModels,
      topCategories,
      entryPages,
      inquiryParts,
      languages: countBy(pageViews, (v) => (v.locale ? LANG_NAME[v.locale] : null)),
      devices: countBy(pageViews, (v) => v.device),
      browsers: countBy(pageViews, (v) => v.browser),
      systems: countBy(pageViews, (v) => v.os),
      countries: countBy(pageViews, (v) => countryName(v.country)),
      cities: countBy(pageViews, (v) => (v.city ? `${v.city} (${v.country ?? '?'})` : null)),
      referrers: countBy(pageViews, (v) => v.referrer ?? 'Direkt / unbekannt'),
    };
  }, [data, loadedAt, days]);

  const toggleExcludeMe = (value: boolean) => {
    setTrackingDisabled(value);
    setExcludeMe(value);
  };

  const visitorList = stats ? (onlyInquiries ? stats.visitors.filter((v) => v.inquiry) : stats.visitors) : [];
  const range = RANGES.find((r) => r.days === days)!;
  const unitWord = stats?.unit === 'hour' ? 'Stunde' : stats?.unit === 'week' ? 'Woche' : 'Tag';

  return (
    <TooltipProvider>
      <div className="space-y-6 min-w-0">
        <div className="flex flex-col lg:flex-row justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {RANGES.map((r) => (
              <Button
                key={r.days}
                size="sm"
                color={days === r.days ? 'primary' : 'default'}
                variant={days === r.days ? 'solid' : 'flat'}
                onClick={() => setDays(r.days)}
              >
                {r.label}
              </Button>
            ))}
            <span className="text-xs text-gray-500 ml-1 flex items-center gap-1">
              {loading ? (
                <>
                  <Spinner size="sm" /> wird geladen …
                </>
              ) : (
                loadedAt && `Stand: ${loadedAt.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} Uhr`
              )}
            </span>
          </div>
          <Switch size="sm" isSelected={excludeMe} onValueChange={toggleExcludeMe}>
            <span className="text-sm text-gray-600">Meine Aufrufe in diesem Browser nicht mitzählen</span>
          </Switch>
        </div>

        {error && (
          <Card className="border-l-4 border-danger shadow-md">
            <CardBody className="p-4">
              <p className="font-semibold text-danger">{error.message}</p>
              {error.details && <p className="text-xs text-gray-500 mt-1 font-mono break-all">{error.details}</p>}
            </CardBody>
          </Card>
        )}

        {loading && !data && (
          <div className="flex justify-center py-16">
            <Spinner size="lg" />
          </div>
        )}

        {stats && data && (
          <>
            {/* Kennzahlen */}
            <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 [&>*]:min-w-0">
              <Kpi icon={<Eye size={16} />} label="Seitenaufrufe" value={stats.now.pageViews} prev={stats.prev?.pageViews} prevLabel={range.prev} spark={stats.spark.views} />
              <Kpi icon={<Users size={16} />} label="Besucher" hint="wiedererkennbar (mit Zustimmung)" value={stats.now.visitors} prev={stats.prev?.visitors} prevLabel={range.prev} spark={stats.spark.visitors} />
              <Kpi icon={<Mail size={16} />} label="Anfragen" value={stats.now.inquiries} prev={stats.prev?.inquiries} prevLabel={range.prev} spark={stats.spark.inquiries} />
              <Kpi icon={<FileText size={16} />} label="Teile angesehen" hint="Aufrufe von Teile-Seiten" value={stats.now.partViews} prev={stats.prev?.partViews} prevLabel={range.prev} spark={stats.spark.parts} />
              <Kpi icon={<Layers size={16} />} label="Seiten je Besucher" value={stats.now.depth} prev={stats.prev?.depth} prevLabel={range.prev} digits={1} />
              <Kpi icon={<Percent size={16} />} label="Anfragequote" hint="Besucher mit Anfrage" value={stats.now.rate} prev={stats.prev?.rate} prevLabel={range.prev} digits={1} suffix=" %" />
            </div>

            {data.truncated && (
              <p className="text-sm text-warning-600">Sehr viele Einträge – es werden nur die neuesten 20.000 ausgewertet.</p>
            )}

            {/* Verlauf */}
            <ChartCard
              title={`Seitenaufrufe pro ${unitWord}`}
              subtitle="Mit Zustimmung (wiedererkennbar) und ohne Zustimmung (anonym). Punkt darunter = an diesem Tag kam eine Anfrage."
              action={
                <Button size="sm" variant="light" onClick={() => setShowTable((s) => !s)}>
                  {showTable ? 'Diagramm' : 'Als Tabelle'}
                </Button>
              }
            >
              {showTable ? (
                <div className="max-h-80 overflow-y-auto text-sm">
                  <table className="w-full">
                    <thead className="text-left text-gray-500 text-xs sticky top-0 bg-white">
                      <tr>
                        <th className="py-1 font-medium">Zeitraum</th>
                        <th className="py-1 font-medium text-right">Wiedererkennbar</th>
                        <th className="py-1 font-medium text-right">Anonym</th>
                        <th className="py-1 font-medium text-right">Gesamt</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y tabular-nums">
                      {[...stats.timeBuckets].reverse().map((b) => (
                        <tr key={b.key}>
                          <td className="py-1">{b.long}</td>
                          <td className="py-1 text-right">{b.values[0]}</td>
                          <td className="py-1 text-right">{b.values[1]}</td>
                          <td className="py-1 text-right font-semibold">{b.values[0] + b.values[1]}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <StackedTimeBars
                  buckets={stats.timeBuckets}
                  series={[
                    { label: 'Wiedererkennbar', color: SERIES[0] },
                    { label: 'Anonym', color: SERIES[1] },
                  ]}
                  markerLabel="Anfrage"
                />
              )}
            </ChartCard>

            {/* Wann wird die Seite besucht? */}
            <ChartCard title="Wann wird die Seite besucht?" subtitle="Seitenaufrufe nach Wochentag und Uhrzeit – je dunkler, desto mehr.">
              <WeekHourHeatmap grid={stats.grid} />
            </ChartCard>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 [&>*]:min-w-0">
              <ChartCard title="Aufrufe nach Uhrzeit" subtitle="Summe über den ganzen Zeitraum">
                <Columns rows={stats.byHour} />
              </ChartCard>
              <ChartCard title="Aufrufe nach Wochentag">
                <Columns rows={stats.byWeekday} />
              </ChartCard>
            </div>

            {/* Verhalten */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 [&>*]:min-w-0">
              <ChartCard title="Weg durch den Katalog" subtitle="Wie viele Besucher kamen wie weit? (nur wiedererkennbare)">
                <Funnel steps={stats.funnel} />
              </ChartCard>
              <ChartCard title="Besuchstiefe" subtitle="Wie viele Seiten hat ein Besucher angesehen?">
                <Columns rows={stats.depthBins} unit="Besucher" height={160} />
              </ChartCard>
              <ChartCard title="Wiederkehrende Besucher" subtitle="An wie vielen verschiedenen Tagen kam ein Besucher?">
                <ShareBar rows={stats.returning} colors={RETURN_COLORS} unit="Besucher" />
              </ChartCard>
            </div>

            {/* Anteile */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 [&>*]:min-w-0">
              <ChartCard title="Sprache der Seite">
                <ShareBar rows={stats.languages} colors={LANG_COLORS} />
              </ChartCard>
              <ChartCard title="Geräte">
                <ShareBar rows={stats.devices} colors={DEVICE_COLORS} />
              </ChartCard>
              <ChartCard title="Browser">
                <ShareBar rows={stats.browsers} colors={BROWSER_COLORS} />
              </ChartCard>
              <ChartCard title="Betriebssystem">
                <ShareBar rows={stats.systems} colors={OS_COLORS} />
              </ChartCard>
            </div>

            {/* Ranglisten */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 [&>*]:min-w-0">
              <ChartCard title="Meistgesehene Teile">
                <BarList rows={stats.topParts} limit={15} />
              </ChartCard>
              <ChartCard title="Teile, die Anfragende angesehen haben" subtitle="Je Besucher mit Anfrage einmal gezählt – zeigt, wofür sich Kunden interessieren">
                <BarList rows={stats.inquiryParts} unit="Anfragende" />
              </ChartCard>
              <ChartCard title="Meistgesehene Modelle">
                <BarList rows={stats.topModels} />
              </ChartCard>
              <ChartCard title="Meistgesehene Kategorien">
                <BarList rows={stats.topCategories} />
              </ChartCard>
              <ChartCard title="Einstiegsseiten" subtitle="Auf welcher Seite kamen Besucher zuerst an?">
                <BarList rows={stats.entryPages} unit="Besucher" />
              </ChartCard>
              <ChartCard title="Herkunft" subtitle="Woher kamen die Besucher (z. B. Google)?">
                <BarList rows={stats.referrers} />
              </ChartCard>
              <ChartCard title="Länder">
                <BarList rows={stats.countries} />
              </ChartCard>
              <ChartCard title="Städte">
                <BarList rows={stats.cities} />
              </ChartCard>
            </div>

            <Card className="shadow-md">
              <CardBody className="p-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div>
                    <h3 className="text-lg font-bold text-secondary">Wer hat was wann angesehen?</h3>
                    <p className="text-sm text-gray-500">
                      Besucher, die dem Cookie-Banner zugestimmt haben – mit allen Seiten in zeitlicher Reihenfolge.
                      Die Besucher-ID steht auch in der Anfrage-E-Mail.
                    </p>
                  </div>
                  <Switch size="sm" isSelected={onlyInquiries} onValueChange={setOnlyInquiries}>
                    <span className="text-sm">Nur mit Anfrage</span>
                  </Switch>
                </div>
                {visitorList.length === 0 && <p className="text-gray-500 text-sm">Keine Besucher in diesem Zeitraum.</p>}
                <div className="space-y-3">
                  {visitorList.slice(0, shownVisitors).map((v) => (
                    <VisitorCard key={v.id} visitor={v} names={data.names} />
                  ))}
                </div>
                {visitorList.length > shownVisitors && (
                  <Button className="mt-4" variant="flat" size="sm" onClick={() => setShownVisitors((n) => n + 30)}>
                    Weitere Besucher anzeigen ({visitorList.length - shownVisitors})
                  </Button>
                )}
              </CardBody>
            </Card>

            <Card className="shadow-md">
              <CardBody className="p-5">
                <h3 className="text-lg font-bold text-secondary">Anonyme Aufrufe</h3>
                <p className="text-sm text-gray-500 mb-4">
                  Besucher ohne Zustimmung – einzelne Aufrufe, nicht einer Person zuordenbar.
                </p>
                {stats.anonymous.length === 0 && <p className="text-gray-500 text-sm">Keine anonymen Aufrufe.</p>}
                <div className="divide-y text-sm">
                  {stats.anonymous.slice(0, shownAnon).map((v) => (
                    <div key={v.id} className="py-2 grid grid-cols-[90px_1fr] sm:grid-cols-[110px_1fr_220px] gap-x-3 gap-y-1">
                      <span className="text-gray-500 tabular-nums">{dateTime(v.created_at)}</span>
                      <span className="font-medium text-secondary min-w-0 truncate">
                        {v.locale && <span className="mr-1">{FLAG[v.locale]}</span>}
                        {pageLabel(v, data.names)}
                      </span>
                      <span className="col-start-2 sm:col-start-auto text-gray-500 flex items-center gap-1 min-w-0">
                        <DeviceIcon device={v.device} />
                        <span className="truncate">{place(v)}</span>
                      </span>
                    </div>
                  ))}
                </div>
                {stats.anonymous.length > shownAnon && (
                  <Button className="mt-4" variant="flat" size="sm" onClick={() => setShownAnon((n) => n + 50)}>
                    Weitere anzeigen ({stats.anonymous.length - shownAnon})
                  </Button>
                )}
              </CardBody>
            </Card>
          </>
        )}
      </div>
    </TooltipProvider>
  );
}

function Kpi({
  icon,
  label,
  value,
  hint,
  prev,
  prevLabel,
  spark,
  digits = 0,
  suffix = '',
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  hint?: string;
  prev?: number;
  prevLabel?: string;
  spark?: number[];
  digits?: number;
  suffix?: string;
}) {
  const fmt = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: digits, maximumFractionDigits: digits }) + suffix;
  let delta: React.ReactNode = null;
  if (prev !== undefined && prevLabel) {
    if (prev === 0 && value === 0) delta = <span className="text-gray-400">gleich wie {prevLabel}</span>;
    else if (prev === 0) delta = <span className="text-gray-500">vorher 0</span>;
    else {
      const pct = Math.round(((value - prev) / prev) * 100);
      const up = pct >= 0;
      delta = (
        <span className="flex flex-wrap items-center gap-x-1.5" title={`Vorher: ${fmt(prev)}`}>
          <span className={`flex items-center whitespace-nowrap font-semibold ${pct === 0 ? 'text-gray-500' : up ? 'text-success-600' : 'text-danger-600'}`}>
            {pct !== 0 && (up ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />)}
            {up && pct > 0 ? '+' : ''}
            {pct} %
          </span>
          <span className="text-gray-400 whitespace-nowrap">ggü. {prevLabel}</span>
        </span>
      );
    }
  }
  return (
    <Card className="shadow-md">
      <CardBody className="p-4">
        <div className="flex items-center gap-1.5 text-gray-500 text-sm">
          {icon}
          {label}
        </div>
        <p className="text-3xl font-bold text-secondary mt-1 tabular-nums">{fmt(value)}</p>
        {hint && <p className="text-[11px] text-gray-400 leading-tight">{hint}</p>}
        {delta && <div className="text-[11px] mt-1">{delta}</div>}
        {spark && <Sparkline values={spark} />}
      </CardBody>
    </Card>
  );
}

function VisitorCard({ visitor, names }: { visitor: Visitor; names: CatalogNames }) {
  const first = visitor.views[0];
  const latest = visitor.views[visitor.views.length - 1];
  const pages = visitor.views.filter((v) => v.kind === 'view').length;
  // Aufrufe nach Kalendertag gruppieren
  const groups: { date: string; views: PageView[] }[] = [];
  for (const v of visitor.views) {
    const d = day(v.created_at);
    if (groups[groups.length - 1]?.date !== d) groups.push({ date: d, views: [] });
    groups[groups.length - 1].views.push(v);
  }
  return (
    <details className="border rounded-lg bg-white group">
      <summary className="cursor-pointer list-none p-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="font-mono font-bold text-secondary">{shortVisitorId(visitor.id)}</span>
        {visitor.inquiry && (
          <Chip size="sm" color="success" variant="flat" startContent={<Mail size={12} />}>
            Anfrage gesendet
          </Chip>
        )}
        <span className="text-sm text-gray-600 flex items-center gap-1">
          <MapPin size={14} />
          {place(latest)}
        </span>
        <span className="text-sm text-gray-600 flex items-center gap-1">
          <DeviceIcon device={latest.device} />
          {[latest.device, latest.browser, latest.os].filter(Boolean).join(' · ')}
        </span>
        <span className="text-sm text-gray-600">
          {pages} {pages === 1 ? 'Seite' : 'Seiten'} · zuletzt {dateTime(visitor.last)}
        </span>
        {first.referrer && <span className="text-sm text-gray-500">kam über {first.referrer}</span>}
        <span className="ml-auto text-xs text-primary group-open:hidden">Verlauf anzeigen ▾</span>
        <span className="ml-auto text-xs text-primary hidden group-open:inline">Verlauf ausblenden ▴</span>
      </summary>
      <div className="px-3 pb-3 space-y-3">
        {groups.map((g) => (
          <div key={g.date}>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">{g.date}</p>
            <ol className="border-l-2 border-gray-200 ml-1 space-y-1">
              {g.views.map((v) => (
                <li key={v.id} className="pl-3 text-sm flex gap-3">
                  <span className="text-gray-500 tabular-nums w-11 shrink-0">{time(v.created_at)}</span>
                  {v.kind === 'inquiry' ? (
                    <span className="font-semibold text-success-700">✉ Anfrage über das Kontaktformular gesendet</span>
                  ) : (
                    <span className={v.part_id ? 'font-semibold text-secondary' : 'text-gray-700'}>
                      {v.locale && <span className="mr-1">{FLAG[v.locale]}</span>}
                      {pageLabel(v, names)}
                    </span>
                  )}
                </li>
              ))}
            </ol>
          </div>
        ))}
      </div>
    </details>
  );
}
