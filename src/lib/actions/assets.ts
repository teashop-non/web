"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { dbError, guardEditor, isFailure, ok, type ActionResult } from "./result";
import { MEDIA_BUCKET } from "@/lib/storage";
import { assetSchema, deleteSchema, type AssetInput } from "@/lib/validation";

/**
 * 登記一筆素材。
 * 照片: 先在瀏覽器用 uploadMedia() 直接上傳到 Storage (避開 server action 1MB 上限)，
 *       再把回傳的 storage_path 傳進來。
 * 影片: 直接貼 Teams / 雲端連結到 external_url。
 */
export async function createAsset(raw: AssetInput): Promise<ActionResult<{ id: string }>> {
  const g = await guardEditor(assetSchema, raw);
  if (isFailure(g)) return g;

  const supabase = await createClient();
  const { data, error } = await supabase.from("assets").insert(g.input).select("id").single();
  if (error) return dbError(error);

  revalidatePath("/", "layout");
  return ok({ id: data.id });
}

export async function setAssetMarketing(raw: { id: string; marketing_ok: boolean }): Promise<ActionResult> {
  const g = await guardEditor(deleteSchema, { id: raw.id });
  if (isFailure(g)) return g;

  const supabase = await createClient();
  const { error } = await supabase
    .from("assets")
    .update({ marketing_ok: Boolean(raw.marketing_ok) })
    .eq("id", g.input.id);
  if (error) return dbError(error);

  revalidatePath("/", "layout");
  return ok(undefined);
}

/** 刪素材，同時刪掉 Storage 裡的檔案 */
export async function deleteAsset(raw: { id: string }): Promise<ActionResult> {
  const g = await guardEditor(deleteSchema, raw);
  if (isFailure(g)) return g;

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("assets")
    .delete()
    .eq("id", g.input.id)
    .select("storage_path")
    .single();
  if (error) return dbError(error);

  if (data.storage_path) {
    await supabase.storage.from(MEDIA_BUCKET).remove([data.storage_path]);
  }

  revalidatePath("/", "layout");
  return ok(undefined);
}
