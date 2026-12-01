"use client";

import { actionErrorText } from "@/lib/form-error";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { archiveIngredient, saveIngredient } from "@/lib/actions/ingredients";
import { ConfirmButton } from "@/components/confirm-button";
import { useToast } from "@/components/toast";
import type { Database } from "@/lib/database.types";
import { INGREDIENT_STATUS } from "@/lib/labels";

type Ingredient = Database["public"]["Tables"]["ingredients"]["Row"];
const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));

/** 新增 / 編輯一個原料 (含原物料介紹) */
export function IngredientForm({
  brandSlug,
  defaultBrandId,
  brands,
  initial,
  categories,
  units,
}: {
  brandSlug: string;
  defaultBrandId: string | null;
  brands: { id: string; name: string }[];
  initial?: Ingredient;
  categories: { id: string; name: string }[];
  units: { code: string; label: string }[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [f, setF] = useState({
    name: s(initial?.name),
    name_en: s(initial?.name_en),
    category_id: s(initial?.category_id),
    brand_id: initial ? s(initial.brand_id) : s(defaultBrandId),
    code: s(initial?.code),
    status: (initial?.status ?? "正式物料") as (typeof INGREDIENT_STATUS)[number],
    main_source: s(initial?.main_source),
    flavor_source: s(initial?.flavor_source),
    sugar_g_per_100g: s(initial?.sugar_g_per_100g),
    kcal_per_100g: s(initial?.kcal_per_100g),
    is_prep: initial?.is_prep ?? false,
    default_amount: s(initial?.default_amount),
    default_unit: initial?.default_unit ?? "g",
    supplier: s(initial?.supplier),
    origin: s(initial?.origin),
    process: s(initial?.process),
    flavor: s(initial?.flavor),
    mouthfeel: s(initial?.mouthfeel),
    visual: s(initial?.visual),
    storage_note: s(initial?.storage_note),
  });
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setF({ ...f, [k]: e.target.value });

  function save() {
    setError(null);
    start(async () => {
      const r = await saveIngredient({
        id: initial?.id,
        ...f,
        category_id: f.category_id || null,
        brand_id: f.brand_id || null,
        image_path: initial?.image_path ?? null,
        is_active: true,
      });
      if (!r.ok) return setError(actionErrorText(r));
      toast.show("✓ 原料已儲存");
      router.push(`/ingredients?brand=${brandSlug}&id=${r.data.id}`);
      router.refresh();
    });
  }

  return (
    <div className="form-section">
      <div className="form-section-title">
        {initial ? `編輯原料：${initial.name}` : "新增原料"}
        <button className="btn primary sm" onClick={save} disabled={pending}>{pending ? "儲存中…" : "儲存"}</button>
      </div>
      <div className="form-row">
        <div className="form-group"><label className="form-label">原料名稱 *</label><input className="form-input" value={f.name} onChange={set("name")} /></div>
        <div className="form-group"><label className="form-label">英文名稱</label><input className="form-input" value={f.name_en} onChange={set("name_en")} /></div>
        <div className="form-group">
          <label className="form-label">分類</label>
          <select className="form-select" value={f.category_id} onChange={set("category_id")}>
            <option value="">未分類</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
      </div>
      <div className="form-row">
        <div className="form-group">
          <label className="form-label">品牌</label>
          <select className="form-select" value={f.brand_id} onChange={set("brand_id")}>
            <option value="">兩品牌共用</option>
            {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          </select>
        </div>
        <div className="form-group" style={{ justifyContent: "flex-end" }}>
          <label className="form-check" style={{ marginTop: 22 }}>
            <input type="checkbox" checked={f.is_prep} onChange={(e) => setF({ ...f, is_prep: e.target.checked })} />
            門店半成品（有自己的製作劑量表）
          </label>
        </div>
        <div className="form-group"><label className="form-label">編號分類</label><input className="form-input" value={f.code} onChange={set("code")} placeholder="例如 B-O-T-0002" /></div>
        <div className="form-group">
          <label className="form-label">原料狀態</label>
          <select className="form-select" value={f.status} onChange={set("status")}>
            {INGREDIENT_STATUS.map((v) => <option key={v} value={v}>{v}</option>)}
          </select>
        </div>
      </div>
      <div className="form-row">
        <div className="form-group"><label className="form-label">主原料來源</label><input className="form-input" value={f.main_source} onChange={set("main_source")} /></div>
        <div className="form-group"><label className="form-label">風味原料來源</label><input className="form-input" value={f.flavor_source} onChange={set("flavor_source")} /></div>
        <div className="form-group narrow"><label className="form-label">含糖量 g/100g</label><input className="form-input" inputMode="decimal" value={f.sugar_g_per_100g} onChange={set("sugar_g_per_100g")} /></div>
        <div className="form-group narrow"><label className="form-label">熱量 kcal/100g</label><input className="form-input" inputMode="decimal" value={f.kcal_per_100g} onChange={set("kcal_per_100g")} /></div>
      </div>
      <div className="form-row">
        <div className="form-group narrow"><label className="form-label">預設份量</label><input className="form-input" inputMode="decimal" value={f.default_amount} onChange={set("default_amount")} /></div>
        <div className="form-group narrow">
          <label className="form-label">預設單位</label>
          <select className="form-select" value={f.default_unit} onChange={set("default_unit")}>
            {units.map((u) => <option key={u.code} value={u.code}>{u.label}</option>)}
          </select>
        </div>
        <div className="form-group"><label className="form-label">供應商</label><input className="form-input" value={f.supplier} onChange={set("supplier")} /></div>
        <div className="form-group"><label className="form-label">產地</label><input className="form-input" value={f.origin} onChange={set("origin")} /></div>
      </div>
      <p className="form-hint" style={{ marginBottom: 10 }}>預設份量和單位：在劑量表點這個原料的 chip 時會自動帶入。</p>
      <div className="form-row">
        <div className="form-group"><label className="form-label">煮製 / 製程</label><textarea className="form-textarea" value={f.process} onChange={set("process")} /></div>
      </div>
      <div className="form-row">
        <div className="form-group"><label className="form-label">風味</label><textarea className="form-textarea" value={f.flavor} onChange={set("flavor")} /></div>
        <div className="form-group"><label className="form-label">口感</label><textarea className="form-textarea" value={f.mouthfeel} onChange={set("mouthfeel")} /></div>
        <div className="form-group"><label className="form-label">視覺</label><textarea className="form-textarea" value={f.visual} onChange={set("visual")} /></div>
      </div>
      <div className="form-row">
        <div className="form-group"><label className="form-label">保存方式</label><input className="form-input" value={f.storage_note} onChange={set("storage_note")} /></div>
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
        {error && <span className="form-error">{error}</span>}
        <span style={{ flex: 1 }} />
        {initial && (
          <ConfirmButton
            confirmText="確定停用？舊劑量表不受影響"
            disabled={pending}
            onConfirm={() =>
              start(async () => {
                const r = await archiveIngredient({ id: initial.id });
                if (!r.ok) return setError(actionErrorText(r));
                router.push(`/ingredients?brand=${brandSlug}`);
                router.refresh();
              })
            }
          >
            停用這個原料
          </ConfirmButton>
        )}
      </div>
      {toast.node}
    </div>
  );
}
