"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/database.types";
import { dbError, fail, guardEditor, isFailure, ok, revalidateData, type ActionResult } from "./result";

export type ImportLogLine = { action: string; detail: string };
export type ImportOutcome = { errors: string[]; log: ImportLogLine[] };

// 內容由 parseWorkbook 整理過；資料庫函式會再檢查一次，RLS 是最後一道防線
const importSchema = z.object({
  brand: z.string().regex(/^[a-z0-9-]+$/),
  drinks: z.array(z.record(z.string(), z.unknown())).max(500),
  new_ings: z.array(z.record(z.string(), z.unknown())).max(500),
});

async function callImport(raw: unknown, dryRun: boolean): Promise<ActionResult<ImportOutcome>> {
  const g = await guardEditor(importSchema, raw);
  if (isFailure(g)) return g;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("import_new_products", {
    p_brand: g.input.brand,
    p_data: g.input as unknown as Json,
    p_dry_run: dryRun,
  });
  if (error) {
    // 檢查沒過 (原料找不到等) 的訊息本身就是給人看的
    if (error.code === "22023") return fail(error.message);
    return dbError(error);
  }
  const out = data as unknown as ImportOutcome;
  return ok({ errors: out.errors ?? [], log: out.log ?? [] });
}

/** 試算：檢查原料、甜度、區域，列出會新增 / 更新什麼，不寫入 */
export async function previewImport(raw: unknown) {
  return callImport(raw, true);
}

/** 正式匯入 (一個交易，有錯就全部不寫入) */
export async function runImport(raw: unknown) {
  const r = await callImport(raw, false);
  if (r.ok) revalidateData();
  return r;
}
