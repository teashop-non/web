"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { deleteMarket, saveMarket } from "@/lib/actions/markets";
import { ConfirmButton } from "@/components/confirm-button";
import { useToast } from "@/components/toast";
import { MARKET_LEVEL, marketTree, type Market, type MarketLevel, type MarketNode } from "@/lib/markets";

type Draft = {
  id?: string;
  level: MarketLevel;
  parent_id: string;
  name: string;
  name_en: string;
  code: string;
  sort_order: string;
  is_active: boolean;
  note: string;
};

const CHILD_LEVEL: Partial<Record<MarketLevel, MarketLevel>> = { block: "region", region: "sub" };
const PARENT_LEVEL: Partial<Record<MarketLevel, MarketLevel>> = { region: "block", sub: "region" };

export function MarketsEditor({ brandId, markets, canEdit }: { brandId: string; markets: Market[]; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  /** 正在編輯的那一筆 (新增時 id 空白)；anchor = 表單顯示在哪一列底下 */
  const [draft, setDraft] = useState<(Draft & { anchor: string }) | null>(null);

  const tree = marketTree(markets);
  const byId = new Map(markets.map((m) => [m.id, m]));

  function openNew(level: MarketLevel, parent?: Market) {
    const siblings = markets.filter((m) => (m.parent_id ?? "") === (parent?.id ?? ""));
    setError(null);
    setDraft({
      anchor: parent?.id ?? "top",
      level,
      parent_id: parent?.id ?? "",
      name: "",
      name_en: "",
      code: "",
      sort_order: String(Math.max(0, ...siblings.map((m) => m.sort_order ?? 0)) + 1),
      is_active: true,
      note: "",
    });
  }

  function openEdit(m: Market) {
    setError(null);
    setDraft({
      anchor: m.id,
      id: m.id,
      level: m.level as MarketLevel,
      parent_id: m.parent_id ?? "",
      name: m.name,
      name_en: m.name_en ?? "",
      code: m.code,
      sort_order: String(m.sort_order ?? 0),
      is_active: m.is_active !== false,
      note: m.note ?? "",
    });
  }

  function save() {
    if (!draft) return;
    setError(null);
    start(async () => {
      const r = await saveMarket({
        id: draft.id,
        brand_id: brandId,
        level: draft.level,
        parent_id: draft.parent_id || null,
        name: draft.name,
        name_en: draft.name_en,
        code: draft.code,
        sort_order: draft.sort_order,
        is_active: draft.is_active,
        note: draft.note,
      });
      if (!r.ok) return setError(r.fieldErrors ? `${r.error}：${Object.values(r.fieldErrors).flat().join("、")}` : r.error);
      toast.show(draft.id ? "✓ 已儲存" : `✓ 已新增「${draft.name}」`);
      setDraft(null);
      router.refresh();
    });
  }

  function remove(m: Market) {
    setError(null);
    start(async () => {
      const r = await deleteMarket({ id: m.id });
      if (!r.ok) return setError(r.error);
      toast.show(`✓ 已刪除「${m.name}」`);
      setDraft(null);
      router.refresh();
    });
  }

  // 可選的上層: 依層級
  const parentOptions = (level: MarketLevel, selfId?: string) => {
    const want = PARENT_LEVEL[level];
    return want ? markets.filter((m) => m.level === want && m.id !== selfId) : [];
  };

  const form = draft && (
    <div className="form-section" style={{ margin: "8px 0 12px" }}>
      <div className="form-section-title">
        {draft.id ? `編輯「${byId.get(draft.id)?.name}」` : `新增${MARKET_LEVEL[draft.level]}`}
      </div>
      <div className="form-row">
        <div className="form-group narrow" style={{ flex: "0 0 140px" }}>
          <label className="form-label">層級</label>
          <select
            className="form-select"
            value={draft.level}
            onChange={(e) => {
              const level = e.target.value as MarketLevel;
              const keep = parentOptions(level, draft.id).some((p) => p.id === draft.parent_id);
              setDraft({ ...draft, level, parent_id: keep ? draft.parent_id : "" });
            }}
          >
            {(Object.keys(MARKET_LEVEL) as MarketLevel[]).map((l) => <option key={l} value={l}>{MARKET_LEVEL[l]}</option>)}
          </select>
        </div>
        {draft.level !== "block" && (
          <div className="form-group">
            <label className="form-label">屬於{draft.level === "sub" ? "哪個上市區域 *" : "哪個區塊"}</label>
            <select className="form-select" value={draft.parent_id} onChange={(e) => setDraft({ ...draft, parent_id: e.target.value })}>
              <option value="">{draft.level === "sub" ? "— 請選 —" : "（不屬於任何區塊）"}</option>
              {parentOptions(draft.level, draft.id).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.parent_id ? `${byId.get(p.parent_id)?.name ?? ""} / ` : ""}
                  {p.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="form-group">
          <label className="form-label">名稱 *</label>
          <input className="form-input" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="例如：馬來西亞" autoFocus />
        </div>
        <div className="form-group">
          <label className="form-label">英文名稱</label>
          <input className="form-input" value={draft.name_en} onChange={(e) => setDraft({ ...draft, name_en: e.target.value })} placeholder="Malaysia" />
        </div>
      </div>
      <div className="form-row">
        <div className="form-group narrow" style={{ flex: "0 0 150px" }}>
          <label className="form-label">代碼</label>
          <input className="form-input" value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value.toUpperCase() })} placeholder="空白自動產生" />
        </div>
        <div className="form-group narrow">
          <label className="form-label">排序</label>
          <input className="form-input" inputMode="numeric" value={draft.sort_order} onChange={(e) => setDraft({ ...draft, sort_order: e.target.value })} />
        </div>
        <div className="form-group">
          <label className="form-label">備註</label>
          <input className="form-input" value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} placeholder="例如：代理商、劑量特別注意事項" />
        </div>
        <div className="form-group narrow" style={{ justifyContent: "flex-end" }}>
          <label className="form-check">
            <input type="checkbox" checked={draft.is_active} onChange={(e) => setDraft({ ...draft, is_active: e.target.checked })} />
            使用中
          </label>
        </div>
      </div>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        {error && <span className="form-error">{error}</span>}
        <span style={{ flex: 1 }} />
        {draft.id && (
          <ConfirmButton onConfirm={() => remove(byId.get(draft.id!)!)} disabled={pending}>刪除</ConfirmButton>
        )}
        <button className="btn ghost" onClick={() => setDraft(null)} disabled={pending}>取消</button>
        <button className="btn primary" onClick={save} disabled={pending || !draft.name.trim()}>{pending ? "儲存中…" : "儲存"}</button>
      </div>
    </div>
  );

  const renderNode = (n: MarketNode) => {
    const child = CHILD_LEVEL[n.level as MarketLevel];
    return (
      <li key={n.id}>
        <div className={`mkt-node ${n.is_active === false ? "inactive" : ""}`}>
          <span className="mkt-name">{n.name}</span>
          {n.name_en && <span className="mkt-meta">{n.name_en}</span>}
          <span className="m-tag">{MARKET_LEVEL[n.level as MarketLevel] ?? n.level}</span>
          {n.is_active === false && <span className="m-tag">停用</span>}
          {n.note && <span className="mkt-meta">{n.note}</span>}
          {canEdit && (
            <span className="mkt-actions">
              {child && (
                <button className="btn sm" onClick={() => openNew(child, n)} disabled={pending}>
                  ＋ {MARKET_LEVEL[child]}
                </button>
              )}
              <button className="btn ghost sm" onClick={() => openEdit(n)} disabled={pending}>編輯</button>
            </span>
          )}
        </div>
        {draft?.anchor === n.id && form}
        {n.children.length > 0 && <ul className="mkt-tree">{n.children.map(renderNode)}</ul>}
      </li>
    );
  };

  return (
    <>
      {canEdit ? (
        <div className="filter-row" style={{ marginBottom: 10 }}>
          <button className="btn sm" onClick={() => openNew("block")} disabled={pending}>＋ 區塊</button>
          <button className="btn sm" onClick={() => openNew("region")} disabled={pending}>＋ 上市區域</button>
          <span className="form-hint">停用的區域不會出現在選單裡，但舊資料會保留。</span>
        </div>
      ) : (
        <p className="form-hint" style={{ marginBottom: 10 }}>只有管理員可以新增或修改區域。</p>
      )}
      {draft?.anchor === "top" && form}
      {error && !draft && <p className="form-error">{error}</p>}
      {tree.length === 0 ? (
        <div className="empty-state">還沒有任何區域</div>
      ) : (
        <ul className="mkt-tree">{tree.map(renderNode)}</ul>
      )}
      {toast.node}
    </>
  );
}
