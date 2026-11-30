"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { savePrepRecipe } from "@/lib/actions/ingredients";
import { useToast } from "@/components/toast";

type Item = { ingredient_id: string; amount: number | null; unit: string; note: string | null; sort_order: number };
export type PrepRecipe = {
  version: number;
  yield_amount: number | null;
  yield_unit: string | null;
  shelf_life: string | null;
  method: string | null;
  notes: string | null;
  prep_recipe_items: Item[];
};
type Row = { key: string; ingredient_id: string; amount: string; unit: string; note: string };

const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
let seq = 0;
const newKey = () => `p${Date.now()}-${seq++}`;

/** 門店半成品 (芋泥、慕思…) 的製作劑量表：一批用多少原料、做出多少、作法、保存期限 */
export function PrepRecipeEditor({
  ingredientId,
  closeHref,
  current,
  ingredients,
  units,
}: {
  ingredientId: string;
  closeHref: string;
  current: PrepRecipe | null;
  ingredients: { id: string; name: string; default_unit: string | null }[];
  units: { code: string; label: string }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [newVersion, setNewVersion] = useState(false);
  const [h, setHeader] = useState({
    yield_amount: s(current?.yield_amount),
    yield_unit: current?.yield_unit ?? "g",
    shelf_life: s(current?.shelf_life),
    method: s(current?.method),
    notes: s(current?.notes),
  });
  const [rows, setRows] = useState<Row[]>(
    (current?.prep_recipe_items ?? [])
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((it) => ({ key: newKey(), ingredient_id: it.ingredient_id, amount: s(it.amount), unit: it.unit, note: s(it.note) })),
  );
  const options = ingredients.filter((i) => i.id !== ingredientId);
  const setH = (k: keyof typeof h) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setHeader({ ...h, [k]: e.target.value });
  const patch = (key: string, p: Partial<Row>) =>
    setRows(
      rows.map((r) => {
        if (r.key !== key) return r;
        const next = { ...r, ...p };
        if (p.ingredient_id && !r.ingredient_id) {
          const unit = options.find((i) => i.id === p.ingredient_id)?.default_unit;
          if (unit) next.unit = unit;
        }
        return next;
      }),
    );

  function save() {
    setError(null);
    if (rows.some((r) => !r.ingredient_id)) return setError("有原料還沒選，請選好或刪掉那一行");
    start(async () => {
      const r = await savePrepRecipe({
        ingredient_id: ingredientId,
        new_version: newVersion && Boolean(current),
        header: h,
        items: rows.map(({ ingredient_id, amount, unit, note }) => ({ ingredient_id, amount, unit, note })),
      });
      if (!r.ok) return setError(r.fieldErrors ? `${r.error}：${Object.keys(r.fieldErrors).join("、")}` : r.error);
      toast.show("✓ 製作劑量表已儲存");
      router.push(closeHref);
      router.refresh();
    });
  }

  return (
    <div style={{ marginTop: 10 }}>
      <div className="table-wrap">
        <table className="data">
          <thead><tr><th>原料</th><th>份量</th><th>單位</th><th>備註</th><th /></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key}>
                <td>
                  <select className="form-select" value={r.ingredient_id} onChange={(e) => patch(r.key, { ingredient_id: e.target.value })} aria-label="原料">
                    <option value="">— 選原料 —</option>
                    {options.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                  </select>
                </td>
                <td><input className="form-input" inputMode="decimal" value={r.amount} onChange={(e) => patch(r.key, { amount: e.target.value })} aria-label="份量" /></td>
                <td>
                  <select className="form-select" value={r.unit} onChange={(e) => patch(r.key, { unit: e.target.value })} aria-label="單位">
                    {units.map((u) => <option key={u.code} value={u.code}>{u.label}</option>)}
                  </select>
                </td>
                <td><input className="form-input" value={r.note} onChange={(e) => patch(r.key, { note: e.target.value })} aria-label="備註" /></td>
                <td><button className="btn sm ghost" onClick={() => setRows(rows.filter((x) => x.key !== r.key))} aria-label="刪除這一行">✕</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button
        className="btn sm"
        style={{ margin: "8px 0 12px" }}
        onClick={() => setRows([...rows, { key: newKey(), ingredient_id: "", amount: "", unit: units[0]?.code ?? "g", note: "" }])}
      >
        ＋ 加一行原料
      </button>
      <div className="form-row">
        <div className="form-group narrow"><label className="form-label">一批產出</label><input className="form-input" inputMode="decimal" value={h.yield_amount} onChange={setH("yield_amount")} /></div>
        <div className="form-group narrow">
          <label className="form-label">產出單位</label>
          <select className="form-select" value={h.yield_unit} onChange={setH("yield_unit")}>
            {units.map((u) => <option key={u.code} value={u.code}>{u.label}</option>)}
          </select>
        </div>
        <div className="form-group"><label className="form-label">保存期限</label><input className="form-input" value={h.shelf_life} onChange={setH("shelf_life")} placeholder="例如：冷藏 24 小時" /></div>
      </div>
      <div className="form-row">
        <div className="form-group"><label className="form-label">作法</label><textarea className="form-textarea" value={h.method} onChange={setH("method")} /></div>
        <div className="form-group"><label className="form-label">備註</label><textarea className="form-textarea" value={h.notes} onChange={setH("notes")} /></div>
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        {current && (
          <label className="form-check">
            <input type="checkbox" checked={newVersion} onChange={(e) => setNewVersion(e.target.checked)} />
            另存為新版本（保留 v{current.version} 當紀錄）
          </label>
        )}
        <span style={{ flex: 1 }} />
        {error && <span className="form-error">{error}</span>}
        <button className="btn primary sm" onClick={save} disabled={pending}>{pending ? "儲存中…" : "儲存製作劑量表"}</button>
      </div>
      {toast.node}
    </div>
  );
}
