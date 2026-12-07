import type { Metadata } from 'next';
import { supabase } from '@/lib/supabase';
import { DEFAULT_OG_IMAGE, metaDescription } from '@/lib/catalog-server';
import { SITE_URL } from '@/lib/site';

const BASE_URL = SITE_URL;

type Locale = 'de' | 'en' | 'pl';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; categoryId: string; modelId: string }>;
}): Promise<Metadata> {
  const { locale, categoryId, modelId } = await params;

  // Fetch model data
  const { data: model } = await supabase
    .from('models')
    .select('brand, designation, description, description_en, description_pl')
    .eq('id', modelId)
    .single();

  if (!model) {
    return {
      title: 'Modell nicht gefunden',
    };
  }

  const getDescription = (loc: Locale) => {
    if (loc === 'en' && model.description_en) return model.description_en;
    if (loc === 'pl' && model.description_pl) return model.description_pl;
    return model.description;
  };

  const title = `${model.brand} ${model.designation}`;
  const description = getDescription(locale as Locale);

  const metaDescriptions: Record<Locale, string> = {
    de: `Tornado-Teile für ${title}: Nockenwellen, Ventile, Ventilfedern, Kolben, Pleuel und Zündungen. Preise auf Anfrage.`,
    en: `Tornado parts for ${title}: camshafts, valves, valve springs, pistons, con rods and ignitions. Prices on request.`,
    pl: `Części Tornado do ${title}: krzywki, zawory, sprężyny zaworowe, tłoki, korbowody i zapłony. Ceny na zapytanie.`,
  };
  const desc = metaDescription(metaDescriptions[locale as Locale] ?? metaDescriptions.de, description || '');

  return {
    title: { absolute: `${title} | Tornado Racing Moto` },
    description: desc,
    alternates: {
      canonical: `${BASE_URL}/${locale}/categories/${categoryId}/${modelId}`,
      languages: {
        de: `${BASE_URL}/de/categories/${categoryId}/${modelId}`,
        en: `${BASE_URL}/en/categories/${categoryId}/${modelId}`,
        pl: `${BASE_URL}/pl/categories/${categoryId}/${modelId}`,
      },
    },
    openGraph: {
      images: [DEFAULT_OG_IMAGE],
      title: title,
      description: desc,
    },
  };
}

export default function ModelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
