import Link from "next/link";
import { Shell } from "@/components/shell";
import { BackLink } from "@/components/back-link";
import { requireEditorPage } from "@/lib/auth";
import { getBrand } from "@/lib/queries/catalog";
import { getBrandSeriesOptions, getSeriesBrand } from "@/lib/queries/edit";
import { DrinkForm } from "../drink-form";

/**
 * 新增品項
 * - ?series=<id>: 從系列裡按「＋ 新增品項」，系列已選好
 * - ?brand=<slug>&section=<slug>: 從上方「＋ 新增品項」，先選分區再選系列
 */
export default async function NewDrinkPage({
  searchParams,
}: {
  searchParams: Promise<{ series?: string; created?: string; brand?: string; section?: string }>;
}) {
  await requireEditorPage();
  const sp = await searchParams;

  if (sp.series) {
    const { series, brand } = await getSeriesBrand(sp.series);
    const lines = await getBrandSeriesOptions(brand.id);
    return (
      <Shell brandSlug={brand.slug} tab="edit">
        <BackLink href={`/edit/series/${series.id}`} label={series.name} />
        <div className="crumbs">
          <Link href={`/${brand.slug}`}>{brand.name}</Link> / <Link href={`/edit/series/${series.id}`}>{series.name}</Link> / 新增品項
        </div>
        {sp.created && (
          <div className="notice">
            ✓ 系列「{series.name}」已建立。接著新增這個系列的第一個品項，不想現在加可以按「取消」回系列。
          </div>
        )}
        <DrinkForm
          initial={{ series_id: series.id }}
          seriesLines={lines}
          brandSlug={brand.slug}
          cancelHref={`/edit/series/${series.id}`}
        />
      </Shell>
    );
  }

  const brand = await getBrand(sp.brand ?? "sanqian");
  const lines = await getBrandSeriesOptions(brand.id);
  return (
    <Shell brandSlug={brand.slug} tab="edit">
      <BackLink href={`/${brand.slug}`} label={brand.name} />
      <div className="crumbs">
        <Link href={`/${brand.slug}`}>{brand.name}</Link> / 新增品項
      </div>
      <DrinkForm
        initial={{ series_id: "" }}
        seriesLines={lines}
        brandSlug={brand.slug}
        startLine={sp.section}
        cancelHref={`/${brand.slug}${sp.section ? `?section=${sp.section}` : ""}`}
      />
    </Shell>
  );
}
