import Link from "next/link";
import { getBrand } from "@/lib/queries/catalog";

export default async function BrandLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ brand: string }>;
}) {
  const { brand: slug } = await params;
  const brand = await getBrand(slug);

  return (
    <div data-brand={brand.slug}>
      <div className="container" style={{ display: "flex", gap: 16, padding: "16px" }}>
        <h2 style={{ margin: 0 }}>{brand.name}</h2>
        <Link href={`/${brand.slug}`}>產品</Link>
        <Link href={`/${brand.slug}/launches`}>上市排程</Link>
      </div>
      {children}
    </div>
  );
}
