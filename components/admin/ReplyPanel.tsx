'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button, Card, CardBody, Chip, Input, Textarea } from '@nextui-org/react';
import { AlertTriangle, Check, Copy, Mail, Plus, RotateCcw, Search, X } from 'lucide-react';
import type { Category } from '@/lib/types';
import {
  buildReply,
  TEMPLATE_ORDER,
  TEMPLATES,
  type ReplyField,
  type ReplyLang,
  type ReplyPart,
  type Salutation,
  type TemplateId,
} from '@/lib/reply-templates';
import type { StatsLang } from './stats-i18n';

/** Admin → Antworten: professionelle Antworttexte für Kundenanfragen zusammenstellen. */

const SIGNER_KEY = 'admin-reply-signer';
const PAYMENT_KEY = 'admin-reply-payment';

const UI = {
  de: {
    intro:
      'Vorlage wählen, Angaben eintragen – der Text rechts wird automatisch fertig formuliert. Dann kopieren und in die E-Mail einfügen oder direkt als E-Mail öffnen.',
    step1: '1. Sprache des Kunden',
    step2: '2. Vorlage',
    step3: '3. Angaben',
    templates: {
      confirm: ['Anfrage erhalten', 'Danke + „wir melden uns bis …“'],
      offer: ['Angebot: Teil verfügbar', 'Preis, Versand, Lieferzeit'],
      manufacture: ['Nicht auf Lager – wird gefertigt', 'Lieferzeit und Preis für die Fertigung'],
      questions: ['Rückfragen zum Motor', 'Motortyp, verbaute Teile, Einsatzzweck'],
      unavailable: ['Leider nicht lieferbar', 'Höfliche Absage, optional mit Alternative'],
      payment: ['Bestellung + Zahlungsdaten', 'Betrag und Bankverbindung'],
      shipped: ['Ware versandt', 'Mit Sendungsnummer'],
      followup: ['Nachfassen', 'Nachfrage zu einem Angebot'],
    } as Record<TemplateId, [string, string]>,
    salutation: 'Anrede',
    sal: { mr: 'Herr', ms: 'Frau', none: 'Neutral' } as Record<Salutation, string>,
    customerName: 'Name des Kunden',
    customerNamePh: 'z. B. Thomas Müller',
    customerEmail: 'E-Mail des Kunden (optional, für „Als E-Mail öffnen“)',
    parts: 'Teile',
    partsSearch: 'Teil im Katalog suchen (Nummer oder Name) …',
    partsFree: 'Oder Teil frei eingeben',
    add: 'Hinzufügen',
    noMatch: 'Kein Teil gefunden – oben frei eingeben.',
    date: { confirm: 'Rückmeldung bis', followup: 'Datum des Angebots (optional)' } as Record<string, string>,
    quick: { tomorrow: 'Morgen', twoDays: 'In 2 Tagen', monday: 'Nächster Montag', week: 'In 1 Woche' },
    price: 'Preis',
    pricePh: 'z. B. 250 EUR',
    priceTotal: 'Gesamtbetrag',
    shipping: 'Versandkosten',
    shippingPh: 'z. B. 15 EUR (DHL, versichert)',
    delivery: 'Lieferzeit',
    deliveryPh: 'z. B. 3–5 Werktage',
    payment: 'Bankverbindung / Zahlungsinformationen',
    paymentPh: 'Kontoinhaber, IBAN, BIC, Bank …',
    tracking: 'Sendungsnummer (optional)',
    alternative: 'Alternative (optional)',
    alternativePh: 'z. B. Nockenwelle 3.12 für Jawa 4V – gleiche Leistung',
    note: 'Eigener Zusatz (optional)',
    notePh: 'Ein Satz, der zusätzlich in den Text soll – in der Sprache des Kunden',
    signer: 'Unterschrift',
    freeTextHint: 'Freie Angaben (Preis, Lieferzeit, Zusatz …) bitte in der Sprache des Kunden schreiben – sie werden wörtlich übernommen.',
    preview: 'Fertiger Text',
    subject: 'Betreff',
    copy: 'Text kopieren',
    copySubject: 'Betreff kopieren',
    copied: 'Kopiert!',
    openMail: 'Als E-Mail öffnen',
    missing: 'Noch ausfüllen:',
    edited: 'Du hast den Text von Hand geändert. Änderungen links werden erst übernommen, wenn du ihn neu erzeugst.',
    regenerate: 'Neu erzeugen',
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
    tips: 'Tipps',
    tipList: [
      'Möglichst innerhalb von 24 Stunden antworten – auch wenn es nur „Anfrage erhalten“ ist.',
      'Immer die Teilenummer nennen, dann gibt es keine Missverständnisse.',
      'Preise mit Währung angeben (EUR oder PLN) und sagen, ob Versand inklusive ist.',
      'In der Sprache antworten, in der der Kunde geschrieben hat.',
    ],
  },
  pl: {
    intro:
      'Wybierz szablon i uzupełnij dane – tekst po prawej zostanie automatycznie sformułowany. Następnie skopiuj go i wklej do e-maila albo otwórz od razu jako e-mail.',
    step1: '1. Język klienta',
    step2: '2. Szablon',
    step3: '3. Dane',
    templates: {
      confirm: ['Potwierdzenie zapytania', 'Podziękowanie + „odezwiemy się do …”'],
      offer: ['Oferta: część dostępna', 'Cena, wysyłka, czas dostawy'],
      manufacture: ['Brak na stanie – wykonamy', 'Czas realizacji i cena wykonania'],
      questions: ['Pytania o silnik', 'Typ silnika, zamontowane części, przeznaczenie'],
      unavailable: ['Niestety niedostępne', 'Uprzejma odmowa, opcjonalnie z alternatywą'],
      payment: ['Zamówienie + dane do płatności', 'Kwota i numer konta'],
      shipped: ['Towar wysłany', 'Z numerem przesyłki'],
      followup: ['Przypomnienie', 'Pytanie o wysłaną ofertę'],
    },
    salutation: 'Zwrot',
    sal: { mr: 'Pan', ms: 'Pani', none: 'Neutralnie' },
    customerName: 'Imię i nazwisko klienta',
    customerNamePh: 'np. Thomas Müller',
    customerEmail: 'E-mail klienta (opcjonalnie, dla „Otwórz jako e-mail”)',
    parts: 'Części',
    partsSearch: 'Szukaj części w katalogu (numer lub nazwa) …',
    partsFree: 'Albo wpisz część ręcznie',
    add: 'Dodaj',
    noMatch: 'Nie znaleziono części – wpisz ją ręcznie powyżej.',
    date: { confirm: 'Odpowiedź do dnia', followup: 'Data oferty (opcjonalnie)' } as Record<string, string>,
    quick: { tomorrow: 'Jutro', twoDays: 'Za 2 dni', monday: 'Najbliższy poniedziałek', week: 'Za tydzień' },
    price: 'Cena',
    pricePh: 'np. 250 EUR',
    priceTotal: 'Kwota całkowita',
    shipping: 'Koszt wysyłki',
    shippingPh: 'np. 15 EUR (DHL, ubezpieczona)',
    delivery: 'Czas dostawy',
    deliveryPh: 'np. 3–5 dni roboczych',
    payment: 'Numer konta / dane do płatności',
    paymentPh: 'Właściciel konta, IBAN, BIC, bank …',
    tracking: 'Numer przesyłki (opcjonalnie)',
    alternative: 'Alternatywa (opcjonalnie)',
    alternativePh: 'np. wałek 3.12 do Jawa 4V – takie same osiągi',
    note: 'Własny dopisek (opcjonalnie)',
    notePh: 'Zdanie, które ma się dodatkowo znaleźć w tekście – w języku klienta',
    signer: 'Podpis',
    freeTextHint: 'Dane wpisywane ręcznie (cena, czas dostawy, dopisek …) prosimy pisać w języku klienta – zostaną przeniesione dosłownie.',
    preview: 'Gotowy tekst',
    subject: 'Temat',
    copy: 'Kopiuj tekst',
    copySubject: 'Kopiuj temat',
    copied: 'Skopiowano!',
    openMail: 'Otwórz jako e-mail',
    missing: 'Do uzupełnienia:',
    edited: 'Tekst został zmieniony ręcznie. Zmiany po lewej zostaną uwzględnione dopiero po ponownym wygenerowaniu.',
    regenerate: 'Wygeneruj ponownie',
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
    tips: 'Wskazówki',
    tipList: [
      'Odpowiadaj w miarę możliwości w ciągu 24 godzin – nawet jeśli to tylko „otrzymaliśmy zapytanie”.',
      'Zawsze podawaj numer części – wtedy nie ma nieporozumień.',
      'Podawaj ceny z walutą (EUR lub PLN) i informuj, czy wysyłka jest wliczona.',
      'Odpowiadaj w języku, w którym napisał klient.',
    ],
  },
} satisfies Record<StatsLang, unknown>;

const LANGS: { id: ReplyLang; label: string }[] = [
  { id: 'de', label: '🇩🇪 Deutsch' },
  { id: 'en', label: '🇬🇧 English' },
  { id: 'pl', label: '🇵🇱 Polski' },
];

const iso = (d: Date) => d.toLocaleDateString('sv-SE');
const addDays = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d;
};
/** n Werktage ab heute (Sa/So übersprungen) */
const addWorkdays = (n: number) => {
  const d = new Date();
  while (n > 0) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0 && d.getDay() !== 6) n--;
  }
  return d;
};
const nextMonday = () => {
  const d = new Date();
  d.setDate(d.getDate() + (((8 - d.getDay()) % 7) || 7));
  return d;
};

interface CatalogPart {
  key: string;
  code?: string;
  names: Record<ReplyLang, string>;
  model: string;
  search: string;
}

export default function ReplyPanel({ categories, lang }: { categories: Category[]; lang: StatsLang }) {
  const t = UI[lang];
  const [replyLang, setReplyLang] = useState<ReplyLang>('de');
  const [template, setTemplate] = useState<TemplateId>('confirm');
  const [salutation, setSalutation] = useState<Salutation>('mr');
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [selected, setSelected] = useState<(CatalogPart | { key: string; free: string })[]>([]);
  const [query, setQuery] = useState('');
  const [freePart, setFreePart] = useState('');
  const [date, setDate] = useState(iso(addWorkdays(2)));
  // Beim Nachfassen ist es das Datum des früheren Angebots – eigenes Feld, standardmäßig leer
  const [offerDate, setOfferDate] = useState('');
  const [price, setPrice] = useState('');
  const [shipping, setShipping] = useState('');
  const [delivery, setDelivery] = useState('');
  // Bankverbindung und Unterschrift merkt sich der Browser (nur nach der Anmeldung sichtbar, daher kein Server-Rendering)
  const [payment, setPayment] = useState(() => (typeof window === 'undefined' ? '' : localStorage.getItem(PAYMENT_KEY) ?? ''));
  const [tracking, setTracking] = useState('');
  const [alternative, setAlternative] = useState('');
  const [note, setNote] = useState('');
  const [signer, setSigner] = useState(() =>
    typeof window === 'undefined' ? 'Piotr Sitny' : localStorage.getItem(SIGNER_KEY) || 'Piotr Sitny'
  );
  const [edited, setEdited] = useState<string | null>(null);
  const [copied, setCopied] = useState<'body' | 'subject' | null>(null);

  useEffect(() => localStorage.setItem(SIGNER_KEY, signer), [signer]);
  useEffect(() => {
    if (payment) localStorage.setItem(PAYMENT_KEY, payment);
  }, [payment]);

  const catalogParts = useMemo<CatalogPart[]>(
    () =>
      categories.flatMap((c) =>
        c.models.flatMap((m) =>
          m.parts.map((p) => {
            const model = `${m.brand} ${m.designation}`.trim();
            return {
              key: p.id,
              code: p.code,
              names: { de: p.name, en: p.name_en || p.name, pl: p.name_pl || p.name },
              model,
              search: `${p.code ?? ''} ${p.name} ${p.name_en ?? ''} ${p.name_pl ?? ''} ${model}`.toLowerCase(),
            };
          })
        )
      ),
    [categories]
  );

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const words = q.split(/\s+/);
    return catalogParts.filter((p) => words.every((w) => p.search.includes(w)) && !selected.some((s) => s.key === p.key)).slice(0, 8);
  }, [query, catalogParts, selected]);

  const fields = TEMPLATES[template].fields;
  const parts: ReplyPart[] = selected.map((s) =>
    'free' in s ? { name: s.free } : { code: s.code, name: s.names[replyLang], model: s.model }
  );

  const reply = buildReply(
    template,
    { lang: replyLang, salutation, customerName, parts, date: template === 'followup' ? offerDate : date, price, shipping, delivery, payment, tracking, alternative, note, signer },
    (f) => t.fieldNames[f]
  );
  const body = edited ?? reply.body;

  const copy = async (what: 'body' | 'subject') => {
    try {
      await navigator.clipboard.writeText(what === 'body' ? body : reply.subject);
      setCopied(what);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      /* Zwischenablage gesperrt – Text bleibt markierbar */
    }
  };

  const mailto = `mailto:${encodeURIComponent(customerEmail.trim())}?subject=${encodeURIComponent(reply.subject)}&body=${encodeURIComponent(body)}`;

  const addFree = () => {
    const v = freePart.trim();
    if (!v) return;
    setSelected((s) => [...s, { key: `free-${Date.now()}`, free: v }]);
    setFreePart('');
  };

  const quickDates: [string, Date][] = [
    [t.quick.tomorrow, addDays(1)],
    [t.quick.twoDays, addDays(2)],
    [t.quick.monday, nextMonday()],
    [t.quick.week, addDays(7)],
  ];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] gap-6 items-start">
      {/* Eingaben */}
      <div className="space-y-6 min-w-0">
        <p className="text-sm text-gray-600">{t.intro}</p>

        <Section title={t.step1}>
          <div className="flex flex-wrap gap-2">
            {LANGS.map((l) => (
              <Button
                key={l.id}
                size="sm"
                variant={replyLang === l.id ? 'solid' : 'flat'}
                color={replyLang === l.id ? 'primary' : 'default'}
                onClick={() => setReplyLang(l.id)}
              >
                {l.label}
              </Button>
            ))}
          </div>
        </Section>

        <Section title={t.step2}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {TEMPLATE_ORDER.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setTemplate(id)}
                className={`text-left rounded-lg border-2 px-3 py-2 transition-colors ${
                  template === id ? 'border-primary bg-primary-50' : 'border-gray-200 bg-white hover:border-gray-300'
                }`}
              >
                <span className="block font-semibold text-secondary text-sm">{t.templates[id][0]}</span>
                <span className="block text-xs text-gray-500">{t.templates[id][1]}</span>
              </button>
            ))}
          </div>
        </Section>

        <Section title={t.step3}>
          <div className="space-y-4">
            <div>
              <p className="text-sm text-gray-600 mb-1">{t.salutation}</p>
              <div className="flex gap-2">
                {(['mr', 'ms', 'none'] as Salutation[]).map((s) => (
                  <Button
                    key={s}
                    size="sm"
                    variant={salutation === s ? 'solid' : 'flat'}
                    color={salutation === s ? 'secondary' : 'default'}
                    onClick={() => setSalutation(s)}
                  >
                    {t.sal[s]}
                  </Button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input label={t.customerName} placeholder={t.customerNamePh} value={customerName} onValueChange={setCustomerName} />
              <Input label={t.customerEmail} type="email" value={customerEmail} onValueChange={setCustomerEmail} />
            </div>

            {fields.includes('parts') && (
              <div>
                <p className="text-sm text-gray-600 mb-1">{t.parts}</p>
                {selected.length > 0 && (
                  <div className="flex flex-wrap gap-2 mb-2">
                    {selected.map((s) => (
                      <Chip
                        key={s.key}
                        variant="flat"
                        color="secondary"
                        onClose={() => setSelected((all) => all.filter((x) => x.key !== s.key))}
                      >
                        {'free' in s ? s.free : `${s.code ? s.code + ' ' : ''}${s.names[replyLang]} · ${s.model}`}
                      </Chip>
                    ))}
                  </div>
                )}
                <Input
                  placeholder={t.partsSearch}
                  value={query}
                  onValueChange={setQuery}
                  startContent={<Search size={16} className="text-gray-400" />}
                  isClearable
                  onClear={() => setQuery('')}
                />
                {query.trim() && (
                  <div className="border rounded-lg mt-1 bg-white divide-y max-h-64 overflow-y-auto">
                    {matches.length === 0 && <p className="text-sm text-gray-500 p-2">{t.noMatch}</p>}
                    {matches.map((p) => (
                      <button
                        key={p.key}
                        type="button"
                        className="w-full text-left px-3 py-2 text-sm hover:bg-gray-50 flex gap-2"
                        onClick={() => {
                          setSelected((s) => [...s, p]);
                          setQuery('');
                        }}
                      >
                        <span className="font-mono text-primary shrink-0">{p.code}</span>
                        <span className="min-w-0">
                          <span className="font-medium">{p.names[lang === 'pl' ? 'pl' : 'de']}</span>
                          <span className="text-gray-500"> · {p.model}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex gap-2 mt-2">
                  <Input
                    size="sm"
                    placeholder={t.partsFree}
                    value={freePart}
                    onValueChange={setFreePart}
                    onKeyDown={(e) => e.key === 'Enter' && addFree()}
                  />
                  <Button size="sm" variant="flat" startContent={<Plus size={14} />} onClick={addFree} isDisabled={!freePart.trim()}>
                    {t.add}
                  </Button>
                </div>
              </div>
            )}

            {fields.includes('date') && (
              <div>
                <Input
                  type="date"
                  label={t.date[template]}
                  value={template === 'followup' ? offerDate : date}
                  onValueChange={template === 'followup' ? setOfferDate : setDate}
                />
                {template === 'confirm' && (
                  <div className="flex flex-wrap gap-2 mt-2">
                    {quickDates.map(([label, d]) => (
                      <Button key={label} size="sm" variant={date === iso(d) ? 'solid' : 'flat'} onClick={() => setDate(iso(d))}>
                        {label}
                      </Button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {fields.includes('price') && (
                <Input label={template === 'payment' ? t.priceTotal : t.price} placeholder={t.pricePh} value={price} onValueChange={setPrice} />
              )}
              {fields.includes('shipping') && (
                <Input label={t.shipping} placeholder={t.shippingPh} value={shipping} onValueChange={setShipping} />
              )}
              {fields.includes('delivery') && (
                <Input label={t.delivery} placeholder={t.deliveryPh} value={delivery} onValueChange={setDelivery} />
              )}
              {fields.includes('tracking') && <Input label={t.tracking} value={tracking} onValueChange={setTracking} />}
            </div>
            {fields.includes('payment') && (
              <Textarea label={t.payment} placeholder={t.paymentPh} value={payment} onValueChange={setPayment} minRows={3} />
            )}
            {fields.includes('alternative') && (
              <Textarea label={t.alternative} placeholder={t.alternativePh} value={alternative} onValueChange={setAlternative} minRows={2} />
            )}
            <p className="text-xs text-gray-500">{t.freeTextHint}</p>
            <Textarea label={t.note} placeholder={t.notePh} value={note} onValueChange={setNote} minRows={2} />
            <Input label={t.signer} value={signer} onValueChange={setSigner} />
          </div>
        </Section>
      </div>

      {/* Ergebnis */}
      <div className="space-y-4 min-w-0 xl:sticky xl:top-28">
        <Card className="shadow-md">
          <CardBody className="p-5 space-y-4">
            <h3 className="font-bold text-secondary">{t.preview}</h3>

            {reply.missing.length > 0 && !edited && (
              <div className="flex items-start gap-2 text-sm bg-warning-50 text-warning-800 rounded-lg p-3">
                <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                <span>
                  {t.missing} <b>{reply.missing.map((f) => t.fieldNames[f]).join(', ')}</b>
                </span>
              </div>
            )}

            <div>
              <p className="text-xs text-gray-500 mb-1">{t.subject}</p>
              <div className="flex gap-2 items-center">
                <p className="flex-1 min-w-0 font-medium text-sm bg-gray-50 border rounded-lg px-3 py-2">{reply.subject}</p>
                <Button size="sm" variant="flat" isIconOnly aria-label={t.copySubject} onClick={() => copy('subject')}>
                  {copied === 'subject' ? <Check size={16} /> : <Copy size={16} />}
                </Button>
              </div>
            </div>

            {edited !== null && (
              <div className="flex items-start gap-2 text-xs bg-gray-50 text-gray-600 rounded-lg p-3">
                <span className="flex-1">{t.edited}</span>
                <Button size="sm" variant="flat" startContent={<RotateCcw size={14} />} onClick={() => setEdited(null)}>
                  {t.regenerate}
                </Button>
              </div>
            )}

            <textarea
              value={body}
              onChange={(e) => setEdited(e.target.value)}
              className="w-full min-h-[420px] border rounded-lg p-3 text-sm leading-relaxed font-sans text-gray-800 focus:outline-none focus:ring-2 focus:ring-primary"
              spellCheck
            />

            <div className="flex flex-wrap gap-2">
              <Button color="primary" startContent={copied === 'body' ? <Check size={16} /> : <Copy size={16} />} onClick={() => copy('body')}>
                {copied === 'body' ? t.copied : t.copy}
              </Button>
              <Button as="a" href={mailto} variant="flat" startContent={<Mail size={16} />}>
                {t.openMail}
              </Button>
              {customerName && (
                <Button variant="light" size="sm" startContent={<X size={14} />} onClick={() => {
                  setCustomerName('');
                  setCustomerEmail('');
                  setSelected([]);
                  setPrice('');
                  setShipping('');
                  setDelivery('');
                  setTracking('');
                  setAlternative('');
                  setNote('');
                  setEdited(null);
                }}>
                  {lang === 'pl' ? 'Wyczyść' : 'Leeren'}
                </Button>
              )}
            </div>
          </CardBody>
        </Card>

        <Card className="shadow-sm bg-secondary-50/40">
          <CardBody className="p-4">
            <p className="font-semibold text-secondary text-sm mb-2">{t.tips}</p>
            <ul className="text-xs text-gray-600 space-y-1 list-disc pl-4">
              {t.tipList.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Card className="shadow-md">
      <CardBody className="p-5">
        <h3 className="font-bold text-secondary mb-3">{title}</h3>
        {children}
      </CardBody>
    </Card>
  );
}
