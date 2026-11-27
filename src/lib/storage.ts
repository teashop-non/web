/** 產品照片 bucket (私有：登入者可讀，editor 可寫) */
export const MEDIA_BUCKET = "product-media";

export type MediaOwner = "series" | "drinks" | "ingredients";

export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"];
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

/** 路徑慣例: <owner>/<ownerId>/<timestamp>-<random>.<ext> */
export function buildMediaPath(owner: MediaOwner, ownerId: string, fileName: string): string {
  const ext = (fileName.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
  const rand = Math.random().toString(36).slice(2, 8);
  return `${owner}/${ownerId}/${Date.now()}-${rand}.${ext}`;
}
