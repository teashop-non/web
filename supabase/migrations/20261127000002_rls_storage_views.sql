-- =============================================================================
-- RLS: 登入者都可讀 (viewer)，editor / admin 可寫，admin 管帳號角色
-- 網站只給公司內部人員，所以沒有 anon 讀取權限
-- =============================================================================

alter table public.profiles              enable row level security;
alter table public.brands                enable row level security;
alter table public.sections              enable row level security;
alter table public.markets               enable row level security;
alter table public.series                enable row level security;
alter table public.drinks                enable row level security;
alter table public.units                 enable row level security;
alter table public.ingredient_categories enable row level security;
alter table public.ingredients           enable row level security;
alter table public.recipes               enable row level security;
alter table public.recipe_items          enable row level security;
alter table public.launches              enable row level security;
alter table public.sales_stats           enable row level security;
alter table public.assets                enable row level security;
alter table public.change_log            enable row level security;

-- profiles ---------------------------------------------------------------------
create policy "profiles: signed-in users read all"
  on public.profiles for select to authenticated using (true);

-- 自己只能改顯示名稱；角色由 admin 改 (見下方 trigger)
create policy "profiles: update self"
  on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

create policy "profiles: admin update any"
  on public.profiles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 非 admin 不能改 role (包含改自己的)
create or replace function public.guard_profile_role()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- auth.uid() 為 null = 從 Supabase SQL editor / service role 執行，允許 (用來指定第一個 admin)
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception 'only admins can change roles' using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger profiles_guard_role before update on public.profiles
  for each row execute function public.guard_profile_role();

-- 內容 table: 讀 = 已登入、寫 = editor ----------------------------------------
do $$
declare t text;
begin
  foreach t in array array[
    'brands', 'sections', 'markets', 'series', 'drinks', 'units',
    'ingredient_categories', 'ingredients', 'recipes', 'recipe_items',
    'launches', 'sales_stats', 'assets'
  ]
  loop
    execute format(
      'create policy "%1$s: read" on public.%1$I for select to authenticated using (true)', t);
    execute format(
      'create policy "%1$s: editor insert" on public.%1$I for insert to authenticated
         with check (public.is_editor())', t);
    execute format(
      'create policy "%1$s: editor update" on public.%1$I for update to authenticated
         using (public.is_editor()) with check (public.is_editor())', t);
    execute format(
      'create policy "%1$s: editor delete" on public.%1$I for delete to authenticated
         using (public.is_editor())', t);
  end loop;
end;
$$;

-- 品牌 / 分區 / 市場 結構只給 admin 改 (覆蓋上面 editor 的寫入政策)
do $$
declare t text;
begin
  foreach t in array array['brands', 'sections', 'markets']
  loop
    execute format('drop policy "%1$s: editor insert" on public.%1$I', t);
    execute format('drop policy "%1$s: editor update" on public.%1$I', t);
    execute format('drop policy "%1$s: editor delete" on public.%1$I', t);
    execute format(
      'create policy "%1$s: admin write" on public.%1$I for all to authenticated
         using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end;
$$;

-- 修改紀錄: editor 可讀，只能由 trigger 寫入
create policy "change_log: editor read"
  on public.change_log for select to authenticated using (public.is_editor());

-- =============================================================================
-- Storage: product-media bucket (私有，登入者讀、editor 寫)
-- 路徑慣例: series/<series_id>/<file>、drinks/<drink_id>/<file>、ingredients/<id>/<file>
-- =============================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'product-media', 'product-media', false, 10485760,
  array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif']
)
on conflict (id) do nothing;

create policy "product-media: signed-in read"
  on storage.objects for select to authenticated
  using (bucket_id = 'product-media');

create policy "product-media: editor insert"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'product-media' and public.is_editor());

create policy "product-media: editor update"
  on storage.objects for update to authenticated
  using (bucket_id = 'product-media' and public.is_editor())
  with check (bucket_id = 'product-media' and public.is_editor());

create policy "product-media: editor delete"
  on storage.objects for delete to authenticated
  using (bucket_id = 'product-media' and public.is_editor());

-- =============================================================================
-- Views (security_invoker: 套用呼叫者的 RLS)
-- =============================================================================

-- 上市排程列表 + 月份 bar chart 用
create view public.launch_schedule
with (security_invoker = true)
as
select
  l.id                as launch_id,
  l.kind,
  l.launch_date,
  l.end_date,
  l.status,
  l.campaign,
  l.stores_note,
  l.price,
  l.currency,
  l.cost,
  case when l.price > 0 and l.cost is not null
       then round((l.price - l.cost) / l.price * 100, 1) end as margin_pct,
  date_trunc('month', l.launch_date)::date as launch_month,
  d.id                as drink_id,
  d.code              as drink_code,
  d.name              as drink_name,
  d.image_path        as drink_image_path,
  s.id                as series_id,
  s.name              as series_name,
  sec.id              as section_id,
  sec.name            as section_name,
  b.id                as brand_id,
  b.slug              as brand_slug,
  b.name              as brand_name,
  m.id                as market_id,
  m.code              as market_code,
  m.name              as market_name,
  s30.cups            as cups_30,
  s30.share_pct       as share_30,
  s60.cups            as cups_60,
  s60.share_pct       as share_60
from public.launches l
join public.drinks d     on d.id = l.drink_id
join public.series s     on s.id = d.series_id
join public.sections sec on sec.id = s.section_id
join public.brands b     on b.id = sec.brand_id
join public.markets m    on m.id = l.market_id
left join public.sales_stats s30 on s30.launch_id = l.id and s30.period_days = 30
left join public.sales_stats s60 on s60.launch_id = l.id and s60.period_days = 60;

-- (6) 主要原物料: 由現行劑量表裡勾「主要」的原料自動列出
create view public.drink_main_ingredients
with (security_invoker = true)
as
select distinct on (r.drink_id, i.id)
  r.drink_id,
  i.id   as ingredient_id,
  i.name as ingredient_name,
  i.origin,
  i.process,
  i.flavor
from public.recipes r
join public.recipe_items ri on ri.recipe_id = r.id and ri.is_main
join public.ingredients i   on i.id = ri.ingredient_id
where r.is_current
order by r.drink_id, i.id;

-- =============================================================================
-- RPC: 一次儲存整張劑量表 (表頭 + 所有明細行)，在同一個 transaction 裡
--   p_new_version = true 時保留舊版，新增一版成為現行版
-- =============================================================================
create or replace function public.save_recipe(
  p_drink_id    uuid,
  p_cup_size    public.cup_size,
  p_temp        public.serve_temp,
  p_header      jsonb,
  p_items       jsonb,
  p_new_version boolean default false
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_allowed   public.cup_size[];
  v_recipe_id uuid;
  v_version   int;
begin
  if not public.is_editor() then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select b.cup_sizes into v_allowed
  from public.drinks d
  join public.series s     on s.id = d.series_id
  join public.sections sec on sec.id = s.section_id
  join public.brands b     on b.id = sec.brand_id
  where d.id = p_drink_id;

  if v_allowed is null then
    raise exception 'drink % not found', p_drink_id using errcode = 'P0002';
  end if;
  if not (p_cup_size = any (v_allowed)) then
    raise exception 'cup size % is not used by this brand', p_cup_size using errcode = '22023';
  end if;

  select id, version into v_recipe_id, v_version
  from public.recipes
  where drink_id = p_drink_id and cup_size = p_cup_size and temp = p_temp and is_current
  for update;

  if v_recipe_id is null or p_new_version then
    if v_recipe_id is not null then
      update public.recipes set is_current = false where id = v_recipe_id;
    end if;

    select coalesce(max(version), 0) + 1 into v_version
    from public.recipes
    where drink_id = p_drink_id and cup_size = p_cup_size and temp = p_temp;

    insert into public.recipes (drink_id, cup_size, temp, version, is_current)
    values (p_drink_id, p_cup_size, p_temp, v_version, true)
    returning id into v_recipe_id;
  end if;

  update public.recipes set
    effective_date    = nullif(p_header ->> 'effective_date', '')::date,
    cup_volume_ml     = nullif(p_header ->> 'cup_volume_ml', '')::int,
    tea_ingredient_id = nullif(p_header ->> 'tea_ingredient_id', '')::uuid,
    tea_grams         = nullif(p_header ->> 'tea_grams', '')::numeric,
    water_ml          = nullif(p_header ->> 'water_ml', '')::numeric,
    water_temp_c      = nullif(p_header ->> 'water_temp_c', '')::numeric,
    steep_seconds     = nullif(p_header ->> 'steep_seconds', '')::int,
    brew_notes        = nullif(p_header ->> 'brew_notes', ''),
    notes             = nullif(p_header ->> 'notes', '')
  where id = v_recipe_id;

  delete from public.recipe_items where recipe_id = v_recipe_id;

  insert into public.recipe_items
    (recipe_id, ingredient_id, amount, unit, step, is_main, note, sort_order)
  select
    v_recipe_id,
    (item ->> 'ingredient_id')::uuid,
    nullif(item ->> 'amount', '')::numeric,
    item ->> 'unit',
    nullif(item ->> 'step', ''),
    coalesce((item ->> 'is_main')::boolean, false),
    nullif(item ->> 'note', ''),
    (ord - 1)::int
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t(item, ord);

  return v_recipe_id;
end;
$$;

revoke execute on function public.save_recipe(uuid, public.cup_size, public.serve_temp, jsonb, jsonb, boolean) from public, anon;
grant execute on function public.save_recipe(uuid, public.cup_size, public.serve_temp, jsonb, jsonb, boolean) to authenticated;

-- =============================================================================
-- 明確授權: Supabase 專案若沒勾「Grant API access to new tables automatically」，
-- 新 table 不會自動開給 API。權限細節仍由上面的 RLS 控制。
-- =============================================================================
grant usage on schema public to authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on function public.is_editor(), public.is_admin(), public.current_role_name() to authenticated;
-- change_log 只能由 trigger 寫入
revoke insert, update, delete on public.change_log from authenticated;
-- 未登入者不能讀任何資料
revoke all on all tables in schema public from anon;
