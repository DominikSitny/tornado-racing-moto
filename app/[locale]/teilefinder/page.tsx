import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Navigation from '@/components/Navigation';
import Footer from '@/components/Footer';
import PartFinder3D from '@/components/PartFinder3DLoader';
import { BASE_URL, DEFAULT_OG_IMAGE, findCategory, toLocale } from '@/lib/catalog-server';
import { FINDER_CATEGORY, FINDER_MODEL, PART_LABELS, PRODUCTS_BY_PART, type FinderProduct } from '@/lib/part-finder-3d';

const META = {
  de: {
    title: '3D-Teilefinder GM 500',
    description: 'Speedway-Motorrad mit GM-500-Motor in 3D: Motor öffnen, Teile auseinanderziehen und passende Tornado-Produkte finden – Nockenwellen, Ventile, Federn, Kolben und mehr.',
  },
  en: {
    title: '3D part finder GM 500',
    description: 'Speedway bike with GM 500 engine in 3D: open the engine, explode the parts and find matching Tornado products – camshafts, valves, springs, pistons and more.',
  },
  pl: {
    title: 'Wyszukiwarka części 3D GM 500',
    description: 'Motocykl żużlowy z silnikiem GM 500 w 3D: otwórz silnik, rozsuń części i znajdź pasujące produkty Tornado – wałki rozrządu, zawory, sprężyny, tłoki i więcej.',
  },
};

export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const locale = toLocale((await params).locale);
  const m = META[locale];
  const url = `${BASE_URL}/${locale}/teilefinder`;
  return {
    title: m.title,
    description: m.description,
    alternates: {
      canonical: url,
      languages: { de: `${BASE_URL}/de/teilefinder`, en: `${BASE_URL}/en/teilefinder`, pl: `${BASE_URL}/pl/teilefinder` },
    },
    openGraph: { title: m.title, description: m.description, url, images: [DEFAULT_OG_IMAGE] },
  };
}

export default async function PartFinderPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ teil?: string }>;
}) {
  const locale = toLocale((await params).locale);
  const { teil } = await searchParams;
  const category = await findCategory(locale, FINDER_CATEGORY);
  const model = category?.models.find((m) => m.id === FINDER_MODEL);
  if (!category || !model) notFound();

  // 3D-Teil → Produkte aus dem Katalog (Name in der Sprache der Seite; gelöschte Teile fallen weg)
  const products: Record<string, FinderProduct[]> = {};
  for (const [key, ids] of Object.entries(PRODUCTS_BY_PART)) {
    products[key] = ids
      .map((id) => model.parts.find((p) => p.id === id))
      .filter((p): p is NonNullable<typeof p> => !!p)
      .map((p) => ({ id: p.id, code: p.code, name: p.name, href: `/${locale}/categories/${category.id}/${model.id}/${p.id}` }));
  }
  const initialPart = teil && teil in PART_LABELS ? teil : null;

  return (
    <>
      <Navigation />
      <main>
        <h1 className="sr-only">{META[locale].title}</h1>
        <PartFinder3D locale={locale} products={products} initialPart={initialPart} />
      </main>
      <Footer />
    </>
  );
}
