import Link from "next/link";
import { canEdit, getCurrentProfile } from "@/lib/auth";
import { getDrinkDetail } from "@/lib/queries/catalog";
import { signMediaUrls } from "@/lib/storage.server";

/** 品項完整頁 (瀏覽) */
export default async function DrinkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [{ drink, currentRecipes, mainIngredients }, profile] = await Promise.all([
    getDrinkDetail(id),
    getCurrentProfile(),
  ]);
  const brand = drink.series.sections.brands;
  const images = await signMediaUrls([drink.image_path, ...drink.assets.map((a) => a.storage_path)]);

  return (
    <div data-brand={brand.slug}>
      <main className="container" style={{ display: "grid", gap: 16, padding: "24px 16px 48px" }}>
        <div className="muted">
          <Link href={`/${brand.slug}`}>{brand.name}</Link> / {drink.series.sections.name} / {drink.series.name}
        </div>
        <h1 style={{ margin: 0 }}>{drink.name}</h1>
        {canEdit(profile) && <span className="chip">可編輯 (編輯頁待前端實作)</span>}
        {drink.image_path && images[drink.image_path] && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={images[drink.image_path]} alt={drink.name} style={{ maxWidth: 360, borderRadius: "var(--radius)" }} />
        )}

        <section className="card">
          <h3>飲品介紹</h3>
          <p><b>風味</b> {drink.flavor ?? "—"}</p>
          <p><b>口感</b> {drink.mouthfeel ?? "—"}</p>
          <p><b>視覺</b> {drink.visual ?? "—"}</p>
          <p><b>30 秒話術</b> {drink.pitch ?? "—"}</p>
        </section>

        <section className="card">
          <h3>主要原物料</h3>
          {mainIngredients.map((m) => (
            <span key={m.ingredient_id} className="chip" style={{ marginRight: 6 }}>{m.ingredient_name}</span>
          ))}
        </section>

        {currentRecipes.map((r) => (
          <section key={r.id} className="card">
            <h3>劑量表 · {r.cup_size === "STD" ? "標準杯" : `${r.cup_size} 杯`}{r.temp !== "any" && ` · ${r.temp === "ice" ? "冰" : "熱"}`} · v{r.version}</h3>
            {(r.tea_grams || r.water_ml) && (
              <p className="muted">
                淬茶：{r.tea?.name ?? "茶葉"} {r.tea_grams ?? "—"}g / 水 {r.water_ml ?? "—"}ml / {r.water_temp_c ?? "—"}°C / {r.steep_seconds ? `${Math.round(r.steep_seconds / 60)} 分` : "—"}
              </p>
            )}
            <table>
              <thead><tr><th>原料</th><th>份量</th><th>步驟</th><th>備註</th></tr></thead>
              <tbody>
                {r.recipe_items.map((it) => (
                  <tr key={it.id}>
                    <td>{it.ingredients.name}{it.is_main && " ★"}</td>
                    <td>{it.amount ?? "—"} {it.units.label}</td>
                    <td>{it.step ?? ""}</td>
                    <td>{it.note ?? ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}

        <section className="card">
          <h3>上市紀錄與銷量</h3>
          <table>
            <thead><tr><th>市場</th><th>上市日</th><th>30 天</th><th>60 天</th></tr></thead>
            <tbody>
              {drink.launches.map((l) => {
                const s30 = l.sales_stats.find((s) => s.period_days === 30);
                const s60 = l.sales_stats.find((s) => s.period_days === 60);
                return (
                  <tr key={l.id}>
                    <td>{l.markets.name}</td>
                    <td>{l.launch_date ?? "未定"}</td>
                    <td>{s30 ? `${s30.cups ?? "—"} 杯 / ${s30.share_pct ?? "—"}%` : "—"}</td>
                    <td>{s60 ? `${s60.cups ?? "—"} 杯 / ${s60.share_pct ?? "—"}%` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}
