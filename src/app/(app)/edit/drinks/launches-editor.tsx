"use client";

import { actionErrorText } from "@/lib/form-error";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteLaunch, saveLaunch } from "@/lib/actions/launches";
import { CURRENCIES, LAUNCH_KIND, LAUNCH_STATUS } from "@/lib/labels";
import { ConfirmButton } from "@/components/confirm-button";
import { useToast } from "@/components/toast";
import type { Database } from "@/lib/database.types";
import { flattenMarkets, marketOptionLabel, withAncestors, type Market } from "@/lib/markets";

type Launch = Database["public"]["Tables"]["launches"]["Row"];
type Row = {
  key: string;
  id?: string;
  market_id: string;
  kind: Launch["kind"];
  launch_date: string;
  end_date: string;
  status: Launch["status"];
  campaign: string;
  price: string;
  currency: string;
  cost: string;
  dirty?: boolean;
};

const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));

/** 上市紀錄: 每一行 = 這個品項在一個上市區域的一次上市或出口 */
export function LaunchesEditor({
  drinkId,
  launches,
  markets,
  seriesMarketIds = [],
}: {
  drinkId: string;
  launches: Launch[];
  markets: Market[];
  /** 系列勾的上市區域: 下拉選單優先列出、新增時預設帶入 */
  seriesMarketIds?: string[];
}) {
  const options = flattenMarkets(markets);
  const seriesSet = new Set(seriesMarketIds);
  const seriesOptions = options.filter((m) => seriesSet.has(m.id));
  // 區域本身或它的上層有被系列勾 (系列勾「整個亞太」，品項上市在新加坡也算)
  const coveredBySeries = (marketId: string) => [...withAncestors(markets, [marketId])].some((id) => seriesSet.has(id));
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<Row[]>(
    launches.map((l) => ({
      key: l.id,
      id: l.id,
      market_id: l.market_id,
      kind: l.kind,
      launch_date: s(l.launch_date),
      end_date: s(l.end_date),
      status: l.status,
      campaign: s(l.campaign),
      price: s(l.price),
      currency: l.currency ?? "TWD",
      cost: s(l.cost),
    })),
  );

  const patch = (key: string, p: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p, dirty: true } : r)));

  function addRow() {
    // 預設: 系列勾的區域裡還沒填過的第一個 → 系列勾的第一個 → 第一個啟用中的區域
    const used = new Set(rows.map((r) => r.market_id));
    const pick =
      seriesOptions.find((m) => !used.has(m.id))?.id ??
      seriesOptions[0]?.id ??
      options.find((m) => m.is_active !== false)?.id ??
      "";
    const cur = rows.find((r) => r.market_id === pick)?.currency ?? rows[rows.length - 1]?.currency ?? "TWD";
    setRows((rs) => [
      ...rs,
      { key: `new-${Date.now()}`, market_id: pick, kind: "launch", launch_date: "", end_date: "", status: "planning", campaign: "", price: "", currency: cur, cost: "", dirty: true },
    ]);
  }

  function saveRow(r: Row) {
    setError(null);
    start(async () => {
      const res = await saveLaunch({
        id: r.id,
        drink_id: drinkId,
        market_id: r.market_id,
        kind: r.kind,
        launch_date: r.launch_date,
        end_date: r.end_date,
        status: r.status,
        campaign: r.campaign,
        price: r.price,
        currency: r.currency.trim().toUpperCase() || "TWD",
        cost: r.cost,
      });
      if (!res.ok) return setError(actionErrorText(res));
      setRows((rs) => rs.map((x) => (x.key === r.key ? { ...x, id: res.data.id, dirty: false } : x)));
      toast.show("✓ 上市紀錄已儲存");
      router.refresh();
    });
  }

  function removeRow(r: Row) {
    if (!r.id) return setRows((rs) => rs.filter((x) => x.key !== r.key));
    start(async () => {
      const res = await deleteLaunch({ id: r.id! });
      if (!res.ok) return setError(res.error);
      setRows((rs) => rs.filter((x) => x.key !== r.key));
      router.refresh();
    });
  }

  return (
    <div className="form-section" id="launches">
      <div className="form-section-title">
        上市紀錄（每個上市區域一行）
        <button className="btn sm" onClick={addRow}>＋ 新增上市紀錄</button>
      </div>
      {rows.length === 0 ? (
        <p className="form-hint">還沒有上市紀錄。按「＋ 新增上市紀錄」選上市區域和日期（會先帶入系列勾的區域）；上市後的銷量在「上市排程」頁填。</p>
      ) : (
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>上市區域</th>
                <th>類型</th>
                <th>上市日</th>
                <th>結束日（空白 = 常態）</th>
                <th>狀態</th>
                <th>檔期 / 活動</th>
                <th>幣別</th>
                <th>定價</th>
                <th>成本</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key}>
                  <td>
                    <select className="form-select" value={r.market_id} onChange={(e) => patch(r.key, { market_id: e.target.value })}>
                      {seriesOptions.length > 0 && (
                        <optgroup label="系列勾的上市區域">
                          {seriesOptions.map((m) => <option key={`s-${m.id}`} value={m.id}>{m.name}</option>)}
                        </optgroup>
                      )}
                      <optgroup label={seriesOptions.length ? "全部區域" : "上市區域"}>
                        {options
                          .filter((m) => (m.is_active !== false && !seriesSet.has(m.id)) || (m.id === r.market_id && !seriesSet.has(m.id)))
                          .map((m) => <option key={m.id} value={m.id}>{marketOptionLabel(m)}</option>)}
                      </optgroup>
                    </select>
                  </td>
                  <td>
                    <select className="form-select" value={r.kind} onChange={(e) => patch(r.key, { kind: e.target.value as Row["kind"] })}>
                      {Object.entries(LAUNCH_KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </td>
                  <td><input className="form-input" type="date" value={r.launch_date} onChange={(e) => patch(r.key, { launch_date: e.target.value })} /></td>
                  <td><input className="form-input" type="date" value={r.end_date} onChange={(e) => patch(r.key, { end_date: e.target.value })} /></td>
                  <td>
                    <select className="form-select" value={r.status} onChange={(e) => patch(r.key, { status: e.target.value as Row["status"] })}>
                      {Object.entries(LAUNCH_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                    </select>
                  </td>
                  <td><input className="form-input" value={r.campaign} onChange={(e) => patch(r.key, { campaign: e.target.value })} placeholder="例如：PHASE 聯名" /></td>
                  <td>
                    <input className="form-input" style={{ width: 70 }} list="currency-list" value={r.currency} onChange={(e) => patch(r.key, { currency: e.target.value.toUpperCase() })} aria-label="幣別" maxLength={3} />
                  </td>
                  <td><input className="form-input" style={{ width: 80 }} inputMode="decimal" value={r.price} onChange={(e) => patch(r.key, { price: e.target.value })} /></td>
                  <td><input className="form-input" style={{ width: 80 }} inputMode="decimal" value={r.cost} onChange={(e) => patch(r.key, { cost: e.target.value })} /></td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button className={`btn sm ${r.dirty ? "primary" : ""}`} disabled={pending || !r.dirty} onClick={() => saveRow(r)}>
                      {r.id ? (r.dirty ? "儲存" : "已存") : "建立"}
                    </button>{" "}
                    <ConfirmButton onConfirm={() => removeRow(r)} disabled={pending} confirmText="確定刪除？">×</ConfirmButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <datalist id="currency-list">{CURRENCIES.map((c) => <option key={c} value={c} />)}</datalist>
      {rows.some((r) => r.market_id && seriesSet.size > 0 && !coveredBySeries(r.market_id)) && (
        <p className="form-hint" style={{ marginTop: 8 }}>有上市紀錄的區域不在系列勾的上市區域裡；產品列表會一起列出，若是長期上市，記得回系列把區域勾上。</p>
      )}
      {error && <p className="form-error" style={{ marginTop: 8 }}>{error}</p>}
      {toast.node}
    </div>
  );
}
