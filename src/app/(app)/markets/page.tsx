import Link from "next/link";
import { Shell } from "@/components/shell";
import { BackLink } from "@/components/back-link";
import { requireUser } from "@/lib/auth";
import { getBrand, getMarkets } from "@/lib/queries/catalog";
import { MarketsEditor } from "./markets-editor";

/** 區域管理: 區塊 > 上市區域 > 細區域 (管理員可編輯，其他人只能看) */
export default async function MarketsPage({ searchParams }: { searchParams: Promise<{ brand?: string }> }) {
  const sp = await searchParams;
  const [profile, brand] = await Promise.all([requireUser(), getBrand(sp.brand ?? "sanqian")]);
  const markets = await getMarkets(brand.id);

  return (
    <Shell brandSlug={brand.slug} tab="markets">
      <BackLink href={`/${brand.slug}`} label={brand.name} />
      <div className="crumbs">
        <Link href={`/${brand.slug}`}>{brand.name}</Link> / 上市區域管理
      </div>
      <div className="page-head">
        <div>
          <div className="page-title">上市區域</div>
          <div className="page-sub">
            {brand.name} · 區塊 &gt; 上市區域 &gt; 細區域。系列勾上市區域、品項填上市紀錄、劑量表做區域調整，都從這裡選。
          </div>
        </div>
      </div>
      <MarketsEditor brandId={brand.id} markets={markets} canEdit={profile.role === "admin"} />
    </Shell>
  );
}
