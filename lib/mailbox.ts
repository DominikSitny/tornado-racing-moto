import { ImapFlow, type FetchMessageObject, type MessageAddressObject } from 'imapflow';
import { simpleParser } from 'mailparser';
import { MAIL_FOOTER, mailFooterHtml, type MailLang } from './mail-footer';
import MailComposer from 'nodemailer/lib/mail-composer';
import { escapeHtml, MailNotConfiguredError, mailConfig, sendRawMail } from './mailer';

/**
 * Postfach für das Nachrichten-Fenster im Admin-Bereich.
 * Liest das Geschäftspostfach (wp.pl) per IMAP und sendet über den vorhandenen SMTP-Zugang.
 * Gleiche Zugangsdaten wie beim Senden (SMTP_USER / SMTP_PASSWORD). Optional:
 *   IMAP_HOST – Standard: imap.wp.pl
 *   IMAP_PORT – Standard: 993
 * Wichtig: Bei wp.pl muss in den Einstellungen der Zugriff über IMAP eingeschaltet sein.
 */

const OWN_HINT = /no-?reply|newsletter|mailer-daemon|postmaster|notification|powiadomieni/i;

function imapConfig() {
  const c = mailConfig();
  if (!c.password) throw new MailNotConfiguredError('SMTP_PASSWORD is not set');
  return {
    host: process.env.IMAP_HOST || 'imap.wp.pl',
    port: Number(process.env.IMAP_PORT || 993),
    user: c.user,
    password: c.password,
  };
}

async function withImap<T>(fn: (client: ImapFlow) => Promise<T>): Promise<T> {
  const cfg = imapConfig();
  const client = new ImapFlow({
    host: cfg.host,
    port: cfg.port,
    secure: true,
    auth: { user: cfg.user, pass: cfg.password },
    logger: false,
    socketTimeout: 30_000,
  });
  await client.connect();
  try {
    return await fn(client);
  } finally {
    await client.logout().catch(() => client.close());
  }
}

/** Ordner „Gesendet“ finden (per Kennzeichnung, sonst über den Namen) */
async function findSentFolder(client: ImapFlow): Promise<string | null> {
  const list = await client.list();
  const bySpecial = list.find((f) => f.specialUse === '\\Sent');
  if (bySpecial) return bySpecial.path;
  const byName = list.find((f) => /^(sent|wys[łl]ane|gesendet|sent items|sent messages)$/i.test(f.name));
  return byName?.path ?? null;
}

const ownAddresses = () => {
  const c = mailConfig();
  return new Set([c.user.toLowerCase(), c.inbox.toLowerCase()]);
};

const addr = (a?: MessageAddressObject[]) => a?.[0];
const lower = (s?: string) => (s ?? '').toLowerCase();

export interface MailThread {
  email: string;
  name: string;
  lastDate: string;
  lastSubject: string;
  lastDirection: 'in' | 'out';
  count: number;
  unread: number;
  /** alle Nachrichten mit „List-Unsubscribe“ → vermutlich Newsletter/Werbung */
  bulk: boolean;
  /** kam über das Kontaktformular der Website */
  website: boolean;
}

interface Row {
  email: string;
  name: string;
  date: Date;
  subject: string;
  direction: 'in' | 'out';
  seen: boolean;
  bulk: boolean;
  website: boolean;
}

/** Gegenüber einer eingehenden Nachricht: Absender – bei Formular-Anfragen (vom eigenen Postfach) die „Antwort an“-Adresse */
function counterpartIn(msg: FetchMessageObject, own: Set<string>) {
  const env = msg.envelope;
  const from = addr(env?.from);
  if (from?.address && own.has(lower(from.address))) {
    const reply = addr(env?.replyTo);
    if (reply?.address && !own.has(lower(reply.address))) return { address: reply.address, name: reply.name ?? '', website: true };
    return null;
  }
  return from?.address ? { address: from.address, name: from.name ?? '', website: false } : null;
}

function counterpartOut(msg: FetchMessageObject, own: Set<string>) {
  const to = (msg.envelope?.to ?? []).find((a) => a.address && !own.has(lower(a.address)));
  return to?.address ? { address: to.address, name: to.name ?? '' } : null;
}

const hasHeader = (msg: FetchMessageObject, name: string) =>
  !!msg.headers && msg.headers.toString('utf8').toLowerCase().includes(name.toLowerCase() + ':');

/** Gesprächsliste der letzten `days` Tage, gruppiert nach Kunde (E-Mail-Adresse), neueste zuerst. */
export async function listThreads(days: number): Promise<{ threads: MailThread[]; sentFolder: string | null }> {
  const own = ownAddresses();
  const since = new Date(Date.now() - days * 86400_000);
  return withImap(async (client) => {
    const rows: Row[] = [];
    const sentFolder = await findSentFolder(client);

    const collect = async (folder: string, direction: 'in' | 'out') => {
      const lock = await client.getMailboxLock(folder);
      try {
        const uids = await client.search({ since }, { uid: true });
        if (!uids || uids.length === 0) return;
        for await (const msg of client.fetch(uids.slice(-1500), { envelope: true, flags: true, headers: ['list-unsubscribe'] }, { uid: true })) {
          const cp = direction === 'in' ? counterpartIn(msg, own) : counterpartOut(msg, own);
          if (!cp) continue;
          rows.push({
            email: lower(cp.address),
            name: cp.name,
            date: new Date(msg.envelope?.date ?? 0),
            subject: msg.envelope?.subject ?? '',
            direction,
            seen: direction === 'out' || !!msg.flags?.has('\\Seen'),
            bulk: direction === 'in' && (hasHeader(msg, 'list-unsubscribe') || OWN_HINT.test(cp.address)),
            website: 'website' in cp ? !!cp.website : false,
          });
        }
      } finally {
        lock.release();
      }
    };

    await collect('INBOX', 'in');
    if (sentFolder) await collect(sentFolder, 'out');

    const map = new Map<string, Row[]>();
    for (const r of rows) {
      const list = map.get(r.email) ?? [];
      list.push(r);
      map.set(r.email, list);
    }
    const threads: MailThread[] = [...map.entries()].map(([email, list]) => {
      list.sort((a, b) => b.date.getTime() - a.date.getTime());
      const incoming = list.filter((r) => r.direction === 'in');
      // Formular-Anfragen haben keinen Absendernamen – der Name steht im Betreff „Neue Kontaktanfrage von …“
      const formName = list.map((r) => /Kontaktanfrage von (.+?)(?:\s+–\s+\d+\s+Teil|$)/.exec(r.subject)?.[1]).find(Boolean);
      return {
        email,
        name: list.find((r) => r.name)?.name ?? formName ?? '',
        lastDate: list[0].date.toISOString(),
        lastSubject: list[0].subject,
        lastDirection: list[0].direction,
        count: list.length,
        unread: incoming.filter((r) => !r.seen).length,
        bulk: incoming.length > 0 && incoming.every((r) => r.bulk) && list.every((r) => r.direction === 'in'),
        website: list.some((r) => r.website),
      };
    });
    threads.sort((a, b) => b.lastDate.localeCompare(a.lastDate));
    return { threads, sentFolder };
  });
}

export interface MailMessage {
  id: string;
  direction: 'in' | 'out';
  date: string;
  subject: string;
  fromName: string;
  text: string;
  attachments: string[];
  messageId: string | null;
  references: string[];
}

const NAMED: Record<string, string> = { nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", ndash: '–', mdash: '—', hellip: '…', bdquo: '„', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', euro: '€', shy: '' };

/** HTML-Zeichen wie &lt; oder &#243; in echte Zeichen umwandeln */
export function decodeEntities(s: string) {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m;
    }
    return NAMED[e.toLowerCase()] ?? m;
  });
}

/** Lesbaren Text aus HTML gewinnen (Absätze bleiben erhalten, zitierte Teile beginnen mit „>“) */
export function htmlToText(html: string) {
  const text = html
    .replace(/<(head|style|script)[\s\S]*?<\/\1>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\s+/g, ' ') // Zeilenumbrüche im HTML-Quelltext zählen nicht
    .replace(/<blockquote[^>]*>/gi, '\n>\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?(p|div|tr|h\d|li|ul|ol|table|blockquote|hr)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, '');
  return decodeEntities(text)
    .split('\n')
    .map((l) => l.replace(/[ \t\u00a0]+/g, ' ').trim())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Alle Nachrichten mit einem Kunden (ein- und ausgehend), älteste zuerst. Eingehende werden als gelesen markiert. */
export async function loadThread(email: string, days: number): Promise<MailMessage[]> {
  const own = ownAddresses();
  const target = lower(email);
  const since = new Date(Date.now() - days * 86400_000);
  return withImap(async (client) => {
    const out: MailMessage[] = [];
    const sentFolder = await findSentFolder(client);

    const collect = async (folder: string, direction: 'in' | 'out') => {
      const lock = await client.getMailboxLock(folder);
      try {
        // Keine Server-Suche nach Adressen: wp.pl beantwortet z. B. die Suche im Feld „Antwort an“ nicht.
        // Stattdessen wie bei der Gesprächsliste die Briefköpfe des Zeitraums holen und hier filtern.
        const uids = await client.search({ since }, { uid: true });
        if (!uids || uids.length === 0) return;
        const matching: number[] = [];
        const unseen = new Set<number>();
        for await (const msg of client.fetch(uids.slice(-1500), { envelope: true, flags: true }, { uid: true })) {
          const cp = direction === 'in' ? counterpartIn(msg, own) : counterpartOut(msg, own);
          if (!cp || lower(cp.address) !== target) continue;
          matching.push(msg.uid);
          if (direction === 'in' && !msg.flags?.has('\\Seen')) unseen.add(msg.uid);
        }
        if (matching.length === 0) return;

        // Volltext nur für die Nachrichten dieses Kunden (höchstens die neuesten 40); erst sammeln, dann auswerten
        const raw: { uid: number; source: Buffer; envelopeDate?: Date | string; name: string }[] = [];
        for await (const msg of client.fetch(matching.slice(-40), { source: true, envelope: true }, { uid: true })) {
          if (!msg.source) continue;
          const cp = direction === 'in' ? counterpartIn(msg, own) : counterpartOut(msg, own);
          raw.push({ uid: msg.uid, source: msg.source, envelopeDate: msg.envelope?.date, name: cp?.name ?? '' });
        }
        for (const r of raw) {
          const parsed = await simpleParser(r.source);
          // HTML bevorzugen: das Webmail von wp.pl liefert eine Textfassung ohne Zeilenumbrüche und mit &lt; statt <
          let text = (parsed.html ? htmlToText(parsed.html) : '') || decodeEntities(parsed.text?.trim() ?? '');
          // eigene Fußzeile im Chat nicht jedes Mal wiederholen
          for (const f of Object.values(MAIL_FOOTER)) {
            const i = text.lastIndexOf(f);
            if (i >= 0 && text.slice(i + f.length).trim() === '') text = text.slice(0, i).replace(/\n-{2}\s*$/, '').trimEnd();
          }
          const refs = parsed.references ? (Array.isArray(parsed.references) ? parsed.references : [parsed.references]) : [];
          out.push({
            id: `${direction}-${r.uid}`,
            direction,
            date: new Date(parsed.date ?? r.envelopeDate ?? 0).toISOString(),
            subject: parsed.subject ?? '',
            fromName: direction === 'in' ? r.name : '',
            text,
            attachments: parsed.attachments.map((a) => a.filename || 'Anhang'),
            messageId: parsed.messageId ?? null,
            references: refs,
          });
        }
        const toMarkSeen = raw.map((r) => r.uid).filter((uid) => unseen.has(uid));
        if (toMarkSeen.length) await client.messageFlagsAdd(toMarkSeen, ['\\Seen'], { uid: true });
      } finally {
        lock.release();
      }
    };

    await collect('INBOX', 'in');
    if (sentFolder) await collect(sentFolder, 'out');
    out.sort((a, b) => a.date.localeCompare(b.date));
    return out;
  });
}

/** Antwort senden (SMTP) und eine Kopie im Ordner „Gesendet“ ablegen, damit sie auch im normalen Postfach erscheint. */
export async function sendReply(input: {
  to: string;
  subject: string;
  text: string;
  inReplyTo?: string | null;
  references?: string[];
  lang?: MailLang;
}): Promise<{ savedToSent: boolean }> {
  const c = mailConfig();
  const lang = input.lang ?? 'de';
  // gleiche Fußzeile wie in der Bestätigungs-Mail nach einer Kontaktanfrage
  const html = `
          <div style="font-family: Arial, sans-serif; max-width: 600px;">
            <div style="padding: 4px 0 24px; font-size: 14px; line-height: 1.5; color: #111;">${escapeHtml(input.text).replace(/\n/g, '<br>')}</div>${mailFooterHtml(lang)}
          </div>`;
  const composer = new MailComposer({
    from: c.from,
    to: input.to,
    subject: input.subject,
    text: `${input.text}\n\n--\n${MAIL_FOOTER[lang]}`,
    html,
    inReplyTo: input.inReplyTo ?? undefined,
    references: input.references?.length ? input.references : undefined,
  });
  const raw = await composer.compile().build();
  await sendRawMail({ from: c.user, to: [input.to] }, raw);

  // Kopie in „Gesendet“ – Fehler hier sind nicht schlimm, die E-Mail ist schon raus
  try {
    return await withImap(async (client) => {
      const sent = await findSentFolder(client);
      if (!sent) return { savedToSent: false };
      await client.append(sent, raw, ['\\Seen']);
      return { savedToSent: true };
    });
  } catch (e) {
    console.error('Postfach: Kopie in „Gesendet“ fehlgeschlagen', e instanceof Error ? e.message : e);
    return { savedToSent: false };
  }
}
