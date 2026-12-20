import { contactInfo } from './contact-info';
import { SITE_URL } from './site';

/**
 * Antwortvorlagen für Kundenanfragen (Admin → Antworten).
 * Jede Vorlage gibt es in der Sprache des Kunden: Deutsch, Englisch, Polnisch.
 * Fehlt eine Angabe, erscheint ein Platzhalter in eckigen Klammern und die Angabe wird als „fehlt“ gemeldet.
 */

export type ReplyLang = 'de' | 'en' | 'pl';
export type Salutation = 'mr' | 'ms' | 'none';
export type ReplyField = 'parts' | 'date' | 'price' | 'shipping' | 'delivery' | 'payment' | 'tracking' | 'alternative';

export interface ReplyPart {
  code?: string;
  name: string; // schon in der Sprache des Kunden
  model?: string;
}

export interface ReplyInput {
  lang: ReplyLang;
  salutation: Salutation;
  customerName: string;
  parts: ReplyPart[];
  date: string; // yyyy-mm-dd
  price: string;
  shipping: string;
  delivery: string;
  payment: string;
  tracking: string;
  alternative: string;
  note: string;
  signer: string;
}

export type TemplateId = 'confirm' | 'offer' | 'manufacture' | 'questions' | 'unavailable' | 'payment' | 'shipped' | 'followup';

interface Ctx {
  greeting: string;
  partsList: string;
  hasParts: boolean;
  /** Datum als Termin („Montag, 22.12.2026“; polnisch im Akkusativ: „środę, 24.12.2026“) */
  date: string;
  /** reines Datum „22.12.2026“ */
  dateShort: string;
  v: (field: ReplyField) => string;
  has: (field: ReplyField) => boolean;
  note: string;
  /** Polnisch: Anrede-Formen für Pan / Pani / Państwo */
  gen: string;
  dat: string;
}

/** Teile: 1 Zeile je Teil */
function formatParts(parts: ReplyPart[]) {
  return parts.map((p) => `– ${p.code ? p.code + ' ' : ''}${p.name}${p.model ? ` (${p.model})` : ''}`).join('\n');
}

const WEEKDAY_PL_ACC = ['niedzielę', 'poniedziałek', 'wtorek', 'środę', 'czwartek', 'piątek', 'sobotę'];

function formatDate(iso: string, lang: ReplyLang) {
  if (!iso) return { date: '', dateShort: '' };
  const d = new Date(iso + 'T12:00:00');
  const short = d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
  if (lang === 'pl') return { date: `${WEEKDAY_PL_ACC[d.getDay()]}, ${short}`, dateShort: short };
  if (lang === 'en')
    return {
      date: d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
      dateShort: d.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
    };
  return { date: `${d.toLocaleDateString('de-DE', { weekday: 'long' })}, ${short}`, dateShort: short };
}

function greeting(lang: ReplyLang, salutation: Salutation, name: string) {
  const full = name.trim();
  const last = full.split(/\s+/).pop() ?? '';
  if (lang === 'de') {
    if (salutation === 'mr' && last) return `Sehr geehrter Herr ${last},`;
    if (salutation === 'ms' && last) return `Sehr geehrte Frau ${last},`;
    return full ? `Guten Tag ${full},` : 'Sehr geehrte Damen und Herren,';
  }
  if (lang === 'en') {
    if (salutation === 'mr' && last) return `Dear Mr ${last},`;
    if (salutation === 'ms' && last) return `Dear Ms ${last},`;
    return full ? `Dear ${full},` : 'Dear Sir or Madam,';
  }
  // Polnisch: in der Anrede ohne Nachnamen üblich
  if (salutation === 'mr') return 'Szanowny Panie,';
  if (salutation === 'ms') return 'Szanowna Pani,';
  return full ? 'Dzień dobry,' : 'Szanowni Państwo,';
}

const SIGNATURE_CLOSING: Record<ReplyLang, string> = {
  de: 'Mit freundlichen Grüßen',
  en: 'Kind regards',
  pl: 'Z poważaniem',
};

export function replySignature(lang: ReplyLang, signer: string) {
  const phones = contactInfo.phones.map((p) => `${p.number} (${p.label})`).join(' · ');
  const tel = lang === 'de' ? 'Tel.' : lang === 'en' ? 'Phone' : 'Tel.';
  return [
    SIGNATURE_CLOSING[lang],
    '',
    signer.trim() || contactInfo.owner,
    contactInfo.businessName,
    `${tel}: ${phones}`,
    `E-Mail: ${contactInfo.email}`,
    SITE_URL.replace('https://', 'www.'),
  ].join('\n');
}

/** Absätze zusammenfügen, leere weglassen */
const join = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join('\n\n');

interface TemplateDef {
  fields: ReplyField[];
  /** Pflichtangaben – ohne sie bleibt ein Platzhalter stehen */
  required: ReplyField[];
  subject: Record<ReplyLang, (c: Ctx) => string>;
  body: Record<ReplyLang, (c: Ctx) => string>;
}

export const TEMPLATES: Record<TemplateId, TemplateDef> = {
  // 1) Anfrage erhalten – Rückmeldung bis zu einem Termin
  confirm: {
    fields: ['parts', 'date'],
    required: ['date'],
    subject: {
      de: () => 'Ihre Anfrage bei Tornado Racing Moto',
      en: () => 'Your enquiry at Tornado Racing Moto',
      pl: () => 'Zapytanie do Tornado Racing Moto',
    },
    body: {
      de: (c) =>
        join(
          `${c.greeting}\nvielen Dank für Ihre Anfrage und Ihr Interesse an unseren Produkten.`,
          c.hasParts && `Sie haben sich nach folgenden Teilen erkundigt:\n${c.partsList}`,
          `Wir prüfen derzeit die Verfügbarkeit und alle Details für Sie und melden uns spätestens am ${c.v('date')}, mit einer verbindlichen Auskunft bei Ihnen.`,
          c.note,
          'Bei Fragen erreichen Sie uns jederzeit per E-Mail oder telefonisch.'
        ),
      en: (c) =>
        join(
          `${c.greeting}\nThank you for your enquiry and your interest in our products.`,
          c.hasParts && `You asked about the following parts:\n${c.partsList}`,
          `We are currently checking availability and all details for you and will get back to you with a definite answer by ${c.v('date')}.`,
          c.note,
          'If you have any questions in the meantime, please feel free to contact us by email or phone.'
        ),
      pl: (c) =>
        join(
          `${c.greeting}\nDziękujemy za ${c.gen} zapytanie oraz zainteresowanie naszymi produktami.`,
          c.hasParts && `Zapytanie dotyczy następujących części:\n${c.partsList}`,
          `Obecnie sprawdzamy dostępność oraz wszystkie szczegóły. Odezwiemy się do ${c.gen} z wiążącą informacją najpóźniej w ${c.v('date')}.`,
          c.note,
          'W razie pytań pozostajemy do dyspozycji mailowo i telefonicznie.'
        ),
    },
  },

  // 2) Teil verfügbar – Angebot
  offer: {
    fields: ['parts', 'price', 'shipping', 'delivery'],
    required: ['parts', 'price', 'shipping', 'delivery'],
    subject: {
      de: () => 'Unser Angebot – Tornado Racing Moto',
      en: () => 'Our offer – Tornado Racing Moto',
      pl: () => 'Nasza oferta – Tornado Racing Moto',
    },
    body: {
      de: (c) =>
        join(
          `${c.greeting}\nvielen Dank für Ihre Anfrage. Gerne bestätigen wir Ihnen, dass folgende Teile verfügbar sind:\n${c.v('parts')}`,
          `Unser Angebot:\nPreis: ${c.v('price')}\nVersand: ${c.v('shipping')}\nLieferzeit: ${c.v('delivery')}`,
          c.note,
          'Wenn Sie das Angebot annehmen möchten, genügt eine kurze Antwort auf diese E-Mail. Anschließend senden wir Ihnen die Zahlungsinformationen und versenden die Ware umgehend nach Zahlungseingang.'
        ),
      en: (c) =>
        join(
          `${c.greeting}\nThank you for your enquiry. We are pleased to confirm that the following parts are available:\n${c.v('parts')}`,
          `Our offer:\nPrice: ${c.v('price')}\nShipping: ${c.v('shipping')}\nDelivery time: ${c.v('delivery')}`,
          c.note,
          'If you would like to accept this offer, simply reply to this email. We will then send you the payment details and dispatch the goods as soon as payment has been received.'
        ),
      pl: (c) =>
        join(
          `${c.greeting}\nDziękujemy za zapytanie. Z przyjemnością potwierdzamy, że następujące części są dostępne:\n${c.v('parts')}`,
          `Nasza oferta:\nCena: ${c.v('price')}\nWysyłka: ${c.v('shipping')}\nCzas dostawy: ${c.v('delivery')}`,
          c.note,
          `Aby przyjąć ofertę, wystarczy krótka odpowiedź na tę wiadomość. Następnie prześlemy ${c.dat} dane do płatności, a towar wyślemy niezwłocznie po zaksięgowaniu wpłaty.`
        ),
    },
  },

  // 3) Nicht auf Lager – wird gefertigt
  manufacture: {
    fields: ['parts', 'delivery', 'price'],
    required: ['parts', 'delivery', 'price'],
    subject: {
      de: () => 'Ihre Anfrage – Fertigung auf Bestellung',
      en: () => 'Your enquiry – made to order',
      pl: () => 'Zapytanie – wykonanie na zamówienie',
    },
    body: {
      de: (c) =>
        join(
          `${c.greeting}\nvielen Dank für Ihre Anfrage. Die folgenden Teile haben wir derzeit nicht vorrätig:\n${c.v('parts')}`,
          `Wir können sie jedoch gerne für Sie fertigen. Die voraussichtliche Lieferzeit beträgt ${c.v('delivery')}, der Preis liegt bei ${c.v('price')}.`,
          c.note,
          'Geben Sie uns bitte kurz Bescheid, ob wir den Auftrag für Sie einplanen dürfen.'
        ),
      en: (c) =>
        join(
          `${c.greeting}\nThank you for your enquiry. The following parts are currently not in stock:\n${c.v('parts')}`,
          `However, we would be happy to manufacture them for you. The estimated delivery time is ${c.v('delivery')} and the price is ${c.v('price')}.`,
          c.note,
          'Please let us know whether you would like us to schedule the order for you.'
        ),
      pl: (c) =>
        join(
          `${c.greeting}\nDziękujemy za zapytanie. Następujących części nie mamy obecnie na stanie:\n${c.v('parts')}`,
          `Chętnie jednak wykonamy je na zamówienie. Przewidywany czas realizacji wynosi ${c.v('delivery')}, a cena ${c.v('price')}.`,
          c.note,
          'Prosimy o krótką informację, czy mamy zaplanować realizację zamówienia.'
        ),
    },
  },

  // 4) Rückfragen zum Motor
  questions: {
    fields: ['parts'],
    required: [],
    subject: {
      de: () => 'Rückfrage zu Ihrer Anfrage',
      en: () => 'A few questions about your enquiry',
      pl: () => 'Pytania dotyczące zapytania',
    },
    body: {
      de: (c) =>
        join(
          `${c.greeting}\nvielen Dank für Ihre Anfrage${c.hasParts ? ` zu folgenden Teilen:\n${c.partsList}` : '.'}`,
          'Damit wir Ihnen genau das passende Teil anbieten können, benötigen wir noch einige Angaben:',
          '1. Motortyp und Baujahr (z. B. Jawa, GM)\n2. Welche Teile sind derzeit verbaut?\n3. Einsatzzweck (Rennen, Training, Juniorenklasse …)\n4. Gerne auch Fotos oder die Nummer des vorhandenen Teils',
          c.note,
          'Sobald uns diese Informationen vorliegen, erhalten Sie umgehend ein Angebot von uns.'
        ),
      en: (c) =>
        join(
          `${c.greeting}\nThank you for your enquiry${c.hasParts ? ` about the following parts:\n${c.partsList}` : '.'}`,
          'So that we can offer you exactly the right part, we need a few more details:',
          '1. Engine type and year (e.g. Jawa, GM)\n2. Which parts are currently fitted?\n3. Intended use (racing, training, junior class …)\n4. Photos or the number of the existing part would also be helpful',
          c.note,
          'As soon as we have this information, we will send you an offer straight away.'
        ),
      pl: (c) =>
        join(
          `${c.greeting}\nDziękujemy za zapytanie${c.hasParts ? ` dotyczące następujących części:\n${c.partsList}` : '.'}`,
          'Aby zaproponować dokładnie pasującą część, potrzebujemy jeszcze kilku informacji:',
          '1. Typ silnika i rocznik (np. Jawa, GM)\n2. Jakie części są obecnie zamontowane?\n3. Przeznaczenie (zawody, treningi, klasa juniorska …)\n4. Mile widziane zdjęcia lub numer obecnie używanej części',
          c.note,
          'Po otrzymaniu tych informacji niezwłocznie prześlemy ofertę.'
        ),
    },
  },

  // 5) Leider nicht lieferbar – ggf. Alternative
  unavailable: {
    fields: ['parts', 'alternative'],
    required: ['parts'],
    subject: {
      de: () => 'Ihre Anfrage bei Tornado Racing Moto',
      en: () => 'Your enquiry at Tornado Racing Moto',
      pl: () => 'Zapytanie do Tornado Racing Moto',
    },
    body: {
      de: (c) =>
        join(
          `${c.greeting}\nvielen Dank für Ihr Interesse. Leider können wir die folgenden Teile derzeit nicht liefern:\n${c.v('parts')}`,
          c.has('alternative') && `Als Alternative können wir Ihnen Folgendes anbieten:\n${c.v('alternative')}`,
          c.note,
          c.has('alternative')
            ? 'Wenn die Alternative für Sie in Frage kommt, senden wir Ihnen gerne ein Angebot.'
            : 'Wir bedauern, Ihnen keine bessere Nachricht geben zu können, und helfen Ihnen gerne bei einer anderen Gelegenheit weiter.'
        ),
      en: (c) =>
        join(
          `${c.greeting}\nThank you for your interest. Unfortunately, we are currently unable to supply the following parts:\n${c.v('parts')}`,
          c.has('alternative') && `As an alternative, we can offer you the following:\n${c.v('alternative')}`,
          c.note,
          c.has('alternative')
            ? 'If the alternative is of interest to you, we will be happy to send you an offer.'
            : 'We are sorry not to have better news for you and would be glad to help you on another occasion.'
        ),
      pl: (c) =>
        join(
          `${c.greeting}\nDziękujemy za zainteresowanie. Niestety obecnie nie możemy dostarczyć następujących części:\n${c.v('parts')}`,
          c.has('alternative') && `Jako alternatywę możemy zaproponować:\n${c.v('alternative')}`,
          c.note,
          c.has('alternative')
            ? `Jeśli alternatywa jest interesująca, chętnie prześlemy ${c.dat} ofertę.`
            : 'Przykro nam, że nie mamy lepszych wiadomości, i chętnie pomożemy przy innej okazji.'
        ),
    },
  },

  // 6) Bestellung bestätigt – Zahlungsinformationen
  payment: {
    fields: ['parts', 'price', 'payment', 'delivery'],
    required: ['price', 'payment'],
    subject: {
      de: () => 'Bestellbestätigung und Zahlungsinformationen',
      en: () => 'Order confirmation and payment details',
      pl: () => 'Potwierdzenie zamówienia i dane do płatności',
    },
    body: {
      de: (c) =>
        join(
          `${c.greeting}\nvielen Dank für Ihre Bestellung! Hiermit bestätigen wir${c.hasParts ? `:\n${c.partsList}` : ' Ihren Auftrag.'}`,
          `Gesamtbetrag: ${c.v('price')}`,
          `Bitte überweisen Sie den Betrag auf folgendes Konto:\n${c.v('payment')}\nAls Verwendungszweck geben Sie bitte Ihren Namen an.`,
          `Nach Zahlungseingang versenden wir die Ware umgehend${c.has('delivery') ? ` – die Lieferzeit beträgt ${c.v('delivery')}` : ''}.`,
          c.note
        ),
      en: (c) =>
        join(
          `${c.greeting}\nThank you for your order! We hereby confirm${c.hasParts ? ':\n' + c.partsList : ' your order.'}`,
          `Total amount: ${c.v('price')}`,
          `Please transfer the amount to the following account:\n${c.v('payment')}\nPlease state your name as the payment reference.`,
          `We will dispatch the goods as soon as payment has been received${c.has('delivery') ? ` – the delivery time is ${c.v('delivery')}` : ''}.`,
          c.note
        ),
      pl: (c) =>
        join(
          `${c.greeting}\nDziękujemy za zamówienie! Niniejszym potwierdzamy${c.hasParts ? ':\n' + c.partsList : ' realizację zamówienia.'}`,
          `Kwota całkowita: ${c.v('price')}`,
          `Prosimy o przelew na następujące konto:\n${c.v('payment')}\nW tytule przelewu prosimy podać imię i nazwisko.`,
          `Towar wyślemy niezwłocznie po zaksięgowaniu wpłaty${c.has('delivery') ? ` – czas dostawy wynosi ${c.v('delivery')}` : ''}.`,
          c.note
        ),
    },
  },

  // 7) Ware versandt
  shipped: {
    fields: ['parts', 'tracking'],
    required: [],
    subject: {
      de: () => 'Ihre Bestellung ist unterwegs',
      en: () => 'Your order is on its way',
      pl: () => 'Zamówienie zostało wysłane',
    },
    body: {
      de: (c) =>
        join(
          `${c.greeting}\nwir freuen uns, Ihnen mitzuteilen, dass Ihre Bestellung versandt wurde${c.hasParts ? `:\n${c.partsList}` : '.'}`,
          c.has('tracking') && `Sendungsnummer: ${c.v('tracking')}`,
          c.note,
          'Wir wünschen Ihnen viel Erfolg mit den neuen Teilen und stehen Ihnen bei Fragen jederzeit gerne zur Verfügung.'
        ),
      en: (c) =>
        join(
          `${c.greeting}\nWe are pleased to let you know that your order has been dispatched${c.hasParts ? `:\n${c.partsList}` : '.'}`,
          c.has('tracking') && `Tracking number: ${c.v('tracking')}`,
          c.note,
          'We wish you every success with your new parts and are always happy to help if you have any questions.'
        ),
      pl: (c) =>
        join(
          `${c.greeting}\nUprzejmie informujemy, że zamówienie zostało wysłane${c.hasParts ? `:\n${c.partsList}` : '.'}`,
          c.has('tracking') && `Numer przesyłki: ${c.v('tracking')}`,
          c.note,
          'Życzymy wielu sukcesów z nowymi częściami. W razie pytań jesteśmy zawsze do dyspozycji.'
        ),
    },
  },

  // 8) Nachfassen nach einem Angebot
  followup: {
    fields: ['parts', 'date'],
    required: [],
    subject: {
      de: () => 'Nachfrage zu unserem Angebot',
      en: () => 'Following up on our offer',
      pl: () => 'Pytanie dotyczące naszej oferty',
    },
    body: {
      de: (c) =>
        join(
          `${c.greeting}\nwir möchten kurz nachfragen, ob Sie unser Angebot${c.dateShort ? ` vom ${c.dateShort}` : ''} erhalten haben${c.hasParts ? `:\n${c.partsList}` : '.'}`,
          c.note,
          'Falls Sie noch Fragen haben oder Anpassungen wünschen, melden Sie sich gerne – wir helfen Ihnen weiter.'
        ),
      en: (c) =>
        join(
          `${c.greeting}\nWe just wanted to check whether you received our offer${c.dateShort ? ` of ${c.dateShort}` : ''}${c.hasParts ? `:\n${c.partsList}` : '.'}`,
          c.note,
          'If you have any questions or would like any changes, please let us know – we are happy to help.'
        ),
      pl: (c) =>
        join(
          `${c.greeting}\nChcielibyśmy zapytać, czy dotarła do ${c.gen} nasza oferta${c.dateShort ? ` z dnia ${c.dateShort}` : ''}${c.hasParts ? `:\n${c.partsList}` : '.'}`,
          c.note,
          'Jeśli pojawiły się pytania lub potrzebne są zmiany, prosimy o kontakt – chętnie pomożemy.'
        ),
    },
  },
};

export const TEMPLATE_ORDER: TemplateId[] = ['confirm', 'offer', 'manufacture', 'questions', 'unavailable', 'payment', 'shipped', 'followup'];

/* ---------- Im Admin geänderte Vorlagen ---------- */

/** Geänderte Vorlage je Vorlage und Kundensprache (fehlt sie, gilt das Original von oben). */
export type TemplateOverrides = Partial<Record<TemplateId, Partial<Record<ReplyLang, { subject: string; body: string }>>>>;

export const isTemplateId = (x: unknown): x is TemplateId => typeof x === 'string' && (TEMPLATE_ORDER as string[]).includes(x);

/** Platzhalter, die man in einer geänderten Vorlage benutzen kann: {anrede}, {teile} … */
export const TOKENS = ['anrede', 'teile', 'datum', 'preis', 'versand', 'lieferzeit', 'zahlungsdaten', 'sendungsnummer', 'alternative', 'zusatz', 'pana', 'panu'] as const;
export type Token = (typeof TOKENS)[number];

const TOKEN_FIELD: Partial<Record<Token, ReplyField>> = {
  teile: 'parts',
  datum: 'date',
  preis: 'price',
  versand: 'shipping',
  lieferzeit: 'delivery',
  zahlungsdaten: 'payment',
  sendungsnummer: 'tracking',
  alternative: 'alternative',
};
const FIELD_TOKEN = Object.fromEntries(Object.entries(TOKEN_FIELD).map(([k, v]) => [v, k])) as Record<ReplyField, Token>;

/** Welche Platzhalter eine Vorlage sinnvoll nutzen kann (für die Knöpfe im Editor). */
export function tokensFor(id: TemplateId): Token[] {
  return ['anrede', ...TEMPLATES[id].fields.map((f) => FIELD_TOKEN[f]), 'zusatz', 'pana', 'panu'];
}

/** Die Original-Vorlage als bearbeitbarer Text mit Platzhaltern. */
export function templateAsText(id: TemplateId, lang: ReplyLang) {
  const tpl = TEMPLATES[id];
  const ctx: Ctx = {
    greeting: '{anrede}',
    partsList: '{teile}',
    hasParts: true,
    date: '{datum}',
    dateShort: '{datum}',
    v: (f) => `{${FIELD_TOKEN[f]}}`,
    has: () => true,
    note: '{zusatz}',
    gen: '{pana}',
    dat: '{panu}',
  };
  return { subject: tpl.subject[lang](ctx), body: markOptional(id, lang, tpl.body[lang](ctx)) };
}

/**
 * Wo das Original je nach Angaben anders formuliert, die Stelle im bearbeitbaren Text
 * als optionales Stück [ … ] markieren – damit liest sich der Text mit und ohne Angabe richtig.
 */
function markOptional(id: TemplateId, lang: ReplyLang, body: string) {
  const L = <T,>(x: Record<ReplyLang, T>) => x[lang];
  switch (id) {
    case 'followup':
      return body.replace(/ (vom|of|z dnia) \{datum\}/, ' [$1 {datum}]');
    case 'questions': {
      const phrase = L({ de: ' zu folgenden Teilen', en: ' about the following parts', pl: ' dotyczące następujących części' });
      return body.replace(`${phrase}:\n{teile}`, `[${phrase}:\n{teile}]`);
    }
    case 'payment': {
      const [plain, withOrder] = L({
        de: ['Hiermit bestätigen wir', 'Hiermit bestätigen wir Ihren Auftrag'],
        en: ['We hereby confirm', 'We hereby confirm your order'],
        pl: ['Niniejszym potwierdzamy', 'Niniejszym potwierdzamy realizację zamówienia'],
      });
      return body.replace(`${plain}:\n{teile}`, `${withOrder}[:\n{teile}]`).replace(/ – ([^\n–]*\{lieferzeit\})/, '[ – $1]');
    }
    case 'unavailable': {
      // Absatz mit Alternative + passender Schluss nur, wenn es eine Alternative gibt; sonst der Bedauern-Satz
      const paras = body.split('\n\n');
      const i = paras.findIndex((p) => p.includes('{alternative}'));
      if (i < 0) return body;
      const altClosing = paras.pop()!;
      const noAltClosing = L({
        de: 'Wir bedauern, Ihnen keine bessere Nachricht geben zu können, und helfen Ihnen gerne bei einer anderen Gelegenheit weiter.',
        en: 'We are sorry not to have better news for you and would be glad to help you on another occasion.',
        pl: 'Przykro nam, że nie mamy lepszych wiadomości, i chętnie pomożemy przy innej okazji.',
      });
      paras[i] = `[${paras[i]}\n\n${altClosing}]`;
      return [...paras, noAltClosing].join('\n\n');
    }
    default:
      return body;
  }
}

/** Nur gültige Einträge übernehmen (Daten kommen vom Server bzw. aus dem Browser). */
export function sanitizeOverrides(raw: unknown): TemplateOverrides {
  const out: TemplateOverrides = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, byLang] of Object.entries(raw as Record<string, unknown>)) {
    if (!isTemplateId(id) || !byLang || typeof byLang !== 'object') continue;
    for (const lang of ['de', 'en', 'pl'] as ReplyLang[]) {
      const t = (byLang as Record<string, unknown>)[lang] as { subject?: unknown; body?: unknown } | undefined;
      if (t && typeof t.subject === 'string' && typeof t.body === 'string' && t.subject.trim() && t.body.trim()) {
        (out[id] ??= {})[lang] = { subject: t.subject.slice(0, 300), body: t.body.slice(0, 10_000) };
      }
    }
  }
  return out;
}

/**
 * Platzhalter in einer geänderten Vorlage füllen. Leere freiwillige Angaben verschwinden sauber:
 * – „[vom {datum}]“: Text in eckigen Klammern fällt weg, wenn ein Platzhalter darin leer ist
 * – eine Zeile, die nur aus leeren Platzhaltern besteht oder nur noch „Bezeichnung:“ ist, fällt weg
 * – steht davor „… folgende Teile:“, wird daraus ein Punkt bzw. der ganze Absatz fällt weg
 */
function fillTokens(src: string, value: (t: Token) => string) {
  const isToken = (k: string) => (TOKENS as readonly string[]).includes(k);
  const fill = (text: string) => text.replace(/\{(\w+)\}/g, (m, k: string) => (isToken(k) ? value(k as Token) : m));
  // 1) optionale Stücke in eckigen Klammern (nur wenn ein Platzhalter darin steht; dürfen über mehrere Zeilen gehen)
  const text = src.replace(/\r\n/g, '\n').replace(/\[([^[\]]*\{\w+\}[^[\]]*)\]/g, (m, inner: string, offset: number, all: string) => {
    const keys = [...inner.matchAll(/\{(\w+)\}/g)].map((x) => x[1]).filter(isToken);
    if (!keys.length) return m;
    if (keys.every((k) => value(k as Token).trim())) return inner;
    // „… Ihre Anfrage[ zu folgenden Teilen: …]“ am Zeilenende → Satz mit Punkt abschließen
    const after = all[offset + m.length];
    const before = all[offset - 1] ?? '';
    return (after === undefined || after === '\n') && /[\p{L}\d]/u.test(before) ? '.' : '';
  });
  // 2) Zeile für Zeile füllen
  const out: string[] = [];
  for (const line of text.split('\n')) {
    let hadEmpty = false;
    for (const [, k] of line.matchAll(/\{(\w+)\}/g)) if (isToken(k) && !value(k as Token).trim()) hadEmpty = true;
    const filled = fill(line)
      .replace(/ {2,}/g, ' ')
      .replace(/ +([.,:;!?])/g, '$1');
    const empty = line.trim() !== '' && (!filled.trim() || (hadEmpty && /^[^:]{1,40}:\s*$/.test(filled)));
    if (empty) {
      const prev = out.length - 1;
      if (prev >= 0 && out[prev].trimEnd().endsWith(':')) {
        // eigener Absatz („Sie haben sich nach folgenden Teilen erkundigt:“) → ganz weg, sonst Punkt statt Doppelpunkt
        if (prev === 0 || out[prev - 1].trim() === '') out.pop();
        else out[prev] = out[prev].trimEnd().replace(/\s*:$/, '.');
      }
      continue;
    }
    out.push(filled);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** Baut Betreff und Text. `placeholder` liefert den Platzhalter für fehlende Angaben (in der Sprache der Admin-Oberfläche). */
export function buildReply(
  id: TemplateId,
  input: ReplyInput,
  placeholder: (f: ReplyField) => string,
  opts: { signature?: boolean; overrides?: TemplateOverrides } = {}
) {
  const tpl = TEMPLATES[id];
  const { date, dateShort } = formatDate(input.date, input.lang);
  const partsList = formatParts(input.parts);
  const values: Record<ReplyField, string> = {
    parts: partsList,
    date,
    price: input.price.trim(),
    shipping: input.shipping.trim(),
    delivery: input.delivery.trim(),
    payment: input.payment.trim(),
    tracking: input.tracking.trim(),
    alternative: input.alternative.trim(),
  };
  const missing = new Set<ReplyField>();
  const v = (f: ReplyField) => {
    if (values[f]) return values[f];
    missing.add(f);
    return `[${placeholder(f)}]`;
  };
  const pl = {
    mr: { gen: 'Pana', dat: 'Panu' },
    ms: { gen: 'Pani', dat: 'Pani' },
    none: { gen: 'Państwa', dat: 'Państwu' },
  }[input.salutation];
  const ctx: Ctx = {
    greeting: greeting(input.lang, input.salutation, input.customerName),
    partsList,
    hasParts: input.parts.length > 0,
    date,
    dateShort,
    v,
    has: (f) => !!values[f],
    note: input.note.trim(),
    gen: pl.gen,
    dat: pl.dat,
  };

  let subject: string;
  let text: string;
  const custom = opts.overrides?.[id]?.[input.lang];
  if (custom) {
    const value = (t: Token): string => {
      if (t === 'anrede') return ctx.greeting;
      if (t === 'zusatz') return ctx.note;
      if (t === 'pana') return pl.gen;
      if (t === 'panu') return pl.dat;
      const f = TOKEN_FIELD[t]!;
      // Pflichtangabe fehlt → Platzhalter in eckigen Klammern; freiwillige Angabe fehlt → weglassen
      if (!values[f]) return tpl.required.includes(f) ? v(f) : '';
      return f === 'date' && id === 'followup' ? dateShort : values[f];
    };
    subject = fillTokens(custom.subject, value).replace(/\s+/g, ' ').trim();
    text = fillTokens(custom.body, value);
  } else {
    subject = tpl.subject[input.lang](ctx);
    text = tpl.body[input.lang](ctx);
  }
  const body = opts.signature === false ? text : `${text}\n\n${replySignature(input.lang, input.signer)}`;
  // nur Pflichtangaben als fehlend melden
  const missingRequired = [...missing].filter((f) => tpl.required.includes(f));
  return { subject, body, missing: missingRequired };
}
