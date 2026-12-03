import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { cachedQuery } from "@/lib/queries/cache";

/** 品牌清單 (幾乎不會變，跨 request 快取) */
const fetchBrands = cachedQuery("brands", async (supabase) => {
  const { data, error } = await supabase
    .from("brands")
    .select("id, slug, name, name_en, cup_sizes, theme, sort_order")
    .order("sort_order");
  if (error) throw error;
  return data;
});
export const getBrands = cache(() => fetchBrands());

export const getBrand = cache(async (slug: string) => {
  const brands = await getBrands();
  const brand = brands.find((b) => b.slug === slug);
  if (!brand) notFound();
  return brand;
});

const fetchMarkets = cachedQuery("markets", async (supabase, brandId: string) => {
  const { data, error } = await supabase
    .from("markets")
    .select("id, code, name, name_en, level, parent_id, is_active, sort_order, note")
    .eq("brand_id", brandId)
    .order("sort_order")
    .order("name");
  if (error) throw error;
  return data;
});
export const getMarkets = cache((brandId: string) => fetchMarkets(brandId));

/** 品牌的甜度選項 (完美 / 輕盈 …)，劑量表每個甜度各記一個糖量 */
const fetchSweetnessLevels = cachedQuery("sweetness-levels", async (supabase, brandId: string) => {
  const { data, error } = await supabase
    .from("sweetness_levels")
    .select("id, name, sort_order")
    .eq("brand_id", brandId)
    .order("sort_order");
  if (error) throw error;
  return data;
});
export const getSweetnessLevels = cache((brandId: string) => fetchSweetnessLevels(brandId));

/**
 * 產品瀏覽 (accordion): 品牌 → 分區 → 系列 → 品項
 * 每個品項附上市紀錄摘要，給折疊列顯示上市日 / 市場。
 * 只取瀏覽頁會用到的欄位 (不取話術、英文名等)。
 */
const fetchCatalog = cachedQuery("catalog", async (supabase, brandId: string) => {
  const { data, error } = await supabase
    .from("sections")
    .select(
      `id, slug, name,
       series (
         id, name, theme_tag, origin_type, origin_note, common_notes, status, okr_year,
         series_markets ( market_id ),
         drinks (
           id, name, flavor, mouthfeel, image_path,
           launches (
             launch_date, end_date, status, price, cost,
             market_id,
             sales_stats ( period_days, cups )
           )
         )
       )`,
    )
    .eq("brand_id", brandId)
    .order("sort_order")
    .order("sort_order", { referencedTable: "series" })
    .order("sort_order", { referencedTable: "series.drinks" });
  if (error) throw error;
  return data;
});

export async function getBrandCatalog(slug: string) {
  const brand = await getBrand(slug);
  const [sections, markets] = await Promise.all([fetchCatalog(brand.id), getMarkets(brand.id)]);
  return { brand, sections, markets };
}

/** 同一個 theme_tag (例如「抹茶」) 在各分區 / 品牌的系列，並排比較用 */
export const getSeriesByTheme = cachedQuery("series-by-theme", async (supabase, themeTag: string) => {
  const { data, error } = await supabase
    .from("series")
    .select(
      `id, name, theme_tag, status, okr_year, origin_type, origin_note, common_notes,
       series_markets ( market_id, markets ( name ) ),
       sections!inner ( slug, name, sort_order, brands!inner ( slug, name, sort_order ) ),
       drinks ( id, name, status, flavor, mouthfeel, visual, image_path, sort_order,
                launches ( status, launch_date, end_date, price, currency, markets ( name ) ) )`,
    )
    .eq("theme_tag", themeTag)
    .order("sort_order", { referencedTable: "drinks" });
  if (error) throw error;
  return data;
});

/** 所有主題標籤 (含系列數)，比較頁的標籤列表用 */
export const getThemeTags = cachedQuery("theme-tags", async (supabase) => {
  const { data, error } = await supabase.from("series").select("theme_tag").not("theme_tag", "is", null);
  if (error) throw error;
  const counts = new Map<string, number>();
  for (const r of data) if (r.theme_tag) counts.set(r.theme_tag, (counts.get(r.theme_tag) ?? 0) + 1);
  return [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
});

/** 品項完整頁: 介紹 / 劑量表 (所有版本) / 主要原料 / 上市 + 銷量 / 素材 */
const fetchDrinkDetail = cachedQuery("drink-detail", async (supabase, drinkId: string) => {
  const [drinkRes, mainRes] = await Promise.all([
    supabase
      .from("drinks")
      .select(
        `*,
         series!inner ( *, series_markets ( market_id ), sections!inner ( id, slug, name, brands!inner ( id, slug, name, cup_sizes ) ) ),
         recipes (
           *,
           tea:ingredients!recipes_tea_ingredient_id_fkey ( id, name ),
           sugar:ingredients!recipes_sugar_ingredient_id_fkey ( id, name ),
           region:markets!recipes_market_id_fkey ( id, name ),
           recipe_sweetness ( level_id, amount, topping_amount, sugar_key ),
           recipe_items ( *, ingredients ( id, name, category_id ), units ( code, label ) )
         ),
         launches ( *, markets ( id, code, name ), sales_stats ( * ) ),
         assets ( * )`,
      )
      .eq("id", drinkId)
      .order("cup_size", { referencedTable: "recipes" })
      .order("version", { referencedTable: "recipes", ascending: false })
      .order("sort_order", { referencedTable: "recipes.recipe_items" })
      .order("launch_date", { referencedTable: "launches" })
      .order("sort_order", { referencedTable: "assets" })
      .maybeSingle(),
    supabase.from("drink_main_ingredients").select("*").eq("drink_id", drinkId),
  ]);

  if (drinkRes.error) throw drinkRes.error;
  if (mainRes.error) throw mainRes.error;
  return { drink: drinkRes.data, mainIngredients: mainRes.data };
});

export const getDrinkDetail = cache(async (drinkId: string) => {
  const { drink, mainIngredients } = await fetchDrinkDetail(drinkId);
  if (!drink) notFound();
  return {
    drink,
    // 標準版在前，區域調整版跟在後面
    currentRecipes: drink.recipes
      .filter((r) => r.is_current)
      .sort((a, b) => Number(Boolean(a.market_id)) - Number(Boolean(b.market_id))),
    pastRecipes: drink.recipes.filter((r) => !r.is_current),
    mainIngredients,
  };
});

/** 劑量表編輯器: chip library (依分類) + 單位下拉 */
const fetchIngredientLibrary = cachedQuery("ingredient-library", async (supabase) => {
  const [cats, ings, units] = await Promise.all([
    supabase.from("ingredient_categories").select("id, name").order("sort_order"),
    supabase
      .from("ingredients")
      .select("id, name, name_en, category_id, brand_id, code, status, is_prep, default_unit, default_amount, image_path")
      .eq("is_active", true)
      .order("name"),
    supabase.from("units").select("code, label").order("sort_order"),
  ]);
  if (cats.error) throw cats.error;
  if (ings.error) throw ings.error;
  if (units.error) throw units.error;

  return { categories: cats.data, ingredients: ings.data, units: units.data };
});
export const getIngredientLibrary = cache(() => fetchIngredientLibrary());

/** 原料庫頁: 單一原料完整介紹 + 被哪些品項使用 */
const fetchIngredient = cachedQuery("ingredient-detail", async (supabase, id: string) => {
  const { data, error } = await supabase
    .from("ingredients")
    .select(
      `*, ingredient_categories ( name ),
       recipe_items ( recipes!inner ( is_current, drinks!inner ( id, name ) ) ),
       prep_recipe_items ( prep_recipes!inner ( is_current, parent:ingredients!prep_recipes_ingredient_id_fkey ( id, name ) ) ),
       prep_recipes!prep_recipes_ingredient_id_fkey ( *, prep_recipe_items ( *, ingredients ( id, name ), units ( code, label ) ) )`,
    )
    .eq("id", id)
    .order("version", { referencedTable: "prep_recipes", ascending: false })
    .order("sort_order", { referencedTable: "prep_recipes.prep_recipe_items" })
    .maybeSingle();
  if (error) throw error;
  return data;
});

export async function getIngredientDetail(id: string) {
  const data = await fetchIngredient(id);
  if (!data) notFound();

  const usedBy = new Map<string, string>();
  for (const ri of data.recipe_items) {
    if (ri.recipes.is_current) usedBy.set(ri.recipes.drinks.id, ri.recipes.drinks.name);
  }
  const usedInPreps = new Map<string, string>();
  for (const pi of data.prep_recipe_items) {
    if (pi.prep_recipes.is_current) usedInPreps.set(pi.prep_recipes.parent.id, pi.prep_recipes.parent.name);
  }
  const { recipe_items: _omit, prep_recipe_items: _omit2, prep_recipes, ...ingredient } = data;
  return {
    ingredient,
    usedBy: [...usedBy].map(([id, name]) => ({ id, name })),
    usedInPreps: [...usedInPreps].map(([id, name]) => ({ id, name })),
    prepRecipe: prep_recipes.find((r) => r.is_current) ?? null,
    prepHistory: prep_recipes.filter((r) => !r.is_current),
  };
}

/** 全站搜尋: 品項 (名稱 / 英文名 / 研發編號)、系列 (名稱 / 主題標籤)、原料 (名稱 / 編號) */
export const searchAll = cachedQuery("search", async (supabase, raw: string) => {
  const q = raw.replace(/[%,()*\\]/g, " ").trim();
  if (!q) return { drinks: [], series: [], ingredients: [] };
  const like = `%${q}%`;
  const [drinks, series, ingredients] = await Promise.all([
    supabase
      .from("drinks")
      .select("id, name, name_en, code, status, image_path, series!inner ( name, sections!inner ( name, brands!inner ( slug, name ) ) ), launches ( status, launch_date, end_date )")
      .or(`name.ilike.${like},name_en.ilike.${like},code.ilike.${like}`)
      .limit(40),
    supabase
      .from("series")
      .select("id, name, theme_tag, status, sections!inner ( slug, name, brands!inner ( slug, name ) )")
      .or(`name.ilike.${like},name_en.ilike.${like},theme_tag.ilike.${like}`)
      .limit(30),
    supabase
      .from("ingredients")
      .select("id, name, code, brand_id, status")
      .eq("is_active", true)
      .or(`name.ilike.${like},name_en.ilike.${like},code.ilike.${like}`)
      .limit(40),
  ]);
  for (const r of [drinks, series, ingredients]) if (r.error) throw r.error;
  return { drinks: drinks.data ?? [], series: series.data ?? [], ingredients: ingredients.data ?? [] };
}, 60);
