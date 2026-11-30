import Link from "next/link";
import { Shell } from "@/components/shell";
import { canEdit, getCurrentProfile } from "@/lib/auth";
import { getIngredientDetail, getIngredientLibrary } from "@/lib/queries/catalog";
import { IngredientForm } from "./ingredient-form";

/** 原料庫 (全公司共用): chip 一覽 + 單一原料介紹 / 編輯 */
export default async function IngredientsPage({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string; id?: string; new?: string; edit?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const brandSlug = sp.brand === "xiaopu" ? "xiaopu" : "sanqian";
  const [{ categories, ingredients, units }, profile, detail] = await Promise.all([
    getIngredientLibrary(),
    getCurrentProfile(),
    sp.id ? getIngredientDetail(sp.id) : null,
  ]);
  const editor = canEdit(profile);
  const q = sp.q?.trim().toLowerCase() ?? "";
  const visible = ingredients.filter((i) => !q || i.name.toLowerCase().includes(q));
  const groups = [
    ...categories.map((c) => ({ id: c.id, name: c.name, items: visible.filter((i) => i.category_id === c.id) })),
    { id: "none", name: "未分類", items: visible.filter((i) => !i.category_id) },
  ].filter((g) => g.items.length > 0);
  const href = (p: Record<string, string>) => `/ingredients?${new URLSearchParams({ brand: brandSlug, ...p })}`;
  const unitLabel = (code: string | null) => units.find((u) => u.code === code)?.label ?? "";

  return (
    <Shell brandSlug={brandSlug} tab="ingredients">
      <div className="page-head">
        <div>
          <div className="page-title">原料庫 Materials</div>
          <div className="page-sub">兩個品牌共用 · {ingredients.length} 個原料 · 編輯劑量表時點 chip 就能帶入</div>
        </div>
        <div className="filter-row">
          <form action="/ingredients" style={{ display: "flex", gap: 6 }}>
            <input type="hidden" name="brand" value={brandSlug} />
            <input className="form-input" style={{ width: 180, padding: "5px 10px" }} name="q" defaultValue={sp.q} placeholder="搜尋原料…" />
          </form>
          {editor && <Link href={href({ new: "1" })} className="btn primary sm">＋ 新增原料</Link>}
        </div>
      </div>

      {editor && sp.new && <IngredientForm brandSlug={brandSlug} categories={categories} units={units} />}

      {detail && (
        editor && sp.edit ? (
          <IngredientForm brandSlug={brandSlug} initial={detail.ingredient} categories={categories} units={units} />
        ) : (
          <div className="form-section">
            <div className="form-section-title">
              <span>{detail.ingredient.name}{detail.ingredient.name_en && ` · ${detail.ingredient.name_en}`}</span>
              <span style={{ display: "flex", gap: 6 }}>
                {editor && <Link href={href({ id: detail.ingredient.id, edit: "1" })} className="btn sm">編輯</Link>}
                <Link href={href({})} className="btn sm ghost">關閉</Link>
              </span>
            </div>
            <div className="detail-grid" style={{ marginBottom: 10 }}>
              <div><div className="block-label">分類</div><div className="block-text">{detail.ingredient.ingredient_categories?.name ?? "未分類"}</div></div>
              <div><div className="block-label">產地 / 供應商</div><div className="block-text">{[detail.ingredient.origin, detail.ingredient.supplier].filter(Boolean).join(" · ") || "—"}</div></div>
              <div><div className="block-label">保存方式</div><div className="block-text">{detail.ingredient.storage_note || "—"}</div></div>
            </div>
            <div style={{ marginBottom: 10 }}><div className="block-label">煮製 / 製程</div><div className="block-text">{detail.ingredient.process || "—"}</div></div>
            <div className="detail-grid" style={{ marginBottom: 10 }}>
              <div><div className="block-label">風味</div><div className="block-text">{detail.ingredient.flavor || "—"}</div></div>
              <div><div className="block-label">口感</div><div className="block-text">{detail.ingredient.mouthfeel || "—"}</div></div>
              <div><div className="block-label">視覺</div><div className="block-text">{detail.ingredient.visual || "—"}</div></div>
            </div>
            <div className="block-label">用在這些品項（現行劑量表）</div>
            <div className="ing-chips">
              {detail.usedBy.length ? detail.usedBy.map((d) => <Link key={d.id} href={`/drinks/${d.id}`} className="ing-chip">{d.name}</Link>) : <span className="form-hint">還沒有品項使用</span>}
            </div>
          </div>
        )
      )}

      {groups.length === 0 ? (
        <div className="empty-state">{ingredients.length ? "找不到符合的原料" : "原料庫還是空的。"}{editor && !ingredients.length && " 按右上「＋ 新增原料」開始建立。"}</div>
      ) : (
        groups.map((g) => (
          <div key={g.id} className="form-section">
            <div className="form-section-title">{g.name}（{g.items.length}）</div>
            <div className="ing-chips">
              {g.items.map((i) => (
                <Link key={i.id} href={href({ id: i.id })} className={`ing-chip ${sp.id === i.id ? "on" : ""}`}>
                  {i.name}
                  {(i.default_amount !== null || i.default_unit) && <small>{i.default_amount ?? ""} {unitLabel(i.default_unit)}</small>}
                </Link>
              ))}
            </div>
          </div>
        ))
      )}
    </Shell>
  );
}
