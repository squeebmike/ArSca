-- Deck Lab ghost decks (2026-12-27: "byild decks people can upload to play against ... like a pokemon league team").
-- A player shares a deck under a league name; anyone can play it (the bot pilots it) or run it in the gauntlet and
-- the ghost ladder. Only the Worker reads and writes this table (RLS on, no policies).
create table if not exists public.deck_lab_ghosts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  owner text not null check (char_length(owner) between 1 and 24),
  name text not null check (char_length(name) between 1 and 60),
  family text not null check (family in ('standard', 'commander')),
  format text not null default 'standard',
  list text not null check (char_length(list) <= 20000),
  card_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, name)
);
create index if not exists deck_lab_ghosts_family_idx on public.deck_lab_ghosts (family, updated_at desc);
alter table public.deck_lab_ghosts enable row level security;
-- grants: service_role only deck_lab_ghosts
grant select, insert, update, delete on public.deck_lab_ghosts to service_role;
revoke all on public.deck_lab_ghosts from anon, authenticated;
