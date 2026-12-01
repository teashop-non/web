/** 上市前檢查: 一個品項還缺哪些資料 (品項頁、編輯頁、上市排程共用) */

export type Gap = { key: string; label: string; anchor: string };

export function drinkGaps(d: {
  image_path: string | null;
  flavor?: string | null;
  pitch?: string | null;
  hasRecipe: boolean;
  hasMainIngredient?: boolean;
  launches: { price: number | null; launch_date: string | null; status: string | null }[];
}): Gap[] {
  const gaps: Gap[] = [];
  const active = d.launches.filter((l) => l.status !== "cancelled");
  if (!d.image_path) gaps.push({ key: "image", label: "產品圖片", anchor: "image" });
  if (!d.hasRecipe) gaps.push({ key: "recipe", label: "劑量表", anchor: "recipe" });
  else if (d.hasMainIngredient === false) gaps.push({ key: "main", label: "劑量表勾「主要」原料", anchor: "recipe" });
  if (!d.flavor?.trim()) gaps.push({ key: "flavor", label: "風味介紹", anchor: "basic" });
  if (!d.pitch?.trim()) gaps.push({ key: "pitch", label: "30 秒話術", anchor: "basic" });
  if (active.length === 0) gaps.push({ key: "launch", label: "上市紀錄", anchor: "launches" });
  else {
    if (active.some((l) => !l.launch_date)) gaps.push({ key: "date", label: "上市日期", anchor: "launches" });
    if (active.some((l) => l.price === null)) gaps.push({ key: "price", label: "定價", anchor: "launches" });
  }
  return gaps;
}

/** 上市排程列表用 (只有 view 裡有的欄位) */
export function launchGaps(r: { drink_image_path: string | null; price: number | null; launch_date: string | null }): string[] {
  return [
    !r.launch_date ? "上市日期" : null,
    r.price === null ? "定價" : null,
    !r.drink_image_path ? "圖片" : null,
  ].filter((x): x is string => Boolean(x));
}
