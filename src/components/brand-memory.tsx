"use client";

import { useEffect } from "react";

/**
 * 記住目前品牌 (寫在 <html data-brand>)，
 * 換頁時的 loading 骨架畫面就能用同一組品牌配色，不會閃成另一個品牌的顏色。
 */
export function BrandMemory({ slug }: { slug: string }) {
  useEffect(() => {
    document.documentElement.dataset.brand = slug;
  }, [slug]);
  return null;
}
