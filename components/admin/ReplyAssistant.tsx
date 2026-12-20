'use client';

import { useEffect, useMemo, useState } from 'react';
import { Button, Chip, Input, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Textarea } from '@nextui-org/react';
import { AlertTriangle, Check, Plus, Search } from 'lucide-react';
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
  type TemplateOverrides,
} from '@/lib/reply-templates';
import type { StatsLang } from './stats-i18n';

/** Admin → Nachrichten → „Vorlage“: Vorlage wählen, Angaben eintragen, Text in die Antwort übernehmen. */

export const PAYMENT_KEY = 'admin-reply-payment';

export const TEMPLATE_NAMES: Record<StatsLang, Record<TemplateId, [string, string]>> = {
  de: {
    confirm: ['Anfrage erhalten', 'Danke + „wir melden uns bis …“'],
    offer: ['Angebot: Teil verfügbar', 'Preis, Versand, Lieferzeit'],
    manufacture: ['Nicht auf Lager – wird gefertigt', 'Lieferzeit und Preis für die Fertigung'],
    questions: ['Rückfragen zum Motor', 'Motortyp, verbaute Teile, Einsatzzweck'],
    unavailable: ['Leider nicht lieferbar', 'Höfliche Absage, optional mit Alternative'],
    payment: ['Bestellung + Zahlungsdaten', 'Betrag und Bankverbindung'],
    shipped: ['Ware versandt', 'Mit Sendungsnummer'],
    followup: ['Nachfassen', 'Nachfrage zu einem Angebot'],
  },
  pl: {
    confirm: ['Potwierdzenie zapytania', 'Podziękowanie + „odezwiemy się do …”'],
    offer: ['Oferta: część dostępna', 'Cena, wysyłka, czas dostawy'],
    manufacture: ['Brak na stanie – wykonamy', 'Czas realizacji i cena wykonania'],
    questions: ['Pytania o silnik', 'Typ silnika, zamontowane części, przeznaczenie'],
    unavailable: ['Niestety niedostępne', 'Uprzejma odmowa, opcjonalnie z alternatywą'],
    payment: ['Zamówienie + dane do płatności', 'Kwota i numer konta'],
    shipped: ['Towar wysłany', 'Z numerem przesyłki'],
    followup: ['Przypomnienie', 'Pytanie o wysłaną ofertę'],
  },
};

const UI = {
  de: {
    title: 'Antwort aus Vorlage',
    step1: '1. Vorlage wählen',
    step2: '2. Angaben eintragen',
    langLabel: 'Sprache des Kunden',
    salutation: 'Anrede',
    sal: { mr: 'Herr', ms: 'Frau', none: 'Neutral' } as Record<Salutation, string>,
    customerName: 'Name des Kunden',
    customerNamePh: 'z. B. Thomas Müller',
    parts: 'Teile',
    partsSearch: 'Teil im Katalog suchen (Nummer oder Name) …',
    partsFree: 'Oder Teil frei eingeben',
    add: 'Hinzufügen',
    noMatch: 'Kein Teil gefunden – unten frei eingeben.',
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
    freeTextHint: 'Freie Angaben (Preis, Lieferzeit, Zusatz …) bitte in der Sprache des Kunden schreiben – sie werden wörtlich übernommen.',
    preview: 'Vorschau',
    subject: 'Betreff',
    missing: 'Noch ausfüllen:',
    customized: 'geändert',
    editHint: 'Vorlagentexte selbst ändern: oben im Tab „Vorlagen“.',
    cancel: 'Abbrechen',
    insert: 'In Nachricht übernehmen',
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
    title: 'Odpowiedź z szablonu',
    step1: '1. Wybierz szablon',
    step2: '2. Uzupełnij dane',
    langLabel: 'Język klienta',
    salutation: 'Zwrot',
    sal: { mr: 'Pan', ms: 'Pani', none: 'Neutralnie' },
    customerName: 'Imię i nazwisko klienta',
    customerNamePh: 'np. Thomas Müller',
    parts: 'Części',
    partsSearch: 'Szukaj części w katalogu (numer lub nazwa) …',
    partsFree: 'Albo wpisz część ręcznie',
    add: 'Dodaj',
    noMatch: 'Nie znaleziono części – wpisz ją ręcznie poniżej.',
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
    freeTextHint: 'Dane wpisywane ręcznie (cena, czas dostawy, dopisek …) prosimy pisać w języku klienta – zostaną przeniesione dosłownie.',
    preview: 'Podgląd',
    subject: 'Temat',
    missing: 'Do uzupełnienia:',
    customized: 'zmieniony',
    editHint: 'Same teksty szablonów zmienisz u góry w zakładce „Szablony”.',
    cancel: 'Anuluj',
    insert: 'Wstaw do wiadomości',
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

export const LANGS: { id: ReplyLang; label: string }[] = [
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

export default function ReplyAssistant({
  categories,
  lang,
  initialReplyLang,
  initialName,
  overrides,
  onClose,
  onInsert,
}: {
  categories: Category[];
  lang: StatsLang;
  initialReplyLang: ReplyLang;
  initialName: string;
  overrides: TemplateOverrides;
  onClose: () => void;
  /** Text ohne Unterschrift (die hängt das Postfach selbst an) und Sprache der Antwort */
  onInsert: (subject: string, body: string, replyLang: ReplyLang) => void;
}) {
  const t = UI[lang];
  const names = TEMPLATE_NAMES[lang];
  const [replyLang, setReplyLang] = useState<ReplyLang>(initialReplyLang);
  const [template, setTemplate] = useState<TemplateId>('confirm');
  const [salutation, setSalutation] = useState<Salutation>('none');
  const [customerName, setCustomerName] = useState(initialName);
  const [selected, setSelected] = useState<(CatalogPart | { key: string; free: string })[]>([]);
  const [query, setQuery] = useState('');
  const [freePart, setFreePart] = useState('');
  const [date, setDate] = useState(iso(addWorkdays(2)));
  // Beim Nachfassen ist es das Datum des früheren Angebots – eigenes Feld, standardmäßig leer
  const [offerDate, setOfferDate] = useState('');
  const [price, setPrice] = useState('');
  const [shipping, setShipping] = useState('');
  const [delivery, setDelivery] = useState('');
  // Bankverbindung merkt sich der Browser
  const [payment, setPayment] = useState(() => (typeof window === 'undefined' ? '' : localStorage.getItem(PAYMENT_KEY) ?? ''));
  const [tracking, setTracking] = useState('');
  const [alternative, setAlternative] = useState('');
  const [note, setNote] = useState('');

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
    { lang: replyLang, salutation, customerName, parts, date: template === 'followup' ? offerDate : date, price, shipping, delivery, payment, tracking, alternative, note, signer: '' },
    (f) => t.fieldNames[f],
    { signature: false, overrides }
  );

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
    <Modal isOpen onClose={onClose} size="5xl" scrollBehavior="inside" placement="center">
      <ModalContent>
        <ModalHeader className="text-secondary">{t.title}</ModalHeader>
        <ModalBody>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
            {/* Eingaben */}
            <div className="space-y-5 min-w-0">
              <div>
                <p className="font-semibold text-secondary text-sm mb-2">{t.step1}</p>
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
                      <span className="flex items-center gap-1 font-semibold text-secondary text-sm">
                        {names[id][0]}
                        {overrides[id]?.[replyLang] && (
                          <Chip size="sm" variant="flat" color="warning" className="h-4 text-[10px]">
                            {t.customized}
                          </Chip>
                        )}
                      </span>
                      <span className="block text-xs text-gray-500">{names[id][1]}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <p className="font-semibold text-secondary text-sm">{t.step2}</p>
                <div>
                  <p className="text-sm text-gray-600 mb-1">{t.langLabel}</p>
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
                </div>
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
                <Input label={t.customerName} placeholder={t.customerNamePh} value={customerName} onValueChange={setCustomerName} />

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
                  {fields.includes('shipping') && <Input label={t.shipping} placeholder={t.shippingPh} value={shipping} onValueChange={setShipping} />}
                  {fields.includes('delivery') && <Input label={t.delivery} placeholder={t.deliveryPh} value={delivery} onValueChange={setDelivery} />}
                  {fields.includes('tracking') && <Input label={t.tracking} value={tracking} onValueChange={setTracking} />}
                </div>
                {fields.includes('payment') && (
                  <Textarea label={t.payment} placeholder={t.paymentPh} value={payment} onValueChange={setPayment} minRows={3} />
                )}
                {fields.includes('alternative') && (
                  <Textarea label={t.alternative} placeholder={t.alternativePh} value={alternative} onValueChange={setAlternative} minRows={2} />
                )}
                <Textarea label={t.note} placeholder={t.notePh} value={note} onValueChange={setNote} minRows={2} />
                <p className="text-xs text-gray-500">{t.freeTextHint}</p>
              </div>
            </div>

            {/* Vorschau */}
            <div className="space-y-3 min-w-0 lg:sticky lg:top-0">
              <p className="font-semibold text-secondary text-sm">{t.preview}</p>
              {reply.missing.length > 0 && (
                <div className="flex items-start gap-2 text-sm bg-warning-50 text-warning-800 rounded-lg p-3">
                  <AlertTriangle size={16} className="mt-0.5 shrink-0" />
                  <span>
                    {t.missing} <b>{reply.missing.map((f) => t.fieldNames[f]).join(', ')}</b>
                  </span>
                </div>
              )}
              <div>
                <p className="text-xs text-gray-500 mb-1">{t.subject}</p>
                <p className="font-medium text-sm bg-gray-50 border rounded-lg px-3 py-2">{reply.subject}</p>
              </div>
              <div className="whitespace-pre-wrap text-sm leading-relaxed text-gray-800 bg-gray-50 border rounded-lg p-3 min-h-[300px]">{reply.body}</div>
              <p className="text-xs text-gray-500">{t.editHint}</p>
            </div>
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="flat" onClick={onClose}>
            {t.cancel}
          </Button>
          <Button color="primary" startContent={<Check size={16} />} onClick={() => onInsert(reply.subject, reply.body, replyLang)}>
            {t.insert}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
