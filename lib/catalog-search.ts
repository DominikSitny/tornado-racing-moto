import { Category } from '@/lib/types';

/** Gemeinsame Katalogsuche für das Suchfenster (Navigation) und das Suchfeld auf der Katalogseite. */

export interface SearchHit {
  kind: 'part' | 'model';
  href: string;
  code?: string;
  title: string;
  context: string;
  haystack: string;
  image?: string;
  score: number;
}

/** Lowercase and strip accents, so "zawor" finds "Zawór" and "groesse" finds "Größe". */
export const normalize = (value: string) =>
  value
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');

export function buildIndex(categories: Category[], locale: string): SearchHit[] {
  const hits: SearchHit[] = [];
  for (const category of categories) {
    for (const model of category.models) {
      const modelName = `${model.brand} ${model.designation}`.trim();
      const modelHref = `/${locale}/categories/${category.id}/${model.id}`;
      hits.push({
        kind: 'model',
        href: modelHref,
        title: modelName,
        context: category.name,
        haystack: normalize(`${modelName} ${category.name}`),
        score: 0,
      });
      for (const part of model.parts) {
        hits.push({
          kind: 'part',
          href: `${modelHref}/${part.id}`,
          code: part.code,
          image: part.image,
          title: part.name,
          context: `${modelName} · ${category.name}`,
          haystack: normalize(`${part.code ?? ''} ${part.name} ${modelName} ${category.name} ${part.description}`),
          score: 0,
        });
      }
    }
  }
  return hits;
}

export function search(index: SearchHit[], query: string, limit = 20): SearchHit[] {
  const q = normalize(query.trim());
  if (!q) return [];
  const terms = q.split(/\s+/).filter(Boolean);
  const results: SearchHit[] = [];
  for (const hit of index) {
    if (!terms.every((term) => hit.haystack.includes(term))) continue;
    const title = normalize(hit.title);
    let score = 0;
    if (hit.code && (hit.code === q || hit.code === q.replace(',', '.'))) score += 100; // exact number "3.10"
    else if (hit.code && hit.code.startsWith(q)) score += 40;
    if (title.startsWith(q)) score += 30;
    score += terms.filter((term) => title.includes(term)).length * 10;
    if (hit.kind === 'model') score += 5;
    results.push({ ...hit, score });
  }
  return results.sort((a, b) => b.score - a.score).slice(0, limit);
}

