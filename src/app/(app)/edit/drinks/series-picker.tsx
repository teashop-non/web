"use client";

import { useState } from "react";
import Link from "next/link";
import { PRODUCT_STATUS } from "@/lib/labels";
import type { SeriesPickerLine } from "@/lib/queries/edit";

/**
 * 品項的系列選擇: 先點分區 (北美三千、亞太三千…)，再點分區裡的系列。
 * 已經選好系列時先收起來，只顯示「分區 / 系列」和「更換」。
 */
export function SeriesPicker({
  lines,
  value,
  onChange,
  brandSlug,
  startLine,
}: {
  lines: SeriesPickerLine[];
  value: string;
  onChange: (seriesId: string) => void;
  brandSlug: string;
  /** 還沒選系列時，一開始停在哪個分區 (slug) */
  startLine?: string;
}) {
  const lineOf = (seriesId: string) => lines.find((l) => l.series.some((s) => s.id === seriesId));
  const current = lineOf(value);
  const chosen = current?.series.find((s) => s.id === value);

  const [open, setOpen] = useState(!chosen);
  const [lineId, setLineId] = useState(current?.id ?? lines.find((l) => l.slug === startLine)?.id ?? lines[0]?.id ?? "");
  const [q, setQ] = useState("");

  if (!open && chosen && current) {
    return (
      <div className="picker-chosen" style={{ marginTop: 0, display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span>
          {current.name} / <b>{chosen.name}</b>
        </span>
        <button type="button" className="btn sm" onClick={() => setOpen(true)}>更換系列</button>
      </div>
    );
  }

  const term = q.trim().toLowerCase();
  const line = lines.find((l) => l.id === lineId) ?? lines[0];
  // 有打字就跨分區搜尋，沒打字就只列目前分區
  const list = term
    ? lines.flatMap((l) => l.series.filter((s) => s.name.toLowerCase().includes(term)).map((s) => ({ ...s, lineName: l.name })))
    : (line?.series ?? []).map((s) => ({ ...s, lineName: "" }));

  function pick(id: string) {
    onChange(id);
    setQ("");
    setOpen(false);
  }

  return (
    <div>
      {lines.length > 1 && (
        <>
          <div className="picker-step"><b>1</b>先選分區</div>
          <div className="picker-lines" role="tablist">
            {lines.map((l) => (
              <button
                key={l.id}
                type="button"
                role="tab"
                aria-selected={!term && l.id === line?.id}
                className={`picker-line ${!term && l.id === line?.id ? "on" : ""}`}
                onClick={() => {
                  setLineId(l.id);
                  setQ("");
                }}
              >
                {l.name}
                <small>{l.series.length}</small>
              </button>
            ))}
          </div>
        </>
      )}

      <div className="picker-step">
        {lines.length > 1 && <b>2</b>}
        {term ? `搜尋「${q.trim()}」的結果` : `選 ${line?.name ?? ""} 的系列`}
      </div>
      <input
        className="form-input picker-search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="或直接搜尋系列名稱"
        aria-label="搜尋系列"
      />
      {list.length > 0 ? (
        <div className="picker-series">
          {list.map((s) => (
            <button key={s.id} type="button" className={`picker-serie ${s.id === value ? "on" : ""}`} onClick={() => pick(s.id)}>
              {s.name}
              <small>
                {s.lineName && `${s.lineName} · `}
                {PRODUCT_STATUS[s.status as keyof typeof PRODUCT_STATUS] ?? s.status}
                {s.okr_year && ` · ${s.okr_year}`}
              </small>
            </button>
          ))}
        </div>
      ) : (
        <div className="form-hint">
          {term ? "找不到符合的系列。" : "這個分區還沒有系列。"}
          {!term && line && (
            <>
              {" "}
              <Link href={`/edit/series/new?brand=${brandSlug}&section=${line.slug}`}>＋ 先新增一個系列</Link>
            </>
          )}
        </div>
      )}
      {chosen && current && (
        <div className="picker-chosen">
          目前：{current.name} / <b>{chosen.name}</b>{" "}
          <button type="button" className="btn ghost sm" onClick={() => setOpen(false)}>收起</button>
        </div>
      )}
    </div>
  );
}
