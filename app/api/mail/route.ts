import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminPassword } from '@/lib/supabase-data';
import { MailNotConfiguredError } from '@/lib/mailer';
import { toMailLang } from '@/lib/mail-footer';
import { listThreads, loadThread, sendReply } from '@/lib/mailbox';

/**
 * Nachrichten-Fenster im Admin-Bereich (nur mit Admin-Passwort).
 * action: 'threads' | 'thread' | 'send'
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const EMAIL = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;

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
  const days = Math.min(Math.max(Number(body.days) || 90, 1), 730);

  try {
    if (body.action === 'threads') {
      return NextResponse.json(await listThreads(days));
    }
    if (body.action === 'thread') {
      const email = String(body.email ?? '').trim();
      if (!EMAIL.test(email)) return NextResponse.json({ error: 'Ungültige E-Mail-Adresse' }, { status: 400 });
      return NextResponse.json({ messages: await loadThread(email, days) });
    }
    if (body.action === 'send') {
      const to = String(body.to ?? '').trim();
      const subject = String(body.subject ?? '').replace(/[\r\n]+/g, ' ').trim().slice(0, 300);
      const text = String(body.text ?? '').trim().slice(0, 50_000);
      if (!EMAIL.test(to)) return NextResponse.json({ error: 'Ungültige E-Mail-Adresse' }, { status: 400 });
      if (!subject || !text) return NextResponse.json({ error: 'Betreff und Text dürfen nicht leer sein.' }, { status: 400 });
      const clean = (v: unknown) => (typeof v === 'string' && /^<[^<>\s]+>$/.test(v.trim()) ? v.trim() : null);
      const references = Array.isArray(body.references) ? body.references.map(clean).filter((r): r is string => !!r).slice(-20) : [];
      return NextResponse.json(await sendReply({ to, subject, text, inReplyTo: clean(body.inReplyTo), references, lang: toMailLang(body.lang) }));
    }
    return NextResponse.json({ error: 'Unbekannte Aktion' }, { status: 400 });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error('Postfach:', message);
    const notConfigured = error instanceof MailNotConfiguredError;
    const auth = /auth|login|credentials|LOGIN|AUTHENTICATIONFAILED|Invalid/i.test(message);
    return NextResponse.json(
      {
        error: notConfigured
          ? 'Das E-Mail-Passwort ist in Vercel nicht hinterlegt (SMTP_PASSWORD).'
          : auth
            ? 'Anmeldung am Postfach fehlgeschlagen. Ist bei wp.pl der Zugriff über IMAP eingeschaltet und das Passwort richtig?'
            : 'Das Postfach konnte nicht erreicht werden.',
        code: notConfigured ? 'not-configured' : auth ? 'auth' : 'error',
        details: message,
      },
      { status: 500 }
    );
  }
}
