"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveSales, updateLaunchPrice } from "@/lib/actions/launches";
import { useToast } from "@/components/toast";

type Props = {
  launchId: string;
  title: string;
  subtitle: string;
  initial: {
    cups30: number | null;
    share30: number | null;
    cups60: number | null;
    share60: number | null;
    price: number | null;
    cost: number | null;
  };
};

const toNum = (v: string) => (v.trim() === "" ? null : Number(v));
const toStr = (v: number | null) => (v === null || v === undefined ? "" : String(v));

/** 上市排程列表的「填銷量」按鈕 + 視窗 */
export function SalesButton({ launchId, title, subtitle, initial }: Props) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({
    cups30: toStr(initial.cups30),
    share30: toStr(initial.share30),
    cups60: toStr(initial.cups60),
    share60: toStr(initial.share60),
    price: toStr(initial.price),
    cost: toStr(initial.cost),
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const toast = useToast();

  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });

  function save() {
    setError(null);
    start(async () => {
      const sales = await saveSales({
        launch_id: launchId,
        d30: { cups: toNum(f.cups30), share_pct: toNum(f.share30), source: "營運提供" },
        d60: { cups: toNum(f.cups60), share_pct: toNum(f.share60), source: "營運提供" },
      });
      if (!sales.ok) {
        setError(sales.fieldErrors ? Object.values(sales.fieldErrors).flat().join("、") : sales.error);
        return;
      }
      if (toNum(f.price) !== initial.price || toNum(f.cost) !== initial.cost) {
        const p = await updateLaunchPrice({ id: launchId, price: toNum(f.price), cost: toNum(f.cost) });
        if (!p.ok) {
          setError(p.error);
          return;
        }
      }
      setOpen(false);
      toast.show("✓ 銷量已儲存");
      router.refresh();
    });
  }

  return (
    <>
      <button className="btn primary sm" onClick={() => setOpen(true)}>
        填銷量
      </button>
      {open && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setOpen(false)}>
          <div className="modal" role="dialog" aria-modal="true">
            <div className="modal-title">{title}</div>
            <div className="modal-sub">{subtitle} · 上市後 30 / 60 天銷售數字</div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">30 天銷售量（杯）</label>
                <input className="form-input" inputMode="numeric" value={f.cups30} onChange={set("cups30")} placeholder="0" />
              </div>
              <div className="form-group">
                <label className="form-label">30 天銷售佔比（%）</label>
                <input className="form-input" inputMode="decimal" value={f.share30} onChange={set("share30")} placeholder="—" />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">60 天銷售量（杯）</label>
                <input className="form-input" inputMode="numeric" value={f.cups60} onChange={set("cups60")} placeholder="0" />
              </div>
              <div className="form-group">
                <label className="form-label">60 天銷售佔比（%）</label>
                <input className="form-input" inputMode="decimal" value={f.share60} onChange={set("share60")} placeholder="—" />
              </div>
            </div>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">定價（選填）</label>
                <input className="form-input" inputMode="decimal" value={f.price} onChange={set("price")} placeholder="—" />
              </div>
              <div className="form-group">
                <label className="form-label">成本（選填）</label>
                <input className="form-input" inputMode="decimal" value={f.cost} onChange={set("cost")} placeholder="—" />
              </div>
            </div>
            {error && <p className="form-error">{error}</p>}
            <div className="modal-actions">
              <button className="btn ghost" onClick={() => setOpen(false)} disabled={pending}>取消</button>
              <button className="btn primary" onClick={save} disabled={pending}>{pending ? "儲存中…" : "儲存銷量"}</button>
            </div>
          </div>
        </div>
      )}
      {toast.node}
    </>
  );
}
