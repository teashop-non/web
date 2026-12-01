"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { deleteSeries, saveSeries } from "@/lib/actions/products";
import { ORIGIN_TYPE, PRODUCT_STATUS } from "@/lib/labels";
import { ConfirmButton } from "@/components/confirm-button";
import { useToast } from "@/components/toast";
import type { Database } from "@/lib/database.types";
import { SalesScriptSection, StoreKitSection } from "./sales-store-fields";
import { initSalesStore, type SalesStoreValues } from "@/lib/store-kit";
import { MarketPicker } from "@/components/market-picker";
import type { Market } from "@/lib/markets";

type Series = Database["public"]["Tables"]["series"]["Row"];
type Section = { id: string; name: string };

export function SeriesForm({
  brandSlug,
  brandName,
  sections,
  markets,
  initial,
  drinkCount,
}: {
  brandSlug: string;
  brandName: string;
  sections: Section[];
  markets: Market[];
  initial: Partial<Series> & { section_id: string; market_ids?: string[] };
  drinkCount: number;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({
    section_id: initial.section_id,
    name: initial.name ?? "",
    name_en: initial.name_en ?? "",
    theme_tag: initial.theme_tag ?? "",
    okr_year: initial.okr_year ? String(initial.okr_year) : String(new Date().getFullYear() + 1),
    origin_type: initial.origin_type ?? "",
    origin_note: initial.origin_note ?? "",
    common_notes: initial.common_notes ?? "",
    status: initial.status ?? "developing",
  });
  const [marketIds, setMarketIds] = useState<string[]>(initial.market_ids ?? []);
  const [ss, setSs] = useState<SalesStoreValues>(() => initSalesStore(initial));
  const patchSs = (p: Partial<SalesStoreValues>) => setSs((cur) => ({ ...cur, ...p }));
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  function save(thenAddDrink = false) {
    setError(null);
    start(async () => {
      const r = await saveSeries({
        id: initial.id,
        section_id: f.section_id,
        name: f.name,
        name_en: f.name_en,
        theme_tag: f.theme_tag,
        okr_year: f.okr_year,
        origin_type: (f.origin_type || null) as Series["origin_type"],
        origin_note: f.origin_note,
        common_notes: f.common_notes,
        status: f.status as Series["status"],
        sort_order: initial.sort_order ?? 0,
        cover_path: initial.cover_path ?? null,
        ...ss,
        serving_mode: ss.serving_mode || null,
        market_ids: marketIds,
      });
      if (!r.ok) return setError(r.fieldErrors ? `${r.error}：${Object.keys(r.fieldErrors).join("、")}` : r.error);
      if (!initial.id)
        router.push(thenAddDrink ? `/edit/drinks/new?series=${r.data.id}&created=1` : `/edit/series/${r.data.id}`);
      else {
        toast.show("✓ 已儲存");
        router.refresh();
      }
    });
  }

  function remove() {
    if (!initial.id) return;
    start(async () => {
      const r = await deleteSeries({ id: initial.id! });
      if (!r.ok) return setError(r.error);
      router.push(`/${brandSlug}`);
    });
  }

  return (
    <>
      <div className="edit-topbar">
        <div className="edit-title">{initial.id ? "編輯系列" : "新增系列"}</div>
        {initial.id && <span className="edit-badge">{initial.name}</span>}
        <div className="edit-actions">
          <Link href={`/${brandSlug}`} className="btn ghost">取消</Link>
          {initial.id ? (
            <button className="btn primary" onClick={() => save()} disabled={pending}>{pending ? "儲存中…" : "儲存"}</button>
          ) : (
            <>
              <button className="btn" onClick={() => save()} disabled={pending}>只存系列</button>
              <button className="btn primary" onClick={() => save(true)} disabled={pending}>
                {pending ? "儲存中…" : "儲存，接著新增品項 →"}
              </button>
            </>
          )}
        </div>
      </div>
      {error && <p className="form-error" style={{ marginBottom: 12 }}>{error}</p>}

      <nav className="form-toc" aria-label="跳到">
        <a href="#basic">基本資訊</a>
        <a href="#markets">上市區域</a>
        <a href="#origin">緣由與注意事項</a>
        <a href="#sales">銷售話術</a>
        <a href="#store">門市資訊</a>
      </nav>

      <div className="form-section" id="basic">
        <div className="form-section-title">基本資訊</div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">品牌</label>
            <input className="form-input" value={brandName} disabled />
          </div>
          <div className="form-group">
            <label className="form-label">分區</label>
            <select className="form-select" value={f.section_id} onChange={set("section_id")}>
              {sections.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">狀態</label>
            <select className="form-select" value={f.status} onChange={set("status")}>
              {Object.entries(PRODUCT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="form-group narrow">
            <label className="form-label">OKR 年度</label>
            <input className="form-input" inputMode="numeric" value={f.okr_year} onChange={set("okr_year")} />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">系列名稱 *</label>
            <input className="form-input" value={f.name} onChange={set("name")} placeholder="例如：鳳梨湯" />
          </div>
          <div className="form-group">
            <label className="form-label">英文名稱（選填）</label>
            <input className="form-input" value={f.name_en} onChange={set("name_en")} placeholder="Pineapple Series" />
          </div>
          <div className="form-group">
            <label className="form-label">主題標籤（選填）</label>
            <input className="form-input" value={f.theme_tag} onChange={set("theme_tag")} placeholder="例如：抹茶" />
            <span className="form-hint">不同市場同主題的系列填一樣的，就能並排比較</span>
          </div>
        </div>
      </div>

      <div className="form-section" id="markets">
        <div className="form-section-title">
          上市區域
          <Link href={`/markets?brand=${brandSlug}`} className="btn ghost sm">管理區域 →</Link>
        </div>
        <MarketPicker markets={markets} value={marketIds} onChange={setMarketIds} />
        <p className="form-hint" style={{ marginTop: 8 }}>
          勾這個系列在哪些區域上市；選「整個亞太」= 亞太全部。品項的上市日期、價格還是在品項的「上市資訊」填。
        </p>
      </div>

      <div className="form-section" id="origin">
        <div className="form-section-title">緣由與注意事項</div>
        <div className="form-row">
          <div className="form-group narrow" style={{ flex: "0 0 180px" }}>
            <label className="form-label">緣由類型</label>
            <select className="form-select" value={f.origin_type} onChange={set("origin_type")}>
              <option value="">—</option>
              {Object.entries(ORIGIN_TYPE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">緣由說明</label>
            <input className="form-input" value={f.origin_note} onChange={set("origin_note")} placeholder="例如：亞太代理商強烈要求" />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">共通製作注意事項</label>
            <textarea className="form-textarea" value={f.common_notes} onChange={set("common_notes")} placeholder="整個系列共通的注意事項；個別品項的寫在品項裡" />
          </div>
        </div>
      </div>

      <SalesScriptSection v={ss} patch={patchSs} />
      <StoreKitSection v={ss} patch={patchSs} />

      <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginBottom: 16 }}>
        <button className="btn primary" onClick={() => save()} disabled={pending}>{pending ? "儲存中…" : initial.id ? "儲存" : "儲存系列"}</button>
      </div>

      {initial.id && (
        <div style={{ display: "flex", justifyContent: "flex-end", alignItems: "center", gap: 10 }}>
          {drinkCount > 0 && <span className="form-hint">系列裡還有 {drinkCount} 個品項，要先刪掉品項才能刪除系列</span>}
          <ConfirmButton onConfirm={remove} disabled={pending || drinkCount > 0}>刪除系列</ConfirmButton>
        </div>
      )}
      {toast.node}
    </>
  );
}
