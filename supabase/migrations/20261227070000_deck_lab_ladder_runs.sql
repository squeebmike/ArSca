-- Deck Lab weekly leaderboard (2026-12-27: "Make the ladder save a weekly leaderboard."). Each logged-in player's
-- finished ladder run (house + ghost decks, fixed seeds) is saved for the week. Same decks + same seeds = same table,
-- so the board shows the result the most players agree on. Only the Worker reads and writes this table.
create table if not exists public.deck_lab_ladder_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  week date not null,
  family text not null check (family in ('standard', 'commander')),
  games_per_pair integer not null check (games_per_pair between 1 and 20),
  deckset_hash text not null,
  result_hash text not null,
  deck_count integer not null,
  standings jsonb not null,
  champ_name text not null default '',
  champ_owner text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, week, family, deckset_hash, games_per_pair)
);
create index if not exists deck_lab_ladder_runs_week_idx on public.deck_lab_ladder_runs (family, week desc);
alter table public.deck_lab_ladder_runs enable row level security;
-- grants: service_role only deck_lab_ladder_runs
grant select, insert, update, delete on public.deck_lab_ladder_runs to service_role;
revoke all on public.deck_lab_ladder_runs from anon, authenticated;
