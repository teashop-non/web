import { getIngredientLibrary } from "@/lib/queries/catalog";

/** 原料庫 (全公司共用 chip library) */
export default async function IngredientsPage() {
  const { categories, ingredients } = await getIngredientLibrary();

  return (
    <main className="container" style={{ display: "grid", gap: 16, padding: "24px 16px 48px" }}>
      <h1 style={{ margin: 0 }}>原料庫</h1>
      {categories.map((c) => {
        const items = ingredients.filter((i) => i.category_id === c.id);
        return (
          <section key={c.id} className="card">
            <h3 style={{ marginTop: 0 }}>{c.name}</h3>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              {items.length === 0 && <span className="muted">尚無原料</span>}
              {items.map((i) => (
                <span key={i.id} className="chip">{i.name}</span>
              ))}
            </div>
          </section>
        );
      })}
    </main>
  );
}
