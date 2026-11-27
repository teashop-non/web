"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentProfile } from "@/lib/auth";
import { dbError, fail, ok, type ActionResult } from "./result";
import { setRoleSchema } from "@/lib/validation";

/** admin 設定其他人的角色 (viewer / editor / admin) */
export async function setUserRole(raw: { user_id: string; role: string }): Promise<ActionResult> {
  const me = await getCurrentProfile();
  if (me?.role !== "admin") return fail("只有管理員可以設定角色");

  const parsed = setRoleSchema.safeParse(raw);
  if (!parsed.success) return fail("欄位有誤");
  if (parsed.data.user_id === me.id && parsed.data.role !== "admin") {
    return fail("不能移除自己的管理員權限");
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ role: parsed.data.role })
    .eq("id", parsed.data.user_id);
  if (error) return dbError(error);

  revalidatePath("/admin/users");
  return ok(undefined);
}
