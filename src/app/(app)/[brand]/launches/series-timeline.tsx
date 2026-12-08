import Link from "next/link";
import { marketTree, type Market } from "@/lib/markets";
import type { SeriesWindow } from "@/lib/queries/launches";

/**
 * 各區域系列上市時程 (甘特圖): 每個區塊一列，系列的檔期 = 一條色塊。
 * 資料來自 series_markets 的 開始日 / 結束日 / 備註 (系列編輯頁「上市區域」可以改)。
 * 同一區塊時間重疊的系列自動往下排一行。
 */

const PALETTE = ["tl-c0", "tl-c1", "tl-c2", "tl-c3", "tl-c4", "tl-c5", "tl-c6", "tl-c7"];

function colorFor(w: SeriesWindow) {
  const label = `${w.series.name} ${w.note ?? ""}`;
  if (label.includes("聯名")) return "tl-collab";
  const key = w.series.theme_tag || w.series.name;
  let h = 0;
  for (const ch of key) h = (h * 31 + ch.codePointAt(0)!) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** 系列瀏覽: 品牌首頁該分區、自動展開這個系列 */
export function seriesHref(brandSlug: string, r: { series: { id: string; sections: { slug: string } } }) {
  return `/${brandSlug}?${new URLSearchParams({ section: r.series.sections.slug, open: r.series.id })}#s-${r.series.id}`;
}

const daysIn = (y: number, m: number) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();

/** 日期 → 這一年的第幾個月 (含小數)，例如 1/20 → 0.61 */
function pos(date: string, year: number) {
  const [y, m, d] = date.split("-").map(Number);
  if (y < year) return 0;
  if (y > year) return 12;
  return m - 1 + (d - 1) / daysIn(y, m - 1);
}

const isMonthStart = (d: string) => d.endsWith("-01");
const isMonthEnd = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  return day === daysIn(y, m - 1);
};
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

/** 「1–3月」「9月」「2026/12–2027/4月」「1/20 起」「至 2027/2/28」 */
export function windowLabel(start: string | null, end: string | null) {
  if (start && !end) return `${isMonthStart(start) ? `${start.slice(0, 4)}/${Number(start.slice(5, 7))}月` : `${start.slice(0, 4)}/${md(start)}`} 起`;
  if (!start && end) return `至 ${end.slice(0, 4)}/${md(end)}`;
  if (!start || !end) return "";
  const ys = start.slice(0, 4);
  const ye = end.slice(0, 4);
  if (isMonthStart(start) && isMonthEnd(end)) {
    const ms = Number(start.slice(5, 7));
    const me = Number(end.slice(5, 7));
    if (ys !== ye) return `${ys}/${ms}–${ye}/${me}月`;
    return ms === me ? `${ms}月` : `${ms}–${me}月`;
  }
  return ys !== ye ? `${ys}/${md(start)}–${ye}/${md(end)}` : `${md(start)}–${md(end)}`;
}

/** 檔期是否碰到這一年 */
function inYear(w: { start_date: string | null; end_date: string | null }, year: number) {
  const s = w.start_date ?? w.end_date!;
  const e = w.end_date ?? w.start_date!;
  return s <= `${year}-12-31` && e >= `${year}-01-01`;
}

/** 有檔期的年份 */
export function windowYears(rows: SeriesWindow[]) {
  const ys = new Set<number>();
  for (const r of rows) {
    const s = Number((r.start_date ?? r.end_date!).slice(0, 4));
    const e = Number((r.end_date ?? r.start_date!).slice(0, 4));
    for (let y = s; y <= e && y - s < 10; y++) ys.add(y);
  }
  return [...ys].sort();
}

/** 預設顯示哪一年: 今年以後檔期最多的那年 (同數取早的)；都沒有就今年 */
export function defaultYear(rows: SeriesWindow[], today: string) {
  const thisYear = Number(today.slice(0, 4));
  let best = thisYear;
  let bestCount = 0;
  for (const y of windowYears(rows)) {
    if (y < thisYear) continue;
    const c = rows.filter((r) => inYear(r, y)).length;
    if (c > bestCount) (best = y), (bestCount = c);
  }
  return best;
}

export function SeriesTimeline({
  rows,
  markets,
  year,
  today,
  onlyBlockId,
  editor,
  yearHref,
  brandSlug,
}: {
  rows: SeriesWindow[];
  markets: Market[];
  year: number;
  today: string;
  /** 有篩選區域時只畫那個區塊 */
  onlyBlockId?: string;
  editor: boolean;
  yearHref: (y: number) => string;
  brandSlug: string;
}) {
  const byId = new Map(markets.map((m) => [m.id, m]));
  const topOf = (id: string) => {
    let cur = byId.get(id);
    let guard = 0;
    while (cur?.parent_id && byId.has(cur.parent_id) && guard++ < 10) cur = byId.get(cur.parent_id);
    return cur;
  };

  const years = windowYears(rows);
  const visible = rows.filter((r) => byId.has(r.market_id) && inYear(r, year));

  // 依區塊分組，順序照區域管理的排序
  const blocks = marketTree(markets)
    .filter((b) => !onlyBlockId || b.id === onlyBlockId)
    .map((b) => {
      const items = visible
        .filter((r) => topOf(r.market_id)?.id === b.id)
        .map((r) => {
          const s = r.start_date ? pos(r.start_date, year) : 0;
          // 只有開始日 (例如聯名 1/20 起): 畫一個月寬，右邊淡出表示之後未定
          const e = r.end_date
            ? Math.min(12, pos(r.end_date, year) + 1 / daysIn(year, Math.min(11, Math.floor(pos(r.end_date, year)))))
            : Math.min(12, Math.max(Math.floor(s) + 1, s + 1));
          // 太短的 (幾天) 至少畫 0.8 個月寬，字才放得下
          const minW = 0.8;
          const left = Math.min(s, 12 - minW);
          return { r, s: left, e: Math.max(e, left + minW), openStart: !r.start_date, openEnd: !r.end_date };
        })
        .sort((a, b) => a.s - b.s || b.e - a.e);
      // 重疊的往下排 (lane packing)
      const lanes: (typeof items)[] = [];
      for (const it of items) {
        const lane = lanes.find((l) => l[l.length - 1].e <= it.s + 0.001);
        if (lane) lane.push(it);
        else lanes.push([it]);
      }
      // 區塊底下只有一個上市區域有檔期 (例如北美只有美國) 就顯示那個區域的名字
      const regionIds = new Set(items.map((i) => i.r.market_id));
      const only = regionIds.size === 1 ? byId.get([...regionIds][0]) : undefined;
      return { block: b, label: only && only.level !== "block" ? only.name : b.name, lanes, mixed: regionIds.size > 1 };
    })
    .filter((b) => b.lanes.length > 0);

  const todayPos = today.startsWith(String(year)) ? pos(today, year) : null;

  return (
    <details className="bar-chart-wrap timeline-card" open>
      <summary className="bar-chart-title">
        <span>{year} 各區域系列上市時程 · Launch timeline</span>
      </summary>
      <div className="tl-toolbar">
        {years.length > 1 && (
          <div className="filter-row">
            {years.map((y) => (
              <Link key={y} href={yearHref(y)} className={`filter-pill ${y === year ? "on" : ""}`}>{y}</Link>
            ))}
          </div>
        )}
        <span className="form-hint">
          色塊 = 系列在該區域的上市期間；同色 = 同系列。點色塊看系列品項{editor ? "，右上角「編輯」改日期" : ""}
        </span>
      </div>

      {blocks.length === 0 ? (
        <div className="muted" style={{ padding: "8px 0" }}>
          {year} 年還沒有系列檔期。{editor ? "到系列編輯頁的「上市區域」填各區域的開始、結束日。" : ""}
        </div>
      ) : (
        <div className="tl-scroll">
          <div className="tl">
            <div className="tl-head">
              <div className="tl-corner">區域 \ 月</div>
              <div className="tl-months">
                {Array.from({ length: 12 }, (_, i) => (
                  <div key={i} className="tl-month">{i + 1}月</div>
                ))}
              </div>
            </div>
            {blocks.map(({ block, label, lanes, mixed }) => (
              <div key={block.id} className="tl-block">
                <div className="tl-block-name">{label}</div>
                <div className="tl-lanes">
                  <div className="tl-grid" aria-hidden>
                    {Array.from({ length: 12 }, (_, i) => <span key={i} />)}
                  </div>
                  {todayPos !== null && <div className="tl-today" style={{ left: `${(todayPos / 12) * 100}%` }} title={`今天 ${today}`} />}
                  {lanes.map((lane, li) => (
                    <div key={li} className="tl-lane">
                      {lane.map(({ r, s, e, openStart, openEnd }) => {
                        const region = mixed ? byId.get(r.market_id) : undefined;
                        const range = windowLabel(r.start_date, r.end_date);
                        const title = [
                          `${r.series.sections.name} / ${r.series.name}`,
                          region ? region.name : null,
                          range,
                          r.note,
                        ].filter(Boolean).join(" · ");
                        const body = (
                          <>
                            <span className="tl-bar-name">
                              {r.series.name}
                              {region && <span className="tl-bar-region"> · {region.name}</span>}
                              <span className="tl-bar-range">{range}</span>
                            </span>
                            {r.note && <span className="tl-bar-note">{r.note}</span>}
                          </>
                        );
                        const cls = `tl-bar ${colorFor(r)} ${openStart ? "open-start" : ""} ${openEnd ? "open-end" : ""}`;
                        const style = { left: `${(s / 12) * 100}%`, width: `${((e - s) / 12) * 100}%` };
                        // 點色塊 = 瀏覽系列 (所有人都能看)；有權限的另外有右上角「編輯」
                        return (
                          <div key={`${r.series.id}-${r.market_id}`} className={cls} style={style} title={title}>
                            <Link href={seriesHref(brandSlug, r)} className="tl-bar-hit" aria-label={`瀏覽 ${r.series.name}`} />
                            {body}
                            {editor && (
                              <Link href={`/edit/series/${r.series.id}#markets`} className="tl-bar-edit" title="編輯系列（改上市日期）">
                                編輯
                              </Link>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </details>
  );
}
