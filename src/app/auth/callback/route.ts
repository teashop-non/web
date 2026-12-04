import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/site-url";

/**
 * 邀請信 / 重設密碼信的連結會導回這裡，帶 ?code=...，換成 session。
 * Supabase Dashboard → Auth → URL Configuration 的 Redirect URLs 要加上
 *   <SITE_URL>/auth/callback**
 */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = request.nextUrl;
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next") ?? "/auth/update-password");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  return NextResponse.redirect(`${origin}/login?error=link`);
}
