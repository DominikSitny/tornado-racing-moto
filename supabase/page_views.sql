-- Besucherstatistik für den Admin-Bereich (siehe lib/analytics-server.ts).
-- Einmalig im Supabase-Dashboard unter "SQL Editor" ausführen.
-- Keine IP-Adressen; Besucher-ID nur mit Einwilligung (Cookie-Banner).

create table if not exists public.page_views (
  id          bigint generated always as identity primary key,
  created_at  timestamptz not null default now(),
  visitor_id  uuid,
  kind        text not null default 'view' check (kind in ('view', 'inquiry')),
  path        text not null,
  locale      text,
  category_id text,
  model_id    text,
  part_id     text,
  referrer    text,
  country     text,
  region      text,
  city        text,
  device      text,
  browser     text,
  os          text
);

create index if not exists page_views_created_at_idx on public.page_views (created_at desc);
create index if not exists page_views_visitor_idx on public.page_views (visitor_id, created_at);

-- Zugriff nur über den Server-Schlüssel: RLS an, keine Policies
-- → mit dem öffentlichen Schlüssel weder lesbar noch beschreibbar.
alter table public.page_views enable row level security;
