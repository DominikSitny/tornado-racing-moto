import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

/**
 * Täglich von Vercel Cron aufgerufen (siehe vercel.json).
 * Eine kleine Leseabfrage hält das kostenlose Supabase-Projekt aktiv –
 * ohne Zugriffe würde Supabase es nach etwa einer Woche pausieren.
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  const { count, error } = await supabase.from('parts').select('id', { count: 'exact', head: true });
  if (error) {
    console.error('Keepalive: Datenbank nicht erreichbar', error);
    return NextResponse.json({ ok: false }, { status: 503 });
  }
  return NextResponse.json({ ok: true, parts: count, checkedAt: new Date().toISOString() });
}
