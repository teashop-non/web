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
      <BackLink href={`/${brand.slug}?section=${section.slug}`} label={section.name} />
      <SeriesForm
        brandSlug={brand.slug}
        brandName={brand.name}
        sections={sections}
        markets={markets}
        initial={{ section_id: section.id }}
        drinkCount={0}
      />
    </Shell>
  );
}
