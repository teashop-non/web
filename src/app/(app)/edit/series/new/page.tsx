import { Shell } from "@/components/shell";
import { requireEditorPage } from "@/lib/auth";
import { getBrand } from "@/lib/queries/catalog";
import { getSections } from "@/lib/queries/edit";
import { SeriesForm } from "../series-form";

export default async function NewSeriesPage({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string; section?: string }>;
}) {
  const sp = await searchParams;
  const [, brand] = await Promise.all([requireEditorPage(), getBrand(sp.brand ?? "sanqian")]);
  const sections = await getSections(brand.id);
  const section = sections.find((s) => s.slug === sp.section) ?? sections[0];

  return (
    <Shell brandSlug={brand.slug} tab="edit">
      <SeriesForm
        brandSlug={brand.slug}
        brandName={brand.name}
        sections={sections}
        initial={{ section_id: section.id }}
        drinkCount={0}
      />
    </Shell>
  );
}
