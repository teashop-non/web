import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/database.types";
import { supabaseKey, supabaseUrl } from "@/lib/env";
import { VERIFIED_USER_HEADER } from "@/lib/supabase/verified-user";

const PUBLIC_PATHS = ["/login", "/auth"];

/** 刷新 session cookie，並把未登入者導去 /login (全站僅限內部登入) */
export async function updateSession(request: NextRequest) {
  request.headers.delete(VERIFIED_USER_HEADER);
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    supabaseUrl(),
    supabaseKey(),
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
          Object.entries(headers ?? {}).forEach(([k, v]) => response.headers.set(k, v));
        },
      },
    },
  );

  // 不要在 createServerClient 和 getClaims 之間放其他邏輯
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub;
  const isLoggedIn = Boolean(userId);

  const path = request.nextUrl.pathname;
  const isPublic = PUBLIC_PATHS.some((p) => path === p || path.startsWith(`${p}/`));

  if (!isLoggedIn && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", path + request.nextUrl.search);
    return NextResponse.redirect(url);
  }

  if (userId) {
    request.headers.set(VERIFIED_USER_HEADER, userId);
    const forwarded = NextResponse.next({ request });
    // 保留 Supabase 刷新 session 時寫的 cookie 和 header
    response.cookies.getAll().forEach((c) => forwarded.cookies.set(c));
    response.headers.forEach((v, k) => {
      if (k !== "set-cookie" && !k.startsWith("x-middleware-")) forwarded.headers.set(k, v);
    });
    return forwarded;
  }

  return response;
}
