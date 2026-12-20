'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, CardBody, Chip, Input, Spinner, Switch } from '@nextui-org/react';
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
  Search,
  Smartphone,
  Tablet,
  Users,
  X,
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
import { STATS_STRINGS, StatsLangContext, useStatsT, type StatsLang, type StatsStrings } from './stats-i18n';

const RANGE_DAYS = [1, 7, 30, 90, 365];
/** Bis zu dieser Länge wird der Vorzeitraum mitgeladen (gespeichert werden gut 13 Monate). */
const MAX_COMPARE_DAYS = 200;

const FLAG: Record<string, string> = { de: '🇩🇪', en: '🇬🇧', pl: '🇵🇱' };
const BROWSER_ORDER = ['Chrome', 'Safari', 'Firefox', 'Edge', 'Samsung Internet', 'Opera'];
const OS_ORDER = ['Windows', 'Android', 'iOS', 'macOS', 'Linux'];

/** Farbe folgt dem Eintrag (nicht der Platzierung): feste Reihenfolge → Farbe */
const colorMap = (labels: string[]) => Object.fromEntries(labels.map((l, i) => [l, SERIES[i]]));

function makeCountryName(locale: string, unknown: string) {
  let dn: Intl.DisplayNames | null = null;
  try {
    dn = new Intl.DisplayNames([locale], { type: 'region' });
  } catch {
    dn = null;
  }
  return (code: string | null) => {
    if (!code) return unknown;
    try {
      return dn?.of(code) ?? code;
    } catch {
      return code;
    }
  };
}

function pageLabel(v: PageView, names: CatalogNames, t: StatsStrings): string {
  if (v.part_id) return names.parts[v.part_id] ?? t.partDeleted;
  if (v.model_id) return t.model(names.models[v.model_id]);
  if (v.category_id) return t.category(names.categories[v.category_id]);
  const seg = v.path.split('/').filter(Boolean);
  const key = (['de', 'en', 'pl'].includes(seg[0]) ? seg.slice(1) : seg).join('/');
  return t.pages[key] ?? v.path;
}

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

/** Umschalter Deutsch / Polnisch */
export function StatsLangSwitch({ lang, onChange }: { lang: StatsLang; onChange: (l: StatsLang) => void }) {
  return (
    <div className="flex rounded-lg bg-gray-100 p-1 gap-1" role="group" aria-label="Sprache / Język">
      {(['de', 'pl'] as StatsLang[]).map((l) => (
        <Button
          key={l}
          size="sm"
          variant={lang === l ? 'solid' : 'light'}
          color={lang === l ? 'secondary' : 'default'}
          aria-pressed={lang === l}
          onClick={() => onChange(l)}
          className="min-w-0 px-3"
        >
          {l === 'de' ? '🇩🇪 DE' : '🇵🇱 PL'}
        </Button>
      ))}
    </div>
  );
}

export default function AnalyticsPanel({
  password,
  refreshKey = 0,
  onLoadingChange,
  lang = 'de',
}: {
  password: string;
  refreshKey?: number;
  onLoadingChange?: (loading: boolean) => void;
  lang?: StatsLang;
}) {
  const t = STATS_STRINGS[lang];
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
  const [visitorQuery, setVisitorQuery] = useState('');
  const [selectedVisitor, setSelectedVisitor] = useState<string | null>(null);
  const historyRef = useRef<HTMLDivElement>(null);
  const openHistory = (query: string) => {
    if (!query.trim()) return;
    setSelectedVisitor(query.trim());
    setTimeout(() => historyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
  };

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
        setError({ message: body.error || `HTTP ${res.status}`, details: body.details });
        setData(null);
      } else {
        setData(body);
        setLoadedAt(new Date());
      }
    } catch (e) {
      setError({ message: '__offline__', details: e instanceof Error ? e.message : String(e) });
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
    const loc = t.locale;
    const countryName = makeCountryName(loc, t.unknown);
    const dayFmt = (d: Date) => d.toLocaleDateString(loc, { weekday: 'short', day: '2-digit', month: '2-digit' });

    const cutoff = loadedAt.getTime() - days * 86400_000;
    const views = data.views.filter((v) => new Date(v.created_at).getTime() >= cutoff);
    const prevViews = days <= MAX_COMPARE_DAYS ? data.views.filter((v) => new Date(v.created_at).getTime() < cutoff) : null;

    const pageViews = views.filter((v) => v.kind === 'view');
    const visitors = groupVisitors(views);
    const anonymous = pageViews.filter((v) => !v.visitor_id);

    // Zeitverlauf
    const { unit, buckets } = makeBuckets(views, days, loadedAt);
    const fmtAxis = (d: Date) =>
      unit === 'hour' ? `${d.getHours()}h` : d.toLocaleDateString(loc, { day: '2-digit', month: '2-digit' });
    const fmtLong = (d: Date) =>
      unit === 'hour'
        ? `${dayFmt(d)}, ${t.hourRange(d.getHours())}`
        : unit === 'day'
          ? d.toLocaleDateString(loc, { weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric' })
          : t.weekFrom(d.toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: 'numeric' }));
    const timeBuckets: TimeBucket[] = buckets.map((b) => ({
      key: b.start.toISOString(),
      label: fmtAxis(b.start),
      long: fmtLong(b.start),
      values: [b.recognized, b.anonymous],
      marker: b.inquiries > 0,
      extra: (
        <>
          <p className="text-gray-500">
            {t.tipVisitors}: {b.visitors.size}
          </p>
          <p className="text-gray-500">
            {t.tipParts}: {b.parts}
          </p>
          {b.inquiries > 0 && <p className="font-semibold">✉ {t.inquiriesCount(b.inquiries)}</p>}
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
      long: t.hourRange(h),
      value: grid.reduce((a, row) => a + row[h], 0),
    }));
    const byWeekday = t.weekdays.map((label, i) => ({ label, value: grid[i].reduce((a, c) => a + c, 0) }));

    // Weg durch den Katalog (nur wiedererkennbare Besucher)
    const reached = (pred: (v: PageView) => boolean) => visitors.filter((vis) => vis.views.some(pred)).length;
    const funnelValues = [
      visitors.length,
      reached((v) => v.path.includes('/categories')),
      reached((v) => !!v.category_id),
      reached((v) => !!v.model_id),
      reached((v) => !!v.part_id),
      reached((v) => v.kind === 'inquiry'),
    ];
    const funnel = funnelValues.map((value, i) => ({ label: t.funnel[i], value }));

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
      long: t.pagesLabel(bin.label),
      value: visitors.filter((vis) => {
        const n = vis.views.filter((v) => v.kind === 'view').length;
        return n >= bin.min && n <= bin.max;
      }).length,
    }));

    // Wiederkehrende Besucher
    const dayCounts = visitors.map((vis) => new Set(vis.views.map((v) => ymd(new Date(v.created_at)))).size);
    const returning: [string, number][] = (
      [
        [t.returnDays[0], dayCounts.filter((n) => n === 1).length],
        [t.returnDays[1], dayCounts.filter((n) => n === 2).length],
        [t.returnDays[2], dayCounts.filter((n) => n >= 3).length],
      ] as [string, number][]
    ).filter(([, n]) => n > 0);

    const partName = (id: string) => names.parts[id] ?? t.partDeleted;
    const topParts = countBy(pageViews.filter((v) => v.part_id), (v) => v.part_id).map(([id, n]) => [partName(id), n] as [string, number]);
    const topModels = countBy(pageViews.filter((v) => v.model_id), (v) => v.model_id).map(
      ([id, n]) => [names.models[id] ?? t.modelDeleted, n] as [string, number]
    );
    const topCategories = countBy(pageViews.filter((v) => v.category_id), (v) => v.category_id).map(
      ([id, n]) => [names.categories[id] ?? t.categoryDeleted, n] as [string, number]
    );
    const entryPages = countBy(visitors, (vis) => {
      const first = vis.views.find((v) => v.kind === 'view');
      return first ? pageLabel(first, names, t) : null;
    });
    // Welche Teile haben Besucher angesehen, die angefragt haben? (je Besucher einmal gezählt)
    const inquiryParts = countBy(
      visitors.filter((vis) => vis.inquiry).flatMap((vis) => [...new Set(vis.views.filter((v) => v.part_id).map((v) => v.part_id as string))]),
      (id) => partName(id)
    );
    const other = (name: string | null, known: string[]) => (name && known.includes(name) ? name : name ? t.other : null);

    return {
      visitors,
      anonymous,
      countryName,
      now: kpis(views),
      prev: prevViews ? kpis(prevViews) : null,
      spark: {
        views: buckets.map((b) => b.recognized + b.anonymous),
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
      languages: countBy(pageViews, (v) => (v.locale ? t.langNames[v.locale] ?? v.locale : null)),
      devices: countBy(pageViews, (v) => (v.device ? t.deviceNames[v.device] ?? v.device : null)),
      browsers: countBy(pageViews, (v) => other(v.browser, BROWSER_ORDER)),
      systems: countBy(pageViews, (v) => other(v.os, OS_ORDER)),
      countries: countBy(pageViews, (v) => countryName(v.country)),
      cities: countBy(pageViews, (v) => (v.city ? `${v.city} (${v.country ?? '?'})` : null)),
      referrers: countBy(pageViews, (v) => v.referrer ?? t.direct),
    };
  }, [data, loadedAt, days, t]);

  const toggleExcludeMe = (value: boolean) => {
    setTrackingDisabled(value);
    setExcludeMe(value);
  };

  const visitorList = stats ? (onlyInquiries ? stats.visitors.filter((v) => v.inquiry) : stats.visitors) : [];
  const vsPrev = t.vsPrev[days];
  const dateTime = (iso: string) =>
    new Date(iso).toLocaleString(t.locale, { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });

  return (
    <StatsLangContext.Provider value={t}>
      <TooltipProvider>
        <div className="space-y-6 min-w-0">
          <div className="flex flex-col lg:flex-row justify-between gap-4">
            <div className="flex flex-wrap items-center gap-2">
              {RANGE_DAYS.map((d) => (
                <Button
                  key={d}
                  size="sm"
                  color={days === d ? 'primary' : 'default'}
                  variant={days === d ? 'solid' : 'flat'}
                  onClick={() => setDays(d)}
                >
                  {t.ranges[d]}
                </Button>
              ))}
              <span className="text-xs text-gray-500 ml-1 flex items-center gap-1">
                {loading ? (
                  <>
                    <Spinner size="sm" /> {t.loading}
                  </>
                ) : (
                  loadedAt && t.asOf(loadedAt.toLocaleTimeString(t.locale, { hour: '2-digit', minute: '2-digit', second: '2-digit' }))
                )}
              </span>
            </div>
            <Switch size="sm" isSelected={excludeMe} onValueChange={toggleExcludeMe}>
              <span className="text-sm text-gray-600">{t.excludeMe}</span>
            </Switch>
          </div>

          {error && (
            <Card className="border-l-4 border-danger shadow-md">
              <CardBody className="p-4">
                <p className="font-semibold text-danger">{error.message === '__offline__' ? t.noConnection : error.message}</p>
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
                <Kpi icon={<Eye size={16} />} label={t.kpiViews} value={stats.now.pageViews} prev={stats.prev?.pageViews} vsPrev={vsPrev} spark={stats.spark.views} />
                <Kpi icon={<Users size={16} />} label={t.kpiVisitors} hint={t.kpiVisitorsHint} value={stats.now.visitors} prev={stats.prev?.visitors} vsPrev={vsPrev} spark={stats.spark.visitors} />
                <Kpi icon={<Mail size={16} />} label={t.kpiInquiries} value={stats.now.inquiries} prev={stats.prev?.inquiries} vsPrev={vsPrev} spark={stats.spark.inquiries} />
                <Kpi icon={<FileText size={16} />} label={t.kpiParts} hint={t.kpiPartsHint} value={stats.now.partViews} prev={stats.prev?.partViews} vsPrev={vsPrev} spark={stats.spark.parts} />
                <Kpi icon={<Layers size={16} />} label={t.kpiDepth} value={stats.now.depth} prev={stats.prev?.depth} vsPrev={vsPrev} digits={1} />
                <Kpi icon={<Percent size={16} />} label={t.kpiRate} hint={t.kpiRateHint} value={stats.now.rate} prev={stats.prev?.rate} vsPrev={vsPrev} digits={1} suffix=" %" />
              </div>

              {data.truncated && <p className="text-sm text-warning-600">{t.truncated}</p>}

              {/* Verlauf */}
              <ChartCard
                title={t.perUnit[stats.unit]}
                subtitle={t.timeSubtitle}
                action={
                  <Button size="sm" variant="light" onClick={() => setShowTable((s) => !s)}>
                    {showTable ? t.asChart : t.asTable}
                  </Button>
                }
              >
                {showTable ? (
                  <div className="max-h-80 overflow-y-auto text-sm">
                    <table className="w-full">
                      <thead className="text-left text-gray-500 text-xs sticky top-0 bg-white">
                        <tr>
                          <th className="py-1 font-medium">{t.period}</th>
                          <th className="py-1 font-medium text-right">{t.recognized}</th>
                          <th className="py-1 font-medium text-right">{t.anonymous}</th>
                          <th className="py-1 font-medium text-right">{t.total}</th>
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
                      { label: t.recognized, color: SERIES[0] },
                      { label: t.anonymous, color: SERIES[1] },
                    ]}
                    markerLabel={t.inquiry}
                  />
                )}
              </ChartCard>

              {/* Wann wird die Seite besucht? */}
              <ChartCard title={t.whenTitle} subtitle={t.whenSubtitle}>
                <WeekHourHeatmap grid={stats.grid} />
              </ChartCard>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 [&>*]:min-w-0">
                <ChartCard title={t.byHour} subtitle={t.byHourSub}>
                  <Columns rows={stats.byHour} />
                </ChartCard>
                <ChartCard title={t.byWeekday}>
                  <Columns rows={stats.byWeekday} />
                </ChartCard>
              </div>

              {/* Verhalten */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 [&>*]:min-w-0">
                <ChartCard title={t.funnelTitle} subtitle={t.funnelSub}>
                  <Funnel steps={stats.funnel} />
                </ChartCard>
                <ChartCard title={t.depthTitle} subtitle={t.depthSub}>
                  <Columns rows={stats.depthBins} unit={t.uVisitors} height={160} />
                </ChartCard>
                <ChartCard title={t.returnTitle} subtitle={t.returnSub}>
                  <ShareBar rows={stats.returning} colors={colorMap(t.returnDays)} unit={t.uVisitors} />
                </ChartCard>
              </div>

              {/* Anteile */}
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 [&>*]:min-w-0">
                <ChartCard title={t.language}>
                  <ShareBar rows={stats.languages} colors={colorMap([t.langNames.de, t.langNames.en, t.langNames.pl])} />
                </ChartCard>
                <ChartCard title={t.devices}>
                  <ShareBar
                    rows={stats.devices}
                    colors={colorMap([t.deviceNames.Computer, t.deviceNames.Handy, t.deviceNames.Tablet])}
                  />
                </ChartCard>
                <ChartCard title={t.browsers}>
                  <ShareBar rows={stats.browsers} colors={colorMap(BROWSER_ORDER)} />
                </ChartCard>
                <ChartCard title={t.systems}>
                  <ShareBar rows={stats.systems} colors={colorMap(OS_ORDER)} />
                </ChartCard>
              </div>

              {/* Ranglisten */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 [&>*]:min-w-0">
                <ChartCard title={t.topParts}>
                  <BarList rows={stats.topParts} limit={15} />
                </ChartCard>
                <ChartCard title={t.inquiryParts} subtitle={t.inquiryPartsSub}>
                  <BarList rows={stats.inquiryParts} unit={t.uInquirers} />
                </ChartCard>
                <ChartCard title={t.topModels}>
                  <BarList rows={stats.topModels} />
                </ChartCard>
                <ChartCard title={t.topCategories}>
                  <BarList rows={stats.topCategories} />
                </ChartCard>
                <ChartCard title={t.entryPages} subtitle={t.entryPagesSub}>
                  <BarList rows={stats.entryPages} unit={t.uVisitors} />
                </ChartCard>
                <ChartCard title={t.referrers} subtitle={t.referrersSub}>
                  <BarList rows={stats.referrers} />
                </ChartCard>
                <ChartCard title={t.countries}>
                  <BarList rows={stats.countries} />
                </ChartCard>
                <ChartCard title={t.cities}>
                  <BarList rows={stats.cities} />
                </ChartCard>
              </div>

              <Card className="shadow-md">
                <CardBody className="p-5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                    <div>
                      <h3 className="text-lg font-bold text-secondary">{t.whoTitle}</h3>
                      <p className="text-sm text-gray-500">{t.whoSub}</p>
                    </div>
                    <div className="flex flex-col sm:items-end gap-2 shrink-0">
                      <form
                        className="flex gap-2"
                        onSubmit={(e) => {
                          e.preventDefault();
                          openHistory(visitorQuery);
                        }}
                      >
                        <Input
                          size="sm"
                          className="w-56"
                          placeholder={t.searchVisitor}
                          value={visitorQuery}
                          onValueChange={setVisitorQuery}
                          startContent={<Search size={14} className="text-gray-400" />}
                          isClearable
                          onClear={() => setVisitorQuery('')}
                        />
                        <Button size="sm" color="primary" type="submit" isDisabled={!visitorQuery.trim()}>
                          {t.search}
                        </Button>
                      </form>
                      <Switch size="sm" isSelected={onlyInquiries} onValueChange={setOnlyInquiries}>
                        <span className="text-sm">{t.onlyInquiries}</span>
                      </Switch>
                    </div>
                  </div>
                  <div ref={historyRef} className="scroll-mt-4">
                    {selectedVisitor && (
                      <VisitorHistory
                        key={`${selectedVisitor}-${refreshKey}`}
                        query={selectedVisitor}
                        password={password}
                        onClose={() => setSelectedVisitor(null)}
                      />
                    )}
                  </div>
                  {visitorList.length === 0 && <p className="text-gray-500 text-sm">{t.noVisitors}</p>}
                  <div className="space-y-3">
                    {visitorList.slice(0, shownVisitors).map((v) => (
                      <VisitorCard
                        key={v.id}
                        visitor={v}
                        names={data.names}
                        countryName={stats.countryName}
                        onFullHistory={() => openHistory(v.id)}
                      />
                    ))}
                  </div>
                  {visitorList.length > shownVisitors && (
                    <Button className="mt-4" variant="flat" size="sm" onClick={() => setShownVisitors((n) => n + 30)}>
                      {t.moreVisitors(visitorList.length - shownVisitors)}
                    </Button>
                  )}
                </CardBody>
              </Card>

              <Card className="shadow-md">
                <CardBody className="p-5">
                  <h3 className="text-lg font-bold text-secondary">{t.anonTitle}</h3>
                  <p className="text-sm text-gray-500 mb-4">{t.anonSub}</p>
                  {stats.anonymous.length === 0 && <p className="text-gray-500 text-sm">{t.noAnon}</p>}
                  <div className="divide-y text-sm">
                    {stats.anonymous.slice(0, shownAnon).map((v) => (
                      <div key={v.id} className="py-2 grid grid-cols-[90px_1fr] sm:grid-cols-[110px_1fr_220px] gap-x-3 gap-y-1">
                        <span className="text-gray-500 tabular-nums">{dateTime(v.created_at)}</span>
                        <span className="font-medium text-secondary min-w-0 truncate">
                          {v.locale && <span className="mr-1">{FLAG[v.locale]}</span>}
                          {pageLabel(v, data.names, t)}
                        </span>
                        <span className="col-start-2 sm:col-start-auto text-gray-500 flex items-center gap-1 min-w-0">
                          <DeviceIcon device={v.device} />
                          <span className="truncate">{place(v, stats.countryName, t)}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                  {stats.anonymous.length > shownAnon && (
                    <Button className="mt-4" variant="flat" size="sm" onClick={() => setShownAnon((n) => n + 50)}>
                      {t.more(stats.anonymous.length - shownAnon)}
                    </Button>
                  )}
                </CardBody>
              </Card>
            </>
          )}
        </div>
      </TooltipProvider>
    </StatsLangContext.Provider>
  );
}

function place(v: PageView, countryName: (c: string | null) => string, t: StatsStrings): string {
  const parts = [v.city, v.country ? countryName(v.country) : null].filter(Boolean);
  return parts.length ? parts.join(', ') : t.unknown;
}

function Kpi({
  icon,
  label,
  value,
  hint,
  prev,
  vsPrev,
  spark,
  digits = 0,
  suffix = '',
}: {
  icon: React.ReactNode;
  label: string;
  value: number;
  hint?: string;
  prev?: number;
  vsPrev?: string;
  spark?: number[];
  digits?: number;
  suffix?: string;
}) {
  const t = useStatsT();
  const fmt = (n: number) => n.toLocaleString(t.locale, { minimumFractionDigits: digits, maximumFractionDigits: digits }) + suffix;
  let delta: React.ReactNode = null;
  if (prev !== undefined && vsPrev) {
    if (prev === 0 && value === 0) delta = <span className="text-gray-400">{t.unchanged}</span>;
    else if (prev === 0) delta = <span className="text-gray-500">{t.prevZero}</span>;
    else {
      const pct = Math.round(((value - prev) / prev) * 100);
      const up = pct >= 0;
      delta = (
        <span className="flex flex-wrap items-center gap-x-1.5" title={`${t.before}: ${fmt(prev)}`}>
          <span className={`flex items-center whitespace-nowrap font-semibold ${pct === 0 ? 'text-gray-500' : up ? 'text-success-600' : 'text-danger-600'}`}>
            {pct !== 0 && (up ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />)}
            {up && pct > 0 ? '+' : ''}
            {pct} %
          </span>
          <span className="text-gray-400 whitespace-nowrap">{vsPrev}</span>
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

function VisitorCard({
  visitor,
  names,
  countryName,
  onFullHistory,
  defaultOpen = false,
}: {
  visitor: Visitor;
  names: CatalogNames;
  countryName: (c: string | null) => string;
  onFullHistory?: () => void;
  defaultOpen?: boolean;
}) {
  const t = useStatsT();
  const first = visitor.views[0];
  const latest = visitor.views[visitor.views.length - 1];
  const pages = visitor.views.filter((v) => v.kind === 'view').length;
  const day = (iso: string) => new Date(iso).toLocaleDateString(t.locale, { weekday: 'short', day: '2-digit', month: '2-digit' });
  const time = (iso: string) => new Date(iso).toLocaleTimeString(t.locale, { hour: '2-digit', minute: '2-digit' });
  const dateTime = (iso: string) =>
    new Date(iso).toLocaleString(t.locale, { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' });
  // Aufrufe nach Kalendertag gruppieren
  const groups: { date: string; views: PageView[] }[] = [];
  for (const v of visitor.views) {
    const d = day(v.created_at);
    if (groups[groups.length - 1]?.date !== d) groups.push({ date: d, views: [] });
    groups[groups.length - 1].views.push(v);
  }
  const device = latest.device ? t.deviceNames[latest.device] ?? latest.device : null;
  return (
    <details className="border rounded-lg bg-white group" open={defaultOpen || undefined}>
      <summary className="cursor-pointer list-none p-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="font-mono font-bold text-secondary">{shortVisitorId(visitor.id)}</span>
        {visitor.inquiry && (
          <Chip size="sm" color="success" variant="flat" startContent={<Mail size={12} />}>
            {t.inquirySent}
          </Chip>
        )}
        <span className="text-sm text-gray-600 flex items-center gap-1">
          <MapPin size={14} />
          {place(latest, countryName, t)}
        </span>
        <span className="text-sm text-gray-600 flex items-center gap-1">
          <DeviceIcon device={latest.device} />
          {[device, latest.browser, latest.os].filter(Boolean).join(' · ')}
        </span>
        <span className="text-sm text-gray-600">{t.pagesLast(pages, dateTime(visitor.last))}</span>
        {first.referrer && <span className="text-sm text-gray-500">{t.cameVia(first.referrer)}</span>}
        <span className="ml-auto text-xs text-primary group-open:hidden">{t.showHistory}</span>
        <span className="ml-auto text-xs text-primary hidden group-open:inline">{t.hideHistory}</span>
      </summary>
      <div className="px-3 pb-3 space-y-3">
        {onFullHistory && (
          <Button size="sm" variant="flat" color="primary" startContent={<Search size={14} />} onClick={onFullHistory}>
            {t.fullHistory}
          </Button>
        )}
        {groups.map((g) => (
          <div key={g.date}>
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-1">{g.date}</p>
            <ol className="border-l-2 border-gray-200 ml-1 space-y-1">
              {g.views.map((v) => (
                <li key={v.id} className="pl-3 text-sm flex gap-3">
                  <span className="text-gray-500 tabular-nums w-11 shrink-0">{time(v.created_at)}</span>
                  {v.kind === 'inquiry' ? (
                    <span className="font-semibold text-success-700">{t.inquiryViaForm}</span>
                  ) : (
                    <span className={v.part_id ? 'font-semibold text-secondary' : 'text-gray-700'}>
                      {v.locale && <span className="mr-1">{FLAG[v.locale]}</span>}
                      {pageLabel(v, names, t)}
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

/** Gesamter gespeicherter Verlauf eines ausgewählten Besuchers – unabhängig vom Zeitraum oben. */
function VisitorHistory({ query, password, onClose }: { query: string; password: string; onClose: () => void }) {
  const t = useStatsT();
  const [result, setResult] = useState<{ views: PageView[]; names: CatalogNames; truncated: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/analytics', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password, visitor: query }),
        });
        const body = await res.json().catch(() => ({}));
        if (cancelled) return;
        if (res.ok) setResult(body);
        else setError(body.error === 'INVALID_VISITOR' ? t.invalidId : body.error || t.httpError(res.status));
      } catch {
        if (!cancelled) setError(t.noConnection);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [query, password, t]);

  const visitors = useMemo(() => (result ? groupVisitors(result.views) : []), [result]);
  const countryName = useMemo(() => makeCountryName(t.locale, t.unknown), [t]);
  const label = /^[0-9a-f-]{36}$/i.test(query) ? shortVisitorId(query) : '#' + query.replace(/^#/, '').toUpperCase();
  const dateTime = (iso: string) =>
    new Date(iso).toLocaleString(t.locale, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (
    <div className="mb-6 rounded-lg border-2 border-primary/40 bg-primary-50/40 p-4">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h4 className="font-bold text-secondary">{t.historyTitle(label)}</h4>
          <p className="text-sm text-gray-500">{t.historySub}</p>
        </div>
        <Button size="sm" variant="light" isIconOnly aria-label={t.close} onClick={onClose}>
          <X size={18} />
        </Button>
      </div>
      {!result && !error && (
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <Spinner size="sm" /> {t.loading}
        </div>
      )}
      {error && <p className="text-sm text-danger-600">{error}</p>}
      {result && visitors.length === 0 && <p className="text-sm text-gray-500">{t.notFound}</p>}
      {result?.truncated && <p className="text-xs text-warning-700 mb-2">{t.historyTruncated}</p>}
      {visitors.length > 1 && <p className="text-sm text-warning-700 mb-2">{t.multipleMatches(visitors.length)}</p>}
      <div className="space-y-4">
        {result &&
          visitors.map((v) => {
            const pageViews = v.views.filter((x) => x.kind === 'view');
            const partViews = pageViews.filter((x) => x.part_id);
            const days = new Set(v.views.map((x) => new Date(x.created_at).toDateString())).size;
            const topParts = countBy(partViews, (x) => (x.part_id ? result.names.parts[x.part_id] ?? t.partDeleted : null));
            const facts: [string, string][] = [
              [t.firstVisit, dateTime(v.views[0].created_at)],
              [t.lastVisit, dateTime(v.last)],
              [t.visitDays, String(days)],
              [t.kpiViews, String(pageViews.length)],
              [t.partsSeen, String(partViews.length)],
              [t.kpiInquiries, String(v.views.length - pageViews.length)],
            ];
            return (
              <div key={v.id} className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                  {facts.map(([k, val]) => (
                    <div key={k} className="bg-white border rounded-md px-3 py-2">
                      <p className="text-[11px] text-gray-500">{k}</p>
                      <p className="font-semibold text-secondary tabular-nums">{val}</p>
                    </div>
                  ))}
                </div>
                {topParts.length > 0 && (
                  <div className="bg-white border rounded-md p-3">
                    <p className="text-sm font-semibold text-secondary mb-2">{t.visitorTopParts}</p>
                    <BarList rows={topParts} unit={t.uViews} limit={5} />
                  </div>
                )}
                <VisitorCard visitor={v} names={result.names} countryName={countryName} defaultOpen />
              </div>
            );
          })}
      </div>
    </div>
  );
}
