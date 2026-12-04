import Image from "next/image";
import Link from "next/link";
import { Shell } from "@/components/shell";
import { BackLink } from "@/components/back-link";
import { requireEditorPage } from "@/lib/auth";
import { getSeriesForEdit } from "@/lib/queries/edit";
import { signMediaUrls } from "@/lib/storage.server";
import { badgeClass, displayStatus, placeholderClass } from "@/lib/labels";
import { SeriesForm } from "../series-form";

export default async function EditSeriesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [, { series, brand, sections, markets }] = await Promise.all([requireEditorPage(), getSeriesForEdit(id)]);
  const images = await signMediaUrls(series.drinks.map((d) => d.image_path));
  const { sections: _s, drinks, series_markets, ...initial } = series;
  const section = sections.find((s) => s.id === series.section_id);

  return (
    <Shell brandSlug={brand.slug} tab="edit">
      <BackLink href={`/${brand.slug}?section=${sections.find((s) => s.id === series.section_id)?.slug ?? ""}`} label="系列列表" />
      <div className="crumbs">
        <Link href={`/${brand.slug}`}>{brand.name}</Link>
        {section && <> / <Link href={`/${brand.slug}?section=${section.slug}`}>{section.name}</Link></>} / {series.name}
      </div>
      <SeriesForm
        brandSlug={brand.slug}
        brandName={brand.name}
        sections={sections}
        markets={markets}
        initial={{ ...initial, market_ids: series_markets.map((m) => m.market_id), market_windows: series_markets }}
        drinkCount={drinks.length}
      />

      <div className="form-section" style={{ marginTop: 16 }}>
        <div className="form-section-title">
          品項（{drinks.length}）
          <Link href={`/edit/drinks/new?series=${series.id}`} className="btn primary sm">＋ 新增品項</Link>
        </div>
        <div className="acc-items-scroll" style={{ padding: 0 }}>
          {drinks.map((d) => {
            const st = displayStatus(d.status, d.launches);
            return (
            <Link key={d.id} href={`/edit/drinks/${d.id}`} className="item-card">
              {d.image_path && images[d.image_path] ? (
                                <Image className="item-img" src={images[d.image_path]} alt={d.name} width={160} height={100} />
              ) : (
                <div className={`item-img ${placeholderClass(d.id)}`}>{d.name.slice(0, 1)}</div>
              )}
              <div className="item-info">
                <div className="item-name">{d.name}</div>
                <span className={`status-badge ${badgeClass(st.key)}`}>{st.label}</span>
              </div>
            </Link>
            );
          })}
          {drinks.length === 0 && <div className="muted">還沒有品項。品項是最後有劑量表的飲品，例如「鳳梨湯翠玉綠茶」。</div>}
        </div>
      </div>
    </Shell>
  );
}
