import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/site-url";

/**
 * 邀請信 / 重設密碼信 / Google 登入完成後都會導回這裡，帶 ?code=...，換成 session。
 * Supabase Dashboard → Auth → URL Configuration 的 Redirect URLs 要加上
 *   <SITE_URL>/auth/callback**
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next") ?? "/auth/update-password");

  // Google 登入被拒 (例如帳號沒被邀請、關閉註冊) 時 Supabase 會帶 error 回來
  const oauthError = searchParams.get("error");
  if (oauthError) {
    const detail = `${searchParams.get("error_code") ?? ""} ${searchParams.get("error_description") ?? ""}`;
    const reason = /signup|not allowed/i.test(detail) ? "not_invited" : "google";
    return NextResponse.redirect(`${origin}/login?error=${reason}`);
  }

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  return NextResponse.redirect(`${origin}/login?error=link`);
}
