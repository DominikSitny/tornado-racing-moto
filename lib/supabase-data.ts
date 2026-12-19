import { createHash, timingSafeEqual } from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { Category, Model, Part, Locale } from './types';
import { byNumberThenName, partCode, splitNumberedName, stripNumber } from './part-number';

// Helper: Get localized text
function getLocalizedText(base: string, en: string | null, pl: string | null, locale: Locale): string {
  if (locale === 'en' && en) return en;
  if (locale === 'pl' && pl) return pl;
  return base || '';
}

// Natürliche Sortierung: „Teil 3.2“ vor „Teil 3.10“, Groß-/Kleinschreibung egal
const collator = new Intl.Collator('de', { numeric: true, sensitivity: 'base' });
const byName = (a: { name: string }, b: { name: string }) => collator.compare(a.name ?? '', b.name ?? '');

type Row = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any

/**
 * Lädt Kategorien, Modelle und Teile und vereinheitlicht die Nummern:
 * - Teilenummer aus der Spalte `number`, sonst aus dem alten Namensformat "3.10 …"
 * - Modellnummer aus der Spalte `number`, sonst aus den Namen seiner Teile
 * - Namen werden immer ohne vorangestellte Nummer geliefert
 * Sortiert wird nach Nummer, Kategorien nach Namen.
 */
async function loadCatalogRows() {
  const [{ data: categories, error: catError }, { data: models, error: modelError }, { data: parts, error: partError }] =
    await Promise.all([
      supabase.from('categories').select('*'),
      supabase.from('models').select('*'),
      supabase.from('parts').select('*'),
    ]);
  if (catError) console.error('Error loading categories:', catError);
  if (modelError) console.error('Error loading models:', modelError);
  if (partError) console.error('Error loading parts:', partError);
  if (!categories) return null;

  const legacyModelNumber = new Map<string, number>();
  const partRows: Row[] = (parts || []).map((part: Row) => {
    const parsed = splitNumberedName(part.name);
    if (parsed.modelNumber != null && !legacyModelNumber.has(part.model_id)) legacyModelNumber.set(part.model_id, parsed.modelNumber);
    return {
      ...part,
      name: parsed.name,
      name_en: part.name_en ? stripNumber(part.name_en) : part.name_en,
      name_pl: part.name_pl ? stripNumber(part.name_pl) : part.name_pl,
      number: part.number ?? parsed.partNumber ?? null,
    };
  });
  const modelRows: Row[] = (models || []).map((model: Row) => ({
    ...model,
    number: model.number ?? legacyModelNumber.get(model.id) ?? null,
    name: `${model.brand ?? ''} ${model.designation ?? ''}`,
  }));

  categories.sort(byName);
  modelRows.sort(byNumberThenName);
  partRows.sort(byNumberThenName);
  const modelNumber = new Map(modelRows.map((m) => [m.id, m.number]));
  return { categories: categories as Row[], models: modelRows, parts: partRows, modelNumber };
}

// Alle Kategorien mit Modellen und Teilen laden (mit Locale)
export async function getAllCategoriesFromDb(locale: Locale = 'de'): Promise<Category[]> {
  const rows = await loadCatalogRows();
  if (!rows) return [];
  return rows.categories.map((cat) => ({
    id: cat.id,
    name: getLocalizedText(cat.name, cat.name_en, cat.name_pl, locale),
    name_en: cat.name_en || '',
    name_pl: cat.name_pl || '',
    description: getLocalizedText(cat.description, cat.description_en, cat.description_pl, locale),
    description_en: cat.description_en || '',
    description_pl: cat.description_pl || '',
    models: rows.models
      .filter((m) => m.category_id === cat.id)
      .map((model) => ({
        id: model.id,
        number: model.number ?? undefined,
        brand: model.brand,
        designation: model.designation,
        description: getLocalizedText(model.description, model.description_en, model.description_pl, locale),
        description_en: model.description_en || '',
        description_pl: model.description_pl || '',
        parts: rows.parts
          .filter((p) => p.model_id === model.id)
          .map((part) => ({
            id: part.id,
            number: part.number ?? undefined,
            code: partCode(model.number, part.number),
            name: getLocalizedText(part.name, part.name_en, part.name_pl, locale),
            name_en: part.name_en || '',
            name_pl: part.name_pl || '',
            description: getLocalizedText(part.description, part.description_en, part.description_pl, locale),
            description_en: part.description_en || '',
            description_pl: part.description_pl || '',
            image: part.image || '',
          })),
      })),
  }));
}

// Alle Kategorien RAW (für Admin - ohne Lokalisierung)
export async function getAllCategoriesRaw(): Promise<Category[]> {
  const rows = await loadCatalogRows();
  if (!rows) return [];
  return rows.categories.map((cat) => ({
    id: cat.id,
    name: cat.name || '',
    name_en: cat.name_en || '',
    name_pl: cat.name_pl || '',
    description: cat.description || '',
    description_en: cat.description_en || '',
    description_pl: cat.description_pl || '',
    models: rows.models
      .filter((m) => m.category_id === cat.id)
      .map((model) => ({
        id: model.id,
        number: model.number ?? undefined,
        brand: model.brand,
        designation: model.designation,
        description: model.description || '',
        description_en: model.description_en || '',
        description_pl: model.description_pl || '',
        parts: rows.parts
          .filter((p) => p.model_id === model.id)
          .map((part) => ({
            id: part.id,
            number: part.number ?? undefined,
            code: partCode(model.number, part.number),
            name: part.name || '',
            name_en: part.name_en || '',
            name_pl: part.name_pl || '',
            description: part.description || '',
            description_en: part.description_en || '',
            description_pl: part.description_pl || '',
            image: part.image || '',
          })),
      })),
  }));
}

// Kategorie nach ID
export async function getCategoryByIdFromDb(id: string, locale: Locale = 'de'): Promise<Category | null> {
  const categories = await getAllCategoriesFromDb(locale);
  return categories.find((c) => c.id === id) || null;
}

// Modell nach ID
export async function getModelByIdFromDb(categoryId: string, modelId: string, locale: Locale = 'de'): Promise<Model | null> {
  const category = await getCategoryByIdFromDb(categoryId, locale);
  return category?.models.find((m) => m.id === modelId) || null;
}

// Teil nach ID
export async function getPartByIdFromDb(categoryId: string, modelId: string, partId: string, locale: Locale = 'de'): Promise<Part | null> {
  const model = await getModelByIdFromDb(categoryId, modelId, locale);
  return model?.parts.find((p) => p.id === partId) || null;
}

// === CRUD Operationen (mit Mehrsprachigkeit) ===

interface CategoryData {
  name: string;
  name_en?: string;
  name_pl?: string;
  description: string;
  description_en?: string;
  description_pl?: string;
}

interface ModelData {
  brand: string;
  designation: string;
  description: string;
  description_en?: string;
  description_pl?: string;
}

interface PartData {
  name: string;
  name_en?: string;
  name_pl?: string;
  description: string;
  description_en?: string;
  description_pl?: string;
  image: string;
}

// ---------------------------------------------------------------------------
// Admin: Schreiben mit Prüfung und verständlichen Fehlermeldungen
// ---------------------------------------------------------------------------

/** Fehler, dessen Meldung direkt im Admin-Bereich angezeigt werden kann. */
export class AdminError extends Error {
  constructor(
    message: string,
    /** Formularfeld, auf das sich der Fehler bezieht (z. B. 'name'). */
    public field?: string,
    public status = 400,
    /** Technische Details für die Fehlersuche. */
    public details?: string
  ) {
    super(message);
    this.name = 'AdminError';
  }
}

let serviceClient: SupabaseClient | null = null;

/**
 * Datenbank-Zugang für Admin-Schreibzugriffe mit dem geheimen Server-Schlüssel
 * (SUPABASE_SERVICE_ROLE_KEY, nur in Vercel hinterlegt, nie im Browser).
 * Der öffentliche Schlüssel darf dadurch in Supabase auf "nur lesen" beschränkt werden.
 */
export function adminDb(): SupabaseClient {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!key || !url) {
    throw new AdminError(
      'Der Server ist nicht vollständig eingerichtet (SUPABASE_SERVICE_ROLE_KEY fehlt in Vercel). Änderungen sind gerade nicht möglich.',
      undefined,
      500
    );
  }
  serviceClient ??= createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return serviceClient;
}

type Entity = 'category' | 'model' | 'part';

const ENTITY_LABEL: Record<Entity, string> = { category: 'Kategorie', model: 'Modell', part: 'Teil' };
/** German grammar per entity: „diese Kategorie … sie“ vs. „dieses Teil … es“. */
const GRAMMAR: Record<Entity, { the: string; this: string; it: string }> = {
  category: { the: 'Die', this: 'Diese', it: 'sie' },
  model: { the: 'Das', this: 'Dieses', it: 'es' },
  part: { the: 'Das', this: 'Dieses', it: 'es' },
};
const CHILD_LABEL: Partial<Record<Entity, string>> = { category: 'Modelle', model: 'Teile' };
const TABLE: Record<Entity, string> = { category: 'categories', model: 'models', part: 'parts' };

/** Macht aus einem Namen eine URL-taugliche ID: „Ölfilter Ø 80“ → „oelfilter-80“. */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .replace(/ä/g, 'ae')
    .replace(/ö/g, 'oe')
    .replace(/ü/g, 'ue')
    .replace(/ß/g, 'ss')
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 80);
}

/** Findet eine freie ID: „nockenwelle“, sonst „nockenwelle-2“, „nockenwelle-3“ … */
async function uniqueId(entity: Entity, base: string): Promise<string> {
  const root = base || ENTITY_LABEL[entity].toLowerCase();
  const { data, error } = await adminDb().from(TABLE[entity]).select('id').like('id', `${root}%`);
  if (error) throw translateDbError(error, entity, 'create');
  const taken = new Set((data ?? []).map((row: { id: string }) => row.id));
  if (!taken.has(root)) return root;
  let i = 2;
  while (taken.has(`${root}-${i}`)) i++;
  return `${root}-${i}`;
}

function required(value: string | undefined, field: string, label: string): string {
  const trimmed = (value ?? '').trim();
  if (!trimmed) throw new AdminError(`Bitte fülle das Feld „${label}“ aus.`, field);
  return trimmed;
}

const same = (a: string, b: string) => a.trim().toLocaleLowerCase('de') === b.trim().toLocaleLowerCase('de');

/** Übersetzt Supabase-/Postgres-Fehler in eine Meldung, mit der man etwas anfangen kann. */
export function translateDbError(
  error: { code?: string; message?: string; details?: string | null },
  entity: Entity,
  action: 'create' | 'update' | 'delete'
): AdminError {
  const label = ENTITY_LABEL[entity];
  const g = GRAMMAR[entity];
  const details = [error.code, error.message, error.details].filter(Boolean).join(' – ');

  switch (error.code) {
    case '23505':
      return new AdminError(`${g.this} ${label} gibt es bereits.`, undefined, 409, details);
    case '23503':
      if (action === 'delete') {
        const children = CHILD_LABEL[entity] ?? 'Einträge';
        return new AdminError(
          `${g.this} ${label} kann nicht gelöscht werden, weil noch ${children} dazugehören. Lösche zuerst die ${children}.`,
          undefined,
          409,
          details
        );
      }
      return new AdminError(
        'Der übergeordnete Eintrag existiert nicht mehr. Bitte klicke auf „Aktualisieren“ und versuche es erneut.',
        undefined,
        409,
        details
      );
    case '23502': {
      const column = error.message?.match(/column "([^"]+)"/)?.[1];
      return new AdminError(`Ein Pflichtfeld fehlt${column ? ` („${column}“)` : ''}.`, column, 400, details);
    }
    case '22001':
      return new AdminError('Ein Text ist zu lang. Bitte kürze Name oder Beschreibung.', undefined, 400, details);
    case '42501':
      return new AdminError(
        'Die Datenbank erlaubt diese Änderung nicht (fehlende Schreibrechte in Supabase).',
        undefined,
        403,
        details
      );
  }

  if (error.message?.includes('fetch failed')) {
    return new AdminError('Die Datenbank ist gerade nicht erreichbar. Bitte versuche es in einem Moment erneut.', undefined, 503, details);
  }

  return new AdminError(`${g.the} ${label} konnte nicht gespeichert werden.`, undefined, 500, details);
}

function notFound(entity: Entity) {
  return new AdminError(
    `${GRAMMAR[entity].this} ${ENTITY_LABEL[entity]} existiert nicht mehr – vielleicht wurde ${GRAMMAR[entity].it} gerade gelöscht. Bitte klicke auf „Aktualisieren“.`,
    undefined,
    404
  );
}

async function assertNoDuplicate(
  entity: Entity,
  scope: { column: string; value: string } | null,
  matches: (row: Record<string, string>) => boolean,
  excludeId: string | undefined,
  message: string,
  field: string,
  columns: string
) {
  let query = adminDb().from(TABLE[entity]).select(`id, ${columns}`);
  if (scope) query = query.eq(scope.column, scope.value);
  const { data, error } = await query;
  if (error) throw translateDbError(error, entity, 'create');
  const rows = (data ?? []) as unknown as Record<string, string>[];
  if (rows.some((row) => row.id !== excludeId && matches(row))) {
    throw new AdminError(message, field, 409);
  }
}

// Kategorie erstellen
export async function createCategory(category: CategoryData) {
  const name = required(category.name, 'name', 'Name (DE)');
  await assertNoDuplicate('category', null, (r) => same(r.name, name), undefined, `Eine Kategorie „${name}“ gibt es schon.`, 'name', 'name');
  const id = await uniqueId('category', slugify(name));
  const { error } = await adminDb().from('categories').insert({ ...category, name, id });
  if (error) throw translateDbError(error, 'category', 'create');
}

// Kategorie aktualisieren
export async function updateCategory(id: string, data: CategoryData) {
  const name = required(data.name, 'name', 'Name (DE)');
  await assertNoDuplicate('category', null, (r) => same(r.name, name), id, `Eine Kategorie „${name}“ gibt es schon.`, 'name', 'name');
  const { data: rows, error } = await adminDb().from('categories').update({ ...data, name }).eq('id', id).select('id');
  if (error) throw translateDbError(error, 'category', 'update');
  if (!rows?.length) throw notFound('category');
}

// Kategorie löschen
export async function deleteCategory(id: string) {
  const { data: rows, error } = await adminDb().from('categories').delete().eq('id', id).select('id');
  if (error) throw translateDbError(error, 'category', 'delete');
  if (!rows?.length) throw notFound('category');
}

// Nummern: Spalte `number` gibt es erst nach der Datenbank-Umstellung – bis dahin wird sie weggelassen
const numberColumn = new Map<string, boolean>();
async function hasNumberColumn(table: 'models' | 'parts') {
  if (!numberColumn.has(table)) {
    const { error } = await adminDb().from(table).select('number').limit(1);
    numberColumn.set(table, !error);
  }
  return numberColumn.get(table)!;
}

/** Nächste freie Nummer (höchste vergebene + 1). Gelöschte Nummern werden nicht wiederverwendet. */
async function nextNumber(table: 'models' | 'parts', scope?: { column: string; value: string }) {
  let query = adminDb().from(table).select('number').not('number', 'is', null).order('number', { ascending: false }).limit(1);
  if (scope) query = query.eq(scope.column, scope.value);
  const { data, error } = await query;
  if (error) throw translateDbError(error, table === 'models' ? 'model' : 'part', 'create');
  return ((data?.[0]?.number as number | undefined) ?? 0) + 1;
}

const cleanNames = <T extends { name_en?: string | null; name_pl?: string | null }>(data: T) => ({
  ...data,
  ...(data.name_en ? { name_en: stripNumber(data.name_en) } : {}),
  ...(data.name_pl ? { name_pl: stripNumber(data.name_pl) } : {}),
});

// Modell erstellen
export async function createModel(model: { category_id: string } & ModelData) {
  const brand = required(model.brand, 'brand', 'Marke');
  const designation = required(model.designation, 'designation', 'Modellbezeichnung');
  if (!model.category_id) throw new AdminError('Es ist keine Kategorie ausgewählt.');
  await assertNoDuplicate(
    'model',
    { column: 'category_id', value: model.category_id },
    (r) => same(r.brand, brand) && same(r.designation, designation),
    undefined,
    `Das Modell „${brand} ${designation}“ gibt es in dieser Kategorie schon.`,
    'designation',
    'brand, designation'
  );
  const id = await uniqueId('model', slugify(`${brand}-${designation}`));
  const number = (await hasNumberColumn('models')) ? { number: await nextNumber('models') } : {};
  const { error } = await adminDb().from('models').insert({ ...model, brand, designation, id, ...number });
  if (error) throw translateDbError(error, 'model', 'create');
}

// Modell aktualisieren
export async function updateModel(id: string, data: ModelData) {
  const brand = required(data.brand, 'brand', 'Marke');
  const designation = required(data.designation, 'designation', 'Modellbezeichnung');
  const { data: current, error: loadError } = await adminDb().from('models').select('category_id').eq('id', id).maybeSingle();
  if (loadError) throw translateDbError(loadError, 'model', 'update');
  if (!current) throw notFound('model');
  await assertNoDuplicate(
    'model',
    { column: 'category_id', value: current.category_id },
    (r) => same(r.brand, brand) && same(r.designation, designation),
    id,
    `Das Modell „${brand} ${designation}“ gibt es in dieser Kategorie schon.`,
    'designation',
    'brand, designation'
  );
  const { error } = await adminDb().from('models').update({ ...data, brand, designation }).eq('id', id);
  if (error) throw translateDbError(error, 'model', 'update');
}

// Modell löschen
export async function deleteModel(id: string) {
  const { data: rows, error } = await adminDb().from('models').delete().eq('id', id).select('id');
  if (error) throw translateDbError(error, 'model', 'delete');
  if (!rows?.length) throw notFound('model');
}

// Teil erstellen
export async function createPart(part: { model_id: string } & PartData) {
  const name = stripNumber(required(part.name, 'name', 'Name (DE)'));
  if (!name) throw new AdminError('Bitte gib einen Namen ein – die Nummer wird automatisch vergeben.', 'name');
  if (!part.model_id) throw new AdminError('Es ist kein Modell ausgewählt.');
  await assertNoDuplicate(
    'part',
    { column: 'model_id', value: part.model_id },
    (r) => same(stripNumber(r.name), name),
    undefined,
    `Ein Teil „${name}“ gibt es bei diesem Modell schon.`,
    'name',
    'name'
  );
  const id = await uniqueId('part', slugify(name));
  const number = (await hasNumberColumn('parts'))
    ? { number: await nextNumber('parts', { column: 'model_id', value: part.model_id }) }
    : {};
  const { error } = await adminDb().from('parts').insert({ ...cleanNames(part), name, id, ...number });
  if (error) throw translateDbError(error, 'part', 'create');
}

// Teil aktualisieren
export async function updatePart(id: string, data: PartData) {
  const name = stripNumber(required(data.name, 'name', 'Name (DE)'));
  if (!name) throw new AdminError('Bitte gib einen Namen ein – die Nummer bleibt erhalten.', 'name');
  const { data: current, error: loadError } = await adminDb().from('parts').select('model_id').eq('id', id).maybeSingle();
  if (loadError) throw translateDbError(loadError, 'part', 'update');
  if (!current) throw notFound('part');
  await assertNoDuplicate(
    'part',
    { column: 'model_id', value: current.model_id },
    (r) => same(stripNumber(r.name), name),
    id,
    `Ein Teil „${name}“ gibt es bei diesem Modell schon.`,
    'name',
    'name'
  );
  // Nummer bleibt unverändert; eine versehentlich eingetippte Nummer im Namen wird entfernt
  const { number: _ignored, ...rest } = data as PartData & { number?: unknown };
  void _ignored;
  const { error } = await adminDb().from('parts').update({ ...cleanNames(rest), name }).eq('id', id);
  if (error) throw translateDbError(error, 'part', 'update');
}

// Teil löschen
export async function deletePart(id: string) {
  const { data: rows, error } = await adminDb().from('parts').delete().eq('id', id).select('id');
  if (error) throw translateDbError(error, 'part', 'delete');
  if (!rows?.length) throw notFound('part');
}

// Bild hochladen
export async function uploadImage(file: File): Promise<string> {
  const timestamp = Date.now();
  const filename = `${timestamp}-${file.name.replace(/[^a-zA-Z0-9.-]/g, '-')}`;

  const { error } = await adminDb().storage
    .from('parts')
    .upload(filename, file, { contentType: file.type, cacheControl: '31536000' });

  if (error) throw new AdminError('Das Bild konnte nicht gespeichert werden.', undefined, 500, error.message);

  const { data } = adminDb().storage.from('parts').getPublicUrl(filename);
  return data.publicUrl;
}

// Admin-Passwort prüfen
// Das Passwort steht nur noch in Vercel (ADMIN_PASSWORD), nicht mehr in der Datenbank.
// Vergleich in konstanter Zeit; jeder Fehlversuch wird gebremst, damit Durchprobieren nicht lohnt.
// Leerzeichen/Zeilenumbrüche am Anfang und Ende werden ignoriert (typischer Fehler beim Einfügen).
const FAILED_LOGIN_DELAY_MS = 1500;
export const MIN_ADMIN_PASSWORD_LENGTH = 10;

export type PasswordCheck = 'ok' | 'wrong' | 'not-configured';

export async function verifyAdminPassword(password: unknown): Promise<PasswordCheck> {
  const expected = process.env.ADMIN_PASSWORD?.trim();
  if (!expected || expected.length < MIN_ADMIN_PASSWORD_LENGTH) return 'not-configured';
  const ok =
    typeof password === 'string' &&
    timingSafeEqual(
      createHash('sha256').update(password.trim()).digest(),
      createHash('sha256').update(expected).digest()
    );
  if (!ok) await new Promise((resolve) => setTimeout(resolve, FAILED_LOGIN_DELAY_MS));
  return ok ? 'ok' : 'wrong';
}

export async function checkAdminPassword(password: unknown): Promise<boolean> {
  return (await verifyAdminPassword(password)) === 'ok';
}
