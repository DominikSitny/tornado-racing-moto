'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button, Card, CardBody, Chip, Spinner, Switch } from '@nextui-org/react';
import { Eye, Mail, MapPin, Monitor, RefreshCw, Smartphone, Tablet, Users } from 'lucide-react';
import { isTrackingDisabled, setTrackingDisabled, shortVisitorId } from '@/lib/analytics-client';
import type { CatalogNames, PageView } from '@/lib/analytics-server';

const RANGES = [
  { days: 1, label: 'Heute' },
  { days: 7, label: '7 Tage' },
  { days: 30, label: '30 Tage' },
  { days: 90, label: '90 Tage' },
  { days: 365, label: '1 Jahr' },
];

const PAGE_LABEL: Record<string, string> = {
  '': 'Startseite',
  categories: 'Katalog (Übersicht)',
  contact: 'Kontakt',
  about: 'Über uns',
  impressum: 'Impressum',
  datenschutz: 'Datenschutz',
};

const FLAG: Record<string, string> = { de: '🇩🇪', en: '🇬🇧', pl: '🇵🇱' };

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
const day = (iso: string) =>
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

export default function AnalyticsPanel({ password }: { password: string }) {
  const [days, setDays] = useState(7);
  const [data, setData] = useState<{ views: PageView[]; names: CatalogNames; truncated: boolean } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ message: string; details?: string } | null>(null);
  const [onlyInquiries, setOnlyInquiries] = useState(false);
  const [shownVisitors, setShownVisitors] = useState(30);
  const [shownAnon, setShownAnon] = useState(30);
  const [excludeMe, setExcludeMe] = useState(false);

  useEffect(() => setExcludeMe(isTrackingDisabled()), []);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/analytics', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, days }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError({ message: body.error || `Fehler (HTTP ${res.status})`, details: body.details });
        setData(null);
      } else {
        setData(body);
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
  }, [load]);

  const stats = useMemo(() => {
    if (!data) return null;
    const { views, names } = data;
    const pageViews = views.filter((v) => v.kind === 'view');
    const inquiries = views.filter((v) => v.kind === 'inquiry');

    const byVisitor = new Map<string, PageView[]>();
    for (const v of views) {
      if (!v.visitor_id) continue;
      const list = byVisitor.get(v.visitor_id) ?? [];
      list.push(v);
      byVisitor.set(v.visitor_id, list);
    }
    const visitors: Visitor[] = [...byVisitor.entries()]
      .map(([id, list]) => ({
        id,
        views: [...list].reverse(),
        inquiry: list.some((v) => v.kind === 'inquiry'),
        last: list[0].created_at,
      }))
      .sort((a, b) => b.last.localeCompare(a.last));

    const anonymous = pageViews.filter((v) => !v.visitor_id);

    const partViews = pageViews.filter((v) => v.part_id);
    const topParts = countBy(partViews, (v) => v.part_id).slice(0, 15).map(([id, n]) => ({
      label: names.parts[id] ?? 'Teil (gelöscht)',
      n,
    }));
    const topModels = countBy(pageViews.filter((v) => v.model_id), (v) => v.model_id).slice(0, 10).map(([id, n]) => ({
      label: names.models[id] ?? 'Modell (gelöscht)',
      n,
    }));

    const perDay = countBy(pageViews, (v) => new Date(v.created_at).toLocaleDateString('sv-SE')).sort((a, b) => a[0].localeCompare(b[0]));

    return {
      pageViews,
      inquiries,
      visitors,
      anonymous,
      topParts,
      topModels,
      perDay,
      countries: countBy(pageViews, (v) => countryName(v.country)).slice(0, 10),
      cities: countBy(pageViews, (v) => (v.city ? `${v.city} (${v.country ?? '?'})` : null)).slice(0, 10),
      referrers: countBy(pageViews, (v) => v.referrer ?? 'Direkt / unbekannt').slice(0, 10),
      devices: countBy(pageViews, (v) => v.device).slice(0, 5),
    };
  }, [data]);

  const toggleExcludeMe = (value: boolean) => {
    setTrackingDisabled(value);
    setExcludeMe(value);
  };

  const visitorList = stats ? (onlyInquiries ? stats.visitors.filter((v) => v.inquiry) : stats.visitors) : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row justify-between gap-4">
        <div className="flex flex-wrap gap-2">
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
          <Button size="sm" variant="flat" startContent={<RefreshCw size={14} />} onClick={load} isLoading={loading}>
            Neu laden
          </Button>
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
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <Kpi icon={<Eye size={18} />} label="Seitenaufrufe" value={stats.pageViews.length} />
            <Kpi icon={<Users size={18} />} label="Wiedererkennbare Besucher" value={stats.visitors.length} hint="haben Cookies zugestimmt" />
            <Kpi icon={<Eye size={18} />} label="Anonyme Aufrufe" value={stats.anonymous.length} hint="ohne Zustimmung" />
            <Kpi icon={<Mail size={18} />} label="Anfragen gesendet" value={stats.inquiries.length} />
          </div>

          {data.truncated && (
            <p className="text-sm text-warning-600">Sehr viele Einträge – es werden nur die neuesten 20.000 angezeigt.</p>
          )}

          {stats.perDay.length > 1 && <DayChart perDay={stats.perDay} />}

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

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <RankList title="Meistgesehene Teile" rows={stats.topParts.map((r) => [r.label, r.n])} />
            <RankList title="Meistgesehene Modelle" rows={stats.topModels.map((r) => [r.label, r.n])} />
            <RankList title="Länder" rows={stats.countries} />
            <RankList title="Städte" rows={stats.cities} />
            <RankList title="Herkunft (woher kamen die Besucher?)" rows={stats.referrers} />
            <RankList title="Geräte" rows={stats.devices} />
          </div>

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
  );
}

function Kpi({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: number; hint?: string }) {
  return (
    <Card className="shadow-md">
      <CardBody className="p-4">
        <div className="flex items-center gap-2 text-gray-500 text-sm">
          {icon}
          {label}
        </div>
        <p className="text-3xl font-bold text-secondary mt-1 tabular-nums">{value.toLocaleString('de-DE')}</p>
        {hint && <p className="text-xs text-gray-400">{hint}</p>}
      </CardBody>
    </Card>
  );
}

function RankList({ title, rows }: { title: string; rows: [string, number][] }) {
  const max = rows[0]?.[1] ?? 1;
  return (
    <Card className="shadow-md">
      <CardBody className="p-5">
        <h3 className="font-bold text-secondary mb-3">{title}</h3>
        {rows.length === 0 && <p className="text-gray-500 text-sm">Noch keine Daten.</p>}
        <ul className="space-y-2">
          {rows.map(([label, n]) => (
            <li key={label} className="text-sm">
              <div className="flex justify-between gap-3">
                <span className="truncate min-w-0">{label}</span>
                <span className="font-semibold tabular-nums">{n}</span>
              </div>
              <div className="h-1.5 bg-gray-100 rounded mt-1">
                <div className="h-1.5 bg-primary rounded" style={{ width: `${(n / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      </CardBody>
    </Card>
  );
}

function DayChart({ perDay }: { perDay: [string, number][] }) {
  const max = Math.max(...perDay.map(([, n]) => n), 1);
  return (
    <Card className="shadow-md">
      <CardBody className="p-5">
        <h3 className="font-bold text-secondary mb-3">Seitenaufrufe pro Tag</h3>
        <div className="flex items-end gap-1 h-32">
          {perDay.map(([d, n]) => (
            <div key={d} className="flex-1 min-w-0 h-full flex flex-col justify-end group relative" title={`${day(d)}: ${n} Aufrufe`}>
              <div className="bg-primary/80 group-hover:bg-primary rounded-t" style={{ height: `${(n / max) * 100}%` }} />
            </div>
          ))}
        </div>
        <div className="flex justify-between text-xs text-gray-500 mt-2">
          <span>{day(perDay[0][0])}</span>
          <span>{day(perDay[perDay.length - 1][0])}</span>
        </div>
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
