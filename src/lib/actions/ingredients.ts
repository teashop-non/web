"use server";

import { createClient } from "@/lib/supabase/server";
import { dbError, guardEditor, isFailure, ok, revalidateData, type ActionResult } from "./result";
import { deleteSchema, ingredientSchema, prepRecipeSchema, type IngredientInput, type PrepRecipeInput } from "@/lib/validation";

/** 新增 / 編輯原料庫的一筆原料 (chip) */
export async function saveIngredient(raw: IngredientInput): Promise<ActionResult<{ id: string }>> {
  const g = await guardEditor(ingredientSchema, raw);
  if (isFailure(g)) return g;
  const { id, ...values } = g.input;

  const supabase = await createClient();
  const query = id
    ? supabase.from("ingredients").update(values).eq("id", id)
    : supabase.from("ingredients").insert(values);
  const { data, error } = await query.select("id").single();
  if (error) return dbError(error);

  revalidateData();
  return ok({ id: data.id });
}

/**
 * 停用原料: 從 chip library 隱藏，但舊劑量表仍可顯示。
 * (劑量表引用中的原料不能硬刪，FK 是 on delete restrict)
 */
export async function archiveIngredient(raw: { id: string }): Promise<ActionResult> {
  const g = await guardEditor(deleteSchema, raw);
  if (isFailure(g)) return g;

  const supabase = await createClient();
  const { error } = await supabase.from("ingredients").update({ is_active: false }).eq("id", g.input.id);
  if (error) return dbError(error);

  revalidateData();
  return ok(undefined);
}

/** 存半成品的製作劑量表 (整張一次存；new_version = 保留舊版另存新版) */
export async function savePrepRecipe(raw: PrepRecipeInput): Promise<ActionResult<{ id: string }>> {
  const g = await guardEditor(prepRecipeSchema, raw);
  if (isFailure(g)) return g;
  const { ingredient_id, header, items, new_version } = g.input;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("save_prep_recipe", {
    p_ingredient_id: ingredient_id,
    p_header: header,
    p_items: items,
    p_new_version: new_version,
  });
  if (error) return dbError(error);

  revalidateData();
  return ok({ id: data });
}
