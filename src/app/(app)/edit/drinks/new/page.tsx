import Link from "next/link";
import { Shell } from "@/components/shell";
import { requireEditorPage } from "@/lib/auth";
import { getBrandSeriesOptions, getSeriesBrand } from "@/lib/queries/edit";
import { DrinkForm } from "../drink-form";

export default async function NewDrinkPage({ searchParams }: { searchParams: Promise<{ series?: string }> }) {
  await requireEditorPage();
  const { series: seriesId } = await searchParams;
  if (!seriesId) {
    return (
      <Shell brandSlug="sanqian" tab="edit">
        <div className="empty-state">請從系列裡按「＋ 新增品項」。<Link href="/" className="btn sm">回產品</Link></div>
      </Shell>
    );
  }
  const { series, brand } = await getSeriesBrand(seriesId);
  const options = await getBrandSeriesOptions(brand.id);

  return (
    <Shell brandSlug={brand.slug} tab="edit">
      <div className="crumbs">
        <Link href={`/${brand.slug}`}>{brand.name}</Link> / <Link href={`/edit/series/${series.id}`}>{series.name}</Link> / 新增品項
      </div>
      <DrinkForm initial={{ series_id: series.id }} seriesOptions={options} cancelHref={`/edit/series/${series.id}`} />
    </Shell>
  );
}
