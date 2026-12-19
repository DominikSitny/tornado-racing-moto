'use client';

import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import PartCard from '@/components/PartCard';
import PageHeader from '@/components/PageHeader';
import { Category, Model } from '@/lib/types';
import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { ArrowRight, Box } from 'lucide-react';
import { FINDER_CATEGORY, FINDER_MODEL } from '@/lib/part-finder-3d';

export default function ModelView({ category, model }: { category: Category; model: Model }) {
  const categoryId = category.id;
  const locale = useLocale();
  const t = useTranslations('catalog');




  return (
    <>
      <Navigation />
      <main>
        <PageHeader
          breadcrumb={[
            { label: t('title'), href: `/${locale}/categories` },
            { label: category.name, href: `/${locale}/categories/${category.id}` },
            { label: `${model.brand} ${model.designation}` },
          ]}
          eyebrow={category.name}
          title={`${model.brand} ${model.designation}`.trim()}
          lead={model.description || undefined}
        />

        <section className="py-12 md:py-16 pb-20">
          <div className="container">
            {category.id === FINDER_CATEGORY && model.id === FINDER_MODEL && (
              <Link
                href={`/${locale}/teilefinder`}
                className="group mb-10 flex flex-col md:flex-row md:items-center gap-4 md:gap-8 bg-secondary text-white px-6 py-6 md:px-8 hover:bg-secondary/95 transition-colors"
              >
                <Box size={40} className="text-primary shrink-0" />
                <div className="flex-1">
                  <p className="text-xs font-bold uppercase tracking-widest text-primary">{t('finderEyebrow')}</p>
                  <p className="font-display font-bold uppercase text-2xl md:text-3xl tracking-tight leading-tight">{t('finderTitle')}</p>
                  <p className="text-white/75 mt-1">{t('finderLead')}</p>
                </div>
                <span className="inline-flex items-center gap-2 font-bold uppercase tracking-wide bg-primary px-5 py-3 self-start md:self-auto group-hover:gap-3 transition-all">
                  {t('finderCta')} <ArrowRight size={18} />
                </span>
              </Link>
            )}
            <div className="flex items-baseline justify-between gap-4 mb-6">
              <h2 className="font-display font-bold uppercase text-3xl tracking-tight">{t('availableParts')}</h2>
              <span className="text-sm text-secondary/55">
                {model.parts.length} {model.parts.length === 1 ? t('part') : t('parts')}
              </span>
            </div>

            {model.parts.length === 0 ? (
              <div className="border border-dashed border-secondary/20 px-6 py-10 text-secondary/70">
                {t('noPartsAvailable')}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 border-l border-t border-secondary/15">
                {model.parts.map((part) => (
                  <PartCard key={part.id} part={part} categoryId={categoryId} modelId={model.id} />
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
