-- Source provenance and incomplete catalog entries are private to the owning merchant.
-- Drafts live outside orderable menu_items/products, so checkout cannot buy them.
create table public.catalog_import_entries (
  source_key text primary key,
  merchant_id uuid not null references public.merchants(id) on delete cascade,
  record_id uuid not null,
  kind text not null check (kind in ('food','shop')),
  status text not null check (status in ('published','draft')),
  name text not null,
  category text,
  image_url text,
  review jsonb not null default '[]',
  provenance jsonb not null default '[]',
  source_payload jsonb not null,
  created_at timestamptz not null default now()
);
create index catalog_import_entries_merchant on public.catalog_import_entries(merchant_id,status);
