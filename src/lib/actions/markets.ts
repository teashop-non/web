"use server";

import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { dbError, fail, ok, revalidateData, type ActionResult } from "./result";
import { deleteSchema, marketSchema, type MarketInput } from "@/lib/validation";

async function requireAdmin() {
  const me = await getCurrentProfile();
  if (!me) return fail("請先登入");
  if (me.role !== "admin") return fail("只有管理員可以調整區域");
  return null;
}

/** 新增 / 修改上市區域 (區塊、上市區域、細區域) */
export async function saveMarket(raw: MarketInput): Promise<ActionResult<{ id: string }>> {
  const denied = await requireAdmin();
  if (denied) return denied;

  const parsed = marketSchema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) (fieldErrors[issue.path.join(".") || "_"] ??= []).push(issue.message);
    return fail("欄位有誤，請檢查", fieldErrors);
  }
  const { id, code, ...values } = parsed.data;
  const row = { ...values, parent_id: values.level === "block" ? null : values.parent_id };

  const supabase = await createClient();
  const query = id
    ? supabase.from("markets").update(code ? { ...row, code } : row).eq("id", id)
    : supabase.from("markets").insert({ ...row, code: code ?? `M-${Date.now().toString(36).toUpperCase()}` });
  const { data, error } = await query.select("id").single();
  if (error) return dbError(error);

  revalidateData();
  return ok({ id: data.id });
}

/** 刪除區域: 還有下層、上市紀錄、系列或劑量表在用的會被擋下 (改成「停用」就好) */
export async function deleteMarket(raw: { id: string }): Promise<ActionResult> {
  const denied = await requireAdmin();
  if (denied) return denied;
  const parsed = deleteSchema.safeParse(raw);
  if (!parsed.success) return fail("欄位有誤");

  const supabase = await createClient();
  const { error } = await supabase.from("markets").delete().eq("id", parsed.data.id);
  if (error) {
    if (error.code === "23503") return fail("這個區域還有下層區域、系列、上市紀錄或劑量表在用，不能刪除；可以改成「停用」");
    return dbError(error);
  }

  revalidateData();
  return ok(undefined);
}
