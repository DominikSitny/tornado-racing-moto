import { contactInfo } from '@/lib/contact-info';
import { Locale } from '@/lib/types';

/**
 * Impressum und Datenschutzerklärung (DE / EN / PL).
 * Beschreibt nur, was die Website tatsächlich tut (Stand: Dezember 2026):
 * Hosting bei Vercel, Katalog/Bilder bei Supabase, Kontaktformular per SMTP über wp.pl,
 * Vercel Web Analytics ohne Cookies, eigene Besucherstatistik (Supabase, page_views) mit
 * Einwilligungs-Banner für die Besucherkennung, lokal eingebundene Schriften.
 * Bei Änderungen an der Website (z. B. neue Dienste, Cookies) bitte anpassen.
 */

export interface LegalSection {
  title: string;
  /** Paragraphs; a paragraph may contain line breaks. */
  body: string[];
}

export interface LegalDocument {
  title: string;
  lead?: string;
  sections: LegalSection[];
  updated: string;
}

const c = contactInfo;

function addressBlock(locale: Locale) {
  return [c.businessName, c.owner, c.address.street, `${c.address.postalCode} ${c.address.city}`, c.address.country[locale]].join('\n');
}

function contactBlock(locale: Locale) {
  const phone = { de: 'Telefon', en: 'Phone', pl: 'Telefon' }[locale];
  const mail = { de: 'E-Mail', en: 'Email', pl: 'E-mail' }[locale];
  return [...c.phones.map((p) => `${phone} (${p.label}): ${p.number}`), `${mail}: ${c.email}`].join('\n');
}

function registrationBlock(locale: Locale): string[] {
  const lines: string[] = [];
  if (c.nip) lines.push(`NIP: ${c.nip}`);
  if (c.vatId) lines.push(`${{ de: 'USt-IdNr.', en: 'VAT ID', pl: 'NIP UE' }[locale]}: ${c.vatId}`);
  return lines.length ? [lines.join('\n')] : [];
}

const UPDATED = { de: 'Stand: Dezember 2026', en: 'Last updated: December 2026', pl: 'Stan: grudzień 2026' };

export function getImprint(locale: Locale): LegalDocument {
  if (locale === 'en') {
    return {
      title: 'Imprint',
      sections: [
        { title: 'Provider', body: [addressBlock('en'), ...registrationBlock('en')] },
        { title: 'Contact', body: [contactBlock('en')] },
        { title: 'Responsible for the content', body: [`${c.owner}, ${c.address.street}, ${c.address.postalCode} ${c.address.city}, ${c.address.country.en}`] },
        { title: 'Image credits', body: ['Speedway photo on the home page: Michał Gołda (@Majkel1980), licensed under CC0.'] },
        {
          title: 'Liability for links',
          body: ['Our website contains links to external websites (e.g. Instagram, Facebook). We have no influence on their content; the respective provider is responsible for it.'],
        },
      ],
      updated: UPDATED.en,
    };
  }
  if (locale === 'pl') {
    return {
      title: 'Nota prawna',
      sections: [
        { title: 'Usługodawca', body: [addressBlock('pl'), ...registrationBlock('pl')] },
        { title: 'Kontakt', body: [contactBlock('pl')] },
        { title: 'Odpowiedzialny za treść', body: [`${c.owner}, ${c.address.street}, ${c.address.postalCode} ${c.address.city}, ${c.address.country.pl}`] },
        { title: 'Źródła zdjęć', body: ['Zdjęcie żużlowe na stronie głównej: Michał Gołda (@Majkel1980), licencja CC0.'] },
        {
          title: 'Odpowiedzialność za linki',
          body: ['Nasza strona zawiera linki do zewnętrznych serwisów (np. Instagram, Facebook). Nie mamy wpływu na ich treść; odpowiada za nią dany operator.'],
        },
      ],
      updated: UPDATED.pl,
    };
  }
  return {
    title: 'Impressum',
    sections: [
      { title: 'Anbieter', body: [addressBlock('de'), ...registrationBlock('de')] },
      { title: 'Kontakt', body: [contactBlock('de')] },
      { title: 'Verantwortlich für den Inhalt', body: [`${c.owner}, ${c.address.street}, ${c.address.postalCode} ${c.address.city}, ${c.address.country.de}`] },
      { title: 'Bildnachweis', body: ['Speedway-Foto auf der Startseite: Michał Gołda (@Majkel1980), Lizenz CC0.'] },
      {
        title: 'Haftung für Links',
        body: ['Unsere Website enthält Links zu externen Websites (z. B. Instagram, Facebook). Auf deren Inhalte haben wir keinen Einfluss; dafür ist der jeweilige Anbieter verantwortlich.'],
      },
    ],
    updated: UPDATED.de,
  };
}

export function getPrivacy(locale: Locale): LegalDocument {
  if (locale === 'en') {
    return {
      title: 'Privacy policy',
      lead: 'This policy explains which personal data is processed when you use this website, and what rights you have.',
      sections: [
        { title: '1. Controller', body: [addressBlock('en'), contactBlock('en')] },
        {
          title: '2. Hosting and server log files',
          body: [
            'This website is hosted by Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, USA. When you visit the website, Vercel processes technically necessary data such as your IP address, date and time of the request, the page requested, the referring page, and browser and operating system.',
            'This is necessary to deliver the website and keep it secure (legal basis: Art. 6(1)(f) GDPR – legitimate interest in a secure, working website). Data may be transferred to the USA; this is based on appropriate safeguards (EU-US Data Privacy Framework or EU Standard Contractual Clauses).',
          ],
        },
        {
          title: '3. Product catalogue and images',
          body: [
            'Catalogue content and product images are stored with Supabase Inc. (database and file storage). Your browser does not connect to Supabase directly when you view the catalogue. Our own visitor statistics (section 5) are also stored in this database.',
          ],
        },
        {
          title: '4. Contact form, email and phone',
          body: [
            'If you contact us via the contact form, we process your name, email address and message in order to answer your enquiry. The message is sent by email through the mail server of our email provider wp.pl (Wirtualna Polska Media S.A., Poland) to our mailbox; you also receive a confirmation email. The enquiry itself is not stored in a database on this website. If you have consented to the visitor statistics, your random visitor ID (section 5) is added to the enquiry email.',
            'The same applies when you contact us by email or phone. Legal basis: Art. 6(1)(b) GDPR (steps prior to a contract) and Art. 6(1)(f) GDPR (legitimate interest in answering enquiries). We delete the data once your enquiry has been dealt with, unless statutory retention obligations apply.',
          ],
        },
        {
          title: '5. Visitor statistics',
          body: [
            'a) Vercel Web Analytics: to understand how the website is used, we use Vercel Web Analytics. It works without cookies and records, for example, the page visited, the referring page, country, device type and browser. Visitors are not identified and are not recognised across days. Legal basis: Art. 6(1)(f) GDPR (legitimate interest in improving the website).',
            'b) Our own statistics: to see which parts people are interested in, we record for each page view the page visited, date and time, the referring website, your approximate location (country, region, city – derived from the IP address by our hosting provider; we do not store the IP address itself), device type, browser and operating system, and whether an enquiry was sent via the contact form. The data is stored in our database with Supabase Inc. and deleted after 13 months; it may be transferred to the USA on the basis of appropriate safeguards (EU Standard Contractual Clauses).',
            'Without your consent, this information is stored without an identifier, so individual page views cannot be linked to a person (legal basis: Art. 6(1)(f) GDPR – legitimate interest in improving our offer).',
            'If you choose “Accept” in the banner, we additionally store a random identifier in your browser (local storage). This lets us see your page views together, including across several days. If you send us an enquiry, this identifier is added to it, so we can link the page views to you. The legal basis is your consent (Art. 6(1)(a) GDPR and the rules on access to end devices under Art. 5(3) of the ePrivacy Directive and the national laws implementing it). You can withdraw your consent at any time with effect for the future via “Cookie settings” at the bottom of the page; the identifier is then deleted from your browser.',
          ],
        },
        {
          title: '6. Cookies and local storage',
          body: [
            'This website does not set cookies in the technical sense. For the visitor statistics, we store your choice in the cookie banner and – only with your consent – a random visitor identifier in your browser’s local storage (section 5). Fonts are hosted on our own server; no connection to Google is made.',
            'If you add parts to the inquiry list, the list (part number, name, model) is stored only locally in your browser (local storage). It is not transmitted to us until you send the contact form, and it is deleted when you send the inquiry or clear the list.',
            'Only in the password-protected admin area is the login stored in your browser’s session storage for the duration of the session; it is deleted when the tab is closed.',
          ],
        },
        {
          title: '7. Links to social networks',
          body: ['We only link to our Instagram and Facebook profiles. No data is transmitted to these networks until you click a link.'],
        },
        {
          title: '8. Your rights',
          body: [
            'You have the right to access (Art. 15 GDPR), rectification (Art. 16), erasure (Art. 17), restriction of processing (Art. 18), data portability (Art. 20) and to object to processing based on legitimate interest (Art. 21). To exercise these rights, simply contact us using the details above.',
            'You also have the right to lodge a complaint with a supervisory authority, e.g. the President of the Personal Data Protection Office (Prezes UODO), ul. Stawki 2, 00-193 Warsaw, Poland, or the authority in your country of residence.',
          ],
        },
      ],
      updated: UPDATED.en,
    };
  }
  if (locale === 'pl') {
    return {
      title: 'Polityka prywatności',
      lead: 'Niniejsza polityka wyjaśnia, jakie dane osobowe są przetwarzane podczas korzystania z tej strony oraz jakie przysługują Ci prawa.',
      sections: [
        { title: '1. Administrator danych', body: [addressBlock('pl'), contactBlock('pl')] },
        {
          title: '2. Hosting i logi serwera',
          body: [
            'Strona jest hostowana przez Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, USA. Podczas wizyty Vercel przetwarza niezbędne dane techniczne, takie jak adres IP, data i godzina zapytania, odwiedzana strona, strona odsyłająca oraz przeglądarka i system operacyjny.',
            'Jest to konieczne do udostępnienia strony i zapewnienia jej bezpieczeństwa (podstawa prawna: art. 6 ust. 1 lit. f RODO – prawnie uzasadniony interes w bezpiecznym i sprawnym działaniu strony). Dane mogą być przekazywane do USA na podstawie odpowiednich zabezpieczeń (EU-US Data Privacy Framework lub standardowe klauzule umowne UE).',
          ],
        },
        {
          title: '3. Katalog produktów i zdjęcia',
          body: [
            'Treści katalogu i zdjęcia produktów są przechowywane w Supabase Inc. (baza danych i magazyn plików). Podczas przeglądania katalogu Twoja przeglądarka nie łączy się bezpośrednio z Supabase. W tej bazie danych przechowujemy również własne statystyki odwiedzin (pkt 5).',
          ],
        },
        {
          title: '4. Formularz kontaktowy, e-mail i telefon',
          body: [
            'Jeśli skontaktujesz się z nami przez formularz, przetwarzamy Twoje imię, adres e-mail i treść wiadomości w celu odpowiedzi na zapytanie. Wiadomość jest wysyłana e-mailem przez serwer pocztowy naszego dostawcy wp.pl (Wirtualna Polska Media S.A., Polska) na naszą skrzynkę; otrzymasz również e-mail z potwierdzeniem. Samo zapytanie nie jest zapisywane w bazie danych tej strony. Jeśli wyraziłeś(-aś) zgodę na statystyki odwiedzin, do e-maila z zapytaniem dołączany jest Twój losowy identyfikator odwiedzającego (pkt 5).',
            'To samo dotyczy kontaktu e-mailowego lub telefonicznego. Podstawa prawna: art. 6 ust. 1 lit. b RODO (działania przed zawarciem umowy) oraz art. 6 ust. 1 lit. f RODO (prawnie uzasadniony interes w odpowiadaniu na zapytania). Dane usuwamy po załatwieniu sprawy, o ile nie obowiązują ustawowe okresy przechowywania.',
          ],
        },
        {
          title: '5. Statystyki odwiedzin',
          body: [
            'a) Vercel Web Analytics: aby zrozumieć, jak korzystasz ze strony, używamy Vercel Web Analytics. Narzędzie działa bez plików cookie i rejestruje m.in. odwiedzaną stronę, stronę odsyłającą, kraj, typ urządzenia i przeglądarkę. Odwiedzający nie są identyfikowani ani rozpoznawani w kolejnych dniach. Podstawa prawna: art. 6 ust. 1 lit. f RODO (prawnie uzasadniony interes w ulepszaniu strony).',
            'b) Własne statystyki: aby wiedzieć, które części cieszą się zainteresowaniem, przy każdym wyświetleniu strony zapisujemy: odwiedzaną stronę, datę i godzinę, stronę odsyłającą, przybliżoną lokalizację (kraj, region, miasto – ustalane przez naszego dostawcę hostingu na podstawie adresu IP; samego adresu IP nie zapisujemy), typ urządzenia, przeglądarkę i system operacyjny oraz informację, czy wysłano zapytanie przez formularz kontaktowy. Dane są przechowywane w naszej bazie danych w Supabase Inc. i usuwane po 13 miesiącach; mogą być przekazywane do USA na podstawie odpowiednich zabezpieczeń (standardowe klauzule umowne UE).',
            'Bez Twojej zgody dane te są zapisywane bez identyfikatora, więc pojedynczych wyświetleń nie da się przypisać do osoby (podstawa prawna: art. 6 ust. 1 lit. f RODO – prawnie uzasadniony interes w ulepszaniu naszej oferty).',
            'Jeśli w banerze wybierzesz „Zgadzam się”, dodatkowo zapisujemy w Twojej przeglądarce (pamięć lokalna) losowy identyfikator. Dzięki temu widzimy Twoje wyświetlenia razem, także na przestrzeni kilku dni. Jeśli wyślesz nam zapytanie, identyfikator zostanie do niego dołączony, dzięki czemu możemy przypisać wyświetlenia do Ciebie. Podstawą prawną jest Twoja zgoda (art. 6 ust. 1 lit. a RODO oraz przepisy dotyczące dostępu do urządzenia końcowego – art. 5 ust. 3 dyrektywy ePrivacy i przepisy krajowe). Możesz ją w każdej chwili wycofać ze skutkiem na przyszłość w „Ustawieniach cookies” na dole strony; identyfikator zostanie wtedy usunięty z Twojej przeglądarki.',
          ],
        },
        {
          title: '6. Pliki cookie i pamięć lokalna',
          body: [
            'Strona nie zapisuje plików cookie w sensie technicznym. Na potrzeby statystyk odwiedzin zapisujemy w pamięci lokalnej przeglądarki Twój wybór w banerze cookies oraz – wyłącznie za Twoją zgodą – losowy identyfikator odwiedzającego (pkt 5). Czcionki są hostowane na naszym serwerze; nie następuje połączenie z Google.',
            'Jeśli dodasz części do listy zapytania, lista (numer, nazwa, model części) jest zapisywana wyłącznie lokalnie w Twojej przeglądarce (pamięć lokalna). Nie jest przekazywana do nas, dopóki nie wyślesz formularza kontaktowego, i zostaje usunięta po wysłaniu zapytania lub wyczyszczeniu listy.',
            'Jedynie w chronionym hasłem panelu administracyjnym logowanie jest zapisywane w pamięci sesji przeglądarki na czas sesji; zostaje usunięte po zamknięciu karty.',
          ],
        },
        {
          title: '7. Linki do sieci społecznościowych',
          body: ['Umieszczamy wyłącznie linki do naszych profili na Instagramie i Facebooku. Dopiero po kliknięciu linku dane są przekazywane do tych serwisów.'],
        },
        {
          title: '8. Twoje prawa',
          body: [
            'Przysługuje Ci prawo dostępu do danych (art. 15 RODO), ich sprostowania (art. 16), usunięcia (art. 17), ograniczenia przetwarzania (art. 18), przenoszenia danych (art. 20) oraz sprzeciwu wobec przetwarzania opartego na prawnie uzasadnionym interesie (art. 21). W tym celu skontaktuj się z nami, korzystając z powyższych danych.',
            'Masz również prawo wnieść skargę do organu nadzorczego – Prezesa Urzędu Ochrony Danych Osobowych (PUODO), ul. Stawki 2, 00-193 Warszawa.',
          ],
        },
      ],
      updated: UPDATED.pl,
    };
  }
  return {
    title: 'Datenschutzerklärung',
    lead: 'Hier erfährst du, welche personenbezogenen Daten bei der Nutzung dieser Website verarbeitet werden und welche Rechte du hast.',
    sections: [
      { title: '1. Verantwortlicher', body: [addressBlock('de'), contactBlock('de')] },
      {
        title: '2. Hosting und Server-Logfiles',
        body: [
          'Diese Website wird bei Vercel Inc., 440 N Barranca Ave #4133, Covina, CA 91723, USA, gehostet. Beim Aufruf verarbeitet Vercel technisch notwendige Daten wie IP-Adresse, Datum und Uhrzeit der Anfrage, die aufgerufene Seite, die zuvor besuchte Seite sowie Browser und Betriebssystem.',
          'Das ist erforderlich, um die Website auszuliefern und sicher zu betreiben (Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO – berechtigtes Interesse an einer sicheren, funktionierenden Website). Dabei können Daten in die USA übermittelt werden; dies erfolgt auf Grundlage geeigneter Garantien (EU-US Data Privacy Framework bzw. EU-Standardvertragsklauseln).',
        ],
      },
      {
        title: '3. Produktkatalog und Bilder',
        body: [
          'Kataloginhalte und Produktbilder werden bei Supabase Inc. gespeichert (Datenbank und Dateispeicher). Dein Browser stellt beim Ansehen des Katalogs keine direkte Verbindung zu Supabase her. In dieser Datenbank speichern wir außerdem unsere eigene Besucherstatistik (Abschnitt 5).',
        ],
      },
      {
        title: '4. Kontaktformular, E-Mail und Telefon',
        body: [
          'Wenn du uns über das Kontaktformular schreibst, verarbeiten wir Name, E-Mail-Adresse und Nachricht, um deine Anfrage zu beantworten. Die Nachricht wird per E-Mail über den Mailserver unseres E-Mail-Anbieters wp.pl (Wirtualna Polska Media S.A., Polen) an unser Postfach gesendet; du erhältst außerdem eine Bestätigungs-E-Mail. Die Anfrage selbst wird nicht in einer Datenbank dieser Website gespeichert. Wenn du der Besucherstatistik zugestimmt hast, wird deine zufällige Besucherkennung (Abschnitt 5) in der Anfrage-E-Mail mitgeschickt.',
          'Dasselbe gilt, wenn du uns per E-Mail oder Telefon kontaktierst. Rechtsgrundlage: Art. 6 Abs. 1 lit. b DSGVO (Anbahnung eines Vertrags) und Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an der Beantwortung von Anfragen). Wir löschen die Daten, sobald deine Anfrage erledigt ist, sofern keine gesetzlichen Aufbewahrungspflichten bestehen.',
        ],
      },
      {
        title: '5. Besucherstatistik',
        body: [
          'a) Vercel Web Analytics: Um zu verstehen, wie die Website genutzt wird, verwenden wir Vercel Web Analytics. Es arbeitet ohne Cookies und erfasst z. B. die aufgerufene Seite, die zuvor besuchte Seite, Land, Gerätetyp und Browser. Besucher werden dabei nicht identifiziert und nicht über mehrere Tage wiedererkannt. Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO (berechtigtes Interesse an der Verbesserung der Website).',
          'b) Eigene Statistik: Damit wir sehen, welche Teile auf Interesse stoßen, erfassen wir bei jedem Seitenaufruf die aufgerufene Seite, Datum und Uhrzeit, die verweisende Website, deinen ungefähren Standort (Land, Region, Stadt – von unserem Hosting-Anbieter aus der IP-Adresse abgeleitet; die IP-Adresse selbst speichern wir nicht), Gerätetyp, Browser und Betriebssystem sowie, ob über das Kontaktformular eine Anfrage gesendet wurde. Die Daten werden in unserer Datenbank bei Supabase Inc. gespeichert und nach 13 Monaten gelöscht; dabei können Daten auf Grundlage geeigneter Garantien (EU-Standardvertragsklauseln) in die USA übermittelt werden.',
          'Ohne deine Einwilligung werden diese Angaben ohne Kennung gespeichert; einzelne Aufrufe lassen sich dann keiner Person zuordnen (Rechtsgrundlage: Art. 6 Abs. 1 lit. f DSGVO – berechtigtes Interesse an der Verbesserung unseres Angebots).',
          'Wenn du im Banner „Einverstanden“ wählst, speichern wir zusätzlich eine zufällige Kennung in deinem Browser (Local Storage). Damit sehen wir deine Aufrufe zusammenhängend, auch über mehrere Tage. Sendest du uns eine Anfrage, wird die Kennung mitgeschickt, sodass wir die Aufrufe deiner Person zuordnen können. Rechtsgrundlage ist deine Einwilligung (Art. 6 Abs. 1 lit. a DSGVO sowie die Vorschriften zum Zugriff auf Endgeräte nach Art. 5 Abs. 3 der ePrivacy-Richtlinie und den nationalen Umsetzungsgesetzen, z. B. § 25 Abs. 1 TDDDG). Du kannst sie jederzeit mit Wirkung für die Zukunft über „Cookie-Einstellungen“ am Seitenende widerrufen; die Kennung wird dann aus deinem Browser gelöscht.',
        ],
      },
      {
        title: '6. Cookies und lokale Speicherung',
        body: [
          'Diese Website setzt keine Cookies im technischen Sinn. Für die Besucherstatistik speichern wir im Local Storage deines Browsers deine Entscheidung im Cookie-Banner und – nur mit deiner Einwilligung – eine zufällige Besucherkennung (Abschnitt 5). Schriftarten werden von unserem eigenen Server geladen; eine Verbindung zu Google findet nicht statt.',
          'Wenn du Teile zur Anfrage-Liste hinzufügst, wird diese Liste (Teilenummer, Name, Modell) ausschließlich lokal in deinem Browser gespeichert (Local Storage). Sie wird erst an uns übertragen, wenn du das Kontaktformular absendest, und danach bzw. beim Leeren der Liste gelöscht.',
          'Nur im passwortgeschützten Admin-Bereich wird die Anmeldung für die Dauer der Sitzung im Sitzungsspeicher deines Browsers abgelegt; sie wird beim Schließen des Tabs gelöscht.',
        ],
      },
      {
        title: '7. Links zu sozialen Netzwerken',
        body: ['Wir verlinken lediglich auf unsere Profile bei Instagram und Facebook. Erst wenn du einen Link anklickst, werden Daten an diese Netzwerke übertragen.'],
      },
      {
        title: '8. Deine Rechte',
        body: [
          'Du hast das Recht auf Auskunft (Art. 15 DSGVO), Berichtigung (Art. 16), Löschung (Art. 17), Einschränkung der Verarbeitung (Art. 18), Datenübertragbarkeit (Art. 20) sowie auf Widerspruch gegen Verarbeitungen, die auf berechtigtem Interesse beruhen (Art. 21). Wende dich dazu einfach an die oben genannten Kontaktdaten.',
          'Außerdem kannst du dich bei einer Datenschutz-Aufsichtsbehörde beschweren, z. B. beim Präsidenten des polnischen Amtes für Datenschutz (Prezes UODO), ul. Stawki 2, 00-193 Warschau, oder bei der Aufsichtsbehörde an deinem Wohnort.',
        ],
      },
    ],
    updated: UPDATED.de,
  };
}
