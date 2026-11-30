import "server-only";
import { notFound } from "next/navigation";
import { cachedQuery } from "@/lib/queries/cache";
import { getBrand, getBrands } from "@/lib/queries/catalog";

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
    .select(`*, sections!inner ( id, brand_id ), drinks ( id, name, status, image_path, sort_order )`)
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
  return { series: data, brand, sections: await getSections(brand.id) };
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

/** 品項編輯時可選的系列 (同品牌) */
const fetchSeriesOptions = cachedQuery("series-options", async (supabase, brandId: string) => {
  const { data, error } = await supabase
    .from("series")
    .select("id, name, sections!inner ( name, brand_id, sort_order )")
    .eq("sections.brand_id", brandId)
    .order("sort_order");
  if (error) throw error;
  return data;
});

export async function getBrandSeriesOptions(brandId: string) {
  const data = await fetchSeriesOptions(brandId);
  return data
    .map((s) => ({ id: s.id, label: `${s.sections.name} / ${s.name}`, order: s.sections.sort_order }))
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, "zh-Hant"));
}
