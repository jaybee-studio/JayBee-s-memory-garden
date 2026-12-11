-- Run only after review, in a separate staging project. No existing garden tables modified.
create table if not exists public.garden_orders_v2 (
 id uuid primary key default gen_random_uuid(),
 owner_hash text not null,
 viewer_hash text,
 tier smallint not null check(tier between 0 and 2),
 price integer generated always as (case tier when 0 then 39900 when 1 then 79900 else 149900 end) stored,
 names text not null check(char_length(names) between 1 and 80),
 since date not null,
 letter text not null default '' check(char_length(letter)<=2000),
 payment_status text not null default 'pending' check(payment_status in ('pending','paid')),
 order_ref text unique,
 payment_reference text,
 paid_at timestamptz,
 created_at timestamptz not null default now()
);
create table if not exists public.garden_photos_v2 (
 id uuid primary key,
 garden_id uuid not null references public.garden_orders_v2(id) on delete cascade,
 position integer not null check(position between 0 and 99),
 mime text not null check(mime in ('image/jpeg','image/png','image/webp')),
 bytes integer not null check(bytes between 1 and 2097152),
 ready boolean not null default false,
 unique(garden_id,position)
);
alter table public.garden_orders_v2 enable row level security;
alter table public.garden_photos_v2 enable row level security;
revoke all on public.garden_orders_v2,public.garden_photos_v2 from anon,authenticated;
grant select,insert,update,delete on public.garden_orders_v2,public.garden_photos_v2 to service_role;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('garden-v2','garden-v2',false,2097152,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
-- No client Storage policies for garden-v2. Server service role only.

-- Staging-only: fixed two-hour pending draft lifetime. Paid gardens are excluded from cleanup.
alter table public.garden_orders_v2 add column if not exists expires_at timestamptz;
update public.garden_orders_v2 set expires_at=created_at+interval '2 hours' where expires_at is null;
alter table public.garden_orders_v2 alter column expires_at set default (now()+interval '2 hours');
alter table public.garden_orders_v2 alter column expires_at set not null;
create index if not exists garden_pending_expiry_idx on public.garden_orders_v2(expires_at) where payment_status='pending';
