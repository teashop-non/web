-- =============================================================================
-- 劑量表加兩種正式欄位 (2026-12-03，Non 要求)
-- 1. 加料版：同一杯加料時，糖量和部分劑量不一樣
--    recipes.topping_note            加料說明 (例如「加料秤 125g：珍珠 / 椰果…」)；空 = 沒有加料版
--    recipe_sweetness.topping_amount 加料版糖量 (每個甜度)
--    recipe_items.topping_amount     加料版份量；空 = 跟不加料一樣
-- 2. 果糖機按鍵：喫茶小舖的甜度是果糖機按鍵 (例如「0.7+0.2」「1-1+」)，不是實際重量 / 容量
--    recipe_sweetness.sugar_key      按鍵設定 (照原樣存文字)
--    recipe_sweetness.amount         改成可以空白 (只有按鍵、沒有克數時)
--    units 加 oz
-- 可重複執行。
-- =============================================================================

insert into public.units (code, label, sort_order) values ('oz', 'oz 盎司', 10)
on conflict (code) do nothing;

alter table public.recipes          add column if not exists topping_note   text;
alter table public.recipe_items     add column if not exists topping_amount numeric(10, 2);
alter table public.recipe_sweetness add column if not exists topping_amount numeric(8, 2);
alter table public.recipe_sweetness add column if not exists sugar_key      text;
alter table public.recipe_sweetness alter column amount drop not null;

alter table public.recipe_items drop constraint if exists recipe_items_topping_amount_check;
alter table public.recipe_items add constraint recipe_items_topping_amount_check
  check (topping_amount is null or topping_amount >= 0);
alter table public.recipe_sweetness drop constraint if exists recipe_sweetness_value_check;
alter table public.recipe_sweetness add constraint recipe_sweetness_value_check
  check ((amount is not null or nullif(btrim(sugar_key), '') is not null)
         and (topping_amount is null or topping_amount >= 0));

-- 舊的 6 個參數版本 (沒有區域) 如果還在，會讓網站呼叫時對不到是哪一個，先刪掉
drop function if exists public.save_recipe(uuid, public.cup_size, public.serve_temp, jsonb, jsonb, boolean);

-- save_recipe：header.topping_note；header.sweetness 每筆多 topping_amount、sugar_key；items 每筆多 topping_amount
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
    topping_note        = nullif(p_header ->> 'topping_note', ''),
    sugar_ingredient_id = nullif(p_header ->> 'sugar_ingredient_id', '')::uuid,
    sugar_unit          = coalesce(nullif(p_header ->> 'sugar_unit', ''), 'g')
  where id = v_recipe_id;

  delete from public.recipe_items where recipe_id = v_recipe_id;
  insert into public.recipe_items
    (recipe_id, ingredient_id, amount, topping_amount, unit, step, is_main, note, sort_order)
  select
    v_recipe_id,
    (item ->> 'ingredient_id')::uuid,
    nullif(item ->> 'amount', '')::numeric,
    nullif(item ->> 'topping_amount', '')::numeric,
    item ->> 'unit',
    nullif(item ->> 'step', ''),
    coalesce((item ->> 'is_main')::boolean, false),
    nullif(item ->> 'note', ''),
    (ord - 1)::int
  from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) with ordinality as t(item, ord);

  delete from public.recipe_sweetness where recipe_id = v_recipe_id;
  insert into public.recipe_sweetness (recipe_id, level_id, amount, topping_amount, sugar_key)
  select v_recipe_id, l.id,
         nullif(sw ->> 'amount', '')::numeric,
         nullif(sw ->> 'topping_amount', '')::numeric,
         nullif(btrim(sw ->> 'sugar_key'), '')
  from jsonb_array_elements(coalesce(p_header -> 'sweetness', '[]'::jsonb)) as sw
  join public.sweetness_levels l on l.id = (sw ->> 'level_id')::uuid and l.brand_id = v_brand_id
  where nullif(sw ->> 'amount', '') is not null or nullif(btrim(sw ->> 'sugar_key'), '') is not null;

  return v_recipe_id;
end;
$$;
revoke execute on function public.save_recipe(uuid, public.cup_size, public.serve_temp, jsonb, jsonb, boolean, uuid) from public, anon;
grant execute on function public.save_recipe(uuid, public.cup_size, public.serve_temp, jsonb, jsonb, boolean, uuid) to authenticated;

notify pgrst, 'reload schema';
