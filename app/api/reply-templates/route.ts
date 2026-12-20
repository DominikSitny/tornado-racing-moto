import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminPassword } from '@/lib/supabase-data';
import { getTemplateOverrides, saveTemplateOverrides } from '@/lib/reply-template-store';
import { isTemplateId, type ReplyLang } from '@/lib/reply-templates';

/** Admin → Vorlagen: geänderte Antworttexte lesen und speichern (nur mit Admin-Passwort). */
export const dynamic = 'force-dynamic';

const LANGS: ReplyLang[] = ['de', 'en', 'pl'];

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
    if (body.action === 'set' || body.action === 'reset') {
      const id = body.id;
      const lang = body.lang as ReplyLang;
      if (!isTemplateId(id) || !LANGS.includes(lang)) return NextResponse.json({ error: 'Unbekannte Vorlage' }, { status: 400 });
      // frisch lesen, damit gleichzeitige Änderungen an anderen Vorlagen nicht verloren gehen
      const all = await getTemplateOverrides();
      const forId = { ...(all[id] ?? {}) };
      if (body.action === 'reset') {
        delete forId[lang];
      } else {
        const subject = typeof body.subject === 'string' ? body.subject : '';
        const text = typeof body.body === 'string' ? body.body : '';
        if (!subject.trim() || !text.trim()) return NextResponse.json({ error: 'Betreff und Text dürfen nicht leer sein' }, { status: 400 });
        forId[lang] = { subject, body: text };
      }
      const next = { ...all, [id]: forId };
      if (!Object.keys(forId).length) delete next[id];
      return NextResponse.json({ templates: await saveTemplateOverrides(next) });
    }
    return NextResponse.json({ templates: await getTemplateOverrides() });
  } catch (e) {
    console.error('reply-templates', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: 'Die Vorlage konnte nicht gespeichert werden. Bitte erneut versuchen.' }, { status: 500 });
  }
}
