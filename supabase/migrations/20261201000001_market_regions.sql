-- =============================================================================
-- 上市區域改成三層 + 細區域劑量調整 (2026-12-01)
--
-- 1. markets 變成樹狀，對應門市表的「區塊 > 上市區域 > 國家」:
--      level = 'block'  區塊      例如 亞太、北美、台灣 (原本的 TW / NA / APAC)
--      level = 'region' 上市區域  例如 新加坡、香港、東南亞、其他、美國、加拿大
--      level = 'sub'    細區域    例如 東南亞底下的 馬來西亞、菲律賓、印尼
--    上市紀錄 (launches) 可以掛在任何一層。喫茶小舖的 台灣直營 / 台灣加盟 是沒有上層的 region。
-- 2. series_markets: 系列直接勾選上市區域 (不用先建品項的上市紀錄)。
-- 3. recipes.market_id: 空 = 標準劑量表；有值 = 該區域的特殊劑量調整版。
--    save_recipe 多一個 p_market_id 參數。
-- =============================================================================

-- ---------------------------------------------------------------- 1. markets 樹狀
alter table public.markets
  add column if not exists level     text not null default 'region',
  add column if not exists parent_id uuid references public.markets (id) on delete restrict,
  add column if not exists is_active boolean not null default true,
  add column if not exists note      text;

alter table public.markets drop constraint if exists markets_level_check;
alter table public.markets add constraint markets_level_check
  check (level in ('block', 'region', 'sub'));
alter table public.markets drop constraint if exists markets_not_own_parent;
alter table public.markets add constraint markets_not_own_parent check (parent_id is distinct from id);

create index if not exists markets_parent_idx on public.markets (parent_id);

-- 上下層要同品牌，而且層級要對: block 沒有上層；region 的上層是 block (或沒有)；sub 的上層是 region
create or replace function public.check_market_parent()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  p public.markets%rowtype;
begin
  if new.level = 'block' then
    if new.parent_id is not null then
      raise exception '區塊不能有上層' using errcode = '23514';
    end if;
    return new;
  end if;

  if new.parent_id is null then
    if new.level = 'sub' then
      raise exception '細區域要選所屬的上市區域' using errcode = '23514';
    end if;
    return new;
  end if;

  select * into p from public.markets where id = new.parent_id;
  if p.brand_id is distinct from new.brand_id then
    raise exception '上層區域要是同一個品牌' using errcode = '23514';
  end if;
  if new.level = 'region' and p.level <> 'block' then
    raise exception '上市區域的上層要是區塊' using errcode = '23514';
  end if;
  if new.level = 'sub' and p.level <> 'region' then
    raise exception '細區域的上層要是上市區域' using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists markets_check_parent on public.markets;
create trigger markets_check_parent before insert or update on public.markets
  for each row execute function public.check_market_parent();

-- 吃茶三千: 原本的 台灣 / 北美 / 亞太 變成區塊 (已有的上市紀錄不受影響)
update public.markets m set level = 'block', parent_id = null
from public.brands b
where b.id = m.brand_id and b.slug = 'sanqian' and m.code in ('TW', 'NA', 'APAC');

-- 上市區域 (依 2026-12-01 門市表)
insert into public.markets (brand_id, code, name, name_en, level, parent_id, sort_order)
select b.id, v.code, v.name, v.name_en, 'region', p.id, v.sort_order
from public.brands b
join (values
  ('TW',   'TW-ALL', '台灣',   'Taiwan',          11),
  ('NA',   'US',     '美國',   'United States',   21),
  ('NA',   'CA',     '加拿大', 'Canada',          22),
  ('APAC', 'SG',     '新加坡', 'Singapore',       31),
  ('APAC', 'HK',     '香港',   'Hong Kong',       32),
  ('APAC', 'TH',     '泰國',   'Thailand',        33),
  ('APAC', 'SEA',    '東南亞', 'Southeast Asia',  34),
  ('APAC', 'APAC-OTHER', '其他', 'Other',         35)
) as v(parent_code, code, name, name_en, sort_order) on true
join public.markets p on p.brand_id = b.id and p.code = v.parent_code
where b.slug = 'sanqian'
on conflict (brand_id, code) do nothing;

-- 細區域 (國家)
insert into public.markets (brand_id, code, name, name_en, level, parent_id, sort_order)
select b.id, v.code, v.name, v.name_en, 'sub', p.id, v.sort_order
from public.brands b
join (values
  ('SEA',        'MY', '馬來西亞',         'Malaysia',              1),
  ('SEA',        'PH', '菲律賓',           'Philippines',           2),
  ('SEA',        'ID', '印尼',             'Indonesia',             3),
  ('APAC-OTHER', 'AU', '澳洲',             'Australia',             1),
  ('APAC-OTHER', 'RU', '俄羅斯',           'Russia',                2),
  ('APAC-OTHER', 'MO', '澳門',             'Macao',                 3),
  ('APAC-OTHER', 'AE', '阿拉伯聯合大公國', 'United Arab Emirates',  4),
  ('APAC-OTHER', 'CN', '中國',             'China',                 5)
) as v(parent_code, code, name, name_en, sort_order) on true
join public.markets p on p.brand_id = b.id and p.code = v.parent_code
where b.slug = 'sanqian'
on conflict (brand_id, code) do nothing;

-- ---------------------------------------------------------------- 2. 系列的上市區域
create table if not exists public.series_markets (
  series_id  uuid not null references public.series (id) on delete cascade,
  market_id  uuid not null references public.markets (id) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (series_id, market_id)
);
create index if not exists series_markets_market_idx on public.series_markets (market_id);

alter table public.series_markets enable row level security;
drop policy if exists "series_markets: read" on public.series_markets;
create policy "series_markets: read" on public.series_markets for select to authenticated using (true);
drop policy if exists "series_markets: editor insert" on public.series_markets;
create policy "series_markets: editor insert" on public.series_markets for insert to authenticated
  with check (public.is_editor());
drop policy if exists "series_markets: editor delete" on public.series_markets;
create policy "series_markets: editor delete" on public.series_markets for delete to authenticated
  using (public.is_editor());
grant select, insert, delete on public.series_markets to authenticated;
revoke all on public.series_markets from anon;

-- 一次換掉系列的上市區域 (同一個 transaction)
create or replace function public.set_series_markets(p_series_id uuid, p_market_ids uuid[])
returns void
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if not public.is_editor() then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  if exists (
    select 1
    from unnest(coalesce(p_market_ids, '{}')) as x(id)
    left join public.markets m on m.id = x.id
    left join public.series s on s.id = p_series_id
    left join public.sections sec on sec.id = s.section_id
    where m.id is null or m.brand_id is distinct from sec.brand_id
  ) then
    raise exception '上市區域要是這個品牌的' using errcode = '22023';
  end if;

  delete from public.series_markets
  where series_id = p_series_id and not (market_id = any (coalesce(p_market_ids, '{}')));

  insert into public.series_markets (series_id, market_id)
  select p_series_id, x.id from unnest(coalesce(p_market_ids, '{}')) as x(id)
  on conflict do nothing;
end;
$$;
revoke execute on function public.set_series_markets(uuid, uuid[]) from public, anon;
grant execute on function public.set_series_markets(uuid, uuid[]) to authenticated;

-- ---------------------------------------------------------------- 3. 區域劑量調整
alter table public.recipes
  add column if not exists market_id uuid references public.markets (id) on delete restrict;

-- 唯一性加上區域 (空 = 標準版，也要彼此唯一 → nulls not distinct)
do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.recipes'::regclass and contype = 'u'
      and pg_get_constraintdef(oid) like '%(drink_id, cup_size, temp, version)%'
  loop
    execute format('alter table public.recipes drop constraint %I', c);
  end loop;
end;
$$;
alter table public.recipes drop constraint if exists recipes_drink_market_version_key;
alter table public.recipes add constraint recipes_drink_market_version_key
  unique nulls not distinct (drink_id, cup_size, temp, market_id, version);

drop index if exists public.recipes_one_current;
create unique index recipes_one_current
  on public.recipes (drink_id, cup_size, temp, market_id) nulls not distinct where is_current;

-- 主要原物料只看標準版劑量表
create or replace view public.drink_main_ingredients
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
where r.is_current and r.market_id is null
order by r.drink_id, i.id;

drop function if exists public.save_recipe(uuid, public.cup_size, public.serve_temp, jsonb, jsonb, boolean);

create or replace function public.save_recipe(
  p_drink_id    uuid,
  p_cup_size    public.cup_size,
  p_temp        public.serve_temp,
  p_header      jsonb,
  p_items       jsonb,
  p_new_version boolean default false,
  p_market_id   uuid default null
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_allowed   public.cup_size[];
  v_brand_id  uuid;
  v_recipe_id uuid;
  v_version   int;
begin
  if not public.is_editor() then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select b.cup_sizes, b.id into v_allowed, v_brand_id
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
  if p_market_id is not null
     and not exists (select 1 from public.markets where id = p_market_id and brand_id = v_brand_id) then
    raise exception '區域要是這個品牌的' using errcode = '22023';
  end if;

  select id, version into v_recipe_id, v_version
  from public.recipes
  where drink_id = p_drink_id and cup_size = p_cup_size and temp = p_temp
    and market_id is not distinct from p_market_id and is_current
  for update;

  if v_recipe_id is null or p_new_version then
    if v_recipe_id is not null then
      update public.recipes set is_current = false where id = v_recipe_id;
    end if;

    select coalesce(max(version), 0) + 1 into v_version
    from public.recipes
    where drink_id = p_drink_id and cup_size = p_cup_size and temp = p_temp
      and market_id is not distinct from p_market_id;

    insert into public.recipes (drink_id, cup_size, temp, market_id, version, is_current)
    values (p_drink_id, p_cup_size, p_temp, p_market_id, v_version, true)
    returning id into v_recipe_id;
  end if;

  update public.recipes set
    effective_date      = nullif(p_header ->> 'effective_date', '')::date,
    cup_volume_ml       = nullif(p_header ->> 'cup_volume_ml', '')::int,
    tea_ingredient_id   = nullif(p_header ->> 'tea_ingredient_id', '')::uuid,
    tea_grams           = nullif(p_header ->> 'tea_grams', '')::numeric,
    water_ml            = nullif(p_header ->> 'water_ml', '')::numeric,
    water_temp_c        = nullif(p_header ->> 'water_temp_c', '')::numeric,
    steep_seconds       = nullif(p_header ->> 'steep_seconds', '')::int,
    brew_notes          = nullif(p_header ->> 'brew_notes', ''),
    notes               = nullif(p_header ->> 'notes', ''),
    sugar_ingredient_id = nullif(p_header ->> 'sugar_ingredient_id', '')::uuid,
    sugar_unit          = coalesce(nullif(p_header ->> 'sugar_unit', ''), 'g')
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

  delete from public.recipe_sweetness where recipe_id = v_recipe_id;
  insert into public.recipe_sweetness (recipe_id, level_id, amount)
  select v_recipe_id, l.id, (sw ->> 'amount')::numeric
  from jsonb_array_elements(coalesce(p_header -> 'sweetness', '[]'::jsonb)) as sw
  join public.sweetness_levels l on l.id = (sw ->> 'level_id')::uuid and l.brand_id = v_brand_id
  where nullif(sw ->> 'amount', '') is not null;

  return v_recipe_id;
end;
$$;
revoke execute on function public.save_recipe(uuid, public.cup_size, public.serve_temp, jsonb, jsonb, boolean, uuid) from public, anon;
grant execute on function public.save_recipe(uuid, public.cup_size, public.serve_temp, jsonb, jsonb, boolean, uuid) to authenticated;

notify pgrst, 'reload schema';
