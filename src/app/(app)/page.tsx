import { redirect } from "next/navigation";
import { getBrands } from "@/lib/queries/catalog";

export default async function Home() {
  const brands = await getBrands();
  redirect(`/${brands[0]?.slug ?? "sanqian"}`);
}
