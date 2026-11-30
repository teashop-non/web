import "server-only";
import { unstable_cache } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { MEDIA_BUCKET } from "@/lib/storage";

const DAY = 24 * 60 * 60;
/** signed URL 有效期 */
const SIGN_TTL = 7 * DAY;
/** 同一張圖重複使用同一個 URL 的時間 (要比有效期短，留緩衝) */
const REUSE_FOR = 6 * DAY;

type Signed = { url: string; expiresAt: number };

async function signOne(supabase: Awaited<ReturnType<typeof createClient>>, path: string): Promise<Signed> {
  const { data, error } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrl(path, SIGN_TTL);
  // 丟錯誤 → 失敗結果不會被快取
  if (error || !data?.signedUrl) throw error ?? new Error("sign failed");
  return { url: data.signedUrl, expiresAt: Date.now() + SIGN_TTL * 1000 };
}

/**
 * bucket 是私有的，圖片要用 signed URL 顯示。回傳 path → url 的對照表。
 *
 * 每張圖的 URL 會快取幾天、每次都給同一個網址，這樣:
 * - 瀏覽器可以用快取，不會每次開頁面都重新下載圖片
 * - next/image 縮圖只需要做一次 (Vercel 免費方案的圖片轉換次數有限)
 */
export async function signMediaUrls(paths: (string | null | undefined)[]): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (unique.length === 0) return {};

  const supabase = await createClient();
  const cachedSign = unstable_cache((path: string) => signOne(supabase, path), ["media-url"], {
    revalidate: REUSE_FOR,
  });

  const results = await Promise.all(
    unique.map(async (path) => {
      try {
        let signed = await cachedSign(path);
        // 快取過期但還沒更新時，可能拿到快到期的舊網址 → 直接重簽
        if (signed.expiresAt - Date.now() < DAY * 1000) signed = await signOne(supabase, path);
        return [path, signed.url] as const;
      } catch {
        return null;
      }
    }),
  );

  const map: Record<string, string> = {};
  for (const r of results) if (r) map[r[0]] = r[1];
  return map;
}
