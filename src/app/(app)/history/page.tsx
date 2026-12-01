import Link from "next/link";
import { Shell } from "@/components/shell";
import { BackLink } from "@/components/back-link";
import { requireEditorPage } from "@/lib/auth";
import { getBrands } from "@/lib/queries/catalog";
import { createClient } from "@/lib/supabase/server";
import { fieldLabel } from "@/lib/form-error";
import { CUP_SIZE, LAUNCH_KIND, LAUNCH_STATUS, ORIGIN_TYPE, PRODUCT_STATUS, SERVE_TEMP } from "@/lib/labels";

const TABLE_LABEL: Record<string, string> = {
  series: "系列",
  drinks: "品項",
  recipes: "劑量表",
  ingredients: "原料",
  launches: "上市紀錄",
  sales_stats: "銷量",
  assets: "素材",
  prep_recipes: "半成品劑量表",
};
const ACTION_LABEL: Record<string, string> = { INSERT: "新增", UPDATE: "修改", DELETE: "刪除" };
// 每次存檔都會變、看了沒意義的欄位
const NOISE = new Set(["updated_at", "updated_by", "created_at", "created_by", "id"]);

type Json = Record<string, unknown> | null;

/** 修改紀錄 (編輯者以上): 誰、什麼時候、改了哪些欄位。?drink= / ?series= 只看那一筆相關的 */
export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<{ brand?: string; drink?: string; series?: string; table?: string }>;
}) {
  const sp = await searchParams;
  await requireEditorPage();
  const brands = await getBrands();
  const brand = brands.find((b) => b.slug === sp.brand) ?? brands[0];
  const supabase = await createClient();
  const uuid = /^[0-9a-f-]{36}$/i;

  // 不走共用快取: 修改紀錄只有編輯者能看 (RLS)
  let q = supabase
    .from("change_log")
    .select("id, table_name, row_id, action, actor_id, old_data, new_data, changed_at")
    .order("changed_at", { ascending: false })
    .limit(150);
  let subject: { kind: string; name: string; href: string } | null = null;
  if (sp.drink && uuid.test(sp.drink)) {
    q = q.or(`row_id.eq.${sp.drink},new_data->>drink_id.eq.${sp.drink},old_data->>drink_id.eq.${sp.drink}`);
    const { data } = await supabase.from("drinks").select("name").eq("id", sp.drink).maybeSingle();
    subject = { kind: "品項", name: data?.name ?? "(已刪除)", href: `/drinks/${sp.drink}` };
  } else if (sp.series && uuid.test(sp.series)) {
    q = q.or(`row_id.eq.${sp.series},new_data->>series_id.eq.${sp.series},old_data->>series_id.eq.${sp.series}`);
    const { data } = await supabase.from("series").select("name").eq("id", sp.series).maybeSingle();
    subject = { kind: "系列", name: data?.name ?? "(已刪除)", href: `/edit/series/${sp.series}` };
  }
  if (sp.table && TABLE_LABEL[sp.table]) q = q.eq("table_name", sp.table);

  const [{ data: rows, error }, { data: people }] = await Promise.all([
    q,
    supabase.from("profiles").select("id, email, display_name"),
  ]);
  if (error) throw error;
  const who = (id: string | null) => {
    if (!id) return "系統 / SQL";
    const p = people?.find((x) => x.id === id);
    return p ? p.display_name || p.email.split("@")[0] : "(已移除的帳號)";
  };

  // 名稱: 自己有 name 就用；劑量表 / 上市紀錄用所屬品項名
  const drinkIds = new Set<string>();
  for (const r of rows) {
    const d = ((r.new_data ?? r.old_data) as Json)?.drink_id;
    if (typeof d === "string") drinkIds.add(d);
  }
  const { data: drinkNames } = drinkIds.size
    ? await supabase.from("drinks").select("id, name").in("id", [...drinkIds])
    : { data: [] as { id: string; name: string }[] };
  const nameOf = (r: (typeof rows)[number]) => {
    const d = (r.new_data ?? r.old_data) as Json;
    if (typeof d?.name === "string") return d.name;
    const drinkName = typeof d?.drink_id === "string" ? drinkNames?.find((x) => x.id === d.drink_id)?.name : undefined;
    return drinkName ?? "";
  };
  const linkOf = (r: (typeof rows)[number]) => {
    const d = (r.new_data ?? r.old_data) as Json;
    if (r.action === "DELETE" && (r.table_name === "drinks" || r.table_name === "series")) return null;
    if (r.table_name === "drinks") return `/drinks/${r.row_id}`;
    if (r.table_name === "series") return `/edit/series/${r.row_id}`;
    if (r.table_name === "ingredients") return `/ingredients?brand=${brand.slug}&id=${r.row_id}`;
    if (typeof d?.drink_id === "string") return `/drinks/${d.drink_id}`;
    return null;
  };
  const changed = (r: (typeof rows)[number]) => {
    if (r.action !== "UPDATE") return [];
    const o = (r.old_data ?? {}) as Record<string, unknown>;
    const n = (r.new_data ?? {}) as Record<string, unknown>;
    return Object.keys(n).filter((k) => !NOISE.has(k) && JSON.stringify(o[k]) !== JSON.stringify(n[k]));
  };
  // 代碼翻成中文 (狀態、類型…)
  const enumFor = (table: string, key: string): Record<string, string> | undefined => {
    if (key === "status") return table === "launches" ? LAUNCH_STATUS : table === "series" || table === "drinks" ? PRODUCT_STATUS : undefined;
    return ({ kind: LAUNCH_KIND, temp: SERVE_TEMP, cup_size: CUP_SIZE, origin_type: ORIGIN_TYPE } as Record<string, Record<string, string>>)[key];
  };
  const show = (v: unknown, table = "", key = "") => {
    if (v === null || v === undefined || v === "") return "（空）";
    if (typeof v === "boolean") return v ? "是" : "否";
    const e = enumFor(table, key);
    if (e && typeof v === "string" && e[v]) return e[v];
    const s = typeof v === "string" ? v : JSON.stringify(v);
    return s.length > 40 ? `${s.slice(0, 40)}…` : s;
  };
  const href = (p: Record<string, string | undefined>) => {
    const merged: Record<string, string> = {};
    for (const [k, v] of Object.entries({ brand: brand.slug, drink: sp.drink, series: sp.series, table: sp.table, ...p })) if (v) merged[k] = v;
    return `/history?${new URLSearchParams(merged)}`;
  };

  return (
    <Shell brandSlug={brand.slug} tab="history">
      <BackLink href={subject?.href ?? `/${brand.slug}`} label={subject ? subject.name : brand.name} />
      <div className="page-head">
        <div>
          <div className="page-title">修改紀錄{subject ? ` · ${subject.kind}「${subject.name}」` : ""}</div>
          <div className="page-sub">最近 150 筆 · 誰在什麼時候改了哪些欄位{subject && <> · <Link href={href({ drink: undefined, series: undefined })}>看全部</Link></>}</div>
        </div>
      </div>
      <div className="filter-row" style={{ marginBottom: 16 }}>
        <Link href={href({ table: undefined })} className={`filter-pill ${!sp.table ? "on" : ""}`}>全部</Link>
        {Object.entries(TABLE_LABEL).map(([k, v]) => (
          <Link key={k} href={href({ table: k })} className={`filter-pill ${sp.table === k ? "on" : ""}`}>{v}</Link>
        ))}
      </div>

      {rows.length === 0 ? (
        <div className="empty-state">還沒有修改紀錄</div>
      ) : (
        <div className="form-section">
          <div className="table-wrap">
            <table className="data">
              <thead>
                <tr><th>時間</th><th>誰</th><th>動作</th><th>對象</th><th>改了什麼</th></tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const fields = changed(r);
                  const link = linkOf(r);
                  const name = nameOf(r);
                  const o = (r.old_data ?? {}) as Record<string, unknown>;
                  const n = (r.new_data ?? {}) as Record<string, unknown>;
                  return (
                    <tr key={r.id}>
                      <td style={{ whiteSpace: "nowrap" }}>{new Date(r.changed_at).toLocaleString("zh-TW", { timeZone: "Asia/Taipei", hour12: false })}</td>
                      <td>{who(r.actor_id)}</td>
                      <td>{ACTION_LABEL[r.action] ?? r.action}</td>
                      <td>
                        <span className="muted">{TABLE_LABEL[r.table_name] ?? r.table_name}</span>{" "}
                        {link ? <Link href={link}>{name || "(未命名)"}</Link> : name}
                      </td>
                      <td style={{ fontSize: "0.9231rem" }}>
                        {r.action === "UPDATE"
                          ? fields.length
                            ? fields.slice(0, 6).map((k) => (
                                <div key={k}>
                                  <b>{fieldLabel(k)}</b>：<span className="muted">{show(o[k], r.table_name, k)}</span> → {show(n[k], r.table_name, k)}
                                </div>
                              ))
                            : <span className="muted">（只有存檔時間變動）</span>
                          : null}
                        {fields.length > 6 && <div className="muted">…還有 {fields.length - 6} 個欄位</div>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Shell>
  );
}
