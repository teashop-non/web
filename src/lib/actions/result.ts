import "server-only";
import { z } from "zod";
import { canEdit, getCurrentProfile, type Profile } from "@/lib/auth";

export type ActionResult<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export function ok<T>(data: T): ActionResult<T> {
  return { ok: true, data };
}

export type Failure = { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export function fail(error: string, fieldErrors?: Record<string, string[]>): Failure {
  return { ok: false, error, fieldErrors };
}

/** Postgres / PostgREST 錯誤轉成給使用者看的訊息 */
export function dbError(error: { code?: string; message: string }): Failure {
  switch (error.code) {
    case "42501":
      return fail("沒有編輯權限");
    case "23505":
      return fail("資料重複，名稱或編號已存在");
    case "23503":
      return fail("這筆資料還有其他資料在使用，無法刪除");
    case "23514":
    case "22023":
      return fail(`資料不符合規則：${error.message}`);
    default:
      console.error("[db]", error);
      return fail("儲存失敗，請稍後再試");
  }
}

type Guarded<T> = { profile: Profile; input: T };

/**
 * Server action 共用前置檢查: 已登入 + editor 角色 + zod 驗證。
 * RLS 仍是最後一道防線；這裡是為了回傳友善錯誤訊息。
 */
export async function guardEditor<S extends z.ZodType>(
  schema: S,
  raw: unknown,
): Promise<Failure | Guarded<z.output<S>>> {
  const profile = await getCurrentProfile();
  if (!profile) return fail("請先登入");
  if (!canEdit(profile)) return fail("沒有編輯權限");

  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "_";
      (fieldErrors[key] ??= []).push(issue.message);
    }
    return fail("欄位有誤，請檢查", fieldErrors);
  }
  return { profile, input: parsed.data };
}

export function isFailure<T extends object>(r: Failure | T): r is Failure {
  return "ok" in r && r.ok === false;
}
