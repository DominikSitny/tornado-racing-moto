'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { Button, Card, CardBody, Chip, Input, Spinner, Switch } from '@nextui-org/react';
import { AlertTriangle, Box, Eye, EyeOff, ImageOff, Search } from 'lucide-react';
import type { Category } from '@/lib/types';
import { partModelSpec } from '@/lib/part-models/spec';
import type { ModelSpec } from '@/lib/part-models/types';
import type { StatsLang } from './stats-i18n';

const Part3DModal = dynamic(() => import('@/components/Part3DModal'), { ssr: false });

/** Admin → 3D-Modelle: pro Teil entscheiden, ob auf der Produktseite der Knopf „3D-Modell ansehen“ erscheint. */

const UI = {
  de: {
    intro:
      'Hier entscheiden Sie für jedes Teil, ob auf der Produktseite der Knopf „3D-Modell ansehen“ erscheint. Mit „Ansehen“ sehen Sie das Modell vorher an. Änderungen sind nach etwa einer halben Minute auf der Seite sichtbar.',
    search: 'Teil suchen …',
    all: 'Alle',
    on: 'Mit 3D',
    off: 'Ohne 3D',
    shown: 'mit 3D-Modell',
    hidden: 'ohne 3D-Modell',
    preview: 'Ansehen',
    allOn: 'Alle an',
    allOff: 'Alle aus',
    noModel: 'kein Modell',
    noPhoto: 'kein Foto',
    saved: 'Gespeichert',
    saving: 'Speichert …',
    empty: 'Keine Teile gefunden.',
    loadError: 'Die Einstellungen konnten nicht geladen werden.',
    title: '3D-Modell',
    hint: 'Ziehen zum Drehen',
    loading: '3D-Modell wird geladen …',
    failed: '3D-Modell konnte nicht geladen werden.',
    close: 'Schließen',
    parts: 'Teile',
    part: 'Teil',
  },
  pl: {
    intro:
      'Tutaj decydujesz dla każdej części, czy na stronie produktu pojawi się przycisk „Zobacz model 3D”. Przyciskiem „Podgląd” możesz najpierw obejrzeć model. Zmiany są widoczne na stronie po około pół minucie.',
    search: 'Szukaj części …',
    all: 'Wszystkie',
    on: 'Z 3D',
    off: 'Bez 3D',
    shown: 'z modelem 3D',
    hidden: 'bez modelu 3D',
    preview: 'Podgląd',
    allOn: 'Wszystkie wł.',
    allOff: 'Wszystkie wył.',
    noModel: 'brak modelu',
    noPhoto: 'brak zdjęcia',
    saved: 'Zapisano',
    saving: 'Zapisywanie …',
    empty: 'Nie znaleziono części.',
    loadError: 'Nie udało się wczytać ustawień.',
    title: 'Model 3D',
    hint: 'Przeciągnij, aby obrócić',
    loading: 'Ładowanie modelu 3D …',
    failed: 'Nie udało się wczytać modelu 3D.',
    close: 'Zamknij',
    parts: 'części',
    part: 'część',
  },
} as const;

type Row = { id: string; code: string; name: string; image: string; spec: ModelSpec | null };
type Group = { key: string; title: string; rows: Row[] };

export default function Model3DPanel({ categories, password, lang }: { categories: Category[]; password: string; lang: StatsLang }) {
  const u = UI[lang];
  const [hidden, setHidden] = useState<Set<string> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(0);
  const [savedAt, setSavedAt] = useState(0);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'on' | 'off'>('all');
  const [preview, setPreview] = useState<Row | null>(null);
  const closePreview = useCallback(() => setPreview(null), []);

  const call = useCallback(
    async (payload: Record<string, unknown>) => {
      const res = await fetch('/api/model3d', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, ...payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      return new Set<string>(data.hidden ?? []);
    },
    [password]
  );

  useEffect(() => {
    call({ action: 'list' })
      .then(setHidden)
      .catch((e) => setError(`${u.loadError} ${e instanceof Error ? e.message : ''}`));
  }, [call, u.loadError]);

  const groups = useMemo<Group[]>(() => {
    const out: Group[] = [];
    for (const c of categories) {
      for (const m of c.models) {
        const rows = m.parts.map((p) => ({
          id: p.id,
          code: p.code ?? (m.number != null && p.number != null ? `${m.number}.${p.number}` : ''),
          name: lang === 'pl' && p.name_pl ? p.name_pl : p.name,
          image: p.image,
          spec: partModelSpec(m.id, p),
        }));
        if (rows.length) out.push({ key: `${c.id}/${m.id}`, title: `${m.number != null ? `${m.number}. ` : ''}${m.brand} ${m.designation}`.trim(), rows });
      }
    }
    return out;
  }, [categories, lang]);

  const visibleGroups = useMemo(() => {
    const q = query.trim().toLowerCase();
    return groups
      .map((g) => ({
        ...g,
        rows: g.rows.filter((r) => {
          if (q && !`${r.code} ${r.name} ${g.title}`.toLowerCase().includes(q)) return false;
          if (!hidden) return true;
          const on = !!r.spec && !hidden.has(r.id);
          return filter === 'all' || (filter === 'on' ? on : !on);
        }),
      }))
      .filter((g) => g.rows.length);
  }, [groups, query, filter, hidden]);

  const set = async (ids: string[], show: boolean) => {
    if (!hidden || !ids.length) return;
    const before = hidden;
    const next = new Set(hidden);
    ids.forEach((id) => (show ? next.delete(id) : next.add(id)));
    setHidden(next); // sofort anzeigen, bei Fehler zurück
    setBusy((n) => n + 1);
    setError(null);
    try {
      setHidden(await call({ action: 'set', ids, show }));
      setSavedAt(Date.now());
    } catch (e) {
      setHidden(before);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy((n) => n - 1);
    }
  };

  const total = groups.reduce((n, g) => n + g.rows.filter((r) => r.spec).length, 0);
  const onCount = hidden ? groups.reduce((n, g) => n + g.rows.filter((r) => r.spec && !hidden.has(r.id)).length, 0) : 0;

  return (
    <div className="space-y-5">
      <Card shadow="sm">
        <CardBody className="gap-4">
          <p className="text-sm text-default-600">{u.intro}</p>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Input
              size="sm"
              className="sm:max-w-xs"
              placeholder={u.search}
              value={query}
              onValueChange={setQuery}
              startContent={<Search size={16} className="text-default-400" />}
              isClearable
              onClear={() => setQuery('')}
            />
            <div className="flex gap-1" role="tablist">
              {(['all', 'on', 'off'] as const).map((f) => (
                <Button key={f} size="sm" variant={filter === f ? 'solid' : 'flat'} color={filter === f ? 'primary' : 'default'} onClick={() => setFilter(f)}>
                  {u[f]}
                </Button>
              ))}
            </div>
            <div className="flex items-center gap-3 text-sm sm:ml-auto">
              {hidden && (
                <>
                  <Chip size="sm" color="success" variant="flat" startContent={<Eye size={14} />}>
                    {onCount} {u.shown}
                  </Chip>
                  <Chip size="sm" variant="flat" startContent={<EyeOff size={14} />}>
                    {total - onCount} {u.hidden}
                  </Chip>
                </>
              )}
              <span className="w-24 text-right text-xs text-default-500">
                {busy > 0 ? u.saving : savedAt ? u.saved : ''}
              </span>
            </div>
          </div>
          {error && (
            <p className="flex items-center gap-2 text-sm text-danger">
              <AlertTriangle size={16} /> {error}
            </p>
          )}
        </CardBody>
      </Card>

      {!hidden && !error ? (
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      ) : visibleGroups.length === 0 ? (
        <p className="py-10 text-center text-default-500">{u.empty}</p>
      ) : (
        visibleGroups.map((g) => {
          const ids = g.rows.filter((r) => r.spec).map((r) => r.id);
          return (
            <Card key={g.key} shadow="sm">
              <CardBody className="gap-1 p-0">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-default-200 px-4 py-3">
                  <h3 className="font-bold">
                    {g.title} <span className="text-sm font-normal text-default-500">· {g.rows.length} {g.rows.length === 1 ? u.part : u.parts}</span>
                  </h3>
                  <div className="flex gap-2">
                    <Button size="sm" variant="flat" startContent={<Eye size={14} />} isDisabled={!hidden} onClick={() => set(ids, true)}>
                      {u.allOn}
                    </Button>
                    <Button size="sm" variant="flat" startContent={<EyeOff size={14} />} isDisabled={!hidden} onClick={() => set(ids, false)}>
                      {u.allOff}
                    </Button>
                  </div>
                </div>
                <ul className="divide-y divide-default-100">
                  {g.rows.map((r) => {
                    const on = !!r.spec && !!hidden && !hidden.has(r.id);
                    return (
                      <li key={r.id} className="flex items-center gap-3 px-4 py-2">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded bg-default-100">
                          {r.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={r.image} alt="" className="h-full w-full object-cover" loading="lazy" />
                          ) : (
                            <ImageOff size={18} className="text-default-400" aria-label={u.noPhoto} />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">
                            {r.code && <span className="mr-1.5 text-default-500">{r.code}</span>}
                            {r.name}
                          </p>
                          {!r.spec && <p className="text-xs text-default-400">{u.noModel}</p>}
                        </div>
                        {r.spec && (
                          <>
                            <Button size="sm" variant="light" startContent={<Box size={16} />} onClick={() => setPreview(r)}>
                              <span className="hidden sm:inline">{u.preview}</span>
                            </Button>
                            <Switch size="sm" isSelected={on} isDisabled={!hidden} onValueChange={(v) => set([r.id], v)} aria-label={`${u.title}: ${r.name}`} />
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </CardBody>
            </Card>
          );
        })
      )}

      {preview?.spec && (
        <Part3DModal
          spec={preview.spec}
          name={preview.name}
          onClose={closePreview}
          texts={{ title: u.title, hint: u.hint, loading: u.loading, failed: u.failed, close: u.close }}
        />
      )}
    </div>
  );
}
