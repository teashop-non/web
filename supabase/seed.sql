-- =============================================================================
-- 初始資料: 品牌、分區、市場、單位、原料分類、系列 (依 2027 OKR 需求)
-- 可重複執行 (on conflict do nothing)
-- =============================================================================

insert into public.brands (slug, name, name_en, cup_sizes, theme, sort_order) values
  ('sanqian', '吃茶三千', 'Chicha San Chen', '{STD}',
     '{"accent": "#4f5d2f", "accentSoft": "#eef0e4", "radius": 4}', 1),
  ('xiaopu',  '喫茶小舖', 'Chi Cha Xiao Pu', '{M,L}',
     '{"accent": "#8a5a3b", "accentSoft": "#f5ece4", "radius": 22}', 2)
on conflict (slug) do nothing;

-- 分區 -------------------------------------------------------------------------
insert into public.sections (brand_id, slug, name, name_en, is_shared, sort_order)
select b.id, v.slug, v.name, v.name_en, v.is_shared, v.sort_order
from public.brands b
join (values
  ('sanqian', 'shared', '三千共用', 'Shared',        true,  1),
  ('sanqian', 'na',     '北美三千', 'North America', false, 2),
  ('sanqian', 'apac',   '亞太三千', 'Asia Pacific',  false, 3),
  ('sanqian', 'tw',     '台灣三千', 'Taiwan',        false, 4),
  ('xiaopu',  'main',   '喫茶小舖', 'Xiao Pu',       true,  1)
) as v(brand_slug, slug, name, name_en, is_shared, sort_order) on v.brand_slug = b.slug
on conflict (brand_id, slug) do nothing;

-- 市場 (上市地) ------------------------------------------------------------------
insert into public.markets (brand_id, code, name, name_en, sort_order)
select b.id, v.code, v.name, v.name_en, v.sort_order
from public.brands b
join (values
  ('sanqian', 'TW',        '台灣',   'Taiwan',        1),
  ('sanqian', 'NA',        '北美',   'North America', 2),
  ('sanqian', 'APAC',      '亞太',   'Asia Pacific',  3),
  ('xiaopu',  'TW-DIRECT',    '台灣直營', 'Taiwan company-owned', 1),
  ('xiaopu',  'TW-FRANCHISE', '台灣加盟', 'Taiwan franchise',     2)
) as v(brand_slug, code, name, name_en, sort_order) on v.brand_slug = b.slug
on conflict (brand_id, code) do nothing;

-- 上市區域樹 (區塊 > 上市區域 > 細區域)，同 20261201000001_market_regions.sql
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

-- 單位 (劑量表下拉選單) ----------------------------------------------------------
insert into public.units (code, label, sort_order) values
  ('g',     'g 克',     1),
  ('ml',    'ml 毫升',  2),
  ('pcs',   '顆',       3),
  ('slice', '片',       4),
  ('scoop', '匙',       5),
  ('pump',  '壓',       6),
  ('cup',   '杯',       7),
  ('portion','份',      8),
  ('pct',   '%',        9)
on conflict (code) do nothing;

-- 原料分類 ----------------------------------------------------------------------
insert into public.ingredient_categories (name, sort_order) values
  ('茶葉', 1), ('茶湯', 2), ('乳製品', 3), ('糖 / 糖漿', 4),
  ('水果 / 果醬', 5), ('配料', 6), ('粉類', 7), ('冰 / 水', 8), ('其他', 9)
on conflict (name) do nothing;

-- 系列 (2027 OKR) ---------------------------------------------------------------
-- 抹茶在三個市場各一個系列，用 theme_tag = '抹茶' 串起來並排比較
insert into public.series (section_id, name, theme_tag, okr_year, status, sort_order, created_by, updated_by)
select sec.id, v.name, v.theme_tag, v.okr_year, 'developing', v.sort_order, null, null
from public.sections sec
join public.brands b on b.id = sec.brand_id
join (values
  ('sanqian', 'shared', '慕思優化',   null::text, 2027, 1),
  ('sanqian', 'shared', '無咖啡因',   null,       2027, 2),
  ('sanqian', 'shared', '鳳梨湯',     null,       2027, 3),
  ('sanqian', 'shared', '水蜜桃',     null,       2027, 4),
  ('sanqian', 'shared', '荔枝',       null,       2027, 5),
  ('sanqian', 'shared', '芝麻',       null,       2027, 6),
  ('sanqian', 'shared', '葡萄',       null,       2027, 7),
  ('sanqian', 'shared', '青梅',       null,       2026, 8),
  ('sanqian', 'shared', '茶金碎粿',   null,       2026, 9),
  ('sanqian', 'shared', '凝蜜韻紅茶', null,       2026, 10),
  ('sanqian', 'na',     '抹茶',       '抹茶',     2027, 1),
  ('sanqian', 'na',     '芋頭粉粿',   null,       2027, 2),
  ('sanqian', 'apac',   '芋頭麻糬',   null,       2027, 1),
  ('sanqian', 'apac',   '抹茶',       '抹茶',     2027, 2),
  ('sanqian', 'apac',   '楊桃',       null,       2027, 3),
  ('sanqian', 'apac',   '芭樂',       null,       2027, 4),
  ('sanqian', 'tw',     '抹茶',       '抹茶',     2027, 1),
  ('sanqian', 'tw',     '義式冰淇淋', null,       2027, 2),
  ('sanqian', 'tw',     '甜點飲',     null,       2027, 3)
) as v(brand_slug, section_slug, name, theme_tag, okr_year, sort_order)
  on v.brand_slug = b.slug and v.section_slug = sec.slug
where not exists (
  select 1 from public.series s where s.section_id = sec.id and s.name = v.name
);

-- 喫茶小舖: 系列不分通路，直營 / 加盟的差別在上市紀錄 (markets) 的日期
insert into public.series (section_id, name, okr_year, status, sort_order, created_by, updated_by)
select sec.id, v.name, 2027, 'developing', v.sort_order, null, null
from public.sections sec
join public.brands b on b.id = sec.brand_id and b.slug = 'xiaopu'
join (values
  ('青茶4號', 1), ('黃金美穀', 2), ('柳丁系列', 3), ('蘋果青', 4), ('桂花凍', 5),
  ('荔枝桂花烏龍', 6), ('酒香桂花', 7), ('草莓', 8)
) as v(name, sort_order) on true
where sec.slug = 'main'
  and not exists (select 1 from public.series s where s.section_id = sec.id and s.name = v.name);

-- 甜度選項 (劑量表每個甜度各記一個糖量) -------------------------------------------
insert into public.sweetness_levels (brand_id, name, sort_order)
select b.id, v.name, v.sort_order
from public.brands b
join (values
  ('sanqian', '完美', 1), ('sanqian', '輕盈', 2),
  ('xiaopu', '全糖', 1), ('xiaopu', '7分', 2), ('xiaopu', '5分', 3), ('xiaopu', '3分', 4), ('xiaopu', '1分', 5)
) as v(slug, name, sort_order) on v.slug = b.slug
on conflict (brand_id, name) do nothing;
