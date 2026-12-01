import type { Database } from "@/lib/database.types";

type Enums = Database["public"]["Enums"];

export const PRODUCT_STATUS: Record<Enums["product_status"], string> = {
  draft: "草稿",
  developing: "研發中",
  ready: "待上市",
  live: "已上市",
  archived: "已下架",
};

export const LAUNCH_STATUS: Record<Enums["launch_status"], string> = {
  planning: "規劃中",
  live: "已上市",
  ended: "已結束",
  cancelled: "已取消",
};

export const LAUNCH_KIND: Record<Enums["launch_kind"], string> = {
  launch: "上市",
  export: "出口",
};

export const ORIGIN_TYPE: Record<Enums["origin_type"], string> = {
  agent_request: "代理商敲碗",
  competitor_hit: "競品爆款",
  optimization: "產品優化",
  seasonal: "季節限定",
  other: "其他",
};

export const CUP_SIZE: Record<Enums["cup_size"], string> = {
  STD: "標準杯",
  M: "中杯 M",
  L: "大杯 L",
};

export const SERVE_TEMP: Record<Enums["serve_temp"], string> = {
  any: "不分冰熱",
  ice: "冰",
  hot: "熱",
};

export const ASSET_KIND: Record<Enums["asset_kind"], string> = {
  key_visual: "主視覺",
  photo: "照片",
  video: "影片",
  print: "製作物",
  social: "社群圖",
  other: "其他",
};

/**
 * 系列 / 品項畫面上顯示的狀態 (全站統一用這個):
 * 已下架 > 有任何一筆上市紀錄是「已上市」→ 已上市 > 自己填的狀態。
 */
export function displayStatus(
  status: Enums["product_status"],
  launches: { status: Enums["launch_status"] }[] = [],
): { key: Enums["product_status"] | "live"; label: string } {
  if (status === "archived") return { key: "archived", label: PRODUCT_STATUS.archived };
  if (status === "live") return { key: "live", label: PRODUCT_STATUS.live };
  if (launches.some((l) => l.status === "live")) return { key: "live", label: "已上市" };
  return { key: status, label: PRODUCT_STATUS[status] };
}

/** 狀態 badge 的 css class */
export function badgeClass(status: Enums["product_status"] | Enums["launch_status"] | "live"): string {
  switch (status) {
    case "live":
      return "live";
    case "developing":
    case "planning":
      return "dev";
    case "ready":
      return "ready";
    default:
      return status;
  }
}

const DOW = ["週日", "週一", "週二", "週三", "週四", "週五", "週六"];

/** "2027-03-05" → { md: "03/05", dow: "週五" } */
export function formatDay(date: string) {
  const d = new Date(`${date}T00:00:00Z`);
  return { md: `${date.slice(5, 7)}/${date.slice(8, 10)}`, dow: DOW[d.getUTCDay()] };
}

/** "2027-03" → "2027 年 3 月" */
export function formatMonth(ym: string) {
  return `${ym.slice(0, 4)} 年 ${Number(ym.slice(5, 7))} 月`;
}

export function formatNum(n: number | null | undefined) {
  return n === null || n === undefined ? "—" : n.toLocaleString("en-US");
}

/** 沒圖片時的漸層底色，依 id 固定 */
export function placeholderClass(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return `g${h % 5}`;
}

/** 原料狀態 (對應原料庫 EXCEL 的「原料狀態」欄) */
export const INGREDIENT_STATUS = ["正式物料", "研發候選", "待確認"] as const;

// ---------------------------------------------------------------- 系列: 門市資訊 (Store kit)
export const STORE_TYPE = {
  direct: "直營門市",
  franchise: "加盟門市",
  department: "百貨櫃位",
  transit: "交通據點",
} as const;
export type StoreType = keyof typeof STORE_TYPE;

export const SALES_CHANNEL = {
  dine_in: "內用",
  takeaway: "外帶",
  online_pickup: "線上自取",
  uber_eats: "Uber Eats",
  foodpanda: "foodpanda",
  corporate: "企業訂單",
} as const;
export type SalesChannel = keyof typeof SALES_CHANNEL;

export const SERVING_MODE = {
  store: "由門市端決定",
  hq: "品牌總部建議選項",
} as const;
export type ServingMode = keyof typeof SERVING_MODE;

/** 上市紀錄常用幣別 (可以自己輸入其他 3 碼代號) */
export const CURRENCIES = ["TWD", "USD", "CAD", "SGD", "HKD", "THB", "MYR", "PHP", "IDR", "AUD", "MOP", "AED", "CNY", "RUB"] as const;
