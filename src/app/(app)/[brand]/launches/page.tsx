import { getBrand } from "@/lib/queries/catalog";
import {
  getLaunchSchedule,
  groupByMonth,
  monthlyCounts,
  summarizeLaunches,
} from "@/lib/queries/launches";

/** 上市排程: 數字卡 + 月份 bar chart + 依月份分組列表 */
export default async function LaunchesPage({
  params,
  searchParams,
}: {
  params: Promise<{ brand: string }>;
  searchParams: Promise<{ market?: string; q?: string }>;
}) {
  const { brand: slug } = await params;
  const { market, q } = await searchParams;
  const brand = await getBrand(slug);

  const rows = await getLaunchSchedule({ brandSlug: brand.slug, marketCode: market, q });
  const summary = summarizeLaunches(rows);
  const months = monthlyCounts(rows);
  const max = Math.max(1, ...months.map((m) => m.count));

  return (
    <main className="container" style={{ display: "grid", gap: 16, paddingBottom: 48 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12 }}>
        <Stat n={summary.total} label="檔期" />
        <Stat n={summary.next30} label="30 天內" />
        <Stat n={summary.planning} label="規劃中" />
        <Stat n={summary.live} label="已上市" />
        <Stat n={summary.avgMargin === null ? "—" : `${summary.avgMargin}%`} label="平均毛利率" />
      </div>

      <div className="card" style={{ display: "flex", alignItems: "flex-end", gap: 8, height: 160 }}>
        {months.map((m) => (
          <div key={m.month} style={{ flex: 1, textAlign: "center", fontSize: 12 }}>
            <div>{m.count || ""}</div>
            <div style={{ height: (m.count / max) * 100, background: "var(--accent)", borderRadius: 2 }} />
            <div className="muted">{Number(m.month.slice(5))}月</div>
          </div>
        ))}
      </div>

      {groupByMonth(rows).map((g) => (
        <section key={g.month}>
          <h4>{g.month === "unscheduled" ? "未排日期" : `${g.month.slice(0, 4)} 年 ${Number(g.month.slice(5))} 月`} — {g.items.length} 檔</h4>
          <table>
            <tbody>
              {g.items.map((r) => (
                <tr key={r.launch_id}>
                  <td>{r.launch_date ?? "—"}</td>
                  <td>{r.drink_name}<div className="muted">{r.series_name}</div></td>
                  <td>{r.market_name}</td>
                  <td>{r.status}</td>
                  <td>30 天 {r.cups_30 ?? "—"} 杯 / 60 天 {r.cups_60 ?? "—"} 杯</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
    </main>
  );
}

function Stat({ n, label }: { n: number | string; label: string }) {
  return (
    <div className="card">
      <div style={{ fontSize: 28, fontWeight: 600 }}>{n}</div>
      <div className="muted">{label}</div>
    </div>
  );
}
