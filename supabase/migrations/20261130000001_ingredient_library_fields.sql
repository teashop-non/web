-- =============================================================================
-- 原料庫加欄位，對齊「原料庫 2026 EXCEL」(1126v1):
--   編號分類 → code、品牌 → brand_id (空 = 兩品牌共用)、原料狀態 → status、
--   主原料來源 / 風味原料來源、含糖量 / 熱量 (每 100g)
-- 同名原料可以分屬兩個品牌 (例如兩邊都有「芒果果露」)，所以名稱唯一改成「品牌內唯一」。
-- 可重複執行。
-- =============================================================================

alter table public.ingredients
  add column if not exists code             text,
  add column if not exists brand_id         uuid references public.brands (id) on delete restrict,
  add column if not exists status           text not null default '正式物料',
  add column if not exists main_source      text,
  add column if not exists flavor_source    text,
  add column if not exists sugar_g_per_100g numeric(6, 2),
  add column if not exists kcal_per_100g    numeric(7, 2);

alter table public.ingredients drop constraint if exists ingredients_status_check;
alter table public.ingredients add constraint ingredients_status_check
  check (status in ('正式物料', '研發候選', '待確認'));
alter table public.ingredients drop constraint if exists ingredients_nutrition_check;
alter table public.ingredients add constraint ingredients_nutrition_check
  check ((sugar_g_per_100g is null or sugar_g_per_100g >= 0) and (kcal_per_100g is null or kcal_per_100g >= 0));

create unique index if not exists ingredients_code_uniq on public.ingredients (code) where code is not null;
create index if not exists ingredients_brand_idx on public.ingredients (brand_id);

drop index if exists public.ingredients_name_uniq;
create unique index ingredients_name_uniq on public.ingredients (
  coalesce(brand_id, '00000000-0000-0000-0000-000000000000'::uuid),
  lower(name)
);
