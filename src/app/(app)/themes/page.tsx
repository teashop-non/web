import Image from "next/image";
import Link from "next/link";
import { Shell } from "@/components/shell";
import { BackLink } from "@/components/back-link";
import { requireUser } from "@/lib/auth";
import { getBrands, getSeriesByTheme, getThemeTags } from "@/lib/queries/catalog";
import { signMediaUrls } from "@/lib/storage.server";
import { ORIGIN_TYPE, badgeClass, displayStatus, effectiveLaunchStatus, formatNum, placeholderClass } from "@/lib/labels";

/** 主題並排比較: 同一個主題標籤 (例如「抹茶」) 在不同分區 / 品牌的系列並排看 */
export default async function ThemesPage({ searchParams }: { searchParams: Promise<{ tag?: string; brand?: string }> }) {
  const sp = await searchParams;
  const [, brands, tags] = await Promise.all([requireUser(), getBrands(), getThemeTags()]);
  const brand = brands.find((b) => b.slug === sp.brand) ?? brands[0];
  const tag = sp.tag?.trim();
  const series = tag ? await getSeriesByTheme(tag) : [];
  const sorted = [...series].sort(
    (a, b) =>
      a.sections.brands.sort_order - b.sections.brands.sort_order ||
      a.sections.sort_order - b.sections.sort_order ||
      a.name.localeCompare(b.name),
  );
  const images = await signMediaUrls(sorted.flatMap((s) => s.drinks.map((d) => d.image_path)));
  const href = (t?: string) => `/themes?${new URLSearchParams({ brand: brand.slug, ...(t ? { tag: t } : {}) })}`;

  return (
    <Shell
      brandSlug={brand.slug}
      tab="themes"
      brandSwitch={(slug) => `/themes?${new URLSearchParams({ brand: slug, ...(tag ? { tag } : {}) })}`}
    >
      <BackLink href={`/${brand.slug}`} label={brand.name} />
      <div className="page-head">
        <div>
          <div className="page-title">主題比較{tag ? ` · #${tag}` : ""}</div>
          <div className="page-sub">同一個主題標籤的系列並排看，例如各分區的「抹茶」系列。標籤在系列編輯頁的「主題標籤」填。</div>
        </div>
      </div>

      <div className="filter-row" style={{ marginBottom: 16 }}>
        {tags.length === 0 && <span className="form-hint">還沒有系列填主題標籤。</span>}
        {tags.map((t) => (
          <Link key={t.tag} href={href(t.tag)} className={`filter-pill ${t.tag === tag ? "on" : ""}`}>
            #{t.tag} {t.count}
          </Link>
        ))}
      </div>

      {tag && sorted.length === 0 && <div className="empty-state">沒有系列的主題標籤是「{tag}」。</div>}
      {tag && sorted.length === 1 && <p className="form-hint" style={{ marginBottom: 10 }}>只有一個系列用這個標籤；其他分區同主題的系列填一樣的標籤就會並排出現。</p>}

      <div className="compare-grid">
        {sorted.map((s) => {
          const launches = s.drinks.flatMap((d) => d.launches);
          const st = displayStatus(s.status, launches);
          const regions = [...new Set([...s.series_markets.map((m) => m.markets.name), ...launches.map((l) => l.markets.name)])];
          return (
            <div key={s.id} className="form-section compare-col">
              <div className="muted" style={{ fontSize: "0.8462rem" }}>{s.sections.brands.name} / {s.sections.name}</div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, margin: "2px 0 8px", flexWrap: "wrap" }}>
                <Link href={`/${s.sections.brands.slug}?section=${s.sections.slug}`} style={{ fontSize: "1.2308rem", fontWeight: 600 }}>{s.name}</Link>
                <span className={`status-badge ${badgeClass(st.key)}`}>{st.label}</span>
              </div>
              <div className="block-label">上市區域</div>
              <div className="m-tags" style={{ marginBottom: 8 }}>
                {regions.length ? regions.map((r) => <span key={r} className="m-tag">{r}</span>) : <span className="muted">—</span>}
              </div>
              <div className="block-label">緣由</div>
              <div className="block-text" style={{ marginBottom: 8 }}>
                {[s.origin_type ? ORIGIN_TYPE[s.origin_type] : null, s.origin_note].filter(Boolean).join("　") || "—"}
              </div>
              <div className="block-label">製作注意</div>
              <div className="block-text" style={{ marginBottom: 10 }}>{s.common_notes || "—"}</div>
              <div className="block-label">品項（{s.drinks.length}）</div>
              {s.drinks.map((d) => {
                const dst = displayStatus(d.status, d.launches);
                const prices = d.launches
                  .filter((l) => l.price !== null && effectiveLaunchStatus(l) !== "cancelled")
                  .map((l) => `${l.markets.name} ${l.currency ?? ""} ${formatNum(l.price)}`);
                return (
                  <Link key={d.id} href={`/drinks/${d.id}`} className="compare-drink">
                    {d.image_path && images[d.image_path] ? (
                      <Image className="compare-img" src={images[d.image_path]} alt={d.name} width={64} height={64} />
                    ) : (
                      <div className={`compare-img ${placeholderClass(d.id)}`}>{d.name.slice(0, 1)}</div>
                    )}
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 600 }}>
                        {d.name} <span className={`status-badge ${badgeClass(dst.key)}`}>{dst.label}</span>
                      </div>
                      <div className="muted" style={{ fontSize: "0.8462rem" }}>{[d.flavor, d.mouthfeel, d.visual].filter(Boolean).join(" · ") || "尚未填寫介紹"}</div>
                      {prices.length > 0 && <div className="muted" style={{ fontSize: "0.8462rem" }}>{prices.join("　")}</div>}
                    </div>
                  </Link>
                );
              })}
              {s.drinks.length === 0 && <div className="form-hint">還沒有品項</div>}
            </div>
          );
        })}
      </div>
    </Shell>
  );
}
