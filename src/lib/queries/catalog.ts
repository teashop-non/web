import "server-only";
import { cache } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const getBrands = cache(async () => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("brands")
    .select("id, slug, name, name_en, cup_sizes, theme, sort_order")
    .order("sort_order");
  if (error) throw error;
  return data;
});

export const getBrand = cache(async (slug: string) => {
  const brands = await getBrands();
  const brand = brands.find((b) => b.slug === slug);
  if (!brand) notFound();
  return brand;
});

export const getMarkets = cache(async (brandId: string) => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("markets")
    .select("id, code, name, name_en")
    .eq("brand_id", brandId)
    .order("sort_order");
  if (error) throw error;
  return data;
});

/**
 * 產品瀏覽 (accordion): 品牌 → 分區 → 系列 → 品項
 * 每個品項附上市紀錄摘要，給折疊列顯示上市日 / 市場。
 */
export async function getBrandCatalog(slug: string) {
  const brand = await getBrand(slug);
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("sections")
    .select(
      `id, slug, name, name_en, is_shared, sort_order,
       series (
         id, name, name_en, theme_tag, okr_year, origin_type, origin_note, common_notes, status, cover_path, sort_order,
         drinks (
           id, code, name, name_en, flavor, mouthfeel, visual, pitch, status, image_path, sort_order,
           launches (
             id, kind, launch_date, end_date, status, price, cost,
             markets ( code, name ),
             sales_stats ( period_days, cups )
           )
         )
       )`,
    )
    .eq("brand_id", brand.id)
    .order("sort_order")
    .order("sort_order", { referencedTable: "series" })
    .order("sort_order", { referencedTable: "series.drinks" });
  if (error) throw error;

  return { brand, sections: data };
}

/** 同一個 theme_tag (例如「抹茶」) 在各市場的系列，並排比較用 */
export async function getSeriesByTheme(themeTag: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("series")
    .select(
      `id, name, theme_tag, origin_note, common_notes,
       sections!inner ( name, brands!inner ( slug, name ) ),
       drinks ( id, name, flavor, mouthfeel, visual, image_path )`,
    )
    .eq("theme_tag", themeTag);
  if (error) throw error;
  return data;
}

/** 品項完整頁: 介紹 / 劑量表 (所有版本) / 主要原料 / 上市 + 銷量 / 素材 */
export async function getDrinkDetail(drinkId: string) {
  const supabase = await createClient();

  const [drinkRes, mainRes] = await Promise.all([
    supabase
      .from("drinks")
      .select(
        `*,
         series!inner ( *, sections!inner ( id, slug, name, brands!inner ( id, slug, name, cup_sizes ) ) ),
         recipes (
           *,
           tea:ingredients!recipes_tea_ingredient_id_fkey ( id, name ),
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
  if (!drinkRes.data) notFound();
  if (mainRes.error) throw mainRes.error;

  const drink = drinkRes.data;
  return {
    drink,
    currentRecipes: drink.recipes.filter((r) => r.is_current),
    pastRecipes: drink.recipes.filter((r) => !r.is_current),
    mainIngredients: mainRes.data,
  };
}

/** 劑量表編輯器: chip library (依分類) + 單位下拉 */
export const getIngredientLibrary = cache(async () => {
  const supabase = await createClient();
  const [cats, ings, units] = await Promise.all([
    supabase.from("ingredient_categories").select("id, name").order("sort_order"),
    supabase
      .from("ingredients")
      .select("id, name, name_en, category_id, default_unit, default_amount, image_path")
      .eq("is_active", true)
      .order("name"),
    supabase.from("units").select("code, label").order("sort_order"),
  ]);
  if (cats.error) throw cats.error;
  if (ings.error) throw ings.error;
  if (units.error) throw units.error;

  return { categories: cats.data, ingredients: ings.data, units: units.data };
});

/** 原料庫頁: 單一原料完整介紹 + 被哪些品項使用 */
export async function getIngredientDetail(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ingredients")
    .select(
      `*, ingredient_categories ( name ),
       recipe_items ( recipes!inner ( is_current, drinks!inner ( id, name ) ) )`,
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) notFound();

  const usedBy = new Map<string, string>();
  for (const ri of data.recipe_items) {
    if (ri.recipes.is_current) usedBy.set(ri.recipes.drinks.id, ri.recipes.drinks.name);
  }
  const { recipe_items: _omit, ...ingredient } = data;
  return { ingredient, usedBy: [...usedBy].map(([id, name]) => ({ id, name })) };
}
