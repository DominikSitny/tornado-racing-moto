'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, Card, CardBody, Chip, Input, Spinner, Switch, Textarea } from '@nextui-org/react';
import { ArrowLeft, Globe, Mail, Paperclip, PenSquare, Search, Send, Wand2 } from 'lucide-react';
import { buildReply, replySignature, TEMPLATE_ORDER, type ReplyLang, type TemplateId } from '@/lib/reply-templates';
import type { MailMessage, MailThread } from '@/lib/mailbox';
import type { StatsLang } from './stats-i18n';

/** Admin → Nachrichten: E-Mails mit Kunden wie in einem Chat lesen und beantworten (Postfach wp.pl). */

const SIGNER_KEY = 'admin-reply-signer';
const POLL_MS = 120_000;

const UI = {
  de: {
    search: 'Suchen …',
    hideBulk: 'Newsletter & Werbung ausblenden',
    noThreads: 'Keine Gespräche in diesem Zeitraum.',
    pick: 'Links ein Gespräch auswählen – oder eine neue E-Mail schreiben.',
    newMail: 'Neue E-Mail',
    to: 'An (E-Mail-Adresse)',
    subject: 'Betreff',
    message: 'Nachricht',
    send: 'Senden',
    sending: 'Wird gesendet …',
    sent: 'Gesendet!',
    sentNoCopy: 'Gesendet. (Kopie im Ordner „Gesendet“ konnte nicht abgelegt werden.)',
    signature: 'Unterschrift anhängen',
    lang: 'Sprache der Antwort',
    template: 'Vorlage einfügen',
    templateHint: 'Fügt den Vorlagentext ein – Teile, Preise und Termine bitte im Text ergänzen.',
    website: 'Website-Anfrage',
    you: 'Wir',
    attachments: 'Anhänge',
    showQuote: 'Zitierten Text anzeigen',
    hideQuote: 'Zitierten Text ausblenden',
    back: 'Zurück',
    range: 'Zeitraum',
    days: { 30: '30 Tage', 90: '90 Tage', 365: '1 Jahr' } as Record<number, string>,
    loading: 'Postfach wird geladen …',
    asOf: (t: string) => `Stand: ${t} Uhr`,
    imapHelp:
      'So schaltest du IMAP bei wp.pl ein: im Browser bei poczta.wp.pl anmelden → Ustawienia (Einstellungen) → Konto → „Programy pocztowe“ / „POP3, IMAP i SMTP“ einschalten → speichern. Danach oben auf „Aktualisieren“.',
    emptyThread: 'Noch keine Nachrichten.',
    confirmLeave: 'Die angefangene Nachricht geht verloren. Trotzdem wechseln?',
    templates: {
      confirm: 'Anfrage erhalten',
      offer: 'Angebot',
      manufacture: 'Wird gefertigt',
      questions: 'Rückfragen',
      unavailable: 'Nicht lieferbar',
      payment: 'Zahlungsdaten',
      shipped: 'Versandt',
      followup: 'Nachfassen',
    } as Record<TemplateId, string>,
    placeholder: (f: string) => ({ parts: 'Teil', date: 'Datum', price: 'Preis', shipping: 'Versand', delivery: 'Lieferzeit', payment: 'Bankverbindung', tracking: 'Sendungsnummer', alternative: 'Alternative' })[f] ?? f,
  },
  pl: {
    search: 'Szukaj …',
    hideBulk: 'Ukryj newslettery i reklamy',
    noThreads: 'Brak rozmów w tym okresie.',
    pick: 'Wybierz rozmowę po lewej – albo napisz nowy e-mail.',
    newMail: 'Nowy e-mail',
    to: 'Do (adres e-mail)',
    subject: 'Temat',
    message: 'Wiadomość',
    send: 'Wyślij',
    sending: 'Wysyłanie …',
    sent: 'Wysłano!',
    sentNoCopy: 'Wysłano. (Nie udało się zapisać kopii w folderze „Wysłane”.)',
    signature: 'Dołącz podpis',
    lang: 'Język odpowiedzi',
    template: 'Wstaw szablon',
    templateHint: 'Wstawia tekst szablonu – części, ceny i terminy prosimy uzupełnić w tekście.',
    website: 'Zapytanie ze strony',
    you: 'My',
    attachments: 'Załączniki',
    showQuote: 'Pokaż cytowany tekst',
    hideQuote: 'Ukryj cytowany tekst',
    back: 'Wstecz',
    range: 'Okres',
    days: { 30: '30 dni', 90: '90 dni', 365: '1 rok' } as Record<number, string>,
    loading: 'Ładowanie skrzynki …',
    asOf: (t: string) => `Stan na: ${t}`,
    imapHelp:
      'Jak włączyć IMAP w wp.pl: zaloguj się na poczta.wp.pl → Ustawienia → Konto → włącz „Programy pocztowe” / „POP3, IMAP i SMTP” → zapisz. Potem kliknij u góry „Odśwież”.',
    emptyThread: 'Brak wiadomości.',
    confirmLeave: 'Rozpoczęta wiadomość zostanie utracona. Czy mimo to przejść dalej?',
    templates: {
      confirm: 'Potwierdzenie',
      offer: 'Oferta',
      manufacture: 'Wykonanie',
      questions: 'Pytania',
      unavailable: 'Niedostępne',
      payment: 'Dane do płatności',
      shipped: 'Wysłane',
      followup: 'Przypomnienie',
    },
    placeholder: (f: string) => ({ parts: 'Część', date: 'Data', price: 'Cena', shipping: 'Wysyłka', delivery: 'Czas dostawy', payment: 'Numer konta', tracking: 'Numer przesyłki', alternative: 'Alternatywa' })[f] ?? f,
  },
};

/** Grobe Sprach-Erkennung aus dem Text des Kunden – für Vorlage und Unterschrift */
function guessLang(text: string): ReplyLang {
  if (/[ąćęłńśźż]/i.test(text) || /\b(dzień dobry|dziękuję|pozdrawiam|witam|proszę)\b/i.test(text)) return 'pl';
  if (/[äöüß]/i.test(text) || /\b(hallo|guten|vielen dank|grüße|bitte|ich|und|haben)\b/i.test(text)) return 'de';
  return 'en';
}

/** Zitierten Teil (alte Nachrichten unten) abtrennen */
function splitQuote(text: string): [string, string] {
  const lines = text.split('\n');
  const markers = [/^>/, /^On .+wrote:$/i, /^Am .+schrieb.*:$/i, /^W dniu .+napisał.*:$/i, /^Dnia .+napisał.*:$/i, /^-{2,}\s*(Original|Ursprüngliche|Oryginalna)/i, /^From:\s/i, /^Von:\s/i, /^Od:\s/i];
  const idx = lines.findIndex((l) => markers.some((m) => m.test(l.trim())));
  if (idx <= 0) {
    // Ersatz, falls die Zeilenumbrüche fehlen: Zitat-Einleitung mitten im Text suchen
    const m = /(Dnia|W dniu) .{5,160}?napisał\(a\):|On .{5,160}? wrote:|Am .{5,160}? schrieb.{0,80}?:/.exec(text);
    if (m && m.index > 0) return [text.slice(0, m.index).trimEnd(), text.slice(m.index)];
    return [text, ''];
  }
  return [lines.slice(0, idx).join('\n').trimEnd(), lines.slice(idx).join('\n')];
}

const reSubject = (s: string) => (/^(re|aw|odp):/i.test(s.trim()) ? s.trim() : `Re: ${s.trim()}`);

export default function MailPanel({
  password,
  lang,
  refreshKey = 0,
  onLoadingChange,
}: {
  password: string;
  lang: StatsLang;
  refreshKey?: number;
  onLoadingChange?: (loading: boolean) => void;
}) {
  const t = UI[lang];
  const loc = lang === 'pl' ? 'pl-PL' : 'de-DE';
  const [days, setDays] = useState(90);
  const [threads, setThreads] = useState<MailThread[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);
  const [error, setError] = useState<{ message: string; code?: string; details?: string } | null>(null);
  const [query, setQuery] = useState('');
  const [hideBulk, setHideBulk] = useState(true);
  const [active, setActive] = useState<string | null>(null); // E-Mail-Adresse oder 'new'
  const [messages, setMessages] = useState<MailMessage[] | null>(null);
  const [threadLoading, setThreadLoading] = useState(false);
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');
  const [replyLang, setReplyLang] = useState<ReplyLang>('de');
  const [withSignature, setWithSignature] = useState(true);
  const [sending, setSending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const api = useCallback(
    async (payload: Record<string, unknown>) => {
      const res = await fetch('/api/mail', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, days, ...payload }),
      });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(body.error || `HTTP ${res.status}`), { code: body.code, details: body.details });
      return body;
    },
    [password, days]
  );

  const loadThreads = useCallback(async () => {
    setLoading(true);
    try {
      const body = await api({ action: 'threads' });
      setThreads(body.threads);
      setLoadedAt(new Date());
      setError(null);
    } catch (e) {
      const err = e as Error & { code?: string; details?: string };
      setError({ message: err.message, code: err.code, details: err.details });
    } finally {
      setLoading(false);
    }
  }, [api]);

  const loadMessages = useCallback(
    async (email: string, quiet = false) => {
      if (!quiet) setThreadLoading(true);
      try {
        const body = await api({ action: 'thread', email });
        setMessages(body.messages);
        // gelesen markiert → Zähler links zurücksetzen
        setThreads((ts) => ts?.map((x) => (x.email === email ? { ...x, unread: 0 } : x)) ?? ts);
      } catch (e) {
        const err = e as Error & { code?: string; details?: string };
        setError({ message: err.message, code: err.code, details: err.details });
      } finally {
        setThreadLoading(false);
      }
    },
    [api]
  );

  useEffect(() => onLoadingChange?.(loading || threadLoading), [loading, threadLoading, onLoadingChange]);

  // Laden beim Öffnen, bei „Aktualisieren“ oben und alle 2 Minuten
  useEffect(() => {
    loadThreads();
    if (active && active !== 'new') loadMessages(active, true);
    const id = setInterval(() => document.visibilityState === 'visible' && loadThreads(), POLL_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- active absichtlich nicht: Wechsel lädt separat
  }, [loadThreads, refreshKey]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: 'end' });
  }, [messages]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (threads ?? []).filter(
      (th) => (!hideBulk || !th.bulk) && (!q || th.email.includes(q) || th.name.toLowerCase().includes(q) || th.lastSubject.toLowerCase().includes(q))
    );
  }, [threads, query, hideBulk]);

  const activeThread = threads?.find((x) => x.email === active) ?? null;

  const open = (email: string) => {
    if (text.trim() && !confirm(t.confirmLeave)) return;
    setActive(email);
    setMessages(null);
    setText('');
    setNotice(null);
    const th = threads?.find((x) => x.email === email);
    setTo(email);
    setSubject(th ? reSubject(th.lastSubject) : '');
    loadMessages(email);
  };

  const startNew = () => {
    if (text.trim() && !confirm(t.confirmLeave)) return;
    setActive('new');
    setMessages(null);
    setTo('');
    setSubject('');
    setText('');
    setNotice(null);
  };

  // Sprache der Antwort aus der letzten Kundennachricht erraten
  useEffect(() => {
    const lastIn = [...(messages ?? [])].reverse().find((m) => m.direction === 'in');
    if (lastIn) setReplyLang(guessLang(lastIn.text));
  }, [messages]);

  const signer = () => (typeof window !== 'undefined' && localStorage.getItem(SIGNER_KEY)) || 'Piotr Sitny';

  const insertTemplate = (id: TemplateId) => {
    const name = activeThread?.name ?? '';
    const r = buildReply(
      id,
      {
        lang: replyLang,
        salutation: 'none',
        customerName: name,
        parts: [],
        date: '',
        price: '',
        shipping: '',
        delivery: '',
        payment: (typeof window !== 'undefined' && localStorage.getItem('admin-reply-payment')) || '',
        tracking: '',
        alternative: '',
        note: '',
        signer: signer(),
      },
      t.placeholder,
      { signature: false }
    );
    setText((cur) => (cur.trim() ? `${cur.trimEnd()}\n\n${r.body}` : r.body));
    if (!subject.trim()) setSubject(r.subject);
  };

  const send = async () => {
    setSending(true);
    setNotice(null);
    try {
      const lastIn = [...(messages ?? [])].reverse().find((m) => m.direction === 'in' && m.messageId);
      const fullText = withSignature ? `${text.trimEnd()}\n\n${replySignature(replyLang, signer())}` : text;
      const body = await api({
        action: 'send',
        to: to.trim(),
        subject,
        text: fullText,
        lang: replyLang,
        inReplyTo: lastIn?.messageId ?? null,
        references: lastIn ? [...lastIn.references, lastIn.messageId] : [],
      });
      setNotice(body.savedToSent ? t.sent : t.sentNoCopy);
      setText('');
      const email = to.trim().toLowerCase();
      if (active === 'new') setActive(email);
      await Promise.all([loadThreads(), loadMessages(email, true)]);
    } catch (e) {
      const err = e as Error & { details?: string };
      setNotice(`⚠ ${err.message}${err.details ? ` (${err.details})` : ''}`);
    } finally {
      setSending(false);
    }
  };

  const fmt = (iso: string) => {
    const d = new Date(iso);
    const today = new Date();
    return d.toDateString() === today.toDateString()
      ? d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' })
      : d.toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: '2-digit' });
  };

  const canSend = !sending && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to.trim()) && subject.trim() && text.trim();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-gray-600">{t.range}:</span>
        {[30, 90, 365].map((d) => (
          <Button key={d} size="sm" variant={days === d ? 'solid' : 'flat'} color={days === d ? 'primary' : 'default'} onClick={() => setDays(d)}>
            {t.days[d]}
          </Button>
        ))}
        <span className="text-xs text-gray-500 ml-1 flex items-center gap-1">
          {loading ? (
            <>
              <Spinner size="sm" /> {t.loading}
            </>
          ) : (
            loadedAt && t.asOf(loadedAt.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' }))
          )}
        </span>
      </div>

      {error && (
        <Card className="border-l-4 border-danger shadow-md">
          <CardBody className="p-4 space-y-2">
            <p className="font-semibold text-danger">{error.message}</p>
            {(error.code === 'auth' || error.code === 'error') && <p className="text-sm text-gray-700">{t.imapHelp}</p>}
            {error.details && <p className="text-xs text-gray-500 font-mono break-all">{error.details}</p>}
          </CardBody>
        </Card>
      )}

      <Card className="shadow-md overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-[320px_minmax(0,1fr)] h-[calc(100vh-230px)] min-h-[560px]">
          {/* Gesprächsliste */}
          <div className={`border-r flex flex-col min-h-0 ${active ? 'hidden md:flex' : 'flex'}`}>
            <div className="p-3 space-y-2 border-b">
              <Button color="primary" className="w-full" startContent={<PenSquare size={16} />} onClick={startNew}>
                {t.newMail}
              </Button>
              <Input size="sm" placeholder={t.search} value={query} onValueChange={setQuery} startContent={<Search size={14} className="text-gray-400" />} isClearable onClear={() => setQuery('')} />
              <Switch size="sm" isSelected={hideBulk} onValueChange={setHideBulk}>
                <span className="text-xs text-gray-600">{t.hideBulk}</span>
              </Switch>
            </div>
            <div className="flex-1 overflow-y-auto divide-y">
              {threads && visible.length === 0 && <p className="text-sm text-gray-500 p-4">{t.noThreads}</p>}
              {!threads && loading && (
                <div className="flex justify-center p-8">
                  <Spinner />
                </div>
              )}
              {visible.map((th) => (
                <button
                  key={th.email}
                  type="button"
                  onClick={() => open(th.email)}
                  className={`w-full text-left px-3 py-2.5 hover:bg-gray-50 ${active === th.email ? 'bg-primary-50' : ''}`}
                >
                  <div className="flex items-center gap-2">
                    <span className={`truncate min-w-0 flex-1 text-sm ${th.unread ? 'font-bold text-secondary' : 'font-medium text-gray-800'}`}>
                      {th.name || th.email}
                    </span>
                    <span className="text-[11px] text-gray-500 shrink-0">{fmt(th.lastDate)}</span>
                  </div>
                  <div className="flex items-center gap-2 mt-0.5">
                    <span className="truncate min-w-0 flex-1 text-xs text-gray-500">
                      {th.lastDirection === 'out' && <span className="text-gray-400">{t.you}: </span>}
                      {th.lastSubject}
                    </span>
                    {th.website && <Globe size={12} className="text-primary shrink-0" aria-label={t.website} />}
                    {th.unread > 0 && (
                      <span className="bg-primary text-white text-[10px] font-bold rounded-full min-w-[18px] h-[18px] px-1 flex items-center justify-center shrink-0">
                        {th.unread}
                      </span>
                    )}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Gespräch */}
          <div className={`flex flex-col min-h-0 ${active ? 'flex' : 'hidden md:flex'}`}>
            {!active ? (
              <div className="flex-1 flex flex-col items-center justify-center text-gray-400 gap-3 p-6 text-center">
                <Mail size={40} />
                <p className="text-sm">{t.pick}</p>
              </div>
            ) : (
              <>
                <div className="px-4 py-3 border-b flex items-center gap-3">
                  <Button isIconOnly size="sm" variant="light" className="md:hidden" aria-label={t.back} onClick={() => setActive(null)}>
                    <ArrowLeft size={18} />
                  </Button>
                  {active === 'new' ? (
                    <Input size="sm" label={t.to} type="email" value={to} onValueChange={setTo} />
                  ) : (
                    <div className="min-w-0">
                      <p className="font-semibold text-secondary truncate">{activeThread?.name || active}</p>
                      <div className="text-xs text-gray-500 truncate">
                        {active}
                        {activeThread?.website && (
                          <Chip size="sm" variant="flat" color="primary" className="ml-2 h-5 text-[10px]">
                            {t.website}
                          </Chip>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex-1 overflow-y-auto bg-gray-50 px-4 py-4 space-y-3">
                  {threadLoading && (
                    <div className="flex justify-center p-6">
                      <Spinner />
                    </div>
                  )}
                  {messages && messages.length === 0 && active !== 'new' && <p className="text-sm text-gray-500 text-center">{t.emptyThread}</p>}
                  {messages?.map((m, i) => (
                    <Bubble
                      key={m.id}
                      m={m}
                      showSubject={i === 0 || messages[i - 1].subject.replace(/^(re|aw|odp):\s*/i, '') !== m.subject.replace(/^(re|aw|odp):\s*/i, '')}
                      loc={loc}
                      t={t}
                    />
                  ))}
                  <div ref={bottomRef} />
                </div>

                {/* Antworten */}
                <div className="border-t p-3 space-y-2 bg-white">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs text-gray-500">{t.lang}:</span>
                    {(['de', 'en', 'pl'] as ReplyLang[]).map((l) => (
                      <Button key={l} size="sm" className="min-w-0 h-7 px-2" variant={replyLang === l ? 'solid' : 'flat'} color={replyLang === l ? 'secondary' : 'default'} onClick={() => setReplyLang(l)}>
                        {l === 'de' ? '🇩🇪' : l === 'en' ? '🇬🇧' : '🇵🇱'} {l.toUpperCase()}
                      </Button>
                    ))}
                    <span className="text-xs text-gray-500 ml-2 flex items-center gap-1">
                      <Wand2 size={12} /> {t.template}:
                    </span>
                    <select
                      className="text-xs border rounded-md px-2 h-7 bg-white"
                      value=""
                      title={t.templateHint}
                      onChange={(e) => e.target.value && insertTemplate(e.target.value as TemplateId)}
                    >
                      <option value="">—</option>
                      {TEMPLATE_ORDER.map((id) => (
                        <option key={id} value={id}>
                          {t.templates[id]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <Input size="sm" label={t.subject} value={subject} onValueChange={setSubject} />
                  <Textarea placeholder={t.message} value={text} onValueChange={setText} minRows={4} maxRows={12} />
                  <div className="flex flex-wrap items-center gap-3">
                    <Switch size="sm" isSelected={withSignature} onValueChange={setWithSignature}>
                      <span className="text-xs text-gray-600">{t.signature}</span>
                    </Switch>
                    {notice && <span className={`text-sm ${notice.startsWith('⚠') ? 'text-danger' : 'text-success-700'}`}>{notice}</span>}
                    <Button color="primary" className="ml-auto" startContent={sending ? <Spinner size="sm" color="white" /> : <Send size={16} />} isDisabled={!canSend} onClick={send}>
                      {sending ? t.sending : t.send}
                    </Button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </Card>
    </div>
  );
}

function Bubble({ m, showSubject, loc, t }: { m: MailMessage; showSubject: boolean; loc: string; t: (typeof UI)['de'] }) {
  const [main, quote] = splitQuote(m.text);
  const [showQuote, setShowQuote] = useState(false);
  const out = m.direction === 'out';
  return (
    <div className={`flex ${out ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 shadow-sm ${out ? 'bg-secondary text-white rounded-br-sm' : 'bg-white text-gray-800 rounded-bl-sm border'}`}>
        {showSubject && m.subject && <p className={`text-xs font-semibold mb-1 ${out ? 'text-white/80' : 'text-secondary'}`}>{m.subject}</p>}
        <p className="text-sm whitespace-pre-wrap break-words">{main || '—'}</p>
        {quote && (
          <>
            <button type="button" className={`text-[11px] mt-1 underline ${out ? 'text-white/70' : 'text-gray-500'}`} onClick={() => setShowQuote((s) => !s)}>
              {showQuote ? t.hideQuote : t.showQuote}
            </button>
            {showQuote && <p className={`text-xs whitespace-pre-wrap break-words mt-1 ${out ? 'text-white/70' : 'text-gray-500'}`}>{quote}</p>}
          </>
        )}
        {m.attachments.length > 0 && (
          <p className={`text-[11px] mt-1 flex items-center gap-1 ${out ? 'text-white/80' : 'text-gray-500'}`}>
            <Paperclip size={11} /> {t.attachments}: {m.attachments.join(', ')}
          </p>
        )}
        <p className={`text-[10px] mt-1 text-right ${out ? 'text-white/60' : 'text-gray-400'}`}>
          {new Date(m.date).toLocaleString(loc, { day: '2-digit', month: '2-digit', year: '2-digit', hour: '2-digit', minute: '2-digit' })}
        </p>
      </div>
    </div>
  );
}
