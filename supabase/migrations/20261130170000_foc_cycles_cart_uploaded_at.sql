-- (store, 2026-11-30: "Let's make preorders on the website stay open until I upload the cart info") -- when the store's
-- distributor cart / order was uploaded for an FOC week. Until then, the week keeps taking website preorders past its
-- deadline (up to 7 days); after it, only the ordered copies nobody has bought are offered.
alter table public.foc_cycles add column if not exists cart_uploaded_at timestamptz;
update public.foc_cycles c set cart_uploaded_at = coalesce(c.updated_at, now())
where c.cart_uploaded_at is null and exists (select 1 from public.comic_skus k where k.cycle_id = c.id and not k.is_incentive and k.secured_quantity > 0);
