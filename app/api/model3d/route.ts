import { NextRequest, NextResponse } from 'next/server';
import { revalidatePath } from 'next/cache';
import { verifyAdminPassword } from '@/lib/supabase-data';
import { getHidden3d, setShown3d } from '@/lib/model3d-settings';

/** Admin → 3D-Modelle: welche Teile ihr 3D-Modell zeigen (nur mit Admin-Passwort). */
export const dynamic = 'force-dynamic';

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
    if (body.action === 'set') {
      const ids = Array.isArray(body.ids) ? body.ids.filter((x): x is string => typeof x === 'string' && x.length < 200).slice(0, 1000) : [];
      if (!ids.length) return NextResponse.json({ error: 'Keine Teile angegeben' }, { status: 400 });
      const hidden = await setShown3d(ids, body.show === true);
      revalidatePath('/[locale]/categories/[categoryId]/[modelId]/[partId]', 'page');
      return NextResponse.json({ hidden: [...hidden] });
    }
    return NextResponse.json({ hidden: [...(await getHidden3d())] });
  } catch (e) {
    console.error('model3d', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'Die Einstellung konnte nicht gespeichert werden. Bitte erneut versuchen.' }, { status: 500 });
  }
}
