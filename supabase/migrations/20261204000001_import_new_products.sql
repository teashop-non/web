-- =============================================================================
-- 網站上傳新品 Excel 直接匯入 (2026-12-04，Non 要求不用裝 Python、不用貼 SQL)
--   public.import_new_products(p_brand, p_data, p_dry_run)
--   p_data 是網站讀完 Excel 後整理好的 JSON：
--     { new_ings: [{name, category, unit, is_prep, shared, code, status, storage}],
--       drinks:   [{code, name, name_en, section, series, okr_year, status, status_given,
--                   flavor, mouthfeel, visual, prep_notes, pitch, pitch_en,
--                   recipes:  [{cup, temp, market, header: {...}, items: [...]}],
--                   launches: [{market, kind, launch_date, end_date, campaign, price, currency, stores_note, note}]}] }
--   p_dry_run = true：只檢查 (原料、甜度、分區、區域、杯型) 並回傳會新增 / 更新什麼，不寫入
--   回傳 {"errors": [...], "log": [{"action", "detail"}]}；正式匯入時有錯就整個不寫入 (raise)
-- 規則同 /mnt/project-files/新品匯入/程式/excel_to_sql.py：
--   品項用研發編號對，沒編號用「系列 + 品名」；Excel 空白的品項欄位不蓋掉網站上的內容
--   劑量表覆寫同杯型 / 冰熱 / 區域的現行版；上市紀錄以 品項 + 區域 + 類型 更新或新增，區域加到系列上市區域
-- 可重複執行。
-- =============================================================================

-- 找原料：先找這個品牌的，沒有再找兩品牌共用的
create or replace function public.import_find_ingredient(p_name text, p_brand_id uuid)
returns uuid
language sql
stable
security invoker
set search_path = ''
as $$
  select i.id from public.ingredients i
  where lower(i.name) = lower(btrim(p_name)) and (i.brand_id = p_brand_id or i.brand_id is null)
  order by i.brand_id nulls last
  limit 1
$$;
revoke execute on function public.import_find_ingredient(text, uuid) from public, anon;
grant execute on function public.import_find_ingredient(text, uuid) to authenticated;

create or replace function public.import_new_products(p_brand text, p_data jsonb, p_dry_run boolean default true)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_brand   uuid;
  v_cups    public.cup_size[];
  v_errors  text[] := '{}';
  v_log     jsonb := '[]'::jsonb;
  v_missing text;
  d jsonb; r jsonb; l jsonb; n jsonb;
  v_section uuid; v_series uuid; v_drink uuid; v_recipe uuid; v_market uuid; v_launch uuid;
  v_cup public.cup_size; v_temp public.serve_temp; v_kind public.launch_kind;
begin
  if not public.is_editor() then
    raise exception 'permission denied' using errcode = '42501';
  end if;

  select id, cup_sizes into v_brand, v_cups from public.brands where slug = p_brand;
  if v_brand is null then
    raise exception '找不到品牌 %', p_brand using errcode = '22023';
  end if;

  -- ---------------------------------------------------------------- 1. 檢查
  -- 原料 (劑量表、茶葉、糖) 要在原料庫或這次的新原料裡
  select string_agg(distinct x.name, '、') into v_missing
  from (
    select it ->> 'name' as name
    from jsonb_array_elements(coalesce(p_data -> 'drinks', '[]')) dd,
         jsonb_array_elements(coalesce(dd -> 'recipes', '[]')) rr,
         jsonb_array_elements(coalesce(rr -> 'items', '[]')) it
    union all
    select rr -> 'header' ->> k
    from jsonb_array_elements(coalesce(p_data -> 'drinks', '[]')) dd,
         jsonb_array_elements(coalesce(dd -> 'recipes', '[]')) rr,
         unnest(array['tea', 'sugar']) k
  ) x
  where x.name is not null
    and public.import_find_ingredient(x.name, v_brand) is null
    and not exists (select 1 from jsonb_array_elements(coalesce(p_data -> 'new_ings', '[]')) ni
                    where lower(btrim(ni ->> 'name')) = lower(btrim(x.name)));
  if v_missing is not null then
    v_errors := v_errors || ('原料庫找不到這些原料：' || v_missing || '。請在 Excel「新原料」分頁加上，或在「原料對照」對應到原料庫的名稱。');
  end if;

  -- 新原料的分類
  select string_agg(distinct ni ->> 'category', '、') into v_missing
  from jsonb_array_elements(coalesce(p_data -> 'new_ings', '[]')) ni
  where not exists (select 1 from public.ingredient_categories c where c.name = ni ->> 'category');
  if v_missing is not null then
    v_errors := v_errors || ('網站上沒有這些原料分類：' || v_missing);
  end if;

  -- 甜度
  select string_agg(distinct sw.key, '、') into v_missing
  from jsonb_array_elements(coalesce(p_data -> 'drinks', '[]')) dd,
       jsonb_array_elements(coalesce(dd -> 'recipes', '[]')) rr,
       jsonb_each(coalesce(rr -> 'header' -> 'sweetness', '{}')) sw
  where not exists (select 1 from public.sweetness_levels lv where lv.brand_id = v_brand and lv.name = sw.key);
  if v_missing is not null then
    v_errors := v_errors || ('網站上沒有這些甜度：' || v_missing);
  end if;

  -- 分區
  select string_agg(distinct dd ->> 'section', '、') into v_missing
  from jsonb_array_elements(coalesce(p_data -> 'drinks', '[]')) dd
  where not exists (select 1 from public.sections s where s.brand_id = v_brand and s.slug = dd ->> 'section');
  if v_missing is not null then
    v_errors := v_errors || ('網站上沒有這些分區：' || v_missing);
  end if;

  -- 上市區域 (劑量表區域調整、上市紀錄)
  select string_agg(distinct x.code, '、') into v_missing
  from (
    select rr ->> 'market' as code
    from jsonb_array_elements(coalesce(p_data -> 'drinks', '[]')) dd, jsonb_array_elements(coalesce(dd -> 'recipes', '[]')) rr
    union all
    select ll ->> 'market'
    from jsonb_array_elements(coalesce(p_data -> 'drinks', '[]')) dd, jsonb_array_elements(coalesce(dd -> 'launches', '[]')) ll
  ) x
  where x.code is not null
    and not exists (select 1 from public.markets m where m.brand_id = v_brand and m.code = x.code);
  if v_missing is not null then
    v_errors := v_errors || ('網站上沒有這些上市區域代碼：' || v_missing);
  end if;

  -- 杯型
  select string_agg(distinct rr ->> 'cup', '、') into v_missing
  from jsonb_array_elements(coalesce(p_data -> 'drinks', '[]')) dd, jsonb_array_elements(coalesce(dd -> 'recipes', '[]')) rr
  where not ((rr ->> 'cup')::public.cup_size = any (v_cups));
  if v_missing is not null then
    v_errors := v_errors || ('這個品牌沒有這些杯型：' || v_missing);
  end if;

  if array_length(v_errors, 1) > 0 then
    if p_dry_run then
      return jsonb_build_object('errors', to_jsonb(v_errors), 'log', '[]'::jsonb);
    end if;
    raise exception '%', array_to_string(v_errors, E'\n') using errcode = '22023';
  end if;

  -- ---------------------------------------------------------------- 試算：會新增 / 更新什麼
  if p_dry_run then
    for n in select * from jsonb_array_elements(coalesce(p_data -> 'new_ings', '[]')) loop
      if public.import_find_ingredient(n ->> 'name', case when (n ->> 'shared')::boolean then null else v_brand end) is null then
        v_log := v_log || jsonb_build_object('action', '新增原料', 'detail', n ->> 'name');
      end if;
    end loop;
    for d in select * from jsonb_array_elements(coalesce(p_data -> 'drinks', '[]')) loop
      v_drink := null;
      if d ->> 'code' is not null then
        select id into v_drink from public.drinks where code = d ->> 'code';
      end if;
      if v_drink is null then
        select dr.id into v_drink from public.drinks dr
        join public.series s on s.id = dr.series_id
        join public.sections sec on sec.id = s.section_id
        where sec.brand_id = v_brand and sec.slug = d ->> 'section' and s.name = d ->> 'series'
          and dr.name = d ->> 'name' and dr.code is null
        limit 1;
      end if;
      v_log := v_log || jsonb_build_object(
        'action', case when v_drink is null then '新增品項' else '更新品項' end,
        'detail', btrim(coalesce(d ->> 'code', '') || ' ' || (d ->> 'name')));
      if not exists (select 1 from public.series s join public.sections sec on sec.id = s.section_id
                     where sec.brand_id = v_brand and sec.slug = d ->> 'section' and s.name = d ->> 'series') then
        v_log := v_log || jsonb_build_object('action', '新增系列', 'detail', d ->> 'series');
      end if;
    end loop;
    return jsonb_build_object('errors', '[]'::jsonb, 'log', v_log);
  end if;

  -- ---------------------------------------------------------------- 2. 新原料 (原料庫已有同名的就跳過)
  for n in select * from jsonb_array_elements(coalesce(p_data -> 'new_ings', '[]')) loop
    if public.import_find_ingredient(n ->> 'name', case when (n ->> 'shared')::boolean then null else v_brand end) is null then
      insert into public.ingredients (brand_id, category_id, name, default_unit, is_prep, code, status, storage_note)
      select case when (n ->> 'shared')::boolean then null else v_brand end, c.id, btrim(n ->> 'name'),
             n ->> 'unit', coalesce((n ->> 'is_prep')::boolean, false), n ->> 'code',
             coalesce(n ->> 'status', '研發候選'), n ->> 'storage'
      from public.ingredient_categories c where c.name = n ->> 'category';
      v_log := v_log || jsonb_build_object('action', '新增原料', 'detail', n ->> 'name');
    end if;
  end loop;

  -- ---------------------------------------------------------------- 3. 品項、劑量表、上市紀錄
  for d in select * from jsonb_array_elements(coalesce(p_data -> 'drinks', '[]')) loop
    -- 系列：沒有就新增
    select id into v_section from public.sections where brand_id = v_brand and slug = d ->> 'section';
    select id into v_series from public.series
    where section_id = v_section and name = d ->> 'series' order by created_at limit 1;
    if v_series is null then
      insert into public.series (section_id, name, okr_year, status, sort_order)
      select v_section, d ->> 'series', (d ->> 'okr_year')::int, 'developing', coalesce(max(sort_order), 0) + 1
      from public.series where section_id = v_section
      returning id into v_series;
      v_log := v_log || jsonb_build_object('action', '新增系列', 'detail', d ->> 'series');
    end if;

    -- 品項
    v_drink := null;
    if d ->> 'code' is not null then
      select id into v_drink from public.drinks where code = d ->> 'code';
    end if;
    if v_drink is null then
      select id into v_drink from public.drinks
      where series_id = v_series and name = d ->> 'name' and code is null
      order by created_at limit 1;
    end if;
    if v_drink is null then
      insert into public.drinks (series_id, code, name, name_en, flavor, mouthfeel, visual, prep_notes, pitch, pitch_en,
                                 status, sort_order)
      select v_series, d ->> 'code', d ->> 'name', d ->> 'name_en', d ->> 'flavor', d ->> 'mouthfeel', d ->> 'visual',
             d ->> 'prep_notes', d ->> 'pitch', d ->> 'pitch_en',
             coalesce(d ->> 'status', 'developing')::public.product_status, coalesce(max(sort_order), 0) + 1
      from public.drinks where series_id = v_series
      returning id into v_drink;
      v_log := v_log || jsonb_build_object('action', '新增品項', 'detail', btrim(coalesce(d ->> 'code', '') || ' ' || (d ->> 'name')));
    else
      update public.drinks set
        series_id  = v_series,
        code       = coalesce(d ->> 'code', code),
        name       = d ->> 'name',
        name_en    = coalesce(d ->> 'name_en', name_en),
        flavor     = coalesce(d ->> 'flavor', flavor),
        mouthfeel  = coalesce(d ->> 'mouthfeel', mouthfeel),
        visual     = coalesce(d ->> 'visual', visual),
        prep_notes = coalesce(d ->> 'prep_notes', prep_notes),
        pitch      = coalesce(d ->> 'pitch', pitch),
        pitch_en   = coalesce(d ->> 'pitch_en', pitch_en),
        status     = case when coalesce((d ->> 'status_given')::boolean, false)
                          then (d ->> 'status')::public.product_status else status end
      where id = v_drink;
      v_log := v_log || jsonb_build_object('action', '更新品項', 'detail', btrim(coalesce(d ->> 'code', '') || ' ' || (d ->> 'name')));
    end if;

    -- 劑量表：覆寫同杯型 / 冰熱 / 區域的現行版
    for r in select * from jsonb_array_elements(coalesce(d -> 'recipes', '[]')) loop
      v_cup := (r ->> 'cup')::public.cup_size;
      v_temp := (r ->> 'temp')::public.serve_temp;
      v_market := null;
      if r ->> 'market' is not null then
        select id into v_market from public.markets where brand_id = v_brand and code = r ->> 'market';
      end if;

      v_recipe := null;
      select id into v_recipe from public.recipes
      where drink_id = v_drink and cup_size = v_cup and temp = v_temp
        and market_id is not distinct from v_market and is_current;
      if v_recipe is null then
        insert into public.recipes (drink_id, cup_size, temp, market_id, version, is_current)
        select v_drink, v_cup, v_temp, v_market, coalesce(max(version), 0) + 1, true
        from public.recipes
        where drink_id = v_drink and cup_size = v_cup and temp = v_temp and market_id is not distinct from v_market
        returning id into v_recipe;
      end if;

      update public.recipes set
        tea_ingredient_id   = public.import_find_ingredient(r -> 'header' ->> 'tea', v_brand),
        tea_grams           = (r -> 'header' ->> 'tea_grams')::numeric,
        brew_notes          = r -> 'header' ->> 'brew_notes',
        notes               = r -> 'header' ->> 'notes',
        topping_note        = r -> 'header' ->> 'topping_note',
        cup_volume_ml       = (r -> 'header' ->> 'cup_volume_ml')::int,
        sugar_ingredient_id = public.import_find_ingredient(r -> 'header' ->> 'sugar', v_brand),
        sugar_unit          = coalesce(r -> 'header' ->> 'sugar_unit', 'g')
      where id = v_recipe;

      delete from public.recipe_sweetness where recipe_id = v_recipe;
      insert into public.recipe_sweetness (recipe_id, level_id, amount, topping_amount, sugar_key)
      select v_recipe, lv.id, (sw.value ->> 'amount')::numeric, (sw.value ->> 'topping_amount')::numeric,
             nullif(btrim(sw.value ->> 'sugar_key'), '')
      from jsonb_each(coalesce(r -> 'header' -> 'sweetness', '{}')) sw
      join public.sweetness_levels lv on lv.brand_id = v_brand and lv.name = sw.key;

      delete from public.recipe_items where recipe_id = v_recipe;
      insert into public.recipe_items (recipe_id, ingredient_id, amount, topping_amount, unit, step, is_main, note, sort_order)
      select v_recipe, public.import_find_ingredient(it ->> 'name', v_brand), (it ->> 'amount')::numeric,
             (it ->> 'topping_amount')::numeric, it ->> 'unit', it ->> 'step',
             coalesce((it ->> 'is_main')::boolean, false), it ->> 'note', (ord - 1)::int
      from jsonb_array_elements(coalesce(r -> 'items', '[]')) with ordinality as t(it, ord);

      v_log := v_log || jsonb_build_object('action', '劑量表', 'detail',
        concat_ws(' ', d ->> 'name', case when v_cup = 'STD' then '標準杯' else v_cup::text end,
                  case v_temp when 'ice' then '冰' when 'hot' then '熱' else '不分' end, r ->> 'market'));
    end loop;

    -- 上市紀錄
    for l in select * from jsonb_array_elements(coalesce(d -> 'launches', '[]')) loop
      select id into v_market from public.markets where brand_id = v_brand and code = l ->> 'market';
      v_kind := coalesce(l ->> 'kind', 'launch')::public.launch_kind;
      v_launch := null;
      select id into v_launch from public.launches
      where drink_id = v_drink and market_id = v_market and kind = v_kind order by created_at limit 1;
      if v_launch is null then
        insert into public.launches (drink_id, market_id, kind, status, currency)
        values (v_drink, v_market, v_kind, 'planning', 'TWD')
        returning id into v_launch;
      end if;
      update public.launches set
        launch_date = coalesce((l ->> 'launch_date')::date, launch_date),
        end_date    = coalesce((l ->> 'end_date')::date, end_date),
        campaign    = coalesce(l ->> 'campaign', campaign),
        price       = coalesce((l ->> 'price')::numeric, price),
        currency    = coalesce(l ->> 'currency', currency),
        stores_note = coalesce(l ->> 'stores_note', stores_note),
        note        = coalesce(l ->> 'note', note)
      where id = v_launch;

      insert into public.series_markets (series_id, market_id) values (v_series, v_market)
      on conflict do nothing;
      v_log := v_log || jsonb_build_object('action', '上市紀錄', 'detail', concat_ws(' ', d ->> 'name', l ->> 'market'));
    end loop;
  end loop;

  return jsonb_build_object('errors', '[]'::jsonb, 'log', v_log);
end;
$$;
revoke execute on function public.import_new_products(text, jsonb, boolean) from public, anon;
grant execute on function public.import_new_products(text, jsonb, boolean) to authenticated;
