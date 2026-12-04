"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import readXlsxFile from "read-excel-file/browser";
import { parseWorkbook, workbookBrand, type BrandConfig, type ImportData, type Sheets } from "@/lib/import/new-products";
import { previewImport, runImport, type ImportLogLine } from "@/lib/actions/import";

type Stage =
  | { kind: "idle" }
  | { kind: "reading" }
  | { kind: "errors"; file: string; errors: string[]; warnings: string[]; otherBrand?: string }
  | { kind: "preview"; file: string; data: ImportData; log: ImportLogLine[]; warnings: string[] }
  | { kind: "done"; file: string; log: ImportLogLine[] };

const TEMP: Record<string, string> = { ice: "冰", hot: "熱", any: "不分" };
const CUP: Record<string, string> = { STD: "標準杯", M: "M", L: "L" };
const BRAND_NAME: Record<string, string> = { sanqian: "吃茶三千", xiaopu: "喫茶小舖" };

export function ImportForm({ config }: { config: BrandConfig }) {
  const [stage, setStage] = useState<Stage>({ kind: "idle" });
  const [pending, start] = useTransition();
  const [drag, setDrag] = useState(false);

  async function handleFile(file: File) {
    setStage({ kind: "reading" });
    let sheets: Sheets;
    try {
      const all = await readXlsxFile(file);
      sheets = Object.fromEntries(all.map((s) => [s.sheet, s.data as Sheets[string]]));
    } catch {
      setStage({ kind: "errors", file: file.name, errors: ["讀不到這個檔案，請確認是 .xlsx 格式 (用範本另存，不要存成 .xls 或 .csv)"], warnings: [] });
      return;
    }
    const wbBrand = workbookBrand(sheets);
    if (!wbBrand) {
      setStage({ kind: "errors", file: file.name, errors: ["這個檔案不是新品填表範本 (找不到「清單」分頁的品牌代碼)，請下載範本再填"], warnings: [] });
      return;
    }
    if (wbBrand !== config.slug) {
      setStage({
        kind: "errors",
        file: file.name,
        errors: [`這是${BRAND_NAME[wbBrand] ?? wbBrand}的範本，現在是${config.name}的上傳頁面`],
        warnings: [],
        otherBrand: wbBrand,
      });
      return;
    }
    const { data, errors, warnings } = parseWorkbook(sheets, config);
    if (errors.length) {
      setStage({ kind: "errors", file: file.name, errors, warnings });
      return;
    }
    start(async () => {
      const r = await previewImport(data);
      if (!r.ok) setStage({ kind: "errors", file: file.name, errors: [r.error], warnings });
      else if (r.data.errors.length) setStage({ kind: "errors", file: file.name, errors: r.data.errors, warnings });
      else setStage({ kind: "preview", file: file.name, data, log: r.data.log, warnings });
    });
  }

  function confirm() {
    if (stage.kind !== "preview") return;
    const { data, file, warnings } = stage;
    start(async () => {
      const r = await runImport(data);
      if (!r.ok) setStage({ kind: "errors", file, errors: [r.error], warnings });
      else setStage({ kind: "done", file, log: r.data.log });
    });
  }

  const busy = pending || stage.kind === "reading";

  return (
    <>
      <div className="form-section">
        <div className="form-section-title">2. 上傳填好的 Excel</div>
        <label
          className={`drop import-drop ${drag ? "over" : ""}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            const f = e.dataTransfer.files[0];
            if (f) void handleFile(f);
          }}
        >
          <input
            type="file"
            accept=".xlsx"
            hidden
            disabled={busy}
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void handleFile(f);
            }}
          />
          {busy ? "處理中…" : "把 Excel 拖到這裡，或點這裡選檔案 (.xlsx)"}
        </label>
      </div>

      {stage.kind === "errors" && (
        <div className="form-section">
          <div className="form-section-title">
            <span>還不能匯入：{stage.file}</span>
          </div>
          <p style={{ marginBottom: 8 }}>
            有 {stage.errors.length} 個地方要修正，<b>資料庫沒有任何變動</b>。改好 Excel 再上傳一次就好。
          </p>
          <ul className="import-list err">
            {stage.errors.map((e, i) => (
              <li key={i}>{e}</li>
            ))}
          </ul>
          {stage.otherBrand && (
            <Link className="btn primary" style={{ marginTop: 10 }} href={`/import?brand=${stage.otherBrand}`}>
              到{BRAND_NAME[stage.otherBrand] ?? stage.otherBrand}的上傳頁面
            </Link>
          )}
          <Warnings items={stage.warnings} />
        </div>
      )}

      {stage.kind === "preview" && (
        <div className="form-section">
          <div className="form-section-title">
            <span>3. 確認內容：{stage.file}</span>
          </div>
          <p style={{ marginBottom: 10 }}>
            檢查通過，還沒有寫入。{summary(stage.log)}
          </p>
          <div className="table-wrap" style={{ marginBottom: 12 }}>
            <table className="data">
              <thead>
                <tr>
                  <th>研發編號</th>
                  <th>品名</th>
                  <th>系列</th>
                  <th>劑量表</th>
                  <th>上市紀錄</th>
                  <th>網站上</th>
                </tr>
              </thead>
              <tbody>
                {stage.data.drinks.map((d) => {
                  const label = `${d.code ?? ""} ${d.name}`.trim();
                  const isNew = stage.log.some((l) => l.action === "新增品項" && l.detail === label);
                  return (
                    <tr key={d.row}>
                      <td className="muted">{d.code ?? "—"}</td>
                      <td>{d.name}</td>
                      <td>{d.series}</td>
                      <td>
                        {d.recipes.length
                          ? d.recipes.map((r) => [CUP[r.cup], TEMP[r.temp], r.market].filter(Boolean).join(" ")).join("、")
                          : "—"}
                      </td>
                      <td>{d.launches.length ? d.launches.map((l) => l.market).join("、") : "—"}</td>
                      <td>{isNew ? <b>新增</b> : "更新"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {stage.data.new_ings.length > 0 && (
            <p className="form-hint" style={{ marginBottom: 10 }}>
              新原料：{stage.data.new_ings.map((n) => n.name).join("、")} (原料庫已有同名的會直接沿用)
            </p>
          )}
          <Warnings items={stage.warnings} />
          <p className="form-hint" style={{ margin: "10px 0" }}>
            「更新」的品項：劑量表會覆寫成 Excel 的內容；Excel 空白的欄位 (風味、話術…) 不會蓋掉網站上已經填的。
          </p>
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" className="btn primary" disabled={busy} onClick={confirm}>
              {pending ? "匯入中…" : "確認匯入"}
            </button>
            <button type="button" className="btn ghost" disabled={busy} onClick={() => setStage({ kind: "idle" })}>
              取消
            </button>
          </div>
        </div>
      )}

      {stage.kind === "done" && (
        <div className="form-section">
          <div className="form-section-title">
            <span>匯入完成：{stage.file}</span>
          </div>
          <p style={{ marginBottom: 8 }}>{summary(stage.log)}</p>
          <ul className="import-list">
            {stage.log.map((l, i) => (
              <li key={i}>
                <span className="muted">{l.action}</span> {l.detail}
              </li>
            ))}
          </ul>
          <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
            <Link className="btn primary" href={`/${config.slug}`}>
              到{config.name}看品項
            </Link>
            <button type="button" className="btn ghost" onClick={() => setStage({ kind: "idle" })}>
              再上傳一份
            </button>
          </div>
        </div>
      )}
    </>
  );
}

function Warnings({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <ul className="import-list warn">
      {items.map((w, i) => (
        <li key={i}>提醒：{w}</li>
      ))}
    </ul>
  );
}

function summary(log: ImportLogLine[]) {
  const count = (a: string) => log.filter((l) => l.action === a).length;
  const parts = [
    ["新增品項", count("新增品項")],
    ["更新品項", count("更新品項")],
    ["新增系列", new Set(log.filter((l) => l.action === "新增系列").map((l) => l.detail)).size],
    ["新增原料", count("新增原料")],
    ["劑量表", count("劑量表")],
    ["上市紀錄", count("上市紀錄")],
  ] as const;
  const text = parts.filter(([, n]) => n > 0).map(([k, n]) => `${k} ${n}`).join("、");
  return text ? `${text}。` : "";
}
