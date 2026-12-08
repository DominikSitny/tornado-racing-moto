'use client';

import { useSyncExternalStore } from 'react';

/**
 * Anfrage-Liste: Besucher sammeln mehrere Teile und schicken eine gemeinsame Anfrage.
 * Gespeichert nur lokal im Browser (localStorage) – nichts wird übertragen, bevor das
 * Kontaktformular abgeschickt wird. Funktioniert der Speicher nicht (privates Fenster,
 * blockiert), bleibt die Liste für die aktuelle Seite trotzdem nutzbar.
 */

export interface InquiryItem {
  id: string; // part id
  code?: string; // "3.10"
  name: string;
  model: string; // "Jawa 500"
  href: string;
}

const KEY = 'tornado-anfrage-liste';
const EVENT = 'tornado-anfrage-liste-change';
const MAX_ITEMS = 50;
const EMPTY: InquiryItem[] = [];

let memory: InquiryItem[] = EMPTY; // fallback if storage is unavailable
let cacheRaw: string | null = null;
let cacheList: InquiryItem[] = EMPTY;

function read(): InquiryItem[] {
  let raw: string | null = null;
  try {
    raw = window.localStorage.getItem(KEY);
  } catch {
    return memory;
  }
  if (raw === cacheRaw) return cacheList;
  cacheRaw = raw;
  try {
    const parsed = raw ? JSON.parse(raw) : [];
    cacheList = Array.isArray(parsed) ? parsed.filter((i) => i && typeof i.id === 'string').slice(0, MAX_ITEMS) : EMPTY;
  } catch {
    cacheList = EMPTY;
  }
  return cacheList;
}

function write(list: InquiryItem[]) {
  memory = list;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // storage blocked – keep the in-memory copy
  }
  window.dispatchEvent(new Event(EVENT));
}

function subscribe(onChange: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) onChange();
  };
  window.addEventListener(EVENT, onChange);
  window.addEventListener('storage', onStorage); // other tabs
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener('storage', onStorage);
  };
}

export function useInquiryList() {
  const items = useSyncExternalStore(subscribe, read, () => EMPTY);
  return {
    items,
    has: (id: string) => items.some((i) => i.id === id),
    add: (item: InquiryItem) => {
      const current = read();
      if (current.some((i) => i.id === item.id) || current.length >= MAX_ITEMS) return;
      write([...current, item]);
    },
    remove: (id: string) => write(read().filter((i) => i.id !== id)),
    clear: () => write([]),
  };
}
