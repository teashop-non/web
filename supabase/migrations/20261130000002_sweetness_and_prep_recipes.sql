-- =============================================================================
-- 1. 甜度等級：每個品牌自己的甜度選項 (吃茶三千：完美 / 輕盈)，
--    劑量表每個甜度各記一個糖量 (recipe_sweetness)。有一列 = 有提供這個甜度。
-- 2. 門店半成品 (芋泥、無糖慕思、有糖慕思…)：原料勾 is_prep，
--    並有自己的製作劑量表 (prep_recipes / prep_recipe_items，可多版本)。
-- 可重複執行。
-- =============================================================================

-- 1. 甜度 -----------------------------------------------------------------------
create table if not exists public.sweetness_levels (
  id          uuid primary key default gen_random_uuid(),
  brand_id    uuid not null references public.brands (id) on delete cascade,
  name        text not null,
  sort_order  int not null default 0,
  created_at  timestamptz not null default now(),
  unique (brand_id, name)
);

alter table public.recipes
  add column if not exists sugar_ingredient_id uuid references public.ingredients (id) on delete set null,
  add column if not exists sugar_unit          text not null default 'g' references public.units (code) on update cascade;

create table if not exists public.recipe_sweetness (
  recipe_id  uuid not null references public.recipes (id) on delete cascade,
  level_id   uuid not null references public.sweetness_levels (id) on delete restrict,
  amount     numeric(8, 2) not null check (amount >= 0),
  primary key (recipe_id, level_id)
);

insert into public.sweetness_levels (brand_id, name, sort_order)
select b.id, v.name, v.sort_order
from public.brands b
join (values ('sanqian', '完美', 1), ('sanqian', '輕盈', 2)) as v(slug, name, sort_order) on v.slug = b.slug
on conflict (brand_id, name) do nothing;

-- 2. 門店半成品 -------------------------------------------------------------------
alter table public.ingredients add column if not exists is_prep boolean not null default false;

create table if not exists public.prep_recipes (
  id             uuid primary key default gen_random_uuid(),
  ingredient_id  uuid not null references public.ingredients (id) on delete cascade,
  version        int not null default 1 check (version > 0),
  is_current     boolean not null default true,
  yield_amount   numeric(10, 2),             -- 一批做出多少
  yield_unit     text references public.units (code) on update cascade,
  shelf_life     text,                       -- 保存期限 / 賞味時間
  method         text,                       -- 作法
  notes          text,
  created_by     uuid references public.profiles (id) on delete set null default auth.uid(),
  updated_by     uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (ingredient_id, version)
);
create unique index if not exists prep_recipes_one_current on public.prep_recipes (ingredient_id) where is_current;

create table if not exists public.prep_recipe_items (
  id              uuid primary key default gen_random_uuid(),
  prep_recipe_id  uuid not null references public.prep_recipes (id) on delete cascade,
  ingredient_id   uuid not null references public.ingredients (id) on delete restrict,
  amount          numeric(10, 2),
  unit            text not null references public.units (code) on update cascade,
  note            text,
  sort_order      int not null default 0
);
create index if not exists prep_recipe_items_recipe_idx on public.prep_recipe_items (prep_recipe_id, sort_order);
create index if not exists prep_recipe_items_ingredient_idx on public.prep_recipe_items (ingredient_id);

drop trigger if exists prep_recipes_updated_at on public.prep_recipes;
create trigger prep_recipes_updated_at before update on public.prep_recipes
  for each row execute function public.set_updated_at();
drop trigger if exists prep_recipes_updated_by on public.prep_recipes;
create trigger prep_recipes_updated_by before update on public.prep_recipes
  for each row execute function public.set_updated_by();
drop trigger if exists prep_recipes_change_log on public.prep_recipes;
create trigger prep_recipes_change_log after insert or update or delete on public.prep_recipes
  for each row execute function public.log_change();

-- RLS: 讀 = 已登入；甜度選項只有 admin 改，其餘 editor 可寫 -----------------------
alter table public.sweetness_levels   enable row level security;
alter table public.recipe_sweetness   enable row level security;
alter table public.prep_recipes       enable row level security;
alter table public.prep_recipe_items  enable row level security;

do $$
declare t text;
begin
  foreach t in array array['sweetness_levels', 'recipe_sweetness', 'prep_recipes', 'prep_recipe_items']
  loop
    execute format('drop policy if exists "%1$s: read" on public.%1$I', t);
    execute format('drop policy if exists "%1$s: write" on public.%1$I', t);
    execute format('create policy "%1$s: read" on public.%1$I for select to authenticated using (true)', t);
    execute format(
      'create policy "%1$s: write" on public.%1$I for all to authenticated using (%2$s) with check (%2$s)',
      t, case when t = 'sweetness_levels' then 'public.is_admin()' else 'public.is_editor()' end);
  end loop;
end;
$$;

grant select, insert, update, delete on
  public.sweetness_levels, public.recipe_sweetness, public.prep_recipes, public.prep_recipe_items
  to authenticated;
revoke all on public.sweetness_levels, public.recipe_sweetness, public.prep_recipes, public.prep_recipe_items from anon;

-- 劑量表存檔：p_header 多了 sugar_ingredient_id、sugar_unit、
-- sweetness: [{ "level_id": "...", "amount": 8 }]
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

-- 半成品製作劑量表存檔 (整張表一次存，可另存新版本)
-- p_header: { yield_amount, yield_unit, shelf_life, method, notes }
-- p_items:  [{ ingredient_id, amount, unit, note }]
create or replace function public.save_prep_recipe(
  p_ingredient_id uuid,
  p_header        jsonb,
  p_items         jsonb,
  p_new_version   boolean default false
)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_recipe_id uuid;
begin
  if not public.is_editor() then
    raise exception 'permission denied' using errcode = '42501';
  end if;
  if not exists (select 1 from public.ingredients where id = p_ingredient_id) then
    raise exception 'ingredient % not found', p_ingredient_id using errcode = 'P0002';
  end if;
  if exists (
    select 1 from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) it
    where (it ->> 'ingredient_id')::uuid = p_ingredient_id
  ) then
    raise exception '半成品的配方不能用到自己' using errcode = '22023';
  end if;

  update public.ingredients set is_prep = true where id = p_ingredient_id and not is_prep;

  select id into v_recipe_id from public.prep_recipes
  where ingredient_id = p_ingredient_id and is_current
  for update;

  if v_recipe_id is null or p_new_version then
    if v_recipe_id is not null then
      update public.prep_recipes set is_current = false where id = v_recipe_id;
    end if;
    insert into public.prep_recipes (ingredient_id, version, is_current)
    select p_ingredient_id, coalesce(max(version), 0) + 1, true
    from public.prep_recipes where ingredient_id = p_ingredient_id
    returning id into v_recipe_id;
  end if;

  update public.prep_recipes set
    yield_amount = nullif(p_header ->> 'yield_amount', '')::numeric,
    yield_unit   = nullif(p_header ->> 'yield_unit', ''),
    shelf_life   = nullif(p_header ->> 'shelf_life', ''),
    method       = nullif(p_header ->> 'method', ''),
    notes        = nullif(p_header ->> 'notes', '')
  where id = v_recipe_id;

  delete from public.prep_recipe_items where prep_recipe_id = v_recipe_id;
  insert into public.prep_recipe_items (prep_recipe_id, ingredient_id, amount, unit, note, sort_order)
  select v_recipe_id, (it ->> 'ingredient_id')::uuid, nullif(it ->> 'amount', '')::numeric,
         it ->> 'unit', nullif(it ->> 'note', ''), (ord - 1)::int
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t(it, ord);

  return v_recipe_id;
end;
$$;

revoke execute on function public.save_prep_recipe(uuid, jsonb, jsonb, boolean) from public, anon;
grant execute on function public.save_prep_recipe(uuid, jsonb, jsonb, boolean) to authenticated;
