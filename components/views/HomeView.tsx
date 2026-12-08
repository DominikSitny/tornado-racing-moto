'use client';

import { Button } from '@nextui-org/react';
import Link from 'next/link';
import Image from 'next/image';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import CategoryCard from '@/components/CategoryCard';
import ProcessRace from '@/components/ProcessRace';
import { siteImages } from '@/lib/site-images';
import { Category } from '@/lib/types';
import { ArrowRight } from 'lucide-react';
import { useLocale, useTranslations } from 'next-intl';

export default function HomeView({ categories }: { categories: Category[] }) {
  const locale = useLocale();
  const t = useTranslations('home');
  const tCatalog = useTranslations('catalog');

  const facts = [
    { label: t('factShipping'), value: t('factShippingValue') },
    { label: t('factLanguages'), value: t('factLanguagesValue') },
    { label: t('factPrices'), value: t('factPricesValue') },
  ];

  const steps = [
    { title: t('step1Title'), desc: t('step1Desc') },
    { title: t('step2Title'), desc: t('step2Desc') },
    { title: t('step3Title'), desc: t('step3Desc') },
  ];

  return (
    <>
      <Navigation />
      <main>
        {/* Hero – Rennsport: Foto oben, Text darunter, damit kein Fahrer verdeckt wird */}
        <section className="bg-ink text-white">
          {siteImages.hero && (
            <div className="relative w-full h-[clamp(260px,48vw,700px)] overflow-hidden">
              <Image
                src={siteImages.hero}
                alt={t('heroAlt')}
                fill
                priority
                sizes="100vw"
                className="object-cover"
                style={{ objectPosition: '50% 68%' }}
              />
              <div className="absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-ink via-ink/60 to-transparent" />
            </div>
          )}

          <div className={`container ${siteImages.hero ? '-mt-12 md:-mt-16' : 'pt-16 md:pt-24'} relative pb-14 md:pb-20`}>
            <h1 className="font-display font-extrabold italic uppercase text-[3.1rem] leading-[0.86] sm:text-7xl lg:text-[6.5rem] tracking-tight max-w-5xl text-balance">
              {t('title')}
            </h1>
            <div className="mt-8 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-8">
              <p className="text-lg md:text-xl text-white/70 max-w-xl leading-relaxed">{t('subtitle')}</p>
              <div className="flex flex-col sm:flex-row gap-3 shrink-0">
                <Button
                  as={Link}
                  href={`/${locale}/categories`}
                  color="primary"
                  size="lg"
                  radius="none"
                  endContent={<ArrowRight size={18} />}
                  className="font-bold uppercase tracking-wide px-8"
                >
                  {t('toCatalog')}
                </Button>
                <Button
                  as={Link}
                  href={`/${locale}/contact`}
                  variant="bordered"
                  size="lg"
                  radius="none"
                  className="font-bold uppercase tracking-wide px-8 border-1 border-white/30 text-white hover:bg-white hover:text-ink"
                >
                  {t('contactUs')}
                </Button>
              </div>
            </div>
          </div>

          <dl className="border-t border-white/10">
            <div className="container grid sm:grid-cols-3">
              {facts.map((fact, i) => (
                <div key={fact.label} className={`py-5 sm:px-6 first:sm:pl-0 ${i > 0 ? 'border-t sm:border-t-0 sm:border-l border-white/10' : ''}`}>
                  <dt className="text-sm text-white/45">{fact.label}</dt>
                  <dd className="font-semibold">{fact.value}</dd>
                </div>
              ))}
            </div>
          </dl>
        </section>

        {/* Kategorien – noch im dunklen Rennsport-Teil */}
        <section className="bg-ink text-white pt-16 md:pt-20 pb-20 md:pb-28">
          <div className="container">
            <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3 mb-8">
              <div>
                <h2 className="font-display font-bold uppercase text-4xl md:text-5xl tracking-tight">{t('ourCatalog')}</h2>
                <p className="text-white/60 mt-2">{t('catalogDesc')}</p>
              </div>
              {categories.length > 0 && (
                <Link
                  href={`/${locale}/categories`}
                  className="group inline-flex items-center gap-2 font-semibold text-white/80 hover:text-white transition-colors"
                >
                  {t('viewAll')}
                  <ArrowRight size={18} className="text-primary transition-transform group-hover:translate-x-1" />
                </Link>
              )}
            </div>

            {categories.length === 0 ? (
              <div className="border border-dashed border-white/20 px-6 py-10 text-white/70">{tCatalog('noCategories')}</div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 border-l border-t border-white/10">
                {categories.map((category) => (
                  <CategoryCard key={category.id} category={category} dark />
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Ablauf – Speedway-Runde */}
        <section id="ablauf" className="bg-gray-50 py-20 md:py-28 scroll-mt-20">
          <ProcessRace
            steps={steps}
            finishLabel={t('finish')}
            trackLabel={t('trackAria')}
            header={<h2 className="font-display font-bold uppercase text-4xl md:text-5xl tracking-tight">{t('processTitle')}</h2>}
            cta={
              <Button
                as={Link}
                href={`/${locale}/contact`}
                color="primary"
                size="lg"
                radius="none"
                endContent={<ArrowRight size={18} />}
                className="font-bold uppercase tracking-wide px-8"
              >
                {t('processCta')}
              </Button>
            }
          />
        </section>
      </main>

      <Footer />
    </>
  );
}
