import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { deleteOldPageViews } from '@/lib/analytics-server';

/**
 * Täglich von Vercel Cron aufgerufen (siehe vercel.json).
 * Eine kleine Leseabfrage hält das kostenlose Supabase-Projekt aktiv –
 * ohne Zugriffe würde Supabase es nach etwa einer Woche pausieren.
 * Außerdem werden alte Statistik-Einträge gelöscht (Aufbewahrungsfrist).
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  const { count, error } = await supabase.from('parts').select('id', { count: 'exact', head: true });
  if (error) {
    console.error('Keepalive: Datenbank nicht erreichbar', error);
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  let deletedViews: number | null = null;
  try {
    deletedViews = await deleteOldPageViews();
  } catch (e) {
    console.error('Keepalive: alte Statistik-Einträge nicht gelöscht', e);
  }
  return NextResponse.json({ ok: true, parts: count, deletedViews, checkedAt: new Date().toISOString() });
}
