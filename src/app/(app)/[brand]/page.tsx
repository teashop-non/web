import Image from "next/image";
import Link from "next/link";
import { Shell } from "@/components/shell";
import { BrandSidebar } from "@/components/brand-sidebar";
import { MarketFilter } from "@/components/market-filter";
import { canEdit, getCurrentProfile } from "@/lib/auth";
import { getBrandCatalog } from "@/lib/queries/catalog";
import { signMediaUrls } from "@/lib/storage.server";
import { flattenMarkets, withAncestors } from "@/lib/markets";
import { ORIGIN_TYPE, badgeClass, displayStatus, formatNum, placeholderClass } from "@/lib/labels";

type SP = { section?: string; status?: string; market?: string; open?: string };

/** 產品瀏覽: 數字卡 + 分區的系列折疊列 + 展開看品項卡片 */
export default async function CatalogPage({
  params,
  searchParams,
}: {
  params: Promise<{ brand: string }>;
  searchParams: Promise<SP>;
}) {
  const { brand: slug } = await params;
  const sp = await searchParams;
  const [{ brand, sections, markets }, profile] = await Promise.all([getBrandCatalog(slug), getCurrentProfile()]);
  const editor = canEdit(profile);

  const orderedMarkets = flattenMarkets(markets);

  // ---------- 每個系列的摘要
  const enriched = sections.map((sec) => ({
    ...sec,
    series: sec.series.map((s) => {
      const launches = s.drinks.flatMap((d) => d.launches).filter((l) => l.status !== "cancelled");
      const st = displayStatus(s.status, launches);
      const isLive = st.key === "live";
      const dates = launches.map((l) => l.launch_date).filter((d): d is string => Boolean(d)).sort();
      const sum = (days: number) =>
        launches.reduce((acc, l) => acc + (l.sales_stats.find((x) => x.period_days === days)?.cups ?? 0), 0);
      return {
        ...s,
        launches,
        isLive,
        statusKey: st.key,
        statusLabel: st.label,
        // 上市區域 = 系列直接勾的 + 品項上市紀錄的
        marketIds: [...new Set([...s.series_markets.map((m) => m.market_id), ...launches.map((l) => l.market_id)])],
        time: dates[0] ? dates[0].slice(0, 7).replace("-", ".") : s.okr_year ? String(s.okr_year) : "—",
        cups30: sum(30),
        cups60: sum(60),
      };
    }).map((s) => ({
      ...s,
      marketNames: orderedMarkets
        .filter((m) => s.marketIds.includes(m.id))
        .map((m) => m.name),
      // 篩選用: 自己 + 所有上層 (選「亞太」時，勾新加坡的也算)
      marketScope: withAncestors(markets, s.marketIds),
    })),
  }));

  // ---------- KPI (整個品牌)
  const allSeries = enriched.flatMap((s) => s.series);
  const allLaunches = allSeries.flatMap((s) => s.launches);
  const margins = allLaunches
    .filter((l) => l.price && l.cost !== null)
    .map((l) => ((l.price! - l.cost!) / l.price!) * 100);
  const kpi = {
    series: allSeries.length,
    drinks: allSeries.reduce((a, s) => a + s.drinks.length, 0),
    dev: allSeries.filter((s) => s.statusKey === "developing").length,
    live: allSeries.filter((s) => s.isLive).length,
    margin: margins.length ? `${(margins.reduce((a, b) => a + b, 0) / margins.length).toFixed(1)}%` : "—",
  };

  // ---------- 目前分區 + 篩選
  const section = enriched.find((s) => s.slug === sp.section) ?? enriched[0];
  const statusFilter = sp.status === "dev" || sp.status === "live" || sp.status === "archived" ? sp.status : "all";
  const filterMarket = sp.market ? markets.find((m) => m.code === sp.market) : undefined;
  type Row = (typeof enriched)[number]["series"][number];
  // 系列勾的區域在篩選區域底下，或系列勾的是篩選區域的上層 (例如勾「整個亞太」、篩新加坡)
  const inMarket = (s: Row, m: (typeof markets)[number]) => {
    const up = withAncestors(markets, [m.id]);
    return s.marketScope.has(m.id) || s.marketIds.some((id) => up.has(id));
  };
  const rows = (section?.series ?? []).filter((s) => {
    if (statusFilter === "dev" && s.statusKey !== "developing") return false;
    if (statusFilter === "live" && !s.isLive) return false;
    if (statusFilter === "archived" && s.statusKey !== "archived") return false;
    if (filterMarket && !inMarket(s, filterMarket)) return false;
    return true;
  });

  const images = await signMediaUrls(rows.flatMap((s) => s.drinks.map((d) => d.image_path)));
  const qs = (patch: Partial<SP>) => {
    const p = new URLSearchParams();
    const merged = { section: section?.slug, status: statusFilter, market: sp.market, ...patch };
    if (merged.section) p.set("section", merged.section);
    if (merged.status && merged.status !== "all") p.set("status", merged.status);
    if (merged.market) p.set("market", merged.market);
    const s = p.toString();
    return `/${brand.slug}${s ? `?${s}` : ""}`;
  };

  const sidebarSections = enriched.map((s) => ({ slug: s.slug, name: s.name, count: s.series.length }));

  // 只有一個分區的品牌 (喫茶小舖)：左側改成「全部 + 最上層上市區域」(直營店 / 加盟店)。
  // 資料共用一份，依系列勾的上市區域顯示；兩邊都賣的系列兩邊都看得到。
  const channelMode = enriched.length === 1;
  const channels = channelMode
    ? flattenMarkets(markets)
        .filter((m) => m.depth === 0 && m.is_active !== false)
        .map((m) => ({ code: m.code, name: m.name, count: enriched[0].series.filter((s) => inMarket(s, m)).length }))
    : [];
  const pageTitle = channelMode && filterMarket ? filterMarket.name : section?.name ?? brand.name;

  return (
    <Shell
      brandSlug={brand.slug}
      tab="products"
      sidebar={
        channelMode ? (
          <BrandSidebar
            brandSlug={brand.slug}
            sections={[
              { slug: "", name: "全部", count: enriched[0].series.length, href: qs({ market: "" }) },
              ...channels.map((c) => ({ slug: c.code, name: c.name, count: c.count, href: qs({ market: c.code }) })),
            ]}
            activeSection={filterMarket?.code ?? ""}
          />
        ) : (
          <BrandSidebar brandSlug={brand.slug} sections={sidebarSections} activeSection={section?.slug} />
        )
      }
    >
      <div className="kpi-strip">
        <div className="kpi-card hl">
          <div className="kpi-num">{kpi.series}</div>
          <div className="kpi-label">總系列數</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-num">{kpi.drinks}</div>
          <div className="kpi-label">總品項數</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-num">{kpi.dev}</div>
          <div className="kpi-label">研發中</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-num">{kpi.live}</div>
          <div className="kpi-label">已上市 Live</div>
        </div>
        <div className="kpi-card">
          <div className="kpi-num">{kpi.margin}</div>
          <div className="kpi-label">平均毛利率</div>
        </div>
      </div>

      {/* 手機版: 分區用橫向按鈕 */}
      <div className="mobile-sections">
        {channelMode ? (
          <>
            <Link href={qs({ market: "" })} className={`filter-pill ${!filterMarket ? "on" : ""}`}>
              全部 {enriched[0].series.length}
            </Link>
            {channels.map((c) => (
              <Link key={c.code} href={qs({ market: c.code })} className={`filter-pill ${c.code === filterMarket?.code ? "on" : ""}`}>
                {c.name} {c.count}
              </Link>
            ))}
          </>
        ) : (
          enriched.map((s) => (
            <Link key={s.slug} href={qs({ section: s.slug })} className={`filter-pill ${s.slug === section?.slug ? "on" : ""}`}>
              {s.name} {s.series.length}
            </Link>
          ))
        )}
      </div>

      <div className="page-head">
        <div>
          <div className="page-title">{pageTitle}</div>
          <div className="page-sub">{brand.name} · 點一個系列展開看品項細節</div>
        </div>
        <div className="filter-row">
          <MarketFilter markets={markets} value={sp.market} hrefFor={(code) => qs({ market: code })} />
          <a href={`/export/recipes?brand=${brand.slug}`} className="btn sm ghost" download title="這個品牌所有現行劑量表">匯出劑量表</a>
          {editor && section && (
            <Link href={`/edit/series/new?brand=${brand.slug}&section=${section.slug}`} className="btn primary sm">
              ＋ 新增系列
            </Link>
          )}
        </div>
      </div>

      <div className="filter-row" style={{ marginBottom: 16 }}>
        <Link href={qs({ status: "all" })} className={`filter-pill ${statusFilter === "all" ? "on" : ""}`}>全部狀態</Link>
        <Link href={qs({ status: "dev" })} className={`filter-pill ${statusFilter === "dev" ? "on" : ""}`}>研發中</Link>
        <Link href={qs({ status: "live" })} className={`filter-pill ${statusFilter === "live" ? "on" : ""}`}>已上市</Link>
        <Link href={qs({ status: "archived" })} className={`filter-pill ${statusFilter === "archived" ? "on" : ""}`}>已下架</Link>
      </div>

      {rows.length === 0 ? (
        <div className="empty-state">{section?.series.length ? "沒有符合篩選的系列" : "這個分區還沒有系列"}</div>
      ) : (
        <div className="accordion-group">
          <div className="acc-grid acc-col-heads">
            <span />
            <span className="col-head">系列名稱</span>
            <span className="col-head hide-sm">上市區域</span>
            <span className="col-head">狀態</span>
            <span className="col-head r">品項</span>
            <span className="col-head r hide-sm">時間</span>
            <span className="hide-sm" />
          </div>

          {rows.map((s) => (
            <details key={s.id} id={`s-${s.id}`} className="acc-row" open={sp.open === s.id}>
              <summary className="acc-grid">
                <span className="acc-chevron">▶</span>
                <span className="acc-name">
                  {s.name}
                  {s.theme_tag && <Link href={`/themes?brand=${brand.slug}&tag=${encodeURIComponent(s.theme_tag)}`} title="看同主題的系列並排比較"><small>#{s.theme_tag}</small></Link>}
                </span>
                <span className="m-tags hide-sm">
                  {s.marketNames.length ? s.marketNames.map((m) => <span key={m} className="m-tag">{m}</span>) : <span className="muted">—</span>}
                </span>
                <span><span className={`status-badge ${badgeClass(s.statusKey)}`}>{s.statusLabel}</span></span>
                <span className="acc-col r">{s.drinks.length}</span>
                <span className="acc-col r hide-sm">{s.time}</span>
                <span className="hide-sm">
                  {editor && <Link href={`/edit/series/${s.id}`} className="acc-edit">編輯</Link>}
                </span>
              </summary>

              <div className="acc-body">
                <div className="acc-items-scroll">
                  {s.drinks.map((d) => (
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
                  {editor && (
                    <Link href={`/edit/drinks/new?series=${s.id}`} className="item-card add">＋ 新增品項</Link>
                  )}
                  {!editor && s.drinks.length === 0 && <div className="acc-empty">還沒有品項</div>}
                </div>
                <div className="acc-detail-row">
                  <div className="acc-detail-block">
                    <div className="block-label">緣由</div>
                    <div className="block-text">
                      {s.origin_type ? <strong>{ORIGIN_TYPE[s.origin_type]}</strong> : null}
                      {s.origin_type && s.origin_note ? "　" : null}
                      {s.origin_note || (s.origin_type ? "" : "—")}
                    </div>
                  </div>
                  <div className="acc-detail-block">
                    <div className="block-label">製作注意</div>
                    <div className="block-text">{s.common_notes || "—"}</div>
                  </div>
                  <div className="acc-detail-block">
                    <div className="block-label">銷量（各區域合計）</div>
                    <div className="block-text">
                      {s.cups30 || s.cups60 ? (
                        <>
                          30 天：<strong>{formatNum(s.cups30)}</strong> 杯
                          <br />
                          60 天：<strong>{formatNum(s.cups60)}</strong> 杯
                        </>
                      ) : s.isLive ? (
                        "已上市，尚未填銷量"
                      ) : (
                        "尚未上市"
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </details>
          ))}
        </div>
      )}
    </Shell>
  );
}
