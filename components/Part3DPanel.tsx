'use client';

import dynamic from 'next/dynamic';
import { useCallback, useState } from 'react';
import { Box } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';
import type { ModelSpec } from '@/lib/part-models/types';

const Part3DModal = dynamic(() => import('./Part3DModal'), { ssr: false });

/** Knopf unter dem Foto: öffnet das 3D-Modell des Teils in einem großen Fenster. */
export default function Part3DPanel({ spec, name, finderKey }: { spec: ModelSpec; name: string; finderKey?: string | null }) {
  const t = useTranslations('catalog');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const close = useCallback(() => setOpen(false), []);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="mt-4 inline-flex w-full items-center justify-center gap-2 border-2 border-secondary px-5 py-3 text-sm font-bold uppercase tracking-wide text-secondary transition-colors hover:bg-secondary hover:text-white"
      >
        <Box size={18} /> {t('model3dOpen')}
      </button>
      {open && (
        <Part3DModal
          spec={spec}
          name={name}
          onClose={close}
          wholeHref={finderKey ? `/${locale}/teilefinder?teil=${finderKey}` : null}
          texts={{
            title: t('model3d'),
            hint: t('model3dHint'),
            loading: t('model3dLoading'),
            failed: t('model3dFailed'),
            close: t('model3dClose'),
            whole: t('model3dWhole'),
          }}
        />
      )}
    </>
  );
}
