"use client";

import { marketTree, type Market, type MarketNode } from "@/lib/markets";

/**
 * 上市區域複選: 依「區塊 > 上市區域 > 細區域」分組列出 chip，點一下選、再點一下取消。
 * 停用的區域不列出 (除非已經選了)。
 */
export function MarketPicker({
  markets,
  value,
  onChange,
}: {
  markets: Market[];
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const selected = new Set(value);
  const visible = markets.filter((m) => m.is_active !== false || selected.has(m.id));
  const tree = marketTree(visible);
  const toggle = (id: string) => onChange(selected.has(id) ? value.filter((x) => x !== id) : [...value, id]);

  const chip = (m: MarketNode, label = m.name) => (
    <button
      key={m.id}
      type="button"
      className={`ing-chip ${m.depth >= 2 ? "sub" : ""} ${selected.has(m.id) ? "on" : ""}`}
      aria-pressed={selected.has(m.id)}
      onClick={() => toggle(m.id)}
    >
      {label}
    </button>
  );

  // 區塊 (有下層的最外層) 各自一組；沒有下層的最外層 (例如 台灣直營) 放在同一組
  const groups = tree.filter((n) => n.children.length > 0);
  const loose = tree.filter((n) => n.children.length === 0);

  return (
    <div className="mkt-picker">
      {loose.length > 0 && <div className="ing-chips">{loose.map((m) => chip(m))}</div>}
      {groups.map((g) => (
        <div key={g.id} className="mkt-group">
          <div className="ing-cat">{g.name}</div>
          <div className="ing-chips">
            {chip(g, `整個${g.name}`)}
            {g.children.map((r) => [chip(r), ...r.children.map((sub) => chip(sub, `└ ${sub.name}`))])}
          </div>
        </div>
      ))}
      {markets.length === 0 && <div className="form-hint">這個品牌還沒有設定上市區域。</div>}
    </div>
  );
}
