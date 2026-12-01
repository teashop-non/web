import Link from "next/link";
import { Shell } from "@/components/shell";
import { BackLink } from "@/components/back-link";
import { canEdit, getCurrentProfile } from "@/lib/auth";
import { getBrands, getIngredientDetail, getIngredientLibrary } from "@/lib/queries/catalog";
import { IngredientForm } from "./ingredient-form";
import { PrepRecipeEditor } from "./prep-recipe-editor";

/** 原料庫: 這個品牌的原料 + 兩品牌共用原料的 chip 一覽 + 單一原料介紹 / 編輯 */
export default async function IngredientsPage({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string; id?: string; new?: string; edit?: string; prep?: string; q?: string }>;
}) {
  const sp = await searchParams;
  const [{ categories, ingredients: all, units }, brands, profile, detail] = await Promise.all([
    getIngredientLibrary(),
    getBrands(),
    getCurrentProfile(),
    sp.id ? getIngredientDetail(sp.id) : null,
  ]);
  const editor = canEdit(profile);
  const brand = brands.find((b) => b.slug === sp.brand) ?? brands[0];
  const brandSlug = brand?.slug ?? "sanqian";
  const ingredients = all.filter((i) => !i.brand_id || i.brand_id === brand?.id);
  const brandName = (id: string | null) => (id ? brands.find((b) => b.id === id)?.name ?? "" : "兩品牌共用");
  const brandOptions = brands.map((b) => ({ id: b.id, name: b.name }));
  const q = sp.q?.trim().toLowerCase() ?? "";
  const visible = ingredients.filter((i) => !q || i.name.toLowerCase().includes(q) || i.code?.toLowerCase().includes(q));
  const groups = [
    ...categories.map((c) => ({ id: c.id, name: c.name, items: visible.filter((i) => i.category_id === c.id) })),
    { id: "none", name: "未分類", items: visible.filter((i) => !i.category_id) },
  ].filter((g) => g.items.length > 0);
  const href = (p: Record<string, string>) => `/ingredients?${new URLSearchParams({ brand: brandSlug, ...p })}`;
  const unitLabel = (code: string | null) => units.find((u) => u.code === code)?.label ?? "";

  return (
    <Shell brandSlug={brandSlug} tab="ingredients">
      {(sp.id || sp.new) && <BackLink href={href({})} label="原料列表" />}
      <div className="page-head">
        <div>
          <div className="page-title">原料庫 Materials</div>
          <div className="page-sub">{brand?.name} + 兩品牌共用 · {ingredients.length} 個原料 · 編輯劑量表時點 chip 就能帶入 · 虛線框 = 研發候選 / 待確認</div>
        </div>
        <div className="filter-row">
          {brands.map((b) => (
            <Link key={b.id} href={`/ingredients?brand=${b.slug}`} className={`filter-pill ${b.slug === brandSlug ? "on" : ""}`}>{b.name}</Link>
          ))}
          <form action="/ingredients" style={{ display: "flex", gap: 6 }}>
            <input type="hidden" name="brand" value={brandSlug} />
            <input className="form-input" style={{ width: 180, padding: "5px 10px" }} name="q" defaultValue={sp.q} placeholder="搜尋原料或編號…" />
          </form>
          {editor && <Link href={href({ new: "1" })} className="btn primary sm">＋ 新增原料</Link>}
        </div>
      </div>

      {editor && sp.new && <IngredientForm brandSlug={brandSlug} defaultBrandId={brand?.id ?? null} brands={brandOptions} categories={categories} units={units} />}

      {detail && (
        editor && sp.edit ? (
          <IngredientForm brandSlug={brandSlug} defaultBrandId={brand?.id ?? null} brands={brandOptions} initial={detail.ingredient} categories={categories} units={units} />
        ) : (
          <div className="form-section">
            <div className="form-section-title">
              <span>
                {detail.ingredient.code && <span style={{ color: "var(--text3)", fontWeight: 400, marginRight: 8 }}>{detail.ingredient.code}</span>}
                {detail.ingredient.name}{detail.ingredient.name_en && ` · ${detail.ingredient.name_en}`}
                {detail.ingredient.is_prep && <span className="status-badge ready" style={{ marginLeft: 8 }}>門店半成品</span>}
                {detail.ingredient.status !== "正式物料" && (
                  <span className={`status-badge ${detail.ingredient.status === "研發候選" ? "dev" : "draft"}`} style={{ marginLeft: 8 }}>{detail.ingredient.status}</span>
                )}
              </span>
              <span style={{ display: "flex", gap: 6 }}>
                {editor && <Link href={href({ id: detail.ingredient.id, edit: "1" })} className="btn sm">編輯</Link>}
                <Link href={href({})} className="btn sm ghost">關閉</Link>
              </span>
            </div>
            <div className="detail-grid" style={{ marginBottom: 10 }}>
              <div><div className="block-label">品牌 / 分類</div><div className="block-text">{brandName(detail.ingredient.brand_id)} · {detail.ingredient.ingredient_categories?.name ?? "未分類"}</div></div>
              <div><div className="block-label">產地 / 供應商</div><div className="block-text">{[detail.ingredient.origin, detail.ingredient.supplier].filter(Boolean).join(" · ") || "—"}</div></div>
              <div><div className="block-label">保存方式</div><div className="block-text">{detail.ingredient.storage_note || "—"}</div></div>
            </div>
            <div className="detail-grid" style={{ marginBottom: 10 }}>
              <div><div className="block-label">主原料來源 / 風味原料來源</div><div className="block-text">{[detail.ingredient.main_source, detail.ingredient.flavor_source].filter(Boolean).join(" · ") || "—"}</div></div>
              <div><div className="block-label">含糖量</div><div className="block-text">{detail.ingredient.sugar_g_per_100g !== null ? `${detail.ingredient.sugar_g_per_100g} g / 100g` : "—"}</div></div>
              <div><div className="block-label">熱量</div><div className="block-text">{detail.ingredient.kcal_per_100g !== null ? `${detail.ingredient.kcal_per_100g} kcal / 100g` : "—"}</div></div>
            </div>
            <div style={{ marginBottom: 10 }}><div className="block-label">煮製 / 製程</div><div className="block-text">{detail.ingredient.process || "—"}</div></div>
            <div className="detail-grid" style={{ marginBottom: 10 }}>
              <div><div className="block-label">風味</div><div className="block-text">{detail.ingredient.flavor || "—"}</div></div>
              <div><div className="block-label">口感</div><div className="block-text">{detail.ingredient.mouthfeel || "—"}</div></div>
              <div><div className="block-label">視覺</div><div className="block-text">{detail.ingredient.visual || "—"}</div></div>
            </div>
            {(detail.ingredient.is_prep || detail.prepRecipe) && (
              <div style={{ marginBottom: 14 }}>
                <div className="block-label" style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>
                    製作劑量表{detail.prepRecipe && ` · v${detail.prepRecipe.version}`}
                    {detail.prepRecipe?.yield_amount !== null && detail.prepRecipe?.yield_amount !== undefined &&
                      ` · 一批產出 ${detail.prepRecipe.yield_amount} ${unitLabel(detail.prepRecipe.yield_unit)}`}
                    {detail.prepHistory.length > 0 && <span className="muted">（有 {detail.prepHistory.length} 個舊版本）</span>}
                  </span>
                  {editor && !sp.prep && <Link href={href({ id: detail.ingredient.id, prep: "1" })} className="btn sm">{detail.prepRecipe ? "編輯製作劑量表" : "＋ 建立製作劑量表"}</Link>}
                </div>
                {editor && sp.prep ? (
                  <PrepRecipeEditor
                    key={detail.prepRecipe?.id ?? "new"}
                    ingredientId={detail.ingredient.id}
                    closeHref={href({ id: detail.ingredient.id })}
                    current={detail.prepRecipe}
                    ingredients={ingredients}
                    units={units}
                  />
                ) : detail.prepRecipe ? (
                  <>
                    <div className="table-wrap">
                      <table className="data">
                        <thead><tr><th>#</th><th>原料</th><th>份量</th><th>備註</th></tr></thead>
                        <tbody>
                          {detail.prepRecipe.prep_recipe_items.map((it, i) => (
                            <tr key={it.id}>
                              <td className="muted">{i + 1}</td>
                              <td><Link href={href({ id: it.ingredients.id })}>{it.ingredients.name}</Link></td>
                              <td style={{ fontVariantNumeric: "tabular-nums" }}>{it.amount ?? "—"} {it.units.label}</td>
                              <td className="muted">{it.note ?? ""}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {detail.prepRecipe.shelf_life && <p className="block-text" style={{ marginTop: 8 }}>保存期限：{detail.prepRecipe.shelf_life}</p>}
                    {detail.prepRecipe.method && <p className="block-text" style={{ marginTop: 8, whiteSpace: "pre-line" }}>{detail.prepRecipe.method}</p>}
                    {detail.prepRecipe.notes && <p className="block-text muted" style={{ marginTop: 8, whiteSpace: "pre-line" }}>{detail.prepRecipe.notes}</p>}
                  </>
                ) : (
                  <div className="form-hint">還沒有製作劑量表。</div>
                )}
              </div>
            )}
            <div className="block-label">用在這些品項（現行劑量表）</div>
            <div className="ing-chips">
              {detail.usedBy.length ? detail.usedBy.map((d) => <Link key={d.id} href={`/drinks/${d.id}`} className="ing-chip">{d.name}</Link>) : <span className="form-hint">還沒有品項使用</span>}
            </div>
            {detail.usedInPreps.length > 0 && (
              <>
                <div className="block-label" style={{ marginTop: 10 }}>用在這些半成品</div>
                <div className="ing-chips">
                  {detail.usedInPreps.map((d) => <Link key={d.id} href={href({ id: d.id })} className="ing-chip">{d.name}</Link>)}
                </div>
              </>
            )}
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
                <Link
                  key={i.id}
                  href={href({ id: i.id })}
                  className={`ing-chip ${sp.id === i.id ? "on" : ""} ${i.status !== "正式物料" ? "pending" : ""}`}
                  title={[i.code, i.status !== "正式物料" ? i.status : null].filter(Boolean).join(" · ") || undefined}
                >
                  {i.name}
                  {i.is_prep && <small>半成品</small>}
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
