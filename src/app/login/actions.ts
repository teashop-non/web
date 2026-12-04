"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { safeNext, siteOrigin } from "@/lib/site-url";

export type LoginState = { error?: string };
export type ResetState = { error?: string; sent?: boolean };

export async function signIn(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  if (!email || !password) return { error: "請輸入 email 和密碼" };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { error: "帳號或密碼錯誤" };

  redirect(safeNext(formData.get("next")));
}

/** Google 登入：導去 Google，完成後回 /auth/callback 換 session */
export async function signInWithGoogle(formData: FormData) {
  const next = safeNext(formData.get("next"));
  const origin = await siteOrigin();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}`,
      queryParams: { prompt: "select_account" },
    },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}

/** 忘記密碼：寄重設密碼信。不論信箱有沒有帳號都回一樣的訊息，不透露誰有帳號。 */
export async function requestPasswordReset(_prev: ResetState, formData: FormData): Promise<ResetState> {
  const email = String(formData.get("email") ?? "").trim();
  if (!email) return { error: "請輸入 email" };

  const origin = await siteOrigin();
  const supabase = await createClient();
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${origin}/auth/callback?next=/auth/update-password`,
  });
  if (error) {
    if (error.status === 429 || /rate limit/i.test(error.message)) {
      return { error: "寄信太頻繁，請過幾分鐘再試" };
    }
    if (/invalid/i.test(error.message)) return { error: "email 格式不正確" };
    return { error: "寄信失敗，請稍後再試或聯絡管理員" };
  }
  return { sent: true };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export async function updatePassword(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) return { error: "密碼至少 8 碼" };

  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) {
    if (/session/i.test(error.message)) return { error: "連結已失效，請回登入頁重新申請重設密碼" };
    if (/different from the old/i.test(error.message)) return { error: "新密碼不能和舊密碼相同" };
    if (/weak|least/i.test(error.message)) return { error: "密碼強度不足，請換一組較長的密碼" };
    return { error: error.message };
  }

  redirect("/");
}
