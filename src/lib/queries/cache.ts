import "server-only";
import { unstable_cache } from "next/cache";
import { createClient } from "@/lib/supabase/server";

/** 所有資料查詢共用的快取標籤；任何寫入後 revalidateTag(DB_TAG) 就會全部失效 */
export const DB_TAG = "db";

/** 沒有寫入時，快取最久保留多久 (秒)。直接在 Supabase SQL Editor 改資料，最慢這麼久後網站會看到。 */
const DEFAULT_REVALIDATE = 300;

/**
 * 快取 key 加上這次部署的版本: 新版程式可能改了查詢欄位或資料形狀，
 * 不能沿用上一版存下來的快取 (Vercel 的 Data Cache 會跨部署保留)。
 */
const BUILD =
  process.env.VERCEL_DEPLOYMENT_ID ?? process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.NEXT_BUILD_ID ?? "dev";

type Client = Awaited<ReturnType<typeof createClient>>;

/**
 * 跨 request、跨使用者共用的查詢快取 (Next.js Data Cache)。
 *
 * 為什麼可以跨使用者共用: RLS 規定「登入者都能讀全部資料」，每個人讀到的結果一樣；
 * 而整個網站只有登入者進得來 (middleware + requireUser)。
 * 寫入的 server action 都會呼叫 revalidateData() 讓快取立刻失效。
 *
 * Supabase client 要在快取函式外面建立 (會讀 cookies)，再傳進去用。
 */
export function cachedQuery<A extends unknown[], R>(
  key: string,
  query: (supabase: Client, ...args: A) => Promise<R>,
  revalidate = DEFAULT_REVALIDATE,
) {
  return async (...args: A): Promise<R> => {
    const supabase = await createClient();
    return unstable_cache((...a: A) => query(supabase, ...a), [key, BUILD], { tags: [DB_TAG], revalidate })(...args);
  };
}
