"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dbError, fail, guardEditor, isFailure, ok, type ActionResult } from "./result";
import {
  deleteSchema,
  drinkSchema,
  recipeSchema,
  seriesSchema,
  type DrinkInput,
  type RecipeInput,
  type SeriesInput,
} from "@/lib/validation";

// ============================================================ 系列

export async function saveSeries(raw: SeriesInput): Promise<ActionResult<{ id: string }>> {
  const g = await guardEditor(seriesSchema, raw);
  if (isFailure(g)) return g;
  const { id, ...values } = g.input;

  const supabase = await createClient();
  const query = id
    ? supabase.from("series").update(values).eq("id", id)
    : supabase.from("series").insert(values);
  const { data, error } = await query.select("id").single();
  if (error) return dbError(error);

  revalidatePath("/", "layout");
  return ok({ id: data.id });
}

export async function deleteSeries(raw: { id: string }): Promise<ActionResult> {
  const g = await guardEditor(deleteSchema, raw);
  if (isFailure(g)) return g;

  const supabase = await createClient();
  const { error } = await supabase.from("series").delete().eq("id", g.input.id);
  if (error) return dbError(error);

  revalidatePath("/", "layout");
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

  revalidatePath("/", "layout");
  return ok({ id: data.id });
}

export async function deleteDrink(raw: { id: string }): Promise<ActionResult> {
  const g = await guardEditor(deleteSchema, raw);
  if (isFailure(g)) return g;

  const supabase = await createClient();
  const { error } = await supabase.from("drinks").delete().eq("id", g.input.id);
  if (error) return dbError(error);

  revalidatePath("/", "layout");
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
  const { drink_id, cup_size, temp, header, items, new_version } = g.input;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_recipe", {
    p_drink_id: drink_id,
    p_cup_size: cup_size,
    p_temp: temp,
    p_header: header,
    p_items: items,
    p_new_version: new_version,
  });
  if (error) return dbError(error);
  if (!data) return fail("儲存失敗");

  revalidatePath("/", "layout");
  return ok({ recipeId: data });
}

/** 把某個舊版本設回現行版 */
export async function restoreRecipeVersion(raw: { id: string }): Promise<ActionResult> {
  const g = await guardEditor(deleteSchema, raw);
  if (isFailure(g)) return g;

  const supabase = await createClient();
  const { data: target, error: e1 } = await supabase
    .from("recipes")
    .select("id, drink_id, cup_size, temp")
    .eq("id", g.input.id)
    .single();
  if (e1) return dbError(e1);

  const { error: e2 } = await supabase
    .from("recipes")
    .update({ is_current: false })
    .eq("drink_id", target.drink_id)
    .eq("cup_size", target.cup_size)
    .eq("temp", target.temp)
    .eq("is_current", true);
  if (e2) return dbError(e2);

  const { error: e3 } = await supabase.from("recipes").update({ is_current: true }).eq("id", target.id);
  if (e3) return dbError(e3);

  revalidatePath("/", "layout");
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

  revalidatePath("/", "layout");
  return ok(undefined);
}
