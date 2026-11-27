import Link from "next/link";
import { getBrandCatalog } from "@/lib/queries/catalog";
import { signMediaUrls } from "@/lib/storage.server";

/** 產品瀏覽: 分區 → 系列 (折疊) → 品項 (帶圖) */
export default async function CatalogPage({ params }: { params: Promise<{ brand: string }> }) {
  const { brand: slug } = await params;
  const { sections } = await getBrandCatalog(slug);

  const images = await signMediaUrls(
    sections.flatMap((s) => s.series.flatMap((sr) => [sr.cover_path, ...sr.drinks.map((d) => d.image_path)])),
  );

  return (
    <main className="container" style={{ display: "grid", gap: 24, paddingBottom: 48 }}>
      {sections.map((section) => (
        <section key={section.id}>
          <h3>{section.name}</h3>
          <div className="card">
            {section.series.length === 0 && <p className="muted">尚無系列</p>}
            {section.series.map((series) => (
              <details key={series.id} className="series">
                <summary>
                  <strong>{series.name}</strong>
                  {series.theme_tag && <span className="chip">{series.theme_tag}</span>}
                  <span className="muted">{series.drinks.length} 個品項</span>
                </summary>
                <ul style={{ listStyle: "none", padding: 0, display: "grid", gap: 8 }}>
                  {series.drinks.map((d) => (
                    <li key={d.id} style={{ display: "flex", gap: 12, alignItems: "center" }}>
                      {d.image_path && images[d.image_path] ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img className="thumb" src={images[d.image_path]} alt={d.name} />
                      ) : (
                        <div className="thumb" />
                      )}
                      <div>
                        <Link href={`/drinks/${d.id}`}>{d.name}</Link>
                        <div className="muted" style={{ fontSize: 13 }}>
                          {d.launches
                            .map((l) => `${l.markets?.name ?? ""} ${l.launch_date ?? "未定"}`)
                            .join("、") || "尚未排上市"}
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
        </section>
      ))}
    </main>
  );
}
