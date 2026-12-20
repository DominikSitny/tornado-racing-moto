'use client';

import { useEffect, useRef, useState } from 'react';
import { Button, Card, CardBody, Chip, Input, Spinner } from '@nextui-org/react';
import { Check, RotateCcw, Save } from 'lucide-react';
import {
  buildReply,
  templateAsText,
  TEMPLATE_ORDER,
  tokensFor,
  type ReplyField,
  type ReplyLang,
  type TemplateId,
  type TemplateOverrides,
  type Token,
} from '@/lib/reply-templates';
import { LANGS, TEMPLATE_NAMES } from './ReplyAssistant';
import type { StatsLang } from './stats-i18n';

/** Admin → Vorlagen: Texte der Antwortvorlagen ändern (benutzt werden sie im Tab „Nachrichten“). */

export const SIGNER_KEY = 'admin-reply-signer';

const UI = {
  de: {
    intro:
      'Hier änderst du die Texte der Vorlagen. Benutzt werden sie im Tab „Nachrichten“ über den Knopf „Vorlage“. Jede Vorlage gibt es in drei Sprachen – je nachdem, in welcher Sprache der Kunde schreibt.',
    templates: 'Vorlagen',
    customerLang: 'Sprache des Kunden',
    subject: 'Betreff',
    body: 'Text',
    tokens: 'Platzhalter einfügen (an der Stelle, wo der Cursor steht):',
    tokenHint:
      'Platzhalter in geschweiften Klammern werden beim Schreiben automatisch ersetzt. Ist eine freiwillige Angabe leer, verschwindet die Zeile. Text in eckigen Klammern, z. B. [vom {datum}], erscheint nur, wenn die Angabe darin ausgefüllt ist. Die Unterschrift wird automatisch angehängt.',
    preview: 'Vorschau mit Beispieldaten',
    save: 'Speichern',
    saved: 'Gespeichert!',
    reset: 'Original wiederherstellen',
    resetConfirm: 'Den Originaltext dieser Vorlage wiederherstellen? Deine Änderungen gehen verloren.',
    discard: 'Änderungen verwerfen',
    unsaved: 'Nicht gespeicherte Änderungen',
    customized: 'geändert',
    original: 'Original',
    leaveConfirm: 'Die Änderungen an dieser Vorlage sind noch nicht gespeichert. Trotzdem wechseln?',
    signer: 'Name in der Unterschrift',
    signerHint: 'Wird unter jede E-Mail gesetzt. Gilt nur für diesen Browser.',
    loadError: 'Die gespeicherten Vorlagen konnten nicht geladen werden.',
    tokenNames: {
      anrede: 'Anrede',
      teile: 'Teile',
      datum: 'Datum',
      preis: 'Preis',
      versand: 'Versand',
      lieferzeit: 'Lieferzeit',
      zahlungsdaten: 'Bankverbindung',
      sendungsnummer: 'Sendungsnummer',
      alternative: 'Alternative',
      zusatz: 'Eigener Zusatz',
      pana: 'Pana/Pani/Państwa',
      panu: 'Panu/Pani/Państwu',
    } as Record<Token, string>,
    fieldNames: {
      parts: 'Teile',
      date: 'Datum',
      price: 'Preis',
      shipping: 'Versand',
      delivery: 'Lieferzeit',
      payment: 'Zahlungsdaten',
      tracking: 'Sendungsnummer',
      alternative: 'Alternative',
    } as Record<ReplyField, string>,
  },
  pl: {
    intro:
      'Tutaj zmieniasz teksty szablonów. Używa się ich w zakładce „Wiadomości” przyciskiem „Szablon”. Każdy szablon jest w trzech językach – zależnie od tego, w jakim języku pisze klient.',
    templates: 'Szablony',
    customerLang: 'Język klienta',
    subject: 'Temat',
    body: 'Tekst',
    tokens: 'Wstaw pole (w miejscu kursora):',
    tokenHint:
      'Pola w nawiasach klamrowych są automatycznie zastępowane przy pisaniu. Jeśli pole opcjonalne jest puste, cała linia znika. Tekst w nawiasach kwadratowych, np. [z dnia {datum}], pojawia się tylko wtedy, gdy pole w nim jest wypełnione. Podpis jest dodawany automatycznie.',
    preview: 'Podgląd z przykładowymi danymi',
    save: 'Zapisz',
    saved: 'Zapisano!',
    reset: 'Przywróć oryginał',
    resetConfirm: 'Przywrócić oryginalny tekst tego szablonu? Twoje zmiany zostaną utracone.',
    discard: 'Odrzuć zmiany',
    unsaved: 'Niezapisane zmiany',
    customized: 'zmieniony',
    original: 'oryginał',
    leaveConfirm: 'Zmiany w tym szablonie nie zostały zapisane. Czy mimo to przejść dalej?',
    signer: 'Imię i nazwisko w podpisie',
    signerHint: 'Dodawane pod każdym e-mailem. Dotyczy tylko tej przeglądarki.',
    loadError: 'Nie udało się wczytać zapisanych szablonów.',
    tokenNames: {
      anrede: 'Zwrot',
      teile: 'Części',
      datum: 'Data',
      preis: 'Cena',
      versand: 'Wysyłka',
      lieferzeit: 'Czas dostawy',
      zahlungsdaten: 'Numer konta',
      sendungsnummer: 'Numer przesyłki',
      alternative: 'Alternatywa',
      zusatz: 'Własny dopisek',
      pana: 'Pana/Pani/Państwa',
      panu: 'Panu/Pani/Państwu',
    },
    fieldNames: {
      parts: 'Części',
      date: 'Data',
      price: 'Cena',
      shipping: 'Wysyłka',
      delivery: 'Czas dostawy',
      payment: 'Dane do płatności',
      tracking: 'Numer przesyłki',
      alternative: 'Alternatywa',
    },
  },
} satisfies Record<StatsLang, unknown>;

/** Beispieldaten für die Vorschau */
const SAMPLE_PART: Record<ReplyLang, string> = { de: 'Nockenwelle', en: 'Camshaft', pl: 'Wałek rozrządu' };
const SAMPLE_DELIVERY: Record<ReplyLang, string> = { de: '3–5 Werktage', en: '3–5 working days', pl: '3–5 dni roboczych' };

export default function TemplateEditor({
  password,
  lang,
  overrides,
  loadError,
  onSaved,
}: {
  password: string;
  lang: StatsLang;
  overrides: TemplateOverrides;
  loadError: boolean;
  onSaved: (next: TemplateOverrides) => void;
}) {
  const t = UI[lang];
  const names = TEMPLATE_NAMES[lang];
  const [id, setId] = useState<TemplateId>('confirm');
  const [replyLang, setReplyLang] = useState<ReplyLang>(lang === 'pl' ? 'pl' : 'de');
  const current = () => overrides[id]?.[replyLang] ?? templateAsText(id, replyLang);
  const [subject, setSubject] = useState(() => current().subject);
  const [body, setBody] = useState(() => current().body);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [signer, setSigner] = useState(() => (typeof window === 'undefined' ? 'Piotr Sitny' : localStorage.getItem(SIGNER_KEY) || 'Piotr Sitny'));
  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const subjectRef = useRef<HTMLInputElement>(null);
  const lastFocus = useRef<'subject' | 'body'>('body');

  useEffect(() => localStorage.setItem(SIGNER_KEY, signer), [signer]);

  // beim Wechsel der Vorlage/Sprache (oder nach dem Laden vom Server) den gespeicherten Text zeigen
  const saved = overrides[id]?.[replyLang];
  useEffect(() => {
    const c = saved ?? templateAsText(id, replyLang);
    setSubject(c.subject);
    setBody(c.body);
    setNotice(null);
  }, [id, replyLang, saved]);

  const reference = saved ?? templateAsText(id, replyLang);
  const dirty = subject !== reference.subject || body !== reference.body;
  const original = templateAsText(id, replyLang);
  const isOriginal = subject === original.subject && body === original.body;

  const switchTo = (nextId: TemplateId, nextLang: ReplyLang) => {
    if ((nextId !== id || nextLang !== replyLang) && dirty && !confirm(t.leaveConfirm)) return;
    setId(nextId);
    setReplyLang(nextLang);
  };

  const insertToken = (token: Token) => {
    const text = `{${token}}`;
    const target = lastFocus.current === 'subject' ? subjectRef.current : bodyRef.current;
    const value = lastFocus.current === 'subject' ? subject : body;
    const set = lastFocus.current === 'subject' ? setSubject : setBody;
    const start = target?.selectionStart ?? value.length;
    const end = target?.selectionEnd ?? value.length;
    set(value.slice(0, start) + text + value.slice(end));
    requestAnimationFrame(() => {
      target?.focus();
      target?.setSelectionRange(start + text.length, start + text.length);
    });
  };

  const persist = async (action: 'set' | 'reset') => {
    setSaving(true);
    setNotice(null);
    try {
      const res = await fetch('/api/reply-templates', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, action, id, lang: replyLang, subject, body }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      onSaved(data.templates ?? {});
      setNotice(t.saved);
    } catch (e) {
      setNotice(`⚠ ${e instanceof Error ? e.message : e}`);
    } finally {
      setSaving(false);
    }
  };

  // Unverändert gegenüber dem Original speichern = Änderung entfernen
  const save = () => persist(isOriginal ? 'reset' : 'set');
  const reset = () => {
    if (!confirm(t.resetConfirm)) return;
    setSubject(original.subject);
    setBody(original.body);
    if (saved) persist('reset');
  };

  const preview = buildReply(
    id,
    {
      lang: replyLang,
      salutation: 'mr',
      customerName: 'Thomas Müller',
      parts: [{ code: '3.12', name: SAMPLE_PART[replyLang], model: 'Jawa 4V' }],
      date: new Date(Date.now() + 2 * 86_400_000).toLocaleDateString('sv-SE'),
      price: '250 EUR',
      shipping: '15 EUR',
      delivery: SAMPLE_DELIVERY[replyLang],
      payment: 'Tornado Racing Moto\nIBAN PL00 0000 0000 0000 0000 0000 0000',
      tracking: '00340434161234567890',
      alternative: '',
      note: '',
      signer,
    },
    (f) => t.fieldNames[f],
    { overrides: { [id]: { [replyLang]: { subject: subject || ' ', body: body || ' ' } } } }
  );

  const tokens = tokensFor(id).filter((tk) => replyLang === 'pl' || (tk !== 'pana' && tk !== 'panu'));

  return (
    <div className="space-y-4">
      <p className="text-sm text-gray-600">{t.intro}</p>
      {loadError && <p className="text-sm text-danger">{t.loadError}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-6 items-start">
        {/* Liste der Vorlagen */}
        <Card className="shadow-md">
          <CardBody className="p-3 space-y-1">
            <p className="font-bold text-secondary text-sm px-2 pb-1">{t.templates}</p>
            {TEMPLATE_ORDER.map((tid) => {
              const changed = !!overrides[tid] && Object.keys(overrides[tid]!).length > 0;
              return (
                <button
                  key={tid}
                  type="button"
                  onClick={() => switchTo(tid, replyLang)}
                  className={`w-full text-left rounded-lg px-3 py-2 transition-colors ${id === tid ? 'bg-primary-50 border-l-4 border-primary' : 'hover:bg-gray-50'}`}
                >
                  <span className="flex items-center gap-1 text-sm font-semibold text-secondary">
                    {names[tid][0]}
                    {changed && (
                      <Chip size="sm" variant="flat" color="warning" className="h-4 text-[10px]">
                        {t.customized}
                      </Chip>
                    )}
                  </span>
                  <span className="block text-xs text-gray-500">{names[tid][1]}</span>
                </button>
              );
            })}
            <div className="pt-3 mt-2 border-t px-1">
              <Input size="sm" label={t.signer} value={signer} onValueChange={setSigner} />
              <p className="text-[11px] text-gray-500 mt-1">{t.signerHint}</p>
            </div>
          </CardBody>
        </Card>

        {/* Bearbeiten + Vorschau */}
        <div className="grid grid-cols-1 2xl:grid-cols-2 gap-6 items-start min-w-0">
          <Card className="shadow-md">
            <CardBody className="p-5 space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm text-gray-600">{t.customerLang}:</span>
                {LANGS.map((l) => (
                  <Button
                    key={l.id}
                    size="sm"
                    variant={replyLang === l.id ? 'solid' : 'flat'}
                    color={replyLang === l.id ? 'primary' : 'default'}
                    onClick={() => switchTo(id, l.id)}
                    endContent={
                      overrides[id]?.[l.id] ? <span className="w-1.5 h-1.5 rounded-full bg-warning" aria-label={t.customized} /> : undefined
                    }
                  >
                    {l.label}
                  </Button>
                ))}
              </div>

              <h3 className="font-bold text-secondary flex items-center gap-2">
                {names[id][0]}
                <Chip size="sm" variant="flat" color={saved ? 'warning' : 'default'}>
                  {saved ? t.customized : t.original}
                </Chip>
                {dirty && (
                  <Chip size="sm" variant="flat" color="danger">
                    {t.unsaved}
                  </Chip>
                )}
              </h3>

              <Input
                ref={subjectRef}
                label={t.subject}
                value={subject}
                onValueChange={setSubject}
                onFocus={() => (lastFocus.current = 'subject')}
              />

              <div>
                <p className="text-xs text-gray-600 mb-1">{t.tokens}</p>
                <div className="flex flex-wrap gap-1.5">
                  {tokens.map((tk) => (
                    <button
                      key={tk}
                      type="button"
                      // Fokus im Textfeld lassen, damit an der Cursor-Stelle eingefügt wird
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => insertToken(tk)}
                      className="text-xs rounded-md border border-secondary-200 bg-secondary-50 text-secondary px-2 py-1 hover:bg-secondary-100"
                      title={`{${tk}}`}
                    >
                      + {t.tokenNames[tk]}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs text-gray-600 mb-1">{t.body}</p>
                <textarea
                  ref={bodyRef}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  onFocus={() => (lastFocus.current = 'body')}
                  className="w-full min-h-[380px] border rounded-lg p-3 text-sm leading-relaxed font-sans text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary"
                  spellCheck
                />
                <p className="text-xs text-gray-500 mt-1">{t.tokenHint}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  color="primary"
                  startContent={saving ? <Spinner size="sm" color="white" /> : <Save size={16} />}
                  isDisabled={!dirty || saving || !subject.trim() || !body.trim()}
                  onClick={save}
                >
                  {t.save}
                </Button>
                {dirty && (
                  <Button variant="flat" onClick={() => { setSubject(reference.subject); setBody(reference.body); }}>
                    {t.discard}
                  </Button>
                )}
                {(saved || !isOriginal) && (
                  <Button variant="light" startContent={<RotateCcw size={14} />} onClick={reset} isDisabled={saving}>
                    {t.reset}
                  </Button>
                )}
                {notice && (
                  <span className={`text-sm flex items-center gap-1 ${notice.startsWith('⚠') ? 'text-danger' : 'text-success-700'}`}>
                    {!notice.startsWith('⚠') && <Check size={14} />} {notice}
                  </span>
                )}
              </div>
            </CardBody>
          </Card>

          <Card className="shadow-md 2xl:sticky 2xl:top-28">
            <CardBody className="p-5 space-y-3">
              <h3 className="font-bold text-secondary">{t.preview}</h3>
              <p className="font-medium text-sm bg-gray-50 border rounded-lg px-3 py-2">{preview.subject}</p>
              <div className="whitespace-pre-wrap text-sm leading-relaxed text-gray-800 bg-gray-50 border rounded-lg p-3">{preview.body}</div>
            </CardBody>
          </Card>
        </div>
      </div>
    </div>
  );
}
