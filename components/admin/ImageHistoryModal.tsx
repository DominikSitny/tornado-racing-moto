'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { Button, Chip, Modal, ModalBody, ModalContent, ModalFooter, ModalHeader, Spinner } from '@nextui-org/react';
import { Check, RotateCcw, Trash2 } from 'lucide-react';
import { StatsLangSwitch } from '@/components/admin/AnalyticsPanel';
import type { StatsLang } from '@/components/admin/stats-i18n';

interface Entry {
  url: string;
  at: string | null;
}

const TEXTS = {
  de: {
    title: 'Bildhistorie',
    sub: 'Alle Bilder, die dieses Teil hatte – neueste zuerst. Ein älteres Bild kann wieder verwendet oder gelöscht werden.',
    current: 'Aktuell',
    since: (d: string) => `seit ${d}`,
    before: 'vor Beginn der Historie',
    use: 'Verwenden',
    del: 'Löschen',
    confirm: 'Wirklich löschen?',
    yes: 'Ja, löschen',
    no: 'Nein',
    confirmHint: 'Das Bild wird endgültig gelöscht und kann nicht wiederhergestellt werden.',
    keptFile: 'Aus der Historie entfernt. Die Datei bleibt, weil ein anderes Teil sie noch benutzt.',
    deleted: 'Bild gelöscht.',
    used: 'Bild übernommen – auf der Seite in etwa einer halben Minute sichtbar.',
    empty: 'Für dieses Teil gibt es noch keine Bilder.',
    onlyOne: 'Bisher gibt es nur das aktuelle Bild. Ältere Bilder erscheinen hier, sobald ein neues Bild gespeichert wird.',
    loading: 'wird geladen …',
    close: 'Schließen',
    noConnection: 'Keine Verbindung zum Server.',
    locale: 'de-DE',
  },
  pl: {
    title: 'Historia zdjęć',
    sub: 'Wszystkie zdjęcia tej części – od najnowszego. Starsze zdjęcie można ponownie użyć albo usunąć.',
    current: 'Aktualne',
    since: (d: string) => `od ${d}`,
    before: 'sprzed rozpoczęcia historii',
    use: 'Użyj',
    del: 'Usuń',
    confirm: 'Na pewno usunąć?',
    yes: 'Tak, usuń',
    no: 'Nie',
    confirmHint: 'Zdjęcie zostanie trwale usunięte i nie da się go przywrócić.',
    keptFile: 'Usunięto z historii. Plik zostaje, bo używa go jeszcze inna część.',
    deleted: 'Zdjęcie usunięte.',
    used: 'Zdjęcie ustawione – na stronie widoczne za ok. pół minuty.',
    empty: 'Ta część nie ma jeszcze zdjęć.',
    onlyOne: 'Na razie jest tylko aktualne zdjęcie. Starsze pojawią się tutaj po zapisaniu nowego zdjęcia.',
    loading: 'ładowanie …',
    close: 'Zamknij',
    noConnection: 'Brak połączenia z serwerem.',
    locale: 'pl-PL',
  },
};

/** Fenster „Bildhistorie“ eines Teils im Admin-Katalog: ältere Bilder ansehen, wieder verwenden oder löschen. */
export default function ImageHistoryModal({
  partId,
  name,
  password,
  lang,
  onLangChange,
  onClose,
  onChanged,
}: {
  partId: string;
  name: string;
  password: string;
  lang: StatsLang;
  onLangChange: (l: StatsLang) => void;
  onClose: () => void;
  /** nach „Verwenden“/„Löschen“, damit die Teile-Karten neu geladen werden */
  onChanged: () => void;
}) {
  const t = TEXTS[lang];
  const [current, setCurrent] = useState('');
  const [entries, setEntries] = useState<Entry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmUrl, setConfirmUrl] = useState<string | null>(null);

  const call = useCallback(
    async (payload: Record<string, unknown>) => {
      const res = await fetch('/api/image-history', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, partId, ...payload }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
      setCurrent(data.current ?? '');
      setEntries(data.entries ?? []);
      return data as { fileDeleted?: boolean };
    },
    [password, partId]
  );

  useEffect(() => {
    call({ action: 'list' }).catch((e) => setError(e instanceof Error && e.message !== 'Failed to fetch' ? e.message : TEXTS.de.noConnection));
  }, [call]);

  const act = async (action: 'use' | 'delete', url: string) => {
    setBusy(url);
    setError(null);
    setNotice(null);
    try {
      const data = await call({ action, url });
      setNotice(action === 'use' ? t.used : data.fileDeleted === false ? t.keptFile : t.deleted);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
      setConfirmUrl(null);
    }
  };

  const date = (iso: string) =>
    new Date(iso).toLocaleString(t.locale, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  return (
    <Modal isOpen onClose={onClose} size="3xl" scrollBehavior="inside">
      <ModalContent>
        <ModalHeader className="flex items-start justify-between gap-3 pr-12">
          <div>
            <p>{t.title}</p>
            <p className="text-sm font-normal text-gray-500">{name}</p>
          </div>
          <StatsLangSwitch lang={lang} onChange={onLangChange} />
        </ModalHeader>
        <ModalBody>
          <p className="-mt-2 text-sm text-gray-500">{t.sub}</p>
          {error && <p role="alert" className="text-sm text-danger-600 bg-danger-50 border-l-2 border-danger px-3 py-2">{error}</p>}
          {notice && <p role="status" className="text-sm text-success-700 bg-success-50 border-l-2 border-success px-3 py-2">{notice}</p>}
          {!entries && !error && (
            <div className="flex items-center gap-2 py-8 text-sm text-gray-500">
              <Spinner size="sm" /> {t.loading}
            </div>
          )}
          {entries?.length === 0 && <p className="py-6 text-sm text-gray-500">{t.empty}</p>}
          {entries?.length === 1 && <p className="text-sm text-gray-500">{t.onlyOne}</p>}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {entries?.map((e) => {
              const isCurrent = e.url === current;
              return (
                <div key={e.url} className={`rounded-lg border bg-white overflow-hidden ${isCurrent ? 'border-primary ring-2 ring-primary/30' : 'border-default-200'}`}>
                  <div className="relative aspect-square bg-well">
                    <Image src={e.url} alt="" fill sizes="240px" className="object-contain p-2" />
                    {isCurrent && (
                      <Chip size="sm" color="primary" startContent={<Check size={12} />} className="absolute top-2 left-2">
                        {t.current}
                      </Chip>
                    )}
                  </div>
                  <div className="p-2 space-y-2">
                    <p className="text-xs text-gray-500 truncate">{e.at ? t.since(date(e.at)) : t.before}</p>
                    {!isCurrent &&
                      (confirmUrl === e.url ? (
                        <div className="space-y-2">
                          <p className="text-xs text-danger-700">
                            <b>{t.confirm}</b> {t.confirmHint}
                          </p>
                          <div className="flex gap-2">
                            <Button size="sm" color="danger" className="flex-1" isLoading={busy === e.url} onClick={() => act('delete', e.url)}>
                              {t.yes}
                            </Button>
                            <Button size="sm" variant="flat" className="flex-1" isDisabled={busy === e.url} onClick={() => setConfirmUrl(null)}>
                              {t.no}
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          <Button size="sm" variant="flat" color="primary" className="flex-1 min-w-0" startContent={<RotateCcw size={14} />} isDisabled={!!busy} isLoading={busy === e.url} onClick={() => act('use', e.url)}>
                            {t.use}
                          </Button>
                          <Button size="sm" variant="flat" color="danger" isIconOnly aria-label={t.del} title={t.del} isDisabled={!!busy} onClick={() => setConfirmUrl(e.url)}>
                            <Trash2 size={14} />
                          </Button>
                        </div>
                      ))}
                  </div>
                </div>
              );
            })}
          </div>
        </ModalBody>
        <ModalFooter>
          <Button variant="flat" onClick={onClose}>
            {t.close}
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}
