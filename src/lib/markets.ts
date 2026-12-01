/** 上市區域 (markets) 的樹狀工具: 區塊 > 上市區域 > 細區域。前後端共用。 */

export type MarketLevel = "block" | "region" | "sub";

export const MARKET_LEVEL: Record<MarketLevel, string> = {
  block: "區塊",
  region: "上市區域",
  sub: "細區域",
};

export type Market = {
  id: string;
  code: string;
  name: string;
  name_en?: string | null;
  level: string;
  parent_id: string | null;
  is_active?: boolean;
  sort_order?: number;
  note?: string | null;
};

export type MarketNode<M extends Market = Market> = M & { depth: number; children: MarketNode<M>[] };

/** 平面清單 → 樹 (沒有上層的放最外層；找不到上層的也放最外層) */
export function marketTree<M extends Market>(list: M[]): MarketNode<M>[] {
  const byId = new Map<string, MarketNode<M>>(list.map((m) => [m.id, { ...m, depth: 0, children: [] }]));
  const roots: MarketNode<M>[] = [];
  for (const node of byId.values()) {
    const parent = node.parent_id ? byId.get(node.parent_id) : undefined;
    if (parent) parent.children.push(node);
    else roots.push(node);
  }
  const order = (a: MarketNode<M>, b: MarketNode<M>) => (a.sort_order ?? 0) - (b.sort_order ?? 0) || a.name.localeCompare(b.name);
  const fix = (nodes: MarketNode<M>[], depth: number) => {
    nodes.sort(order);
    for (const n of nodes) {
      n.depth = depth;
      fix(n.children, depth + 1);
    }
  };
  fix(roots, 0);
  return roots;
}

/** 樹 → 依顯示順序的平面清單 (每個帶 depth，下拉選單縮排用) */
export function flattenMarkets<M extends Market>(list: M[]): MarketNode<M>[] {
  const out: MarketNode<M>[] = [];
  const walk = (nodes: MarketNode<M>[]) => {
    for (const n of nodes) {
      out.push(n);
      walk(n.children);
    }
  };
  walk(marketTree(list));
  return out;
}

/** 下拉選單文字: 依層級縮排 */
export function marketOptionLabel(m: { name: string; depth: number }) {
  return `${"　".repeat(m.depth)}${m.depth ? "└ " : ""}${m.name}`;
}

/** 一個區域和它所有的上層 id (篩選「亞太」時，掛在新加坡、馬來西亞的也算) */
export function withAncestors(list: Market[], ids: Iterable<string>): Set<string> {
  const byId = new Map(list.map((m) => [m.id, m]));
  const out = new Set<string>();
  for (const id of ids) {
    let cur = byId.get(id);
    let guard = 0;
    while (cur && !out.has(cur.id) && guard++ < 10) {
      out.add(cur.id);
      cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
    }
  }
  return out;
}

/** 完整路徑名稱，例如「亞太 / 東南亞 / 馬來西亞」 */
export function marketPath(list: Market[], id: string): string {
  const byId = new Map(list.map((m) => [m.id, m]));
  const names: string[] = [];
  let cur = byId.get(id);
  let guard = 0;
  while (cur && guard++ < 10) {
    names.unshift(cur.name);
    cur = cur.parent_id ? byId.get(cur.parent_id) : undefined;
  }
  return names.join(" / ");
}
