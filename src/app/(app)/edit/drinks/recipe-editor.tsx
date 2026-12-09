"use client";

import { actionErrorText } from "@/lib/form-error";
import { useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteRegionalRecipe, deleteTempRecipe, restoreRecipeVersion, saveRecipe } from "@/lib/actions/products";
import { saveIngredient } from "@/lib/actions/ingredients";
import { CUP_SIZE, SERVE_TEMP } from "@/lib/labels";
import { useToast } from "@/components/toast";
import type { Database } from "@/lib/database.types";
import { ConfirmButton } from "@/components/confirm-button";
import { flattenMarkets, marketOptionLabel, type Market } from "@/lib/markets";
import { useUnsavedWarning } from "@/components/use-unsaved-warning";
import { useSaveAll } from "@/components/save-all";

type Enums = Database["public"]["Enums"];
type RecipeRow = Database["public"]["Tables"]["recipes"]["Row"];
type ItemRow = Database["public"]["Tables"]["recipe_items"]["Row"];

export type EditorRecipe = RecipeRow & { recipe_items: ItemRow[]; recipe_sweetness: { level_id: string; amount: number | null; topping_amount: number | null; sugar_key: string | null }[];
};
export type Library = {
  categories: { id: string; name: string }[];
  ingredients: { id: string; name: string; category_id: string | null; default_unit: string | null; default_amount: number | null }[];
  units: { code: string; label: string }[];
};

type Row = {
  key: string;
  ingredient_id: string;
  amount: string;
  /** 加料版份量；空白 = 跟不加料一樣 */
  topping_amount: string;
  unit: string;
  step: string;
  is_main: boolean;
  note: string;
};
type Header = {
  effective_date: string;
  cup_volume_ml: string;
  tea_ingredient_id: string;
  tea_grams: string;
  water_ml: string;
  water_temp_c: string;
  steep_seconds: string;
  brew_notes: string;
  notes: string;
  sugar_ingredient_id: string;
  sugar_unit: string;
  /** 加料說明；空白 = 沒有加料版 */
  topping_note: string;
  /** 甜度 id → 糖量；糖量和按鍵都空白 = 不提供這個甜度 */
  sweetness: Record<string, string>;
  /** 甜度 id → 加料版糖量 */
  sweetness_topping: Record<string, string>;
  /** 甜度 id → 果糖機按鍵 (例如 0.7+0.2)，照原樣存文字 */
  sugar_keys: Record<string, string>;
};
type Draft = { rows: Row[]; header: Header };

const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
let seq = 0;
const newKey = () => `r${Date.now()}-${seq++}`;

function draftFrom(r?: EditorRecipe): Draft {
  return {
    rows: (r?.recipe_items ?? [])
      .slice()
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((it) => ({
        key: newKey(),
        ingredient_id: it.ingredient_id,
        amount: s(it.amount),
        topping_amount: s(it.topping_amount),
        unit: it.unit,
        step: s(it.step),
        is_main: it.is_main,
        note: s(it.note),
      })),
    header: {
      effective_date: s(r?.effective_date),
      cup_volume_ml: s(r?.cup_volume_ml),
      tea_ingredient_id: s(r?.tea_ingredient_id),
      tea_grams: s(r?.tea_grams),
      water_ml: s(r?.water_ml),
      water_temp_c: s(r?.water_temp_c),
      steep_seconds: s(r?.steep_seconds),
      brew_notes: s(r?.brew_notes),
      notes: s(r?.notes),
      sugar_ingredient_id: s(r?.sugar_ingredient_id),
      sugar_unit: r?.sugar_unit ?? "g",
      topping_note: s(r?.topping_note),
      sweetness: Object.fromEntries((r?.recipe_sweetness ?? []).map((sw) => [sw.level_id, s(sw.amount)])),
      sweetness_topping: Object.fromEntries((r?.recipe_sweetness ?? []).map((sw) => [sw.level_id, s(sw.topping_amount)])),
      sugar_keys: Object.fromEntries((r?.recipe_sweetness ?? []).map((sw) => [sw.level_id, s(sw.sugar_key)])),
    },
  };
}

/**
 * 劑量表編輯器
 * - 上方杯型 / 冰熱切換，每個組合各一張劑量表
 * - 區域: 「標準」是預設劑量；某些區域有特殊劑量調整時，另存一張該區域的劑量表
 * - 原料庫 chip: 點一下加一行 (帶入預設份量與單位)，再點一下移除
 * - 「＋ 新增原料」加一行空白，從下拉選原料
 */
export function RecipeEditor({
  drinkId,
  brandId,
  cupSizes,
  levels,
  recipes,
  library,
  markets,
}: {
  drinkId: string;
  brandId: string;
  levels: { id: string; name: string }[];
  cupSizes: Enums["cup_size"][];
  recipes: EditorRecipe[];
  library: Library;
  markets: Market[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const current = recipes.filter((r) => r.is_current);
  const first = current.find((r) => !r.market_id && cupSizes.includes(r.cup_size));

  const [cup, setCup] = useState<Enums["cup_size"]>(first?.cup_size ?? cupSizes[0]);
  const [temp, setTemp] = useState<Enums["serve_temp"]>(first?.temp ?? "any");
  /** "" = 標準劑量表 */
  const [mkt, setMkt] = useState("");
  const key = `${cup}|${temp}|${mkt}`;
  const currentFor = (c: string, t: string, m = mkt) =>
    current.find((r) => r.cup_size === c && r.temp === t && (r.market_id ?? "") === m);

  const marketOptions = flattenMarkets(markets);
  const marketName = (id: string) => markets.find((m) => m.id === id)?.name ?? "";
  // 這個杯型 + 冰熱已經有區域調整的區域
  const adjusted = new Set(current.filter((r) => r.cup_size === cup && r.temp === temp && r.market_id).map((r) => r.market_id!));
  const standard = currentFor(cup, temp, "");

  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  // 區域還沒有調整版 → 從標準版複製一份當起點
  // 沒改過的就從資料算 (記住結果，原料行的 key 才不會每次重算、輸入框不會跳掉)
  const pristine = useMemo(
    () => draftFrom(currentFor(cup, temp) ?? (mkt ? standard : undefined)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [key, recipes],
  );
  const draft = drafts[key] ?? pristine;
  // 有改過、還沒存的劑量表 (杯型|冰熱|區域)
  const [dirtyKeys, setDirtyKeys] = useState<string[]>([]);
  // persistAll 定義在下面，透過 ref 呼叫最新版本
  const inSaveAll = useSaveAll(
    "recipe",
    dirtyKeys.length > 1 ? `劑量表 ${dirtyKeys.length} 張` : "劑量表",
    dirtyKeys.length > 0,
    () => persistAllRef.current(),
  );
  useUnsavedWarning(dirtyKeys.length > 0 && !inSaveAll);
  const markClean = (k: string) => setDirtyKeys((ks) => ks.filter((x) => x !== k));
  const update = (d: Draft) => {
    setDrafts((all) => ({ ...all, [key]: d }));
    setDirtyKeys((ks) => (ks.includes(key) ? ks : [...ks, key]));
  };
  const setRows = (rows: Row[]) => update({ ...draft, rows });

  const [ings, setIngs] = useState(library.ingredients);
  const ingMap = useMemo(() => new Map(ings.map((i) => [i.id, i])), [ings]);
  const [search, setSearch] = useState("");
  const [newVersion, setNewVersion] = useState(false);
  const [invalid, setInvalid] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState({ name: "", category_id: "", unit: "g" });

  const used = new Set(draft.rows.map((r) => r.ingredient_id).filter(Boolean));
  const thisRecipe = currentFor(cup, temp);
  const history = recipes
    .filter((r) => r.cup_size === cup && r.temp === temp && (r.market_id ?? "") === mkt && !r.is_current)
    .sort((a, b) => b.version - a.version);

  function rowFor(ingId: string): Row {
    const ing = ingMap.get(ingId);
    return {
      key: newKey(),
      ingredient_id: ingId,
      amount: s(ing?.default_amount),
      topping_amount: "",
      unit: ing?.default_unit ?? library.units[0]?.code ?? "g",
      step: "",
      is_main: false,
      note: "",
    };
  }

  function toggleChip(ingId: string) {
    if (used.has(ingId)) setRows(draft.rows.filter((r) => r.ingredient_id !== ingId));
    else setRows([...draft.rows, rowFor(ingId)]);
  }

  function patchRow(k: string, patch: Partial<Row>) {
    setRows(
      draft.rows.map((r) => {
        if (r.key !== k) return r;
        const next = { ...r, ...patch };
        // 選了原料而單位還沒動過 → 帶入該原料的預設單位
        if (patch.ingredient_id && !r.ingredient_id) {
          const ing = ingMap.get(patch.ingredient_id);
          if (ing?.default_unit) next.unit = ing.default_unit;
          if (!r.amount && ing?.default_amount !== null && ing?.default_amount !== undefined) next.amount = String(ing.default_amount);
        }
        return next;
      }),
    );
  }

  function addIngredient() {
    if (!adding.name.trim()) return;
    setError(null);
    start(async () => {
      const r = await saveIngredient({
        name: adding.name.trim(),
        brand_id: brandId,
        category_id: adding.category_id || null,
        default_unit: adding.unit,
      });
      if (!r.ok) return setError(r.error);
      const ing = { id: r.data.id, name: adding.name.trim(), category_id: adding.category_id || null, default_unit: adding.unit, default_amount: null };
      setIngs((list) => [...list, ing]);
      setRows([...draft.rows, { ...rowFor(ing.id), unit: adding.unit }]);
      setAdding({ ...adding, name: "" });
      toast.show(`✓ 已把「${ing.name}」加進原料庫`);
    });
  }

  /** 存一張劑量表 (k = 杯型|冰熱|區域)；quiet = 由「儲存全部」呼叫 */
  async function persist(k: string, d: Draft, asNewVersion: boolean, quiet = false): Promise<boolean> {
    const [c, t, m] = k.split("|");
    if (d.rows.some((r) => !r.ingredient_id)) {
      if (k === key) setInvalid(true);
      setError(`${CUP_SIZE[c as Enums["cup_size"]]} ${SERVE_TEMP[t as Enums["serve_temp"]]}${m ? ` ${marketName(m)}` : ""}：有原料還沒選，請選好或刪掉那一行`);
      return false;
    }
    setInvalid(false);
    const r = await saveRecipe({
      drink_id: drinkId,
      cup_size: c as Enums["cup_size"],
      temp: t as Enums["serve_temp"],
      market_id: m || null,
      new_version: asNewVersion,
      header: (() => {
        const { sweetness, sweetness_topping, sugar_keys, ...rest } = d.header;
        const v = (m: Record<string, string>, id: string) => (m[id] ?? "").trim();
        return {
          ...rest,
          sweetness: levels
            .filter((l) => v(sweetness, l.id) !== "" || v(sugar_keys, l.id) !== "")
            .map((l) => ({
              level_id: l.id,
              amount: v(sweetness, l.id),
              topping_amount: v(sweetness_topping, l.id),
              sugar_key: v(sugar_keys, l.id),
            })),
        };
      })(),
      items: d.rows.map((row) => ({
        ingredient_id: row.ingredient_id,
        amount: row.amount,
        topping_amount: row.topping_amount,
        unit: row.unit,
        step: row.step,
        is_main: row.is_main,
        note: row.note,
      })),
    });
    if (!r.ok) {
      setError(actionErrorText(r));
      return false;
    }
    markClean(k);
    if (!quiet) {
      toast.show("✓ 劑量表已儲存");
      router.refresh();
    }
    return true;
  }

  function save() {
    setError(null);
    start(async () => {
      if (await persist(key, draft, newVersion && Boolean(thisRecipe))) setNewVersion(false);
    });
  }

  const persistAllRef = useRef<() => Promise<boolean>>(async () => true);
  persistAllRef.current = persistAll;

  /** 「儲存全部」: 所有改過的杯型 / 冰熱 / 區域都存 (勾了另存新版本的只套用在目前這張) */
  async function persistAll(): Promise<boolean> {
    setError(null);
    let okAll = true;
    for (const k of dirtyKeys) {
      const d = drafts[k];
      if (!d) continue;
      const ok = await persist(k, d, k === key && newVersion && Boolean(thisRecipe), true);
      okAll &&= ok;
    }
    if (okAll) setNewVersion(false);
    return okAll;
  }

  function removeRegional() {
    if (!mkt) return;
    setError(null);
    start(async () => {
      const r = await deleteRegionalRecipe({ drink_id: drinkId, cup_size: cup, temp, market_id: mkt });
      if (!r.ok) return setError(r.error);
      setDrafts((all) => {
        const { [key]: _drop, ...rest } = all;
        return rest;
      });
      markClean(key);
      toast.show(`✓ 已刪除${marketName(mkt)}的劑量調整，之後用標準版`);
      setMkt("");
      router.refresh();
    });
  }

  // 標準劑量表 (不含區域調整) 的現行版數量；只剩一張時不能刪
  const standardCount = current.filter((r) => !r.market_id).length;

  /** 刪掉目前這個杯型 × 溫度版本 (現行版、舊版本、這個溫度的區域調整一起刪) */
  function removeTemp() {
    if (mkt || !thisRecipe) return;
    setError(null);
    const label = `${cupSizes.length > 1 ? `${CUP_SIZE[cup]} ` : ""}${SERVE_TEMP[temp]}`;
    start(async () => {
      const r = await deleteTempRecipe({ drink_id: drinkId, cup_size: cup, temp });
      if (!r.ok) return setError(r.error);
      const prefix = `${cup}|${temp}|`;
      setDrafts((all) => Object.fromEntries(Object.entries(all).filter(([k]) => !k.startsWith(prefix))));
      setDirtyKeys((ks) => ks.filter((k) => !k.startsWith(prefix)));
      setNewVersion(false);
      // 切到還有劑量表的版本
      const next = current.find((x) => !x.market_id && !(x.cup_size === cup && x.temp === temp));
      if (next) {
        setCup(next.cup_size);
        setTemp(next.temp);
      }
      toast.show(`✓ 已刪除「${label}」的劑量表`);
      router.refresh();
    });
  }

  function restore(id: string) {
    start(async () => {
      const r = await restoreRecipeVersion({ id });
      if (!r.ok) return setError(r.error);
      setDrafts((all) => {
        const { [key]: _drop, ...rest } = all;
        return rest;
      });
      markClean(key);
      toast.show("✓ 已改回舊版本");
      router.refresh();
    });
  }

  const h = draft.header;
  const setH = (k: keyof Header) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    update({ ...draft, header: { ...h, [k]: e.target.value } });

  const q = search.trim().toLowerCase();
  const visible = ings.filter((i) => !q || i.name.toLowerCase().includes(q));
  const groups = [
    ...library.categories.map((c) => ({ id: c.id, name: c.name, items: visible.filter((i) => i.category_id === c.id) })),
    { id: "none", name: "未分類", items: visible.filter((i) => !i.category_id) },
  ].filter((g) => g.items.length > 0);

  // 原料下拉選單 (依分類分組)，原料行、糖、茶葉共用
  const groupedOptions = (
    <>
      {library.categories.map((c) => {
        const items = ings.filter((i) => i.category_id === c.id);
        return items.length ? (
          <optgroup key={c.id} label={c.name}>
            {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </optgroup>
        ) : null;
      })}
      {ings.filter((i) => !i.category_id).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
    </>
  );

  return (
    <div className="form-section" id="recipe">
      <div className="form-section-title">
        <span>
          劑量表 — {CUP_SIZE[cup]}
          {temp !== "any" && ` ${SERVE_TEMP[temp]}`}
          {mkt ? ` · ${marketName(mkt)}調整版` : markets.length ? " · 標準" : ""}
          {thisRecipe ? ` · 目前 v${thisRecipe.version}` : " · 尚未建立"}
          {dirtyKeys.includes(key) && <span className="unsaved-hint" style={{ marginLeft: 8 }}>● 尚未儲存</span>}
        </span>
        <button className="btn primary sm" onClick={save} disabled={pending}>{pending ? "儲存中…" : "儲存劑量表"}</button>
      </div>

      <div className="form-row" style={{ alignItems: "center" }}>
        {cupSizes.length > 1 && (
          <div className="seg">
            {cupSizes.map((c) => (
              <button key={c} className={c === cup ? "on" : ""} onClick={() => setCup(c)}>
                {CUP_SIZE[c]}
                {current.some((r) => r.cup_size === c) ? " ●" : ""}
              </button>
            ))}
          </div>
        )}
        <div className="seg">
          {(Object.keys(SERVE_TEMP) as Enums["serve_temp"][]).map((t) => (
            <button key={t} className={t === temp ? "on" : ""} onClick={() => setTemp(t)}>
              {SERVE_TEMP[t]}
              {currentFor(cup, t) ? " ●" : ""}
            </button>
          ))}
        </div>
        <span className="form-hint">● = 已有劑量表。冰熱配方一樣就用「不分冰熱」。</span>
        {!mkt && thisRecipe && (
          standardCount > 1 ? (
            <ConfirmButton
              onConfirm={removeTemp}
              disabled={pending}
              confirmText={
                adjusted.size > 0
                  ? `確定刪除「${SERVE_TEMP[temp]}」？（${adjusted.size} 個區域調整也會一起刪）`
                  : `確定刪除「${SERVE_TEMP[temp]}」劑量表？`
              }
            >
              刪除「{SERVE_TEMP[temp]}」版本
            </ConfirmButton>
          ) : (
            <span className="form-hint">只剩這個版本，不能刪除</span>
          )
        )}
      </div>

      {markets.length > 0 && (
        <div className="form-row" style={{ alignItems: "center" }}>
          <div className="seg">
            <button className={mkt === "" ? "on" : ""} onClick={() => setMkt("")}>
              標準{standard ? " ●" : ""}
            </button>
            {[...adjusted].map((id) => (
              <button key={id} className={mkt === id ? "on" : ""} onClick={() => setMkt(id)}>
                {marketName(id)} ●
              </button>
            ))}
            {mkt && !adjusted.has(mkt) && <button className="on">{marketName(mkt)}（新）</button>}
          </div>
          <select
            className="form-select"
            style={{ width: "auto", minWidth: 180 }}
            value=""
            onChange={(e) => e.target.value && setMkt(e.target.value)}
            aria-label="新增區域劑量調整"
          >
            <option value="">＋ 區域劑量調整…</option>
            {marketOptions
              .filter((m) => m.is_active !== false && !adjusted.has(m.id))
              .map((m) => <option key={m.id} value={m.id}>{marketOptionLabel(m)}</option>)}
          </select>
          <span className="form-hint">
            {mkt
              ? thisRecipe
                ? `${marketName(mkt)}的門市用這張；其他區域用標準版。`
                : `從標準版複製過來，改好按「儲存劑量表」才會建立${marketName(mkt)}的調整版。`
              : "某些區域劑量不一樣時，選區域另存一張調整版。"}
          </span>
          {mkt && thisRecipe && (
            <ConfirmButton onConfirm={removeRegional} disabled={pending}>刪除這個區域的調整</ConfirmButton>
          )}
        </div>
      )}

      <div className="ing-library">
        <div className="ing-lib-title">
          <span>原料庫 — 點一下加入劑量表，再點一下移除</span>
          <input
            className="form-input"
            style={{ width: 180, padding: "4px 8px", fontSize: "0.9231rem" }}
            placeholder="搜尋原料…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        {groups.length === 0 && <div className="form-hint">{ings.length ? "找不到符合的原料" : "原料庫還是空的，用下面的欄位新增第一個原料"}</div>}
        {groups.map((g) => (
          <div key={g.id}>
            <div className="ing-cat">{g.name}</div>
            <div className="ing-chips">
              {g.items.map((i) => (
                <button key={i.id} type="button" className={`ing-chip ${used.has(i.id) ? "on" : ""}`} onClick={() => toggleChip(i.id)}>
                  {i.name}
                  {(i.default_amount !== null || i.default_unit) && (
                    <small>{s(i.default_amount)} {library.units.find((u) => u.code === i.default_unit)?.label ?? ""}</small>
                  )}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="ing-add">
          <input
            className="form-input"
            placeholder="原料庫沒有？輸入新原料名稱"
            value={adding.name}
            onChange={(e) => setAdding({ ...adding, name: e.target.value })}
            onKeyDown={(e) => e.key === "Enter" && addIngredient()}
          />
          <select className="form-select" value={adding.category_id} onChange={(e) => setAdding({ ...adding, category_id: e.target.value })}>
            <option value="">分類</option>
            {library.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select className="form-select" style={{ flex: "0 0 90px" }} value={adding.unit} onChange={(e) => setAdding({ ...adding, unit: e.target.value })}>
            {library.units.map((u) => <option key={u.code} value={u.code}>{u.label}</option>)}
          </select>
          <button className="btn sm" onClick={addIngredient} disabled={pending || !adding.name.trim()}>＋ 加進原料庫</button>
        </div>
      </div>

      <div className="recipe-editor">
        <div className="recipe-grid recipe-col-heads">
          <span>原料</span>
          <span>份量</span>
          <span className="hide-sm" title="加料時的份量；空白 = 跟不加料一樣">加料版</span>
          <span>單位</span>
          <span className="hide-sm">步驟</span>
          <span className="hide-sm">備註</span>
          <span title="主要原物料會自動列在品項頁">主要</span>
          <span />
        </div>
        {draft.rows.length === 0 && <div className="recipe-empty">還沒有原料。點上面的原料 chip，或按下方「＋ 新增原料」。</div>}
        {draft.rows.map((r, idx) => (
          <div key={r.key} className={`recipe-grid recipe-row-item ${invalid && !r.ingredient_id ? "invalid" : ""}`}>
            <select value={r.ingredient_id} onChange={(e) => patchRow(r.key, { ingredient_id: e.target.value })} aria-label="原料">
              <option value="">— 選原料 —</option>
              {groupedOptions}
            </select>
            <input inputMode="decimal" value={r.amount} onChange={(e) => patchRow(r.key, { amount: e.target.value })} placeholder="份量" aria-label="份量" />
            <input className="hide-sm" inputMode="decimal" value={r.topping_amount} onChange={(e) => patchRow(r.key, { topping_amount: e.target.value })} placeholder="加料版" title="加料時的份量；空白 = 跟不加料一樣" aria-label="加料版份量" />
            <select value={r.unit} onChange={(e) => patchRow(r.key, { unit: e.target.value })} aria-label="單位">
              {library.units.map((u) => <option key={u.code} value={u.code}>{u.label}</option>)}
            </select>
            <input className="hide-sm" value={r.step} onChange={(e) => patchRow(r.key, { step: e.target.value })} placeholder={`第 ${idx + 1} 步`} aria-label="步驟" />
            <input className="hide-sm" value={r.note} onChange={(e) => patchRow(r.key, { note: e.target.value })} placeholder="備註" aria-label="備註" />
            <label className="r-main">
              <input type="checkbox" checked={r.is_main} onChange={(e) => patchRow(r.key, { is_main: e.target.checked })} aria-label="主要原物料" />
              <span className="r-main-txt">主要</span>
            </label>
            <button type="button" className="r-del" title="刪除這一行" onClick={() => setRows(draft.rows.filter((x) => x.key !== r.key))}>×</button>
          </div>
        ))}
        <button
          type="button"
          className="recipe-add-row"
          onClick={() => setRows([...draft.rows, { key: newKey(), ingredient_id: "", amount: "", topping_amount: "", unit: library.units[0]?.code ?? "g", step: "", is_main: false, note: "" }])}
        >
          ＋ 新增原料
        </button>
      </div>

      <div className="form-section-title" style={{ marginTop: 18 }}>糖量（依甜度）</div>
      {levels.length === 0 ? (
        <p className="form-hint" style={{ marginBottom: 10 }}>這個品牌還沒設定甜度選項。</p>
      ) : (
        <>
          <div className="form-row">
            <div className="form-group" style={{ flex: 2 }}>
              <label className="form-label">用哪種糖</label>
              <select className="form-select" value={h.sugar_ingredient_id} onChange={setH("sugar_ingredient_id")}>
                <option value="">—</option>
                {groupedOptions}
              </select>
            </div>
            <div className="form-group narrow">
              <label className="form-label">單位</label>
              <select className="form-select" value={h.sugar_unit} onChange={setH("sugar_unit")}>
                {library.units.map((u) => <option key={u.code} value={u.code}>{u.label}</option>)}
              </select>
            </div>
          </div>
          <div className="table-wrap" style={{ marginBottom: 6 }}>
            <table className="data sweet-grid">
              <thead>
                <tr>
                  <th />
                  {levels.map((l) => <th key={l.id}>{l.name}</th>)}
                </tr>
              </thead>
              <tbody>
                {(
                  [
                    ["sweetness", "糖量", "decimal"],
                    ["sweetness_topping", "加料版糖量", "decimal"],
                    ["sugar_keys", "果糖機按鍵", "text"],
                  ] as const
                ).map(([field, label, mode]) => (
                  <tr key={field}>
                    <th scope="row">{label}</th>
                    {levels.map((l) => (
                      <td key={l.id}>
                        <input
                          className="form-input"
                          inputMode={mode}
                          aria-label={`${l.name} ${label}`}
                          placeholder={field === "sugar_keys" ? "例如 0.7+0.2" : ""}
                          value={h[field][l.id] ?? ""}
                          onChange={(e) => update({ ...draft, header: { ...h, [field]: { ...h[field], [l.id]: e.target.value } } })}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="form-hint" style={{ marginBottom: 10 }}>
            每個甜度填糖量；不加糖填 0。用果糖機的品項填按鍵（照機器上的寫法，例如 0.7+0.2 或 1-1+），按鍵不是實際重量，不用換算。
            糖量和按鍵都空白 = 這杯不提供這個甜度。加料版糖量空白 = 跟不加料一樣。
          </p>
        </>
      )}

      <div className="form-section-title" style={{ marginTop: 18 }}>淬茶參數</div>
      <div className="form-row">
        <div className="form-group" style={{ flex: 2 }}>
          <label className="form-label">茶葉</label>
          <select className="form-select" value={h.tea_ingredient_id} onChange={setH("tea_ingredient_id")}>
            <option value="">—</option>
            {groupedOptions}
          </select>
        </div>
        <div className="form-group narrow"><label className="form-label">茶葉 (g)</label><input className="form-input" inputMode="decimal" value={h.tea_grams} onChange={setH("tea_grams")} /></div>
        <div className="form-group narrow"><label className="form-label">水量 (ml)</label><input className="form-input" inputMode="decimal" value={h.water_ml} onChange={setH("water_ml")} /></div>
        <div className="form-group narrow"><label className="form-label">水溫 (°C)</label><input className="form-input" inputMode="decimal" value={h.water_temp_c} onChange={setH("water_temp_c")} /></div>
        <div className="form-group narrow"><label className="form-label">浸泡 (秒)</label><input className="form-input" inputMode="numeric" value={h.steep_seconds} onChange={setH("steep_seconds")} /></div>
      </div>
      <div className="form-row">
        <div className="form-group"><label className="form-label">淬茶備註</label><input className="form-input" value={h.brew_notes} onChange={setH("brew_notes")} placeholder="例如：每 10 分鐘攪拌一次" /></div>
        <div className="form-group narrow"><label className="form-label">杯容量 (ml)</label><input className="form-input" inputMode="numeric" value={h.cup_volume_ml} onChange={setH("cup_volume_ml")} /></div>
        <div className="form-group narrow" style={{ flex: "0 0 160px" }}><label className="form-label">生效日</label><input className="form-input" type="date" value={h.effective_date} onChange={setH("effective_date")} /></div>
      </div>
      <div className="form-row">
        <div className="form-group">
          <label className="form-label">加料說明</label>
          <input className="form-input" value={h.topping_note} onChange={setH("topping_note")} placeholder="例如：加料秤 125g：珍珠 / 椰果 / 纖果。空白 = 沒有加料版" />
        </div>
      </div>
      <div className="form-row">
        <div className="form-group"><label className="form-label">劑量表備註</label><textarea className="form-textarea" value={h.notes} onChange={setH("notes")} /></div>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
        {thisRecipe && (
          <label className="form-check">
            <input type="checkbox" checked={newVersion} onChange={(e) => setNewVersion(e.target.checked)} />
            另存為新版本（保留 v{thisRecipe.version} 當紀錄）
          </label>
        )}
        <span style={{ flex: 1 }} />
        {error && <span className="form-error">{error}</span>}
        <button className="btn primary" onClick={save} disabled={pending}>{pending ? "儲存中…" : "儲存劑量表"}</button>
      </div>

      {history.length > 0 && (
        <div style={{ marginTop: 14 }}>
          <div className="form-label" style={{ marginBottom: 6 }}>舊版本</div>
          <div className="filter-row">
            {history.map((r) => (
              <span key={r.id} className="m-tag" style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
                v{r.version} · {r.recipe_items.length} 項{r.effective_date ? ` · ${r.effective_date}` : ""}
                <button className="btn sm ghost" style={{ padding: "0 6px" }} onClick={() => restore(r.id)} disabled={pending}>改回這版</button>
              </span>
            ))}
          </div>
        </div>
      )}
      {toast.node}
    </div>
  );
}
