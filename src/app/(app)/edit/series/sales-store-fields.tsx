"use client";

import { SALES_CHANNEL, SERVING_MODE, STORE_TYPE, type ServingMode } from "@/lib/labels";
import type { CouponRow, DeliveryRow, QaRow, SalesStoreValues } from "@/lib/store-kit";

type Patch = (p: Partial<SalesStoreValues>) => void;

// ============================================================ 共用小元件

function toggle<T>(list: T[], v: T): T[] {
  return list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
}

function CheckPills<K extends string>({
  options,
  value,
  onChange,
}: {
  options: Record<K, string>;
  value: K[];
  onChange: (v: K[]) => void;
}) {
  return (
    <div className="check-pills">
      {(Object.keys(options) as K[]).map((k) => (
        <label key={k} className={`check-pill ${value.includes(k) ? "on" : ""}`}>
          <input type="checkbox" checked={value.includes(k)} onChange={() => onChange(toggle(value, k))} />
          {options[k]}
        </label>
      ))}
    </div>
  );
}

type Col<R> = { key: keyof R & string; label: string; placeholder?: string; type?: "text" | "date"; width?: string };

/** 可新增多筆的列: 每列幾個欄位 + 刪除鈕，下面一個「＋ 新增」 */
function MultiRows<R extends Record<string, string>>({
  cols,
  rows,
  onChange,
  addLabel,
}: {
  cols: Col<R>[];
  rows: R[];
  onChange: (rows: R[]) => void;
  addLabel: string;
}) {
  const style = { "--cols": cols.map((c) => c.width ?? "1fr").join(" ") } as React.CSSProperties;
  const blank = () => Object.fromEntries(cols.map((c) => [c.key, ""])) as R;
  const edit = (i: number, k: keyof R, v: string) => onChange(rows.map((r, j) => (j === i ? { ...r, [k]: v } : r)));

  return (
    <>
      {rows.length > 0 && (
        <div className="multi-rows">
          <div className="multi-row multi-head" style={style}>
            {cols.map((c) => <span key={c.key}>{c.label}</span>)}
            <span />
          </div>
          {rows.map((r, i) => (
            <div key={i} className="multi-row" style={style}>
              {cols.map((c) => (
                <input
                  key={c.key}
                  className="form-input"
                  type={c.type ?? "text"}
                  value={r[c.key]}
                  placeholder={c.placeholder ?? c.label}
                  aria-label={c.label}
                  onChange={(e) => edit(i, c.key, e.target.value)}
                />
              ))}
              <button type="button" className="row-del" aria-label="刪除這一列" onClick={() => onChange(rows.filter((_, j) => j !== i))}>
                ×
              </button>
            </div>
          ))}
        </div>
      )}
      <button type="button" className="btn sm" onClick={() => onChange([...rows, blank()])}>＋ {addLabel}</button>
    </>
  );
}

// ============================================================ 銷售話術

export function SalesScriptSection({ v, patch }: { v: SalesStoreValues; patch: Patch }) {
  return (
    <div className="form-section" id="sales">
      <div className="form-section-title">銷售話術 Sales script</div>
      <p className="form-block-sub">如果只有 30 秒，該怎麼介紹這個系列？各品項自己的話術寫在品項裡。</p>

      <div className="form-block">
        <label className="form-label" htmlFor="sales-pitch">30 秒銷售話術</label>
        <textarea
          id="sales-pitch"
          className="form-textarea"
          style={{ minHeight: 110 }}
          value={v.sales_pitch}
          onChange={(e) => patch({ sales_pitch: e.target.value })}
          placeholder="例如：一次三杯，由濃到淡：第一杯現刷抹茶、第二杯抹茶拿鐵……"
        />
      </div>

      <div className="form-block">
        <div className="form-label">顧客 Q&amp;A</div>
        <MultiRows<QaRow>
          cols={[
            { key: "q", label: "問題", placeholder: "例如：有咖啡因嗎？" },
            { key: "a", label: "回答" },
          ]}
          rows={v.sales_qa}
          onChange={(sales_qa) => patch({ sales_qa })}
          addLabel="新增問答"
        />
      </div>
    </div>
  );
}

// ============================================================ 門市資訊

export function StoreKitSection({ v, patch }: { v: SalesStoreValues; patch: Patch }) {
  return (
    <div className="form-section" id="store">
      <div className="form-section-title">門市資訊 Store kit</div>
      <p className="form-block-sub">台灣門市上市需要的資訊：店別通路、外送上架、活動與優惠、奉飲。</p>

      <div className="form-block">
        <div className="form-label">適用店別</div>
        <CheckPills options={STORE_TYPE} value={v.store_types} onChange={(store_types) => patch({ store_types })} />
      </div>

      <div className="form-block">
        <div className="form-label">販售通路</div>
        <CheckPills options={SALES_CHANNEL} value={v.sales_channels} onChange={(sales_channels) => patch({ sales_channels })} />
      </div>

      <div className="form-block">
        <div className="form-label">外送平台建檔</div>
        <MultiRows<DeliveryRow>
          cols={[
            { key: "platform", label: "平台", placeholder: "Uber Eats / foodpanda" },
            { key: "name", label: "建檔品名" },
            { key: "price", label: "售價", width: "0.6fr" },
            { key: "description", label: "描述", width: "1.4fr" },
          ]}
          rows={v.delivery_listings}
          onChange={(delivery_listings) => patch({ delivery_listings })}
          addLabel="新增平台"
        />
      </div>

      <div className="form-block">
        <label className="form-label" htmlFor="store-events">門市活動</label>
        <textarea
          id="store-events"
          className="form-textarea"
          value={v.store_events}
          onChange={(e) => patch({ store_events: e.target.value })}
          placeholder="例如：上市首週買一送一、品鑑三杯組限內用……"
        />
      </div>

      <div className="form-block">
        <div className="form-label">優惠券</div>
        <MultiRows<CouponRow>
          cols={[
            { key: "name", label: "券名 / 代碼" },
            { key: "offer", label: "優惠內容" },
            { key: "starts_on", label: "開始", type: "date" },
            { key: "ends_on", label: "結束", type: "date" },
          ]}
          rows={v.coupons}
          onChange={(coupons) => patch({ coupons })}
          addLabel="新增優惠券"
        />
      </div>

      <div className="form-block">
        <div className="form-label">奉飲</div>
        <div className="check-pills" role="radiogroup">
          {(Object.keys(SERVING_MODE) as ServingMode[]).map((k) => (
            <label key={k} className={`check-pill ${v.serving_mode === k ? "on" : ""}`}>
              <input
                type="radio"
                name="serving_mode"
                checked={v.serving_mode === k}
                onChange={() => patch({ serving_mode: k })}
                onClick={() => v.serving_mode === k && patch({ serving_mode: "" })}
              />
              {SERVING_MODE[k]}
            </label>
          ))}
        </div>
        {v.serving_mode === "hq" && (
          <textarea
            className="form-textarea"
            style={{ marginTop: 8 }}
            aria-label="奉飲建議選項"
            value={v.serving_options}
            onChange={(e) => patch({ serving_options: e.target.value })}
            placeholder="總部建議的奉飲方式，例如：小杯試飲 30ml、搭配茶點……"
          />
        )}
      </div>
    </div>
  );
}
