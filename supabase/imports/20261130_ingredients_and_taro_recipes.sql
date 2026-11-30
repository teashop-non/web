-- =============================================================================
-- 匯入 (2026-11-30)
--   1. 原料庫 2026 EXCEL (1126v1)：52 個原料
--   2. 三千 2027 劑量表：芋頭粉粿系列 3 個品項 (RD-261130-B-0003 ~ 0005) 的冷 / 熱劑量表
-- 需要先跑 20261130000001_ingredient_library_fields.sql、20261130000002_sweetness_and_prep_recipes.sql。
-- 可重複執行：同品牌同名的原料會更新，同研發編號的品項會更新，劑量表會覆寫現行版。
-- =============================================================================

-- 1. 原料庫 ---------------------------------------------------------------------
insert into public.ingredients
  (code, brand_id, category_id, name, main_source, flavor_source, status, sugar_g_per_100g, kcal_per_100g, flavor,
   default_unit, default_amount, process, storage_note, is_prep)
select v.code, b.id, c.id, v.name, v.main_source, v.flavor_source, v.status, v.sugar, v.kcal, v.flavor,
       v.unit, v.amount, v.process, v.storage_note, v.is_prep
from (
  select x.code, x.brand_slug, x.category, x.name, x.main_source, x.flavor_source, x.status,
         x.sugar::numeric, x.kcal::numeric, x.flavor,
         null::text as unit, null::numeric as amount, null::text as process, null::text as storage_note, false as is_prep
  from (values
  ('B-O-T-0001', null, '糖 / 糖漿', '果糖', null, null, '正式物料', null, null, null),
  ('B-O-T-0002', 'sanqian', '茶葉', '凍頂烏龍', null, null, '正式物料', null, null, '炭焙香氣'),
  ('B-O-T-0003', 'sanqian', '茶葉', '松針綠茶', null, null, '正式物料', null, null, '茉莉綠茶｜茉莉花香'),
  ('B-O-T-0004', 'sanqian', '茶葉', '水仙桂花', null, null, '正式物料', null, null, '桂花烏龍｜桂花香'),
  ('B-O-T-0005', 'sanqian', '茶葉', '決明子紅烏龍', null, null, '正式物料', null, null, '台灣古早味紅茶／咖啡紅茶'),
  ('B-O-T-0006', 'sanqian', '茶葉', '玉露青茶', null, null, '正式物料', null, null, '青茶｜獨特乳香'),
  ('B-O-T-0007', 'sanqian', '茶葉', '蜜韻紅茶', null, null, '正式物料', null, null, null),
  ('B-O-T-0008', 'sanqian', '茶葉', '鳳眉紅茶', null, null, '正式物料', null, null, '國王珍珠奶茶的基底茶｜麥茶香'),
  ('B-F-F-0001', 'sanqian', '水果 / 果醬', '巨峰葡萄糖漿', null, null, '研發候選', null, null, null),
  ('B-F-F-0002', 'sanqian', '水果 / 果醬', '新鮮水果', null, null, '正式物料', null, null, null),
  ('B-F-F-0003', 'sanqian', '水果 / 果醬', '百香果露', null, null, '正式物料', null, null, null),
  ('B-F-F-0004', 'sanqian', '水果 / 果醬', '芒果果露', null, null, '正式物料', null, null, null),
  ('B-F-F-0005', 'sanqian', '水果 / 果醬', '香橙果露', null, null, '正式物料', null, null, null),
  ('B-F-F-0006', 'sanqian', '水果 / 果醬', '迷迭香草', null, null, '正式物料', null, null, null),
  ('B-F-F-0007', 'sanqian', '水果 / 果醬', '伏特加', null, null, '待確認', null, null, null),
  ('B-F-F-0008', 'sanqian', '水果 / 果醬', '冬瓜茶', null, null, '待確認', null, null, null),
  ('B-F-F-0009', 'sanqian', '水果 / 果醬', '貝禮詩奶酒', null, null, '待確認', null, null, null),
  ('B-F-S-0001', 'sanqian', '糖 / 糖漿', '古法黑糖', null, null, '正式物料', null, null, null),
  ('B-F-S-0002', 'sanqian', '糖 / 糖漿', '蜜香百花', null, null, '正式物料', null, null, '蜂蜜水'),
  ('B-F-M-0001', 'sanqian', '乳製品', 'A2β酪蛋白鮮乳', null, null, '正式物料', null, null, null),
  ('B-F-M-0002', 'sanqian', '乳製品', '奶蓋慕思', null, null, '正式物料', null, null, null),
  ('B-F-M-0003', 'sanqian', '乳製品', '皇家厚奶', null, null, '正式物料', null, null, '奶精'),
  ('B-I-E-0001', 'sanqian', '配料', '國王珍珠', null, null, '正式物料', null, null, null),
  ('B-I-E-0002', 'sanqian', '配料', '纖玉菓子', null, null, '正式物料', null, null, null),
  ('B-I-E-0003', 'sanqian', '配料', '茶金粉粿', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '茶葉', '22分鐘紅茶', null, null, '正式物料', null, null, '濃烏瓦紅茶'),
  (null, 'xiaopu', '茶葉', '咖啡紅茶', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '茶葉', '文山青茶', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '茶葉', '桂花烏龍', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '茶葉', '烏瓦紅茶', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '茶葉', '茉莉綠茶', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '茶葉', '馥桂烏龍', null, null, '正式物料', null, null, '濃烏龍茶'),
  (null, 'xiaopu', '水果 / 果醬', '柳橙汁', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '水果 / 果醬', '檸檬汁', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '水果 / 果醬', '百香果果露', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '水果 / 果醬', '芒果果露', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '水果 / 果醬', '芭樂果醬', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '水果 / 果醬', '草莓果醬', null, '門店自製', '研發候選', null, null, '草莓主體；待實測確認果香、果酸、甜感、熟煮香、顆粒度與茶底搭配。'),
  (null, 'xiaopu', '水果 / 果醬', '蜜桃果露', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '水果 / 果醬', '青梅醬', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '糖 / 糖漿', '蜂蜜', null, null, '正式物料', null, null, '蜂蜜水'),
  (null, 'xiaopu', '乳製品', '養樂多', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '乳製品', '鮮奶', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '配料', '仙草凍', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '配料', '大珍珠', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '配料', '小珍珠', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '配料', '黃金琥珀Q凍', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '茶葉', '仙草甘茶', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '乳製品', '奶精', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '茶葉', '復刻冬瓜茶', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '茶葉', '黃金美穀茶', null, null, '正式物料', null, null, null),
  (null, 'xiaopu', '茶葉', '黑糖薑茶', null, null, '正式物料', null, null, null)
  ) as x(code, brand_slug, category, name, main_source, flavor_source, status, sugar, kcal, flavor)
  union all
  -- 劑量表用到、但原料庫 EXCEL 還沒有的原料。芋泥、無糖慕思、有糖慕思是門店半成品 (is_prep)，
  -- 製作劑量表之後在原料庫頁填。
  select * from (values
    (null, 'sanqian', '配料',    '芋泥',     null, null, '正式物料', null::numeric, null::numeric, null,
     'g', 50::numeric, '冷凍芋頭煮製無須退冰，直接煮；可用攪拌機或調理棒直接將芋泥打散。', '冷凍芋頭需冷凍保存。', true),
    (null, 'sanqian', '乳製品',  '無糖慕思', null, null, '正式物料', null, null, null, 'g', null, null, null, true),
    (null, 'sanqian', '乳製品',  '有糖慕思', null, null, '正式物料', null, null, null, 'g', null, null, null, true),
    (null, null,      '冰 / 水', '冰塊',     null, null, '正式物料', null, null, null, 'g', null, null, null, false),
    (null, null,      '冰 / 水', '熱水',     null, null, '正式物料', null, null, null, 'ml', null, null, null, false)
  ) as y(code, brand_slug, category, name, main_source, flavor_source, status, sugar, kcal, flavor, unit, amount, process, storage_note, is_prep)
) as v
left join public.brands b on b.slug = v.brand_slug
left join public.ingredient_categories c on c.name = v.category
on conflict (coalesce(brand_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name)) do update set
  code             = coalesce(excluded.code, ingredients.code),
  category_id      = coalesce(excluded.category_id, ingredients.category_id),
  status           = excluded.status,
  main_source      = coalesce(excluded.main_source, ingredients.main_source),
  flavor_source    = coalesce(excluded.flavor_source, ingredients.flavor_source),
  sugar_g_per_100g = coalesce(excluded.sugar_g_per_100g, ingredients.sugar_g_per_100g),
  kcal_per_100g    = coalesce(excluded.kcal_per_100g, ingredients.kcal_per_100g),
  flavor           = coalesce(excluded.flavor, ingredients.flavor),
  default_unit     = coalesce(ingredients.default_unit, excluded.default_unit),
  default_amount   = coalesce(ingredients.default_amount, excluded.default_amount),
  process          = coalesce(ingredients.process, excluded.process),
  storage_note     = coalesce(ingredients.storage_note, excluded.storage_note),
  is_prep          = ingredients.is_prep or excluded.is_prep,
  is_active        = true;

-- 2. 芋頭粉粿系列 (北美三千) ------------------------------------------------------
-- 找原料：先找吃茶三千自己的，沒有再找兩品牌共用的
create or replace function pg_temp.ing(p_name text)
returns uuid language sql stable as $$
  select i.id from public.ingredients i
  left join public.brands b on b.id = i.brand_id
  where lower(i.name) = lower(p_name) and (b.slug = 'sanqian' or i.brand_id is null)
  order by i.brand_id nulls last
  limit 1
$$;

-- 寫一張劑量表 (覆寫現行版)。items: [{name, amount, unit, step, is_main, note}]
create or replace function pg_temp.put_recipe(p_code text, p_temp public.serve_temp, p_header jsonb, p_items jsonb)
returns void language plpgsql as $$
declare
  v_drink uuid;
  v_recipe uuid;
  v_missing text;
begin
  select id into v_drink from public.drinks where code = p_code;
  if v_drink is null then raise exception '找不到品項 %', p_code; end if;

  select string_agg(it ->> 'name', '、') into v_missing
  from jsonb_array_elements(p_items) it where pg_temp.ing(it ->> 'name') is null;
  if v_missing is not null then raise exception '原料庫找不到：%', v_missing; end if;

  select id into v_recipe from public.recipes
  where drink_id = v_drink and cup_size = 'STD' and temp = p_temp and is_current;
  if v_recipe is null then
    insert into public.recipes (drink_id, cup_size, temp, version, is_current)
    select v_drink, 'STD', p_temp, coalesce(max(version), 0) + 1, true
    from public.recipes where drink_id = v_drink and cup_size = 'STD' and temp = p_temp
    returning id into v_recipe;
  end if;

  update public.recipes set
    tea_ingredient_id = pg_temp.ing(p_header ->> 'tea'),
    tea_grams         = (p_header ->> 'tea_grams')::numeric,
    brew_notes        = p_header ->> 'brew_notes',
    notes             = p_header ->> 'notes',
    sugar_ingredient_id = pg_temp.ing(p_header ->> 'sugar'),
    sugar_unit        = 'g'
  where id = v_recipe;

  -- 甜度：{"完美": 8, "輕盈": 6}
  delete from public.recipe_sweetness where recipe_id = v_recipe;
  insert into public.recipe_sweetness (recipe_id, level_id, amount)
  select v_recipe, l.id, sw.value::numeric
  from jsonb_each_text(coalesce(p_header -> 'sweetness', '{}'::jsonb)) sw
  join public.sweetness_levels l on l.name = sw.key
  join public.brands b on b.id = l.brand_id and b.slug = 'sanqian';
  if (select count(*) from public.recipe_sweetness where recipe_id = v_recipe)
     <> (select count(*) from jsonb_object_keys(coalesce(p_header -> 'sweetness', '{}'::jsonb))) then
    raise exception '% 有甜度名稱對不到', p_code;
  end if;

  delete from public.recipe_items where recipe_id = v_recipe;
  insert into public.recipe_items (recipe_id, ingredient_id, amount, unit, step, is_main, note, sort_order)
  select v_recipe, pg_temp.ing(it ->> 'name'), (it ->> 'amount')::numeric, it ->> 'unit',
         it ->> 'step', coalesce((it ->> 'is_main')::boolean, false), it ->> 'note', (ord - 1)::int
  from jsonb_array_elements(p_items) with ordinality as t(it, ord);
end;
$$;

do $$
declare v_series uuid;
begin
  select s.id into v_series
  from public.series s
  join public.sections sec on sec.id = s.section_id and sec.slug = 'na'
  join public.brands b on b.id = sec.brand_id and b.slug = 'sanqian'
  where s.name = '芋頭粉粿'
  order by s.created_at
  limit 1;
  if v_series is null then raise exception '找不到「北美三千 / 芋頭粉粿」系列'; end if;

  -- 系列共通注意事項 (劑量表備註第 1 點)
  update public.series set common_notes = concat_ws(E'\n\n', nullif(common_notes, ''),
    '甜度 / 溫度設定：' || E'\n' ||
    '・芋泥+粉粿+鮮奶（無茶）：甜度只有「完美」；溫度只有正常冰、熱。' || E'\n' ||
    '・松針+厚奶+芋泥+粉粿：甜度及溫度設定跟隨國王珍奶規則。')
  where id = v_series and coalesce(common_notes, '') not like '%甜度 / 溫度設定%';

  insert into public.drinks (series_id, code, name, status, sort_order, created_by, updated_by) values
    (v_series, 'RD-261130-B-0003', '芋泥+粉粿+鮮奶（無茶）', 'developing', 1, null, null),
    (v_series, 'RD-261130-B-0004', '松針+厚奶+芋泥+粉粿',   'developing', 2, null, null),
    (v_series, 'RD-261130-B-0005', '松針+鮮奶+芋泥+粉粿',   'developing', 3, null, null)
  on conflict (code) where code is not null do update set
    series_id = excluded.series_id, name = excluded.name;
end;
$$;

-- RD-261130-B-0003 芋泥+粉粿+鮮奶（無茶）
select pg_temp.put_recipe('RD-261130-B-0003', 'ice',
  jsonb_build_object('sugar', '果糖', 'sweetness', '{"完美": 0}'::jsonb, 'notes',
    '1. 冷杯（製作於杯內）→ 芋泥抹杯壁上 → 粉粿 → 無糖慕思 → 冰塊 → 鮮奶'),
  '[{"name":"芋泥","amount":50,"unit":"g","step":"抹杯壁","is_main":true},
    {"name":"茶金粉粿","amount":75,"unit":"g","is_main":true},
    {"name":"無糖慕思","amount":15,"unit":"g"},
    {"name":"冰塊","amount":160,"unit":"g"},
    {"name":"A2β酪蛋白鮮乳","amount":160,"unit":"ml","is_main":true}]');

select pg_temp.put_recipe('RD-261130-B-0003', 'hot',
  jsonb_build_object('sugar', '果糖', 'sweetness', '{"完美": 2}'::jsonb, 'notes',
    '1. 熱杯（製作於杯內）→ 芋泥、粉粿 → 糖 → 無糖慕思' || E'\n' ||
    '2. 鮮奶蒸氣加熱到 70 度（無須奶泡）→ 裝杯' || E'\n' ||
    '3. 補熱水到 9 分滿（約 100cc）'),
  '[{"name":"芋泥","amount":50,"unit":"g","is_main":true},
    {"name":"茶金粉粿","amount":75,"unit":"g","is_main":true},
    {"name":"無糖慕思","amount":15,"unit":"g"},
    {"name":"A2β酪蛋白鮮乳","amount":180,"unit":"ml","step":"蒸氣加熱到 70 度（無須奶泡）","is_main":true},
    {"name":"熱水","amount":100,"unit":"ml","step":"補到 9 分滿","note":"約 100cc"}]');

-- RD-261130-B-0004 松針+厚奶+芋泥+粉粿
select pg_temp.put_recipe('RD-261130-B-0004', 'ice',
  jsonb_build_object('tea', '松針綠茶', 'tea_grams', 12,
    'brew_notes', '萃茶機按法：松針+厚奶+(正/少/去冰)+加料' || E'\n' || '茶冰量參考：厚奶加料',
    'sugar', '果糖', 'sweetness', '{"完美": 8, "輕盈": 6}'::jsonb,
    'notes',
    '1. 秤茶葉 → 按萃茶鍵。' || E'\n' ||
    '2. 將芋泥和粉粿秤入冷杯內。' || E'\n' ||
    '3. 拿雪克杯 → 下奶精 → 下茶 → 上蓋 → 上攪一次 → 秤糖 → 秤有糖慕思 → 秤冰塊 → 上蓋 → 再上攪一次 → 裝杯。'),
  '[{"name":"芋泥","amount":50,"unit":"g","step":"秤入冷杯","is_main":true},
    {"name":"茶金粉粿","amount":75,"unit":"g","step":"秤入冷杯","is_main":true},
    {"name":"皇家厚奶","amount":30,"unit":"g","step":"雪克杯","note":"奶精"},
    {"name":"有糖慕思","amount":18,"unit":"g"}]');

select pg_temp.put_recipe('RD-261130-B-0004', 'hot',
  jsonb_build_object('tea', '松針綠茶', 'tea_grams', 12,
    'brew_notes', '萃茶機按法：松針+厚奶+熱+加料',
    'sugar', '果糖', 'sweetness', '{"完美": 8, "輕盈": 6}'::jsonb,
    'notes',
    '1. 秤茶葉 → 按萃茶鍵。' || E'\n' ||
    '2. 將芋泥和粉粿秤入熱杯備用。' || E'\n' ||
    '3. 500 量杯 → 糖 → 有糖慕思 → 奶精 → 茶 → 攪勻，裝杯。'),
  '[{"name":"芋泥","amount":50,"unit":"g","step":"秤入熱杯","is_main":true},
    {"name":"茶金粉粿","amount":75,"unit":"g","step":"秤入熱杯","is_main":true},
    {"name":"有糖慕思","amount":18,"unit":"g"},
    {"name":"皇家厚奶","amount":40,"unit":"g","note":"奶精"}]');

-- RD-261130-B-0005 松針+鮮奶+芋泥+粉粿
select pg_temp.put_recipe('RD-261130-B-0005', 'ice',
  jsonb_build_object('tea', '松針綠茶', 'tea_grams', 12,
    'brew_notes', '萃茶機按法：松針+鮮奶+(正/少/去冰)+加料' || E'\n' || '茶冰量參考：鮮奶加料',
    'sugar', '果糖', 'sweetness', '{"完美": 8, "輕盈": 6}'::jsonb,
    'notes', '作法同純茶+香純鮮奶+加料作法'),
  '[{"name":"芋泥","amount":50,"unit":"g","is_main":true},
    {"name":"茶金粉粿","amount":75,"unit":"g","is_main":true},
    {"name":"A2β酪蛋白鮮乳","amount":125,"unit":"ml","is_main":true}]');

select pg_temp.put_recipe('RD-261130-B-0005', 'hot',
  jsonb_build_object('tea', '松針綠茶', 'tea_grams', 12,
    'brew_notes', '萃茶機按法：松針+鮮奶+熱+加料',
    'sugar', '果糖', 'sweetness', '{"完美": 12, "輕盈": 10}'::jsonb,
    'notes', '作法同純茶+香純鮮奶+加料作法'),
  '[{"name":"芋泥","amount":50,"unit":"g","is_main":true},
    {"name":"茶金粉粿","amount":75,"unit":"g","is_main":true},
    {"name":"A2β酪蛋白鮮乳","amount":125,"unit":"ml","is_main":true}]');

-- 檢查結果
select '原料' as 項目, count(*) as 筆數 from public.ingredients where is_active
union all
select '芋頭粉粿品項', count(*) from public.drinks where code like 'RD-261130-B-000%'
union all
select '半成品', count(*) from public.ingredients where is_prep
union all
select '芋頭粉粿劑量表', count(*) from public.recipes r join public.drinks d on d.id = r.drink_id
  where d.code like 'RD-261130-B-000%' and r.is_current;
