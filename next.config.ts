import type { NextConfig } from "next";

// Vercel 的 Supabase 整合給的變數名稱不一定一樣，這裡統一成程式用的兩個
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? process.env.SUPABASE_URL ?? "";
const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.SUPABASE_ANON_KEY ??
  process.env.SUPABASE_PUBLISHABLE_KEY ??
  "";

const supabaseHost = supabaseUrl ? new URL(supabaseUrl).hostname : undefined;

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: supabaseKey,
  },
  images: {
    // 原圖可能是手機拍的好幾 MB 照片，交給 next/image 縮成實際顯示大小
    formats: ["image/webp"],
    // 縮好的圖保留 31 天 (signed URL 每張會沿用 6 天，見 storage.server.ts)
    minimumCacheTTL: 2678400,
    // 私有 bucket 的 signed URL 來自 Supabase Storage
    remotePatterns: supabaseHost
      ? [{ protocol: "https", hostname: supabaseHost, pathname: "/storage/v1/object/sign/**" }]
      : [],
  },
};

export default nextConfig;
