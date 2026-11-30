import { SALES_CHANNEL, SERVING_MODE, STORE_TYPE } from "@/lib/labels";
import { initSalesStore } from "@/lib/store-kit";
import type { Json } from "@/lib/database.types";

/** 瀏覽頁: 系列的銷售話術 + 門市資訊 (沒填就不顯示) */
export function SeriesSalesStore({
  series,
}: {
  series: {
    sales_pitch: string | null;
    sales_qa: Json;
    store_types: string[];
    sales_channels: string[];
    delivery_listings: Json;
    store_events: string | null;
    coupons: Json;
    serving_mode: string | null;
    serving_options: string | null;
  };
}) {
  const v = initSalesStore(series);
  const hasSales = v.sales_pitch || v.sales_qa.length > 0;
  const hasStore =
    v.store_types.length ||
    v.sales_channels.length ||
    v.delivery_listings.length ||
    v.store_events ||
    v.coupons.length ||
    v.serving_mode;

  return (
    <>
      {hasSales && (
        <div className="form-section">
          <div className="form-section-title">系列銷售話術</div>
          {v.sales_pitch && <div className="block-text" style={{ whiteSpace: "pre-wrap", marginBottom: 10 }}>{v.sales_pitch}</div>}
          {v.sales_qa.map((r, i) => (
            <div key={i} className="block-text" style={{ marginBottom: 6 }}>
              <strong>Q：{r.q || "—"}</strong>
              <br />
              A：{r.a || "—"}
            </div>
          ))}
        </div>
      )}
      {hasStore ? (
        <div className="form-section">
          <div className="form-section-title">門市資訊</div>
          <div className="detail-grid" style={{ marginBottom: 10 }}>
            <div className="detail-cell">
              <div className="block-label">適用店別</div>
              <div className="block-text">{v.store_types.map((k) => STORE_TYPE[k]).join("、") || "—"}</div>
            </div>
            <div className="detail-cell">
              <div className="block-label">販售通路</div>
              <div className="block-text">{v.sales_channels.map((k) => SALES_CHANNEL[k]).join("、") || "—"}</div>
            </div>
            <div className="detail-cell">
              <div className="block-label">奉飲</div>
              <div className="block-text" style={{ whiteSpace: "pre-wrap" }}>
                {v.serving_mode ? SERVING_MODE[v.serving_mode] : "—"}
                {v.serving_mode === "hq" && v.serving_options && `\n${v.serving_options}`}
              </div>
            </div>
          </div>
          {v.delivery_listings.length > 0 && (
            <div className="table-wrap" style={{ marginBottom: 10 }}>
              <table className="data">
                <thead>
                  <tr><th>外送平台</th><th>建檔品名</th><th>售價</th><th>描述</th></tr>
                </thead>
                <tbody>
                  {v.delivery_listings.map((r, i) => (
                    <tr key={i}><td>{r.platform}</td><td>{r.name}</td><td>{r.price}</td><td>{r.description}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {v.store_events && (
            <div className="block-text" style={{ whiteSpace: "pre-wrap", marginBottom: 10 }}>
              <strong>門市活動：</strong>{v.store_events}
            </div>
          )}
          {v.coupons.length > 0 && (
            <div className="table-wrap">
              <table className="data">
                <thead>
                  <tr><th>優惠券</th><th>優惠內容</th><th>期間</th></tr>
                </thead>
                <tbody>
                  {v.coupons.map((r, i) => (
                    <tr key={i}>
                      <td>{r.name}</td>
                      <td>{r.offer}</td>
                      <td>{r.starts_on || r.ends_on ? `${r.starts_on || "?"} → ${r.ends_on || "?"}` : "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : null}
    </>
  );
}
