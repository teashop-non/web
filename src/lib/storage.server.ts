import "server-only";
import { createClient } from "@/lib/supabase/server";
import { MEDIA_BUCKET } from "@/lib/storage";

const ONE_HOUR = 60 * 60;

/**
 * bucket 是私有的，圖片要用 signed URL 顯示。
 * 一次換一批路徑，回傳 path → url 的對照表。
 */
export async function signMediaUrls(
  paths: (string | null | undefined)[],
  expiresIn = ONE_HOUR,
): Promise<Record<string, string>> {
  const unique = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (unique.length === 0) return {};

  const supabase = await createClient();
  const { data, error } = await supabase.storage.from(MEDIA_BUCKET).createSignedUrls(unique, expiresIn);
  if (error || !data) return {};

  const map: Record<string, string> = {};
  for (const row of data) {
    if (row.path && row.signedUrl) map[row.path] = row.signedUrl;
  }
  return map;
}
