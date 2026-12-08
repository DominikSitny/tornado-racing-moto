import type { Metadata } from 'next';
import { DEFAULT_OG_IMAGE, findCategory, metaDescription } from '@/lib/catalog-server';
import { SITE_URL } from '@/lib/site';

const BASE_URL = SITE_URL;

type Locale = 'de' | 'en' | 'pl';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; categoryId: string; modelId: string; partId: string }>;
}): Promise<Metadata> {
  const { locale, categoryId, modelId, partId } = await params;

  const category = await findCategory(locale, categoryId);
  const model = category?.models.find((m) => m.id === modelId);
  const part = model?.parts.find((p) => p.id === partId);

  if (!part || !model) {
    return {
      title: 'Teil nicht gefunden',
    };
  }

  const name = part.code ? `${part.code} ${part.name}` : part.name;
  const description = part.description;
  const modelName = `${model.brand} ${model.designation}`.trim();

  const metaTitle = modelName ? `${name} – ${modelName}` : name;
  const fallback: Record<Locale, string> = {
    de: `${name} für ${modelName} – Speedway-Teil von Tornado Racing Moto.`,
    en: `${name} for ${modelName} – speedway part from Tornado Racing Moto.`,
    pl: `${name} do ${modelName} – część żużlowa od Tornado Racing Moto.`,
  };
  const desc = metaDescription(description ? `${modelName}: ${description}` : null, fallback[locale as Locale] ?? fallback.de);

  return {
    title: { absolute: `${metaTitle} | Tornado Racing Moto` },
    description: desc,
    alternates: {
      canonical: `${BASE_URL}/${locale}/categories/${categoryId}/${modelId}/${partId}`,
      languages: {
        de: `${BASE_URL}/de/categories/${categoryId}/${modelId}/${partId}`,
        en: `${BASE_URL}/en/categories/${categoryId}/${modelId}/${partId}`,
        pl: `${BASE_URL}/pl/categories/${categoryId}/${modelId}/${partId}`,
      },
    },
    openGraph: {
      title: metaTitle,
      description: desc,
      // Part photos are tiny thumbnails (< 200 px) – too small for link previews
      images: [DEFAULT_OG_IMAGE],
    },
  };
}

export default function PartLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
