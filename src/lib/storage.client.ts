"use client";
import { createClient } from "@/lib/supabase/client";
import {
  ALLOWED_IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  MEDIA_BUCKET,
  buildMediaPath,
  type MediaOwner,
} from "@/lib/storage";

/**
 * 瀏覽器直接上傳圖片到 Supabase Storage (RLS 會檢查 editor 角色)。
 * 成功後把回傳的 path 交給 saveDrink({ image_path }) / createAsset({ storage_path }) 等 action。
 */
export async function uploadMedia(
  owner: MediaOwner,
  ownerId: string,
  file: File,
): Promise<{ ok: true; path: string } | { ok: false; error: string }> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) return { ok: false, error: "只接受 JPG / PNG / WebP / AVIF / GIF" };
  if (file.size > MAX_IMAGE_BYTES) return { ok: false, error: "圖片需小於 10MB" };

  const path = buildMediaPath(owner, ownerId, file.name);
  const supabase = createClient();
  const { error } = await supabase.storage
    .from(MEDIA_BUCKET)
    .upload(path, file, { contentType: file.type, cacheControl: "31536000", upsert: false });

  if (error) return { ok: false, error: error.message };
  return { ok: true, path };
}
