'use client';

import { createContext, useContext, useState } from 'react';
import { Card, CardBody } from '@nextui-org/react';
import { useStatsT } from './stats-i18n';

/**
 * Kleine Diagramm-Bausteine für die Besucherstatistik – ohne Zusatzbibliothek.
 * Farben: geprüfte Kategorie-Palette (feste Reihenfolge), eine Blau-Stufenreihe für Mengen.
 */

export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17', '#6a4ce2', '#ec4647'];
export const OTHER = '#a3a3a3';
/** Blau von hell nach dunkel – für die Heatmap */
const RAMP = ['#e3eefb', '#bcd5f5', '#8ab6ec', '#5594e1', '#2a72cf', '#1755a8', '#0d3d7d'];

/** Zahlen im Format der gewählten Sprache */
function useNf() {
  const t = useStatsT();
  return (n: number) => n.toLocaleString(t.locale);
}

/* ---------------- Tooltip ---------------- */

type Tip = { x: number; y: number; content: React.ReactNode } | null;
const TipContext = createContext<(tip: Tip) => void>(() => {});

export function TooltipProvider({ children }: { children: React.ReactNode }) {
  const [tip, setTip] = useState<Tip>(null);
  return (
    <TipContext.Provider value={setTip}>
      {children}
      {tip && (
        <div
          className="fixed z-[100] pointer-events-none bg-white border border-gray-200 shadow-lg rounded-md px-3 py-2 text-xs text-gray-800 max-w-[260px]"
          style={{
            left: Math.min(tip.x + 14, (typeof window !== 'undefined' ? window.innerWidth : 9999) - 270),
            top: tip.y + 14,
          }}
        >
          {tip.content}
        </div>
      )}
    </TipContext.Provider>
  );
}

/** Liefert Maus-Handler, die beim Darüberfahren den Tooltip zeigen. */
export function useTip() {
  const setTip = useContext(TipContext);
  return (content: React.ReactNode) => ({
    onMouseMove: (e: React.MouseEvent) => setTip({ x: e.clientX, y: e.clientY, content }),
    onMouseLeave: () => setTip(null),
  });
}

/* ---------------- Rahmen ---------------- */

export function ChartCard({
  title,
  subtitle,
  children,
  className = '',
  action,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  className?: string;
  action?: React.ReactNode;
}) {
  return (
    <Card className={`shadow-md min-w-0 ${className}`}>
      <CardBody className="p-5 min-w-0">
        <div className="flex items-start justify-between gap-3 mb-4">
          <div>
            <h3 className="font-bold text-secondary">{title}</h3>
            {subtitle && <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>}
          </div>
          {action}
        </div>
        {children}
      </CardBody>
    </Card>
  );
}

export function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm" style={{ background: i.color }} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

function Empty() {
  const t = useStatsT();
  return <p className="text-gray-500 text-sm">{t.noData}</p>;
}

/** "Schöne" Obergrenze für eine Achse (1, 2, 5, 10, 20 …) */
function niceMax(v: number) {
  if (v <= 4) return Math.max(v, 1);
  const p = Math.pow(10, Math.floor(Math.log10(v)));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/* ---------------- Zeitverlauf (gestapelte Säulen) ---------------- */

export interface TimeBucket {
  key: string;
  label: string; // Achse
  long: string; // Tooltip
  values: number[]; // je Reihe
  extra?: React.ReactNode;
  marker?: boolean;
}

export function StackedTimeBars({
  buckets,
  series,
  markerLabel,
  height = 180,
}: {
  buckets: TimeBucket[];
  series: { label: string; color: string }[];
  markerLabel?: string;
  height?: number;
}) {
  const tip = useTip();
  const t = useStatsT();
  const nf = useNf();
  const totals = buckets.map((b) => b.values.reduce((a, c) => a + c, 0));
  const max = niceMax(Math.max(...totals, 0));
  const ticks = [max, max / 2, 0];
  const labelEvery = Math.ceil(buckets.length / 8);
  const hasMarker = buckets.some((b) => b.marker);

  return (
    <div>
      {series.length > 1 && (
        <div className="mb-3">
          <Legend items={[...series, ...(hasMarker && markerLabel ? [{ label: markerLabel, color: '#191919' }] : [])]} />
        </div>
      )}
      <div className="flex gap-2">
        <div className="flex flex-col justify-between text-[10px] text-gray-400 tabular-nums text-right w-7 shrink-0" style={{ height }}>
          {ticks.map((t) => (
            <span key={t} className="leading-none -translate-y-1/2 first:translate-y-0 last:translate-y-0">
              {nf(Math.round(t))}
            </span>
          ))}
        </div>
        <div className="flex-1 min-w-0">
          <div className="relative" style={{ height }}>
            {ticks.map((t, i) => (
              <div key={t} className="absolute left-0 right-0 border-t border-gray-100" style={{ top: `${(i / (ticks.length - 1)) * 100}%` }} />
            ))}
            <div className="absolute inset-0 flex items-end gap-[2px]">
              {buckets.map((b, bi) => (
                <div
                  key={b.key}
                  className="flex-1 min-w-0 h-full flex flex-col justify-end group cursor-default"
                  {...tip(
                    <div className="space-y-1">
                      <p className="font-semibold">{b.long}</p>
                      {series.map((s, i) => (
                        <p key={s.label} className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-sm" style={{ background: s.color }} />
                          {s.label}: <b className="tabular-nums">{nf(b.values[i])}</b>
                        </p>
                      ))}
                      {series.length > 1 && <p className="text-gray-500">{t.total}: {nf(totals[bi])}</p>}
                      {b.extra}
                    </div>
                  )}
                >
                  <div className="flex flex-col-reverse gap-[2px] group-hover:opacity-80" style={{ height: `${(totals[bi] / max) * 100}%` }}>
                    {b.values.map((v, i, all) =>
                      v > 0 ? (
                        <div
                          key={i}
                          style={{ flexGrow: v, background: series[i].color, minHeight: 2 }}
                          className={all.slice(i + 1).every((x) => x === 0) ? 'rounded-t' : ''}
                        />
                      ) : null
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
          {hasMarker && (
            <div className="flex gap-[2px] h-3 mt-1">
              {buckets.map((b) => (
                <div key={b.key} className="flex-1 min-w-0 flex justify-center">
                  {b.marker && <span className="w-2 h-2 rounded-full bg-[#191919] mt-0.5" />}
                </div>
              ))}
            </div>
          )}
          <div className="flex gap-[2px] mt-1 text-[10px] text-gray-500">
            {buckets.map((b, i) => (
              <div key={b.key} className="flex-1 min-w-0 text-center whitespace-nowrap overflow-visible">
                {i % labelEvery === 0 ? b.label : ''}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Mini-Verlauf für Kennzahlen ---------------- */

export function Sparkline({ values, color = SERIES[0] }: { values: number[]; color?: string }) {
  if (values.length < 2) return null;
  const max = Math.max(...values, 1);
  const w = 100;
  const h = 28;
  const pts = values.map((v, i) => `${(i / (values.length - 1)) * w},${h - 2 - (v / max) * (h - 4)}`);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className="w-full h-7 mt-2" aria-hidden>
      <polygon points={`0,${h} ${pts.join(' ')} ${w},${h}`} fill={color} opacity={0.12} />
      <polyline points={pts.join(' ')} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  );
}

/* ---------------- Rangliste (waagerechte Balken) ---------------- */

export function BarList({
  rows,
  color = SERIES[0],
  unit,
  limit = 10,
  total,
}: {
  rows: [string, number][];
  color?: string;
  unit?: string;
  limit?: number;
  total?: number;
}) {
  const tip = useTip();
  const t = useStatsT();
  const nf = useNf();
  const [expanded, setExpanded] = useState(false);
  if (rows.length === 0) return <Empty />;
  const max = rows[0][1] || 1;
  const sum = total ?? rows.reduce((a, [, n]) => a + n, 0);
  const shown = expanded ? rows : rows.slice(0, limit);
  return (
    <div>
      <ul className="space-y-2">
        {shown.map(([label, n], i) => (
          <li
            key={label}
            className="text-sm cursor-default"
            {...tip(
              <span>
                <b>{label}</b>
                <br />
                {unit ?? t.uViews}: {nf(n)} · {sum ? Math.round((n / sum) * 100) : 0} %
              </span>
            )}
          >
            <div className="flex justify-between gap-3">
              <span className="truncate min-w-0">
                <span className="text-gray-400 tabular-nums mr-1.5">{i + 1}.</span>
                {label}
              </span>
              <span className="font-semibold tabular-nums shrink-0">
                {nf(n)} <span className="text-gray-400 font-normal text-xs">{sum ? Math.round((n / sum) * 100) : 0} %</span>
              </span>
            </div>
            <div className="h-2 bg-gray-100 rounded mt-1">
              <div className="h-2 rounded" style={{ width: `${Math.max((n / max) * 100, 1)}%`, background: color }} />
            </div>
          </li>
        ))}
      </ul>
      {rows.length > limit && (
        <button type="button" className="text-xs text-primary mt-3 hover:underline" onClick={() => setExpanded((e) => !e)}>
          {expanded ? t.showLess : t.showAll(rows.length)}
        </button>
      )}
    </div>
  );
}

/* ---------------- Anteile (segmentierter Balken) ---------------- */

/** rows in fester Reihenfolge; Farbe folgt dem Eintrag. Mehr als `max` Einträge → „Andere“. */
export function ShareBar({
  rows,
  colors,
  max = 6,
  unit,
}: {
  rows: [string, number][];
  colors?: Record<string, string>;
  max?: number;
  unit?: string;
}) {
  const tip = useTip();
  const t = useStatsT();
  const nf = useNf();
  if (rows.length === 0) return <Empty />;
  let items = rows;
  if (rows.length > max) {
    const rest = rows.slice(max - 1).reduce((a, [, n]) => a + n, 0);
    items = [...rows.slice(0, max - 1), [t.other, rest]];
  }
  const sum = items.reduce((a, [, n]) => a + n, 0) || 1;
  const colorOf = (label: string, i: number) => (label === t.other ? OTHER : colors?.[label] ?? SERIES[i % SERIES.length]);
  return (
    <div>
      <div className="flex h-5 gap-[2px] rounded overflow-hidden">
        {items.map(([label, n], i) => (
          <div
            key={label}
            className="h-full hover:opacity-80 cursor-default"
            style={{ flexGrow: n, flexBasis: 0, background: colorOf(label, i), minWidth: 3 }}
            {...tip(
              <span>
                <b>{label}</b>
                <br />
                {unit ?? t.uViews}: {nf(n)} ({Math.round((n / sum) * 100)} %)
              </span>
            )}
          />
        ))}
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
        {items.map(([label, n], i) => (
          <li key={label} className="flex items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ background: colorOf(label, i) }} />
            <span className="truncate min-w-0">{label}</span>
            <span className="ml-auto font-semibold tabular-nums">{Math.round((n / sum) * 100)} %</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ---------------- Heatmap Wochentag × Uhrzeit ---------------- */

export function WeekHourHeatmap({ grid }: { grid: number[][] /* [7][24], Mo zuerst */ }) {
  const tip = useTip();
  const t = useStatsT();
  const nf = useNf();
  const WEEKDAYS = t.weekdays;
  const max = Math.max(...grid.flat(), 0);
  if (max === 0) return <Empty />;
  const colorFor = (v: number) => (v === 0 ? '#f3f4f6' : RAMP[Math.min(RAMP.length - 1, Math.floor((v / max) * (RAMP.length - 1e-9)))]);
  const rowSums = grid.map((r) => r.reduce((a, c) => a + c, 0));
  return (
    <div className="overflow-x-auto">
      <div className="min-w-[520px]">
        <div className="grid gap-[2px]" style={{ gridTemplateColumns: '28px repeat(24, minmax(0, 1fr)) 40px' }}>
          {grid.map((row, d) => (
            <div key={d} className="contents">
              <span className="text-[11px] text-gray-500 self-center">{WEEKDAYS[d]}</span>
              {row.map((v, h) => (
                <div
                  key={h}
                  className="h-6 rounded-[3px] hover:ring-2 hover:ring-secondary cursor-default"
                  style={{ background: colorFor(v) }}
                  {...tip(
                    <span>
                      <b>
                        {WEEKDAYS[d]}, {t.hourRange(h)}
                      </b>
                      <br />
                      {t.uViews}: {nf(v)}
                    </span>
                  )}
                />
              ))}
              <span className="text-[11px] text-gray-500 self-center text-right tabular-nums">{nf(rowSums[d])}</span>
            </div>
          ))}
          <span />
          {Array.from({ length: 24 }, (_, h) => (
            <span key={h} className="text-[10px] text-gray-400 text-center">
              {h % 3 === 0 ? h : ''}
            </span>
          ))}
          <span />
        </div>
        <div className="flex items-center gap-2 mt-3 text-[11px] text-gray-500">
          {t.heatLow}
          <div className="flex gap-[2px]">
            {RAMP.map((c) => (
              <span key={c} className="w-4 h-2.5 rounded-sm" style={{ background: c }} />
            ))}
          </div>
          {t.heatHigh}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Säulen (Verteilung) ---------------- */

export function Columns({
  rows,
  color = SERIES[0],
  unit,
  height = 120,
}: {
  rows: { label: string; value: number; long?: string }[];
  color?: string;
  unit?: string;
  height?: number;
}) {
  const tip = useTip();
  const t = useStatsT();
  const nf = useNf();
  const max = Math.max(...rows.map((r) => r.value), 0);
  if (max === 0) return <Empty />;
  return (
    <div>
      <div className="flex items-end gap-[2px]" style={{ height }}>
        {rows.map((r) => (
          <div
            key={r.label}
            className="flex-1 min-w-0 h-full flex flex-col justify-end group cursor-default"
            {...tip(
              <span>
                <b>{r.long ?? r.label}</b>
                <br />
                {unit ?? t.uViews}: {nf(r.value)}
              </span>
            )}
          >
            {r.value > 0 && (
              <span className="text-[10px] text-gray-500 text-center tabular-nums leading-tight mb-0.5">{nf(r.value)}</span>
            )}
            <div className="rounded-t group-hover:opacity-80" style={{ height: `${(r.value / max) * 82}%`, background: color, minHeight: r.value ? 2 : 0 }} />
          </div>
        ))}
      </div>
      <div className="flex gap-[2px] mt-1 border-t border-gray-200 pt-1">
        {rows.map((r) => (
          <span key={r.label} className="flex-1 min-w-0 text-[10px] text-gray-500 text-center truncate">
            {r.label}
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---------------- Trichter ---------------- */

export function Funnel({ steps, unit }: { steps: { label: string; value: number; hint?: string }[]; unit?: string }) {
  const tip = useTip();
  const t = useStatsT();
  const nf = useNf();
  const first = steps[0]?.value ?? 0;
  if (!first) return <Empty />;
  return (
    <ol className="space-y-2.5">
      {steps.map((s, i) => {
        const pct = (s.value / first) * 100;
        const prev = i > 0 ? steps[i - 1].value : null;
        return (
          <li
            key={s.label}
            className="cursor-default"
            {...tip(
              <span>
                <b>{s.label}</b>
                <br />
                {unit ?? t.uVisitors}: {nf(s.value)} · {t.ofFirst(Math.round(pct), steps[0].label)}
                {prev ? (
                  <>
                    <br />
                    {t.ofPrev(Math.round((s.value / prev) * 100))}
                  </>
                ) : null}
                {s.hint && (
                  <>
                    <br />
                    <span className="text-gray-500">{s.hint}</span>
                  </>
                )}
              </span>
            )}
          >
            <div className="flex justify-between text-sm mb-1">
              <span>{s.label}</span>
              <span className="font-semibold tabular-nums">
                {nf(s.value)} <span className="text-gray-400 font-normal text-xs">{Math.round(pct)} %</span>
              </span>
            </div>
            <div className="h-6 bg-gray-100 rounded">
              <div className="h-6 rounded" style={{ width: `${Math.max(pct, 1)}%`, background: SERIES[0] }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}
