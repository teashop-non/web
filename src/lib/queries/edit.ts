import "server-only";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getBrand, getBrands } from "@/lib/queries/catalog";

export async function getSections(brandId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sections")
    .select("id, slug, name")
    .eq("brand_id", brandId)
    .order("sort_order");
  if (error) throw error;
  return data;
}

/** 系列編輯頁 */
export async function getSeriesForEdit(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("series")
    .select(`*, sections!inner ( id, brand_id ), drinks ( id, name, status, image_path, sort_order )`)
    .eq("id", id)
    .order("sort_order", { referencedTable: "drinks" })
    .maybeSingle();
  if (error) throw error;
  if (!data) notFound();
  const brands = await getBrands();
  const brand = brands.find((b) => b.id === data.sections.brand_id);
  if (!brand) notFound();
  return { series: data, brand, sections: await getSections(brand.id) };
}

/** 新增品項時: 由 series id 找品牌 */
export async function getSeriesBrand(seriesId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("series")
    .select("id, name, sections!inner ( brands!inner ( slug ) )")
    .eq("id", seriesId)
    .maybeSingle();
  if (error) throw error;
  if (!data) notFound();
  return { series: data, brand: await getBrand(data.sections.brands.slug) };
}

/** 品項編輯時可選的系列 (同品牌) */
export async function getBrandSeriesOptions(brandId: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("series")
    .select("id, name, sections!inner ( name, brand_id, sort_order )")
    .eq("sections.brand_id", brandId)
    .order("sort_order");
  if (error) throw error;
  return data
    .map((s) => ({ id: s.id, label: `${s.sections.name} / ${s.name}`, order: s.sections.sort_order }))
    .sort((a, b) => a.order - b.order || a.label.localeCompare(b.label, "zh-Hant"));
}
