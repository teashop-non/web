import Image from "next/image";
import Link from "next/link";
import { Shell } from "@/components/shell";
import { BackLink } from "@/components/back-link";
import { canEdit, getCurrentProfile } from "@/lib/auth";
import { getDrinkDetail, getMarkets, getSweetnessLevels } from "@/lib/queries/catalog";
import { flattenMarkets } from "@/lib/markets";
import { signMediaUrls } from "@/lib/storage.server";
import { SeriesSalesStore } from "@/components/series-sales-store";
import { drinkGaps } from "@/lib/readiness";
import {
  ASSET_KIND,
  CUP_SIZE,
  LAUNCH_KIND,
  LAUNCH_STATUS,
  ORIGIN_TYPE,
  displayStatus,
  effectiveLaunchStatus,
  SERVE_TEMP,
  badgeClass,
  formatNum,
  placeholderClass,
} from "@/lib/labels";

/** 品項完整頁 (瀏覽) */
export default async function DrinkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ drink, currentRecipes, pastRecipes, mainIngredients }, profile] = await Promise.all([
    getDrinkDetail(id),
    getCurrentProfile(),
  ]);
  const series = drink.series;
  const brand = series.sections.brands;
  const [urls, levels, markets] = await Promise.all([
    signMediaUrls([drink.image_path, ...drink.assets.map((a) => a.storage_path)]),
    getSweetnessLevels(brand.id),
    getMarkets(brand.id),
  ]);
  // 上市區域 = 系列勾的 + 這個品項上市紀錄的 (和產品列表的算法一樣)
  const marketIds = new Set([
    ...series.series_markets.map((m) => m.market_id),
    ...drink.launches.filter((l) => l.status !== "cancelled").map((l) => l.market_id),
  ]);
  const seriesMarkets = flattenMarkets(markets).filter((m) => marketIds.has(m.id));
  const editor = canEdit(profile);
  const st = displayStatus(drink.status, drink.launches);
  // 上市前檢查: 已下架的就不提醒了
  const gaps =
    st.key === "archived"
      ? []
      : drinkGaps({
          ...drink,
          hasRecipe: currentRecipes.length > 0,
          hasMainIngredient: mainIngredients.length > 0,
          launches: drink.launches,
        });

  return (
    <Shell brandSlug={brand.slug} tab="products">
      <BackLink href={`/${brand.slug}?section=${series.sections.slug}`} label={series.sections.name} />
      <div className="crumbs">
        <Link href={`/${brand.slug}`}>{brand.name}</Link> /{" "}
        <Link href={`/${brand.slug}?section=${series.sections.slug}`}>{series.sections.name}</Link> / {series.name} / {drink.name}
      </div>

      <div className="detail-hero">
        {drink.image_path && urls[drink.image_path] ? (
                    <Image
            className="detail-hero-img"
            src={urls[drink.image_path]}
            alt={drink.name}
            width={220}
            height={220}
            sizes="(max-width: 768px) 100vw, 220px"
            priority
          />
        ) : (
          <div className={`detail-hero-img ${placeholderClass(drink.id)}`}>{drink.name.slice(0, 1)}</div>
        )}
        <div style={{ flex: 1, minWidth: 240 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <h1 style={{ fontSize: "1.8462rem", lineHeight: 1.3 }}>{drink.name}</h1>
            <span className={`status-badge ${badgeClass(st.key)}`}>{st.label}</span>
            <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
              {currentRecipes.length > 0 && <a href={`/export/recipes?drink=${drink.id}`} className="btn sm ghost" download>匯出劑量表</a>}
              {editor && <Link href={`/edit/drinks/${drink.id}`} className="btn sm">編輯</Link>}
            </span>
          </div>
          {drink.name_en && <div className="muted" style={{ fontSize: "1.0769rem" }}>{drink.name_en}</div>}
          <div className="muted" style={{ margin: "4px 0 14px" }}>
            {series.name}
            {drink.code && ` · ${drink.code}`}
            {series.origin_type && ` · 緣由：${ORIGIN_TYPE[series.origin_type]}`}
            {series.origin_note && `（${series.origin_note}）`}
          </div>
          {seriesMarkets.length > 0 && (
            <div className="m-tags" style={{ margin: "-6px 0 14px" }}>
              <span className="muted">上市區域</span>
              {seriesMarkets.map((m) => <span key={m.id} className="m-tag">{m.name}</span>)}
            </div>
          )}
          {drink.pitch ? (
            <div className="pitch">
              <div className="block-label">30 秒話術</div>
              {drink.pitch}
              {drink.pitch_en && <div className="muted" style={{ marginTop: 6, fontSize: "1rem" }}>{drink.pitch_en}</div>}
            </div>
          ) : (
            <div className="muted">尚未填寫 30 秒話術</div>
          )}
        </div>
      </div>

      {gaps.length > 0 && (
        <div className="gap-box">
          <b>上市前還缺 {gaps.length} 項：</b>
          {gaps.map((g) =>
            editor ? (
              <Link key={g.key} href={`/edit/drinks/${drink.id}#${g.anchor}`} className="gap-chip">{g.label}</Link>
            ) : (
              <span key={g.key} className="gap-chip">{g.label}</span>
            ),
          )}
        </div>
      )}

      <div className="detail-grid" style={{ marginBottom: 16 }}>
        <div className="detail-cell"><div className="block-label">風味</div><div className="block-text">{drink.flavor || "—"}</div></div>
        <div className="detail-cell"><div className="block-label">口感</div><div className="block-text">{drink.mouthfeel || "—"}</div></div>
        <div className="detail-cell"><div className="block-label">視覺</div><div className="block-text">{drink.visual || "—"}</div></div>
      </div>

      {(series.common_notes || drink.prep_notes) && (
        <div className="form-section">
          <div className="form-section-title">製作特別注意事項</div>
          {series.common_notes && <div className="block-text" style={{ marginBottom: 6 }}><strong>系列共通：</strong>{series.common_notes}</div>}
          {drink.prep_notes && <div className="block-text"><strong>這個品項：</strong>{drink.prep_notes}</div>}
        </div>
      )}

      <div className="form-section">
        <div className="form-section-title">主要原物料</div>
        {mainIngredients.length ? (
          <div className="ing-chips">
            {mainIngredients.map((m) => (
              <Link key={m.ingredient_id} href={`/ingredients?brand=${brand.slug}&id=${m.ingredient_id}`} className="ing-chip">
                {m.ingredient_name}
                {m.origin && <small>{m.origin}</small>}
              </Link>
            ))}
          </div>
        ) : (
          <div className="form-hint">在劑量表把原料勾成「主要」，就會自動列在這裡。</div>
        )}
      </div>

      {currentRecipes.length === 0 && (
        <div className="form-section"><div className="form-section-title">劑量表</div><div className="form-hint">還沒有劑量表。</div></div>
      )}
      {currentRecipes.map((r) => (
        <div key={r.id} className="form-section">
          <div className="form-section-title">
            <span>
              劑量表 — {CUP_SIZE[r.cup_size]}
              {r.temp !== "any" && ` ${SERVE_TEMP[r.temp]}`}
              {r.region ? ` · ${r.region.name}調整版` : markets.length && currentRecipes.some((x) => x.market_id) ? " · 標準" : ""} · v{r.version}
              {r.effective_date && ` · ${r.effective_date} 生效`}
            </span>
            {pastRecipes.some((p) => p.cup_size === r.cup_size && p.temp === r.temp && p.market_id === r.market_id) && <span className="muted">有舊版本</span>}
          </div>
          {(r.tea || r.tea_grams || r.water_ml || r.water_temp_c || r.steep_seconds || r.brew_notes) && (
            <div className="brew">
              <span>淬茶：<b>{r.tea?.name ?? "—"}</b></span>
              <span>茶葉 <b>{r.tea_grams ?? "—"}</b> g</span>
              <span>水 <b>{r.water_ml ?? "—"}</b> ml</span>
              <span>水溫 <b>{r.water_temp_c ?? "—"}</b> °C</span>
              <span>浸泡 <b>{r.steep_seconds ? `${Math.floor(r.steep_seconds / 60)}′${String(r.steep_seconds % 60).padStart(2, "0")}″` : "—"}</b></span>
              {r.brew_notes && <span>{r.brew_notes}</span>}
            </div>
          )}
          {r.recipe_sweetness.length > 0 && (
            <div className="brew">
              <span>糖：<b>{r.sugar?.name ?? "—"}</b></span>
              {levels
                .filter((l) => r.recipe_sweetness.some((sw) => sw.level_id === l.id))
                .map((l) => {
                  const sw = r.recipe_sweetness.find((x) => x.level_id === l.id)!;
                  return (
                    <span key={l.id}>
                      {l.name}
                      {sw.amount !== null && <> <b>{sw.amount}</b> {r.sugar_unit}</>}
                      {sw.sugar_key && <> 按鍵 <b>{sw.sugar_key}</b>{sw.amount === null && r.sugar_unit !== "g" && ` ${r.sugar_unit}`}</>}
                      {sw.topping_amount !== null && <span className="muted">（加料 {sw.topping_amount}）</span>}
                    </span>
                  );
                })}
            </div>
          )}
          {r.topping_note && (
            <div className="brew">
              <span>加料：{r.topping_note}</span>
            </div>
          )}
          <div className="table-wrap">
            <table className="data">
              <thead><tr><th>#</th><th>原料</th><th>份量</th>{r.recipe_items.some((it) => it.topping_amount !== null) && <th>加料版</th>}<th>步驟</th><th>備註</th></tr></thead>
              <tbody>
                {r.recipe_items.map((it, i) => (
                  <tr key={it.id}>
                    <td className="muted">{i + 1}</td>
                    <td>{it.ingredients.name}{it.is_main && <span className="m-tag" style={{ marginLeft: 6 }}>主要</span>}</td>
                    <td style={{ fontVariantNumeric: "tabular-nums" }}>{it.amount ?? "—"} {it.units.label}</td>
                    {r.recipe_items.some((x) => x.topping_amount !== null) && (
                      <td style={{ fontVariantNumeric: "tabular-nums" }}>{it.topping_amount !== null ? `${it.topping_amount} ${it.units.label}` : "同左"}</td>
                    )}
                    <td>{it.step ?? ""}</td>
                    <td className="muted">{it.note ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {r.notes && <p className="block-text" style={{ marginTop: 8 }}>{r.notes}</p>}
        </div>
      ))}

      <SeriesSalesStore series={series} />

      <div className="form-section">
        <div className="form-section-title">上市紀錄與銷量</div>
        {drink.launches.length === 0 ? (
          <div className="form-hint">還沒有上市紀錄。</div>
        ) : (
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr><th>上市區域</th><th>類型</th><th>日期</th><th>狀態</th><th>30 天</th><th>60 天</th><th>定價</th></tr>
              </thead>
              <tbody>
                {drink.launches.map((l) => {
                  const s30 = l.sales_stats.find((s) => s.period_days === 30);
                  const s60 = l.sales_stats.find((s) => s.period_days === 60);
                  const fmt = (s?: { cups: number | null; share_pct: number | null }) =>
                    s ? `${formatNum(s.cups)} 杯${s.share_pct !== null ? ` / ${s.share_pct}%` : ""}` : "—";
                  return (
                    <tr key={l.id}>
                      <td>{l.markets.name}</td>
                      <td>{LAUNCH_KIND[l.kind]}</td>
                      <td>
                        {l.launch_date ?? "未定"}
                        {l.end_date ? ` → ${l.end_date}` : effectiveLaunchStatus(l) === "live" ? " → 常態" : ""}
                        {l.note && <div className="muted" style={{ fontSize: "0.8462rem" }}>{l.note}</div>}
                      </td>
                      <td><span className={`status-badge ${badgeClass(effectiveLaunchStatus(l))}`}>{LAUNCH_STATUS[effectiveLaunchStatus(l)]}</span></td>
                      <td>{fmt(s30)}</td>
                      <td>{fmt(s60)}</td>
                      <td>{l.price !== null ? `${l.currency ?? ""} ${formatNum(l.price)}` : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {drink.assets.length > 0 && (
        <div className="form-section">
          <div className="form-section-title">產品素材</div>
          <div className="asset-grid">
            {drink.assets.map((a) => (
              <div key={a.id} className="asset-card">
                {a.storage_path && urls[a.storage_path] ? (
                  <a href={urls[a.storage_path]} target="_blank" rel="noreferrer">
                                        <Image src={urls[a.storage_path]} alt={a.title ?? ""} width={240} height={100} sizes="240px" />
                  </a>
                ) : (
                  <a className="asset-link" href={a.external_url ?? "#"} target="_blank" rel="noreferrer">開啟連結 ↗</a>
                )}
                <div className="meta">
                  <b>{ASSET_KIND[a.kind]}</b>
                  {a.title && <span className="muted">{a.title}</span>}
                  {a.marketing_ok && <span className="m-tag">可給行銷使用</span>}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </Shell>
  );
}
