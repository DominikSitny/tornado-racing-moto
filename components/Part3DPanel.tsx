'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, Box, Rotate3d } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { ModelSpec } from '@/lib/part-models/types';

const Part3DViewer = dynamic(() => import('./Part3DViewer'), { ssr: false });

/** 3D-Ansicht eines Teils unter dem Foto; lädt erst, wenn sie ins Bild kommt. */
export default function Part3DPanel({ spec, finderKey }: { spec: ModelSpec; finderKey?: string | null }) {
  const t = useTranslations('catalog');
  const locale = useLocale();
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setVisible(true), { rootMargin: '200px' });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div className="mt-4">
      <div ref={ref} className="relative aspect-[4/3] w-full overflow-hidden bg-well">
        {visible && <Part3DViewer spec={spec} texts={{ loading: t('model3dLoading'), failed: t('model3dFailed') }} />}
        <span className="absolute top-3 left-3 inline-flex items-center gap-1.5 bg-white/85 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-secondary pointer-events-none">
          <Box size={14} className="text-primary" /> {t('model3d')}
        </span>
        <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 text-xs text-secondary/60 pointer-events-none">
          <Rotate3d size={14} /> {t('model3dHint')}
        </span>
      </div>
      {finderKey && (
      <Link
        href={`/${locale}/teilefinder?teil=${finderKey}`}
        className="mt-3 inline-flex items-center gap-2 text-sm font-semibold text-secondary hover:text-primary transition-colors"
      >
        {t('model3dWhole')} <ArrowRight size={16} />
      </Link>
      )}
    </div>
  );
}
