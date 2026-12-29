-- ============================================================================
-- CƠ SỞ DỮ LIỆU ĐỒNG BỘ CLOUD — CÔNG TY CỔ PHẦN HOÀNG LONG ĐỨC HIẾU
-- Dự án Supabase: hoang-long-duc-hieu (jbdnjxffxajzgsjzyjxe · ap-southeast-1)
-- ============================================================================

create table if not exists public.hldh_parts (
  id text primary key,
  name text not null,
  code text not null,
  price bigint not null default 0 check (price >= 0),
  stock_qty integer not null default 0 check (stock_qty >= 0),
  category text not null default 'dong-co',
  status text not null default 'Sẵn hàng',
  compat text not null default '',
  image text not null default './assets/parts-brake.jpg',
  updated_at timestamptz not null default now()
);

create index if not exists idx_hldh_parts_code on public.hldh_parts (code);
create index if not exists idx_hldh_parts_category on public.hldh_parts (category);
create index if not exists idx_hldh_parts_updated_at on public.hldh_parts (updated_at desc);

create table if not exists public.hldh_care_products (
  id text primary key,
  name text not null,
  category text not null default 'dung-dich',
  price bigint not null default 0 check (price >= 0),
  stock_qty integer not null default 0 check (stock_qty >= 0),
  status text not null default 'Sẵn tại xưởng',
  description text not null default '',
  updated_at timestamptz not null default now()
);

create index if not exists idx_hldh_care_category on public.hldh_care_products (category);
create index if not exists idx_hldh_care_updated_at on public.hldh_care_products (updated_at desc);

create table if not exists public.hldh_services (
  id text primary key,
  category_label text not null,
  name text not null,
  short_desc text not null default '',
  time_est text not null default '',
  prices_json jsonb not null default '{}'::jsonb,
  items_json jsonb not null default '[]'::jsonb,
  tiers_json jsonb not null default '[]'::jsonb,
  sort_order integer not null default 0,
  updated_at timestamptz not null default now()
);

create index if not exists idx_hldh_services_sort on public.hldh_services (sort_order asc);

create table if not exists public.hldh_transactions (
  id text primary key,
  tx_type text not null check (tx_type in ('wash', 'import', 'export')),
  division text not null default 'duc-hieu',
  item_id text not null default '',
  item_code text not null default '',
  item_name text not null,
  car_type text not null default '',
  quantity integer not null default 1 check (quantity > 0),
  unit_price bigint not null default 0 check (unit_price >= 0),
  total_amount bigint not null default 0 check (total_amount >= 0),
  note text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_hldh_tx_type_created on public.hldh_transactions (tx_type, created_at desc);
create index if not exists idx_hldh_tx_created on public.hldh_transactions (created_at desc);

grant usage on schema public to anon, authenticated;
grant select on public.hldh_parts, public.hldh_care_products, public.hldh_services to anon, authenticated;
grant insert, update, delete on public.hldh_parts, public.hldh_care_products, public.hldh_services to authenticated;
grant select, insert, update, delete on public.hldh_transactions to authenticated;

alter table public.hldh_parts enable row level security;
alter table public.hldh_care_products enable row level security;
alter table public.hldh_services enable row level security;
alter table public.hldh_transactions enable row level security;

create policy "parts_public_read" on public.hldh_parts for select to anon, authenticated using (true);
create policy "care_public_read" on public.hldh_care_products for select to anon, authenticated using (true);
create policy "services_public_read" on public.hldh_services for select to anon, authenticated using (true);

create policy "parts_admin_insert" on public.hldh_parts for insert to authenticated with check ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' );
create policy "parts_admin_update" on public.hldh_parts for update to authenticated using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' ) with check ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' );
create policy "parts_admin_delete" on public.hldh_parts for delete to authenticated using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' );

create policy "care_admin_insert" on public.hldh_care_products for insert to authenticated with check ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' );
create policy "care_admin_update" on public.hldh_care_products for update to authenticated using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' ) with check ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' );
create policy "care_admin_delete" on public.hldh_care_products for delete to authenticated using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' );

create policy "services_admin_insert" on public.hldh_services for insert to authenticated with check ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' );
create policy "services_admin_update" on public.hldh_services for update to authenticated using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' ) with check ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' );
create policy "services_admin_delete" on public.hldh_services for delete to authenticated using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' );

create policy "tx_admin_select" on public.hldh_transactions for select to authenticated using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' );
create policy "tx_admin_insert" on public.hldh_transactions for insert to authenticated with check ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' );
create policy "tx_admin_update" on public.hldh_transactions for update to authenticated using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' ) with check ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' );
create policy "tx_admin_delete" on public.hldh_transactions for delete to authenticated using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' );

-- ============================================================================
-- BẢNG KHO LINH KIỆN & NHẬP HÀNG RIÊNG CỦA BƠM KIM HOÀNG LONG (Admin-only)
-- ============================================================================
create table if not exists public.hldh_hl_items (
  id text primary key,
  name text not null,
  code text not null,
  price bigint not null default 0 check (price >= 0),
  stock_qty integer not null default 0 check (stock_qty >= 0),
  category text not null default 'kim-phun',
  status text not null default 'Sẵn hàng',
  compat text not null default '',
  image text not null default './assets/diesel-injector.jpg',
  updated_at timestamptz not null default now()
);

create index if not exists idx_hldh_hl_items_code on public.hldh_hl_items (code);
create index if not exists idx_hldh_hl_items_updated_at on public.hldh_hl_items (updated_at desc);

grant select, insert, update, delete on public.hldh_hl_items to authenticated;
alter table public.hldh_hl_items enable row level security;

drop policy if exists "hl_items_admin_select" on public.hldh_hl_items;
create policy "hl_items_admin_select" on public.hldh_hl_items for select to authenticated using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' );
drop policy if exists "hl_items_admin_insert" on public.hldh_hl_items;
create policy "hl_items_admin_insert" on public.hldh_hl_items for insert to authenticated with check ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' );
drop policy if exists "hl_items_admin_update" on public.hldh_hl_items;
create policy "hl_items_admin_update" on public.hldh_hl_items for update to authenticated using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' ) with check ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' );
drop policy if exists "hl_items_admin_delete" on public.hldh_hl_items;
create policy "hl_items_admin_delete" on public.hldh_hl_items for delete to authenticated using ( ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin' );

-- ============================================================================
-- SUPABASE STORAGE BUCKET: ẢNH PHỤ TÙNG HOÀNG SƠN (tối đa 2MB, ảnh WebP/JPG/PNG)
-- ============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('part-images', 'part-images', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "part_images_public_select" on storage.objects;
create policy "part_images_public_select" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'part-images');

drop policy if exists "part_images_admin_insert" on storage.objects;
create policy "part_images_admin_insert" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'part-images'
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

drop policy if exists "part_images_admin_update" on storage.objects;
create policy "part_images_admin_update" on storage.objects
  for update to authenticated
  using (
    bucket_id = 'part-images'
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  )
  with check (
    bucket_id = 'part-images'
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );

drop policy if exists "part_images_admin_delete" on storage.objects;
create policy "part_images_admin_delete" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'part-images'
    and ((select auth.jwt()) -> 'app_metadata' ->> 'role') = 'admin'
  );
