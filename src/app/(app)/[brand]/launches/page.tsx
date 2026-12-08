import Image from "next/image";
import Link from "next/link";
import { Shell } from "@/components/shell";
import { BrandSidebar } from "@/components/brand-sidebar";
import { canEdit, getCurrentProfile } from "@/lib/auth";
import { getBrand, getMarkets } from "@/lib/queries/catalog";
import { getLaunchSchedule, getSeriesWindows, groupByMonth, monthlyWindowCounts, windowInMonth, summarizeLaunches } from "@/lib/queries/launches";
import { signMediaUrls } from "@/lib/storage.server";
import { LAUNCH_KIND, LAUNCH_STATUS, badgeClass, formatDay, formatMonth, formatNum, placeholderClass, todayTW, withEffectiveStatus } from "@/lib/labels";
import { SalesButton } from "./sales-modal";
import { launchGaps } from "@/lib/readiness";
import { MarketFilter } from "@/components/market-filter";
import { defaultYear, SeriesTimeline, seriesHref, windowLabel } from "./series-timeline";

type SP = { market?: string; when?: string; month?: string; q?: string; year?: string };

/** 上市排程: 數字卡 + 未來 12 個月長條圖 + 依月份分組列表 */
export default async function LaunchesPage({
  params,
  searchParams,
}: {
  params: Promise<{ brand: string }>;
  searchParams: Promise<SP>;
}) {
  const { brand: slug } = await params;
  const sp = await searchParams;
  const brand = await getBrand(slug);
  const markets = await getMarkets(brand.id);
  // 選「亞太」= 亞太 + 底下所有上市區域、細區域
  const picked = sp.market ? markets.find((m) => m.code === sp.market) : undefined;
  const pickedIds = picked
    ? (() => {
        const ids = new Set([picked.id]);
        let grew = true;
        while (grew) {
          grew = false;
          for (const m of markets) if (m.parent_id && ids.has(m.parent_id) && !ids.has(m.id)) (ids.add(m.id), (grew = true));
        }
        return ids;
      })()
    : undefined;
  const marketCodes = pickedIds ? markets.filter((m) => pickedIds.has(m.id)).map((m) => m.code) : undefined;
  const [schedule, profile, windows] = await Promise.all([
    getLaunchSchedule({ brandSlug: brand.slug, marketCodes, q: sp.q }),
    getCurrentProfile(),
    getSeriesWindows(brand.id),
  ]);
  // 狀態依日期自動推 (上市日到了 → 已上市、結束日過了 → 已結束)
  const all = withEffectiveStatus(schedule);
  const editor = canEdit(profile);

  const today = todayTW();
  const tlYear = /^\d{4}$/.test(sp.year ?? "") ? Number(sp.year) : defaultYear(windows, today);
  // 篩選區域時，時程表只畫那個區域所在的區塊
  const pickedBlock = (() => {
    let cur = picked;
    let guard = 0;
    while (cur?.parent_id && guard++ < 10) cur = markets.find((m) => m.id === cur!.parent_id);
    return cur;
  })();
  const in30 = new Date(Date.parse(`${today}T00:00:00Z`) + 30 * 86400_000).toISOString().slice(0, 10);
  const when = sp.when === "upcoming" || sp.when === "live" || sp.when === "ending" || sp.when === "incomplete" ? sp.when : "all";
  // 即將下架 = 還在賣、結束日在 30 天內
  const isEnding = (r: (typeof all)[number]) => r.status === "live" && Boolean(r.end_date) && r.end_date! <= in30;
  const byWhen = all.filter((r) => {
    if (when === "live") return r.status === "live";
    if (when === "upcoming") return r.status === "planning";
    if (when === "ending") return isEnding(r);
    if (when === "incomplete") return r.status !== "ended" && r.status !== "cancelled" && launchGaps(r).length > 0;
    return true;
  });
  const endingCount = all.filter(isEnding).length;
  const incompleteCount = all.filter((r) => r.status !== "ended" && r.status !== "cancelled" && launchGaps(r).length > 0).length;
  const rows = sp.month ? byWhen.filter((r) => r.launch_month?.startsWith(sp.month!)) : byWhen;

  const summary = summarizeLaunches(all);
  // 長條圖 = 每月上市中的系列檔期 (和甘特圖同一份 series_markets 資料)；
  // 以前算的是品項上市紀錄，只有少數品項排了上市日，所以只有 12 月有數字
  const marketWindows = pickedIds ? windows.filter((w) => pickedIds.has(w.market_id)) : windows;
  const months = monthlyWindowCounts(marketWindows);
  const max = Math.max(1, ...months.map((m) => m.count));
  // 點了月份: 列出這個月上市中的系列檔期和系列底下的品項
  const monthWindows = sp.month ? marketWindows.filter((w) => windowInMonth(w, sp.month!.slice(0, 7))) : [];
  const marketName = (id: string) => markets.find((m) => m.id === id)?.name ?? "";
  const images = await signMediaUrls([
    ...rows.map((r) => r.drink_image_path),
    ...monthWindows.flatMap((w) => w.series.drinks.map((d) => d.image_path)),
  ]);

  const qs = (patch: Partial<SP>) => {
    const merged = { market: sp.market, when, month: sp.month, year: sp.year, ...patch };
    const p = new URLSearchParams();
    if (merged.market) p.set("market", merged.market);
    if (merged.year) p.set("year", merged.year);
    if (merged.when && merged.when !== "all") p.set("when", merged.when);
    if (merged.month) p.set("month", merged.month);
    const s = p.toString();
    return `/${brand.slug}/launches${s ? `?${s}` : ""}`;
  };

  return (
    <Shell brandSlug={brand.slug} tab="launches" sidebar={<BrandSidebar brandSlug={brand.slug} sections={[]} basePath="/launches" />}>
      <div className="kpi-strip">
        <div className="kpi-card hl"><div className="kpi-num">{summary.total}</div><div className="kpi-label">檔期 Launches</div></div>
        <div className="kpi-card"><div className="kpi-num">{summary.next30}</div><div className="kpi-label">30 天內</div></div>
        <div className="kpi-card"><div className="kpi-num">{summary.planning}</div><div className="kpi-label">規劃中</div></div>
        <div className="kpi-card"><div className="kpi-num">{summary.live}</div><div className="kpi-label">已上市 Live</div></div>
        <div className="kpi-card"><div className="kpi-num">{summary.avgMargin === null ? "—" : `${summary.avgMargin}%`}</div><div className="kpi-label">平均毛利率</div></div>
      </div>

      <div className="page-head">
        <div>
          <div className="page-title">上市排程 Launch plan</div>
          <div className="page-sub">{brand.name} · 依上市日期排列</div>
        </div>
        <div className="filter-row">
          <MarketFilter markets={markets} value={sp.market} hrefFor={(code) => qs({ market: code })} />
          <a href={`/export/launches?${new URLSearchParams({ brand: brand.slug, ...(sp.market ? { market: sp.market } : {}) })}`} className="btn sm ghost" download>匯出 Excel</a>
        </div>
      </div>

      <div className="filter-row" style={{ marginBottom: 16 }}>
        <Link href={qs({ when: "all" })} className={`filter-pill ${when === "all" ? "on" : ""}`}>全部時段</Link>
        <Link href={qs({ when: "upcoming" })} className={`filter-pill ${when === "upcoming" ? "on" : ""}`}>即將上市</Link>
        <Link href={qs({ when: "live" })} className={`filter-pill ${when === "live" ? "on" : ""}`}>已上市</Link>
        <Link href={qs({ when: "ending" })} className={`filter-pill ${when === "ending" ? "on" : ""}`}>即將下架（30 天內）{endingCount ? ` ${endingCount}` : ""}</Link>
        <Link href={qs({ when: "incomplete" })} className={`filter-pill ${when === "incomplete" ? "on" : ""}`}>資料不完整{incompleteCount ? ` ${incompleteCount}` : ""}</Link>
        {sp.month && <Link href={qs({ month: undefined })} className="filter-pill on">{formatMonth(sp.month)} ✕</Link>}
      </div>

      {(windows.length > 0 || editor) && (
        <SeriesTimeline
          rows={windows}
          markets={markets}
          year={tlYear}
          today={today}
          onlyBlockId={pickedBlock?.id}
          editor={editor}
          yearHref={(y) => qs({ year: String(y) })}
          brandSlug={brand.slug}
        />
      )}

      <div className="bar-chart-wrap">
        <div className="bar-chart-title">
          <span>未來 12 個月系列檔期數 · Launches per month（上市期間內每個月都算，點月份看該月系列與品項）</span>
        </div>
        <div className="bar-chart">
          {months.map((m) => (
            <Link
              key={m.month}
              href={qs({ month: sp.month === m.month ? undefined : m.month })}
              className={`bar-col ${sp.month && sp.month !== m.month ? "dim" : ""}`}
              title={`${formatMonth(m.month)}：${m.count} 檔${m.names.length ? `（${m.names.join("、")}）` : ""}`}
            >
              <span className="bar-num">{m.count || ""}</span>
              <span className="bar-wrap">
                <span className={`bar ${m.count ? "" : "zero"}`} style={{ height: m.count ? `${(m.count / max) * 100}%` : 3 }} />
              </span>
              <span className="bar-label">{m.month.endsWith("-01") ? `${m.month.slice(2, 4)}/1月` : `${Number(m.month.slice(5))}月`}</span>
            </Link>
          ))}
        </div>
      </div>

      {monthWindows.length > 0 && (
        <div className="sched-group">
          <div className="sched-month-label">
            {formatMonth(sp.month!)} 上市中的系列檔期 — {monthWindows.length} 檔
          </div>
          {monthWindows.map((w) => (
            <div key={`${w.series.id}-${w.market_id}`} className="sched-series">
              <div className="sched-series-head">
                <Link href={seriesHref(brand.slug, w)} className="sched-name">{w.series.name}</Link>
                <span className="sched-tag">{marketName(w.market_id)}</span>
                <span className="sched-tag">{windowLabel(w.start_date, w.end_date)}</span>
                {w.note && <span className="muted">{w.note}</span>}
                {editor && <Link href={`/edit/series/${w.series.id}#markets`} className="acc-edit">編輯</Link>}
              </div>
              <div className="acc-items-scroll">
                {[...w.series.drinks].sort((a, b) => a.sort_order - b.sort_order).map((d) => (
                  <Link key={d.id} href={`/drinks/${d.id}`} className="item-card">
                    {d.image_path && images[d.image_path] ? (
                      <Image className="item-img" src={images[d.image_path]} alt={d.name} width={160} height={100} />
                    ) : (
                      <div className={`item-img ${placeholderClass(d.id)}`}>{d.name.slice(0, 1)}</div>
                    )}
                    <div className="item-info">
                      <div className="item-name">{d.name}</div>
                      <div className="item-flavor">{d.flavor || d.mouthfeel || "尚未填寫介紹"}</div>
                    </div>
                  </Link>
                ))}
                {w.series.drinks.length === 0 && <div className="acc-empty">這個系列還沒有品項</div>}
              </div>
            </div>
          ))}
        </div>
      )}

      {rows.length > 0 && monthWindows.length > 0 && <div className="sched-month-label" style={{ marginTop: 8 }}>已排上市日的品項</div>}

      {rows.length === 0 && monthWindows.length === 0 && <div className="empty-state">沒有符合條件的檔期{editor ? "。到品項的編輯頁可以新增上市紀錄。" : ""}</div>}

      {groupByMonth(rows).map((g) => (
        <div key={g.month} className="sched-group">
          <div className="sched-month-label">
            {g.month === "unscheduled" ? "日期未定" : formatMonth(g.month)} — {g.items.length} 檔
          </div>
          {g.items.map((r) => {
            const day = r.launch_date ? formatDay(r.launch_date) : null;
            const subtitle = `${r.series_name} · ${r.market_name}${r.kind === "export" ? " 出口" : ""}`;
            return (
              <div key={r.launch_id} className="sched-item">
                <div className="sched-date">
                  <div className="sched-day">{day?.md ?? "—"}</div>
                  <div className="sched-dow">{day?.dow ?? "未定"}</div>
                </div>
                {r.drink_image_path && images[r.drink_image_path] ? (
                                    <Image className="sched-thumb" src={images[r.drink_image_path]} alt="" width={52} height={52} />
                ) : (
                  <div className={`sched-thumb ${placeholderClass(r.drink_id!)}`}>{r.drink_name?.slice(0, 1)}</div>
                )}
                <div className="sched-info">
                  <Link href={`/drinks/${r.drink_id}`} className="sched-name">{r.drink_name}</Link>
                  <div className="sched-name-en">{r.series_name}{r.campaign ? ` · ${r.campaign}` : ""}</div>
                  <div className="sched-tags">
                    <span className="sched-tag brand">{r.brand_name}</span>
                    <span className="sched-tag">{r.market_name}</span>
                    {r.kind === "export" && <span className="sched-tag export">{LAUNCH_KIND.export}</span>}
                    {r.end_date ? <span className={`sched-tag ${isEnding(r) ? "export" : ""}`}>至 {r.end_date.replaceAll("-", "/")}</span> : r.status === "live" ? <span className="sched-tag">常態</span> : null}
                  </div>
                  {r.status !== "ended" && r.status !== "cancelled" && launchGaps(r).length > 0 && (
                    <div className="sched-gaps">缺：{launchGaps(r).join("、")}</div>
                  )}
                  {(r.cups_30 !== null || r.cups_60 !== null) && (
                    <div className="sched-sales">
                      30 天 <strong>{formatNum(r.cups_30)}</strong> 杯{r.share_30 !== null && ` (${r.share_30}%)`}　
                      60 天 <strong>{formatNum(r.cups_60)}</strong> 杯{r.share_60 !== null && ` (${r.share_60}%)`}
                    </div>
                  )}
                </div>
                <div className="sched-right">
                  <div className="sched-pricing">
                    定價 <b>{r.price !== null ? `${r.currency ?? ""} ${formatNum(r.price)}` : "—"}</b>
                    {r.margin_pct !== null && <div>毛利率 {r.margin_pct}%</div>}
                  </div>
                  <span className={`status-badge ${badgeClass(r.status!)}`}>{LAUNCH_STATUS[r.status!]}</span>
                  {editor && (
                    <div style={{ display: "flex", gap: 6 }}>
                      <Link href={`/edit/drinks/${r.drink_id}#launches`} className="btn sm">編輯</Link>
                      {(r.status === "live" || r.status === "ended") && (
                        <SalesButton
                          launchId={r.launch_id!}
                          title={`${r.drink_name}`}
                          subtitle={subtitle}
                          initial={{
                            cups30: r.cups_30, share30: r.share_30, cups60: r.cups_60, share60: r.share_60,
                            price: r.price, cost: r.cost,
                          }}
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ))}
    </Shell>
  );
}
