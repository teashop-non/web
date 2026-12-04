import Link from "next/link";
import { Shell } from "@/components/shell";
import { BackLink } from "@/components/back-link";
import { requireEditorPage } from "@/lib/auth";
import { getBrand, getMarkets, getSweetnessLevels } from "@/lib/queries/catalog";
import { getSections } from "@/lib/queries/edit";
import { createClient } from "@/lib/supabase/server";
import type { BrandConfig } from "@/lib/import/new-products";
import { ImportForm } from "./import-form";

/** 上傳新品 Excel：網站讀檔 → 檢查 → 預覽 → 確認後一次寫進資料庫 */
export default async function ImportPage({ searchParams }: { searchParams: Promise<{ brand?: string }> }) {
  const sp = await searchParams;
  await requireEditorPage();
  const brand = await getBrand(sp.brand ?? "sanqian");
  const supabase = await createClient();
  const [sections, markets, levels, cats] = await Promise.all([
    getSections(brand.id),
    getMarkets(brand.id),
    getSweetnessLevels(brand.id),
    supabase.from("ingredient_categories").select("name").order("sort_order"),
  ]);

  const config: BrandConfig = {
    slug: brand.slug,
    name: brand.name,
    cups: brand.cup_sizes,
    sections: sections.map((s) => ({ name: s.name, slug: s.slug })),
    markets: markets.map((m) => ({ name: m.name, code: m.code })),
    levels: levels.map((l) => l.name),
    categories: (cats.data ?? []).map((c) => c.name),
  };

  return (
    <Shell brandSlug={brand.slug} tab="import">
      <BackLink href={`/${brand.slug}`} label={brand.name} />
      <div className="crumbs">
        <Link href={`/${brand.slug}`}>{brand.name}</Link> / 上傳新品 Excel
      </div>
      <div className="page-head">
        <div>
          <div className="page-title">上傳新品 Excel</div>
          <div className="page-sub">
            填好新品填表範本後上傳，網站會先檢查並列出會新增 / 更新哪些品項，按「確認匯入」才會寫進資料庫。
          </div>
        </div>
      </div>

      <div className="form-section">
        <div className="form-section-title">1. 下載範本</div>
        <div className="import-downloads">
          <a className="btn" href={`/templates/template-${brand.slug}.xlsx`} download={`新品填表範本_${brand.name}.xlsx`}>
            ⇩ {brand.name}空白範本
          </a>
          <a className="btn ghost" href={`/templates/example-${brand.slug}.xlsx`} download={`範例_${brand.name}.xlsx`}>
            ⇩ 範例 (照著填)
          </a>
        </div>
        <p className="form-hint" style={{ marginTop: 10 }}>
          品項基本資料、劑量表兩個分頁必填。劑量表一杯一列，同一列依序填茶葉、用到的原料 (原料1、份量1、單位1、原料2…)、每個甜度的糖量、作法。
          打開範本第一頁「說明」有完整填法。
        </p>
      </div>

      <ImportForm config={config} />
    </Shell>
  );
}
