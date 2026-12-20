'use client';

import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, Box, Rotate3d, X } from 'lucide-react';
import type { ModelSpec } from '@/lib/part-models/types';

const Part3DViewer = dynamic(() => import('./Part3DViewer'), { ssr: false });

export interface Part3DModalTexts {
  title: string;
  hint: string;
  loading: string;
  failed: string;
  close: string;
  whole?: string;
}

/** Großes Fenster mit dem drehbaren 3D-Modell (Esc oder Klick daneben schließt). */
export default function Part3DModal({
  spec,
  name,
  texts,
  wholeHref,
  onClose,
}: {
  spec: ModelSpec;
  name: string;
  texts: Part3DModalTexts;
  wholeHref?: string | null;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/70 p-0 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={`${texts.title}: ${name}`}
      onClick={onClose}
    >
      <div
        className="relative flex h-full w-full flex-col bg-white shadow-2xl sm:h-[min(88vh,820px)] sm:max-w-5xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-black/10 px-4 py-3">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-primary">
              <Box size={14} /> {texts.title}
            </p>
            <p className="truncate font-semibold text-secondary">{name}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            autoFocus
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center text-secondary hover:bg-black/5"
            aria-label={texts.close}
          >
            <X size={22} />
          </button>
        </div>
        <div className="relative flex-1 bg-well">
          <Part3DViewer spec={spec} texts={{ loading: texts.loading, failed: texts.failed }} />
          <span className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1.5 text-xs text-secondary/60">
            <Rotate3d size={14} /> {texts.hint}
          </span>
        </div>
        {wholeHref && texts.whole && (
          <div className="border-t border-black/10 px-4 py-3">
            <Link href={wholeHref} className="inline-flex items-center gap-2 text-sm font-semibold text-secondary hover:text-primary">
              {texts.whole} <ArrowRight size={16} />
            </Link>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
