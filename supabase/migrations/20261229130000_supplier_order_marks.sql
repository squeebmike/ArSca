-- Needs ordering (scripts/supplier-orders.mjs): which sold dropship (BCW) lines and paid Penguin backlist lines the
-- store has already ordered from the supplier. One row per line; deleting it puts the line back on the list.
-- Read and written only by the Worker with the service key.
create table if not exists public.supplier_order_marks (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  line_key text not null,
  supplier text not null,
  ordered_at timestamptz not null default now(),
  ordered_by uuid,
  note text,
  unique (store_id, line_key)
);
alter table public.supplier_order_marks enable row level security;
revoke all on public.supplier_order_marks from anon, authenticated;
-- grants: service_role only supplier_order_marks
grant select, insert, update, delete on public.supplier_order_marks to service_role;
