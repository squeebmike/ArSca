-- Affiliate click count: eBay Partner Network / TCGplayer links the site sends through /go.
create table if not exists public.affiliate_clicks (
  id bigserial primary key,
  store_id uuid not null,
  network text not null check (network in ('ebay','tcg')),
  source text,
  target text not null,
  referrer text,
  created_at timestamptz not null default now()
);
create index if not exists affiliate_clicks_store_created on public.affiliate_clicks (store_id, created_at desc);
alter table public.affiliate_clicks enable row level security;
revoke all on public.affiliate_clicks from anon, authenticated;
grant all on public.affiliate_clicks to service_role;
grant usage, select on sequence public.affiliate_clicks_id_seq to service_role;
-- grants: service_role only affiliate_clicks

