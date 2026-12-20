import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { adminDb } from '@/lib/supabase-data';
import { sanitizeOverrides, type TemplateOverrides } from '@/lib/reply-templates';

/**
 * Im Admin unter „Vorlagen“ geänderte Antworttexte.
 * Gespeichert als JSON-Datei im privaten Supabase-Speicher „site-settings“ (wie die 3D-Einstellungen).
 * Ohne Server-Schlüssel (lokale Entwicklung) wird eine Datei im Temp-Ordner benutzt.
 */
const BUCKET = 'site-settings';
const FILE = 'reply-templates.json';
const LOCAL = path.join(os.tmpdir(), 'tornado-reply-templates.json');

const localMode = () => !process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NODE_ENV !== 'production';

export async function getTemplateOverrides(): Promise<TemplateOverrides> {
  if (localMode()) {
    try {
      return sanitizeOverrides(JSON.parse(await fs.readFile(LOCAL, 'utf8')).templates);
    } catch {
      return {};
    }
  }
  const { data, error } = await adminDb().storage.from(BUCKET).download(FILE);
  if (error || !data) return {}; // noch nichts geändert → Original-Vorlagen
  try {
    return sanitizeOverrides(JSON.parse(await data.text()).templates);
  } catch {
    return {};
  }
}

export async function saveTemplateOverrides(templates: TemplateOverrides): Promise<TemplateOverrides> {
  const clean = sanitizeOverrides(templates);
  const body = JSON.stringify({ templates: clean, updatedAt: new Date().toISOString() }, null, 1);
  if (localMode()) {
    await fs.writeFile(LOCAL, body);
    return clean;
  }
  const storage = adminDb().storage;
  const upload = () =>
    storage.from(BUCKET).upload(FILE, new Blob([body], { type: 'application/json' }), { upsert: true, contentType: 'application/json', cacheControl: '0' });
  let { error } = await upload();
  if (error && /not.?found/i.test(error.message)) {
    const created = await storage.createBucket(BUCKET, { public: false });
    if (created.error && !/exist/i.test(created.error.message)) throw new Error(`Speichern fehlgeschlagen: ${created.error.message}`);
    ({ error } = await upload());
  }
  if (error) throw new Error(`Speichern fehlgeschlagen: ${error.message}`);
  return clean;
}
