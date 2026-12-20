'use client';

import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import CategoryCard from '@/components/CategoryCard';
import Breadcrumb from '@/components/Breadcrumb';
import { Category } from '@/lib/types';
import { Button } from '@nextui-org/react';
import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { ArrowUpRight, Search, X } from 'lucide-react';
import PartImage from '@/components/PartImage';
import { buildIndex, search } from '@/lib/catalog-search';

export default function CatalogView({ categories }: { categories: Category[] }) {
  const locale = useLocale();
  const t = useTranslations('catalog');
  const tNav = useTranslations('navigation');
  const tSearch = useTranslations('search');
  const [query, setQuery] = useState('');
  const index = useMemo(() => buildIndex(categories, locale), [categories, locale]);
  const results = useMemo(() => search(index, query, 500), [index, query]);
  const searching = query.trim().length > 0;

  return (
    <>
      <Navigation />
      <main className="min-h-screen bg-white">
        <Breadcrumb
          items={[
            { label: t('title') },
          ]}
        />

        <section className="pt-6 pb-20">
          <div className="container">
            <h1 className="font-display font-bold uppercase text-5xl md:text-6xl tracking-tight mb-6">{t('title')}</h1>

            {categories.length > 0 && (
              <div className="relative max-w-2xl mb-10">
                <Search size={20} className="absolute left-4 top-1/2 -translate-y-1/2 text-secondary/40 pointer-events-none" />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={tSearch('placeholder')}
                  aria-label={tSearch('placeholder')}
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full border border-secondary/20 rounded-sm bg-white pl-12 pr-11 py-4 text-lg text-secondary placeholder:text-secondary/40 outline-none focus:border-secondary transition-colors [&::-webkit-search-cancel-button]:hidden"
                />
                {searching && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-secondary/40 hover:text-secondary"
                    aria-label={tSearch('close')}
                  >
                    <X size={18} />
                  </button>
                )}
                {!searching && <p className="mt-2 text-sm text-secondary/50">{tSearch('hint')}</p>}
              </div>
            )}

            {searching ? (
              results.length === 0 ? (
                <div className="border border-dashed border-secondary/20 px-6 py-10 text-secondary/70">
                  {tSearch('noResults', { query: query.trim() })}
                </div>
              ) : (
                <>
                  <p className="text-sm text-secondary/55 mb-3">
                    {t('searchCount', { count: results.length })}
                  </p>
                  <ul className="border-t border-secondary/15">
                    {results.map((hit) => (
                      <li key={hit.href} className="border-b border-secondary/15">
                        <Link href={hit.href} className="group flex items-center gap-4 py-3 pr-2 hover:bg-gray-50 transition-colors">
                          {hit.kind === 'part' ? (
                            <PartImage src={hit.image ?? ''} alt={hit.title} sizes="64px" className="w-16 h-12 shrink-0 border border-secondary/10 [&_img]:p-1 [&_span]:hidden [&_.ph-frame]:hidden [&_.ph-badge]:h-8 [&_.ph-badge]:w-8 [&_.ph-badge_svg]:h-4 [&_.ph-badge_svg]:w-4" />
                          ) : (
                            <span className="w-16 h-12 shrink-0 flex items-center justify-center font-mono text-[10px] uppercase tracking-[0.15em] text-secondary/40 border border-secondary/10">
                              {tSearch('model')}
                            </span>
                          )}
                          <span className="font-mono text-sm text-primary w-12 shrink-0">{hit.code ?? ''}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block font-semibold text-secondary truncate group-hover:text-primary transition-colors">{hit.title}</span>
                            <span className="block text-sm text-secondary/50 truncate">{hit.context}</span>
                          </span>
                          <ArrowUpRight size={16} className="text-secondary/30 group-hover:text-primary shrink-0" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              )
            ) : categories.length === 0 ? (
              <div className="border border-dashed border-secondary/20 px-6 py-10">
                <p className="text-secondary/70 mb-6 max-w-xl">{t('noCategories')}</p>
                <Button as={Link} href={`/${locale}/contact`} color="primary" radius="sm" className="font-semibold">
                  {tNav('contact')}
                </Button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border-l border-t border-secondary/15">
                {categories.map((category) => (
                  <CategoryCard key={category.id} category={category} />
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}
