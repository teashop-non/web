"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dbError, fail, guardEditor, isFailure, ok, revalidateData, type ActionResult } from "./result";
import {
  deleteSchema,
  drinkSchema,
  recipeSchema,
  regionalRecipeSchema,
  seriesSchema,
  type DrinkInput,
  type RecipeInput,
  type SeriesInput,
} from "@/lib/validation";

// ============================================================ 系列

export async function saveSeries(raw: SeriesInput): Promise<ActionResult<{ id: string }>> {
  const g = await guardEditor(seriesSchema, raw);
  if (isFailure(g)) return g;
  const { id, market_ids, market_windows, ...values } = g.input;

  const supabase = await createClient();
  const query = id
    ? supabase.from("series").update(values).eq("id", id)
    : supabase.from("series").insert(values);
  const { data, error } = await query.select("id").single();
  if (error) return dbError(error);

  if (market_windows || market_ids) {
    const { error: e2 } = market_windows
      ? await supabase.rpc("set_series_market_windows", { p_series_id: data.id, p_rows: market_windows })
      : await supabase.rpc("set_series_markets", { p_series_id: data.id, p_market_ids: [...new Set(market_ids)] });
    if (e2) {
      revalidateData();
      return dbError(e2);
    }
  }

  revalidateData();
  return ok({ id: data.id });
}

export async function deleteSeries(raw: { id: string }): Promise<ActionResult> {
  const g = await guardEditor(deleteSchema, raw);
  if (isFailure(g)) return g;

  const supabase = await createClient();
  const { error } = await supabase.from("series").delete().eq("id", g.input.id);
  if (error) return dbError(error);

  revalidateData();
  return ok(undefined);
}

// ============================================================ 品項

export async function saveDrink(raw: DrinkInput): Promise<ActionResult<{ id: string }>> {
  const g = await guardEditor(drinkSchema, raw);
  if (isFailure(g)) return g;
  const { id, ...values } = g.input;

  const supabase = await createClient();
  const query = id
    ? supabase.from("drinks").update(values).eq("id", id)
    : supabase.from("drinks").insert(values);
  const { data, error } = await query.select("id").single();
  if (error) return dbError(error);

  revalidateData();
  return ok({ id: data.id });
}

export async function deleteDrink(raw: { id: string }): Promise<ActionResult> {
  const g = await guardEditor(deleteSchema, raw);
  if (isFailure(g)) return g;

  const supabase = await createClient();
  const { error } = await supabase.from("drinks").delete().eq("id", g.input.id);
  if (error) return dbError(error);

  revalidateData();
  return ok(undefined);
}

// ============================================================ 劑量表

/**
 * 一次存整張劑量表 (表頭 + 淬茶參數 + 所有明細行)。
 * 劑量明細行的順序 = 陣列順序。new_version=true 時舊版保留、新增一版成為現行版。
 */
export async function saveRecipe(raw: RecipeInput): Promise<ActionResult<{ recipeId: string }>> {
  const g = await guardEditor(recipeSchema, raw);
  if (isFailure(g)) return g;
  const { drink_id, cup_size, temp, market_id, header, items, new_version } = g.input;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_recipe", {
    p_drink_id: drink_id,
    p_cup_size: cup_size,
    p_temp: temp,
    p_header: header,
    p_items: items,
    p_new_version: new_version,
    p_market_id: market_id ?? undefined,
  });
  if (error) return dbError(error);
  if (!data) return fail("儲存失敗");

  revalidateData();
  return ok({ recipeId: data });
}

/** 刪掉某個區域的劑量調整 (該區域所有版本)；之後這個區域就用標準版 */
export async function deleteRegionalRecipe(raw: {
  drink_id: string;
  cup_size: string;
  temp: string;
  market_id: string;
}): Promise<ActionResult> {
  const g = await guardEditor(regionalRecipeSchema, raw);
  if (isFailure(g)) return g;

  const supabase = await createClient();
  const { error } = await supabase
    .from("recipes")
    .delete()
    .eq("drink_id", g.input.drink_id)
    .eq("cup_size", g.input.cup_size)
    .eq("temp", g.input.temp)
    .eq("market_id", g.input.market_id);
  if (error) return dbError(error);

  revalidateData();
  return ok(undefined);
}

/** 把某個舊版本設回現行版 */
export async function restoreRecipeVersion(raw: { id: string }): Promise<ActionResult> {
  const g = await guardEditor(deleteSchema, raw);
  if (isFailure(g)) return g;

  const supabase = await createClient();
  const { data: target, error: e1 } = await supabase
    .from("recipes")
    .select("id, drink_id, cup_size, temp, market_id")
    .eq("id", g.input.id)
    .single();
  if (e1) return dbError(e1);

  let clear = supabase
    .from("recipes")
    .update({ is_current: false })
    .eq("drink_id", target.drink_id)
    .eq("cup_size", target.cup_size)
    .eq("temp", target.temp)
    .eq("is_current", true);
  clear = target.market_id ? clear.eq("market_id", target.market_id) : clear.is("market_id", null);
  const { error: e2 } = await clear;
  if (e2) return dbError(e2);

  const { error: e3 } = await supabase.from("recipes").update({ is_current: true }).eq("id", target.id);
  if (e3) return dbError(e3);

  revalidateData();
  return ok(undefined);
}

const imageSchema = z.object({ id: z.uuid(), image_path: z.string().min(1).nullable() });

/** 只換品項主圖 (上傳完 Storage 後呼叫) */
export async function setDrinkImage(raw: { id: string; image_path: string | null }): Promise<ActionResult> {
  const g = await guardEditor(imageSchema, raw);
  if (isFailure(g)) return g;

  const supabase = await createClient();
  const { error } = await supabase.from("drinks").update({ image_path: g.input.image_path }).eq("id", g.input.id);
  if (error) return dbError(error);

  revalidateData();
  return ok(undefined);
}
