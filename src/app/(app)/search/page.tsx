import Link from "next/link";
import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/auth";
import { getBrands, searchAll } from "@/lib/queries/catalog";
import { badgeClass, displayStatus, PRODUCT_STATUS } from "@/lib/labels";

/** 全站搜尋結果 (兩個品牌一起找) */
export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string; brand?: string }> }) {
  const sp = await searchParams;
  const [, brands] = await Promise.all([requireUser(), getBrands()]);
  const brand = brands.find((b) => b.slug === sp.brand) ?? brands[0];
  const q = (sp.q ?? "").trim();
  const r = await searchAll(q);
  const brandSlugOf = (id: string | null) => brands.find((b) => b.id === id)?.slug ?? brand.slug;
  const brandNameOf = (id: string | null) => (id ? brands.find((b) => b.id === id)?.name ?? "" : "兩品牌共用");
  const total = r.drinks.length + r.series.length + r.ingredients.length;

  return (
    <Shell
      brandSlug={brand.slug}
      tab="products"
      searchQuery={q}
      brandSwitch={(slug) => `/search?${new URLSearchParams({ brand: slug, ...(q ? { q } : {}) })}`}
    >
      <div className="page-head">
        <div>
          <div className="page-title">搜尋{q ? `「${q}」` : ""}</div>
          <div className="page-sub">{q ? `找到 ${total} 筆 · 品項名稱 / 英文名 / 研發編號、系列名稱 / 主題標籤、原料名稱 / 編號` : "在上方搜尋框輸入關鍵字"}</div>
        </div>
      </div>

      {q && total === 0 && <div className="empty-state">找不到「{q}」。試試看更短的關鍵字，或研發編號的一部分。</div>}

      {r.drinks.length > 0 && (
        <div className="form-section">
          <div className="form-section-title">品項（{r.drinks.length}）</div>
          {r.drinks.map((d) => {
            const st = displayStatus(d.status, d.launches);
            return (
              <Link key={d.id} href={`/drinks/${d.id}`} className="search-row">
                <span>
                  <b>{d.name}</b>
                  {d.name_en && <span className="muted"> · {d.name_en}</span>}
                  {d.code && <span className="muted"> · {d.code}</span>}
                </span>
                <span className="muted">{d.series.sections.brands.name} / {d.series.sections.name} / {d.series.name}</span>
                <span className={`status-badge ${badgeClass(st.key)}`}>{st.label}</span>
              </Link>
            );
          })}
        </div>
      )}

      {r.series.length > 0 && (
        <div className="form-section">
          <div className="form-section-title">系列（{r.series.length}）</div>
          {r.series.map((s) => (
            <Link key={s.id} href={`/${s.sections.brands.slug}?section=${s.sections.slug}`} className="search-row">
              <span>
                <b>{s.name}</b>
                {s.theme_tag && <span className="muted"> · #{s.theme_tag}</span>}
              </span>
              <span className="muted">{s.sections.brands.name} / {s.sections.name}</span>
              <span className={`status-badge ${badgeClass(s.status)}`}>{PRODUCT_STATUS[s.status]}</span>
            </Link>
          ))}
        </div>
      )}

      {r.ingredients.length > 0 && (
        <div className="form-section">
          <div className="form-section-title">原料（{r.ingredients.length}）</div>
          {r.ingredients.map((i) => (
            <Link key={i.id} href={`/ingredients?brand=${brandSlugOf(i.brand_id)}&id=${i.id}`} className="search-row">
              <span>
                <b>{i.name}</b>
                {i.code && <span className="muted"> · {i.code}</span>}
              </span>
              <span className="muted">{brandNameOf(i.brand_id)}</span>
              <span className="muted">{i.status}</span>
            </Link>
          ))}
        </div>
      )}
    </Shell>
  );
}
