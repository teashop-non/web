-- =============================================================================
-- 2027 飲品劑量表匯入 (2026-12-02)
--   來源：三千2027飲品-劑量表_有編號1201r.xlsx、小舖2027飲品.xlsx
--   內容：新原料、系列 (沒有就新增)、品項、劑量表 (含甜度、加料版、果糖機按鍵)、門店半成品製作劑量表
--   第 2 版 (2026-12-03)：依 Non 回覆修正
--     ・劑量表加正式欄位：加料版糖量 / 份量 / 加料說明、果糖機按鍵 (最上面「0. 資料庫欄位」那段)
--     ・小舖甜度照果糖機按鍵原樣存 (0.7+0.2 不換算)，不顯示單位
--     ・全小舖草莓編號改 RD-261130-A-0007 ~ 0012
--     ・RD-261130-B-0005 舊劑量表直接刪除
--     ・新版茶包：茉莉綠茶（新版）A-O-T-0013、文山青茶（4號）A-O-T-0014 (和使用中的舊茶分開)
--   第 1 版跑過或沒跑過都可以直接跑這一版。
--
-- 用法：Supabase → SQL Editor → New query，整段貼上後按 Run。
-- 可重複執行：同研發編號的品項會更新名稱 / 系列，劑量表覆寫「標準版」現行版
--             (區域特殊劑量調整版不動)；網站上手動填的品項備註不會被蓋掉。
-- 整段是一個交易：中間任何一步出錯，全部都不會寫進去。
-- =============================================================================

begin;

-- =============================================================================
-- 0. 資料庫欄位 (同 repo 的 supabase/migrations/20261203000001_recipe_topping_and_sugar_keys.sql)
-- =============================================================================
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



-- 找原料：先找該品牌自己的，沒有再找兩品牌共用的
create or replace function pg_temp.ing(p_name text, p_brand text)
returns uuid language sql stable as $$
  select i.id from public.ingredients i
  left join public.brands b on b.id = i.brand_id
  where lower(i.name) = lower(p_name) and (b.slug = p_brand or i.brand_id is null)
  order by i.brand_id nulls last
  limit 1
$$;

-- 找系列，沒有就新增
create or replace function pg_temp.series(p_brand text, p_section text, p_name text, p_year int)
returns uuid language plpgsql as $$
declare v_section uuid; v_series uuid;
begin
  select sec.id into v_section from public.sections sec
  join public.brands b on b.id = sec.brand_id
  where b.slug = p_brand and sec.slug = p_section;
  if v_section is null then raise exception '找不到分區 % / %', p_brand, p_section; end if;

  select id into v_series from public.series
  where section_id = v_section and name = p_name order by created_at limit 1;
  if v_series is null then
    insert into public.series (section_id, name, okr_year, status, sort_order, created_by, updated_by)
    select v_section, p_name, p_year, 'developing', coalesce(max(sort_order), 0) + 1, null, null
    from public.series where section_id = v_section
    returning id into v_series;
  end if;
  return v_series;
end;
$$;

-- 品項：有研發編號用編號對；沒有編號用「系列 + 名稱」對
create or replace function pg_temp.drink(p_brand text, p_section text, p_series text, p_code text, p_name text,
                                         p_sort int, p_prep_notes text)
returns uuid language plpgsql as $$
declare v_series uuid := pg_temp.series(p_brand, p_section, p_series, 2027); v_drink uuid;
begin
  if p_code is not null then
    select id into v_drink from public.drinks where code = p_code;
  end if;
  -- 沒有編號，或第 1 版匯入時編號留空的 (全小舖草莓)：用「系列 + 名稱」對
  if v_drink is null then
    select id into v_drink from public.drinks where series_id = v_series and name = p_name and code is null;
  end if;

  if v_drink is null then
    insert into public.drinks (series_id, code, name, status, sort_order, prep_notes, created_by, updated_by)
    values (v_series, p_code, p_name, 'developing', p_sort, p_prep_notes, null, null)
    returning id into v_drink;
  else
    update public.drinks set
      series_id  = v_series,
      code       = coalesce(p_code, code),
      name       = p_name,
      -- 網站上手動改過的備註保留；第 1 版匯入留的「原表研發編號…待確認」換掉
      prep_notes = case when coalesce(prep_notes, '') = '' or prep_notes like '%原表研發編號%待確認%'
                        then p_prep_notes else prep_notes end
    where id = v_drink;
  end if;
  return v_drink;
end;
$$;

create temp table imported_recipes (drink_id uuid, cup_size public.cup_size, temp public.serve_temp) on commit drop;

-- 寫一張劑量表 (標準版、覆寫現行版)
-- header: {tea, tea_grams, brew_notes, notes, topping_note, sugar, sugar_unit, cup_volume_ml,
--          sweetness: {"完美": {"amount": 8, "topping_amount": 6, "sugar_key": null}}}
-- items:  [{name, amount, topping_amount, unit, note, is_main}]
create or replace function pg_temp.put_recipe(p_code text, p_name text, p_brand text, p_cup text, p_temp text,
                                              p_header jsonb, p_items jsonb)
returns void language plpgsql as $$
declare
  v_drink uuid;
  v_recipe uuid;
  v_missing text;
  v_cup public.cup_size := p_cup::public.cup_size;
  v_temp public.serve_temp := p_temp::public.serve_temp;
begin
  if p_code is not null then
    select id into v_drink from public.drinks where code = p_code;
  else
    select d.id into v_drink from public.drinks d
    join public.series s on s.id = d.series_id
    join public.sections sec on sec.id = s.section_id
    join public.brands b on b.id = sec.brand_id and b.slug = p_brand
    where d.name = p_name and d.code is null;
  end if;
  if v_drink is null then raise exception '找不到品項 % %', p_code, p_name; end if;

  select string_agg(it ->> 'name', '、') into v_missing
  from jsonb_array_elements(p_items) it where pg_temp.ing(it ->> 'name', p_brand) is null;
  if v_missing is not null then raise exception '% 原料庫找不到：%', p_name, v_missing; end if;
  if p_header ->> 'tea' is not null and pg_temp.ing(p_header ->> 'tea', p_brand) is null then
    raise exception '% 茶葉找不到：%', p_name, p_header ->> 'tea';
  end if;

  select id into v_recipe from public.recipes
  where drink_id = v_drink and cup_size = v_cup and temp = v_temp and market_id is null and is_current;
  if v_recipe is null then
    insert into public.recipes (drink_id, cup_size, temp, version, is_current, created_by, updated_by)
    select v_drink, v_cup, v_temp, coalesce(max(version), 0) + 1, true, null, null
    from public.recipes where drink_id = v_drink and cup_size = v_cup and temp = v_temp and market_id is null
    returning id into v_recipe;
  end if;

  update public.recipes set
    tea_ingredient_id   = pg_temp.ing(p_header ->> 'tea', p_brand),
    tea_grams           = (p_header ->> 'tea_grams')::numeric,
    brew_notes          = p_header ->> 'brew_notes',
    notes               = p_header ->> 'notes',
    topping_note        = p_header ->> 'topping_note',
    cup_volume_ml       = (p_header ->> 'cup_volume_ml')::int,
    sugar_ingredient_id = pg_temp.ing(p_header ->> 'sugar', p_brand),
    sugar_unit          = coalesce(p_header ->> 'sugar_unit', 'g')
  where id = v_recipe;

  delete from public.recipe_sweetness where recipe_id = v_recipe;
  insert into public.recipe_sweetness (recipe_id, level_id, amount, topping_amount, sugar_key)
  select v_recipe, l.id, (sw.value ->> 'amount')::numeric, (sw.value ->> 'topping_amount')::numeric, sw.value ->> 'sugar_key'
  from jsonb_each(coalesce(p_header -> 'sweetness', '{}'::jsonb)) sw
  join public.sweetness_levels l on l.name = sw.key
  join public.brands b on b.id = l.brand_id and b.slug = p_brand;
  if (select count(*) from public.recipe_sweetness where recipe_id = v_recipe)
     <> (select count(*) from jsonb_object_keys(coalesce(p_header -> 'sweetness', '{}'::jsonb))) then
    raise exception '% 有甜度名稱對不到 (喫茶小舖要先跑 2026-11-30-喫茶小舖甜度.sql)', p_name;
  end if;

  delete from public.recipe_items where recipe_id = v_recipe;
  insert into public.recipe_items (recipe_id, ingredient_id, amount, topping_amount, unit, is_main, note, sort_order)
  select v_recipe, pg_temp.ing(it ->> 'name', p_brand), (it ->> 'amount')::numeric, (it ->> 'topping_amount')::numeric, it ->> 'unit',
         coalesce((it ->> 'is_main')::boolean, false), it ->> 'note', (ord - 1)::int
  from jsonb_array_elements(p_items) with ordinality as t(it, ord);

  insert into imported_recipes values (v_drink, v_cup, v_temp);
end;
$$;

-- 半成品製作劑量表 (覆寫現行版)
create or replace function pg_temp.put_prep(p_brand text, p_name text, p_header jsonb, p_items jsonb)
returns void language plpgsql as $$
declare v_ing uuid := pg_temp.ing(p_name, p_brand); v_prep uuid; v_missing text;
begin
  if v_ing is null then raise exception '找不到半成品 %', p_name; end if;
  select string_agg(it ->> 'name', '、') into v_missing
  from jsonb_array_elements(p_items) it where pg_temp.ing(it ->> 'name', p_brand) is null;
  if v_missing is not null then raise exception '% 原料庫找不到：%', p_name, v_missing; end if;

  update public.ingredients set is_prep = true where id = v_ing;
  select id into v_prep from public.prep_recipes where ingredient_id = v_ing and is_current;
  if v_prep is null then
    insert into public.prep_recipes (ingredient_id, version, is_current, created_by, updated_by)
    select v_ing, coalesce(max(version), 0) + 1, true, null, null from public.prep_recipes where ingredient_id = v_ing
    returning id into v_prep;
  end if;
  update public.prep_recipes set
    yield_amount = (p_header ->> 'yield_amount')::numeric,
    yield_unit   = p_header ->> 'yield_unit',
    shelf_life   = p_header ->> 'shelf_life',
    method       = p_header ->> 'method',
    notes        = p_header ->> 'notes'
  where id = v_prep;

  delete from public.prep_recipe_items where prep_recipe_id = v_prep;
  insert into public.prep_recipe_items (prep_recipe_id, ingredient_id, amount, unit, note, sort_order)
  select v_prep, pg_temp.ing(it ->> 'name', p_brand), (it ->> 'amount')::numeric, it ->> 'unit', it ->> 'note', (ord - 1)::int
  from jsonb_array_elements(p_items) with ordinality as t(it, ord);
end;
$$;

-- 1. 新原料 (劑量表用到、原料庫還沒有的)。狀態先設「研發候選」，編號等確認後再填。
insert into public.ingredients (brand_id, category_id, name, default_unit, is_prep, status, storage_note)
select b.id, c.id, v.name, v.unit, v.is_prep, '研發候選', v.note
from (values
  ('sanqian', '茶葉', '蜜香', 'g', false, 'phase 特調用茶葉 (原表寫「蜜香13g / 9g」，萃茶鍵：鳳眉)'),
  ('sanqian', '水果 / 果醬', '檸檬汁', 'g', false, null),
  ('sanqian', '粉類', '抹茶粉', 'g', false, null),
  ('sanqian', '乳製品', '植脂乳', 'g', false, '半成品材料 (慕思 / 奶油槍奶蓋)'),
  ('sanqian', '粉類', '蜜香茶粉', 'g', false, '蜜香慕思材料'),
  ('sanqian', '糖 / 糖漿', '白砂糖', 'g', false, null),
  ('sanqian', '其他', '海鹽', 'g', false, null),
  ('sanqian', '其他', '濃縮咖啡液', 'g', false, '需前一天放冷藏退冰'),
  ('sanqian', '糖 / 糖漿', '黑糖醬', 'g', false, '熔岩黑糖波霸用'),
  ('sanqian', '配料', '麻糬', 'g', false, null),
  ('sanqian', '配料', '芋圓', 'g', false, null),
  ('sanqian', '粉類', '芝麻粉', 'g', false, null),
  ('sanqian', '水果 / 果醬', '水蜜桃果粒', 'g', false, null),
  ('sanqian', '水果 / 果醬', '水蜜桃果漿', 'g', false, null),
  ('sanqian', '糖 / 糖漿', '薄荷糖漿', 'g', false, null),
  ('sanqian', '水果 / 果醬', '芭樂泥', 'g', false, '冷凍芭樂'),
  ('sanqian', '糖 / 糖漿', '芭樂糖漿', 'g', false, null),
  ('sanqian', '水果 / 果醬', '鮮百香汁', 'g', false, null),
  ('sanqian', '水果 / 果醬', '葡萄果漿', 'g', false, '可能與「巨峰葡萄糖漿」是同一個，待確認'),
  ('sanqian', '水果 / 果醬', '芒果漿', 'g', false, '原表寫「芒果35g / 芒果漿」；可能與「芒果果露」是同一個，待確認'),
  ('sanqian', '乳製品', '優格', 'g', false, '使用前須先攪拌均勻'),
  ('sanqian', '乳製品', '煉乳', 'g', false, null),
  ('sanqian', '其他', '綠豆蔻', 'pcs', false, null),
  ('sanqian', '水果 / 果醬', '鳳梨湯', 'g', false, null),
  ('sanqian', '水果 / 果醬', '檸檬切片', 'slice', false, null),
  (null, '冰 / 水', 'RO水', 'g', false, null),
  ('sanqian', '其他', '稀釋咖啡液', 'g', true, null),
  ('sanqian', '乳製品', '蜜香慕思', 'g', true, null),
  ('sanqian', '乳製品', '抹茶慕思', 'g', true, null),
  ('sanqian', '其他', '抹茶水', 'g', true, null),
  ('sanqian', '乳製品', '奶油槍抹茶奶蓋', 'g', true, null),
  ('sanqian', '糖 / 糖漿', '掛杯用濃縮黑糖', 'g', true, null),
  ('xiaopu', '水果 / 果醬', '蘋果丁', 'g', false, '退冰方式同檸檬汁；退冰後品保 D+3，須全程冰鎮'),
  ('xiaopu', '水果 / 果醬', '蘋果醬', 'g', false, null),
  ('xiaopu', '乳製品', '冰淇淋', 'g', false, null),
  ('xiaopu', '乳製品', '優酪乳', 'ml', false, null),
  ('xiaopu', '糖 / 糖漿', '二砂糖', 'g', false, null),
  ('xiaopu', '水果 / 果醬', '草莓丁', 'g', false, '秤完要立即放回冷凍，避免解凍結塊'),
  ('xiaopu', '其他', '薰衣草', 'g', false, null),
  ('xiaopu', '茶葉', '茉莉綠茶（新版）', 'pcs', false, '新版茶包；和現在使用中的「茉莉綠茶」A-O-T-0007 不同'),
  ('xiaopu', '茶葉', '文山青茶（4號）', 'pcs', false, '新版茶包')
) as v(brand_slug, category, name, unit, is_prep, note)
left join public.brands b on b.slug = v.brand_slug
left join public.ingredient_categories c on c.name = v.category
on conflict (coalesce(brand_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name)) do update set
  is_prep = ingredients.is_prep or excluded.is_prep, is_active = true;

update public.ingredients i set is_prep = true from public.brands b
where b.id = i.brand_id and b.slug = 'xiaopu' and i.name = '草莓果醬';

-- 第一版匯入把煮茶表寫到舊的「茉莉綠茶」，那是使用中的舊版茶，清掉
update public.ingredients i set process = null from public.brands b
where b.id = i.brand_id and b.slug = 'xiaopu' and i.name = '茉莉綠茶' and i.process like '茶包廚房煮茶表%';

update public.ingredients i set code = 'A-O-T-0013', process = '茶包廚房煮茶表（電磁爐版）
・水 4000cc、冰塊 2000g、總茶量 6000cc、茶包 2包
・水 2000cc、冰塊 1000g、總茶量 3000cc、茶包 1包
・時間 4分30秒，時效 4小時
流程：(備茶桶→量水到鍋子→「蓋鍋蓋」火力7煮至大滾→倒水入茶桶→放茶包→上蓋→按計時器→撈茶包→量冰塊→倒冰塊→攪拌至冰塊融解→上蓋→上架)
＊大滾判定標準：鍋蓋邊緣持續排出大量蒸氣，且蒸氣呈明顯、連續噴出的狀態，即判定為大滾。
＊水入鍋中蓋上鍋蓋，火力7，約50秒會開始冒出蒸氣，約1分20秒會至大滾
煮法：1.將4000cc的熱水煮滾倒入茶桶
2.將茶包放入後上蓋
3.計時時間到,將茶包撈起
4.倒入2000克的冰塊於茶桶攪拌,待冰融解後,即可試茶上架'
from public.brands b
where b.id = i.brand_id and b.slug = 'xiaopu' and i.name = '茉莉綠茶（新版）';

update public.ingredients i set code = 'A-O-T-0014', process = '茶包廚房煮茶表（電磁爐版）
・水 4000cc、冰塊 2000g、總茶量 6000cc、茶包 2包
・水 2000cc、冰塊 1000g、總茶量 3000cc、茶包 1包
・時間 9分30秒，時效 3小時
流程：(備茶桶→量水到鍋子→「蓋鍋蓋」火力7煮至大滾→倒水入茶桶→放茶包→上蓋→按計時器→撈茶包→量冰塊→倒冰塊→攪拌至冰塊融解→上蓋→上架)
＊大滾判定標準：鍋蓋邊緣持續排出大量蒸氣，且蒸氣呈明顯、連續噴出的狀態，即判定為大滾。
＊水入鍋中蓋上鍋蓋，火力7，約50秒會開始冒出蒸氣，約1分20秒會至大滾
煮法：1.將4000cc的熱水煮滾倒入茶桶
2.將茶包放入後上蓋
3.計時時間到,將茶包撈起
4.倒入2000克的冰塊於茶桶攪拌,待冰融解後,即可試茶上架'
from public.brands b
where b.id = i.brand_id and b.slug = 'xiaopu' and i.name = '文山青茶（4號）';

-- 2. 系列：沒有就新增 (phase特調、瓦羅蘭聯名 是新的)
select pg_temp.series('sanqian', 'shared', '凝蜜韻紅茶', 2026);
select pg_temp.series('sanqian', 'shared', 'phase特調', 2027);
select pg_temp.series('sanqian', 'tw', '抹茶', 2027);
select pg_temp.series('sanqian', 'na', '芋頭粉粿', 2027);
select pg_temp.series('sanqian', 'apac', '芋頭麻糬', 2027);
select pg_temp.series('sanqian', 'na', '抹茶', 2027);
select pg_temp.series('sanqian', 'shared', '水蜜桃', 2027);
select pg_temp.series('sanqian', 'shared', '芝麻', 2027);
select pg_temp.series('sanqian', 'apac', '芭樂', 2027);
select pg_temp.series('sanqian', 'shared', '巨峰葡萄', 2027);
select pg_temp.series('sanqian', 'shared', '瓦羅蘭聯名', 2027);
select pg_temp.series('xiaopu', 'main', '蘋果青', 2027);
select pg_temp.series('xiaopu', 'main', '草莓', 2027);

-- 3. 品項與劑量表

-- RD-260901-B-0001 凝蜜韻紅
select pg_temp.drink('sanqian', 'shared', '凝蜜韻紅茶', 'RD-260901-B-0001', '凝蜜韻紅', 1, '茶葉量：純茶 4.5g');
select pg_temp.put_recipe('RD-260901-B-0001', '凝蜜韻紅', 'sanqian', 'STD', 'ice',
  '{"tea": "蜜韻紅茶", "tea_grams": 4.5, "brew_notes": "萃茶鍵：鳳眉\n萃茶機按法：茶種+(正常/少冰/去冰)+(不加料/加料)\n茶冰量參考：純茶、純茶+料。", "notes": "1.秤茶葉→按萃茶鍵。\n2.雪克杯→糖→冰塊→倒入萃茶→上蓋→上攪→裝杯。\n#製作去冰時須將冰塊濾掉。", "sugar": "果糖", "sugar_unit": "g", "topping_note": "加料秤 125g：珍珠 / 椰果 / 纖果 / 仙草凍 / 芋圓 / 黑糖粉粿", "sweetness": {"完美": {"amount": 10, "topping_amount": 8, "sugar_key": null}, "輕盈": {"amount": 8, "topping_amount": 6, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[]'::jsonb);
select pg_temp.put_recipe('RD-260901-B-0001', '凝蜜韻紅', 'sanqian', 'STD', 'hot',
  '{"tea": "蜜韻紅茶", "tea_grams": 4.5, "brew_notes": "萃茶鍵：鳳眉\n萃茶機按法：茶種+熱+(不加料/加料)", "notes": "1.秤茶葉→按萃茶鍵。\n2.熱杯（製作於杯內）→糖→冰30g→茶→攪勻。", "sugar": "果糖", "sugar_unit": "g", "topping_note": "加料秤 125g：珍珠 / 椰果 / 纖果 / 仙草凍 / 芋圓 / 黑糖粉粿", "sweetness": {"完美": {"amount": 8, "topping_amount": 6, "sugar_key": null}, "輕盈": {"amount": 6, "topping_amount": 4, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "冰塊", "amount": 30, "topping_amount": null, "unit": "g", "note": null, "is_main": false}]'::jsonb);

-- RD-260901-B-0002 凝蜜韻紅厚奶
select pg_temp.drink('sanqian', 'shared', '凝蜜韻紅茶', 'RD-260901-B-0002', '凝蜜韻紅厚奶', 2, '加料秤 125g：茶金碎粿');
select pg_temp.put_recipe('RD-260901-B-0002', '凝蜜韻紅厚奶', 'sanqian', 'STD', 'ice',
  '{"tea": "蜜韻紅茶", "tea_grams": 12, "brew_notes": "萃茶鍵：鳳眉\n萃茶機按法：茶種+厚奶+(正/少/去冰)+(不加料/加料)\n茶冰量參考：厚奶、厚奶加料", "notes": "1.秤茶葉→按萃茶鍵。\n2.雪克杯→奶精→茶→上蓋→第一次上攪→糖→冰塊→上蓋→第二次上攪→裝杯。\n#去冰作法相同，不須濾冰。", "sugar": "果糖", "sugar_unit": "g", "topping_note": "加料秤 125g：茶金碎粿", "sweetness": {"完美": {"amount": 8, "topping_amount": 6, "sugar_key": null}, "輕盈": {"amount": 6, "topping_amount": 4, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "皇家厚奶", "amount": 34, "topping_amount": 28.0, "unit": "g", "note": null, "is_main": true}]'::jsonb);
select pg_temp.put_recipe('RD-260901-B-0002', '凝蜜韻紅厚奶', 'sanqian', 'STD', 'hot',
  '{"tea": "蜜韻紅茶", "tea_grams": 12, "brew_notes": "萃茶鍵：鳳眉\n萃茶機按法：茶種+厚奶+熱+(不加料/加料)", "notes": "1.秤茶葉→按萃茶鍵。\n2.熱杯（製作於杯內）→糖→奶精→茶→攪勻。", "sugar": "果糖", "sugar_unit": "g", "topping_note": "加料秤 125g：茶金碎粿", "sweetness": {"完美": {"amount": 8, "topping_amount": 6, "sugar_key": null}, "輕盈": {"amount": 6, "topping_amount": 4, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "皇家厚奶", "amount": 40, "topping_amount": 34.0, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-260901-B-0003 凝蜜韻紅鮮奶
select pg_temp.drink('sanqian', 'shared', '凝蜜韻紅茶', 'RD-260901-B-0003', '凝蜜韻紅鮮奶', 3, null);
select pg_temp.put_recipe('RD-260901-B-0003', '凝蜜韻紅鮮奶', 'sanqian', 'STD', 'ice',
  '{"tea": "蜜韻紅茶", "tea_grams": 14, "brew_notes": "萃茶鍵：鳳眉\n萃茶機按法：茶種+鮮奶+(正/少/去冰)+(不加料/加料)\n茶冰量參考：鮮奶、鮮奶加料", "notes": "1.秤茶葉→按萃茶鍵。\n2.取量杯量鮮奶倒入冷杯中。\n3.雪克杯→糖→冰塊→茶→上蓋→上攪→倒入裝有鮮奶的杯中。\n#去冰作法相同，不須濾冰，會分層及留有些許小碎冰為正常現象，不須攪拌。", "sugar": "果糖", "sugar_unit": "g", "topping_note": "加料秤 125g：珍珠 / 椰果 / 纖果 / 仙草凍 / 芋圓 / 黑糖粉粿", "sweetness": {"完美": {"amount": 10, "topping_amount": 8, "sugar_key": null}, "輕盈": {"amount": 8, "topping_amount": 6, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "A2β酪蛋白鮮乳", "amount": 150, "topping_amount": 125.0, "unit": "ml", "note": null, "is_main": true}]'::jsonb);
select pg_temp.put_recipe('RD-260901-B-0003', '凝蜜韻紅鮮奶', 'sanqian', 'STD', 'hot',
  '{"tea": "蜜韻紅茶", "tea_grams": 14, "brew_notes": "萃茶鍵：鳳眉\n萃茶機按法：茶種+鮮奶+熱+(不加料/加料)", "notes": "1.秤茶葉→按萃茶鍵。\n2.熱杯（製作於杯內）→糖→茶→攪勻。\n3.量杯量鮮奶倒入奶泡鋼杯中→使用蒸汽管打奶泡\n(鮮奶150cc，打完需到刻度250cc處)\n(鮮奶125cc，打完需到刻度200cc處)\n4.將打好的奶泡倒入熱杯中，與茶湯融合。", "sugar": "果糖", "sugar_unit": "g", "topping_note": "加料秤 125g：珍珠 / 椰果 / 纖果 / 仙草凍 / 芋圓 / 黑糖粉粿", "sweetness": {"完美": {"amount": 14, "topping_amount": 12, "sugar_key": null}, "輕盈": {"amount": 12, "topping_amount": 10, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "A2β酪蛋白鮮乳", "amount": 150, "topping_amount": 125.0, "unit": "ml", "note": "打奶泡", "is_main": true}]'::jsonb);

-- RD-260901-B-0004 蜜韻紅奶蓋
select pg_temp.drink('sanqian', 'shared', '凝蜜韻紅茶', 'RD-260901-B-0004', '蜜韻紅奶蓋', 4, null);
select pg_temp.put_recipe('RD-260901-B-0004', '蜜韻紅奶蓋', 'sanqian', 'STD', 'ice',
  '{"tea": "蜜韻紅茶", "tea_grams": 6, "brew_notes": "萃茶鍵：鳳眉\n萃茶機按法：茶種+慕思+(正/少/去冰)+(不加料/加料)\n茶冰量參考：奶蓋慕思系列、奶蓋慕思系列加料。", "notes": "1.秤茶葉→按萃茶鍵。\n2.正常冰/少冰做法：500量杯→糖→茶→攪散→冰塊到刻度線→攪勻→裝杯→有糖慕思。\n3.去冰作法：雪克杯→糖→冰塊→茶→上蓋→手搖至冰塊融化→茶倒入杯內→有糖慕思。(若有泡沫請用湯匙去除後再倒入奶蓋有糖慕思)", "sugar": "果糖", "sugar_unit": "g", "topping_note": "加料秤 125g：珍珠 / 椰果 / 纖果 / 仙草凍 / 芋圓 / 黑糖粉粿", "sweetness": {"完美": {"amount": 12, "topping_amount": 10, "sugar_key": null}, "輕盈": {"amount": 10, "topping_amount": 8, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "有糖慕思", "amount": 53, "topping_amount": 40.0, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-260901-B-0005 青檸蜜韻紅茶
select pg_temp.drink('sanqian', 'shared', '凝蜜韻紅茶', 'RD-260901-B-0005', '青檸蜜韻紅茶', 5, null);
select pg_temp.put_recipe('RD-260901-B-0005', '青檸蜜韻紅茶', 'sanqian', 'STD', 'ice',
  '{"tea": "蜜韻紅茶", "tea_grams": 6, "brew_notes": "萃茶鍵：鳳眉\n萃茶機按法：茶種+純蜜+(正常/少冰/去冰)+(不加料/加料)\n茶冰量參考：調味茶、調味茶加料。", "notes": "1.秤茶葉→按萃茶鍵。\n2.雪克杯→蜂蜜水→檸檬汁→冰塊→倒入萃茶→上蓋→手搖→裝杯。\n\n#製作去冰時須將冰塊濾掉。\n#不加料去冰蜂蜜水加5g。\n\n甜度用蜂蜜水", "sugar": "蜜香百花", "sugar_unit": "g", "topping_note": "加料秤 125g：珍珠 / 椰果 / 纖果 / 仙草凍 / 芋圓 / 黑糖粉粿", "sweetness": {"完美": {"amount": 65, "topping_amount": 50, "sugar_key": null}, "輕盈": {"amount": 50, "topping_amount": 40, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "檸檬汁", "amount": 10, "topping_amount": 8.0, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261111-B-0001 蜜韻本質
select pg_temp.drink('sanqian', 'shared', 'phase特調', 'RD-261111-B-0001', '蜜韻本質', 1, '固定冰量');
select pg_temp.put_recipe('RD-261111-B-0001', '蜜韻本質', 'sanqian', 'STD', 'ice',
  '{"tea": "蜜香", "tea_grams": 13, "brew_notes": "萃茶機按法：鳳眉+慕思+正常+加料", "notes": "1.秤茶葉→按萃茶鍵。\n2.雪克杯→糖→蜂蜜→咖啡→檸檬→冰塊→倒入萃茶→上蓋→上攪→裝杯。", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 7, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "纖玉菓子", "amount": 65, "topping_amount": null, "unit": "g", "note": "白纖果", "is_main": true}, {"name": "蜜香百花", "amount": 40, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "稀釋咖啡液", "amount": 60, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "檸檬汁", "amount": 23, "topping_amount": null, "unit": "g", "note": "原表寫「檸檬23g」", "is_main": true}]'::jsonb);

-- RD-261111-B-0002 初雪琥珀
select pg_temp.drink('sanqian', 'shared', 'phase特調', 'RD-261111-B-0002', '初雪琥珀', 2, '固定冰量');
select pg_temp.put_recipe('RD-261111-B-0002', '初雪琥珀', 'sanqian', 'STD', 'ice',
  '{"tea": "蜜香", "tea_grams": 9, "brew_notes": "萃茶機按法：鳳眉+慕思+正常", "notes": "1.秤茶葉→按萃茶鍵。\n2.量杯秤糖→下茶→攪散→加入冰塊到刻度400→攪拌均勻→倒入杯內→慕思加滿。\n3.蓋上杯蓋後,杯蓋上柑橘噴霧噴一下", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 8, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 6, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "有糖慕思", "amount": 53, "topping_amount": null, "unit": "g", "note": "加滿（約 53 克）", "is_main": true}]'::jsonb);

-- RD-261030-B-0013 水仙蜂蜜+抹茶慕思
select pg_temp.drink('sanqian', 'tw', '抹茶', 'RD-261030-B-0013', '水仙蜂蜜+抹茶慕思', 1, '冰量固定');
select pg_temp.put_recipe('RD-261030-B-0013', '水仙蜂蜜+抹茶慕思', 'sanqian', 'STD', 'ice',
  '{"tea": "水仙桂花", "tea_grams": 5, "brew_notes": "萃茶機按法：水仙+慕思+正常", "notes": "1.秤茶葉→按萃茶鍵。\n2.量杯秤蜂蜜水→下茶→攪散→加入冰塊到刻度400→攪拌均勻→倒入杯內→慕思加滿。\n\n甜度用蜂蜜水", "sugar": "蜜香百花", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 57, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 44, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "抹茶慕思", "amount": 53, "topping_amount": null, "unit": "g", "note": "加滿（約 53 克）", "is_main": true}]'::jsonb);

-- RD-261030-B-0014 好好鮮奶茶+抹茶慕思
select pg_temp.drink('sanqian', 'tw', '抹茶', 'RD-261030-B-0014', '好好鮮奶茶+抹茶慕思', 2, '固定冰量。此產品甜度選項：完美比例、輕盈比例；溫度選項：正常冰。');
select pg_temp.put_recipe('RD-261030-B-0014', '好好鮮奶茶+抹茶慕思', 'sanqian', 'STD', 'ice',
  '{"tea": "水仙桂花", "tea_grams": 12, "brew_notes": "萃茶機按法:水仙+鮮奶+(正常冰)\n茶冰量參考:鮮奶加料", "notes": "1.秤茶葉→按萃茶鍵。\n2.鮮奶倒入冷杯中。\n3.量杯→蜂蜜→茶→攪散(注意不要攪拌過久，避免溫\n度過低)→加入冰塊160g\n4.將蜂蜜茶倒入鮮奶冷杯中→慕思加滿。\n\n甜度用「未稀釋蜂蜜」(不是蜂蜜水)", "sugar": "蜜香百花", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 28, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 22, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "A2β酪蛋白鮮乳", "amount": 125, "topping_amount": null, "unit": "ml", "note": null, "is_main": true}, {"name": "冰塊", "amount": 160, "topping_amount": null, "unit": "g", "note": null, "is_main": false}, {"name": "抹茶慕思", "amount": null, "topping_amount": null, "unit": "g", "note": "加滿", "is_main": true}]'::jsonb);

-- RD-261030-B-0015 水仙芒果+抹茶慕思
select pg_temp.drink('sanqian', 'tw', '抹茶', 'RD-261030-B-0015', '水仙芒果+抹茶慕思', 3, '固定冰量');
select pg_temp.put_recipe('RD-261030-B-0015', '水仙芒果+抹茶慕思', 'sanqian', 'STD', 'ice',
  '{"tea": "水仙桂花", "tea_grams": 5, "brew_notes": "萃茶機按法：水仙+慕思+正常", "notes": "1.秤茶葉→按萃茶鍵。\n2.量杯秤糖→芒果漿→下茶→攪散→加入冰塊到刻度400→攪拌均勻→倒入杯內→慕思加滿。", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 5, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 4, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "芒果漿", "amount": 35, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "抹茶慕思", "amount": 53, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261130-B-0003 粉粿濃芋鮮奶（無茶）
select pg_temp.drink('sanqian', 'na', '芋頭粉粿', 'RD-261130-B-0003', '粉粿濃芋鮮奶（無茶）', 1, null);
select pg_temp.put_recipe('RD-261130-B-0003', '粉粿濃芋鮮奶（無茶）', 'sanqian', 'STD', 'ice',
  '{"tea": null, "tea_grams": null, "brew_notes": null, "notes": "1.冷杯（製作於杯內）→芋泥抹杯壁上→粉粿→無糖慕思→冰塊→鮮奶\n\n原表冷飲糖量為 x (不加糖)", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 0, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "芋泥", "amount": 50, "topping_amount": null, "unit": "g", "note": "抹杯壁", "is_main": true}, {"name": "茶金粉粿", "amount": 75, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "無糖慕思", "amount": 15, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "A2β酪蛋白鮮乳", "amount": 160, "topping_amount": null, "unit": "ml", "note": null, "is_main": true}, {"name": "冰塊", "amount": 160, "topping_amount": null, "unit": "g", "note": null, "is_main": false}]'::jsonb);
select pg_temp.put_recipe('RD-261130-B-0003', '粉粿濃芋鮮奶（無茶）', 'sanqian', 'STD', 'hot',
  '{"tea": null, "tea_grams": null, "brew_notes": null, "notes": "1.熱杯（製作於杯內）→芋泥、粉粿→糖→無糖慕思\n2.鮮奶蒸氣加熱到70度（無須奶泡）→裝杯\n3.補熱水到9分滿(約100cc)。", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 2, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "芋泥", "amount": 50, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "茶金粉粿", "amount": 75, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "無糖慕思", "amount": 15, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "A2β酪蛋白鮮乳", "amount": 180, "topping_amount": null, "unit": "ml", "note": "蒸氣加熱到 70 度（無須奶泡）", "is_main": true}, {"name": "熱水", "amount": 100, "topping_amount": null, "unit": "ml", "note": "補到 9 分滿，約 100cc", "is_main": false}]'::jsonb);

-- RD-261130-B-0004 粉粿濃芋厚奶
select pg_temp.drink('sanqian', 'na', '芋頭粉粿', 'RD-261130-B-0004', '粉粿濃芋厚奶', 2, '茶葉：松針 12g（原表另寫「鳳眉：12g」）');
select pg_temp.put_recipe('RD-261130-B-0004', '粉粿濃芋厚奶', 'sanqian', 'STD', 'ice',
  '{"tea": "松針綠茶", "tea_grams": 12, "brew_notes": "萃茶機按法:松針+厚奶+(正/少/去冰)+加料\n茶冰量參考:厚奶加料", "notes": "1.秤茶葉→按萃茶鍵。\n2.將芋泥和粉粿秤入冷杯內。\n3.拿雪克杯→下奶精→下茶→上蓋→上攪一次→秤糖→秤有糖慕思→秤冰塊→上蓋→再上攪一次→裝杯。", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 8, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 6, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "芋泥", "amount": 50, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "茶金粉粿", "amount": 75, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "皇家厚奶", "amount": 30, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "有糖慕思", "amount": 18, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);
select pg_temp.put_recipe('RD-261130-B-0004', '粉粿濃芋厚奶', 'sanqian', 'STD', 'hot',
  '{"tea": "松針綠茶", "tea_grams": 12, "brew_notes": "萃茶機按法:松針+厚奶+熱+加料", "notes": "1.秤茶葉→按萃茶鍵。\n2.將芋泥和粉粿秤入熱杯備用\n3.500量杯→糖→有糖慕思→奶精→茶→攪勻，裝杯。", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 8, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 6, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "芋泥", "amount": 50, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "茶金粉粿", "amount": 75, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "皇家厚奶", "amount": 40, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "有糖慕思", "amount": 18, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261130-B-0005 鳳眉厚奶party
select pg_temp.drink('sanqian', 'apac', '芋頭麻糬', 'RD-261130-B-0005', '鳳眉厚奶party', 1, '芋泥 + 麻糬');
select pg_temp.put_recipe('RD-261130-B-0005', '鳳眉厚奶party', 'sanqian', 'STD', 'ice',
  '{"tea": "鳳眉紅茶", "tea_grams": 12, "brew_notes": "萃茶機按法:鳳眉+厚奶+(正/少/去冰)+加料\n茶冰量參考:厚奶加料", "notes": "1.秤茶葉→按萃茶鍵。\n2.將芋泥、麻糬秤入冷杯內。\n3.拿雪克杯→下奶精→下茶→上蓋→上攪一次→下糖→秤有糖慕思→秤冰塊→上蓋→再上攪一次→裝杯。", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 8, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 6, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "芋泥", "amount": 50, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "麻糬", "amount": 80, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "皇家厚奶", "amount": 34, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "有糖慕思", "amount": 18, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261130-B-0006 鮮奶party
select pg_temp.drink('sanqian', 'apac', '芋頭麻糬', 'RD-261130-B-0006', '鮮奶party', 2, '麻糬 + 芋泥，無茶');
select pg_temp.put_recipe('RD-261130-B-0006', '鮮奶party', 'sanqian', 'STD', 'ice',
  '{"tea": null, "tea_grams": null, "brew_notes": null, "notes": "1.冷杯（製作於杯內）→秤芋泥、麻糬秤入冷杯內→無糖慕思→冰塊→鮮奶\n\n原表糖量為 x (不加糖)", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 0, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "芋泥", "amount": 50, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "麻糬", "amount": 80, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "無糖慕思", "amount": 15, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "A2β酪蛋白鮮乳", "amount": 160, "topping_amount": null, "unit": "ml", "note": null, "is_main": true}, {"name": "冰塊", "amount": 160, "topping_amount": null, "unit": "g", "note": null, "is_main": false}]'::jsonb);

-- RD-261130-B-0007 鳳眉鮮奶party
select pg_temp.drink('sanqian', 'apac', '芋頭麻糬', 'RD-261130-B-0007', '鳳眉鮮奶party', 3, '麻糬 + 芋泥');
select pg_temp.put_recipe('RD-261130-B-0007', '鳳眉鮮奶party', 'sanqian', 'STD', 'ice',
  '{"tea": "鳳眉紅茶", "tea_grams": 12, "brew_notes": "萃茶機按法:鳳眉+鲜奶+(正/少/去冰)+加料\n茶冰量參考:鲜奶加料", "notes": "作法同純茶+香純鮮奶+加料作法", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 8, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 6, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "芋泥", "amount": 50, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "麻糬", "amount": 80, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "A2β酪蛋白鮮乳", "amount": 125, "topping_amount": null, "unit": "ml", "note": null, "is_main": true}]'::jsonb);

-- RD-261030-B-0001 水仙蜂蜜+抹茶慕思
select pg_temp.drink('sanqian', 'na', '抹茶', 'RD-261030-B-0001', '水仙蜂蜜+抹茶慕思', 1, '冰量固定');
select pg_temp.put_recipe('RD-261030-B-0001', '水仙蜂蜜+抹茶慕思', 'sanqian', 'STD', 'ice',
  '{"tea": "水仙桂花", "tea_grams": 5, "brew_notes": "萃茶機按法：水仙+慕思+加料+正常", "notes": "1.秤茶葉→按萃茶鍵。\n2.量杯秤蜂蜜水→下茶→攪散→加入冰塊到刻度400→攪拌均勻→倒入杯內→慕思加滿。\n\n甜度用蜂蜜水", "sugar": "蜜香百花", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 65, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 50, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "抹茶慕思", "amount": 53, "topping_amount": null, "unit": "g", "note": "加滿（約 53 克）", "is_main": true}]'::jsonb);

-- RD-261030-B-0002 松針黑糖奶+抹茶慕思
select pg_temp.drink('sanqian', 'na', '抹茶', 'RD-261030-B-0002', '松針黑糖奶+抹茶慕思', 2, '固定冰量');
select pg_temp.put_recipe('RD-261030-B-0002', '松針黑糖奶+抹茶慕思', 'sanqian', 'STD', 'ice',
  '{"tea": "松針綠茶", "tea_grams": 12, "brew_notes": "萃茶機按法：松針+慕思+加料+正常", "notes": "1.秤茶葉→按萃茶鍵。\n2.量杯秤糖→黑糖→奶精→下茶→攪散→加入冰塊到刻度400→攪拌均勻→倒入杯內→慕思加滿。", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 4, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 3, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "古法黑糖", "amount": 20, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "皇家厚奶", "amount": 24, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "抹茶慕思", "amount": 53, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261030-B-0003 水仙芒果+抹茶慕思
select pg_temp.drink('sanqian', 'na', '抹茶', 'RD-261030-B-0003', '水仙芒果+抹茶慕思', 3, '固定冰量');
select pg_temp.put_recipe('RD-261030-B-0003', '水仙芒果+抹茶慕思', 'sanqian', 'STD', 'ice',
  '{"tea": "水仙桂花", "tea_grams": 5, "brew_notes": "萃茶機按法：水仙+慕思+加料+正常", "notes": "1.秤茶葉→按萃茶鍵。\n2.量杯秤糖→芒果漿→下茶→攪散→加入冰塊到刻度400→攪拌均勻→倒入杯內→慕思加滿。", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 5, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 4, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "芒果漿", "amount": 35, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "抹茶慕思", "amount": 53, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261030-A-0004 抹茶拿鐵
select pg_temp.drink('sanqian', 'na', '抹茶', 'RD-261030-A-0004', '抹茶拿鐵', 4, '冰量固定');
select pg_temp.put_recipe('RD-261030-A-0004', '抹茶拿鐵', 'sanqian', 'STD', 'ice',
  '{"tea": null, "tea_grams": null, "brew_notes": null, "notes": "1.杯子上秤→糖→鮮奶→攪拌均勻→冰塊→抹茶水倒入杯內", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 16, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "抹茶水", "amount": 110, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "A2β酪蛋白鮮乳", "amount": 200, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "冰塊", "amount": 160, "topping_amount": null, "unit": "g", "note": null, "is_main": false}]'::jsonb);
select pg_temp.put_recipe('RD-261030-A-0004', '抹茶拿鐵', 'sanqian', 'STD', 'hot',
  '{"tea": null, "tea_grams": null, "brew_notes": null, "notes": "1.加熱鋼杯上秤→糖→鮮奶→抹茶水→攪拌均勻→蒸氣加熱到70度（無須奶泡）→倒入杯內", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 20, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "抹茶水", "amount": 140, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "A2β酪蛋白鮮乳", "amount": 280, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261030-B-0005 熔岩黑糖波霸抹茶拿鐵
select pg_temp.drink('sanqian', 'na', '抹茶', 'RD-261030-B-0005', '熔岩黑糖波霸抹茶拿鐵', 5, '珍珠 125g，冰量固定');
select pg_temp.put_recipe('RD-261030-B-0005', '熔岩黑糖波霸抹茶拿鐵', 'sanqian', 'STD', 'ice',
  '{"tea": null, "tea_grams": null, "brew_notes": null, "notes": "1.冷杯（製作於杯內）→珍珠→黑糖醬→滾杯，使杯壁沾滿黑糖醬→糖\n3.杯子上秤→鮮奶→冰塊→抹茶水倒入杯內", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 10, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "國王珍珠", "amount": 125, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "黑糖醬", "amount": 15, "topping_amount": null, "unit": "g", "note": "滾杯掛壁", "is_main": true}, {"name": "A2β酪蛋白鮮乳", "amount": 140, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "冰塊", "amount": 100, "topping_amount": null, "unit": "g", "note": null, "is_main": false}, {"name": "抹茶水", "amount": 76, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);
select pg_temp.put_recipe('RD-261030-B-0005', '熔岩黑糖波霸抹茶拿鐵', 'sanqian', 'STD', 'hot',
  '{"tea": null, "tea_grams": null, "brew_notes": null, "notes": "1.熱杯（製作於杯內）→珍珠、黑糖醬\n2.加熱鋼杯上秤→糖→鮮奶→抹茶水→攪拌均勻→蒸氣加熱到70度（無須奶泡）→倒入杯內。\n3.補熱水到9分滿", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 12, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "國王珍珠", "amount": 125, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "黑糖醬", "amount": 15, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "A2β酪蛋白鮮乳", "amount": 210, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "抹茶水", "amount": 105, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "熱水", "amount": null, "topping_amount": null, "unit": "ml", "note": "補到 9 分滿", "is_main": false}]'::jsonb);

-- RD-261030-B-0009 水仙蜂蜜+抹茶慕思（270cc）
select pg_temp.drink('sanqian', 'na', '抹茶', 'RD-261030-B-0009', '水仙蜂蜜+抹茶慕思（270cc）', 6, '270cc 版本，冰量固定');
select pg_temp.put_recipe('RD-261030-B-0009', '水仙蜂蜜+抹茶慕思（270cc）', 'sanqian', 'STD', 'ice',
  '{"tea": "水仙桂花", "tea_grams": 5, "brew_notes": "萃茶機按法：水仙+慕思+加料+正常", "notes": "1.秤茶葉→按萃茶鍵。\n2.量杯秤蜂蜜水→下茶湯55g→攪散→加入冰塊到刻度200→攪拌均勻→倒入杯內→慕思加滿。\n\n甜度用蜂蜜水", "sugar": "蜜香百花", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 30, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": 270}'::jsonb,
  '[{"name": "抹茶慕思", "amount": 26, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261030-B-0010 松針黑糖奶+抹茶慕思（270cc）
select pg_temp.drink('sanqian', 'na', '抹茶', 'RD-261030-B-0010', '松針黑糖奶+抹茶慕思（270cc）', 7, '270cc 版本，固定冰量。原表茶葉量寫 12g (與標準杯相同)');
select pg_temp.put_recipe('RD-261030-B-0010', '松針黑糖奶+抹茶慕思（270cc）', 'sanqian', 'STD', 'ice',
  '{"tea": "松針綠茶", "tea_grams": 12, "brew_notes": "萃茶機按法：松針+慕思+加料+正常", "notes": "1.秤茶葉→按萃茶鍵。\n2.量杯秤糖→黑糖→奶精→下茶湯55g→攪散→加入冰塊到刻度200→攪拌均勻→倒入杯內→慕思加滿。", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 2, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": 270}'::jsonb,
  '[{"name": "古法黑糖", "amount": 10, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "皇家厚奶", "amount": 12, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "抹茶慕思", "amount": 26, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261030-B-0011 水仙芒果+抹茶慕思（270cc）
select pg_temp.drink('sanqian', 'na', '抹茶', 'RD-261030-B-0011', '水仙芒果+抹茶慕思（270cc）', 8, '270cc 版本，固定冰量');
select pg_temp.put_recipe('RD-261030-B-0011', '水仙芒果+抹茶慕思（270cc）', 'sanqian', 'STD', 'ice',
  '{"tea": "水仙桂花", "tea_grams": 5, "brew_notes": "萃茶機按法：水仙+慕思+加料+正常", "notes": "1.秤茶葉→按萃茶鍵。\n2.量杯秤糖→芒果漿→下茶湯55g→攪散→加入冰塊到刻度200→攪拌均勻→倒入杯內→慕思加滿。", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 3, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": 270}'::jsonb,
  '[{"name": "芒果漿", "amount": 12, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "抹茶慕思", "amount": 26, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261030-B-0012 抹茶拿鐵（270cc）
select pg_temp.drink('sanqian', 'na', '抹茶', 'RD-261030-B-0012', '抹茶拿鐵（270cc）', 9, '270cc 版本，冰量固定');
select pg_temp.put_recipe('RD-261030-B-0012', '抹茶拿鐵（270cc）', 'sanqian', 'STD', 'ice',
  '{"tea": null, "tea_grams": null, "brew_notes": null, "notes": "1.杯子上秤→糖→鮮奶→攪拌均勻→冰塊→抹茶水倒入杯內", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 8, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": 270}'::jsonb,
  '[{"name": "抹茶粉", "amount": 5, "topping_amount": null, "unit": "g", "note": "+50g 水，手刷", "is_main": true}, {"name": "RO水", "amount": 50, "topping_amount": null, "unit": "g", "note": null, "is_main": false}, {"name": "A2β酪蛋白鮮乳", "amount": 100, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "冰塊", "amount": 80, "topping_amount": null, "unit": "g", "note": null, "is_main": false}]'::jsonb);

-- RD-261030-B-0018 甜點-芋泥粉粿慕思
select pg_temp.drink('sanqian', 'na', '抹茶', 'RD-261030-B-0018', '甜點-芋泥粉粿慕思', 10, '甜點（270cc 版本表格內）');
select pg_temp.put_recipe('RD-261030-B-0018', '甜點-芋泥粉粿慕思', 'sanqian', 'STD', 'any',
  '{"tea": null, "tea_grams": null, "brew_notes": null, "notes": "1.粉粿用食物剪刀剪成好入口的大小\n2.杯子上秤→粉粿→芋泥→擠上有糖幕思→用篩網撒上少\n許抹茶粉\n\n注意事項:\n1.芋泥先用湯匙挖出一球，在用抹刀刮倒杯中", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {}, "cup_volume_ml": 270}'::jsonb,
  '[{"name": "茶金粉粿", "amount": 60, "topping_amount": null, "unit": "g", "note": "用食物剪刀剪成好入口的大小", "is_main": true}, {"name": "芋泥", "amount": 40, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "有糖慕思", "amount": 5, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "抹茶粉", "amount": null, "topping_amount": null, "unit": "g", "note": "少許，用篩網撒上", "is_main": true}]'::jsonb);

-- RD-261201-B-0001 蜜桃冰茶(烏龍)
select pg_temp.drink('sanqian', 'shared', '水蜜桃', 'RD-261201-B-0001', '蜜桃冰茶(烏龍)', 1, '茶葉：松針 6.5g（凍頂 7g）');
select pg_temp.put_recipe('RD-261201-B-0001', '蜜桃冰茶(烏龍)', 'sanqian', 'STD', 'ice',
  '{"tea": "松針綠茶", "tea_grams": 6.5, "brew_notes": "萃茶機按法:松針+百香+冰量(正/少/去冰)\n茶冰量規則參考:果粒冰茶", "notes": "1.秤茶葉→按萃茶鍵。\n2.將果粒秤入冷杯內。\n3.雪克杯→糖→蜜桃醬→冰塊→茶→上蓋→上攪→裝杯\n#製作去冰時須將冰塊濾掉\n\n原表「輕盈」為 X (不提供)", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 2, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "水蜜桃果粒", "amount": 60, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "水蜜桃果漿", "amount": 45, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261201-B-0002 蜜桃纖果冰茶(烏龍)
select pg_temp.drink('sanqian', 'shared', '水蜜桃', 'RD-261201-B-0002', '蜜桃纖果冰茶(烏龍)', 2, '茶葉：松針 6.5g（凍頂 7g）');
select pg_temp.put_recipe('RD-261201-B-0002', '蜜桃纖果冰茶(烏龍)', 'sanqian', 'STD', 'ice',
  '{"tea": "松針綠茶", "tea_grams": 6.5, "brew_notes": "萃茶機按法:松針+百香+冰量(正/少/去冰)+加料\n茶冰量規則參考:果粒冰茶加料", "notes": "1.秤茶葉→按萃茶鍵。\n2.將果粒、纖果秤入冷杯內。\n3.雪克杯→糖→水蜜桃醬→冰塊→茶→上蓋→上攪→裝杯\n#製作去冰時須將冰塊濾掉\n\n原表「輕盈」為 X (不提供)", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 2, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "水蜜桃果粒", "amount": 60, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "纖玉菓子", "amount": 65, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "水蜜桃果漿", "amount": 36, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261201-B-0003 蜜桃綠茶奶蓋(烏龍)
select pg_temp.drink('sanqian', 'shared', '水蜜桃', 'RD-261201-B-0003', '蜜桃綠茶奶蓋(烏龍)', 3, '茶葉：松針 6.5g（凍頂 7g）');
select pg_temp.put_recipe('RD-261201-B-0003', '蜜桃綠茶奶蓋(烏龍)', 'sanqian', 'STD', 'ice',
  '{"tea": "松針綠茶", "tea_grams": 6.5, "brew_notes": "萃茶機按法:松針+奶蓋+冰量(正/少/去冰)\n茶冰量規則參考:蜜桃奶蓋", "notes": "1.秤茶葉→按萃茶鍵。\n2.正常冰/少冰：500量杯→糖→果漿→茶→攪散→冰塊到刻度→攪勻→裝杯→有糖慕思。\n去冰作法:雪克杯→糖→果漿→冰→茶→上蓋→手搖至冰融化→裝杯→有糖慕思。(若有泡沫請用湯匙去除後再倒入奶蓋有糖慕思)", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 10, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 8, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "水蜜桃果漿", "amount": 30, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "有糖慕思", "amount": 53, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261201-B-0004 迷迭蜜桃冰茶
select pg_temp.drink('sanqian', 'shared', '水蜜桃', 'RD-261201-B-0004', '迷迭蜜桃冰茶', 4, null);
select pg_temp.put_recipe('RD-261201-B-0004', '迷迭蜜桃冰茶', 'sanqian', 'STD', 'ice',
  '{"tea": "松針綠茶", "tea_grams": 6.5, "brew_notes": "萃茶機按法:松針+百香+冰量(正/少/去冰)\n茶冰量規則參考:果粒冰茶", "notes": "1.秤茶葉+迷迭香→按萃茶鍵。\n2.將果粒秤入冷杯內。\n3.雪克杯→糖→蜜桃醬→冰塊→茶→上蓋→上攪→裝杯\n#製作去冰時須將冰塊濾掉", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 6, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 4, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "迷迭香草", "amount": 1.3, "topping_amount": null, "unit": "g", "note": "與茶葉一起萃", "is_main": true}, {"name": "水蜜桃果粒", "amount": 60, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "水蜜桃果漿", "amount": 30, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261201-B-0005 薄荷蜜桃冰茶
select pg_temp.drink('sanqian', 'shared', '水蜜桃', 'RD-261201-B-0005', '薄荷蜜桃冰茶', 5, null);
select pg_temp.put_recipe('RD-261201-B-0005', '薄荷蜜桃冰茶', 'sanqian', 'STD', 'ice',
  '{"tea": "松針綠茶", "tea_grams": 6.5, "brew_notes": "萃茶機按法:松針+百香+冰量(正/少/去冰)\n茶冰量規則參考:果粒冰茶", "notes": "1.秤茶葉→按萃茶鍵。\n2.將果粒秤入冷杯內。\n3.雪克杯→糖→蜜桃醬→薄荷糖漿→冰塊→茶→上蓋→上攪→裝杯\n#製作去冰時須將冰塊濾掉", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 6, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 4, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "水蜜桃果粒", "amount": 60, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "水蜜桃果漿", "amount": 30, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "薄荷糖漿", "amount": 8, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261201-B-0006 決明子芝麻奶茶
select pg_temp.drink('sanqian', 'shared', '芝麻', 'RD-261201-B-0006', '決明子芝麻奶茶', 1, '加料：麻糬 / 粉粿 125g');
select pg_temp.put_recipe('RD-261201-B-0006', '決明子芝麻奶茶', 'sanqian', 'STD', 'ice',
  '{"tea": "決明子紅烏龍", "tea_grams": 12, "brew_notes": "萃茶機按法：茶種+厚奶+(正/少/去冰)+(不加料/加料)\n茶冰量參考：厚奶、厚奶加料", "notes": "1.秤茶葉→按萃茶鍵。\n2.雪克杯→奶精→芝麻粉→茶→上蓋→第一次上攪→糖→有糖慕思→冰塊→上蓋→第二次上攪→裝杯。\n#去冰作法相同，不須濾冰。", "sugar": "果糖", "sugar_unit": "g", "topping_note": "加料秤 125g：麻糬 / 粉粿", "sweetness": {"完美": {"amount": 8, "topping_amount": 6, "sugar_key": null}, "輕盈": {"amount": 6, "topping_amount": 4, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "皇家厚奶", "amount": 40, "topping_amount": 34.0, "unit": "g", "note": null, "is_main": true}, {"name": "有糖慕思", "amount": 30, "topping_amount": 18.0, "unit": "g", "note": null, "is_main": true}, {"name": "芝麻粉", "amount": 21, "topping_amount": 18.0, "unit": "g", "note": null, "is_main": true}]'::jsonb);
select pg_temp.put_recipe('RD-261201-B-0006', '決明子芝麻奶茶', 'sanqian', 'STD', 'hot',
  '{"tea": "決明子紅烏龍", "tea_grams": 12, "brew_notes": "萃茶機按法：茶種+厚奶+熱+(不加料/加料)", "notes": "1.秤茶葉→按萃茶鍵。\n2.熱杯（製作於杯內）→糖→有糖慕思→奶精→茶→攪勻。", "sugar": "果糖", "sugar_unit": "g", "topping_note": "加料秤 125g：麻糬 / 粉粿", "sweetness": {"完美": {"amount": 8, "topping_amount": 6, "sugar_key": null}, "輕盈": {"amount": 6, "topping_amount": 4, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "皇家厚奶", "amount": 47, "topping_amount": 40.0, "unit": "g", "note": null, "is_main": true}, {"name": "有糖慕思", "amount": 30, "topping_amount": 18.0, "unit": "g", "note": null, "is_main": true}, {"name": "芝麻粉", "amount": 21, "topping_amount": 18.0, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261201-B-0007 決明子芝麻鮮奶茶
select pg_temp.drink('sanqian', 'shared', '芝麻', 'RD-261201-B-0007', '決明子芝麻鮮奶茶', 2, '加料：粉粿 125g / 麻糬 65g。原表沒寫茶葉克數');
select pg_temp.put_recipe('RD-261201-B-0007', '決明子芝麻鮮奶茶', 'sanqian', 'STD', 'ice',
  '{"tea": "決明子紅烏龍", "tea_grams": null, "brew_notes": "萃茶機按法：茶種+鮮奶+(正/少/去冰)+(不加料/加料)\n茶冰量參考：鮮奶、鮮奶加料", "notes": "1.秤茶葉→按萃茶鍵。\n2.取量杯量鮮奶倒入冷杯中。\n3.雪克杯→糖→芝麻粉→冰塊→茶→上蓋→上攪→倒入裝有鮮奶的杯中。\n#去冰作法相同，不須濾冰，會分層及留有些許小碎冰為正常現象，不須攪拌。", "sugar": "果糖", "sugar_unit": "g", "topping_note": "加料：粉粿 125g / 麻糬 65g", "sweetness": {"完美": {"amount": 10, "topping_amount": 8, "sugar_key": null}, "輕盈": {"amount": 8, "topping_amount": 6, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "A2β酪蛋白鮮乳", "amount": 150, "topping_amount": 125.0, "unit": "ml", "note": null, "is_main": true}, {"name": "芝麻粉", "amount": 21, "topping_amount": 18.0, "unit": "g", "note": null, "is_main": true}]'::jsonb);
select pg_temp.put_recipe('RD-261201-B-0007', '決明子芝麻鮮奶茶', 'sanqian', 'STD', 'hot',
  '{"tea": "決明子紅烏龍", "tea_grams": null, "brew_notes": "萃茶機按法：茶種+鮮奶+熱+(不加料/加料)", "notes": "1.秤茶葉→按萃茶鍵。\n2.熱杯（製作於杯內）→糖→芝麻粉→茶→攪勻。\n3.量杯量鮮奶倒入奶泡鋼杯中→使用蒸汽管打奶泡\n(鮮奶150cc，打完需到刻度250cc處)\n(鮮奶125cc，打完需到刻度200cc處)\n4.將打好的奶泡倒入熱杯中，與茶湯融合。\n\n原表只有冷飲糖量，熱飲糖量待補", "sugar": "果糖", "sugar_unit": "g", "topping_note": "加料：粉粿 125g / 麻糬 65g", "sweetness": {}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "A2β酪蛋白鮮乳", "amount": 150, "topping_amount": 125.0, "unit": "ml", "note": "打奶泡", "is_main": true}, {"name": "芝麻粉", "amount": 21, "topping_amount": 18.0, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261201-B-0008 決明子芝麻慕思茶
select pg_temp.drink('sanqian', 'shared', '芝麻', 'RD-261201-B-0008', '決明子芝麻慕思茶', 3, '不加料');
select pg_temp.put_recipe('RD-261201-B-0008', '決明子芝麻慕思茶', 'sanqian', 'STD', 'ice',
  '{"tea": "決明子紅烏龍", "tea_grams": 12, "brew_notes": "萃茶機按法：茶種+慕思+(正/少/去冰)\n茶冰量參考：奶蓋慕思系列", "notes": "1.秤茶葉→按萃茶鍵。\n2.正常冰/少冰做法：500量杯→糖→茶→芝麻粉→攪散→冰塊到刻度線→攪勻→裝杯→有糖慕思。\n3.去冰作法：雪克杯→糖→芝麻粉→冰塊→茶→上蓋→手搖至冰塊融化→茶倒入杯內→有糖慕思。(若有泡沫請用湯匙去除後再倒入奶蓋有糖慕思)\n\n甜度用蜂蜜水。不加料", "sugar": "蜜香百花", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 65, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 50, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "芝麻粉", "amount": 12, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "有糖慕思", "amount": 53, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261201-B-0009 桂花芝麻慕思茶
select pg_temp.drink('sanqian', 'shared', '芝麻', 'RD-261201-B-0009', '桂花芝麻慕思茶', 4, '不加料。原表茶葉寫「桂花 6g」');
select pg_temp.put_recipe('RD-261201-B-0009', '桂花芝麻慕思茶', 'sanqian', 'STD', 'ice',
  '{"tea": "水仙桂花", "tea_grams": 6, "brew_notes": "萃茶機按法：茶種+慕思+(正/少/去冰)\n茶冰量參考：奶蓋慕思系列", "notes": "1.秤茶葉→按萃茶鍵。\n2.正常冰/少冰做法：500量杯→糖→黑糖→茶→芝麻粉→攪散→冰塊到刻度線→攪勻→裝杯→有糖慕思。\n3.去冰作法：雪克杯→糖→芝麻粉→冰塊→茶→上蓋→手搖至冰塊融化→茶倒入杯內→有糖慕思。(若有泡沫請用湯匙去除後再倒入奶蓋有糖慕思)\n\n不加料", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 12, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 10, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "芝麻粉", "amount": 7, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "古法黑糖", "amount": 10, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "有糖慕思", "amount": 53, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261201-B-0010 松針芭樂蜜桃果茶
select pg_temp.drink('sanqian', 'apac', '芭樂', 'RD-261201-B-0010', '松針芭樂蜜桃果茶', 1, null);
select pg_temp.put_recipe('RD-261201-B-0010', '松針芭樂蜜桃果茶', 'sanqian', 'STD', 'ice',
  '{"tea": "松針綠茶", "tea_grams": 6.5, "brew_notes": "萃茶機按法:松針+蜂蜜+冰量(正/少/去冰)+加料\n茶冰量規則參考:調味茶加料", "notes": "1.秤茶葉→按萃茶鍵。\n2.將水蜜桃果粒秤入冷杯內\n3.雪克杯→糖→芭樂糖漿→冰塊→茶→上蓋→上攪→裝杯\n#製作去冰時須將冰塊濾掉", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 8, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 6, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "芭樂泥", "amount": 50, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "芭樂糖漿", "amount": 20, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "水蜜桃果粒", "amount": 60, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261201-B-0011 松針芭樂檸
select pg_temp.drink('sanqian', 'apac', '芭樂', 'RD-261201-B-0011', '松針芭樂檸', 2, null);
select pg_temp.put_recipe('RD-261201-B-0011', '松針芭樂檸', 'sanqian', 'STD', 'ice',
  '{"tea": "松針綠茶", "tea_grams": 6.5, "brew_notes": "萃茶機按法：松針+蜂蜜+冰量(正/少/去冰)\n茶冰量規則參考:調味茶加料", "notes": "1.秤茶葉→按萃茶鍵。\n2.將原味鮮果秤入冷杯內\n3.雪克杯→糖→芭樂糖漿→芭樂泥→檸檬汁→冰塊→茶→上蓋→上攪→裝杯\n#製作去冰時須將冰塊濾掉", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 10, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 8, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "芭樂泥", "amount": 60, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "芭樂糖漿", "amount": 30, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "檸檬汁", "amount": 10, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261201-B-0012 松針芭樂百香纖果
select pg_temp.drink('sanqian', 'apac', '芭樂', 'RD-261201-B-0012', '松針芭樂百香纖果', 3, null);
select pg_temp.put_recipe('RD-261201-B-0012', '松針芭樂百香纖果', 'sanqian', 'STD', 'ice',
  '{"tea": "松針綠茶", "tea_grams": 6.5, "brew_notes": "萃茶機按法：松針+蜂蜜+冰量(正/少/去冰)+加料\n茶冰量規則參考:調味茶加料", "notes": "1.秤茶葉→按萃茶鍵。\n2.將纖果、百香籽秤入冷杯內\n3.雪克杯→糖→芭樂糖漿→冰塊→茶→上蓋→上攪→裝杯\n#製作去冰時須將冰塊濾掉", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 8, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 6, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "芭樂泥", "amount": 60, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "芭樂糖漿", "amount": 20, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "鮮百香汁", "amount": 10, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "纖玉菓子", "amount": 60, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261201-B-0013 松針芭樂
select pg_temp.drink('sanqian', 'apac', '芭樂', 'RD-261201-B-0013', '松針芭樂', 4, null);
select pg_temp.put_recipe('RD-261201-B-0013', '松針芭樂', 'sanqian', 'STD', 'ice',
  '{"tea": "松針綠茶", "tea_grams": 6.5, "brew_notes": "萃茶機按法:松針+蜂蜜+冰量(正/少/去冰)\n茶冰量規則參考:調味茶加料", "notes": "1.秤茶葉→按萃茶鍵。\n2.雪克杯→糖→芭樂糖漿→芭樂泥→冰塊→茶→上蓋→上攪→裝杯\n#製作去冰時須將冰塊濾掉", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 10, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 8, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "芭樂泥", "amount": 60, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "芭樂糖漿", "amount": 20, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261126-B-0001 松針葡萄綠茶
select pg_temp.drink('sanqian', 'shared', '巨峰葡萄', 'RD-261126-B-0001', '松針葡萄綠茶', 1, null);
select pg_temp.put_recipe('RD-261126-B-0001', '松針葡萄綠茶', 'sanqian', 'STD', 'ice',
  '{"tea": "松針綠茶", "tea_grams": 6.5, "brew_notes": "萃茶機按法:松針+芒果+冰量(正/少/去冰)+（加料/不加料）\n茶冰量規則參考:調味茶、調味茶加料", "notes": "1.秤茶葉→按萃茶鍵。\n2.雪克杯→糖→葡萄果漿→冰塊→茶→上蓋→上攪→裝杯\n#製作去冰時須將冰塊濾掉", "sugar": "果糖", "sugar_unit": "g", "topping_note": "加料秤 125g：椰果 / 纖果", "sweetness": {"完美": {"amount": 6, "topping_amount": 5, "sugar_key": null}, "輕盈": {"amount": 4, "topping_amount": 3, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "葡萄果漿", "amount": 45, "topping_amount": 36.0, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261126-B-0002 松針迷迭葡萄冰茶
select pg_temp.drink('sanqian', 'shared', '巨峰葡萄', 'RD-261126-B-0002', '松針迷迭葡萄冰茶', 2, null);
select pg_temp.put_recipe('RD-261126-B-0002', '松針迷迭葡萄冰茶', 'sanqian', 'STD', 'ice',
  '{"tea": "松針綠茶", "tea_grams": 6.5, "brew_notes": "萃茶機按法:松針+芒果+冰量(正/少/去冰)+（加料/不加料）\n茶冰量規則參考:調味茶、調味茶加料", "notes": "1.秤茶葉+迷迭香→按萃茶鍵。\n2.雪克杯→糖→葡萄果漿→冰塊→茶→上蓋→上攪→裝杯\n#製作去冰時須將冰塊濾掉", "sugar": "果糖", "sugar_unit": "g", "topping_note": "加料秤 125g：椰果 / 纖果", "sweetness": {"完美": {"amount": 6, "topping_amount": 5, "sugar_key": null}, "輕盈": {"amount": 4, "topping_amount": 3, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "迷迭香草", "amount": 1.3, "topping_amount": null, "unit": "g", "note": "與茶葉一起萃", "is_main": true}, {"name": "葡萄果漿", "amount": 50, "topping_amount": 40.0, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261126-B-0003 水仙綠豆蔻葡萄
select pg_temp.drink('sanqian', 'shared', '巨峰葡萄', 'RD-261126-B-0003', '水仙綠豆蔻葡萄', 3, null);
select pg_temp.put_recipe('RD-261126-B-0003', '水仙綠豆蔻葡萄', 'sanqian', 'STD', 'ice',
  '{"tea": "水仙桂花", "tea_grams": 5, "brew_notes": "萃茶機按法:桂花+芒果+冰量(正/少/去冰)+（加料/不加料）\n茶冰量規則參考:調味茶、調味茶加料", "notes": "1.將一顆綠豆蔻放入接茶湯的玻璃杯中，用搗碎棒把它壓開\n2.秤茶葉→按萃茶鍵。\n2.雪克杯→糖→葡萄果漿→冰塊→茶（要把香料濾出）→上蓋→上攪→裝杯\n#製作去冰時須將冰塊濾掉", "sugar": "果糖", "sugar_unit": "g", "topping_note": "加料秤 125g：椰果 / 纖果", "sweetness": {"完美": {"amount": 6, "topping_amount": 5, "sugar_key": null}, "輕盈": {"amount": 4, "topping_amount": 3, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "綠豆蔻", "amount": 1, "topping_amount": null, "unit": "pcs", "note": "搗碎放入接茶湯的杯中", "is_main": true}, {"name": "葡萄果漿", "amount": 45, "topping_amount": 36.0, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261126-B-0004 玉露葡萄優格茶飲版
select pg_temp.drink('sanqian', 'shared', '巨峰葡萄', 'RD-261126-B-0004', '玉露葡萄優格茶飲版', 4, null);
select pg_temp.put_recipe('RD-261126-B-0004', '玉露葡萄優格茶飲版', 'sanqian', 'STD', 'ice',
  '{"tea": "玉露青茶", "tea_grams": 6.5, "brew_notes": "萃茶機按法:玉露+牛奶+冰量(正/少/去冰)+（加料/不加料）\n茶冰量規則參考:鮮奶、鮮奶加料", "notes": "1.冷杯上秤→葡萄果漿→優格，攪拌棒插入杯底攪拌3~5圈，滾杯掛壁\n2.秤茶葉→按萃茶鍵。\n2.雪克杯→糖→上秤→冰塊→茶→上攪→裝杯\n# 優格使用前須先攪拌均勻\n# 裝杯時，先用上蓋濾出茶湯，快裝滿時再把冰塊倒入\n# 有加料，滾杯後再加", "sugar": "果糖", "sugar_unit": "g", "topping_note": "加料秤 125g：椰果 / 纖果", "sweetness": {"完美": {"amount": 6, "topping_amount": 5, "sugar_key": null}, "輕盈": {"amount": 4, "topping_amount": 3, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "葡萄果漿", "amount": 60, "topping_amount": 48.0, "unit": "g", "note": null, "is_main": true}, {"name": "優格", "amount": 120, "topping_amount": 96.0, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261126-B-0006 玉露葡萄優格冰沙版
select pg_temp.drink('sanqian', 'shared', '巨峰葡萄', 'RD-261126-B-0006', '玉露葡萄優格冰沙版', 5, '不可加料；只有正常冰');
select pg_temp.put_recipe('RD-261126-B-0006', '玉露葡萄優格冰沙版', 'sanqian', 'STD', 'ice',
  '{"tea": "玉露青茶", "tea_grams": 6.5, "brew_notes": "萃茶機按法:玉露+牛奶+冰量(正常冰)\n茶冰量規則參考:鮮奶", "notes": "1.冷杯上秤→優格，備用\n2.秤茶葉→按萃茶鍵。\n2.冰沙機→糖→上秤→葡萄果漿→冰塊→茶→上蓋→上冰沙機→裝杯\n# 優格使用前須先攪拌均勻\n\n不可加料", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 6, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 4, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "葡萄果漿", "amount": 60, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "優格", "amount": 120, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261126-B-0005 青檸葡萄芬朵西
select pg_temp.drink('sanqian', 'shared', '巨峰葡萄', 'RD-261126-B-0005', '青檸葡萄芬朵西', 6, null);
select pg_temp.put_recipe('RD-261126-B-0005', '青檸葡萄芬朵西', 'sanqian', 'STD', 'ice',
  '{"tea": null, "tea_grams": null, "brew_notes": "茶冰量參考:青檸芬朵西、青檸芬朵西加料", "notes": "1.冷杯上秤，將煉乳沿著冷杯做出一圈掛壁，剩餘的直接擠在杯底至足重\n2.將50g RO水、糖 入杯中攪拌均勻，秤入冰塊\n3.雪克杯→剩餘的RO水→檸檬汁→葡萄果漿→上攪→倒入杯中\n#如果有加料：加料在秤入冰塊前加\n\n原表「輕盈」為 X (不提供)", "sugar": "果糖", "sugar_unit": "g", "topping_note": "加料秤 100g：椰果 / 纖果", "sweetness": {"完美": {"amount": 2, "topping_amount": 2, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "RO水", "amount": 175, "topping_amount": 140.0, "unit": "g", "note": null, "is_main": false}, {"name": "煉乳", "amount": 40, "topping_amount": 32.0, "unit": "g", "note": null, "is_main": true}, {"name": "檸檬汁", "amount": 15, "topping_amount": 12.0, "unit": "g", "note": null, "is_main": true}, {"name": "葡萄果漿", "amount": 40, "topping_amount": 32.0, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261130-B-0001 黑糖松針奶綠+芋圓
select pg_temp.drink('sanqian', 'shared', '瓦羅蘭聯名', 'RD-261130-B-0001', '黑糖松針奶綠+芋圓', 1, '固定甜度');
select pg_temp.put_recipe('RD-261130-B-0001', '黑糖松針奶綠+芋圓', 'sanqian', 'STD', 'ice',
  '{"tea": "松針綠茶", "tea_grams": 12, "brew_notes": "萃茶機按法:松針+厚奶+冰量(正/少/去冰)+加料\n茶冰量規則參考:厚奶加料", "notes": "1.秤茶葉→按萃茶鍵。\n2.冷杯上秤→芋圓→濃縮黑糖掛杯，備用\n2.雪克杯→奶精→茶→上蓋→第一次上攪→黑糖→有糖慕思→冰塊→上蓋→上攪→裝杯\n#製作去冰時須將冰塊濾掉\n\n固定甜度：黑糖 15g", "sugar": "古法黑糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 15, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "芋圓", "amount": 125, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "掛杯用濃縮黑糖", "amount": 10, "topping_amount": null, "unit": "g", "note": "掛杯", "is_main": true}, {"name": "皇家厚奶", "amount": 34, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "有糖慕思", "amount": 18, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261130-B-0002 水仙桂花鳳梨冰茶（檸檬汁版）
select pg_temp.drink('sanqian', 'shared', '瓦羅蘭聯名', 'RD-261130-B-0002', '水仙桂花鳳梨冰茶（檸檬汁版）', 2, '不得加料。原表茶葉寫「桂花 5g」');
select pg_temp.put_recipe('RD-261130-B-0002', '水仙桂花鳳梨冰茶（檸檬汁版）', 'sanqian', 'STD', 'ice',
  '{"tea": "水仙桂花", "tea_grams": 5, "brew_notes": "萃茶機按法:水仙+慕思+冰量(正/少/去冰)", "notes": "1.冷杯上秤→鳳梨湯\n2.秤茶葉→按萃茶鍵。\n3.雪克杯→糖→檸檬汁→冰塊→茶→上蓋→上攪→裝杯→平放上檸檬片\n#製作去冰時須將冰塊濾掉", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 5, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 3, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "鳳梨湯", "amount": 100, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "檸檬汁", "amount": 10, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "檸檬切片", "amount": 1, "topping_amount": null, "unit": "slice", "note": "裝飾用", "is_main": true}]'::jsonb);

-- (無編號) 水仙桂花鳳梨冰茶（無檸檬汁版）
select pg_temp.drink('sanqian', 'shared', '瓦羅蘭聯名', null, '水仙桂花鳳梨冰茶（無檸檬汁版）', 3, '不得加料。原表沒有獨立研發編號 (與檸檬汁版同列 RD-261130-B-0002)');
select pg_temp.put_recipe(null, '水仙桂花鳳梨冰茶（無檸檬汁版）', 'sanqian', 'STD', 'ice',
  '{"tea": "水仙桂花", "tea_grams": 5, "brew_notes": "萃茶機按法:水仙+慕思+冰量(正/少/去冰)", "notes": "1.冷杯放入檸檬片→用搗碎棒壓5次，將檸檬汁壓出→上秤→鳳梨湯，備用\n2.秤茶葉→按萃茶鍵。\n2.雪克杯→糖→冰塊→茶→上蓋→上攪→裝杯\n#製作去冰時須將冰塊濾掉", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"完美": {"amount": 10, "topping_amount": null, "sugar_key": null}, "輕盈": {"amount": 8, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "檸檬切片", "amount": 2, "topping_amount": null, "unit": "slice", "note": "約 20 克，搗碎棒壓 5 次", "is_main": true}, {"name": "鳳梨湯", "amount": 100, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261127-A-0001 蘋果青茶（新民權）
select pg_temp.drink('xiaopu', 'main', '蘋果青', 'RD-261127-A-0001', '蘋果青茶（新民權）', 1, '不可加料。新民權版');
select pg_temp.put_recipe('RD-261127-A-0001', '蘋果青茶（新民權）', 'xiaopu', 'L', 'ice',
  '{"tea": "文山青茶（4號）", "tea_grams": null, "brew_notes": null, "notes": "攪拌杯：下果漿→果丁→下糖→下冰→下茶→攪拌\n冰線：L杯", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"全糖": {"amount": null, "topping_amount": null, "sugar_key": "1-1+"}, "7分": {"amount": null, "topping_amount": null, "sugar_key": "1-1"}, "5分": {"amount": null, "topping_amount": null, "sugar_key": "1-2"}, "3分": {"amount": null, "topping_amount": null, "sugar_key": "1-3"}, "1分": {"amount": null, "topping_amount": null, "sugar_key": "1-4"}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "蘋果醬", "amount": 40, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "蘋果丁", "amount": 50, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261127-A-0002 蜂蜜蘋果青（新民權）
select pg_temp.drink('xiaopu', 'main', '蘋果青', 'RD-261127-A-0002', '蜂蜜蘋果青（新民權）', 2, '不可加料。新民權版');
select pg_temp.put_recipe('RD-261127-A-0002', '蜂蜜蘋果青（新民權）', 'xiaopu', 'L', 'ice',
  '{"tea": "文山青茶（4號）", "tea_grams": null, "brew_notes": null, "notes": "攪拌杯：下蜂蜜→下果漿→果丁→下冰→下茶→攪拌→倒入杯→封杯\n冰線：L杯\n\n甜度用蜂蜜 (ml)；原表 1分糖為 x (不提供)", "sugar": "蜂蜜", "sugar_unit": "ml", "topping_note": null, "sweetness": {"全糖": {"amount": 70, "topping_amount": null, "sugar_key": null}, "7分": {"amount": 60, "topping_amount": null, "sugar_key": null}, "5分": {"amount": 50, "topping_amount": null, "sugar_key": null}, "3分": {"amount": 40, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "蘋果醬", "amount": 30, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "蘋果丁", "amount": 50, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261127-A-0003 冰淇淋蘋果青（新民權）
select pg_temp.drink('xiaopu', 'main', '蘋果青', 'RD-261127-A-0003', '冰淇淋蘋果青（新民權）', 3, '不可加料。新民權版');
select pg_temp.put_recipe('RD-261127-A-0003', '冰淇淋蘋果青（新民權）', 'xiaopu', 'L', 'ice',
  '{"tea": "文山青茶（4號）", "tea_grams": null, "brew_notes": "青茶：正常 250／少冰 300／微冰 350cc", "notes": "正常～微冰（大量杯）：青茶→下糖→攪勻→加冰至500→攪勻→倒入冰淇淋杯→封杯\n去冰（攪拌杯）：下糖→加冰至400線→青茶至600線→蓋上手搖4~5下→濾冰倒入冰淇淋杯→封杯\n冰線：奶蓋系列", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"全糖": {"amount": null, "topping_amount": null, "sugar_key": "3-1+"}, "7分": {"amount": null, "topping_amount": null, "sugar_key": "3-1"}, "5分": {"amount": null, "topping_amount": null, "sugar_key": "3-2"}, "3分": {"amount": null, "topping_amount": null, "sugar_key": "3-3"}, "1分": {"amount": null, "topping_amount": null, "sugar_key": "3-4"}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "冰淇淋", "amount": 100, "topping_amount": null, "unit": "g", "note": "先裝杯", "is_main": true}, {"name": "蘋果丁", "amount": 50, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "蘋果醬", "amount": 30, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261127-A-0004 蘋果青茶
select pg_temp.drink('xiaopu', 'main', '蘋果青', 'RD-261127-A-0004', '蘋果青茶', 4, '不可加料。全小舖版');
select pg_temp.put_recipe('RD-261127-A-0004', '蘋果青茶', 'xiaopu', 'L', 'ice',
  '{"tea": "文山青茶（4號）", "tea_grams": null, "brew_notes": null, "notes": "攪拌杯：下果漿→果丁→下糖→下冰→下茶→攪拌\n冰線：L杯", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"全糖": {"amount": null, "topping_amount": null, "sugar_key": "0.7+0.2"}, "7分": {"amount": null, "topping_amount": null, "sugar_key": "0.7"}, "5分": {"amount": null, "topping_amount": null, "sugar_key": "0.5"}, "3分": {"amount": null, "topping_amount": null, "sugar_key": "0.3"}, "1分": {"amount": null, "topping_amount": null, "sugar_key": "0.1"}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "蘋果醬", "amount": 40, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "蘋果丁", "amount": 50, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261127-A-0005 蜂蜜蘋果青
select pg_temp.drink('xiaopu', 'main', '蘋果青', 'RD-261127-A-0005', '蜂蜜蘋果青', 5, '不可加料。全小舖版');
select pg_temp.put_recipe('RD-261127-A-0005', '蜂蜜蘋果青', 'xiaopu', 'L', 'ice',
  '{"tea": "文山青茶（4號）", "tea_grams": null, "brew_notes": null, "notes": "攪拌杯：下蜂蜜→下果漿→果丁→下冰→下茶→攪拌→倒入杯→封杯\n冰線：L杯\n\n甜度用蜂蜜 (ml)；原表 1分糖為 x (不提供)", "sugar": "蜂蜜", "sugar_unit": "ml", "topping_note": null, "sweetness": {"全糖": {"amount": 70, "topping_amount": null, "sugar_key": null}, "7分": {"amount": 60, "topping_amount": null, "sugar_key": null}, "5分": {"amount": 50, "topping_amount": null, "sugar_key": null}, "3分": {"amount": 40, "topping_amount": null, "sugar_key": null}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "蘋果醬", "amount": 30, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "蘋果丁", "amount": 50, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261127-A-0006 冰淇淋蘋果青
select pg_temp.drink('xiaopu', 'main', '蘋果青', 'RD-261127-A-0006', '冰淇淋蘋果青', 6, '不可加料。全小舖版');
select pg_temp.put_recipe('RD-261127-A-0006', '冰淇淋蘋果青', 'xiaopu', 'L', 'ice',
  '{"tea": "文山青茶（4號）", "tea_grams": null, "brew_notes": "青茶：正常 250／少冰 300／微冰 350cc", "notes": "正常～微冰（大量杯）：青茶→下糖→攪勻→加冰至500→攪勻→倒入冰淇淋杯→封杯\n去冰（攪拌杯）：下糖→加冰至400線→青茶至600線→蓋上手搖4~5下→濾冰倒入冰淇淋杯→封杯\n冰線：奶蓋系列", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"全糖": {"amount": null, "topping_amount": null, "sugar_key": "0.4+0.2"}, "7分": {"amount": null, "topping_amount": null, "sugar_key": "0.4"}, "5分": {"amount": null, "topping_amount": null, "sugar_key": "0.3"}, "3分": {"amount": null, "topping_amount": null, "sugar_key": "0.2"}, "1分": {"amount": null, "topping_amount": null, "sugar_key": "0.1"}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "冰淇淋", "amount": 100, "topping_amount": null, "unit": "g", "note": "先裝杯", "is_main": true}, {"name": "蘋果丁", "amount": 50, "topping_amount": null, "unit": "g", "note": null, "is_main": true}, {"name": "蘋果醬", "amount": 30, "topping_amount": null, "unit": "g", "note": null, "is_main": true}]'::jsonb);

-- RD-261130-A-0001 草莓桂花烏龍（新民權）
select pg_temp.drink('xiaopu', 'main', '草莓', 'RD-261130-A-0001', '草莓桂花烏龍（新民權）', 1, '新民權版。M 杯原表另有研發編號 RD-261130-A-0002，合併在同一個品項');
select pg_temp.put_recipe('RD-261130-A-0001', '草莓桂花烏龍（新民權）', 'xiaopu', 'L', 'ice',
  '{"tea": "桂花烏龍", "tea_grams": null, "brew_notes": null, "notes": "1.拿攪拌杯→下糖→下草莓醬→下冰→下茶→上攪拌機。\n[冰量請參考茶冰線表:L杯]", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"全糖": {"amount": null, "topping_amount": null, "sugar_key": "3-1+"}, "7分": {"amount": null, "topping_amount": null, "sugar_key": "3-1"}, "5分": {"amount": null, "topping_amount": null, "sugar_key": "3-2"}, "3分": {"amount": null, "topping_amount": null, "sugar_key": "3-3"}, "1分": {"amount": null, "topping_amount": null, "sugar_key": "3-4"}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "草莓果醬", "amount": 175, "topping_amount": null, "unit": "ml", "note": "草莓醬", "is_main": true}]'::jsonb);
select pg_temp.put_recipe('RD-261130-A-0001', '草莓桂花烏龍（新民權）', 'xiaopu', 'M', 'ice',
  '{"tea": "桂花烏龍", "tea_grams": null, "brew_notes": null, "notes": "1.拿攪拌杯→下糖→下草莓醬→下冰→下茶→上攪拌機。\n[冰量請參考茶冰線表:L杯]", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"全糖": {"amount": null, "topping_amount": null, "sugar_key": "3-1"}, "7分": {"amount": null, "topping_amount": null, "sugar_key": "3-2"}, "5分": {"amount": null, "topping_amount": null, "sugar_key": "3-3"}, "3分": {"amount": null, "topping_amount": null, "sugar_key": "3-4"}, "1分": {"amount": null, "topping_amount": null, "sugar_key": "3-4"}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "草莓果醬", "amount": 175, "topping_amount": null, "unit": "ml", "note": "草莓醬", "is_main": true}]'::jsonb);

-- RD-261130-A-0003 草莓鮮奶茶（新民權）
select pg_temp.drink('xiaopu', 'main', '草莓', 'RD-261130-A-0003', '草莓鮮奶茶（新民權）', 2, '新民權版');
select pg_temp.put_recipe('RD-261130-A-0003', '草莓鮮奶茶（新民權）', 'xiaopu', 'M', 'ice',
  '{"tea": "茉莉綠茶（新版）", "tea_grams": null, "brew_notes": null, "notes": "1.量杯量牛奶，倒入杯中。\n2.拿攪拌杯→下糖→下冰→下草莓醬→下茶→上攪拌機→裝杯。\n[冰量請參考茶冰線表:L杯+料]\n\n四個數字依原表 (75 100 125 125) 照抄，推測是 正常／少／微／去冰；去冰：加 4~7 顆冰塊，茶加滿", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"全糖": {"amount": null, "topping_amount": null, "sugar_key": "3-1+"}, "7分": {"amount": null, "topping_amount": null, "sugar_key": "3-1"}, "5分": {"amount": null, "topping_amount": null, "sugar_key": "3-2"}, "3分": {"amount": null, "topping_amount": null, "sugar_key": "3-3"}, "1分": {"amount": null, "topping_amount": null, "sugar_key": "3-4"}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "鮮奶", "amount": 75, "topping_amount": null, "unit": "ml", "note": "75／100／125／125", "is_main": true}, {"name": "茉莉綠茶（新版）", "amount": 50, "topping_amount": null, "unit": "ml", "note": "綠茶 50／75／100／100", "is_main": true}, {"name": "草莓果醬", "amount": 75, "topping_amount": null, "unit": "ml", "note": "草莓醬 75／100／125／125", "is_main": true}]'::jsonb);

-- RD-261130-A-0004 草莓優酪茶（新民權）
select pg_temp.drink('xiaopu', 'main', '草莓', 'RD-261130-A-0004', '草莓優酪茶（新民權）', 3, '新民權版。無熱飲');
select pg_temp.put_recipe('RD-261130-A-0004', '草莓優酪茶（新民權）', 'xiaopu', 'M', 'ice',
  '{"tea": "桂花烏龍", "tea_grams": null, "brew_notes": null, "notes": "1.量杯量優酪乳，倒入杯中。\n2.拿攪拌杯→下糖→下冰→下草莓醬→下茶→上攪拌機→裝杯。\n[冰量請參考茶冰線表:L杯+料]\n\n原表甜度全部為 x。\n四個數字依原表 (75 100 125 125) 照抄，推測是 正常／少／微／去冰；去冰：加 4~7 顆冰塊，茶加滿", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "優酪乳", "amount": 75, "topping_amount": null, "unit": "ml", "note": "75／100／125／125", "is_main": true}, {"name": "桂花烏龍", "amount": 50, "topping_amount": null, "unit": "ml", "note": "桂花烏龍茶 50／75／100／100", "is_main": true}, {"name": "草莓果醬", "amount": 75, "topping_amount": null, "unit": "ml", "note": "草莓醬 75／100／125／125", "is_main": true}]'::jsonb);

-- RD-261130-A-0005 草莓牛乳（新民權）
select pg_temp.drink('xiaopu', 'main', '草莓', 'RD-261130-A-0005', '草莓牛乳（新民權）', 4, '新民權版。無咖啡因');
select pg_temp.put_recipe('RD-261130-A-0005', '草莓牛乳（新民權）', 'xiaopu', 'M', 'ice',
  '{"tea": null, "tea_grams": null, "brew_notes": null, "notes": "甜度固定。\n四個數字依原表 (125 150 175 175) 照抄，推測是 正常／少／微／去冰；去冰：加 4~7 顆冰塊，水加滿", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "鮮奶", "amount": 125, "topping_amount": null, "unit": "ml", "note": "125／150／175／175", "is_main": true}, {"name": "草莓果醬", "amount": 125, "topping_amount": null, "unit": "ml", "note": "草莓醬 125／150／175／175", "is_main": true}]'::jsonb);

-- RD-261130-A-0006 草莓優酪（新民權）
select pg_temp.drink('xiaopu', 'main', '草莓', 'RD-261130-A-0006', '草莓優酪（新民權）', 5, '新民權版。無咖啡因、無熱飲');
select pg_temp.put_recipe('RD-261130-A-0006', '草莓優酪（新民權）', 'xiaopu', 'M', 'ice',
  '{"tea": null, "tea_grams": null, "brew_notes": null, "notes": "甜度固定。\n四個數字依原表 (125 150 175 175) 照抄，推測是 正常／少／微／去冰；去冰：加 4~7 顆冰塊，水加滿", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "優酪乳", "amount": 125, "topping_amount": null, "unit": "ml", "note": "125／150／175／175", "is_main": true}, {"name": "草莓果醬", "amount": 125, "topping_amount": null, "unit": "ml", "note": "草莓醬 125／150／175／175", "is_main": true}]'::jsonb);

-- RD-261130-A-0007 草莓桂花烏龍
select pg_temp.drink('xiaopu', 'main', '草莓', 'RD-261130-A-0007', '草莓桂花烏龍', 6, '全小舖版。M 杯原表另有研發編號 RD-261130-A-0008，合併在同一個品項');
select pg_temp.put_recipe('RD-261130-A-0007', '草莓桂花烏龍', 'xiaopu', 'L', 'ice',
  '{"tea": "桂花烏龍", "tea_grams": null, "brew_notes": null, "notes": "1.拿攪拌杯→下糖→下草莓醬→下冰→下茶→上攪拌機。\n[冰量請參考茶冰線表:L杯]", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"全糖": {"amount": null, "topping_amount": null, "sugar_key": "0.4+0.2"}, "7分": {"amount": null, "topping_amount": null, "sugar_key": "0.4"}, "5分": {"amount": null, "topping_amount": null, "sugar_key": "0.3"}, "3分": {"amount": null, "topping_amount": null, "sugar_key": "0.2"}, "1分": {"amount": null, "topping_amount": null, "sugar_key": "0.1"}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "草莓果醬", "amount": 175, "topping_amount": null, "unit": "ml", "note": "草莓醬", "is_main": true}]'::jsonb);
select pg_temp.put_recipe('RD-261130-A-0007', '草莓桂花烏龍', 'xiaopu', 'M', 'ice',
  '{"tea": "桂花烏龍", "tea_grams": null, "brew_notes": null, "notes": "1.拿攪拌杯→下糖→下草莓醬→下冰→下茶→上攪拌機。\n[冰量請參考茶冰線表:L杯]", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"全糖": {"amount": null, "topping_amount": null, "sugar_key": "0.4"}, "7分": {"amount": null, "topping_amount": null, "sugar_key": "0.3"}, "5分": {"amount": null, "topping_amount": null, "sugar_key": "0.2"}, "3分": {"amount": null, "topping_amount": null, "sugar_key": "0.1"}, "1分": {"amount": null, "topping_amount": null, "sugar_key": "0.1"}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "草莓果醬", "amount": 175, "topping_amount": null, "unit": "ml", "note": "草莓醬", "is_main": true}]'::jsonb);

-- RD-261130-A-0009 草莓鮮奶茶
select pg_temp.drink('xiaopu', 'main', '草莓', 'RD-261130-A-0009', '草莓鮮奶茶', 7, '全小舖版');
select pg_temp.put_recipe('RD-261130-A-0009', '草莓鮮奶茶', 'xiaopu', 'M', 'ice',
  '{"tea": "茉莉綠茶（新版）", "tea_grams": null, "brew_notes": null, "notes": "1.量杯量牛奶，倒入杯中。\n2.拿攪拌杯→下糖→下冰→下草莓醬→下茶→上攪拌機→裝杯。\n[冰量請參考茶冰線表:L杯+料]\n\n四個數字依原表 (75 100 125 125) 照抄，推測是 正常／少／微／去冰；去冰：加 4~7 顆冰塊，茶加滿", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {"全糖": {"amount": null, "topping_amount": null, "sugar_key": "0.4+0.2"}, "7分": {"amount": null, "topping_amount": null, "sugar_key": "0.4"}, "5分": {"amount": null, "topping_amount": null, "sugar_key": "0.3"}, "3分": {"amount": null, "topping_amount": null, "sugar_key": "0.2"}, "1分": {"amount": null, "topping_amount": null, "sugar_key": "0.1"}}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "鮮奶", "amount": 75, "topping_amount": null, "unit": "ml", "note": "75／100／125／125", "is_main": true}, {"name": "茉莉綠茶（新版）", "amount": 50, "topping_amount": null, "unit": "ml", "note": "綠茶 50／75／100／100", "is_main": true}, {"name": "草莓果醬", "amount": 75, "topping_amount": null, "unit": "ml", "note": "草莓醬 75／100／125／125", "is_main": true}]'::jsonb);

-- RD-261130-A-0010 草莓優酪茶
select pg_temp.drink('xiaopu', 'main', '草莓', 'RD-261130-A-0010', '草莓優酪茶', 8, '全小舖版。無熱飲');
select pg_temp.put_recipe('RD-261130-A-0010', '草莓優酪茶', 'xiaopu', 'M', 'ice',
  '{"tea": "桂花烏龍", "tea_grams": null, "brew_notes": null, "notes": "1.量杯量優酪乳，倒入杯中。\n2.拿攪拌杯→下糖→下冰→下草莓醬→下茶→上攪拌機→裝杯。\n[冰量請參考茶冰線表:L杯+料]\n\n原表甜度全部為 x。\n四個數字依原表 (75 100 125 125) 照抄，推測是 正常／少／微／去冰；去冰：加 4~7 顆冰塊，茶加滿", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "優酪乳", "amount": 75, "topping_amount": null, "unit": "ml", "note": "75／100／125／125", "is_main": true}, {"name": "桂花烏龍", "amount": 50, "topping_amount": null, "unit": "ml", "note": "桂花烏龍茶 50／75／100／100", "is_main": true}, {"name": "草莓果醬", "amount": 75, "topping_amount": null, "unit": "ml", "note": "草莓醬 75／100／125／125", "is_main": true}]'::jsonb);

-- RD-261130-A-0011 草莓牛乳
select pg_temp.drink('xiaopu', 'main', '草莓', 'RD-261130-A-0011', '草莓牛乳', 9, '全小舖版。無咖啡因');
select pg_temp.put_recipe('RD-261130-A-0011', '草莓牛乳', 'xiaopu', 'M', 'ice',
  '{"tea": null, "tea_grams": null, "brew_notes": null, "notes": "甜度固定。\n四個數字依原表 (125 150 175 175) 照抄，推測是 正常／少／微／去冰；去冰：加 4~7 顆冰塊，水加滿", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "鮮奶", "amount": 125, "topping_amount": null, "unit": "ml", "note": "125／150／175／175", "is_main": true}, {"name": "草莓果醬", "amount": 125, "topping_amount": null, "unit": "ml", "note": "草莓醬 125／150／175／175", "is_main": true}]'::jsonb);

-- RD-261130-A-0012 草莓優酪
select pg_temp.drink('xiaopu', 'main', '草莓', 'RD-261130-A-0012', '草莓優酪', 10, '全小舖版。無咖啡因、無熱飲');
select pg_temp.put_recipe('RD-261130-A-0012', '草莓優酪', 'xiaopu', 'M', 'ice',
  '{"tea": null, "tea_grams": null, "brew_notes": null, "notes": "甜度固定。\n四個數字依原表 (125 150 175 175) 照抄，推測是 正常／少／微／去冰；去冰：加 4~7 顆冰塊，水加滿", "sugar": "果糖", "sugar_unit": "g", "topping_note": null, "sweetness": {}, "cup_volume_ml": null}'::jsonb,
  '[{"name": "優酪乳", "amount": 125, "topping_amount": null, "unit": "ml", "note": "125／150／175／175", "is_main": true}, {"name": "草莓果醬", "amount": 125, "topping_amount": null, "unit": "ml", "note": "草莓醬 125／150／175／175", "is_main": true}]'::jsonb);

-- 4. 門店半成品製作劑量表
select pg_temp.put_prep('sanqian', '稀釋咖啡液',
  '{"yield_amount": 800, "yield_unit": "g", "shelf_life": "D+4（同濃咖啡）", "method": "妙妙瓶內秤200g濃縮咖啡液\n再加入600g冰水\n(可依門市需求量做調整)\n(品保時間D+4 同濃咖啡)", "notes": "研發編號 RD-261111-B-0003。咖啡：冰水 = 1：3，可依門市需求量調整。濃縮咖啡液需前一天放置冷藏冰箱退冰。"}'::jsonb,
  '[{"name": "濃縮咖啡液", "amount": 200, "unit": "g", "note": null}, {"name": "RO水", "amount": 600, "unit": "g", "note": "冰水"}]'::jsonb);
select pg_temp.put_prep('sanqian', '蜜香慕思',
  '{"yield_amount": null, "yield_unit": null, "shelf_life": "D+1", "method": "a. 將牛奶倒入雪克杯再加入茶粉上攪數次至溶解後\n備用。(邊邊可用攪拌匙刮下)\nb. 攪拌鍋內加入植脂乳、白砂糖、鹽。\nc. 用7速攪拌，計時3分鐘。\nd. 確認慕思稠度，拉起慕思約三秒溶於平面。\n\n注意事項:\n1.需確認盛裝慕思的容器跟器具是否都是乾燥的，若未乾燥，要使用擦拭紙擦乾。\n2.品保時間D+1，放置隔天會有分層現象，需開班時倒出在打約1-2分鐘\n3.使用前須搖晃均勻", "notes": "研發編號 RD-261111-B-0004"}'::jsonb,
  '[{"name": "A2β酪蛋白鮮乳", "amount": 450, "unit": "g", "note": null}, {"name": "蜜香茶粉", "amount": 35, "unit": "g", "note": null}, {"name": "白砂糖", "amount": 180, "unit": "g", "note": null}, {"name": "海鹽", "amount": 9, "unit": "g", "note": null}, {"name": "植脂乳", "amount": 1, "unit": "pcs", "note": "1 瓶"}]'::jsonb);
select pg_temp.put_prep('sanqian', '抹茶慕思',
  '{"yield_amount": null, "yield_unit": null, "shelf_life": "D+1", "method": "a. 將牛奶倒入雪克杯再加入抹茶粉上攪數次至溶解後\n備用。(邊邊用攪拌匙刮下)\nb. 攪拌鍋內加入植脂乳、果糖、將備用抹茶牛奶過濾後\n倒入。\nc. 用7速攪拌，計時3分鐘。\nd. 確認慕思稠度，拉起慕思約三秒溶於平面。\n\n注意事項:\n1.需確認盛裝慕思的容器跟器具是否都是乾燥的，若未乾燥，要使用擦拭紙擦乾。\n2.品保時間D+1，放置隔天會有分層現象，需開班時倒出在打約1-2分鐘\n3.使用前須搖晃均勻", "notes": "研發編號 RD-261030-B-0008（北美）；台灣版 RD-261030-B-0017 劑量相同"}'::jsonb,
  '[{"name": "A2β酪蛋白鮮乳", "amount": 320, "unit": "g", "note": null}, {"name": "抹茶粉", "amount": 30, "unit": "g", "note": null}, {"name": "果糖", "amount": 120, "unit": "g", "note": null}, {"name": "植脂乳", "amount": 1, "unit": "pcs", "note": "1 瓶"}]'::jsonb);
select pg_temp.put_prep('sanqian', '抹茶水',
  '{"yield_amount": 330, "yield_unit": "g", "shelf_life": "D+1", "method": "a. 將水倒入雪克杯再加入抹茶粉上攪數次至溶解後\n過篩，裝進妙妙瓶備用。(邊邊用攪拌匙刮下)\n\n注意事項:\n1.品保時間D+1\n2.使用前須搖晃均勻", "notes": "研發編號 RD-261030-B-0006。用於抹茶拿鐵、熔岩黑糖波霸抹茶拿鐵；可依比例調整"}'::jsonb,
  '[{"name": "RO水", "amount": 300, "unit": "g", "note": "水"}, {"name": "抹茶粉", "amount": 30, "unit": "g", "note": null}]'::jsonb);
select pg_temp.put_prep('sanqian', '奶油槍抹茶奶蓋',
  '{"yield_amount": null, "yield_unit": null, "shelf_life": "D+2", "method": "a. 將牛奶倒入雪克杯，加入果糖、抹茶粉上攪數次至溶解後\n過篩，倒入奶油槍。(邊邊用攪拌匙刮下)\nb. 將植脂乳倒入奶油槍，將上蓋鎖緊，上下搖10下\nc. 打入1顆氮氣子彈\nd. 卸下空的子彈，上下搖10下即可使用\n\n注意事項:\n1.品保時間D+2\n2.使用前須搖晃均勻\n3.此劑量可提供約19杯奶蓋\n4.使用完時隨時保持冰鎮", "notes": "研發編號 RD-261030-B-0007（北美，果糖 130g）。台灣版 RD-261030-B-0016 果糖 120g，其餘相同。此劑量約 19 杯奶蓋。"}'::jsonb,
  '[{"name": "植脂乳", "amount": 510, "unit": "g", "note": null}, {"name": "A2β酪蛋白鮮乳", "amount": 360, "unit": "g", "note": null}, {"name": "抹茶粉", "amount": 40, "unit": "g", "note": null}, {"name": "果糖", "amount": 130, "unit": "g", "note": "台灣版 120g"}]'::jsonb);
select pg_temp.put_prep('sanqian', '掛杯用濃縮黑糖',
  '{"yield_amount": 660, "yield_unit": "g", "shelf_life": null, "method": "1.鍋子放入所有材料，火力1煮大約20~25分鐘濃縮至660g\n2.隔冰塊靜置冷卻（不可以攪拌)\n\n# 煮濃縮時要一直不斷攪拌，避免焦鍋", "notes": "濃縮比約 73%，可依需求調整總量"}'::jsonb,
  '[{"name": "RO水", "amount": 300, "unit": "g", "note": null}, {"name": "古法黑糖", "amount": 300, "unit": "g", "note": null}, {"name": "白砂糖", "amount": 300, "unit": "g", "note": null}]'::jsonb);
select pg_temp.put_prep('xiaopu', '草莓果醬',
  '{"yield_amount": null, "yield_unit": null, "shelf_life": null, "method": "1.先將熱水與二砂大火煮滾\n2.加入草莓攪拌，持續大火\n3.大滾時轉火力2，計時6分鐘\n4.取量杯加入2克薰衣草+150克滾水，計時1分半過濾後備用\n5.當草莓6分鐘結束時，將薰衣草水倒入加入檸檬汁8g攪拌均勻\n6.隔水過冰加 入「2支冰1支水」 計時75分鐘", "notes": "草莓醬煮製。加倍量：熱水 1100g、二砂糖 670g、草莓丁 1000g、檸檬汁 16g、薰衣草 4g。草莓丁秤完要立即放回冷凍，避免解凍結塊。"}'::jsonb,
  '[{"name": "熱水", "amount": 550, "unit": "g", "note": null}, {"name": "二砂糖", "amount": 335, "unit": "g", "note": null}, {"name": "草莓丁", "amount": 500, "unit": "g", "note": null}, {"name": "檸檬汁", "amount": 8, "unit": "g", "note": null}, {"name": "薰衣草", "amount": 2, "unit": "g", "note": "+150g 滾水泡 1 分半後過濾"}]'::jsonb);

-- 5. 這次匯入的品項，標準版裡不在新表的杯型 / 冰熱 (例如 RD-261130-B-0005 原本的熱飲) 直接刪除 (Non 2026-12-03：不用留舊版)
delete from public.recipes r
where r.market_id is null
  and r.drink_id in (select drink_id from imported_recipes)
  and not exists (select 1 from imported_recipes x
                  where x.drink_id = r.drink_id and x.cup_size = r.cup_size and x.temp = r.temp);

commit;

notify pgrst, 'reload schema';

-- 檢查結果
select b.name as 品牌, sec.name as 分區, s.name as 系列, count(distinct d.id) as 品項, count(r.id) as 現行劑量表
from public.drinks d
join public.series s on s.id = d.series_id
join public.sections sec on sec.id = s.section_id
join public.brands b on b.id = sec.brand_id
left join public.recipes r on r.drink_id = d.id and r.is_current and r.market_id is null
where s.name in ('凝蜜韻紅茶', 'phase特調', '抹茶', '芋頭粉粿', '芋頭麻糬', '水蜜桃', '芝麻', '芭樂', '巨峰葡萄', '瓦羅蘭聯名', '蘋果青', '草莓')
group by b.name, b.sort_order, sec.name, sec.sort_order, s.name
order by b.sort_order, sec.sort_order, s.name;
