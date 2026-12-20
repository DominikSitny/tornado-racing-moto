import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { adminDb } from '@/lib/supabase-data';

/**
 * Welche Teile ihr 3D-Modell NICHT zeigen (im Admin unter „3D-Modelle“ einstellbar).
 * Gespeichert als kleine JSON-Datei in einem eigenen, privaten Supabase-Speicher („site-settings“), damit die Datenbank nicht umgebaut werden muss.
 * Ohne Server-Schlüssel (lokale Entwicklung) wird eine Datei im Temp-Ordner benutzt.
 */
const BUCKET = 'site-settings';
const FILE = 'model3d.json';
const LOCAL = path.join(os.tmpdir(), 'tornado-model3d-settings.json');
const TTL = 20_000;

let cache: { at: number; hidden: Set<string> } | null = null;
const localMode = () => !process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NODE_ENV !== 'production';

async function read(): Promise<string[]> {
  if (localMode()) {
    try {
      return JSON.parse(await fs.readFile(LOCAL, 'utf8')).hidden ?? [];
    } catch {
      return [];
    }
  }
  const { data, error } = await adminDb().storage.from(BUCKET).download(FILE);
  if (error || !data) return []; // Datei gibt es noch nicht → alle Modelle sichtbar
  try {
    const parsed = JSON.parse(await data.text());
    return Array.isArray(parsed.hidden) ? parsed.hidden.filter((x: unknown) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** IDs der Teile, deren 3D-Modell ausgeblendet ist (kurz zwischengespeichert). */
export async function getHidden3d(): Promise<Set<string>> {
  if (cache && Date.now() - cache.at < TTL) return cache.hidden;
  try {
    cache = { at: Date.now(), hidden: new Set(await read()) };
  } catch (e) {
    console.error('3D-Einstellungen konnten nicht gelesen werden', e instanceof Error ? e.message : e);
    cache = { at: Date.now(), hidden: cache?.hidden ?? new Set() };
  }
  return cache.hidden;
}

/** 3D-Modell für einzelne Teile ein- oder ausblenden. Liest frisch, damit gleichzeitige Änderungen nicht verloren gehen. */
export async function setShown3d(ids: string[], show: boolean): Promise<Set<string>> {
  const hidden = new Set(await read());
  for (const id of ids) {
    if (show) hidden.delete(id);
    else hidden.add(id);
  }
  const body = JSON.stringify({ hidden: [...hidden].sort(), updatedAt: new Date().toISOString() }, null, 1);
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
  cache = { at: Date.now(), hidden };
  return hidden;
}
