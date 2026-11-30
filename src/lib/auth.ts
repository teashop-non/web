import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { VERIFIED_USER_HEADER, jwtSub } from "@/lib/supabase/verified-user";
import type { Database } from "@/lib/database.types";

export type AppRole = Database["public"]["Enums"]["app_role"];
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

/** 目前登入者的 profile (同一個 request 內只查一次)。未登入回傳 null。 */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  // middleware 已驗證過這個 session 時直接沿用 (省一次 Auth 驗證)；
  // 對不上 (例如 middleware 沒跑到) 才自己驗證
  const verified = (await headers()).get(VERIFIED_USER_HEADER);
  const { data: local } = await supabase.auth.getSession();
  const userId =
    verified && verified === jwtSub(local.session?.access_token)
      ? verified
      : (await supabase.auth.getClaims()).data?.claims?.sub;
  if (!userId) return null;

  const { data } = await supabase.from("profiles").select("*").eq("id", userId).single();
  return data;
});

export function canEdit(profile: Pick<Profile, "role"> | null): boolean {
  return profile?.role === "editor" || profile?.role === "admin";
}

/** 頁面用: 沒登入 → /login */
export async function requireUser(): Promise<Profile> {
  const profile = await getCurrentProfile();
  if (!profile) redirect("/login");
  return profile;
}

/** 編輯頁用: 不是 editor → 回瀏覽頁 */
export async function requireEditorPage(): Promise<Profile> {
  const profile = await requireUser();
  if (!canEdit(profile)) redirect("/?denied=1");
  return profile;
}
