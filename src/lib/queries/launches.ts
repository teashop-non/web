import "server-only";
import { cachedQuery } from "@/lib/queries/cache";
import type { Database } from "@/lib/database.types";

export type LaunchRow = Database["public"]["Views"]["launch_schedule"]["Row"];
type LaunchStatus = Database["public"]["Enums"]["launch_status"];

export type LaunchFilters = {
  brandSlug?: string;
  /** 上市區域代碼 (含底下的細區域，呼叫端先展開) */
  marketCodes?: string[];
  status?: LaunchStatus;
  /** YYYY-MM-DD，含 */
  from?: string;
  /** YYYY-MM-DD，不含 */
  to?: string;
  /** 搜尋品名 / 研發編號 / 檔期 */
  q?: string;
};

/** 上市排程列表 (依上市日排序，未排日期的放最後) */
export const getLaunchSchedule = cachedQuery("launch-schedule", async (supabase, filters: LaunchFilters = {}): Promise<LaunchRow[]> => {
  let query = supabase
    .from("launch_schedule")
    .select("*")
    .order("launch_date", { ascending: true, nullsFirst: false });

  if (filters.brandSlug) query = query.eq("brand_slug", filters.brandSlug);
  if (filters.marketCodes?.length) query = query.in("market_code", filters.marketCodes);
  if (filters.status) query = query.eq("status", filters.status);
  if (filters.from) query = query.gte("launch_date", filters.from);
  if (filters.to) query = query.lt("launch_date", filters.to);
  if (filters.q) {
    const q = filters.q.replace(/[%,()]/g, " ").trim();
    if (q) query = query.or(`drink_name.ilike.%${q}%,drink_code.ilike.%${q}%,campaign.ilike.%${q}%`);
  }

  const { data, error } = await query;
  if (error) throw error;
  return data;
});

/** 頂部數字卡: 檔期數 / 30 天內 / 規劃中 / 已上市 / 平均毛利率 */
export function summarizeLaunches(rows: LaunchRow[], today = new Date()) {
  const t = today.toISOString().slice(0, 10);
  const in30 = new Date(today.getTime() + 30 * 86400_000).toISOString().slice(0, 10);
  const margins = rows.map((r) => r.margin_pct).filter((m): m is number => m !== null);

  return {
    total: rows.length,
    next30: rows.filter((r) => r.launch_date && r.launch_date >= t && r.launch_date <= in30).length,
    planning: rows.filter((r) => r.status === "planning").length,
    live: rows.filter((r) => r.status === "live").length,
    avgMargin: margins.length ? Math.round((margins.reduce((a, b) => a + b, 0) / margins.length) * 10) / 10 : null,
  };
}

/** 檔期有沒有碰到這個月 (YYYY-MM)。只有開始日 = 只算開始那個月；只有結束日 = 結束之前都算 */
export function windowInMonth(w: { start_date: string | null; end_date: string | null }, month: string) {
  if (!w.start_date && !w.end_date) return false;
  const s = w.start_date?.slice(0, 7) ?? "0000-00";
  const e = w.end_date?.slice(0, 7) ?? s;
  return s <= month && month <= e;
}

/**
 * bar chart: 從本月起 N 個月，每月「上市中」的系列檔期數 (series_markets 開始～結束日)。
 * 例如 2–4 月的檔期，2、3、4 月各算一檔。和上面的甘特圖同一份資料。
 */
export function monthlyWindowCounts(
  windows: { start_date: string | null; end_date: string | null; series: { name: string } }[],
  months = 12,
  start = new Date(),
) {
  const buckets: { month: string; count: number; names: string[] }[] = [];
  for (let i = 0; i < months; i++) {
    const d = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + i, 1));
    const month = d.toISOString().slice(0, 7);
    const hits = windows.filter((w) => windowInMonth(w, month));
    buckets.push({ month, count: hits.length, names: [...new Set(hits.map((w) => w.series.name))] });
  }
  return buckets;
}

/** 依月份分組，給列表的「2026 年 11 月 — 1 檔」標題用 */
export function groupByMonth(rows: LaunchRow[]) {
  const groups = new Map<string, LaunchRow[]>();
  for (const r of rows) {
    const key = r.launch_month?.slice(0, 7) ?? "unscheduled";
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(r);
  }
  return [...groups].map(([month, items]) => ({ month, items }));
}

/** 系列在各上市區域的檔期 (series_markets 有填開始或結束日的)，上市排程頁的時程表用 */
export const getSeriesWindows = cachedQuery("series-windows", async (supabase, brandId: string) => {
  const { data, error } = await supabase
    .from("series_markets")
    .select("market_id, start_date, end_date, note, series!inner ( id, name, theme_tag, sections!inner ( brand_id, name, slug ), drinks ( id, name, image_path, flavor, mouthfeel, sort_order ) )")
    .eq("series.sections.brand_id", brandId)
    .or("start_date.not.is.null,end_date.not.is.null")
    .order("start_date", { ascending: true, nullsFirst: true });
  if (error) throw error;
  return data;
});
export type SeriesWindow = Awaited<ReturnType<typeof getSeriesWindows>>[number];
