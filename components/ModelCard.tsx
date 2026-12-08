'use client';

import Link from 'next/link';
import { Model } from '@/lib/types';
import { ArrowRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

interface ModelCardProps {
  model: Model;
  categoryId: string;
}

export default function ModelCard({ model, categoryId }: ModelCardProps) {
  const locale = useLocale();
  const t = useTranslations('catalog');
  const partCount = model.parts.length;

  return (
    <Link
      href={`/${locale}/categories/${categoryId}/${model.id}`}
      className="group relative flex flex-col bg-white border-r border-b border-secondary/15 p-6 md:p-8 min-h-[200px] transition-colors hover:bg-gray-50 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
    >
      <p className="text-sm font-semibold text-primary mb-1">{model.brand}</p>
      <div className="flex items-start justify-between gap-4">
        <h2 className="font-display font-bold uppercase text-4xl tracking-tight leading-[0.9]">{model.designation}</h2>
        <ArrowRight size={22} className="mt-1 shrink-0 text-secondary/30 transition-transform group-hover:translate-x-1 group-hover:text-primary" />
      </div>
      {model.description && (
        <p className="mt-3 text-secondary/70 text-sm leading-relaxed line-clamp-2">{model.description}</p>
      )}
      <p className="mt-auto pt-6 text-sm text-secondary/55">
        <span className="font-mono tabular-nums text-secondary">{partCount}</span> {partCount === 1 ? t('part') : t('parts')}
      </p>
      <span className="absolute left-0 top-0 h-full w-1 bg-primary scale-y-0 origin-top transition-transform group-hover:scale-y-100" />
    </Link>
  );
}
