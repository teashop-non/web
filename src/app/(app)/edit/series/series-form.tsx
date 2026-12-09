"use client";

import { actionErrorText } from "@/lib/form-error";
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
import { flattenMarkets, marketPath, type Market } from "@/lib/markets";
import { useUnsavedWarning } from "@/components/use-unsaved-warning";

type Series = Database["public"]["Tables"]["series"]["Row"];
type Section = { id: string; name: string; slug?: string };
type Window = { start_date: string; end_date: string; note: string };
type WindowRow = { market_id: string; start_date: string | null; end_date: string | null; note: string | null };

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
  initial: Partial<Series> & { section_id: string; market_ids?: string[]; market_windows?: WindowRow[] };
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
  // 各上市區域的檔期 (開始 / 結束 / 備註)；取消勾選的區域保留在這裡，重新勾回來不用重打
  const [windows, setWindows] = useState<Record<string, Window>>(() =>
    Object.fromEntries(
      (initial.market_windows ?? []).map((w) => [
        w.market_id,
        { start_date: w.start_date ?? "", end_date: w.end_date ?? "", note: w.note ?? "" },
      ]),
    ),
  );
  const pickedMarkets = flattenMarkets(markets).filter((m) => marketIds.includes(m.id));
  const windowOf = (id: string): Window => windows[id] ?? { start_date: "", end_date: "", note: "" };
  const setWindow = (id: string, k: keyof Window) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setWindows((cur) => ({ ...cur, [id]: { ...windowOf(id), ...cur[id], [k]: e.target.value } }));
  const [ss, setSs] = useState<SalesStoreValues>(() => initSalesStore(initial));
  const patchSs = (p: Partial<SalesStoreValues>) => setSs((cur) => ({ ...cur, ...p }));
  // 和最後一次儲存的內容比，有差就是還沒存
  const snapshot = JSON.stringify([f, [...marketIds].sort(), pickedMarkets.map((m) => windowOf(m.id)), ss]);
  const [saved, setSaved] = useState(snapshot);
  const dirty = snapshot !== saved;
  useUnsavedWarning(dirty);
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
        market_windows: pickedMarkets.map((m) => ({ market_id: m.id, ...windowOf(m.id) })),
      });
      if (!r.ok) return setError(actionErrorText(r));
      setSaved(snapshot);
      if (!initial.id)
        router.push(thenAddDrink ? `/edit/drinks/new?series=${r.data.id}&created=1` : `/edit/series/${r.data.id}`);
      else {
        toast.show("✓ 系列已儲存");
        router.refresh();
      }
    });
  }

  // 取消 / 刪除後回到這個系列所在的分區
  const sectionHref = (() => {
    const slug = sections.find((x) => x.id === (initial.section_id || f.section_id))?.slug;
    return `/${brandSlug}${slug ? `?section=${slug}` : ""}`;
  })();

  function remove() {
    if (!initial.id) return;
    start(async () => {
      const r = await deleteSeries({ id: initial.id! });
      if (!r.ok) return setError(r.error);
      router.push(sectionHref);
    });
  }

  return (
    <>
      <div className="edit-topbar">
        <div className="edit-title">{initial.id ? "編輯系列" : "新增系列"}</div>
        {initial.id && <span className="edit-badge">{initial.name}</span>}
        {initial.id && dirty && <span className="unsaved-hint">● 尚未儲存</span>}
        <div className="edit-actions">
          {initial.id && <Link href={`/history?brand=${brandSlug}&series=${initial.id}`} className="btn ghost">修改紀錄</Link>}
          <Link href={sectionHref} className="btn ghost">{initial.id ? "回列表" : "取消"}</Link>
          {initial.id ? (
            <button className="btn primary" onClick={() => save()} disabled={pending}>{pending ? "儲存中…" : "儲存系列"}</button>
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
            <span className="form-hint">上市後會依上市紀錄自動顯示「已上市」，全部結束自動顯示「已下架」；手動選「已下架」優先。</span>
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
            <span className="form-hint">不同分區、同主題的系列填一樣的標籤 (例如都填「抹茶」)，就能在「主題比較」頁並排看</span>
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
          勾這個系列在哪些區域上市；選「整個亞太」= 亞太全部。品項實際的上市日期、定價在品項編輯頁的「上市紀錄」填，選區域時會優先列出這裡勾的。
        </p>
        {pickedMarkets.length > 0 && (
          <div className="mkt-windows">
            <div className="form-label">各區域檔期（上市排程頁的「各區域系列上市時程」會照這裡畫）</div>
            <table className="mkt-window-table">
              <thead>
                <tr><th>區域</th><th>開始</th><th>結束</th><th>備註</th></tr>
              </thead>
              <tbody>
                {pickedMarkets.map((m) => {
                  const w = windowOf(m.id);
                  return (
                    <tr key={m.id}>
                      <td>{m.level === "block" ? `整個${m.name}` : marketPath(markets, m.id)}</td>
                      <td data-label="開始"><input type="date" className="form-input" value={w.start_date} onChange={setWindow(m.id, "start_date")} aria-label={`${m.name} 開始日`} /></td>
                      <td data-label="結束"><input type="date" className="form-input" value={w.end_date} min={w.start_date || undefined} onChange={setWindow(m.id, "end_date")} aria-label={`${m.name} 結束日`} /></td>
                      <td data-label="備註"><input className="form-input" value={w.note} onChange={setWindow(m.id, "note")} placeholder="例如：迷迭香 / 薄荷 / 果粒茶" aria-label={`${m.name} 備註`} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <span className="form-hint">空白 = 未定。只有開始日 = 從那天起；只有結束日 = 賣到那天為止。</span>
          </div>
        )}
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
        {initial.id ? (
          <button className="btn primary" onClick={() => save()} disabled={pending}>{pending ? "儲存中…" : "儲存系列"}</button>
        ) : (
          <>
            <button className="btn" onClick={() => save()} disabled={pending}>只存系列</button>
            <button className="btn primary" onClick={() => save(true)} disabled={pending}>
              {pending ? "儲存中…" : "儲存，接著新增品項 →"}
            </button>
          </>
        )}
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
