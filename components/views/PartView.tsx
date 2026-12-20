'use client';

import PartImage from '@/components/PartImage';
import Part3DPanel from '@/components/Part3DPanel';
import dynamic from 'next/dynamic';
import { Box, Rotate3d } from 'lucide-react';
import type { ModelSpec } from '@/lib/part-models/types';
import Link from 'next/link';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import Breadcrumb from '@/components/Breadcrumb';
import { Button } from '@nextui-org/react';
import { ArrowRight, Check, ListPlus } from 'lucide-react';
import { partKeyForProduct } from '@/lib/part-finder-3d';
import { useInquiryList } from '@/lib/inquiry-list';
import { Category, Model, Part } from '@/lib/types';
import { useLocale, useTranslations } from 'next-intl';

const Part3DViewer = dynamic(() => import('@/components/Part3DViewer'), { ssr: false });

export default function PartView({
  category,
  model,
  part,
  model3d,
}: {
  category: Category;
  model: Model;
  part: Part;
  model3d?: ModelSpec | null;
}) {
  const locale = useLocale();
  const t = useTranslations('catalog');
  const tMsg = useTranslations('contactMessage');
  const tInq = useTranslations('inquiry');
  const inquiry = useInquiryList();
  const inList = inquiry.has(part.id);
  // Gibt es dieses Teil im 3D-Teilefinder?
  const part3d = partKeyForProduct(category.id, model.id, part.id);




  const contactMessage = `${tMsg('greeting')}\n\n${tMsg('interested')}\n\n${tMsg('partLabel')}: ${part.code ? `${part.code} ` : ''}${part.name}\n${tMsg('modelLabel')}: ${model.brand} ${model.designation}\n${tMsg('categoryLabel')}: ${category.name}\n\n${tMsg('pleaseContact')}\n\n${tMsg('regards')}`;

  const specs = [
    ...(part.code ? [{ label: t('partNumber'), value: part.code, mono: true }] : []),
    { label: t('category'), value: category.name, href: `/${locale}/categories/${category.id}` },
    { label: t('model'), value: `${model.brand} ${model.designation}`, href: `/${locale}/categories/${category.id}/${model.id}` },
    { label: t('price'), value: part.price || t('onRequest') },
  ];

  return (
    <>
      <Navigation />
      <main>
        <Breadcrumb
          items={[
            { label: t('title'), href: `/${locale}/categories` },
            { label: category.name, href: `/${locale}/categories/${category.id}` },
            {
              label: `${model.brand} ${model.designation}`,
              href: `/${locale}/categories/${category.id}/${model.id}`,
            },
            { label: part.code ? `${part.code} ${part.name}` : part.name },
          ]}
        />

        <section className="pt-6 pb-20">
          <div className="container grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-16">
            <div className="lg:col-span-7">
              {!part.image && model3d ? (
                // kein Foto, aber ein 3D-Modell: das Modell direkt im Bildkasten zeigen
                <div className="relative aspect-[4/3] w-full overflow-hidden bg-well" role="img" aria-label={`${t('model3d')}: ${part.name}`}>
                  <Part3DViewer spec={model3d} distance={1.25} texts={{ loading: t('model3dLoading'), failed: t('model3dFailed') }} />
                  <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-primary">
                    <Box size={14} /> {t('model3d')}
                  </span>
                  <span className="pointer-events-none absolute bottom-3 left-3 inline-flex items-center gap-1.5 text-xs text-secondary/60">
                    <Rotate3d size={14} /> {t('model3dHint')}
                  </span>
                </div>
              ) : (
                <PartImage
                  src={part.image}
                  alt={part.name}
                  priority
                  sizes="(min-width: 1024px) 58vw, 100vw"
                  className="aspect-[4/3] w-full"
                />
              )}
              {model3d && <Part3DPanel spec={model3d} name={part.name} finderKey={part3d} />}
            </div>

            <div className="lg:col-span-5 flex flex-col">
              <p className="flex items-center gap-3 text-sm font-semibold mb-3">
                <Link href={`/${locale}/categories/${category.id}/${model.id}`} className="text-primary hover:underline">
                  {model.brand} {model.designation}
                </Link>
                {part.code && (
                  <span className="font-mono text-xs text-secondary border border-secondary/25 px-1.5 py-0.5 tabular-nums">{part.code}</span>
                )}
              </p>
              <h1 className="font-display font-bold uppercase text-5xl md:text-6xl leading-[0.95] tracking-tight mb-5 text-balance">
                {part.name}
              </h1>
              {part.description && (
                <p className="text-lg text-secondary/75 leading-relaxed mb-8 whitespace-pre-line">{part.description}</p>
              )}

              <dl className="border-t border-secondary/15 mb-8">
                {specs.map((spec) => (
                  <div key={spec.label} className="grid grid-cols-[8rem_1fr] gap-4 py-3 border-b border-secondary/15">
                    <dt className="text-sm text-secondary/55">{spec.label}</dt>
                    <dd className={`font-medium ${'mono' in spec ? 'font-mono tabular-nums' : ''}`}>
                      {spec.href ? (
                        <Link href={spec.href} className="hover:text-primary transition-colors">
                          {spec.value}
                        </Link>
                      ) : (
                        spec.value
                      )}
                    </dd>
                  </div>
                ))}
              </dl>

              <div className="flex flex-col sm:flex-row gap-3">
                <Button
                  as={Link}
                  href={`/${locale}/contact?message=${encodeURIComponent(contactMessage)}`}
                  color="primary"
                  size="lg"
                  radius="none"
                  endContent={<ArrowRight size={18} />}
                  className="font-bold uppercase tracking-wide px-7"
                >
                  {t('interestedContact')}
                </Button>
                <Button
                  onPress={() =>
                    inList
                      ? inquiry.remove(part.id)
                      : inquiry.add({
                          id: part.id,
                          code: part.code,
                          name: part.name,
                          model: `${model.brand} ${model.designation}`.trim(),
                          href: `/categories/${category.id}/${model.id}/${part.id}`,
                        })
                  }
                  aria-pressed={inList}
                  color={inList ? 'success' : 'default'}
                  variant={inList ? 'flat' : 'bordered'}
                  size="lg"
                  radius="none"
                  startContent={inList ? <Check size={18} /> : <ListPlus size={18} />}
                  className={`font-semibold px-7 ${inList ? '' : 'border-1 border-secondary/30 text-secondary'}`}
                >
                  {inList ? tInq('added') : tInq('add')}
                </Button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </>
  );
}
