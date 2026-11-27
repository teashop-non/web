import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/database.types";

export type AppRole = Database["public"]["Enums"]["app_role"];
export type Profile = Database["public"]["Tables"]["profiles"]["Row"];

/** 目前登入者的 profile (同一個 request 內只查一次)。未登入回傳 null。 */
export const getCurrentProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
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
