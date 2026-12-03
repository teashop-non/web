import Link from "next/link";
import { getBrands } from "@/lib/queries/catalog";

/** href 有值時直接用 (喫茶小舖的「直營店 / 加盟店」入口)，否則連到該分區 */
export type SidebarSection = { slug: string; name: string; count: number; href?: string };

/** 左側欄: 品牌切換 + 目前品牌的分區 (含系列數) */
export async function BrandSidebar({
  brandSlug,
  sections,
  activeSection,
  basePath = "",
  extra,
}: {
  brandSlug: string;
  sections: SidebarSection[];
  activeSection?: string;
  /** 品牌下的子路徑，例如 "/launches" */
  basePath?: string;
  extra?: React.ReactNode;
}) {
  const brands = await getBrands();
  const current = brands.find((b) => b.slug === brandSlug);

  return (
    <aside className="sidebar">
      <div className="sb-label">品牌</div>
      {brands.map((b) => (
        <Link key={b.id} href={`/${b.slug}${basePath}`} className={`sb-brand ${b.slug === brandSlug ? "active" : ""}`}>
          <span className={`brand-dot ${b.slug}`} />
          {b.name}
        </Link>
      ))}
      {sections.length > 0 && (
        <>
          <div className="sb-divider" />
          <div className="sb-label">{current?.name}</div>
          {sections.map((s) => (
            <Link
              key={s.slug || "all"}
              href={s.href ?? `/${brandSlug}?section=${s.slug}`}
              className={`sb-item ${s.slug === activeSection ? "active" : ""}`}
            >
              {s.name}
              <span className="sb-count">{s.count}</span>
            </Link>
          ))}
        </>
      )}
      <div className="sb-divider" />
      <Link href={`/themes?brand=${brandSlug}`} className="sb-item">＃ 主題比較</Link>
      {extra}
    </aside>
  );
}
