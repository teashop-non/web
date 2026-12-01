import Link from "next/link";
import { Shell } from "@/components/shell";
import { BackLink } from "@/components/back-link";
import { requireEditorPage } from "@/lib/auth";
import { getBrand, getMarkets } from "@/lib/queries/catalog";
import { getSections } from "@/lib/queries/edit";
import { SeriesForm } from "../series-form";

export default async function NewSeriesPage({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string; section?: string }>;
}) {
  const sp = await searchParams;
  const [, brand] = await Promise.all([requireEditorPage(), getBrand(sp.brand ?? "sanqian")]);
  const [sections, markets] = await Promise.all([getSections(brand.id), getMarkets(brand.id)]);
  const section = sections.find((s) => s.slug === sp.section) ?? sections[0];

  return (
    <Shell brandSlug={brand.slug} tab="edit">
      <BackLink href={`/${brand.slug}${section ? `?section=${section.slug}` : ""}`} label={section?.name ?? brand.name} />
      <div className="crumbs">
        <Link href={`/${brand.slug}`}>{brand.name}</Link>
        {section && <> / <Link href={`/${brand.slug}?section=${section.slug}`}>{section.name}</Link></>} / 新增系列
      </div>
      {!section ? (
        <div className="empty-state">這個品牌還沒有分區，請管理員先建立分區。</div>
      ) : (
      <SeriesForm
        brandSlug={brand.slug}
        brandName={brand.name}
        sections={sections}
        markets={markets}
        initial={{ section_id: section.id }}
        drinkCount={0}
      />
      )}
    </Shell>
  );
}
