-- Quotes on art requests (store, 2026-12-30): a remarque or commission request gets priced choices from the store;
-- the customer opens a private link (quote_token), picks one and pays through the website checkout.
alter table public.storefront_offers add column if not exists quote jsonb;
alter table public.storefront_offers add column if not exists quote_token text;
alter table public.storefront_offers drop constraint if exists storefront_offers_status_check;
alter table public.storefront_offers add constraint storefront_offers_status_check
  check (status in ('awaiting_card','pending','new','quoted','paid','accepted','declined','expired','failed','closed'));
-- grants: service_role only storefront_offers
grant select, insert, update, delete on public.storefront_offers to service_role;
