import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { adminDb, AdminError } from '@/lib/supabase-data';

/**
 * Bildhistorie pro Teil (Admin → Katalog → Teil → „Bildhistorie“).
 * Gespeichert als JSON-Datei im privaten Supabase-Speicher „site-settings“ (wie die Foto-/3D-Schalter),
 * damit die Datenbank nicht umgebaut werden muss. Ohne Server-Schlüssel (lokal) eine Datei im Temp-Ordner.
 * Neueste Einträge zuerst; das aktuelle Bild des Teils steht in parts.image.
 */
const BUCKET = 'site-settings';
const FILE = 'image-history.json';
const LOCAL = path.join(os.tmpdir(), 'tornado-image-history.json');
const IMAGE_BUCKET = 'parts';
const MAX_PER_PART = 50;

export interface HistoryEntry {
  url: string;
  /** Zeitpunkt, ab dem das Bild benutzt wurde (ISO); null = vor Beginn der Historie */
  at: string | null;
}
type History = Record<string, HistoryEntry[]>;

const localMode = () => !process.env.SUPABASE_SERVICE_ROLE_KEY && process.env.NODE_ENV !== 'production';

async function read(): Promise<History> {
  let text: string | null;
  if (localMode()) {
    text = await fs.readFile(LOCAL, 'utf8').catch(() => null);
  } else {
    const { data, error } = await adminDb().storage.from(BUCKET).download(FILE);
    text = error || !data ? null : await data.text();
  }
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === 'object' && parsed.parts && typeof parsed.parts === 'object' ? parsed.parts : {};
  } catch {
    return {};
  }
}

async function write(history: History) {
  const body = JSON.stringify({ parts: history, updatedAt: new Date().toISOString() });
  if (localMode()) return fs.writeFile(LOCAL, body);
  const storage = adminDb().storage;
  const upload = () =>
    storage.from(BUCKET).upload(FILE, new Blob([body], { type: 'application/json' }), { upsert: true, contentType: 'application/json', cacheControl: '0' });
  let { error } = await upload();
  if (error && /not.?found/i.test(error.message)) {
    const created = await storage.createBucket(BUCKET, { public: false });
    if (created.error && !/exist/i.test(created.error.message)) throw new Error(created.error.message);
    ({ error } = await upload());
  }
  if (error) throw new Error(`Bildhistorie konnte nicht gespeichert werden: ${error.message}`);
}

function add(list: HistoryEntry[], url: string, at: string | null): HistoryEntry[] {
  if (!url) return list;
  const rest = list.filter((e) => e.url !== url);
  return [{ url, at }, ...rest].slice(0, MAX_PER_PART);
}

/** Nach dem Speichern eines Teils: altes und neues Bild in die Historie eintragen (Fehler brechen das Speichern nicht ab). */
export async function recordImageChange(partId: string, oldUrl: string | null | undefined, newUrl: string | null | undefined) {
  if (!partId || !newUrl || oldUrl === newUrl) return;
  try {
    const history = await read();
    let list = history[partId] ?? [];
    // altes Bild war noch nicht erfasst (Teil von vor der Historie) → unten anhängen
    if (oldUrl && !list.some((e) => e.url === oldUrl)) list = [...list, { url: oldUrl, at: null }];
    history[partId] = add(list, newUrl, new Date().toISOString());
    await write(history);
  } catch (e) {
    console.error('Bildhistorie', e instanceof Error ? e.message : e);
  }
}

/** Historie eines Teils; das aktuelle Bild steht immer dabei (zuoberst, falls es noch fehlt). */
export async function getImageHistory(partId: string): Promise<{ current: string; entries: HistoryEntry[] }> {
  const [{ data, error }, history] = await Promise.all([
    adminDb().from('parts').select('image').eq('id', partId).maybeSingle(),
    read(),
  ]);
  if (error) throw new AdminError('Das Teil konnte nicht geladen werden.', undefined, 500, error.message);
  if (!data) throw new AdminError('Dieses Teil gibt es nicht mehr.', undefined, 404);
  const current = (data.image as string) || '';
  let entries = history[partId] ?? [];
  if (current && !entries.some((e) => e.url === current)) entries = [{ url: current, at: null }, ...entries];
  return { current, entries };
}

/** Ein älteres Bild wieder als aktuelles Bild verwenden. */
export async function applyHistoryImage(partId: string, url: string) {
  const { current, entries } = await getImageHistory(partId);
  if (!entries.some((e) => e.url === url)) throw new AdminError('Dieses Bild steht nicht in der Historie des Teils.', undefined, 400);
  if (url === current) return;
  const { error } = await adminDb().from('parts').update({ image: url }).eq('id', partId);
  if (error) throw new AdminError('Das Bild konnte nicht übernommen werden.', undefined, 500, error.message);
  await recordImageChange(partId, current, url);
}

/** Dateiname im Bild-Speicher „parts“, falls die Adresse dorthin zeigt. */
function storageName(url: string): string | null {
  const marker = `/storage/v1/object/public/${IMAGE_BUCKET}/`;
  const i = url.indexOf(marker);
  if (i < 0) return null;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (base && !url.startsWith(base)) return null;
  const name = decodeURIComponent(url.slice(i + marker.length).split('?')[0]);
  return name && !name.includes('/') && !name.includes('..') ? name : null;
}

/**
 * Bild aus der Historie eines Teils löschen. Das aktuelle Bild kann nicht gelöscht werden.
 * Die Datei selbst wird nur entfernt, wenn kein anderes Teil sie benutzt oder in seiner Historie hat.
 */
export async function deleteHistoryImage(partId: string, url: string): Promise<{ fileDeleted: boolean }> {
  const { current } = await getImageHistory(partId);
  if (url === current) throw new AdminError('Das aktuelle Bild kann nicht gelöscht werden. Bitte zuerst ein anderes Bild verwenden.', undefined, 400);
  const history = await read();
  history[partId] = (history[partId] ?? []).filter((e) => e.url !== url);
  if (!history[partId].length) delete history[partId];

  const usedInHistory = Object.values(history).some((list) => list.some((e) => e.url === url));
  const { data: users, error } = await adminDb().from('parts').select('id').eq('image', url).limit(1);
  if (error) throw new AdminError('Konnte nicht prüfen, ob das Bild noch benutzt wird.', undefined, 500, error.message);
  await write(history);

  const name = storageName(url);
  if (!name || usedInHistory || users?.length) return { fileDeleted: false };
  const removed = await adminDb().storage.from(IMAGE_BUCKET).remove([name]);
  if (removed.error) throw new AdminError('Aus der Historie entfernt, aber die Datei konnte nicht gelöscht werden.', undefined, 500, removed.error.message);
  return { fileDeleted: true };
}

/** Einträge nachtragen (z. B. aus alten Sicherungen), ohne vorhandene zu überschreiben. */
export async function importHistory(items: { partId: string; url: string; at: string | null }[]) {
  const history = await read();
  for (const it of items) {
    const list = history[it.partId] ?? [];
    if (list.some((e) => e.url === it.url)) continue;
    list.push({ url: it.url, at: it.at });
    // nach Zeit sortieren, neueste zuerst, ohne Datum ganz unten
    list.sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
    history[it.partId] = list.slice(0, MAX_PER_PART);
  }
  await write(history);
  return Object.keys(history).length;
}
