import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { AdminError, verifyAdminPassword } from '@/lib/supabase-data';
import { applyHistoryImage, deleteHistoryImage, getImageHistory, importHistory } from '@/lib/image-history';

/** Admin → Katalog → Bildhistorie eines Teils: anzeigen, älteres Bild verwenden, Bild löschen (nur mit Admin-Passwort). */
export const dynamic = 'force-dynamic';

const str = (v: unknown, max = 2000) => (typeof v === 'string' && v.length > 0 && v.length <= max ? v : null);

export async function POST(request: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Ungültige Anfrage' }, { status: 400 });
  }
  if ((await verifyAdminPassword(body.password)) !== 'ok') {
    return NextResponse.json({ error: 'Falsches Passwort' }, { status: 401 });
  }
  try {
    if (body.action === 'import') {
      const items = (Array.isArray(body.items) ? body.items : [])
        .map((x) => x as Record<string, unknown>)
        .map((x) => ({ partId: str(x.partId, 200), url: str(x.url), at: str(x.at, 40) }))
        .filter((x): x is { partId: string; url: string; at: string | null } => !!x.partId && !!x.url)
        .slice(0, 2000);
      return NextResponse.json({ parts: await importHistory(items) });
    }

    const partId = str(body.partId, 200);
    if (!partId) return NextResponse.json({ error: 'Kein Teil angegeben' }, { status: 400 });
    const url = str(body.url);
    let fileDeleted: boolean | undefined;
    if (body.action === 'use' || body.action === 'delete') {
      if (!url) return NextResponse.json({ error: 'Kein Bild angegeben' }, { status: 400 });
      if (body.action === 'use') await applyHistoryImage(partId, url);
      else ({ fileDeleted } = await deleteHistoryImage(partId, url));
      revalidatePath('/[locale]', 'layout');
    }
    return NextResponse.json({ ...(await getImageHistory(partId)), fileDeleted });
  } catch (e) {
    if (e instanceof AdminError) {
      if (e.status >= 500) console.error('Bildhistorie', e.message, e.details);
      return NextResponse.json({ error: e.message, details: e.details }, { status: e.status });
    }
    console.error('Bildhistorie', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'Die Bildhistorie konnte nicht geladen werden. Bitte erneut versuchen.' }, { status: 500 });
  }
}
