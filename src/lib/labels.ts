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

/** 今天 (台灣時間) YYYY-MM-DD */
export function todayTW(): string {
  return new Date(Date.now() + 8 * 3600_000).toISOString().slice(0, 10);
}

type LaunchLike = { status: Enums["launch_status"] | null; launch_date?: string | null; end_date?: string | null };

/**
 * 上市紀錄「現在」的狀態: 依日期自動推，不用回來手動改。
 * - 已取消、已結束: 照填的
 * - 結束日過了 → 已結束 (排程下架、提前下架都靠結束日)
 * - 規劃中但上市日到了 → 已上市
 */
export function effectiveLaunchStatus(l: LaunchLike, today = todayTW()): Enums["launch_status"] {
  const status = l.status ?? "planning";
  if (status === "cancelled" || status === "ended") return status;
  if (l.end_date && l.end_date < today) return "ended";
  if (status === "planning" && l.launch_date && l.launch_date <= today) return "live";
  return status;
}

/** 上市紀錄列表換成「現在」的狀態 (畫面、篩選、統計都用這個) */
export function withEffectiveStatus<T extends LaunchLike>(rows: T[], today = todayTW()): T[] {
  return rows.map((r) => ({ ...r, status: effectiveLaunchStatus(r, today) }));
}

/**
 * 系列 / 品項畫面上顯示的狀態 (全站統一用這個)，和上市紀錄連動:
 * 1. 手動選「已下架」→ 已下架 (例如整個系列決定停掉)
 * 2. 有任何一筆上市紀錄現在在賣 → 已上市
 * 3. 上過市、而且所有上市紀錄都結束了 (沒有還在規劃的) → 已下架
 * 4. 其他 → 自己選的狀態 (草稿 / 研發中 / 待上市 / 已上市)
 */
export function displayStatus(
  status: Enums["product_status"],
  launches: LaunchLike[] = [],
  today = todayTW(),
): { key: Enums["product_status"]; label: string; auto?: boolean } {
  if (status === "archived") return { key: "archived", label: PRODUCT_STATUS.archived };
  const eff = launches.map((l) => effectiveLaunchStatus(l, today)).filter((s) => s !== "cancelled");
  if (eff.includes("live")) return { key: "live", label: PRODUCT_STATUS.live, auto: status !== "live" };
  if (eff.length > 0 && eff.every((s) => s === "ended")) return { key: "archived", label: PRODUCT_STATUS.archived, auto: true };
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

// ---------------------------------------------------------------- 角色
export const ROLE_LABEL = { viewer: "瀏覽者", editor: "編輯者", admin: "管理員" } as const;
export const ROLE_HINT: Record<keyof typeof ROLE_LABEL, string> = {
  viewer: "只能看",
  editor: "可以新增、編輯、刪除系列、品項、劑量表、原料、上市紀錄",
  admin: "編輯者全部 + 改上市區域、設定別人的角色",
};
