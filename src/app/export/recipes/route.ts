import { getCurrentProfile } from "@/lib/auth";
import { getBrands, getSweetnessLevels } from "@/lib/queries/catalog";
import { createClient } from "@/lib/supabase/server";
import { CUP_SIZE, SERVE_TEMP, todayTW } from "@/lib/labels";
import { csvResponse, toCsv } from "@/lib/csv";

/**
 * 劑量表匯出 Excel (CSV)，每一列 = 一張現行劑量表的一行原料。
 * ?drink= 只匯出一個品項；否則 ?brand= 整個品牌。
 */
export async function GET(req: Request) {
  if (!(await getCurrentProfile())) return new Response("請先登入", { status: 401 });
  const url = new URL(req.url);
  const drinkId = url.searchParams.get("drink");
  const brands = await getBrands();
  const brand = brands.find((b) => b.slug === url.searchParams.get("brand")) ?? brands[0];
  const supabase = await createClient();

  let q = supabase
    .from("recipes")
    .select(
      `id, cup_size, temp, version, effective_date, cup_volume_ml, tea_grams, water_ml, water_temp_c, steep_seconds, brew_notes, notes, topping_note, sugar_unit,
       tea:ingredients!recipes_tea_ingredient_id_fkey ( name ),
       sugar:ingredients!recipes_sugar_ingredient_id_fkey ( name ),
       region:markets!recipes_market_id_fkey ( name ),
       recipe_sweetness ( level_id, amount, topping_amount, sugar_key ),
       recipe_items ( sort_order, amount, topping_amount, step, note, is_main, ingredients ( name, code ), units ( label ) ),
       drinks!inner ( id, name, code, series!inner ( name, sections!inner ( name, brand_id ) ) )`,
    )
    .eq("is_current", true);
  q = drinkId ? q.eq("drink_id", drinkId) : q.eq("drinks.series.sections.brand_id", brand.id);
  const { data, error } = await q;
  if (error) return new Response("匯出失敗", { status: 500 });

  const levelBrand = drinkId ? (data[0]?.drinks.series.sections.brand_id ?? brand.id) : brand.id;
  const levels = await getSweetnessLevels(levelBrand);
  const sorted = [...data].sort(
    (a, b) =>
      a.drinks.series.sections.name.localeCompare(b.drinks.series.sections.name) ||
      a.drinks.series.name.localeCompare(b.drinks.series.name) ||
      a.drinks.name.localeCompare(b.drinks.name) ||
      a.cup_size.localeCompare(b.cup_size) ||
      a.temp.localeCompare(b.temp) ||
      (a.region?.name ?? "").localeCompare(b.region?.name ?? ""),
  );

  const rows: (string | number | null)[][] = [];
  for (const r of sorted) {
    const head = [
      r.drinks.series.sections.name,
      r.drinks.series.name,
      r.drinks.name,
      r.drinks.code,
      CUP_SIZE[r.cup_size],
      SERVE_TEMP[r.temp],
      r.region?.name ?? "標準",
      `v${r.version}`,
      r.effective_date,
    ];
    const brew = [
      r.tea?.name ?? "",
      r.tea_grams,
      r.water_ml,
      r.water_temp_c,
      r.steep_seconds,
      r.sugar?.name ?? "",
      levels
        .filter((l) => r.recipe_sweetness.some((s) => s.level_id === l.id))
        .map((l) => {
          const sw = r.recipe_sweetness.find((s) => s.level_id === l.id)!;
          return [
            l.name,
            sw.amount !== null ? `${sw.amount}${r.sugar_unit ?? ""}` : "",
            sw.sugar_key ? `按鍵 ${sw.sugar_key}` : "",
          ].filter(Boolean).join(" ");
        })
        .join(" / "),
      levels
        .filter((l) => r.recipe_sweetness.some((s) => s.level_id === l.id && s.topping_amount !== null))
        .map((l) => `${l.name} ${r.recipe_sweetness.find((s) => s.level_id === l.id)?.topping_amount}${r.sugar_unit ?? ""}`)
        .join(" / "),
      r.topping_note,
    ];
    const items = [...r.recipe_items].sort((a, b) => a.sort_order - b.sort_order);
    if (items.length === 0) rows.push([...head, "", "", "", "", "", "", "", "", ...brew, r.notes]);
    items.forEach((it, i) =>
      rows.push([
        ...head,
        i + 1,
        it.ingredients.name,
        it.ingredients.code,
        it.amount,
        it.topping_amount,
        it.units.label,
        it.step,
        [it.is_main ? "主要" : "", it.note ?? ""].filter(Boolean).join(" · "),
        // 淬茶、糖量、備註只寫在第一行，避免重複
        ...(i === 0 ? brew : brew.map(() => "")),
        i === 0 ? r.notes : "",
      ]),
    );
  }

  const csv = toCsv(
    ["分區", "系列", "品項", "研發編號", "杯型", "冰熱", "區域", "版本", "生效日", "#", "原料", "原料編號", "份量", "加料版份量", "單位", "步驟", "備註", "茶葉", "茶葉 g", "水 ml", "水溫 °C", "浸泡秒", "糖", "糖量 (依甜度)", "加料版糖量", "加料說明", "劑量表備註"],
    rows,
  );
  const name = drinkId ? (sorted[0]?.drinks.name ?? "品項") : brand.name;
  return csvResponse(`劑量表_${name}_${todayTW()}.csv`, csv);
}
