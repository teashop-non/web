/** 系列的銷售話術 + 門市資訊: 資料形狀與 DB → 表單的轉換 (前後端共用) */
import { SALES_CHANNEL, SERVING_MODE, STORE_TYPE, type SalesChannel, type ServingMode, type StoreType } from "@/lib/labels";
import type { Json } from "@/lib/database.types";

export type QaRow = { q: string; a: string };
export type DeliveryRow = { platform: string; name: string; price: string; description: string };
export type CouponRow = { name: string; offer: string; starts_on: string; ends_on: string };

export type SalesStoreValues = {
  sales_pitch: string;
  sales_qa: QaRow[];
  store_types: StoreType[];
  sales_channels: SalesChannel[];
  delivery_listings: DeliveryRow[];
  store_events: string;
  coupons: CouponRow[];
  serving_mode: ServingMode | "";
  serving_options: string;
};

/** jsonb 陣列 → 表單列 (欄位缺的補空字串，壞資料直接略過) */
function rows<K extends string>(v: Json | undefined, keys: readonly K[]): Record<K, string>[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((r): r is { [key: string]: Json | undefined } => !!r && typeof r === "object" && !Array.isArray(r))
    .map((r) => Object.fromEntries(keys.map((k) => [k, r[k] == null ? "" : String(r[k])])) as Record<K, string>);
}

export function initSalesStore(s: {
  sales_pitch?: string | null;
  sales_qa?: Json;
  store_types?: string[];
  sales_channels?: string[];
  delivery_listings?: Json;
  store_events?: string | null;
  coupons?: Json;
  serving_mode?: string | null;
  serving_options?: string | null;
}): SalesStoreValues {
  return {
    sales_pitch: s.sales_pitch ?? "",
    sales_qa: rows(s.sales_qa, ["q", "a"] as const),
    store_types: (s.store_types ?? []).filter((k): k is StoreType => k in STORE_TYPE),
    sales_channels: (s.sales_channels ?? []).filter((k): k is SalesChannel => k in SALES_CHANNEL),
    delivery_listings: rows(s.delivery_listings, ["platform", "name", "price", "description"] as const),
    store_events: s.store_events ?? "",
    coupons: rows(s.coupons, ["name", "offer", "starts_on", "ends_on"] as const),
    serving_mode: s.serving_mode && s.serving_mode in SERVING_MODE ? (s.serving_mode as ServingMode) : "",
    serving_options: s.serving_options ?? "",
  };
}

