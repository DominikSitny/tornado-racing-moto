'use client';

import Link from 'next/link';
import { Category } from '@/lib/types';
import { ArrowRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

interface CategoryCardProps {
  category: Category;
  /** Dunkle Variante für die Startseite. */
  dark?: boolean;
}

/** Kategorie mit den echten Modellnamen statt Platzhaltertext. */
export default function CategoryCard({ category, dark }: CategoryCardProps) {
  const locale = useLocale();
  const t = useTranslations('catalog');
  const models = category.models.map((m) => `${m.brand} ${m.designation}`.trim());
  const shown = models.slice(0, 6);

  return (
    <Link
      href={`/${locale}/categories/${category.id}`}
      className={`group relative flex flex-col p-6 md:p-8 min-h-[260px] border-r border-b transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${
        dark
          ? 'bg-ink text-white border-white/10 hover:bg-white/[0.04]'
          : 'bg-white border-secondary/15 hover:bg-gray-50'
      }`}
    >
      <div className="flex items-start justify-between gap-4">
        <h2 className="font-display font-extrabold italic uppercase text-5xl md:text-6xl tracking-tight leading-[0.85]">
          {category.name}
        </h2>
        <ArrowRight
          size={26}
          className={`mt-1 shrink-0 transition-transform group-hover:translate-x-1 ${dark ? 'text-white/40 group-hover:text-primary' : 'text-secondary/30 group-hover:text-primary'}`}
        />
      </div>

      {category.description && (
        <p className={`mt-4 text-sm leading-relaxed line-clamp-3 max-w-sm ${dark ? 'text-white/60' : 'text-secondary/70'}`}>
          {category.description}
        </p>
      )}

      {shown.length > 0 && (
        <ul className={`mt-auto pt-8 flex flex-wrap gap-x-3 gap-y-1 text-sm font-medium ${dark ? 'text-white/80' : 'text-secondary/80'}`}>
          {shown.map((name) => (
            <li key={name} className="after:content-['·'] after:ml-3 after:text-primary last:after:content-none">
              {name}
            </li>
          ))}
          {models.length > shown.length && (
            <li className={dark ? 'text-white/45' : 'text-secondary/45'}>
              +{models.length - shown.length} {t('models')}
            </li>
          )}
        </ul>
      )}
      <span className="absolute left-0 top-0 h-full w-1 bg-primary scale-y-0 origin-top transition-transform group-hover:scale-y-100" />
    </Link>
  );
}
