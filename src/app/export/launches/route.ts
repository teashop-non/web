import { getCurrentProfile } from "@/lib/auth";
import { getBrands, getMarkets } from "@/lib/queries/catalog";
import { getLaunchSchedule } from "@/lib/queries/launches";
import { LAUNCH_KIND, LAUNCH_STATUS, todayTW, withEffectiveStatus } from "@/lib/labels";
import { csvResponse, toCsv } from "@/lib/csv";

/** 上市排程匯出 Excel (CSV)。?brand= 品牌、?market= 區域 (含底下的細區域) */
export async function GET(req: Request) {
  if (!(await getCurrentProfile())) return new Response("請先登入", { status: 401 });
  const url = new URL(req.url);
  const brands = await getBrands();
  const brand = brands.find((b) => b.slug === url.searchParams.get("brand")) ?? brands[0];
  const markets = await getMarkets(brand.id);
  const picked = markets.find((m) => m.code === url.searchParams.get("market"));
  let marketCodes: string[] | undefined;
  if (picked) {
    const ids = new Set([picked.id]);
    let grew = true;
    while (grew) {
      grew = false;
      for (const m of markets) if (m.parent_id && ids.has(m.parent_id) && !ids.has(m.id)) (ids.add(m.id), (grew = true));
    }
    marketCodes = markets.filter((m) => ids.has(m.id)).map((m) => m.code);
  }
  const rows = withEffectiveStatus(await getLaunchSchedule({ brandSlug: brand.slug, marketCodes }));
  const csv = toCsv(
    ["上市日", "結束日", "狀態", "類型", "上市區域", "系列", "品項", "研發編號", "檔期 / 活動", "幣別", "定價", "成本", "毛利率 %", "30 天杯數", "30 天佔比 %", "60 天杯數", "60 天佔比 %"],
    rows.map((r) => [
      r.launch_date,
      r.end_date ?? (r.status === "live" ? "常態" : ""),
      r.status ? LAUNCH_STATUS[r.status] : "",
      r.kind ? LAUNCH_KIND[r.kind] : "",
      r.market_name,
      r.series_name,
      r.drink_name,
      r.drink_code,
      r.campaign,
      r.currency,
      r.price,
      r.cost,
      r.margin_pct,
      r.cups_30,
      r.share_30,
      r.cups_60,
      r.share_60,
    ]),
  );
  return csvResponse(`上市排程_${brand.name}${picked ? `_${picked.name}` : ""}_${todayTW()}.csv`, csv);
}
