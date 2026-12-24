-- grants: service_role only monthly_pull_preferences
-- grants: service_role only monthly_pull_boxes
-- Monthly pull boxes: server-only access; existing held copies, never speculative stock.
create table public.monthly_pull_preferences (
 store_id uuid not null references public.stores(id), customer_id uuid not null references public.customers(id),
 enabled boolean not null default false, shipping_schedule text not null default 'month_end' check(shipping_schedule in ('month_end','release')), fulfillment_method text not null default 'shipping' check(fulfillment_method in ('shipping','pickup_fedway','pickup_kitsap')),
 enabled_at timestamptz not null default now(), updated_at timestamptz not null default now(), primary key(store_id,customer_id)
);
create table public.monthly_pull_boxes (
 id uuid primary key default gen_random_uuid(), store_id uuid not null references public.stores(id), customer_id uuid not null references public.customers(id),
 period date not null check(extract(day from period)=1), shipping_schedule text not null default 'month_end' check(shipping_schedule in ('month_end','release')), status text not null default 'invoiced' check(status in ('invoiced','payment_pending','paid','shipped','picked_up','cancelled')),
 items jsonb not null default '[]', subtotal_cents integer not null check(subtotal_cents>0), shipping_cents integer not null default 0 check(shipping_cents>=0),
 fulfillment_method text not null default 'shipping' check(fulfillment_method in ('shipping','pickup_fedway','pickup_kitsap')),
 sale_id text unique, order_id uuid unique references public.storefront_orders(id), tracking_url text, tracking_number text,
 created_at timestamptz not null default now(), paid_at timestamptz, fulfilled_at timestamptz,
 check(jsonb_typeof(items)='array')
);
create unique index monthly_pull_boxes_one_monthly on public.monthly_pull_boxes(store_id,customer_id,period) where shipping_schedule='month_end';
create index monthly_pull_boxes_customer on public.monthly_pull_boxes(store_id,customer_id,period desc);
alter table public.monthly_pull_preferences enable row level security;
alter table public.monthly_pull_boxes enable row level security;
revoke all on public.monthly_pull_preferences,public.monthly_pull_boxes from public,anon,authenticated;
grant all on public.monthly_pull_preferences,public.monthly_pull_boxes to service_role;

-- Every action is atomic. Invoker is deliberately restricted to the server role.
create function public.monthly_pull_box_action(p_action text,p_store uuid,p_customer uuid,p_box uuid default null,p_payload jsonb default '{}')
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare b public.monthly_pull_boxes%rowtype; pref public.monthly_pull_preferences%rowtype; r public.inventory_items%rowtype;
 period_start date; bid uuid; sid text; oid uuid; confirmation text; items jsonb:='[]'; line jsonb; cents integer; qty integer; subtotal integer:=0; fee integer; method text; next_state text;
begin
 if not exists(select 1 from public.customers where id=p_customer and store_id=p_store) then raise exception 'Customer not found'; end if;
 if p_action='close' then
  period_start:=(p_payload->>'period')::date;
  if period_start is null or extract(day from period_start)<>1 or period_start>date_trunc('month',now() at time zone 'America/Los_Angeles')::date then raise exception 'Choose a valid month'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_store::text||p_customer::text||period_start::text,0));
  select * into pref from public.monthly_pull_preferences where store_id=p_store and customer_id=p_customer and enabled=true;
  if not found or period_start<date_trunc('month',pref.enabled_at at time zone 'America/Los_Angeles')::date then return null; end if;
  if pref.shipping_schedule='month_end' and period_start>=date_trunc('month',now() at time zone 'America/Los_Angeles')::date then raise exception 'The month-end box closes after the month finishes'; end if;
  if pref.shipping_schedule='month_end' then select * into b from public.monthly_pull_boxes where store_id=p_store and customer_id=p_customer and period=period_start and shipping_schedule='month_end' for update; end if;
  if b.id is not null and b.status<>'cancelled' then return to_jsonb(b); end if;
  bid:=coalesce(b.id,gen_random_uuid());
  for r in select * from public.inventory_items where store_id=p_store and status='in_stock' and data->>'source'='foc_hold' and data->>'lifecycle'='hold'
   and data->'pullHold'->>'customerId'=p_customer::text and coalesce(data->>'monthlyBoxId','')=''
   and (created_at at time zone 'America/Los_Angeles')::date>=period_start and (created_at at time zone 'America/Los_Angeles')::date<(period_start+interval '1 month')::date
   and not(data ? 'preorderHold') and not(data ? 'reserveHold') order by id for update
  loop
   qty:=coalesce((r.data->>'quantity')::integer,(r.data->>'qty')::integer,0);
   if qty=0 then continue; end if;
   cents:=round(coalesce(nullif((r.data->>'priceOverride')::numeric,0),nullif((r.data->>'salePrice')::numeric,0),nullif((r.data->>'market')::numeric,0),nullif((r.data->>'coverPrice')::numeric,0),0)*100)::integer;
   if qty<1 or qty>100 or cents<=0 or cents>1000000 then raise exception 'A held book needs a valid quantity and price before invoicing'; end if;
   subtotal:=subtotal+qty*cents;
   items:=items||jsonb_build_array(jsonb_build_object('itemId',r.id,'title',coalesce(r.data->>'name','Comic'),'quantity',qty,'unitCents',cents,'image',coalesce(r.data->>'image',''),'cost',coalesce((r.data->>'cost')::numeric,0),'receivedAt',r.created_at,'releaseDate',coalesce(r.data->>'onSaleDate',r.data->>'release_date',(select on_sale_date::text from public.comic_skus where id::text=r.data->>'focSkuId' and store_id=p_store limit 1))));
  end loop;
  if jsonb_array_length(items)=0 then return null; end if;
  if jsonb_array_length(items)>200 then raise exception 'Box exceeds the 200-book limit; contact the shop'; end if;
  insert into public.monthly_pull_boxes(id,store_id,customer_id,period,shipping_schedule,status,items,subtotal_cents,fulfillment_method) values(bid,p_store,p_customer,period_start,pref.shipping_schedule,'invoiced',items,subtotal,pref.fulfillment_method)
   on conflict(id) do update set status='invoiced',items=excluded.items,subtotal_cents=excluded.subtotal_cents,fulfillment_method=excluded.fulfillment_method,sale_id=null,order_id=null,shipping_cents=0,tracking_url=null,tracking_number=null,created_at=now(),paid_at=null,fulfilled_at=null returning * into b;
  update public.inventory_items set data=data||jsonb_build_object('monthlyBoxId',bid::text) where store_id=p_store and id in(select (x->>'itemId')::uuid from jsonb_array_elements(items) x);
  return to_jsonb(b);
 end if;
 select * into b from public.monthly_pull_boxes where id=p_box and store_id=p_store and customer_id=p_customer for update;
 if not found then raise exception 'Monthly box not found'; end if;
 if p_action='prepare' then
  if b.status not in ('invoiced','payment_pending') then raise exception 'This box is not awaiting payment'; end if;
  if b.sale_id is not null then return to_jsonb(b); end if;
  method:=p_payload->>'method';fee:=(p_payload->>'shippingCents')::integer;
  if method not in ('shipping','pickup_fedway','pickup_kitsap') or fee is null or fee<0 or fee>1000000 or (method<>'shipping' and fee<>0) then raise exception 'Invalid fulfillment'; end if;
  if coalesce(p_payload->>'name','')='' or coalesce(p_payload->>'phone','')='' then raise exception 'Name and phone are required'; end if;
  for line in select x from jsonb_array_elements(b.items) x loop
   select * into r from public.inventory_items where id=(line->>'itemId')::uuid and store_id=p_store for update;
   if not found or r.status<>'in_stock' or r.data->>'lifecycle' is distinct from 'hold' or r.data->>'monthlyBoxId' is distinct from b.id::text or r.data->'pullHold'->>'customerId' is distinct from p_customer::text or coalesce((r.data->>'quantity')::integer,(r.data->>'qty')::integer,0)<>(line->>'quantity')::integer then raise exception 'A held copy changed; contact the shop before paying'; end if;
  end loop;
  sid:=gen_random_uuid()::text;oid:=gen_random_uuid();confirmation:='BOX-'||to_char(b.period,'YYYYMM')||'-'||upper(left(sid,8));
  insert into public.pos_sales(id,store_id,customer_id,subtotal,discount_total,tax_total,total,status) values(sid,p_store::text,p_customer,b.subtotal_cents/100.0,0,0,(b.subtotal_cents+fee)/100.0,'pending');
  for line in select x from jsonb_array_elements(b.items) x loop
   insert into public.pos_sale_lines(id,sale_id,store_id,item_id,title,category,quantity,unit_price,original_price,adjusted_price,cost_basis,profit,image_url)
    values(gen_random_uuid()::text,sid,p_store::text,line->>'itemId',line->>'title','Comic',(line->>'quantity')::integer,(line->>'unitCents')::numeric/100,(line->>'quantity')::integer*(line->>'unitCents')::numeric/100,(line->>'quantity')::integer*(line->>'unitCents')::numeric/100,(line->>'cost')::numeric,(line->>'quantity')::integer*((line->>'unitCents')::numeric/100-(line->>'cost')::numeric),line->>'image');
  end loop;
  if fee>0 then insert into public.pos_sale_lines(id,sale_id,store_id,title,category,quantity,unit_price,original_price,adjusted_price,cost_basis,profit) values(gen_random_uuid()::text,sid,p_store::text,'Shipping','Shipping',1,fee/100.0,fee/100.0,fee/100.0,fee/100.0,0); end if;
  insert into public.storefront_orders(id,store_id,sale_id,confirmation_number,customer_name,customer_phone,customer_email,fulfillment_method,shipping_address,shipping_fee_cents,fulfillment_status,notes) values(oid,p_store,sid,confirmation,left(p_payload->>'name',160),left(p_payload->>'phone',40),left(p_payload->>'email',200),method,p_payload->'address',fee,'awaiting_payment','Monthly pull box '||to_char(b.period,'YYYY-MM'));
  update public.monthly_pull_boxes set sale_id=sid,order_id=oid,shipping_cents=fee,fulfillment_method=method,status='payment_pending' where id=b.id returning * into b;
  return to_jsonb(b);
 elsif p_action='settle' then
  if b.status in ('paid','shipped','picked_up') then return to_jsonb(b); end if;
  if b.status<>'payment_pending' or not exists(select 1 from public.pos_payments where sale_id=b.sale_id and store_id=p_store::text and provider='stripe' and status='succeeded' and amount_cents=b.subtotal_cents+b.shipping_cents) then raise exception 'Successful payment has not been verified'; end if;
  -- Change box state in the same transaction before consuming its locked copies.
  update public.monthly_pull_boxes set status='paid',paid_at=now() where id=b.id returning * into b;
  for line in select x from jsonb_array_elements(b.items) x loop
   select * into r from public.inventory_items where id=(line->>'itemId')::uuid and store_id=p_store for update;
   if not found or r.status<>'in_stock' or r.data->>'monthlyBoxId' is distinct from b.id::text or coalesce((r.data->>'quantity')::integer,(r.data->>'qty')::integer,0)<>(line->>'quantity')::integer then raise exception 'Monthly-box stock changed; payment needs staff review'; end if;
   next_state:=case when b.fulfillment_method='shipping' then 'sold_pending_shipment' else 'sold_pending_pickup' end;
   update public.inventory_items set status=next_state,data=data||jsonb_build_object('qty',0,'quantity',0,'inventory-count',0,'status',next_state,'lifecycle',next_state,'soldAt',now(),'sold-out',true,'saleId',b.sale_id,'soldOn','Website') where id=r.id;
  end loop;
  update public.pos_sales set status='completed',payment_status='paid',completed_at=now() where id=b.sale_id and store_id=p_store::text;
  update public.storefront_orders set fulfillment_status='ready' where id=b.order_id and store_id=p_store;
  return to_jsonb(b);
 elsif p_action='cancel' then
  if b.status not in ('invoiced','payment_pending') then raise exception 'A paid or fulfilled box cannot be cancelled here'; end if;
  if exists(select 1 from public.pos_payments where sale_id=b.sale_id and store_id=p_store::text and status not in ('canceled','cancelled')) then raise exception 'Cancel the unpaid payment with Stripe first'; end if;
  update public.monthly_pull_boxes set status='cancelled' where id=b.id returning * into b;
  update public.inventory_items set data=data-'monthlyBoxId' where store_id=p_store and data->>'monthlyBoxId'=b.id::text;
  update public.pos_sales set status='cancelled' where id=b.sale_id and store_id=p_store::text;
  update public.storefront_orders set fulfillment_status='cancelled' where id=b.order_id and store_id=p_store;
  return to_jsonb(b);
 elsif p_action='fulfill' then
  if b.status in ('shipped','picked_up') then return to_jsonb(b); end if;
  if b.status<>'paid' or not exists(select 1 from public.pos_sales where id=b.sale_id and store_id=p_store::text and status='completed' and payment_status='paid' and refund_total_cents=0) then raise exception 'Only a paid, unrefunded box can be fulfilled'; end if;
  if b.fulfillment_method='shipping' and (coalesce(p_payload->>'trackingNumber','')='' or coalesce(p_payload->>'trackingUrl','') !~ '^https://') then raise exception 'Tracking number and HTTPS tracking link are required'; end if;
  next_state:=case when b.fulfillment_method='shipping' then 'shipped' else 'picked_up' end;
  update public.monthly_pull_boxes set status=next_state,fulfilled_at=now(),tracking_url=left(p_payload->>'trackingUrl',1000),tracking_number=left(p_payload->>'trackingNumber',160) where id=b.id returning * into b;
  update public.storefront_orders set fulfillment_status=next_state,fulfilled_at=now() where id=b.order_id and store_id=p_store;
  update public.inventory_items set status='sold',data=data||jsonb_build_object('status','sold','lifecycle','sold') where store_id=p_store and data->>'monthlyBoxId'=b.id::text;
  return to_jsonb(b);
 end if;
 raise exception 'Unknown monthly box action';
end $$;
revoke all on function public.monthly_pull_box_action(text,uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.monthly_pull_box_action(text,uuid,uuid,uuid,jsonb) to service_role;

create function public.guard_monthly_pull_copy() returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
declare locked boolean;
begin
 if coalesce(old.data->>'monthlyBoxId','')='' then if tg_op='DELETE' then return old; else return new; end if; end if;
 select status in ('invoiced','payment_pending') into locked from public.monthly_pull_boxes where id::text=old.data->>'monthlyBoxId';
 if locked then
  if tg_op='DELETE' then raise exception 'This copy belongs to an unpaid monthly invoice'; end if;
  if new.status is distinct from old.status or new.data->>'monthlyBoxId' is distinct from old.data->>'monthlyBoxId' or new.data->>'lifecycle' is distinct from 'hold' or new.data->'pullHold'->>'customerId' is distinct from old.data->'pullHold'->>'customerId' or new.data->>'quantity' is distinct from old.data->>'quantity' or new.data->>'qty' is distinct from old.data->>'qty' then raise exception 'Cancel or settle the monthly invoice before releasing this copy'; end if;
 end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;
revoke all on function public.guard_monthly_pull_copy() from public,anon,authenticated;
grant execute on function public.guard_monthly_pull_copy() to service_role;
create trigger guard_monthly_pull_copy before update or delete on public.inventory_items for each row execute function public.guard_monthly_pull_copy();

-- The existing Orders board must not dispatch an unpaid monthly box either.
create function public.guard_monthly_pull_dispatch() returns trigger language plpgsql security invoker set search_path=public,pg_temp as $$
declare b public.monthly_pull_boxes%rowtype; next_state text;
begin
 select * into b from public.monthly_pull_boxes where order_id=new.id;
 if not found then return new; end if;
 if new.fulfillment_status in ('shipped','picked_up','completed','fulfilled') then
  if b.status not in ('paid','shipped','picked_up') or not exists(select 1 from public.pos_sales where id=b.sale_id and store_id=b.store_id::text and status='completed' and payment_status='paid' and refund_total_cents=0) then raise exception 'Payment must be verified before shipping a comic box'; end if;
  next_state:=case when b.fulfillment_method='shipping' then 'shipped' else 'picked_up' end;
  update public.monthly_pull_boxes set status=next_state,fulfilled_at=coalesce(new.fulfilled_at,now()) where id=b.id;
 elsif new.fulfillment_status in ('cancelled','canceled') and b.status in ('invoiced','payment_pending') then raise exception 'Cancel the monthly invoice and its payment through Comic Boxes first';
 end if;
 return new;
end $$;
revoke all on function public.guard_monthly_pull_dispatch() from public,anon,authenticated;
grant execute on function public.guard_monthly_pull_dispatch() to service_role;
create trigger guard_monthly_pull_dispatch before update of fulfillment_status on public.storefront_orders for each row execute function public.guard_monthly_pull_dispatch();
