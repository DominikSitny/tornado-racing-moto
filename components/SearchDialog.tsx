'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useLocale, useTranslations } from 'next-intl';
import { Search, X, CornerDownLeft } from 'lucide-react';
import { buildIndex, search, type SearchHit as Hit } from '@/lib/catalog-search';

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
