'use client';

import Image from 'next/image';
import { useState } from 'react';
import { Hourglass } from 'lucide-react';
import { useTranslations } from 'next-intl';

interface PartImageProps {
  src: string;
  alt: string;
  className?: string;
  sizes?: string;
  priority?: boolean;
}

/** Teilefoto; fehlt es (oder lädt nicht), erscheint ein gestalteter Platzhalter „Foto folgt in Kürze“. */
export default function PartImage({ src, alt, className = '', sizes, priority }: PartImageProps) {
  const t = useTranslations('catalog');
  const [failed, setFailed] = useState(!src);

  return (
    <div className={`relative overflow-hidden bg-well ${className}`}>
      {failed ? (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-3 text-center"
          role="img"
          aria-label={`${t('photoSoon')}: ${alt}`}
        >
          {/* feines Rautenmuster + Rahmen, damit der Platzhalter gewollt aussieht */}
          <div
            aria-hidden
            className="ph-frame absolute inset-2 border border-dashed border-secondary/15 opacity-70 [background-image:repeating-linear-gradient(45deg,rgba(15,23,42,0.035)_0,rgba(15,23,42,0.035)_1px,transparent_1px,transparent_10px)]"
          />
          <div className="ph-badge relative flex h-12 w-12 items-center justify-center rounded-full border border-secondary/15 bg-white text-primary shadow-sm">
            <Hourglass size={22} strokeWidth={1.75} className="animate-[hourglass_3s_ease-in-out_infinite]" />
          </div>
          <span className="relative font-display text-sm font-bold uppercase tracking-[0.18em] text-secondary/70">{t('photoSoon')}</span>
          <span className="relative max-w-[90%] truncate text-xs text-secondary/45">{t('photoSoonSub')}</span>
        </div>
      ) : (
        <Image
          src={src}
          alt={alt}
          fill
          sizes={sizes ?? '(min-width: 1024px) 33vw, (min-width: 768px) 50vw, 100vw'}
          priority={priority}
          className="object-contain p-4 md:p-6"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}
