import "server-only";
import { notFound } from "next/navigation";
import { cachedQuery } from "@/lib/queries/cache";
import { getBrand, getBrands, getMarkets } from "@/lib/queries/catalog";

export const getSections = cachedQuery("sections", async (supabase, brandId: string) => {
  const { data, error } = await supabase
    .from("sections")
    .select("id, slug, name")
    .eq("brand_id", brandId)
    .order("sort_order");
  if (error) throw error;
  return data;
});

const fetchSeriesForEdit = cachedQuery("series-edit", async (supabase, id: string) => {
  const { data, error } = await supabase
    .from("series")
    .select(`*, series_markets ( market_id, start_date, end_date, note ), sections!inner ( id, brand_id ), drinks ( id, name, status, image_path, sort_order, launches ( status, launch_date, end_date ) )`)
    .eq("id", id)
    .order("sort_order", { referencedTable: "drinks" })
    .maybeSingle();
  if (error) throw error;
  return data;
});

/** 系列編輯頁 */
export async function getSeriesForEdit(id: string) {
  const [data, brands] = await Promise.all([fetchSeriesForEdit(id), getBrands()]);
  if (!data) notFound();
  const brand = brands.find((b) => b.id === data.sections.brand_id);
  if (!brand) notFound();
  const [sections, markets] = await Promise.all([getSections(brand.id), getMarkets(brand.id)]);
  return { series: data, brand, sections, markets };
}

/** 新增品項時: 由 series id 找品牌 */
const fetchSeriesBrand = cachedQuery("series-brand", async (supabase, seriesId: string) => {
  const { data, error } = await supabase
    .from("series")
    .select("id, name, sections!inner ( brands!inner ( slug ) )")
    .eq("id", seriesId)
    .maybeSingle();
  if (error) throw error;
  return data;
});

export async function getSeriesBrand(seriesId: string) {
  const data = await fetchSeriesBrand(seriesId);
  if (!data) notFound();
  return { series: data, brand: await getBrand(data.sections.brands.slug) };
}

/** 品項編輯時可選的系列 (同品牌)，依分區分組: 先選分區、再選系列 */
const fetchSeriesOptions = cachedQuery("series-options", async (supabase, brandId: string) => {
  const { data, error } = await supabase
    .from("sections")
    .select("id, slug, name, sort_order, series ( id, name, status, okr_year, sort_order )")
    .eq("brand_id", brandId)
    .order("sort_order")
    .order("sort_order", { referencedTable: "series" });
  if (error) throw error;
  return data;
});

export type SeriesPickerLine = {
  id: string;
  slug: string;
  name: string;
  series: { id: string; name: string; status: string; okr_year: number | null }[];
};

export async function getBrandSeriesOptions(brandId: string): Promise<SeriesPickerLine[]> {
  const data = await fetchSeriesOptions(brandId);
  return data.map((sec) => ({
    id: sec.id,
    slug: sec.slug,
    name: sec.name,
    series: sec.series.map(({ id, name, status, okr_year }) => ({ id, name, status, okr_year })),
  }));
}
