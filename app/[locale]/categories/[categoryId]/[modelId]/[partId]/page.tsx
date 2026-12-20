import { notFound } from 'next/navigation';
import { getTranslations } from 'next-intl/server';
import PartView from '@/components/views/PartView';
import { BASE_URL, findCategory, jsonLd } from '@/lib/catalog-server';
import { partModelSpec } from '@/lib/part-models/spec';
import { getHidden3d } from '@/lib/model3d-settings';

export default async function PartPage({
  params,
}: {
  params: Promise<{ locale: string; categoryId: string; modelId: string; partId: string }>;
}) {
  const { locale, categoryId, modelId, partId } = await params;
  const category = await findCategory(locale, categoryId);
  const model = category?.models.find((m) => m.id === modelId);
  const part = model?.parts.find((p) => p.id === partId);
  if (!category || !model || !part) notFound();

  // 3D-Modell aus den deutschen Katalogdaten ableiten (Maße stehen dort am verlässlichsten)
  const dePart =
    locale === 'de' ? part : (await findCategory('de', categoryId))?.models.find((m) => m.id === modelId)?.parts.find((p) => p.id === partId);
  // im Admin unter „3D-Modelle“ ausgeschaltete Teile zeigen kein 3D-Modell
  const model3d = (await getHidden3d()).has(part.id) ? null : partModelSpec(model.id, dePart ?? part);
  const tNav = await getTranslations({ locale, namespace: 'navigation' });
  const modelName = `${model.brand} ${model.designation}`.trim();
  const base = `${BASE_URL}/${locale}`;
  const url = `${base}/categories/${category.id}/${model.id}/${part.id}`;

  // Structured data: tells Google this page is a product and where it sits in the catalog
  const product = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: part.name,
    description: part.description,
    url,
    ...(part.image ? { image: [part.image] } : {}),
    sku: part.code ?? part.id,
    ...(part.code ? { mpn: part.code } : {}),
    brand: { '@type': 'Brand', name: 'Tornado Racing Cams' },
    category: `${category.name} > ${modelName}`,
    isRelatedTo: { '@type': 'Product', name: modelName },
  };
  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { name: tNav('home'), item: base },
      { name: tNav('catalog'), item: `${base}/categories` },
      { name: category.name, item: `${base}/categories/${category.id}` },
      { name: modelName, item: `${base}/categories/${category.id}/${model.id}` },
      { name: part.name, item: url },
    ].map((entry, i) => ({ '@type': 'ListItem', position: i + 1, ...entry })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(product)} />
      <script type="application/ld+json" dangerouslySetInnerHTML={jsonLd(breadcrumbs)} />
      <PartView category={category} model={model} part={part} model3d={model3d} />
    </>
  );
}
