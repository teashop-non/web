"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { dbError, guardEditor, isFailure, ok, type ActionResult } from "./result";
import {
  deleteSchema,
  launchSchema,
  salesSchema,
  type LaunchInput,
  type SalesInput,
} from "@/lib/validation";

// ============================================================ 上市排程

export async function saveLaunch(raw: LaunchInput): Promise<ActionResult<{ id: string }>> {
  const g = await guardEditor(launchSchema, raw);
  if (isFailure(g)) return g;
  const { id, ...values } = g.input;

  const supabase = await createClient();
  const query = id
    ? supabase.from("launches").update(values).eq("id", id)
    : supabase.from("launches").insert(values);
  const { data, error } = await query.select("id").single();
  if (error) return dbError(error);

  revalidatePath("/", "layout");
  return ok({ id: data.id });
}

export async function deleteLaunch(raw: { id: string }): Promise<ActionResult> {
  const g = await guardEditor(deleteSchema, raw);
  if (isFailure(g)) return g;

  const supabase = await createClient();
  const { error } = await supabase.from("launches").delete().eq("id", g.input.id);
  if (error) return dbError(error);

  revalidatePath("/", "layout");
  return ok(undefined);
}

// ============================================================ 銷量 (編輯 / 填銷量)

/** 一次存 30 天和 60 天銷量；沒傳的期間不動 */
export async function saveSales(raw: SalesInput): Promise<ActionResult> {
  const g = await guardEditor(salesSchema, raw);
  if (isFailure(g)) return g;
  const { launch_id, d30, d60 } = g.input;

  const rows = [
    d30 && { launch_id, period_days: 30, ...d30, entered_by: g.profile.id },
    d60 && { launch_id, period_days: 60, ...d60, entered_by: g.profile.id },
  ].filter((r): r is NonNullable<typeof r> => Boolean(r));
  if (rows.length === 0) return ok(undefined);

  const supabase = await createClient();
  const { error } = await supabase
    .from("sales_stats")
    .upsert(rows, { onConflict: "launch_id,period_days" });
  if (error) return dbError(error);

  revalidatePath("/", "layout");
  return ok(undefined);
}

const priceSchema = z.object({
  id: z.uuid(),
  price: z.number().nonnegative().nullable(),
  cost: z.number().nonnegative().nullable(),
});

/** 填銷量視窗裡順便改定價 / 成本 */
export async function updateLaunchPrice(raw: { id: string; price: number | null; cost: number | null }): Promise<ActionResult> {
  const g = await guardEditor(priceSchema, raw);
  if (isFailure(g)) return g;

  const supabase = await createClient();
  const { error } = await supabase
    .from("launches")
    .update({ price: g.input.price, cost: g.input.cost })
    .eq("id", g.input.id);
  if (error) return dbError(error);

  revalidatePath("/", "layout");
  return ok(undefined);
}
