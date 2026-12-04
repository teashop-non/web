import "server-only";
import { headers } from "next/headers";

/**
 * 網站網址 (給 Supabase 寄信 / Google 登入完成後導回來用)。
 * 優先用這次請求的網址，這樣 Vercel 預覽網址也能用；
 * 讀不到時才用 NEXT_PUBLIC_SITE_URL。
 * 導回的網址必須列在 Supabase → Authentication → URL Configuration → Redirect URLs，
 * 不在名單上的 Supabase 會改導回 Site URL。
 */
export async function siteOrigin(): Promise<string> {
  const h = await headers();
  const origin = h.get("origin");
  if (origin) return origin;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (host) return `${h.get("x-forwarded-proto") ?? "https"}://${host}`;
  return (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

/** 登入後要去的頁面，只接受站內路徑 */
export function safeNext(next: unknown, fallback = "/"): string {
  const n = typeof next === "string" ? next : fallback;
  return n.startsWith("/") && !n.startsWith("//") ? n : fallback;
}
