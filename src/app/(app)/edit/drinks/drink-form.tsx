"use client";

import { actionErrorText } from "@/lib/form-error";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { deleteDrink, saveDrink } from "@/lib/actions/products";
import { PRODUCT_STATUS } from "@/lib/labels";
import { ConfirmButton } from "@/components/confirm-button";
import { useToast } from "@/components/toast";
import type { Database } from "@/lib/database.types";
import type { SeriesPickerLine } from "@/lib/queries/edit";
import { SeriesPicker } from "./series-picker";
import { useUnsavedWarning } from "@/components/use-unsaved-warning";
import { useSaveAll } from "@/components/save-all";

type Drink = Database["public"]["Tables"]["drinks"]["Row"];

/** 品項的基本資訊 + 飲品介紹 + 話術 */
export function DrinkForm({
  initial,
  seriesLines,
  brandSlug,
  startLine,
  cancelHref,
}: {
  /** series_id 空字串 = 還沒選系列 (從品牌頁直接新增品項) */
  initial: Partial<Drink> & { series_id: string };
  seriesLines: SeriesPickerLine[];
  brandSlug: string;
  startLine?: string;
  cancelHref: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({
    series_id: initial.series_id,
    code: initial.code ?? "",
    name: initial.name ?? "",
    name_en: initial.name_en ?? "",
    status: initial.status ?? "developing",
    flavor: initial.flavor ?? "",
    mouthfeel: initial.mouthfeel ?? "",
    visual: initial.visual ?? "",
    prep_notes: initial.prep_notes ?? "",
    pitch: initial.pitch ?? "",
    pitch_en: initial.pitch_en ?? "",
  });
  // 和最後一次儲存的內容比，有差就是還沒存
  const [saved, setSaved] = useState(() => JSON.stringify(f));
  const dirty = JSON.stringify(f) !== saved;
  // 編輯頁的「儲存全部變更」會一起存這一區 (新增品項頁沒有，自己提醒)
  const inSaveAll = useSaveAll("drink", "基本資訊", Boolean(initial.id) && dirty, () => persist(true));
  useUnsavedWarning(dirty && !inSaveAll);
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  /** 存檔；quiet = 由「儲存全部」呼叫 (不顯示自己的提示、不重新整理) */
  async function persist(quiet = false): Promise<boolean> {
    setError(null);
    if (!f.series_id) {
      setError("請先選這個品項屬於哪個系列");
      return false;
    }
    const r = await saveDrink({
      id: initial.id,
      ...f,
      status: f.status as Drink["status"],
      image_path: initial.image_path ?? null,
      sort_order: initial.sort_order ?? 0,
    });
    if (!r.ok) {
      setError(actionErrorText(r));
      return false;
    }
    setSaved(JSON.stringify(f));
    if (!initial.id) router.push(`/edit/drinks/${r.data.id}?created=1`);
    else if (!quiet) {
      toast.show("✓ 品項已儲存");
      router.refresh();
    }
    return true;
  }

  function save() {
    start(async () => {
      await persist();
    });
  }

  function remove() {
    start(async () => {
      const r = await deleteDrink({ id: initial.id! });
      if (!r.ok) return setError(r.error);
      router.push(`/edit/series/${f.series_id}`);
    });
  }

  return (
    <>
      <div className="edit-topbar">
        <div className="edit-title">{initial.id ? "編輯品項" : "新增品項"}</div>
        {initial.id && <span className="edit-badge">{initial.name}</span>}
        {initial.id && dirty && <span className="unsaved-hint">● 尚未儲存</span>}
        <div className="edit-actions">
          {initial.id && <Link href={`/drinks/${initial.id}`} className="btn ghost">看瀏覽頁</Link>}
          {initial.id && <Link href={`/history?brand=${brandSlug}&drink=${initial.id}`} className="btn ghost">修改紀錄</Link>}
          {initial.id && <Link href={`/edit/drinks/new?series=${f.series_id}`} className="btn">＋ 同系列再加一個品項</Link>}
          <Link href={cancelHref} className="btn ghost">{initial.id ? "回系列" : "取消"}</Link>
          <button className="btn primary" onClick={save} disabled={pending}>{pending ? "儲存中…" : initial.id ? "儲存品項" : "建立品項"}</button>
        </div>
      </div>
      {error && <p className="form-error" style={{ marginBottom: 12 }}>{error}</p>}

      <div className="form-section" id="basic">
        <div className="form-section-title">基本資訊</div>
        <div className="form-row">
          <div className="form-group" style={{ flexBasis: "100%" }}>
            <label className="form-label">系列 *</label>
            <SeriesPicker
              lines={seriesLines}
              value={f.series_id}
              onChange={(series_id) => setF((cur) => ({ ...cur, series_id }))}
              brandSlug={brandSlug}
              startLine={startLine}
            />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">狀態</label>
            <select className="form-select" value={f.status} onChange={set("status")}>
              {Object.entries(PRODUCT_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <span className="form-hint">上市後會依上市紀錄自動顯示「已上市」，全部結束自動顯示「已下架」；手動選「已下架」優先。</span>
          </div>
          <div className="form-group">
            <label className="form-label">研發編號（選填）</label>
            <input className="form-input" value={f.code} onChange={set("code")} placeholder="例如：RD-2027-001" />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">品項名稱 *</label>
            <input className="form-input" value={f.name} onChange={set("name")} placeholder="例如：鳳梨湯翠玉綠茶" />
          </div>
          <div className="form-group">
            <label className="form-label">英文名稱（選填）</label>
            <input className="form-input" value={f.name_en} onChange={set("name_en")} placeholder="Pineapple Jade Green Tea" />
          </div>
        </div>
      </div>

      <div className="form-section">
        <div className="form-section-title">飲品介紹</div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">風味</label>
            <textarea className="form-textarea" value={f.flavor} onChange={set("flavor")} placeholder="鳳梨酸甜帶熱帶果香，尾段綠茶清爽" />
          </div>
          <div className="form-group">
            <label className="form-label">口感</label>
            <textarea className="form-textarea" value={f.mouthfeel} onChange={set("mouthfeel")} placeholder="冰涼氣爽，層次分明" />
          </div>
          <div className="form-group">
            <label className="form-label">視覺</label>
            <textarea className="form-textarea" value={f.visual} onChange={set("visual")} placeholder="亮澄黃，透光感強" />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">製作特別注意事項</label>
            <textarea className="form-textarea" value={f.prep_notes} onChange={set("prep_notes")} placeholder="這個品項自己要注意的；系列共通的寫在系列" />
          </div>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">30 秒銷售話術</label>
            <textarea className="form-textarea" value={f.pitch} onChange={set("pitch")} placeholder="如果只有 30 秒，怎麼介紹這杯？" />
          </div>
          <div className="form-group">
            <label className="form-label">英文話術（選填）</label>
            <textarea className="form-textarea" value={f.pitch_en} onChange={set("pitch_en")} />
          </div>
        </div>
        {!initial.id && <p className="form-hint">按「建立品項」後，接著就能上傳圖片、填劑量表和上市紀錄。</p>}
      </div>

      {initial.id && (
        <div style={{ display: "flex", justifyContent: "flex-end", marginBottom: 16 }}>
          <ConfirmButton onConfirm={remove} disabled={pending} confirmText="確定刪除這個品項？劑量表和上市紀錄會一起刪掉">
            刪除品項
          </ConfirmButton>
        </div>
      )}
      {toast.node}
    </>
  );
}
