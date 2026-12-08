import Link from "next/link";
import { canEdit, requireUser } from "@/lib/auth";
import { getBrands } from "@/lib/queries/catalog";
import { signOut } from "@/app/login/actions";
import { BrandMemory } from "@/components/brand-memory";

export type ShellTab = "products" | "launches" | "edit" | "ingredients" | "markets" | "admin" | "history" | "import";

/**
 * 全站外框: 上方導覽 + (選填) 左側欄。
 * 依 brandSlug 切換整組配色 (data-brand)。
 */
export async function Shell({
  brandSlug,
  tab,
  sidebar,
  searchQuery,
  children,
}: {
  brandSlug: string;
  tab: ShellTab;
  sidebar?: React.ReactNode;
  /** 搜尋頁把目前的關鍵字帶回搜尋框 */
  searchQuery?: string;
  children: React.ReactNode;
}) {
  const [profile, brands] = await Promise.all([requireUser(), getBrands()]);
  const editor = canEdit(profile);
  const name = profile.display_name || profile.email;
  const roleLabel = profile.role === "admin" ? "管理員" : editor ? "編輯者" : "瀏覽者";
  const brand = brands.find((b) => b.slug === brandSlug) ?? brands[0];
  /** 手機版切換品牌時留在同一類頁面 */
  const brandHref = (slug: string) =>
    tab === "launches"
      ? `/${slug}/launches`
      : tab === "ingredients"
        ? `/ingredients?brand=${slug}`
        : tab === "markets"
          ? `/markets?brand=${slug}`
          : `/${slug}`;

  return (
    <div className="shell" data-brand={brand?.slug ?? "sanqian"}>
      <BrandMemory slug={brand?.slug ?? "sanqian"} />
      <nav className="nav">
        <Link href={`/${brand?.slug ?? ""}`} className="nav-logo">
          <span>🌿</span>
          <span className="txt">研發資料庫</span>
        </Link>
        <div className="nav-tabs">
          <Link href={`/${brand.slug}`} className={`nav-tab ${tab === "products" ? "active" : ""}`}>
            產品<span className="en">&nbsp;Products</span>
          </Link>
          <Link href={`/${brand.slug}/launches`} className={`nav-tab ${tab === "launches" ? "active" : ""}`}>
            上市排程<span className="en">&nbsp;Launch plan</span>
          </Link>
          <Link href={`/ingredients?brand=${brand.slug}`} className={`nav-tab ${tab === "ingredients" ? "active" : ""}`}>
            原料庫
          </Link>
        </div>
        <div className="nav-right">
          <form action="/search" className="nav-search" role="search">
            <input type="hidden" name="brand" value={brand.slug} />
            <input name="q" defaultValue={searchQuery} placeholder="搜尋品項、系列、原料…" aria-label="全站搜尋" />
          </form>
          {editor && (
            <>
              <Link href={`/edit/series/new?brand=${brand.slug}`} className="nav-add-btn">
                ＋ 新增系列
              </Link>
              <Link href={`/edit/drinks/new?brand=${brand.slug}`} className="nav-add-btn">
                ＋ 新增品項
              </Link>
              <Link href={`/import?brand=${brand.slug}`} className="nav-add-btn">
                ⇪ 上傳 Excel
              </Link>
            </>
          )}
          <details className="nav-menu">
            <summary className="nav-avatar" title={name}>
              {name.slice(0, 1).toUpperCase()}
            </summary>
            <div className="nav-menu-pop">
              <div className="who">
                <b>{name}</b>
                {roleLabel}
              </div>
              {editor && (
                <div className="mobile-only">
                  <Link href={`/edit/series/new?brand=${brand.slug}`} className="nav-menu-link">
                    ＋ 新增系列
                  </Link>
                  <Link href={`/edit/drinks/new?brand=${brand.slug}`} className="nav-menu-link">
                    ＋ 新增品項
                  </Link>
                  <div className="nav-menu-sep" />
                </div>
              )}
              <Link href={`/markets?brand=${brand.slug}`} className="nav-menu-link">
                上市區域管理
              </Link>
              {editor && (
                <Link href={`/import?brand=${brand.slug}`} className="nav-menu-link">
                  上傳新品 Excel
                </Link>
              )}
              {editor && (
                <Link href={`/history?brand=${brand.slug}`} className="nav-menu-link">
                  修改紀錄
                </Link>
              )}
              {profile.role === "admin" && (
                <Link href={`/admin/users?brand=${brand.slug}`} className="nav-menu-link">
                  使用者與權限
                </Link>
              )}
              <form action={signOut}>
                <button type="submit">登出</button>
              </form>
            </div>
          </details>
        </div>
      </nav>
      <div className="layout">
        {sidebar}
        <main className={`main ${sidebar ? "" : "full"}`}>
          {/* 手機版: 左側欄藏起來，品牌切換放在內容最上方 */}
          <div className="mobile-brandbar">
            {brands.map((b) => (
              <Link key={b.id} href={brandHref(b.slug)} className={`filter-pill ${b.slug === brand.slug ? "on" : ""}`}>
                <span className={`brand-dot ${b.slug}`} />
                {b.name}
              </Link>
            ))}
            <Link href={`/themes?brand=${brand.slug}`} className="filter-pill">
              ＃ 主題比較
            </Link>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
