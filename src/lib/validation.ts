import { z } from "zod";
import { Constants } from "@/lib/database.types";
import { INGREDIENT_STATUS, SALES_CHANNEL, SERVING_MODE, STORE_TYPE } from "@/lib/labels";

const E = Constants.public.Enums;

/** 表單空字串 → null */
const optText = z
  .string()
  .trim()
  .max(5000)
  .nullish()
  .transform((v) => (v ? v : null));

const optNum = z
  .union([z.number(), z.string()])
  .nullish()
  .transform((v, ctx) => {
    if (v === null || v === undefined || v === "") return null;
    const n = typeof v === "number" ? v : Number(v);
    if (!Number.isFinite(n)) {
      ctx.addIssue({ code: "custom", message: "需為數字" });
      return z.NEVER;
    }
    return n;
  });

const optDate = z
  .string()
  .nullish()
  .transform((v) => (v ? v : null))
  .refine((v) => v === null || /^\d{4}-\d{2}-\d{2}$/.test(v), "日期格式 YYYY-MM-DD");

const id = z.uuid();
/** 選填的關聯 id: 表單下拉選「—」送來的空字串也當成沒選 */
const optId = z
  .union([z.uuid(), z.literal("")])
  .nullish()
  .transform((v) => v || null);
const name = z.string().trim().min(1, "必填").max(200);

// ---------------------------------------------------------------- 系列
/** 多筆列: 文字欄位一律 trim，整列都空白的就不存 */
const cell = z.string().trim().max(1000).default("");
const qaRow = z.object({ q: cell, a: cell });
const deliveryRow = z.object({ platform: cell, name: cell, price: cell, description: cell });
const couponRow = z.object({
  name: cell,
  offer: cell,
  starts_on: z.string().trim().default("").refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "日期格式 YYYY-MM-DD"),
  ends_on: z.string().trim().default("").refine((v) => v === "" || /^\d{4}-\d{2}-\d{2}$/.test(v), "日期格式 YYYY-MM-DD"),
});
function dropEmpty<T extends Record<string, string>>(rows: T[]): T[] {
  return rows.filter((r) => Object.values(r).some((v) => v !== ""));
}

export const seriesSchema = z.object({
  id: id.optional(),
  section_id: id,
  name,
  name_en: optText,
  theme_tag: optText,
  okr_year: optNum,
  origin_type: z.enum(E.origin_type).nullish().transform((v) => v ?? null),
  origin_note: optText,
  common_notes: optText,
  status: z.enum(E.product_status).default("draft"),
  owner_id: optId,
  cover_path: optText,
  sort_order: z.number().int().default(0),
  // 銷售話術
  sales_pitch: optText,
  sales_qa: z.array(qaRow).max(50).default([]).transform(dropEmpty),
  // 門市資訊
  store_types: z.array(z.enum(Object.keys(STORE_TYPE) as [keyof typeof STORE_TYPE])).default([]),
  sales_channels: z.array(z.enum(Object.keys(SALES_CHANNEL) as [keyof typeof SALES_CHANNEL])).default([]),
  delivery_listings: z.array(deliveryRow).max(50).default([]).transform(dropEmpty),
  store_events: optText,
  coupons: z.array(couponRow).max(50).default([]).transform(dropEmpty),
  serving_mode: z.enum(Object.keys(SERVING_MODE) as [keyof typeof SERVING_MODE]).nullish().transform((v) => v ?? null),
  serving_options: optText,
  // 上市區域 (series_markets)；undefined = 不動
  market_ids: z.array(id).max(200).optional(),
  // 上市區域 + 各區域檔期；有給就用這個 (取代 market_ids)
  market_windows: z
    .array(
      z
        .object({ market_id: id, start_date: optDate, end_date: optDate, note: optText })
        .refine((v) => !v.start_date || !v.end_date || v.end_date >= v.start_date, {
          message: "結束日不能早於開始日",
          path: ["end_date"],
        }),
    )
    .max(200)
    .optional(),
});
export type SeriesInput = z.input<typeof seriesSchema>;

// ---------------------------------------------------------------- 品項
export const drinkSchema = z.object({
  id: id.optional(),
  series_id: id,
  code: optText,
  name,
  name_en: optText,
  flavor: optText,
  mouthfeel: optText,
  visual: optText,
  prep_notes: optText,
  pitch: optText,
  pitch_en: optText,
  status: z.enum(E.product_status).default("draft"),
  image_path: optText,
  sort_order: z.number().int().default(0),
});
export type DrinkInput = z.input<typeof drinkSchema>;

// ---------------------------------------------------------------- 劑量表
export const recipeItemSchema = z.object({
  ingredient_id: id,
  amount: optNum,
  /** 加料版份量；空 = 跟不加料一樣 */
  topping_amount: optNum,
  unit: z.string().min(1, "請選單位"),
  step: optText,
  is_main: z.boolean().default(false),
  note: optText,
});

export const recipeSchema = z.object({
  drink_id: id,
  cup_size: z.enum(E.cup_size),
  temp: z.enum(E.serve_temp).default("any"),
  /** 空 = 標準劑量表；有值 = 該區域的特殊劑量調整 */
  market_id: optId,
  /** true = 保留舊版，另存為新版本 */
  new_version: z.boolean().default(false),
  header: z
    .object({
      effective_date: optDate,
      cup_volume_ml: optNum,
      tea_ingredient_id: optId,
      tea_grams: optNum,
      water_ml: optNum,
      water_temp_c: optNum,
      steep_seconds: optNum,
      brew_notes: optText,
      notes: optText,
      /** 加料說明；空 = 沒有加料版 */
      topping_note: optText,
      sugar_ingredient_id: optId,
      sugar_unit: z.string().min(1).default("g"),
      /** 每個甜度：糖量 (克數 / 容量) 或果糖機按鍵 (例如 0.7+0.2)，至少填一個；加料版糖量可空白 */
      sweetness: z
        .array(
          z
            .object({
              level_id: id,
              amount: optNum,
              topping_amount: optNum,
              sugar_key: optText,
            })
            .refine((s) => s.amount !== null || s.sugar_key !== null, { message: "糖量或果糖機按鍵至少填一個" })
            .refine((s) => (s.amount ?? 0) >= 0 && (s.topping_amount ?? 0) >= 0, { message: "糖量不能是負數" }),
        )
        .max(20)
        .default([]),
    })
    .default({
      effective_date: null,
      cup_volume_ml: null,
      tea_ingredient_id: null,
      tea_grams: null,
      water_ml: null,
      water_temp_c: null,
      steep_seconds: null,
      brew_notes: null,
      notes: null,
      topping_note: null,
      sugar_ingredient_id: null,
      sugar_unit: "g",
      sweetness: [],
    }),
  items: z.array(recipeItemSchema).max(60),
});
export type RecipeInput = z.input<typeof recipeSchema>;

// ---------------------------------------------------------------- 原料庫
export const ingredientSchema = z.object({
  id: id.optional(),
  category_id: optId,
  brand_id: optId,   // 空 = 兩品牌共用
  code: optText,                                          // 編號分類，例如 B-O-T-0002（A = 喫茶小舖、B = 吃茶三千）
  status: z.enum(INGREDIENT_STATUS).default("正式物料"),
  name,
  name_en: optText,
  main_source: optText,
  flavor_source: optText,
  sugar_g_per_100g: optNum,
  kcal_per_100g: optNum,
  default_unit: optText,
  default_amount: optNum,
  supplier: optText,
  origin: optText,
  process: optText,
  flavor: optText,
  mouthfeel: optText,
  visual: optText,
  storage_note: optText,
  image_path: optText,
  is_active: z.boolean().default(true),
  is_prep: z.boolean().default(false),          // 門店半成品 (有自己的製作劑量表)
});
export type IngredientInput = z.input<typeof ingredientSchema>;

/** 門店半成品的製作劑量表 */
export const prepRecipeSchema = z.object({
  ingredient_id: id,
  new_version: z.boolean().default(false),
  header: z.object({
    yield_amount: optNum,
    yield_unit: optText,
    shelf_life: optText,
    method: optText,
    notes: optText,
  }),
  items: z
    .array(
      z.object({
        ingredient_id: id,
        amount: optNum,
        unit: z.string().min(1, "請選單位"),
        note: optText,
      }),
    )
    .max(60),
});
export type PrepRecipeInput = z.input<typeof prepRecipeSchema>;

// ---------------------------------------------------------------- 上市排程
export const launchSchema = z
  .object({
    id: id.optional(),
    drink_id: id,
    market_id: id,
    kind: z.enum(E.launch_kind).default("launch"),
    launch_date: optDate,
    end_date: optDate,
    status: z.enum(E.launch_status).default("planning"),
    campaign: optText,
    stores_note: optText,
    price: optNum,
    currency: z.string().trim().length(3).default("TWD"),
    cost: optNum,
    note: optText,
  })
  .refine((v) => !v.launch_date || !v.end_date || v.end_date >= v.launch_date, {
    message: "下架日不能早於上市日",
    path: ["end_date"],
  });
export type LaunchInput = z.input<typeof launchSchema>;

// ---------------------------------------------------------------- 銷量 (30 / 60 天)
const salesPeriod = z.object({
  cups: optNum.refine((v) => v === null || (Number.isInteger(v) && v >= 0), "杯數需為非負整數"),
  share_pct: optNum.refine((v) => v === null || (v >= 0 && v <= 100), "佔比需在 0–100"),
  share_basis: optText,
  source: optText,
  note: optText,
});

export const salesSchema = z.object({
  launch_id: id,
  d30: salesPeriod.optional(),
  d60: salesPeriod.optional(),
});
export type SalesInput = z.input<typeof salesSchema>;

// ---------------------------------------------------------------- 素材
export const assetSchema = z
  .object({
    series_id: optId,
    drink_id: optId,
    kind: z.enum(E.asset_kind),
    title: optText,
    storage_path: optText,
    external_url: z
      .url({ protocol: /^https?$/ })
      .nullish()
      .or(z.literal(""))
      .transform((v) => (v ? v : null)),
    marketing_ok: z.boolean().default(false),
  })
  .refine((v) => Boolean(v.series_id) !== Boolean(v.drink_id), {
    message: "素材需掛在一個系列或一個品項上",
  })
  .refine((v) => v.storage_path || v.external_url, { message: "請上傳檔案或貼上連結" });
export type AssetInput = z.input<typeof assetSchema>;

// ---------------------------------------------------------------- 帳號角色
export const setRoleSchema = z.object({
  user_id: id,
  role: z.enum(E.app_role),
});

export const deleteSchema = z.object({ id });

/** 刪掉某個區域的劑量調整 (所有版本)，標準版不能用這個刪 */
export const regionalRecipeSchema = z.object({
  drink_id: id,
  cup_size: z.enum(E.cup_size),
  temp: z.enum(E.serve_temp),
  market_id: id,
});

/** 刪除一個杯型 × 溫度的標準劑量表 (連同所有舊版本與該溫度的區域調整) */
export const tempRecipeSchema = z.object({
  drink_id: id,
  cup_size: z.enum(E.cup_size),
  temp: z.enum(E.serve_temp),
});

// ---------------------------------------------------------------- 上市區域 (admin)
export const marketSchema = z.object({
  id: id.optional(),
  brand_id: id,
  level: z.enum(["block", "region", "sub"]),
  parent_id: optId,
  name,
  name_en: optText,
  /** 代碼只用在網址篩選；空白 = 自動產生 */
  code: z
    .string()
    .trim()
    .toUpperCase()
    .max(40)
    .nullish()
    .transform((v) => v || null)
    .refine((v) => v === null || /^[A-Z0-9_-]+$/.test(v), "代碼只能用英文大寫、數字、- 或 _"),
  sort_order: z.coerce.number().int().default(0),
  is_active: z.boolean().default(true),
  note: optText,
});
export type MarketInput = z.input<typeof marketSchema>;
