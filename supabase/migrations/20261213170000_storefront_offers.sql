-- Make Offer / bundle requests on the website (store, 2026-12-13).
-- kind 'offer': the customer's card is authorized (held, not charged) for their price; the store taps Accept to
-- capture it (the order then completes like any website order) or Decline to release the hold.
-- kind 'request': a message only (bundle requests, questions) -- no card.
create table if not exists public.storefront_offers (
  id uuid primary key default gen_random_uuid(),
  store_id text not null,
  kind text not null default 'offer' check (kind in ('offer','request')),
  item_id text,
  item_name text,
  item_image text,
  list_price_cents integer,
  offer_cents integer,
  message text,
  customer_name text,
  customer_email text,
  customer_phone text,
  sale_id text,
  stripe_payment_intent_id text,
  stripe_mode text,
  status text not null default 'new' check (status in ('awaiting_card','pending','new','accepted','declined','expired','failed','closed')),
  store_note text,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists storefront_offers_store_status on public.storefront_offers (store_id, status, created_at desc);
create index if not exists storefront_offers_intent on public.storefront_offers (stripe_payment_intent_id);
alter table public.storefront_offers enable row level security;
revoke all on public.storefront_offers from anon, authenticated;

-- grants: service_role only storefront_offers
grant select, insert, update, delete on public.storefront_offers to service_role;
