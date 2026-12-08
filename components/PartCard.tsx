'use client';

import Link from 'next/link';
import { Part } from '@/lib/types';
import { useLocale } from 'next-intl';
import PartImage from '@/components/PartImage';

interface PartCardProps {
  part: Part;
  categoryId: string;
  modelId: string;
}

/** Katalog-Karte im Stil eines Datenblatts: Foto, Teilenummer, Name, Kurzbeschreibung. */
export default function PartCard({ part, categoryId, modelId }: PartCardProps) {
  const locale = useLocale();

  return (
    <Link
      href={`/${locale}/categories/${categoryId}/${modelId}/${part.id}`}
      className="group flex flex-col bg-white border-r border-b border-secondary/15 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
    >
      <PartImage
        src={part.image}
        alt={part.name}
        className="aspect-[4/3] w-full [&_img]:transition-transform [&_img]:duration-500 group-hover:[&_img]:scale-[1.04]"
      />
      <div className="flex flex-col flex-1 px-5 pt-4 pb-5 border-t-2 border-transparent group-hover:border-primary transition-colors">
        <div className="flex items-start justify-between gap-3 mb-2">
          <h3 className="font-display font-bold uppercase text-[1.6rem] tracking-tight leading-[0.95] group-hover:text-primary transition-colors">
            {part.name}
          </h3>
          {part.code && (
            <span className="shrink-0 mt-0.5 font-mono text-xs text-secondary border border-secondary/25 px-1.5 py-0.5 tabular-nums">
              {part.code}
            </span>
          )}
        </div>
        {part.description && (
          <p className="text-sm text-secondary/65 leading-relaxed line-clamp-2 whitespace-pre-line">{part.description}</p>
        )}
        {part.price && <p className="mt-auto pt-3 font-semibold text-secondary">{part.price}</p>}
      </div>
    </Link>
  );
}
