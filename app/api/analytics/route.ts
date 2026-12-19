import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminPassword } from '@/lib/supabase-data';
import { loadPageViews } from '@/lib/analytics-server';

/** Besucherstatistik für den Admin-Bereich (nur mit Admin-Passwort). */
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const { password, days } = await request.json();
    if ((await verifyAdminPassword(password)) !== 'ok') {
      return NextResponse.json({ error: 'Falsches Passwort' }, { status: 401 });
    }
    const range = Math.min(Math.max(Number(days) || 7, 1), 400);
    return NextResponse.json(await loadPageViews(range));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Statistik laden:', message);
    const missing = /page_views/.test(message) && /exist|find|schema cache/i.test(message);
    return NextResponse.json(
      {
        error: missing
          ? 'Die Statistik-Tabelle ist in der Datenbank noch nicht angelegt.'
          : 'Die Statistik konnte nicht geladen werden.',
        details: message,
      },
      { status: 500 }
    );
  }
}
