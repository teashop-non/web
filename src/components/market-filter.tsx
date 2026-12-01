import Link from "next/link";
import { SelectNav } from "@/components/select-nav";
import { flattenMarkets, marketOptionLabel, marketTree, type Market } from "@/lib/markets";

/**
 * 上市區域篩選 (產品列表、上市排程共用):
 * 最外層區域用按鈕，細一點的用下拉選單。選「亞太」= 亞太 + 底下所有上市區域、細區域。
 */
export function MarketFilter({
  markets,
  value,
  hrefFor,
}: {
  markets: Market[];
  /** 目前選的區域 code (空 = 全部) */
  value?: string;
  hrefFor: (code: string | undefined) => string;
}) {
  const active = markets.filter((m) => m.is_active !== false || m.code === value);
  const top = marketTree(active);
  const topCodes = new Set(top.map((m) => m.code));
  const deeper = value && !topCodes.has(value);
  return (
    <>
      <Link href={hrefFor(undefined)} className={`filter-pill ${!value ? "on" : ""}`}>全部區域</Link>
      {top.map((m) => (
        <Link key={m.code} href={hrefFor(m.code)} className={`filter-pill ${value === m.code ? "on" : ""}`}>{m.name}</Link>
      ))}
      {active.length > top.length && (
        <SelectNav
          className={`filter-select ${deeper ? "on" : ""}`}
          value={deeper ? value! : ""}
          options={[
            { value: "", label: "細選區域…", href: hrefFor(undefined) },
            ...flattenMarkets(active).map((m) => ({ value: m.code, label: marketOptionLabel(m), href: hrefFor(m.code) })),
          ]}
        />
      )}
    </>
  );
}
