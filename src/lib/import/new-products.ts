/**
 * 新品填表 Excel → 匯入資料 (給 public.import_new_products)。
 * 規則和 /mnt/project-files/新品匯入/程式/excel_to_sql.py 相同，表頭名稱要和範本一樣。
 * 純函式：瀏覽器讀完 Excel 後在這裡檢查，錯誤列出「分頁、第幾列、哪一欄」。
 */

export type Cell = string | number | boolean | Date | null | undefined;
export type Sheets = Record<string, Cell[][]>;

export type BrandConfig = {
  slug: string;
  name: string;
  cups: string[]; // brands.cup_sizes，例如 ["STD"] / ["M", "L"]
  sections: { name: string; slug: string }[];
  markets: { name: string; code: string }[];
  levels: string[];
  categories: string[];
};

type Sweet = { amount: number | null; topping_amount: number | null; sugar_key: string | null };
export type ImportItem = {
  name: string;
  amount: number | null;
  topping_amount: number | null;
  unit: string;
  step: string | null;
  is_main: boolean;
  note: string | null;
};
export type ImportRecipe = {
  row: number;
  cup: string;
  temp: string;
  market: string | null;
  header: {
    tea: string | null;
    tea_grams: number | null;
    cup_volume_ml: number | null;
    brew_notes: string | null;
    notes: string | null;
    topping_note: string | null;
    sugar: string | null;
    sugar_unit: string | null;
    sweetness: Record<string, Sweet>;
  };
  items: ImportItem[];
};
export type ImportLaunch = {
  market: string;
  kind: string;
  launch_date: string | null;
  end_date: string | null;
  campaign: string | null;
  price: number | null;
  currency: string | null;
  stores_note: string | null;
  note: string | null;
};
export type ImportDrink = {
  row: number;
  code: string | null;
  name: string;
  name_en: string | null;
  section: string;
  series: string;
  okr_year: number | null;
  status: string;
  status_given: boolean;
  flavor: string | null;
  mouthfeel: string | null;
  visual: string | null;
  prep_notes: string | null;
  pitch: string | null;
  pitch_en: string | null;
  recipes: ImportRecipe[];
  launches: ImportLaunch[];
};
export type ImportNewIngredient = {
  name: string;
  category: string;
  unit: string | null;
  is_prep: boolean;
  shared: boolean;
  code: string | null;
  status: string;
  storage: string | null;
};
export type ImportData = { brand: string; drinks: ImportDrink[]; new_ings: ImportNewIngredient[] };

export const SHEETS = {
  drinks: "品項基本資料",
  recipes: "劑量表",
  items: "原料配方",
  launches: "上市區域",
  newIng: "新原料",
  alias: "原料對照",
  lists: "清單",
} as const;

type Col = [key: string, header: string, required: boolean];
const DRINK_COLS: Col[] = [
  ["code", "研發編號", false], ["name", "品名", true], ["name_en", "英文名", false], ["section", "分區", true],
  ["series", "系列", true], ["okr_year", "OKR年度", false], ["status", "狀態", false], ["flavor", "風味", false],
  ["mouthfeel", "口感", false], ["visual", "視覺", false], ["prep_notes", "製作注意事項", false],
  ["pitch", "銷售話術", false], ["pitch_en", "英文銷售話術", false],
];
const RECIPE_COLS: Col[] = [
  ["code", "研發編號", false], ["name", "品名", false], ["cup", "杯型", false], ["temp", "冰熱", true],
  ["market", "區域調整", false], ["cup_ml", "杯量(ml)", false], ["tea", "茶葉", false], ["tea_g", "茶葉(g)", false],
  ["sugar", "糖", false], ["sugar_unit", "糖單位", false],
  ["topping_note", "加料說明", false], ["brew", "萃茶說明", false], ["notes", "作法", false],
];
const ITEM_COLS: Col[] = [
  ["code", "研發編號", false], ["name", "品名", false], ["cup", "杯型", false], ["temp", "冰熱", false],
  ["market", "區域調整", false], ["ing", "原料", true], ["amount", "份量", false], ["t_amount", "加料版份量", false],
  ["unit", "單位", true], ["step", "步驟", false], ["main", "主要原料", false], ["note", "備註", false],
];
const LAUNCH_COLS: Col[] = [
  ["code", "研發編號", false], ["name", "品名", false], ["market", "上市區域", true], ["kind", "類型", false],
  ["start", "上市日", false], ["end", "下架日", false], ["campaign", "檔期名稱", false], ["price", "售價", false],
  ["currency", "幣別", false], ["stores", "上市門市", false], ["note", "備註", false],
];
const NEW_ING_COLS: Col[] = [
  ["name", "原料名稱", true], ["category", "分類", true], ["unit", "預設單位", false], ["is_prep", "門店半成品", false],
  ["shared", "兩品牌共用", false], ["ing_code", "原料編號", false], ["status", "原料狀態", false],
  ["storage", "保存方式", false],
];
const ALIAS_COLS: Col[] = [["from", "劑量表寫法", true], ["to", "原料庫名稱", true]];

const STATUS: Record<string, string> = { 草稿: "draft", 研發中: "developing", 待上市: "ready", 已上市: "live", 已下架: "archived" };
const TEMPS: Record<string, string> = { 冰: "ice", 熱: "hot", 不分: "any", 冰熱: "any" };
const CUPS: Record<string, string> = { 標準杯: "STD", STD: "STD", M: "M", L: "L", M杯: "M", L杯: "L" };
const KINDS: Record<string, string> = { 上市: "launch", 出口: "export" };
const UNITS: Record<string, string> = {
  g: "g", 克: "g", ml: "ml", cc: "ml", 毫升: "ml", oz: "oz", 顆: "pcs", pcs: "pcs", 片: "slice", slice: "slice",
  匙: "scoop", scoop: "scoop", 壓: "pump", pump: "pump", 杯: "cup", cup: "cup", 份: "portion", portion: "portion",
  "%": "pct", pct: "pct",
};
const ING_STATUS = ["研發候選", "正式物料", "待確認"];
const NOT_MAIN = new Set(["冰塊", "熱水", "RO水", "冰水", "水"]);
const YES = new Set(["是", "y", "yes", "v", "o", "true", "1", "✓"]);
const NO = new Set(["否", "n", "no", "x", "false", "0"]);
const SWEET_RE = /^(.+?)(加料版?糖量|糖量|按鍵)$/;
// 劑量表同一列的原料：原料1 / 份量1 / 單位1 / 加料份量1、原料2 …
const SLOT_RE = /^(原料|份量|單位|加料版?份量)(\d+)$/;
const CUP_LABEL: Record<string, string> = { STD: "標準杯", M: "M", L: "L" };
const TEMP_LABEL: Record<string, string> = { ice: "冰", hot: "熱", any: "不分" };

const normHeader = (v: Cell) =>
  String(v ?? "").replace(/[\s*＊]/g, "").replace(/（/g, "(").replace(/）/g, ")");

function pad(n: number) {
  return String(n).padStart(2, "0");
}

export function text(v: Cell): string | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
  const s = String(v).replace(/\r\n?/g, "\n").replace(/　/g, " ").trim();
  return s || null;
}

class Errors extends Array<string> {
  add(sheet: string, row: number, col: string | null, msg: string) {
    this.push(`「${sheet}」第 ${row} 列${col ? `「${col}」` : ""}：${msg}`);
  }
}

type Row = { row: number; v: Record<string, Cell> };

function readSheet(sheets: Sheets, title: string, cols: Col[], errors: Errors, dynamic?: (h: string) => string | null): Row[] {
  const data = sheets[title];
  if (!data || data.length === 0) return [];
  const byHeader = new Map(cols.map(([k, h]) => [normHeader(h), k]));
  const keys: (string | null)[] = (data[0] ?? []).map((h) => {
    const n = normHeader(h);
    if (!n) return null;
    return byHeader.get(n) ?? (dynamic ? dynamic(n) : null);
  });
  const rows: Row[] = [];
  data.slice(1).forEach((cells, i) => {
    const v: Record<string, Cell> = {};
    cells.forEach((c, j) => {
      const k = keys[j];
      if (k && c !== null && c !== undefined) v[k] = c;
    });
    if (Object.values(v).some((x) => text(x))) rows.push({ row: i + 2, v });
  });
  if (rows.length)
    for (const [k, h, req] of cols) if (req && !keys.includes(k)) errors.add(title, 1, h, "找不到這一欄 (表頭名稱不要改)");
  return rows;
}

function number(v: Cell, sheet: string, row: number, col: string, errors: Errors): number | null {
  if (v === null || v === undefined || text(v) === null) return null;
  if (typeof v === "number") return v;
  const m = /^\s*([\d.]+)\s*(g|ml|cc|克|毫升|oz)?\s*$/.exec(String(v));
  if (!m || Number.isNaN(Number(m[1]))) {
    errors.add(sheet, row, col, `「${text(v)}」不是數字 (文字說明請寫到備註)`);
    return null;
  }
  return Number(m[1]);
}

function pick(v: Cell, table: Record<string, string>, sheet: string, row: number, col: string, errors: Errors, def: string | null = null) {
  const t = text(v);
  if (t === null) return def;
  if (t in table) return table[t];
  const hit = Object.keys(table).find((k) => k.toLowerCase() === t.toLowerCase());
  if (hit) return table[hit];
  errors.add(sheet, row, col, `「${t}」不在選項裡 (${[...new Set(Object.keys(table))].join(" / ")})`);
  return def;
}

function yesno(v: Cell, sheet: string, row: number, col: string, errors: Errors, def: boolean) {
  const t = text(v);
  if (t === null) return def;
  if (YES.has(t.toLowerCase())) return true;
  if (NO.has(t.toLowerCase())) return false;
  errors.add(sheet, row, col, `請填「是」或「否」，現在是「${t}」`);
  return def;
}

function date(v: Cell, sheet: string, row: number, col: string, errors: Errors): string | null {
  if (v === null || v === undefined || text(v) === null) return null;
  if (v instanceof Date) return text(v);
  const m = /^\s*(\d{4})[/.\-年](\d{1,2})[/.\-月](\d{1,2})日?\s*$/.exec(String(v));
  if (!m) {
    errors.add(sheet, row, col, `「${text(v)}」不是日期，請寫成 2027/1/20`);
    return null;
  }
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCMonth() !== mo - 1) {
    errors.add(sheet, row, col, `「${text(v)}」不是正確的日期`);
    return null;
  }
  return `${y}-${pad(mo)}-${pad(d)}`;
}

/** 份量格：「34」「150ml」「加滿」都可以；不是數字的整段當備註 */
function amountWithUnit(v: Cell): { amount: number | null; unit: string | null; note: string | null } {
  const t = text(v);
  if (t === null) return { amount: null, unit: null, note: null };
  if (typeof v === "number") return { amount: v, unit: null, note: null };
  const m = /^([\d.]+)\s*(g|ml|cc|克|毫升|oz|顆|片|匙|壓|杯|份|%)?$/i.exec(t);
  if (m && !Number.isNaN(Number(m[1]))) return { amount: Number(m[1]), unit: m[2] ? (UNITS[m[2].toLowerCase()] ?? UNITS[m[2]]) : null, note: null };
  return { amount: null, unit: null, note: t };
}

export type ParseResult = { data: ImportData; errors: string[]; warnings: string[] };

/** sheets = 每個分頁的 2D 陣列 (第一列是表頭) */
export function parseWorkbook(sheets: Sheets, cfg: BrandConfig): ParseResult {
  const errors = new Errors();
  const warnings: string[] = [];
  const marketByName = new Map<string, string>();
  for (const m of cfg.markets) {
    if (!marketByName.has(m.name)) marketByName.set(m.name, m.code);
    marketByName.set(m.code, m.code);
  }
  const marketCode = (v: Cell, sheet: string, row: number, col: string) => {
    const t = text(v);
    if (t === null) return null;
    const m = /\(([A-Z0-9_-]+)\)\s*$/.exec(t);
    if (m) return m[1];
    const hit = marketByName.get(t) ?? marketByName.get(t.replace(/\s*\(區塊\)$/, ""));
    if (hit) return hit;
    errors.add(sheet, row, col, `找不到上市區域「${t}」，請從下拉選單選`);
    return null;
  };
  const sections: Record<string, string> = {};
  for (const s of cfg.sections) {
    sections[s.name] = s.slug;
    sections[s.slug] = s.slug;
  }

  // 原料對照
  const alias = new Map<string, string>();
  for (const { row, v } of readSheet(sheets, SHEETS.alias, ALIAS_COLS, errors)) {
    const f = text(v.from), t = text(v.to);
    if (!f || !t) errors.add(SHEETS.alias, row, null, "兩欄都要填");
    else alias.set(f, t);
  }
  const A = (n: string | null) => (n ? (alias.get(n) ?? n) : n);

  // 品項
  const drinks: ImportDrink[] = [];
  const byCode = new Map<string, ImportDrink>();
  const byName = new Map<string, ImportDrink | null>();
  for (const { row, v } of readSheet(sheets, SHEETS.drinks, DRINK_COLS, errors)) {
    const S = SHEETS.drinks;
    for (const [k, h, req] of DRINK_COLS) if (req && !text(v[k])) errors.add(S, row, h, "必填");
    const statusText = text(v.status);
    const y = number(v.okr_year, S, row, "OKR年度", errors);
    if (y !== null && (y < 2020 || y > 2100)) errors.add(S, row, "OKR年度", "要是 2020 ~ 2100 的年份");
    const d: ImportDrink = {
      row,
      code: text(v.code),
      name: text(v.name) ?? "",
      name_en: text(v.name_en),
      section: text(v.section) ? (pick(v.section, sections, S, row, "分區", errors) ?? "") : "",
      series: text(v.series) ?? "",
      okr_year: y === null ? null : Math.trunc(y),
      status: pick(v.status, STATUS, S, row, "狀態", errors, "developing")!,
      status_given: Boolean(statusText),
      flavor: text(v.flavor),
      mouthfeel: text(v.mouthfeel),
      visual: text(v.visual),
      prep_notes: text(v.prep_notes),
      pitch: text(v.pitch),
      pitch_en: text(v.pitch_en),
      recipes: [],
      launches: [],
    };
    if (d.code) {
      const prev = byCode.get(d.code);
      if (prev) errors.add(S, row, "研發編號", `和第 ${prev.row} 列重複`);
      byCode.set(d.code, d);
    }
    if (d.name) {
      if (byName.has(d.name)) {
        warnings.push(`「${S}」第 ${row} 列：品名「${d.name}」重複，其他分頁請用研發編號對應`);
        byName.set(d.name, null);
      } else byName.set(d.name, d);
    }
    drinks.push(d);
  }

  const findDrink = (sheet: string, row: number, v: Record<string, Cell>) => {
    const code = text(v.code), name = text(v.name);
    if (code) {
      const d = byCode.get(code);
      if (!d) errors.add(sheet, row, "研發編號", `「${code}」不在「${SHEETS.drinks}」分頁`);
      return d ?? null;
    }
    if (name) {
      const d = byName.get(name);
      if (!d) errors.add(sheet, row, "品名", `「${name}」不在「${SHEETS.drinks}」分頁 (或品名重複，請改用研發編號)`);
      return d ?? null;
    }
    errors.add(sheet, row, null, "研發編號、品名至少要填一個");
    return null;
  };

  // 劑量表
  const sweetKey = (h: string) => {
    const s = SLOT_RE.exec(h);
    if (s) return `slot|${s[2]}|${s[1].startsWith("加料") ? "加料份量" : s[1]}`;
    const m = SWEET_RE.exec(h);
    if (!m) return null;
    return `sweet|${m[1]}|${m[2].startsWith("加料") ? "加料糖量" : m[2]}`;
  };
  const defaultCup = cfg.cups.length === 1 ? cfg.cups[0] : null;
  const cupChoices = cfg.cups.map((c) => CUP_LABEL[c] ?? c).join(" / ");
  const seen = new Map<string, number>();
  const badLevels = new Set<string>();
  for (const { row, v } of readSheet(sheets, SHEETS.recipes, RECIPE_COLS, errors, sweetKey)) {
    const S = SHEETS.recipes;
    const d = findDrink(S, row, v);
    const cup = pick(v.cup, CUPS, S, row, "杯型", errors, defaultCup);
    if (cup === null && text(v.cup) === null) errors.add(S, row, "杯型", `必填 (${cupChoices})`);
    else if (cup && !cfg.cups.includes(cup)) errors.add(S, row, "杯型", `${cfg.name}只有 ${cupChoices}`);
    const temp = pick(v.temp, TEMPS, S, row, "冰熱", errors);
    if (temp === null && text(v.temp) === null) errors.add(S, row, "冰熱", "必填");
    const market = marketCode(v.market, S, row, "區域調整");
    const sweetness: Record<string, Sweet> = {};
    for (const [k, val] of Object.entries(v)) {
      if (!k.startsWith("sweet|")) continue;
      const [, lv, kind] = k.split("|");
      if (!cfg.levels.includes(lv)) {
        if (!badLevels.has(lv)) errors.add(S, 1, `${lv}${kind}`, `「${lv}」不是${cfg.name}的甜度 (${cfg.levels.join(" / ")})`);
        badLevels.add(lv);
        continue;
      }
      const s = (sweetness[lv] ??= { amount: null, topping_amount: null, sugar_key: null });
      if (kind === "按鍵") s.sugar_key = text(val);
      else if (kind === "加料糖量") s.topping_amount = number(val, S, row, `${lv}${kind}`, errors);
      else s.amount = number(val, S, row, `${lv}${kind}`, errors);
    }
    for (const [lv, s] of Object.entries(sweetness)) {
      if (s.amount === null && !s.sugar_key) {
        if (s.topping_amount !== null) errors.add(S, row, `${lv}加料糖量`, "有加料版糖量，但沒有填一般糖量");
        delete sweetness[lv];
      }
    }
    // 同一列的原料 (原料1、份量1…)
    const slots = new Map<number, Record<string, Cell>>();
    for (const [k, val] of Object.entries(v)) {
      if (!k.startsWith("slot|")) continue;
      const [, n, kind] = k.split("|");
      const o = slots.get(Number(n)) ?? {};
      o[kind] = val;
      slots.set(Number(n), o);
    }
    const rowItems: ImportItem[] = [];
    for (const n of [...slots.keys()].sort((a, b) => a - b)) {
      const o = slots.get(n)!;
      const ingName = A(text(o["原料"]));
      if (!ingName) {
        if (text(o["份量"]) || text(o["加料份量"])) errors.add(S, row, `原料${n}`, `有填份量${n}，但沒有填原料${n}`);
        continue;
      }
      const amt = amountWithUnit(o["份量"]);
      let unit = pick(o["單位"], UNITS, S, row, `單位${n}`, errors) ?? amt.unit;
      if (!unit) unit = "g";
      rowItems.push({
        name: ingName,
        amount: amt.amount,
        topping_amount: number(o["加料份量"], S, row, `加料份量${n}`, errors),
        unit,
        step: null,
        is_main: !NOT_MAIN.has(ingName),
        note: amt.note,
      });
    }
    const cupMl = number(v.cup_ml, S, row, "杯量(ml)", errors);
    const r: ImportRecipe = {
      row,
      cup: cup ?? "",
      temp: temp ?? "",
      market,
      header: {
        tea: A(text(v.tea)),
        tea_grams: number(v.tea_g, S, row, "茶葉(g)", errors),
        cup_volume_ml: cupMl === null ? null : Math.round(cupMl),
        brew_notes: text(v.brew),
        notes: text(v.notes),
        topping_note: text(v.topping_note),
        sugar: A(text(v.sugar)),
        sugar_unit: pick(v.sugar_unit, UNITS, S, row, "糖單位", errors),
        sweetness,
      },
      items: rowItems,
    };
    if (!d || !cup || !temp) continue;
    const key = `${d.row}|${cup}|${temp}|${market ?? ""}`;
    if (seen.has(key)) {
      errors.add(S, row, null, `同一個品項、杯型、冰熱、區域重複了 (第 ${seen.get(key)} 列)`);
      continue;
    }
    seen.set(key, row);
    d.recipes.push(r);
  }

  // 原料配方
  for (const { row, v } of readSheet(sheets, SHEETS.items, ITEM_COLS, errors)) {
    const S = SHEETS.items;
    const d = findDrink(S, row, v);
    const cup = pick(v.cup, CUPS, S, row, "杯型", errors);
    const temp = pick(v.temp, TEMPS, S, row, "冰熱", errors);
    const market = marketCode(v.market, S, row, "區域調整");
    const name = A(text(v.ing));
    if (!name) errors.add(S, row, "原料", "必填");
    const unit = pick(v.unit, UNITS, S, row, "單位", errors);
    if (unit === null && text(v.unit) === null) errors.add(S, row, "單位", "必填");
    const item: ImportItem = {
      name: name ?? "",
      amount: number(v.amount, S, row, "份量", errors),
      topping_amount: number(v.t_amount, S, row, "加料版份量", errors),
      unit: unit ?? "",
      step: text(v.step),
      is_main: yesno(v.main, S, row, "主要原料", errors, !NOT_MAIN.has(name ?? "")),
      note: text(v.note),
    };
    if (!d) continue;
    const targets = d.recipes.filter(
      (r) => (cup === null || r.cup === cup) && (temp === null || r.temp === temp) && r.market === market,
    );
    if (!targets.length) {
      const want = [cup && CUP_LABEL[cup], temp && TEMP_LABEL[temp], market].filter(Boolean).join(" ");
      errors.add(S, row, null, `「${SHEETS.recipes}」分頁沒有「${d.name}」${want}這一列，請先在劑量表加上`);
    }
    for (const r of targets) r.items.push(item);
  }

  // 區域版空白的欄位 / 沒列原料 → 沿用標準版；糖空白 = 果糖、單位 g
  for (const d of drinks) {
    for (const r of d.recipes) {
      const base = d.recipes.find((x) => x.market === null && x.cup === r.cup && x.temp === r.temp);
      if (r.market && base) {
        if (!r.items.length) r.items = [...base.items];
        const h = r.header as Record<string, unknown>;
        for (const [k, val] of Object.entries(base.header)) {
          const cur = h[k];
          if (cur === null || (typeof cur === "object" && cur !== null && !Object.keys(cur).length)) h[k] = val;
        }
      }
    }
    for (const r of d.recipes) {
      if (Object.keys(r.header.sweetness).length && !r.header.sugar) r.header.sugar = A("果糖");
      r.header.sugar_unit ??= "g";
      if (!r.items.length && !r.header.tea) warnings.push(`「${SHEETS.recipes}」第 ${r.row} 列「${d.name}」沒有任何原料`);
    }
    if (!d.recipes.length) warnings.push(`「${d.name}」沒有劑量表，只會建立品項基本資料`);
  }

  // 上市區域
  for (const { row, v } of readSheet(sheets, SHEETS.launches, LAUNCH_COLS, errors)) {
    const S = SHEETS.launches;
    const d = findDrink(S, row, v);
    const m = marketCode(v.market, S, row, "上市區域");
    if (m === null && text(v.market) === null) errors.add(S, row, "上市區域", "必填");
    const start = date(v.start, S, row, "上市日", errors);
    const end = date(v.end, S, row, "下架日", errors);
    if (start && end && end < start) errors.add(S, row, "下架日", "比上市日早");
    const l: ImportLaunch = {
      market: m ?? "",
      kind: pick(v.kind, KINDS, S, row, "類型", errors, "launch")!,
      launch_date: start,
      end_date: end,
      campaign: text(v.campaign),
      price: number(v.price, S, row, "售價", errors),
      currency: text(v.currency)?.toUpperCase() ?? null,
      stores_note: text(v.stores),
      note: text(v.note),
    };
    if (d && m) d.launches.push(l);
  }

  // 新原料
  const newIngs: ImportNewIngredient[] = [];
  for (const { row, v } of readSheet(sheets, SHEETS.newIng, NEW_ING_COLS, errors)) {
    const S = SHEETS.newIng;
    const n: ImportNewIngredient = {
      name: text(v.name) ?? "",
      category: text(v.category) ?? "",
      unit: pick(v.unit, UNITS, S, row, "預設單位", errors),
      is_prep: yesno(v.is_prep, S, row, "門店半成品", errors, false),
      shared: yesno(v.shared, S, row, "兩品牌共用", errors, false),
      code: text(v.ing_code),
      status: text(v.status) ?? "研發候選",
      storage: text(v.storage),
    };
    if (!n.name) errors.add(S, row, "原料名稱", "必填");
    if (!n.category) errors.add(S, row, "分類", "必填");
    else if (cfg.categories.length && !cfg.categories.includes(n.category)) errors.add(S, row, "分類", `「${n.category}」不在選項裡`);
    if (!ING_STATUS.includes(n.status)) errors.add(S, row, "原料狀態", `要是 ${ING_STATUS.join(" / ")}`);
    newIngs.push(n);
  }

  if (!errors.length && !drinks.length && !newIngs.length) errors.push("Excel 裡沒有任何品項或新原料");

  return { data: { brand: cfg.slug, drinks, new_ings: newIngs }, errors: [...errors], warnings };
}

/** 範本「清單」分頁 B1 記著品牌代碼 (sanqian / xiaopu) */
export function workbookBrand(sheets: Sheets): string | null {
  return text(sheets[SHEETS.lists]?.[0]?.[1]);
}
