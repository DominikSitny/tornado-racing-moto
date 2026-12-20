import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { adminDb } from '@/lib/supabase-data';

/**
 * Anzeige-Einstellungen pro Teil (im Admin unter „Fotos & 3D“):
 * - hidden: Teile, deren 3D-Modell NICHT gezeigt wird
 * - hiddenPhotos: Teile, deren Foto NICHT gezeigt wird (stattdessen „Foto folgt in Kürze“)
 * Gespeichert als kleine JSON-Datei in einem eigenen, privaten Supabase-Speicher („site-settings“),
 * damit die Datenbank nicht umgebaut werden muss. Ohne Server-Schlüssel (lokal) eine Datei im Temp-Ordner.
 */
const BUCKET = 'site-settings';
const FILE = 'model3d.json';
const LOCAL = path.join(os.tmpdir(), 'tornado-model3d-settings.json');
const TTL = 20_000;

export type DisplayKind = '3d' | 'photo';
export interface DisplaySettings {
  hidden3d: Set<string>;
  hiddenPhotos: Set<string>;
}

let cache: { at: number; value: DisplaySettings } | null = null;
const localMode = () => !process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NODE_ENV !== 'production';
const ids = (v: unknown) => new Set<string>(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
const empty = (): DisplaySettings => ({ hidden3d: new Set(), hiddenPhotos: new Set() });

async function readText(): Promise<string | null> {
  if (localMode()) return fs.readFile(LOCAL, 'utf8').catch(() => null);
  const { data, error } = await adminDb().storage.from(BUCKET).download(FILE);
  if (error || !data) return null; // Datei gibt es noch nicht → alles sichtbar
  return data.text();
}

async function read(): Promise<DisplaySettings> {
  const text = await readText();
  if (!text) return empty();
  try {
    const parsed = JSON.parse(text);
    return { hidden3d: ids(parsed.hidden), hiddenPhotos: ids(parsed.hiddenPhotos) };
  } catch {
    return empty();
  }
}

/** Aktuelle Einstellungen (kurz zwischengespeichert). */
export async function getDisplaySettings(): Promise<DisplaySettings> {
  if (cache && Date.now() - cache.at < TTL) return cache.value;
  try {
    cache = { at: Date.now(), value: await read() };
  } catch (e) {
    console.error('Anzeige-Einstellungen konnten nicht gelesen werden', e instanceof Error ? e.message : e);
    cache = { at: Date.now(), value: cache?.value ?? empty() };
  }
  return cache.value;
}

/** IDs der Teile, deren 3D-Modell ausgeblendet ist. */
export async function getHidden3d(): Promise<Set<string>> {
  return (await getDisplaySettings()).hidden3d;
}

/** Foto oder 3D-Modell für einzelne Teile ein- oder ausblenden. Liest frisch, damit gleichzeitige Änderungen nicht verloren gehen. */
export async function setShown(kind: DisplayKind, partIds: string[], show: boolean): Promise<DisplaySettings> {
  const value = await read();
  const set = kind === 'photo' ? value.hiddenPhotos : value.hidden3d;
  for (const id of partIds) {
    if (show) set.delete(id);
    else set.add(id);
  }
  const body = JSON.stringify(
    { hidden: [...value.hidden3d].sort(), hiddenPhotos: [...value.hiddenPhotos].sort(), updatedAt: new Date().toISOString() },
    null,
    1
  );
  if (localMode()) {
    await fs.writeFile(LOCAL, body);
  } else {
    const storage = adminDb().storage;
    const upload = () =>
      storage.from(BUCKET).upload(FILE, new Blob([body], { type: 'application/json' }), { upsert: true, contentType: 'application/json', cacheControl: '0' });
    let { error } = await upload();
    if (error && /not.?found/i.test(error.message)) {
      // beim ersten Speichern den privaten Ordner anlegen
      const created = await storage.createBucket(BUCKET, { public: false });
      if (created.error && !/exist/i.test(created.error.message)) throw new Error(`Speichern fehlgeschlagen: ${created.error.message}`);
      ({ error } = await upload());
    }
    if (error) throw new Error(`Speichern fehlgeschlagen: ${error.message}`);
  }
  cache = { at: Date.now(), value };
  return value;
}

/** Katalog für die öffentliche Seite: ausgeblendete Fotos entfernen (dann erscheint „Foto folgt in Kürze“). */
export async function applyPhotoSettings<C extends { models: { parts: { id: string; image: string }[] }[] }>(categories: C[]): Promise<C[]> {
  const { hiddenPhotos } = await getDisplaySettings();
  if (!hiddenPhotos.size) return categories;
  return categories.map((c) => ({
    ...c,
    models: c.models.map((m) => ({ ...m, parts: m.parts.map((p) => (hiddenPhotos.has(p.id) ? { ...p, image: '' } : p)) })),
  }));
}
