-- Consignor portal (scripts/consignor-portal.mjs). A consignor logs in with
-- their own account but is NOT a store member: this table is read only by the
-- Worker with the service key (RLS on, no policies, no grants), so every
-- staff policy and route keeps refusing them.
create table if not exists public.consignor_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  store_id uuid not null references public.stores(id) on delete cascade,
  consignor_name text not null,
  consignor_person_id text,
  unit_cost numeric not null default 3,
  store_split_percent numeric not null default 50,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
alter table public.consignor_accounts enable row level security;
revoke all on public.consignor_accounts from anon, authenticated;

-- Paid to the consignor off the top of a sale, before the split (after fees).
alter table public.consignment_items add column if not exists owner_first numeric not null default 0;
