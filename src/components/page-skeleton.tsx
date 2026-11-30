"use client";

import { usePathname } from "next/navigation";

const BRANDS = ["sanqian", "xiaopu"];

function useBrand(): string {
  const first = usePathname().split("/")[1];
  if (BRANDS.includes(first)) return first;
  if (typeof document !== "undefined") {
    const remembered = document.documentElement.dataset.brand;
    if (remembered && BRANDS.includes(remembered)) return remembered;
  }
  return "sanqian";
}

function Bar({ w, h = 12, style }: { w: number | string; h?: number; style?: React.CSSProperties }) {
  return <span className="skel" style={{ width: w, height: h, ...style }} />;
}

/**
 * 換頁時先顯示的骨架畫面 (app/**\/loading.tsx 用)。
 * 外框和真的頁面一樣，資料還在查的地方用灰色區塊代替。
 */
export function PageSkeleton({ variant }: { variant: "catalog" | "launches" | "detail" | "plain" }) {
  const brand = useBrand();
  const withSidebar = variant === "catalog" || variant === "launches";

  return (
    <div className="shell" data-brand={brand} aria-busy="true" aria-label="載入中" suppressHydrationWarning>
      <nav className="nav">
        <span className="nav-logo">
          <span>🌿</span>
          <span className="txt">研發資料庫</span>
        </span>
        <div className="nav-tabs" style={{ alignItems: "center", gap: 24, paddingLeft: 15 }}>
          <Bar w={48} h={10} style={{ opacity: 0.35 }} />
          <Bar w={64} h={10} style={{ opacity: 0.35 }} />
          <Bar w={40} h={10} style={{ opacity: 0.35 }} />
        </div>
        <div className="nav-right">
          <span className="nav-avatar" />
        </div>
      </nav>
      <div className="layout">
        {withSidebar && (
          <aside className="sidebar">
            <div className="sb-label">品牌</div>
            {[0, 1].map((i) => (
              <div key={i} className="sb-brand"><Bar w={90} /></div>
            ))}
            {variant === "catalog" && (
              <>
                <div className="sb-divider" />
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="sb-item"><Bar w={80} /></div>
                ))}
              </>
            )}
          </aside>
        )}
        <main className={`main ${withSidebar ? "" : "full"}`}>
          {variant === "detail" ? <DetailBody /> : variant === "plain" ? <PlainBody /> : <ListBody chart={variant === "launches"} />}
        </main>
      </div>
    </div>
  );
}

function ListBody({ chart }: { chart: boolean }) {
  return (
    <>
      <div className="kpi-strip">
        {[0, 1, 2, 3, 4].map((i) => (
          <div key={i} className="kpi-card">
            <Bar w={36} h={24} style={{ marginBottom: 6 }} />
            <Bar w={60} h={10} />
          </div>
        ))}
      </div>
      <div className="page-head">
        <div>
          <Bar w={160} h={20} style={{ marginBottom: 6 }} />
          <Bar w={220} h={10} />
        </div>
        <div className="filter-row">
          <Bar w={56} h={28} style={{ borderRadius: 20 }} />
          <Bar w={64} h={28} style={{ borderRadius: 20 }} />
          <Bar w={64} h={28} style={{ borderRadius: 20 }} />
        </div>
      </div>
      {chart && <div className="skel skel-block" style={{ height: 150, marginBottom: 20 }} />}
      <div className="accordion-group">
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className="skel-row">
            <Bar w={`${40 - (i % 3) * 8}%`} h={14} />
            <Bar w={60} h={20} style={{ marginLeft: "auto", borderRadius: 20 }} />
          </div>
        ))}
      </div>
    </>
  );
}

function DetailBody() {
  return (
    <>
      <Bar w={200} h={10} style={{ marginBottom: 12 }} />
      <div className="detail-hero">
        <div className="skel detail-hero-img" />
        <div style={{ flex: 1, minWidth: 240, display: "grid", gap: 10, alignContent: "start" }}>
          <Bar w={220} h={24} />
          <Bar w={140} />
          <div className="skel skel-block" style={{ height: 90 }} />
        </div>
      </div>
      {[0, 1].map((i) => (
        <div key={i} className="form-section">
          <Bar w={120} h={14} style={{ marginBottom: 12 }} />
          <div className="skel skel-block" style={{ height: 120 }} />
        </div>
      ))}
    </>
  );
}

function PlainBody() {
  return (
    <>
      <Bar w={180} h={20} style={{ marginBottom: 18 }} />
      {[0, 1, 2].map((i) => (
        <div key={i} className="form-section">
          <Bar w={120} h={14} style={{ marginBottom: 12 }} />
          <div className="skel skel-block" style={{ height: 80 }} />
        </div>
      ))}
    </>
  );
}
