import { NextRequest, NextResponse } from 'next/server';
import { recordPageView } from '@/lib/analytics-server';

/**
 * Nimmt Seitenaufrufe und gesendete Anfragen aus dem Browser entgegen
 * (siehe components/SiteAnalytics.tsx). Antwortet immer mit 204,
 * damit die Statistik die Website nie stört.
 */
export const dynamic = 'force-dynamic';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null);
    if (body && typeof body === 'object') {
      await recordPageView(body, request.headers);
    }
  } catch (error) {
    console.error('Statistik: Aufruf konnte nicht gespeichert werden', error);
  }
  return new NextResponse(null, { status: 204 });
}
