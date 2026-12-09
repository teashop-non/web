import Link from "next/link";
import { canEdit, requireUser } from "@/lib/auth";
import { getBrands } from "@/lib/queries/catalog";
import { signOut } from "@/app/login/actions";
import { BrandMemory } from "@/components/brand-memory";
import { NavMenu } from "@/components/nav-menu";

export type ShellTab =
  | "products"
  | "themes"
  | "launches"
  | "edit"
  | "ingredients"
  | "markets"
  | "admin"
  | "history"
  | "import";

/**
 * 手機版品牌切換列: 切換品牌時留在同一類頁面。
 * 沒列在這裡的頁面 (編輯、管理、修改紀錄、上傳) 不顯示切換列，避免填表填到一半被帶走。
 */
const BRAND_SWITCH: Partial<Record<ShellTab, (slug: string) => string>> = {
  products: (slug) => `/${slug}`,
  themes: (slug) => `/themes?brand=${slug}`,
  launches: (slug) => `/${slug}/launches`,
  ingredients: (slug) => `/ingredients?brand=${slug}`,
  markets: (slug) => `/markets?brand=${slug}`,
};

/**
 * 全站外框: 上方導覽 + (選填) 左側欄。
 * 依 brandSlug 切換整組配色 (data-brand)。
 */
export async function Shell({
  brandSlug,
  tab,
  sidebar,
  searchQuery,
  brandSwitch,
  children,
}: {
  brandSlug: string;
  tab: ShellTab;
  sidebar?: React.ReactNode;
  /** 搜尋頁把目前的關鍵字帶回搜尋框 */
  searchQuery?: string;
  /**
   * 手機版品牌切換列要連到哪裡。不給 = 依 tab 預設 (BRAND_SWITCH)；
   * false = 不顯示 (例如品項詳細頁，品項本身就屬於某個品牌)
   */
  brandSwitch?: ((slug: string) => string) | false;
  children: React.ReactNode;
}) {
  const [profile, brands] = await Promise.all([requireUser(), getBrands()]);
  const editor = canEdit(profile);
  const name = profile.display_name || profile.email;
  const roleLabel = profile.role === "admin" ? "管理員" : editor ? "編輯者" : "瀏覽者";
  const brand = brands.find((b) => b.slug === brandSlug) ?? brands[0];
  const slug = brand?.slug ?? "sanqian";
  const switchHref = brandSwitch === false ? undefined : (brandSwitch ?? BRAND_SWITCH[tab]);
  const addLinks = [
    { href: `/edit/series/new?brand=${slug}`, label: "＋ 新增系列" },
    { href: `/edit/drinks/new?brand=${slug}`, label: "＋ 新增品項" },
  ];

  return (
    <div className="shell" data-brand={slug}>
      <BrandMemory slug={slug} />
      <nav className="nav">
        <Link href={`/${slug}`} className="nav-logo">
          <span>🌿</span>
          <span className="txt">研發資料庫</span>
        </Link>
        <div className="nav-tabs">
          <Link href={`/${slug}`} className={`nav-tab ${tab === "products" || tab === "themes" ? "active" : ""}`}>
            產品<span className="en">&nbsp;Products</span>
          </Link>
          <Link href={`/${slug}/launches`} className={`nav-tab ${tab === "launches" ? "active" : ""}`}>
            上市排程<span className="en">&nbsp;Launch plan</span>
          </Link>
          <Link href={`/ingredients?brand=${slug}`} className={`nav-tab ${tab === "ingredients" ? "active" : ""}`}>
            原料庫
          </Link>
        </div>
        <div className="nav-right">
          <form action="/search" className="nav-search" role="search">
            <input type="hidden" name="brand" value={slug} />
            <input name="q" defaultValue={searchQuery} placeholder="搜尋品項、系列、原料…" aria-label="全站搜尋" />
          </form>
          {editor && (
            <>
              {addLinks.map((l) => (
                <Link key={l.href} href={l.href} className="nav-add-btn">
                  {l.label}
                </Link>
              ))}
              <Link href={`/import?brand=${slug}`} className="nav-add-btn">
                ⇪ 上傳 Excel
              </Link>
            </>
          )}
          <NavMenu label={name.slice(0, 1).toUpperCase()} title={name}>
            <div className="who">
              <b>{name}</b>
              {roleLabel}
            </div>
            {/* 手機版上方的「新增」按鈕藏起來了，改放在選單裡 */}
            {editor && (
              <div className="mobile-only">
                {addLinks.map((l) => (
                  <Link key={l.href} href={l.href} className="nav-menu-link">
                    {l.label}
                  </Link>
                ))}
                <div className="nav-menu-sep" />
              </div>
            )}
            <Link href={`/markets?brand=${slug}`} className="nav-menu-link">
              上市區域管理
            </Link>
            {editor && (
              <>
                <Link href={`/import?brand=${slug}`} className="nav-menu-link">
                  上傳新品 Excel
                </Link>
                <Link href={`/history?brand=${slug}`} className="nav-menu-link">
                  修改紀錄
                </Link>
              </>
            )}
            {profile.role === "admin" && (
              <Link href={`/admin/users?brand=${slug}`} className="nav-menu-link">
                使用者與權限
              </Link>
            )}
            <form action={signOut}>
              <button type="submit">登出</button>
            </form>
          </NavMenu>
        </div>
      </nav>
      <div className="layout">
        {sidebar}
        <main className={`main ${sidebar ? "" : "full"}`}>
          {/* 手機版: 左側欄藏起來，品牌切換放在內容最上方 */}
          {switchHref && (
            <div className="mobile-brandbar">
              {brands.map((b) => (
                <Link
                  key={b.id}
                  href={switchHref(b.slug)}
                  className={`filter-pill ${b.slug === slug ? "on" : ""}`}
                  aria-current={b.slug === slug ? "page" : undefined}
                >
                  <span className={`brand-dot ${b.slug}`} />
                  {b.name}
                </Link>
              ))}
              <Link href={`/themes?brand=${slug}`} className={`filter-pill ${tab === "themes" ? "on" : ""}`}>
                ＃ 主題比較
              </Link>
            </div>
          )}
          {children}
        </main>
      </div>
    </div>
  );
}
