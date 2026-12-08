/**
 * Teilenummern: jedes Modell hat eine feste Nummer (z. B. 3), jedes Teil darin eine
 * fortlaufende (z. B. 10) – zusammen "3.10". Nummern werden beim Anlegen automatisch
 * vergeben und nie neu verteilt, damit sich Kunden dauerhaft darauf beziehen können.
 *
 * Früher stand die Nummer im Namen ("3.10 Ventilfedern HQS1"). Solange die Datenbank
 * noch keine eigenen Nummernspalten hat, wird sie hier aus dem Namen gelesen.
 */

const NUMBER_PREFIX = /^\s*(\d+)\s*\.\s*(\d+)\s+/;

export interface NumberedName {
  modelNumber?: number;
  partNumber?: number;
  name: string;
}

/** "3.10 Ventilfedern HQS1" → { modelNumber: 3, partNumber: 10, name: "Ventilfedern HQS1" } */
export function splitNumberedName(value: string | null | undefined): NumberedName {
  const text = value ?? '';
  const match = text.match(NUMBER_PREFIX);
  if (!match) return { name: text.trim() };
  return { modelNumber: Number(match[1]), partNumber: Number(match[2]), name: text.slice(match[0].length).trim() };
}

/** Removes a leading "3.10 " from a name (also used when saving in the admin). */
export function stripNumber(value: string | null | undefined): string {
  return splitNumberedName(value).name;
}

/** "3.10" – or undefined if one of the numbers is missing. */
export function partCode(modelNumber?: number | null, partNumber?: number | null): string | undefined {
  return modelNumber != null && partNumber != null ? `${modelNumber}.${partNumber}` : undefined;
}

const collator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });

/** Sort by number (missing numbers last), then by name. */
export function byNumberThenName<T extends { number?: number | null; name?: string }>(a: T, b: T) {
  const an = a.number ?? Number.MAX_SAFE_INTEGER;
  const bn = b.number ?? Number.MAX_SAFE_INTEGER;
  return an - bn || collator.compare(a.name ?? '', b.name ?? '');
}
