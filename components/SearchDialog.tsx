'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Search, X, CornerDownLeft } from 'lucide-react';
import { Category } from '@/lib/types';

interface Hit {
  kind: 'part' | 'model';
  href: string;
  code?: string;
  title: string;
  context: string;
  haystack: string;
  score: number;
}

/** Lowercase and strip accents, so "zawor" finds "Zawór" and "groesse" finds "Größe". */
const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

function buildIndex(categories: Category[], locale: string): Hit[] {
  const hits: Hit[] = [];
  for (const category of categories) {
    for (const model of category.models) {
      const modelName = `${model.brand} ${model.designation}`.trim();
      const modelHref = `/${locale}/categories/${category.id}/${model.id}`;
      hits.push({
        kind: 'model',
        href: modelHref,
        title: modelName,
        context: category.name,
        haystack: normalize(`${modelName} ${category.name}`),
        score: 0,
      });
      for (const part of model.parts) {
        hits.push({
          kind: 'part',
          href: `${modelHref}/${part.id}`,
          code: part.code,
          title: part.name,
          context: `${modelName} · ${category.name}`,
          haystack: normalize(`${part.code ?? ''} ${part.name} ${modelName} ${category.name} ${part.description}`),
          score: 0,
        });
      }
    }
  }
  return hits;
}

function search(index: Hit[], query: string): Hit[] {
  const q = normalize(query.trim());
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  const results: Hit[] = [];
  for (const hit of index) {
    if (!terms.every((term) => hit.haystack.includes(term))) continue;
    const title = normalize(hit.title);
    let score = 0;
    if (hit.code && (hit.code === q || hit.code === q.replace(',', '.'))) score += 100; // exact number "3.10"
    else if (hit.code && hit.code.startsWith(q)) score += 40;
    if (title.startsWith(q)) score += 30;
    score += terms.filter((term) => title.includes(term)).length * 10;
    if (hit.kind === 'model') score += 5;
    results.push({ ...hit, score });
  }
  return results.sort((a, b) => b.score - a.score).slice(0, 20);
}

export default function SearchDialog({ variant = 'desktop' }: { variant?: 'desktop' | 'mobile' }) {
  const t = useTranslations('search');
  const locale = useLocale();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [index, setIndex] = useState<Hit[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const loadedLocale = useRef<string | null>(null);

  // Load the catalog once per language, the first time the dialog is opened
  const openDialog = useCallback(() => {
    setOpen(true);
    if (loadedLocale.current === locale) return;
    loadedLocale.current = locale;
    setIndex(null);
    setLoadError(false);
    fetch(`/api/catalog?locale=${locale}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((data) => setIndex(buildIndex(data.categories ?? [], locale)))
      .catch(() => {
        loadedLocale.current = null;
        setLoadError(true);
      });
  }, [locale]);

  // Cmd+K / Ctrl+K opens, Escape closes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openDialog();
      } else if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openDialog]);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 0);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [open]);

  const results = useMemo(() => (index ? search(index, query) : []), [index, query]);

  const go = useCallback(
    (hit: Hit) => {
      setOpen(false);
      setQuery('');
      router.push(hit.href);
    },
    [router]
  );

  const onInputKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, Math.max(results.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && results[active]) {
      e.preventDefault();
      go(results[active]);
    }
  };

  return (
    <>
      {variant === 'desktop' ? (
        <button
          type="button"
          onClick={openDialog}
          className="inline-flex items-center gap-2 rounded-sm border border-secondary/15 px-3 py-1.5 text-sm text-secondary/60 hover:border-secondary/40 hover:text-secondary transition-colors"
          aria-label={t('open')}
        >
          <Search size={16} />
          <span className="hidden lg:inline">{t('button')}</span>
          <kbd className="hidden lg:inline font-mono text-[10px] text-secondary/40 border border-secondary/15 rounded px-1">⌘K</kbd>
        </button>
      ) : (
        <button type="button" onClick={openDialog} className="p-2 text-secondary" aria-label={t('open')}>
          <Search size={20} />
        </button>
      )}

      {open && (
        <div className="fixed inset-0 z-[100] flex items-start justify-center bg-secondary/60 backdrop-blur-sm p-3 sm:p-6 sm:pt-24" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t('open')}
            className="w-full max-w-2xl bg-white rounded-md shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 border-b border-secondary/10 px-4">
              <Search size={18} className="text-secondary/40 shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setActive(0);
                }}
                onKeyDown={onInputKey}
                placeholder={t('placeholder')}
                className="flex-1 py-4 text-base text-secondary placeholder:text-secondary/40 outline-none bg-transparent"
                aria-label={t('placeholder')}
                autoComplete="off"
                spellCheck={false}
              />
              <button type="button" onClick={() => setOpen(false)} className="p-1 text-secondary/40 hover:text-secondary" aria-label={t('close')}>
                <X size={18} />
              </button>
            </div>

            <div className="max-h-[60vh] overflow-y-auto">
              {loadError && <p className="px-4 py-6 text-sm text-danger">{t('loadError')}</p>}
              {!loadError && !index && <p className="px-4 py-6 text-sm text-secondary/50">{t('loading')}</p>}
              {index && !query.trim() && <p className="px-4 py-6 text-sm text-secondary/50">{t('hint')}</p>}
              {index && query.trim() && results.length === 0 && (
                <p className="px-4 py-6 text-sm text-secondary/60">{t('noResults', { query: query.trim() })}</p>
              )}
              {results.length > 0 && (
                <ul role="listbox">
                  {results.map((hit, i) => (
                    <li key={hit.href} role="option" aria-selected={i === active}>
                      <button
                        type="button"
                        onMouseEnter={() => setActive(i)}
                        onClick={() => go(hit)}
                        className={`w-full text-left flex items-center gap-3 px-4 py-3 border-b border-secondary/5 ${i === active ? 'bg-gray-50' : ''}`}
                      >
                        <span className={`font-mono text-xs w-12 shrink-0 ${hit.kind === 'part' ? 'text-primary' : 'text-secondary/40'}`}>
                          {hit.kind === 'part' ? hit.code ?? '' : t('model')}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold text-secondary truncate">{hit.title}</span>
                          <span className="block text-xs text-secondary/50 truncate">{hit.context}</span>
                        </span>
                        {i === active && <CornerDownLeft size={14} className="text-secondary/30 shrink-0" />}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
