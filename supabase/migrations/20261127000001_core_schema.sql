-- =============================================================================
-- 產品研發資料庫 · 核心 schema
-- 品牌 → 分區 → 系列 → 品項 → 劑量表(依杯型) → 劑量明細
-- 原料庫(全公司共用) / 上市紀錄(品項 × 市場) / 銷量(30/60 天) / 素材
-- =============================================================================

create extension if not exists pgcrypto;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
create type public.app_role as enum ('viewer', 'editor', 'admin');

-- 杯型。吃茶三千預設單一杯型 STD，喫茶小舖有 M / L。
create type public.cup_size as enum ('STD', 'M', 'L');

-- 溫度。同一杯型冰熱配方不同時用來區分；配方不分冰熱時用 any。
create type public.serve_temp as enum ('any', 'ice', 'hot');

-- (1) 緣由類型
create type public.origin_type as enum (
  'agent_request',      -- 代理商敲碗
  'competitor_hit',     -- 競品爆款
  'optimization',       -- 產品優化
  'seasonal',           -- 季節限定
  'other'               -- 其他
);

create type public.product_status as enum ('draft', 'developing', 'ready', 'archived');

-- 上市排程狀態: 規劃中 / 已上市 / 已下架
create type public.launch_status as enum ('planning', 'live', 'ended', 'cancelled');

-- 上市紀錄類型: 上市 / 出口 (亞太會先出口、隔月才在當地上市)
create type public.launch_kind as enum ('launch', 'export');

create type public.asset_kind as enum (
  'key_visual',   -- 主視覺
  'photo',        -- 照片
  'video',        -- 影片(放 Teams / 雲端連結)
  'print',        -- 製作物 (POP、菜單…)
  'social',       -- 社群圖
  'other'
);

-- -----------------------------------------------------------------------------
-- 共用: updated_at trigger
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 使用者 profile 與角色
-- 角色放在自訂 table 而不是 user_metadata: user_metadata 使用者自己可改，
-- 拿來做權限判斷不安全。
-- -----------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  email        text not null,
  display_name text,
  role         public.app_role not null default 'viewer',
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

-- 新帳號建立時自動建 profile，預設 viewer
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, display_name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(new.raw_user_meta_data ->> 'display_name', split_part(coalesce(new.email, ''), '@', 1))
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 權限 helper (security definer 避免 profiles RLS 遞迴)
create or replace function public.current_role_name()
returns public.app_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_editor()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select role in ('editor', 'admin') from public.profiles where id = auth.uid()),
    false
  );
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (select role = 'admin' from public.profiles where id = auth.uid()),
    false
  );
$$;

-- -----------------------------------------------------------------------------
-- 品牌 / 分區 / 市場
-- -----------------------------------------------------------------------------
create table public.brands (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]+$'),
  name        text not null,
  name_en     text,
  -- 這個品牌劑量表可用的杯型，例如 {STD} 或 {M,L}
  cup_sizes   public.cup_size[] not null default '{STD}',
  -- 前端主題: { "accent": "#556b2f", "radius": 4 }
  theme       jsonb not null default '{}'::jsonb,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create trigger brands_updated_at before update on public.brands
  for each row execute function public.set_updated_at();

-- 分區: 資料庫裡的歸類 (三千共用 / 北美 / 亞太 / 台灣 / 喫茶小舖)
-- 喫茶小舖不依通路分區: 同一批品項在直營、加盟都會上市，只是日期不同 → 用 markets 區分
create table public.sections (
  id          uuid primary key default gen_random_uuid(),
  brand_id    uuid not null references public.brands (id) on delete cascade,
  slug        text not null check (slug ~ '^[a-z0-9-]+$'),
  name        text not null,
  name_en     text,
  is_shared   boolean not null default false,  -- 三千共用 = true
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (brand_id, slug)
);
create trigger sections_updated_at before update on public.sections
  for each row execute function public.set_updated_at();

-- 市場 / 通路: 實際上市的地方 (台灣 / 北美 / 亞太 / 台灣直營 / 台灣加盟)
-- 共用系列可以在多個市場各有一筆上市紀錄
create table public.markets (
  id          uuid primary key default gen_random_uuid(),
  brand_id    uuid not null references public.brands (id) on delete cascade,
  code        text not null check (code ~ '^[A-Z0-9_-]+$'),
  name        text not null,
  name_en     text,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (brand_id, code)
);
create trigger markets_updated_at before update on public.markets
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 系列
-- -----------------------------------------------------------------------------
create table public.series (
  id            uuid primary key default gen_random_uuid(),
  section_id    uuid not null references public.sections (id) on delete restrict,
  name          text not null,
  name_en       text,
  -- 跨市場同主題 (例如三個市場各自的「抹茶」) 用同一個 tag 並排比較
  theme_tag     text,
  okr_year      int check (okr_year between 2020 and 2100),
  origin_type   public.origin_type,          -- (1) 緣由
  origin_note   text,
  common_notes  text,                        -- (5) 系列共通製作注意事項
  status        public.product_status not null default 'draft',
  owner_id      uuid references public.profiles (id) on delete set null,
  cover_path    text,                        -- storage: product-media/<path>
  sort_order    int not null default 0,
  created_by    uuid references public.profiles (id) on delete set null default auth.uid(),
  updated_by    uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index series_section_idx on public.series (section_id, sort_order);
create index series_theme_tag_idx on public.series (theme_tag) where theme_tag is not null;
create trigger series_updated_at before update on public.series
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 品項
-- -----------------------------------------------------------------------------
create table public.drinks (
  id            uuid primary key default gen_random_uuid(),
  series_id     uuid not null references public.series (id) on delete cascade,
  code          text,                        -- 研發編號
  name          text not null,               -- (2) 品項
  name_en       text,
  flavor        text,                        -- (4) 飲品介紹: 風味
  mouthfeel     text,                        --              口感
  visual        text,                        --              視覺
  prep_notes    text,                        -- (5) 品項個別製作注意事項
  pitch         text,                        -- (8) 30 秒銷售話術
  pitch_en      text,
  status        public.product_status not null default 'draft',
  image_path    text,                        -- storage: product-media/<path>
  sort_order    int not null default 0,
  created_by    uuid references public.profiles (id) on delete set null default auth.uid(),
  updated_by    uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index drinks_series_idx on public.drinks (series_id, sort_order);
create unique index drinks_code_uniq on public.drinks (code) where code is not null;
create trigger drinks_updated_at before update on public.drinks
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 原料庫 (全公司共用 chip library) 與單位
-- -----------------------------------------------------------------------------
create table public.units (
  code        text primary key,              -- g, ml, pcs …
  label       text not null,                 -- 顯示: 克、毫升、顆
  sort_order  int not null default 0
);

create table public.ingredient_categories (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,          -- 茶葉 / 糖漿 / 乳製品 / 配料 / 水果 …
  sort_order  int not null default 0
);

create table public.ingredients (
  id              uuid primary key default gen_random_uuid(),
  category_id     uuid references public.ingredient_categories (id) on delete set null,
  name            text not null,
  name_en         text,
  default_unit    text references public.units (code) on update cascade,
  default_amount  numeric(10, 2),            -- 點 chip 帶入的預設量
  -- (7) 原物料介紹
  supplier        text,
  origin          text,                      -- 產地
  process         text,                      -- 煮製 / 製程
  flavor          text,
  mouthfeel       text,
  visual          text,
  storage_note    text,                      -- 保存方式
  image_path      text,
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create unique index ingredients_name_uniq on public.ingredients (lower(name));
create index ingredients_category_idx on public.ingredients (category_id) where is_active;
create trigger ingredients_updated_at before update on public.ingredients
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 劑量表 (品項 × 杯型 × 溫度，可多版本，只有一版是現行版)
-- -----------------------------------------------------------------------------
create table public.recipes (
  id              uuid primary key default gen_random_uuid(),
  drink_id        uuid not null references public.drinks (id) on delete cascade,
  cup_size        public.cup_size not null default 'STD',
  temp            public.serve_temp not null default 'any',
  version         int not null default 1 check (version > 0),
  is_current      boolean not null default true,
  effective_date  date,
  cup_volume_ml   int check (cup_volume_ml > 0),
  -- 淬茶參數
  tea_ingredient_id uuid references public.ingredients (id) on delete set null,
  tea_grams       numeric(8, 2),
  water_ml        numeric(8, 2),
  water_temp_c    numeric(5, 1),
  steep_seconds   int,
  brew_notes      text,
  notes           text,
  created_by      uuid references public.profiles (id) on delete set null default auth.uid(),
  updated_by      uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  unique (drink_id, cup_size, temp, version)
);
create unique index recipes_one_current
  on public.recipes (drink_id, cup_size, temp) where is_current;
create trigger recipes_updated_at before update on public.recipes
  for each row execute function public.set_updated_at();

-- 劑量明細: 一行一個原料
create table public.recipe_items (
  id             uuid primary key default gen_random_uuid(),
  recipe_id      uuid not null references public.recipes (id) on delete cascade,
  ingredient_id  uuid not null references public.ingredients (id) on delete restrict,
  amount         numeric(10, 2),
  unit           text not null references public.units (code) on update cascade,
  step           text,                       -- 加入順序 / 步驟說明 (例如 "搖杯前")
  is_main        boolean not null default false,  -- (6) 主要原物料 → 自動列出
  note           text,
  sort_order     int not null default 0
);
create index recipe_items_recipe_idx on public.recipe_items (recipe_id, sort_order);
create index recipe_items_ingredient_idx on public.recipe_items (ingredient_id);

-- -----------------------------------------------------------------------------
-- 上市紀錄 (品項 × 市場) 與銷量
-- -----------------------------------------------------------------------------
create table public.launches (
  id           uuid primary key default gen_random_uuid(),
  drink_id     uuid not null references public.drinks (id) on delete cascade,
  market_id    uuid not null references public.markets (id) on delete restrict,
  kind         public.launch_kind not null default 'launch',
  launch_date  date,                         -- (9) 上市日期 (規劃中可空)
  end_date     date,                         -- 空 = 常態 / 未定
  status       public.launch_status not null default 'planning',
  campaign     text,                         -- 檔期 / 活動名稱
  stores_note  text,                         -- 上市門市說明
  price        numeric(10, 2),
  currency     text default 'TWD',
  cost         numeric(10, 2),
  note         text,
  created_by   uuid references public.profiles (id) on delete set null default auth.uid(),
  updated_by   uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (end_date is null or launch_date is null or end_date >= launch_date)
);
create index launches_date_idx on public.launches (launch_date);
create index launches_drink_idx on public.launches (drink_id);
create trigger launches_updated_at before update on public.launches
  for each row execute function public.set_updated_at();

-- (10) 上市銷量: 每筆上市紀錄 30 天 / 60 天各一筆
create table public.sales_stats (
  id            uuid primary key default gen_random_uuid(),
  launch_id     uuid not null references public.launches (id) on delete cascade,
  period_days   int not null check (period_days in (30, 60)),
  cups          int check (cups >= 0),
  share_pct     numeric(5, 2) check (share_pct between 0 and 100),
  share_basis   text,                        -- 佔比分母說明 (全飲品 / 同系列 / 同期新品)
  source        text,                        -- 資料來源 (營運提供 …)
  note          text,
  entered_by    uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (launch_id, period_days)
);
create trigger sales_stats_updated_at before update on public.sales_stats
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 素材: 掛在系列或品項上。照片存 Storage，影片存連結。
-- -----------------------------------------------------------------------------
create table public.assets (
  id            uuid primary key default gen_random_uuid(),
  series_id     uuid references public.series (id) on delete cascade,
  drink_id      uuid references public.drinks (id) on delete cascade,
  kind          public.asset_kind not null,
  title         text,
  storage_path  text,                        -- product-media bucket 內路徑
  external_url  text check (external_url is null or external_url ~* '^https?://'),
  marketing_ok  boolean not null default false,  -- 可給行銷使用
  sort_order    int not null default 0,
  created_by    uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  check ((series_id is not null) <> (drink_id is not null)),
  check (storage_path is not null or external_url is not null)
);
create index assets_series_idx on public.assets (series_id) where series_id is not null;
create index assets_drink_idx on public.assets (drink_id) where drink_id is not null;

-- -----------------------------------------------------------------------------
-- 修改紀錄
-- -----------------------------------------------------------------------------
create table public.change_log (
  id          bigint generated always as identity primary key,
  table_name  text not null,
  row_id      uuid,
  action      text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  actor_id    uuid default auth.uid(),
  old_data    jsonb,
  new_data    jsonb,
  changed_at  timestamptz not null default now()
);
create index change_log_row_idx on public.change_log (table_name, row_id, changed_at desc);

create or replace function public.log_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.change_log (table_name, row_id, action, actor_id, old_data, new_data)
  values (
    tg_table_name,
    coalesce((case when tg_op = 'DELETE' then old.id else new.id end), null),
    tg_op,
    auth.uid(),
    case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['series', 'drinks', 'recipes', 'ingredients', 'launches', 'sales_stats', 'assets']
  loop
    execute format(
      'create trigger %1$s_change_log after insert or update or delete on public.%1$I
         for each row execute function public.log_change()', t);
  end loop;
end;
$$;

-- 自動帶 updated_by
create or replace function public.set_updated_by()
returns trigger
language plpgsql
as $$
begin
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['series', 'drinks', 'recipes', 'launches']
  loop
    execute format(
      'create trigger %1$s_updated_by before update on public.%1$I
         for each row execute function public.set_updated_by()', t);
  end loop;
end;
$$;
