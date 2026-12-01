/** 把 server action 的錯誤轉成給人看的中文訊息 (欄位名稱翻成中文，附上原因) */

const FIELD_LABEL: Record<string, string> = {
  name: "名稱",
  name_en: "英文名稱",
  code: "編號",
  section_id: "分區",
  series_id: "系列",
  status: "狀態",
  okr_year: "OKR 年度",
  theme_tag: "主題標籤",
  origin_type: "緣由類型",
  market_id: "上市區域",
  market_ids: "上市區域",
  parent_id: "上層區域",
  level: "層級",
  sort_order: "排序",
  kind: "類型",
  launch_date: "上市日",
  end_date: "結束日",
  price: "定價",
  cost: "成本",
  currency: "幣別",
  campaign: "檔期 / 活動",
  category_id: "分類",
  brand_id: "品牌",
  default_amount: "預設份量",
  default_unit: "預設單位",
  sugar_g_per_100g: "含糖量",
  kcal_per_100g: "熱量",
  items: "劑量明細",
  header: "劑量表",
  tea_grams: "茶葉 (g)",
  water_ml: "水量 (ml)",
  water_temp_c: "水溫",
  steep_seconds: "浸泡秒數",
  cup_volume_ml: "杯容量",
  effective_date: "生效日",
  sweetness: "糖量",
  amount: "份量",
  ingredient_id: "原料",
  sales_qa: "常見問答",
  delivery_listings: "外送平台",
  coupons: "優惠券",
  external_url: "連結",
};

function fieldLabel(path: string): string {
  // 例如 "items.2.amount" → 「劑量明細第 3 行 份量」
  const parts = path.split(".");
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (/^\d+$/.test(p)) out.push(`第 ${Number(p) + 1} 行`);
    else out.push(FIELD_LABEL[p] ?? p);
  }
  return out.join(" ");
}

export function actionErrorText(r: { error: string; fieldErrors?: Record<string, string[]> }): string {
  if (!r.fieldErrors || Object.keys(r.fieldErrors).length === 0) return r.error;
  const details = Object.entries(r.fieldErrors).map(([k, msgs]) => `${fieldLabel(k)}（${[...new Set(msgs)].join("、")}）`);
  return `${r.error}：${details.join("；")}`;
}
