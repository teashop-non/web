-- =============================================================================
-- 奶精合併 (2026-12-17)
--   三千的「皇家厚奶」(B-F-M-0003) 和小舖的「奶精」(A-F-M-0003) 是同一個原料 (Non 確認)。
--   1. B-F-M-0003 改名「奶精」，改成兩品牌共用 (品牌空白)。
--   2. 小舖 A-F-M-0003 有填、B-F-M-0003 沒填的欄位，補到 B-F-M-0003。
--   3. 所有劑量表、半成品配方原本用 A-F-M-0003 的，改指到 B-F-M-0003。
--   4. 刪除 A-F-M-0003。
-- 可重複執行：已經合併過就不會改任何資料。
-- =============================================================================

do $$
declare
  v_keep uuid;
  v_drop uuid;
  n int;
begin
  select id into v_keep from public.ingredients where code = 'B-F-M-0003';
  if v_keep is null then
    raise exception '找不到原料 B-F-M-0003 (皇家厚奶)，沒有改任何資料。';
  end if;
  select id into v_drop from public.ingredients where code = 'A-F-M-0003';

  if v_drop is not null then
    update public.ingredients k set
      category_id      = coalesce(k.category_id, d.category_id),
      name_en          = coalesce(k.name_en, d.name_en),
      default_unit     = coalesce(k.default_unit, d.default_unit),
      default_amount   = coalesce(k.default_amount, d.default_amount),
      supplier         = coalesce(k.supplier, d.supplier),
      origin           = coalesce(k.origin, d.origin),
      process          = coalesce(k.process, d.process),
      mouthfeel        = coalesce(k.mouthfeel, d.mouthfeel),
      visual           = coalesce(k.visual, d.visual),
      storage_note     = coalesce(k.storage_note, d.storage_note),
      image_path       = coalesce(k.image_path, d.image_path),
      main_source      = coalesce(k.main_source, d.main_source),
      flavor_source    = coalesce(k.flavor_source, d.flavor_source),
      sugar_g_per_100g = coalesce(k.sugar_g_per_100g, d.sugar_g_per_100g),
      kcal_per_100g    = coalesce(k.kcal_per_100g, d.kcal_per_100g)
    from public.ingredients d
    where k.id = v_keep and d.id = v_drop;

    update public.recipe_items      set ingredient_id = v_keep       where ingredient_id = v_drop;
    get diagnostics n = row_count;
    raise notice '劑量表明細改指到 B-F-M-0003：% 筆', n;
    update public.recipes           set sugar_ingredient_id = v_keep where sugar_ingredient_id = v_drop;
    update public.recipes           set tea_ingredient_id = v_keep   where tea_ingredient_id = v_drop;
    update public.prep_recipe_items set ingredient_id = v_keep       where ingredient_id = v_drop;
    update public.prep_recipes      set ingredient_id = v_keep       where ingredient_id = v_drop;

    delete from public.ingredients where id = v_drop;
    raise notice '已刪除小舖原料 A-F-M-0003 (奶精)';
  end if;

  update public.ingredients set
    name     = '奶精',
    brand_id = null,
    flavor   = case when flavor = '奶精' then null else flavor end
  where id = v_keep;
  raise notice 'B-F-M-0003 現在是「奶精」，兩品牌共用';
end $$;
